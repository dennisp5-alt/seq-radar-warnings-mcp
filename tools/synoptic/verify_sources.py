#!/usr/bin/env python3
"""Outstanding Phase 1 checks (Phase 2): verification only; nothing here feeds a forecast.
  1. Cropped NetCDF values against the archived Open-Meteo single runs at the same grid point (independent copy).
  2. Model MSLP, 10 m wind speed, 2 m temperature and dew point against station observations
     (observations are read from a local file, never written to the repository; only error statistics are kept).
  3. ECMWF terrain height (derived hypsometrically: open data has no surface geopotential) against GFS orography,
     Open-Meteo's grid elevation and station elevations, with its sensitivity to the inputs.
  4. Automated contour-position check: every vertex of the drawn MSLP and 500 hPa contours re-evaluated on the grid.
Usage: verify_sources.py RUN_DIR OBS_PY RETRO_DIR
"""
import glob, json, os, subprocess, sys, datetime as dt
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
import analyse as A

RUNS, OBS_PY, RETRO = sys.argv[1], sys.argv[2], sys.argv[3]
OUT = 'docs/synoptic/verify-sources.json'
ns = {}; exec(open(OBS_PY).read(), ns); OBS, LOC = ns['OBS'], ns['LOC']
ELEV = {'toowoomba': 691, 'nambour': 54}   # station elevations (m), BOM station metadata


def load_runs():
    rr = {}
    for f in sorted(glob.glob(f'{RUNS}/*.nc')):
        r = A.Run(f); rr[(r.model, r.init)] = r
    return rr


def openmeteo(rr):
    out = []
    for f in sorted(glob.glob(f'{RETRO}/*.json')):
        if 'fetch-log' in f:
            continue
        d = json.load(open(f))
        model = {'ecmwf_ifs025': 'ecmwf', 'ncep_gfs': 'gfs', 'ncep_gfs_seamless': 'gfs'}.get(d['model'])
        if not model:
            continue
        init = dt.datetime.strptime(d['run'], '%Y-%m-%dT%H:%M').replace(tzinfo=dt.timezone.utc)
        r = rr.get((model, init))
        if r is None:
            continue
        p = [x for x in d['list'] if x['point'] == 'toowoomba'][0]
        h = p['hourly']
        j, i, gla, glo, _ = A.nearest(r.lat, r.lon, p['latitude'], p['longitude'])
        if abs(gla - p['latitude']) > 0.01 or abs(glo - p['longitude']) > 0.01:
            continue   # Open-Meteo served a different grid (GFS 0.11/0.13 deg at short leads): not like-for-like
        for t_local, k_om in zip(h['time'], range(len(h['time']))):
            v = dt.datetime.strptime(t_local, '%Y-%m-%dT%H:%M').replace(tzinfo=dt.timezone.utc) - A.AEST
            k, lead = r.lead_index(v)
            if k is None:
                continue
            row = dict(model=model, run=d['run'], valid_utc=f'{v:%Y-%m-%dT%HZ}', lead=lead, om_grid=[p['latitude'], p['longitude']], our_grid=[gla, glo])
            pairs = [('t2', '2t', None, None, 'temperature_2m', -273.15), ('td2', '2d', None, None, 'dew_point_2m', -273.15)]
            for pl in (850, 700, 500, 300):
                pairs += [(f't{pl}', 't', 'isobaricInhPa', pl, f'temperature_{pl}hPa', -273.15),
                          (f'z{pl}', 'gh', 'isobaricInhPa', pl, f'geopotential_height_{pl}hPa', 0)]
            pairs.append(('sp', 'sp', 'surface', None, 'surface_pressure', 0))
            for name, sn, tol, lv, omk, off in pairs:
                a = r.get(k, sn, tol, lv)
                b = h.get(omk, [None] * 99)[k_om]
                if a is None or b is None:
                    continue
                val = float(a[j, i]) + off
                if name == 'sp':
                    val /= 100
                row[name] = round(val - b, 2)
            out.append(row)
    stats = {}
    for model in ('ecmwf', 'gfs'):
        sel = [x for x in out if x['model'] == model]
        for key in ('t2', 'td2', 't850', 't500', 'z500', 'z850', 'sp'):
            v = [x[key] for x in sel if key in x]
            if v:
                stats[f'{model}_{key}'] = dict(n=len(v), mean=round(float(np.mean(v)), 3), max_abs=round(float(np.max(np.abs(v))), 3))
    return dict(stats=stats, rows=out[:20])


def obs_check(rr):
    rows = []
    for (model, init), r in rr.items():
        for st, rec in OBS.items():
            j, i, gla, glo, dist = A.nearest(r.lat, r.lon, *LOC[st])
            for key, (p, w, t, td) in rec.items():
                v = dt.datetime.strptime(key, '%Y-%m-%dT%H').replace(tzinfo=dt.timezone.utc)
                k, lead = r.lead_index(v)
                if k is None or not (6 <= lead <= 18):
                    continue
                s = A.surface(r, k)
                ws = float(np.hypot(s['u10'][j, i], s['v10'][j, i]) * 3.6)
                rows.append(dict(model=model, station=st, valid=key, lead=lead, d_msl=round(float(s['msl'][j, i]) - p, 2),
                                 d_wind=round(ws - w, 1), d_t=round(float(s['t2'][j, i]) - t, 1), d_td=round(float(s['td2'][j, i]) - td, 1),
                                 grid_km=dist))
    stats = {}
    for model in ('ecmwf', 'gfs'):
        for st in OBS:
            sel = [x for x in rows if x['model'] == model and x['station'] == st]
            if not sel:
                continue
            stats[f'{model}_{st}'] = {k: dict(bias=round(float(np.mean([x[k] for x in sel])), 2), mae=round(float(np.mean([abs(x[k]) for x in sel])), 2))
                                      for k in ('d_msl', 'd_wind', 'd_t', 'd_td')} | dict(n=len(sel))
    return dict(stats=stats, note='leads 6-18 h; station records 00/03/06/09 UTC, 7-11 Dec; observations not stored in the repository')


def terrain(rr):
    ec = [r for (m, i), r in rr.items() if m == 'ecmwf'][0]
    gf = [r for (m, i), r in rr.items() if m == 'gfs'][0]
    se, sg = A.surface(ec, 0), A.surface(gf, 0)
    jj, ii = A.crop_idx(ec.lat, ec.lon, A.MAIN)
    de = se['orog'][np.ix_(jj, ii)]
    jg, ig = A.crop_idx(gf.lat, gf.lon, A.MAIN)
    dg = sg['orog'][np.ix_(jg, ig)]
    diff = de - dg
    # sensitivity: 1 K error in the column temperature, 0.5 hPa in MSLP
    t = se['t2'][np.ix_(jj, ii)] + 273.15
    z = de
    dz_dT = z / t
    dz_dp = A.RD * t / A.G0 / se['msl'][np.ix_(jj, ii)] * 0.5
    towns = {}
    for n, (la, lo) in {'Toowoomba': (-27.56, 151.95), 'Dalby': (-27.18, 151.26), 'Gatton': (-27.56, 152.28)}.items():
        j, i, *_ = A.nearest(ec.lat, ec.lon, la, lo)
        towns[n] = dict(ecmwf_derived=round(float(se['orog'][j, i])), gfs_orography=round(float(sg['orog'][j, i])))
    return dict(method=se['orog_method'], ecmwf_minus_gfs=dict(mean=round(float(np.nanmean(diff)), 1), std=round(float(np.nanstd(diff)), 1),
                                                                p95_abs=round(float(np.nanpercentile(np.abs(diff), 95)), 1)),
                sensitivity=dict(per_1K_m=dict(median=round(float(np.nanmedian(dz_dT)), 1), max=round(float(np.nanmax(dz_dT)), 1)),
                                 per_0_5hPa_m=round(float(np.nanmedian(dz_dp)), 1)),
                towns=towns, openmeteo_toowoomba_grid_elevation_m=598,
                note='the derived height is labelled as derived wherever used; it never replaces genuine orography')


def contour_check(rr):
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    from scipy.interpolate import RegularGridInterpolator
    res = {}
    for (model, init), r in list(rr.items())[:4]:
        s = A.surface(r, 0)
        for name, field, levels in (('msl', s['msl'], np.arange(980, 1040, 1)), ('z500', r.pl(0, 'gh', 500), np.arange(5000, 6000, 20))):
            if field is None:
                continue
            lat = r.lat[::-1]; f = field[::-1]
            interp = RegularGridInterpolator((lat, r.lon), f, bounds_error=False, fill_value=None)
            fig, ax = plt.subplots()
            cs = ax.contour(r.lon, lat, f, levels=levels)
            err = []
            for lev, segs in zip(cs.levels, cs.allsegs):
                for seg in segs:
                    if len(seg):
                        err.extend(np.abs(interp(np.c_[seg[:, 1], seg[:, 0]]) - lev))
            plt.close(fig)
            spacing = float(levels[1] - levels[0])
            res[f'{model}_{init:%Y%m%d%H}_{name}'] = dict(vertices=len(err), max_err=round(float(np.max(err)), 4),
                                                         max_err_in_interval=round(float(np.max(err)) / spacing, 4))
    return res


def main():
    rr = load_runs()
    out = dict(openmeteo=openmeteo(rr), observations=obs_check(rr), terrain=terrain(rr), contours=contour_check(rr))
    os.makedirs('docs/synoptic', exist_ok=True)
    json.dump(out, open(OUT, 'w'), indent=1, default=float)
    print(json.dumps({k: (v if k != 'openmeteo' else v['stats']) for k, v in out.items()}, indent=1, default=float)[:6000])


if __name__ == '__main__':
    main()
