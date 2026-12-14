#!/usr/bin/env python3
"""Experimental regional feature detection (Phase 2, shadow research only).

Features are connected regions above a threshold on the model's native 0.25 deg grid, found inside the regional
domain after derivatives were taken on the outer box. For each: strength (peak and mean), position (centroid),
extent (area, principal axis), distance and bearing from Toowoomba, movement (centroid displacement to the matched
feature 3 h later), spatial uncertainty (run-to-run spread of matched centroids for the same valid time), model
agreement (nearest ECMWF-GFS match) and timing (first valid time within 50 km of Toowoomba).

Southern-hemisphere conventions: cyclonic relative vorticity is NEGATIVE. Cyclonic vorticity is reported as a
feature, not as proof of ascent; ascent is a separate feature from model vertical velocity. Global 25 km grids do
not resolve individual thunderstorm outflow boundaries, so no outflow feature is produced.
Also writes the 0.5 deg outer-domain comparison (block average vs decimation, derivatives on the native grid first).
"""
import glob, json, os, sys, datetime as dt
import numpy as np
from scipy import ndimage
sys.path.insert(0, os.path.dirname(__file__))
import analyse as A
import kinematics as K

IN = sys.argv[1] if len(sys.argv) > 1 else '/tmp/r10'
OUT = os.environ.get('SYN_OUT', 'docs/synoptic/phase2')
TOOW = (-27.56, 151.95)
BOX = dict(lat_n=-25.0, lat_s=-32.5, lon_w=148.5, lon_e=154.0)
MIN_POINTS = 3

# name: (field builder, threshold, sense, units, note)
def fields(run, k, d):
    lat, lon = run.lat, run.lon
    s, lv = d['sfc'], d['lv']
    f = {}
    f['surface_convergence'] = (-d['div10'] * 1e5, 4.0, 'units 1e-5 s-1 (10 m wind)')
    if d['mfc2'] is not None:
        f['moisture_flux_convergence'] = (-d['mfc2'] * 1e7, 4.0, 'units 1e-7 kg kg-1 s-1 (10 m wind, 2 m humidity)')
    lap = ndimage.laplace(np.nan_to_num(s['msl'])) / (0.25 ** 2)
    f['inland_trough'] = (lap, 1.2, 'MSLP curvature, hPa per deg^2 (trough axis = positive Laplacian); over land only')
    dTdx, dTdy = K._d(s['td2'], lat, lon)
    f['moisture_boundary'] = (np.hypot(dTdx, dTdy) * 1e5, 3.0, '2 m dew-point gradient, K per 100 km')
    if 850 in lv:
        gx, gy = K._d(lv[850]['t'], lat, lon)
        f['temperature_gradient_850'] = (np.hypot(gx, gy) * 1e5, 1.5, '850 hPa temperature gradient, K per 100 km')
    for p, thr in ((700, 10.0), (500, 20.0)):
        if p in lv and lv[p]['td'] is not None:
            f[f'dry_layer_{p}'] = (lv[p]['t'] - lv[p]['td'], thr, f'{p} hPa dew-point depression, K')
    if 500 in lv:
        f['cyclonic_vorticity_500'] = (-d['vort500'] * 1e5, 4.0, '500 hPa relative vorticity x -1 (SH cyclonic positive here), 1e-5 s-1')
        glap = ndimage.laplace(np.nan_to_num(lv[500]['gh'])) / (0.25 ** 2)
        f['upper_trough_500'] = (glap, 2.0, '500 hPa height curvature, m per deg^2 (trough = positive)')
    for p in (700, 500):
        if p in lv and lv[p]['w'] is not None:
            f[f'ascent_{p}'] = (-lv[p]['w'], 0.3, f'{p} hPa ascent, Pa s-1 (omega x -1)')
            f[f'subsidence_{p}'] = (lv[p]['w'], 0.3, f'{p} hPa subsidence, Pa s-1')
    if 'div250' in d:
        f['upper_divergence_250'] = (d['div250'] * 1e5, 2.0, '250 hPa divergence, 1e-5 s-1')
    return f


def components(name, field, thr, run, land=None):
    jj, ii = A.crop_idx(run.lat, run.lon, BOX)
    sub = field[np.ix_(jj, ii)]
    la, lo = run.lat[jj], run.lon[ii]
    mask = np.isfinite(sub) & (sub >= thr)
    if land is not None:
        mask &= land[np.ix_(jj, ii)]
    lab, n = ndimage.label(mask)
    out = []
    for c in range(1, n + 1):
        idx = np.argwhere(lab == c)
        if len(idx) < MIN_POINTS:
            continue
        vals = sub[lab == c]
        w = vals - thr + 1e-6
        cy = float(np.sum(la[idx[:, 0]] * w) / w.sum()); cx = float(np.sum(lo[idx[:, 1]] * w) / w.sum())
        km = 111.2 * np.c_[(la[idx[:, 0]] - cy), (lo[idx[:, 1]] - cx) * np.cos(np.deg2rad(cy))]
        ev, evec = np.linalg.eigh(np.cov(km.T)) if len(idx) > 2 else (np.array([0, 0]), np.eye(2))
        axis = float((np.degrees(np.arctan2(evec[1, -1], evec[0, -1])) + 360) % 180)   # 0 = N-S, 90 = E-W
        area = len(idx) * (27.8 ** 2) * np.cos(np.deg2rad(cy))
        dkm = 111.2 * np.hypot(cy - TOOW[0], (cx - TOOW[1]) * np.cos(np.deg2rad(TOOW[0])))
        brg = (np.degrees(np.arctan2((cx - TOOW[1]) * np.cos(np.deg2rad(TOOW[0])), cy - TOOW[0])) + 360) % 360
        nearest = float(np.min(111.2 * np.hypot(la[idx[:, 0]] - TOOW[0], (lo[idx[:, 1]] - TOOW[1]) * np.cos(np.deg2rad(TOOW[0])))))
        out.append(dict(feature=name, peak=round(float(vals.max()), 2), mean=round(float(vals.mean()), 2), centroid=[round(cy, 2), round(cx, 2)],
                        area_km2=round(float(area)), elongation=round(float(np.sqrt(ev[-1] / max(ev[0], 1e-6))), 1) if ev[0] > 0 else None,
                        axis_deg=round(axis), distance_km=round(float(dkm)), bearing_deg=round(float(brg)), nearest_point_km=round(nearest)))
    return sorted(out, key=lambda x: -x['peak'] * x['area_km2'])[:6]


def detect(run, k):
    d = A.derive(run, k)
    land = None
    lsm = run.get(k, 'lsm')
    if lsm is not None:
        land = lsm > 0.5
    else:
        lnd = run.get(k, 'lsm', 'surface') if run.has('lsm') else None
        land = lnd > 0.5 if lnd is not None else None
    feats = []
    for name, (fld, thr, units) in fields(run, k, d).items():
        cs = components(name, fld, thr, run, land if name == 'inland_trough' else None)
        for c in cs:
            c['units'] = units; c['threshold'] = thr
        feats += cs
    return feats, d


def match(a, b, km=150):
    best, bd = None, km
    for x in b:
        if x['feature'] != a['feature']:
            continue
        dd = 111.2 * np.hypot(a['centroid'][0] - x['centroid'][0], (a['centroid'][1] - x['centroid'][1]) * np.cos(np.deg2rad(a['centroid'][0])))
        if dd < bd:
            best, bd = x, dd
    return best, bd


def outer_downsample(run, k, d):
    """0.5 deg outer fields: block average (2x2) vs decimation (every second point). Derivatives on native grid first."""
    s, lv = d['sfc'], d['lv']
    out = {}
    fl = {'msl': s['msl']}
    if 500 in lv:
        fl['z500'] = lv[500]['gh']
        fl['vort500_native_then_avg'] = K.vorticity(lv[500]['u'], lv[500]['v'], run.lat, run.lon) * 1e5
    if 850 in lv and lv[850]['q'] is not None:
        fl['moisture_flux_850'] = np.hypot(lv[850]['q'] * lv[850]['u'], lv[850]['q'] * lv[850]['v']) * 1000
    ny, nx = (len(run.lat) // 2) * 2, (len(run.lon) // 2) * 2
    for name, f in fl.items():
        f = f[:ny, :nx]
        avg = np.nanmean(f.reshape(ny // 2, 2, nx // 2, 2), axis=(1, 3))
        dec = f[::2, ::2]
        diff = dec - avg
        out[name] = dict(rms_decimation_minus_average=round(float(np.sqrt(np.nanmean(diff ** 2))), 3),
                         max_abs=round(float(np.nanmax(np.abs(diff))), 3), field_std=round(float(np.nanstd(avg)), 3))
    # vorticity recomputed on the decimated 0.5 deg grid vs native-then-averaged (shows why derivatives come first)
    if 500 in lv:
        u, v = lv[500]['u'][:ny:2, :nx:2], lv[500]['v'][:ny:2, :nx:2]
        coarse = K.vorticity(u, v, run.lat[:ny:2], run.lon[:nx:2]) * 1e5
        nat = np.nanmean(fl['vort500_native_then_avg'][:ny, :nx].reshape(ny // 2, 2, nx // 2, 2), axis=(1, 3))
        m = np.isfinite(coarse) & np.isfinite(nat)
        out['vorticity_coarse_grid_vs_native_then_average'] = dict(rms=round(float(np.sqrt(np.mean((coarse[m] - nat[m]) ** 2))), 2),
                                                                     r=round(float(np.corrcoef(coarse[m], nat[m])[0, 1]), 3))
    return out


def outer_chart(run, k, lead, valid, tag, d):
    """Example 0.5 deg outer chart (block averages; vorticity from the native grid, then averaged)."""
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt; import cartopy.crs as ccrs
    s, lv = d['sfc'], d['lv']
    ny, nx = (len(run.lat) // 2) * 2, (len(run.lon) // 2) * 2
    blk = lambda f: np.nanmean(f[:ny, :nx].reshape(ny // 2, 2, nx // 2, 2), axis=(1, 3))
    la, lo = blk(np.repeat(run.lat[:, None], len(run.lon), 1)), blk(np.repeat(run.lon[None, :], len(run.lat), 0))
    lat1, lon1 = la[:, 0], lo[0, :]
    proj = ccrs.PlateCarree()
    fig, ax = plt.subplots(figsize=(8, 7.4), subplot_kw={'projection': proj})
    if 850 in lv and lv[850]['q'] is not None:
        fx = blk(np.where(d['below'][850], np.nan, np.hypot(lv[850]['q'] * lv[850]['u'], lv[850]['q'] * lv[850]['v']) * 1000))
        m = ax.contourf(lon1, lat1, fx, levels=[25, 50, 75, 100, 150, 200, 300], cmap='Greens', extend='max', transform=proj)
        plt.colorbar(m, ax=ax, shrink=0.65, label='850 hPa moisture flux (g kg-1 m s-1), 0.5 deg block mean')
    cs = ax.contour(lon1, lat1, blk(s['msl']), levels=np.arange(980, 1040, 2), colors='0.25', linewidths=0.6, transform=proj); ax.clabel(cs, fmt='%d', fontsize=6)
    if 500 in lv:
        cs = ax.contour(lon1, lat1, blk(lv[500]['gh']) / 10, levels=np.arange(540, 600, 3), colors='blue', linewidths=1.0, transform=proj); ax.clabel(cs, fmt='%d', fontsize=6)
        vz = blk(K.vorticity(lv[500]['u'], lv[500]['v'], run.lat, run.lon) * 1e5)
        ax.contour(lon1, lat1, vz, levels=[-12, -8, -4], colors='red', linewidths=0.8, linestyles='-', transform=proj)
    ax.add_patch(plt.Rectangle((BOX['lon_w'], BOX['lat_s']), BOX['lon_e'] - BOX['lon_w'], BOX['lat_n'] - BOX['lat_s'], fill=False, ec='red', lw=1.2, transform=proj))
    A.base_map(ax, dict(lat_n=lat1.max(), lat_s=lat1.min(), lon_w=lon1.min(), lon_e=lon1.max()),
               f'Outer domain 0.5 deg: MSLP (grey), 500 hPa height (blue, dam), cyclonic 500 hPa vorticity (red, -4/-8/-12 e-5 s-1), 850 hPa moisture flux - {tag}',
               A.footer(run, lead, valid, 'hPa; dam; 1e-5 s-1; g kg-1 m s-1', '2x2 block means of the native 0.25 deg grid (not interpolation); vorticity computed on the native grid before averaging.'))
    return A.save(fig, f'{tag}_outer05')


def main():
    os.makedirs(OUT, exist_ok=True)
    A.OUT = OUT
    runs = [A.Run(f) for f in sorted(glob.glob(f'{IN}/*.nc'))]
    res = dict(features={}, outer={}, charts=[], agreement={}, run_to_run={}, movement={}, timing={})
    events = {'2026-12-07': None, '2026-12-09': None, '2026-12-10': None, '2026-12-11': None}
    for day in events:
        D = dt.datetime.strptime(day, '%Y-%m-%d').replace(tzinfo=dt.timezone.utc)
        for vh in (0, 3, 6, 9):
            v = D + dt.timedelta(hours=vh)
            for r in runs:
                k, lead = r.lead_index(v)
                if k is None or lead > 36:
                    continue
                feats, d = detect(r, k)
                key = f'{day}T{vh:02d}Z|{r.model}|{r.init:%Y-%m-%dT%HZ}'
                res['features'][key] = feats
                if vh == 6 and lead in (12,) and r.model == 'ecmwf':
                    res['outer'][f'{day}|{r.model}'] = outer_downsample(r, k, d)
                    if not os.environ.get('SYN_NO_CHARTS'):
                        res['charts'].append(outer_chart(r, k, lead, v, f'{day}_{r.model}', d))
    # agreement (same run time, both models), run-to-run spread, movement, timing
    keys = list(res['features'])
    for key in keys:
        vt, model, init = key.split('|')
        if model != 'ecmwf':
            continue
        other = res['features'].get(f'{vt}|gfs|{init}')
        if other is None:
            continue
        ag = []
        for f in res['features'][key]:
            m, dd = match(f, other)
            ag.append(dict(feature=f['feature'], centroid=f['centroid'], gfs_match_km=None if m is None else round(dd)))
        res['agreement'][f'{vt}|{init}'] = ag
    by_vt = {}
    for key, fs in res['features'].items():
        vt, model, init = key.split('|')
        by_vt.setdefault((vt, model), []).append((init, fs))
    for (vt, model), lst in by_vt.items():
        if len(lst) < 2:
            continue
        spread = {}
        for name in {f['feature'] for _, fs in lst for f in fs}:
            # strongest component of this type nearest Toowoomba in each run
            pts = []
            for init, fs in lst:
                c = [f for f in fs if f['feature'] == name]
                if c:
                    c = min(c, key=lambda f: f['distance_km']); pts.append(c['centroid'])
            if len(pts) >= 2:
                pts = np.array(pts)
                sd = 111.2 * np.sqrt(np.var(pts[:, 0]) + np.var(pts[:, 1] * np.cos(np.deg2rad(pts[:, 0].mean()))))
                spread[name] = dict(runs=len(pts), centroid_spread_km=round(float(sd)))
        res['run_to_run'][f'{vt}|{model}'] = spread
    for key, fs in res['features'].items():
        vt, model, init = key.split('|')
        t = dt.datetime.strptime(vt, '%Y-%m-%dT%HZ') + dt.timedelta(hours=3)
        nxt = res['features'].get(f'{t:%Y-%m-%dT%HZ}|{model}|{init}')
        if not nxt:
            continue
        mv = []
        for f in fs:
            m, dd = match(f, nxt)
            if m:
                brg = (np.degrees(np.arctan2((m['centroid'][1] - f['centroid'][1]) * np.cos(np.deg2rad(f['centroid'][0])), m['centroid'][0] - f['centroid'][0])) + 360) % 360
                mv.append(dict(feature=f['feature'], speed_kmh=round(dd / 3), toward_deg=round(float(brg))))
        res['movement'][key] = mv
    for key, fs in res['features'].items():
        for f in fs:
            if f['nearest_point_km'] <= 50:
                res['timing'].setdefault(f"{key.split('|')[1]}|{key.split('|')[2]}|{f['feature']}", []).append(key.split('|')[0])
    json.dump(res, open(f'{OUT}/features.json', 'w'), indent=1, default=float)
    print('features', len(res['features']), 'outer', list(res['outer']), 'charts', res['charts'])


if __name__ == '__main__':
    main()
