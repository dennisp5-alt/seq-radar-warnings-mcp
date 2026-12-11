#!/usr/bin/env python3
"""10 December retrospective with observation-adjusted profiles (Phase 2). Scientific investigation only.

Original model soundings are kept unchanged beside every adjusted version. Adjustments (sensitivity tests; no single
surface observation is assumed to represent the whole boundary layer):
  model       original model sounding at the Toowoomba grid point
  sfc         2 m temperature and dew point replaced by the observation; levels above unchanged
  mix50       observed potential temperature and mixing ratio mixed through the lowest 50 hPa (dry adiabat, constant r)
  mix100      the same through 100 hPa
  moistPBL    model temperatures kept; model mixing ratio in the model's own mixed layer (theta within 1.5 K of the 2 m
              value) raised to the observed mixing ratio, so only the moisture error is corrected
Mechanisms are reported separately: inhibition (CIN), elevated stable layers above the LFC, dry-air entrainment
(entraining-plume CAPE ratio), local lift (10 m convergence at the grid point and nearby), displacement of the
convergence maximum, and organisation (0-6 km shear; reported, never treated as preventing initiation).
"""
import glob, json, os, subprocess, sys, datetime as dt
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
import analyse as A
import kinematics as K

IN = sys.argv[1] if len(sys.argv) > 1 else '/tmp/r10'
OUT = 'docs/synoptic/retro-2026-12-10.json'
TOOW = (-27.56, 151.95)
EPS = 0.622
# Observations (Toowoomba). USQ dew points computed from T and RH (Magnus, as the brief); BOM from the station record.
OBS = {
    '2026-12-10T03': [dict(src='USQ 13:54', t=28.8, td=20.3, offset_min=54), dict(src='BOM 13:00', t=28.3, td=19.0, offset_min=0)],
    '2026-12-10T06': [dict(src='USQ 15:55', t=29.6, td=19.0, offset_min=-5), dict(src='BOM 16:00', t=28.9, td=17.7, offset_min=0)],
    # 7 pm: only the archived BOM 95551 19:00 observation. The USQ 5:56 pm reading is not used for 7 pm (owner, 11 Dec).
    '2026-12-10T09': [dict(src='BOM 19:00', t=28.1, td=17.6, offset_min=0)],
}
BOM_HOURLY = json.load(open('tools/retro/obs-2026-12-10.json'))


def es(t): return 6.112 * np.exp(17.67 * t / (t + 243.5))
def mix(p, td): e = es(td); return EPS * e / (p - e)
def td_of(p, r): e = r * p / (EPS + r); x = np.log(e / 6.112); return 243.5 * x / (17.67 - x)
def theta(p, t): return (t + 273.15) * (1000 / p) ** 0.2854
def t_of(p, th): return th * (p / 1000) ** 0.2854 - 273.15


def adjust(prof, kind, ob):
    """prof: list of levels (surface first) as parcels.mjs returns. Returns a new list."""
    P = [dict(l) for l in prof]
    s = P[0]
    if kind == 'model':
        return P
    th0, r0 = theta(s['p'], ob['t']), mix(s['p'], ob['td'])
    if kind == 'sfc':
        s['t'], s['td'] = ob['t'], ob['td']
        return P
    if kind in ('mix50', 'mix100'):
        depth = 50 if kind == 'mix50' else 100
        s['t'], s['td'] = ob['t'], ob['td']
        for l in P[1:]:
            if l['p'] >= s['p'] - depth:
                tm = t_of(l['p'], th0)
                l['t'] = max(l['t'], tm)          # never cool the model layer: only mix observed heat upward
                l['td'] = min(l['t'], td_of(l['p'], r0))
        return P
    if kind == 'moistPBL':
        ths = theta(s['p'], s['t'])
        s['td'] = min(s['t'], td_of(s['p'], r0))
        for l in P[1:]:
            if theta(l['p'], l['t']) - ths <= 1.5 and l['p'] > s['p'] - 250:
                l['td'] = min(l['t'], max(l['td'] if l['td'] is not None else -99, td_of(l['p'], r0)))
            else:
                break
        return P
    raise ValueError(kind)


def row(pid, prof):
    s = prof[0]
    h = {'temperature_2m': [s['t']], 'dew_point_2m': [s['td']], 'surface_pressure': [s['p']],
         'wind_speed_10m': [s['ws']], 'wind_direction_10m': [s['wd']]}
    lv = []
    for l in prof[1:]:
        p = int(round(l['p'])); lv.append(p)
        h[f'temperature_{p}hPa'] = [l['t']]; h[f'dew_point_{p}hPa'] = [l['td']]
        h[f'geopotential_height_{p}hPa'] = [l['z']]; h[f'wind_speed_{p}hPa'] = [l['ws']]; h[f'wind_direction_{p}hPa'] = [l['wd']]
    return dict(id=pid, h=h, elevation=s['z'], levels=sorted(lv, reverse=True))


def main():
    runs = sorted(glob.glob(f'{IN}/*.nc'))
    out = dict(observations=OBS, bom_hourly=BOM_HOURLY, surface=[], adjusted=[], lift=[])
    first = []
    for f in runs:
        r = A.Run(f)
        j, i, gla, glo, dist = A.nearest(r.lat, r.lon, *TOOW)
        for vh in range(0, 13, 3):                       # 10 am .. 10 pm AEST
            v = dt.datetime(2026, 12, 10, vh, tzinfo=dt.timezone.utc)
            k, lead = r.lead_index(v)
            if k is None:
                continue
            sfc = A.surface(r, k)
            ob = BOM_HOURLY.get(f'2026-12-10T{vh + 10:02d}')
            out['surface'].append(dict(model=r.model, run=f'{r.init:%Y-%m-%dT%HZ}', valid_aest=f'{vh + 10:02d}:00', lead_h=lead,
                                       t2=round(float(sfc['t2'][j, i]), 1), td2=round(float(sfc['td2'][j, i]), 1),
                                       obs_t=ob and ob['t'], obs_td=ob and ob['td'],
                                       td_error=round(float(sfc['td2'][j, i]) - ob['td'], 1) if ob else None))
            key = f'2026-12-10T{vh:02d}'
            if key not in OBS:
                continue
            d = A.derive(r, k)
            base = A.run_parcels([A.profile_row(r, k, j, i, d['sfc'], d['lv'], 'x')])['x']
            prof = base['profile']
            rows = []
            for ob in OBS[key]:
                for kind in ('model', 'sfc', 'mix50', 'mix100', 'moistPBL'):
                    if kind == 'model' and ob is not OBS[key][0]:
                        continue
                    rows.append(row(f"{kind}|{ob['src']}", adjust(prof, kind, ob)))
            res = A.run_parcels(rows)
            # local lift and displacement from the model's 10 m convergence
            conv = -d['div10'] * 1e5
            jj, ii = A.crop_idx(r.lat, r.lon, dict(lat_n=-26.5, lat_s=-28.6, lon_w=150.9, lon_e=153.1))
            sub = conv[np.ix_(jj, ii)]
            m = np.nanargmax(sub); mj, mi = np.unravel_index(m, sub.shape)
            la, lo = r.lat[jj][mj], r.lon[ii][mi]
            dkm = 111.2 * np.hypot(la - TOOW[0], (lo - TOOW[1]) * np.cos(np.deg2rad(TOOW[0])))
            brg = (np.degrees(np.arctan2((lo - TOOW[1]) * np.cos(np.deg2rad(TOOW[0])), la - TOOW[0])) + 360) % 360
            ring = conv[max(0, j - 1):j + 2, max(0, i - 1):i + 2]
            # shear 0-6 km at the point
            z = np.array([l['z'] for l in prof], float); zagl = z - z[0]
            ws = np.array([np.nan if l['ws'] is None else l['ws'] for l in prof]) / 3.6
            wd = np.array([np.nan if l['wd'] is None else l['wd'] for l in prof])
            uu, vv = -ws * np.sin(np.deg2rad(wd)), -ws * np.cos(np.deg2rad(wd))
            ok = np.isfinite(uu)
            sh = K.bulk_shear(zagl[ok], uu[ok], vv[ok], 6000)
            out['lift'].append(dict(model=r.model, run=f'{r.init:%Y-%m-%dT%HZ}', valid_aest=f'{vh + 10:02d}:00', lead_h=lead,
                                    conv_at_grid_1e5=round(float(conv[j, i]), 1), conv_max_3x3_1e5=round(float(np.nanmax(ring)), 1),
                                    conv_max_region_1e5=round(float(sub[mj, mi]), 1), conv_max_at=[float(la), float(lo)],
                                    distance_km=round(float(dkm), 0), bearing_deg=round(float(brg), 0),
                                    shear_0_6km_ms=round(float(np.hypot(*sh)), 1) if sh else None))
            for rid, x in res.items():
                kind, src = rid.split('|')
                if not x['ok']:
                    out['adjusted'].append(dict(model=r.model, run=f'{r.init:%Y-%m-%dT%HZ}', valid=key, kind=kind, obs=src, error=x['reason'])); continue
                sl = x['stable_layers'] or {}
                out['adjusted'].append(dict(model=r.model, run=f'{r.init:%Y-%m-%dT%HZ}', valid_aest=f'{vh + 10:02d}:00', lead_h=lead, kind=kind, obs=src,
                                            sfc=[x['profile'][0]['t'], x['profile'][0]['td']], sb=x['sb'], ml=x['ml'], mu=x['mu'],
                                            entraining=x.get('entraining_sb'), above_lfc=x.get('above_lfc_sb'),
                                            stable_layers=sl, conv_temp=x.get('convective_temperature')))
        print(f, 'done', flush=True)
    json.dump(out, open(OUT, 'w'), indent=1, default=float)


if __name__ == '__main__':
    main()
