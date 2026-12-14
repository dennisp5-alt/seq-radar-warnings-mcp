#!/usr/bin/env python3
"""DWIE Phase 0: extract station and area series from the 127 archived validation runs (forecast data only).

Inputs : NetCDF runs from release synoptic-validation-archive (val_<model>_<YYYYMMDDHH>.nc), native 0.25 deg grid.
Outputs: out/dwie0/points.json.gz   surface values at the 17 archive stations (bilinear), every lead
         out/dwie0/profiles.json.gz parcel and profile diagnostics at 7 key stations (nearest native point)
         out/dwie0/areas.json.gz    area extremes (CAPE, convergence, moisture-flux convergence, 700 hPa ascent, rain)
No observations, no BOM products and no analyses are read here: these are the original forecasts as published.
Pressure levels below the model surface are excluded by the validated profile code (candidate/v2/profile.js).
"""
import glob, gzip, json, math, os, sys, time, datetime as dt
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from analyse import Run, derive, profile_row, run_parcels, nearest   # validated Phase 1/2 helpers, unchanged

IN = os.environ.get('SYN_IN', 'data/validation')
OUT = os.environ.get('SYN_OUT', 'out/dwie0')
# Archive stations (archive.js ARCHIVE_STATIONS) with BOM coordinates (places-data.js QLD_STATIONS).
ST = {'toowoomba': ('95551', -27.5425, 151.9134), 'wellcamp': ('99435', -27.5517, 151.7845), 'oakey': ('94552', -27.4034, 151.7413),
      'gatton': ('94562', -27.5436, 152.3375), 'anduramba': ('99128', -27.1945, 152.0919), 'warwick': ('94555', -28.2061, 152.1003),
      'amberley': ('94568', -27.6297, 152.7111), 'dalby': ('94542', -27.1605, 151.2633), 'kingaroy': ('94549', -26.5737, 151.8398),
      'archerfield': ('94575', -27.5715, 153.0071), 'brisbanecity': ('94576', -27.4808, 153.0389), 'greenbank': ('94419', -27.6932, 152.9935),
      'beaudesert': ('95575', -27.9707, 152.9898), 'brisbane': ('94578', -27.3917, 153.1292), 'applethorpe': ('94553', -28.6217, 151.9533),
      'sunshine': ('94569', -26.599, 153.0912), 'nambour': ('95572', -26.6442, 152.9383)}
PROFILE_ST = ['toowoomba', 'dalby', 'warwick', 'gatton', 'amberley', 'brisbane', 'nambour']
AREAS = {'downs': (-28.3, -26.8, 151.0, 152.3), 'lockyer_ipswich': (-27.9, -27.3, 152.2, 152.9),
         'brisbane': (-27.8, -27.2, 152.9, 153.3), 'sunshine_coast': (-26.9, -26.3, 152.7, 153.2)}


def bilinear(lat, lon, f, la, lo):
    if f is None:
        return None
    la_s, lo_s = (lat[::-1], f[::-1]) if lat[0] > lat[-1] else (lat, f)
    i = np.searchsorted(la_s, la) - 1; j = np.searchsorted(lon, lo) - 1
    if i < 0 or j < 0 or i + 1 >= len(la_s) or j + 1 >= len(lon):
        return None
    y = (la - la_s[i]) / (la_s[i + 1] - la_s[i]); x = (lo - lon[j]) / (lon[j + 1] - lon[j])
    v = (lo_s[i, j] * (1 - x) * (1 - y) + lo_s[i, j + 1] * x * (1 - y) + lo_s[i + 1, j] * (1 - x) * y + lo_s[i + 1, j + 1] * x * y)
    return None if not np.isfinite(v) else round(float(v), 3)


def box(lat, lon, f, b, fn):
    if f is None:
        return None
    jj = np.where((lat >= b[0]) & (lat <= b[1]))[0]; ii = np.where((lon >= b[2]) & (lon <= b[3]))[0]
    sub = f[np.ix_(jj, ii)]
    return None if sub.size == 0 or not np.isfinite(sub).any() else round(float(fn(sub)), 4)


def shear06(prof, z0):
    """0-6 km bulk shear (m/s) from the parcel profile levels (height above model surface)."""
    pts = [(l['z'] - z0, l['ws'] / 3.6, l['wd']) for l in prof if l.get('ws') is not None and l.get('wd') is not None and l.get('z') is not None]
    if len(pts) < 3:
        return None
    pts.sort()
    def uv(zt):
        for a, b in zip(pts, pts[1:]):
            if a[0] <= zt <= b[0]:
                w = (zt - a[0]) / max(b[0] - a[0], 1)
                ua, va = -a[1] * math.sin(math.radians(a[2])), -a[1] * math.cos(math.radians(a[2]))
                ub, vb = -b[1] * math.sin(math.radians(b[2])), -b[1] * math.cos(math.radians(b[2]))
                return ua + w * (ub - ua), va + w * (vb - va)
        return None
    lo, hi = uv(max(pts[0][0], 10)), uv(6000)
    return None if lo is None or hi is None else round(math.hypot(hi[0] - lo[0], hi[1] - lo[1]), 1)


def rh(t, td):
    if t is None or td is None:
        return None
    es = lambda x: 6.112 * math.exp(17.67 * x / (x + 243.5))
    return round(100 * es(td) / es(t), 1)


def main():
    t0 = time.time()
    files = sorted(glob.glob(f'{IN}/val_*.nc'))
    os.makedirs(OUT, exist_ok=True)
    points, profiles, areas, rows, keys = [], [], [], [], []
    for path in files:
        run = Run(path)
        init = run.init.strftime('%Y-%m-%dT%HZ')
        lat, lon = run.lat, run.lon
        for k, lead in enumerate(run.ds.lead.values.tolist()):
            valid = (run.init + dt.timedelta(hours=lead)).strftime('%Y-%m-%dT%H:%MZ')
            d = derive(run, k)
            s = d['sfc']
            cape, cape_src, cin = d.get('provider_cape', (None, None, None))
            tp = run.get(k, ['tp'])
            w700 = run.pl(k, 'w', 700)
            for name, (wmo, la, lo) in ST.items():
                u, v = bilinear(lat, lon, s['u10'], la, lo), bilinear(lat, lon, s['v10'], la, lo)
                points.append(dict(model=run.model, init=init, lead=lead, valid=valid, station=name,
                                   t2=bilinear(lat, lon, s['t2'], la, lo), td2=bilinear(lat, lon, s['td2'], la, lo),
                                   msl=bilinear(lat, lon, s['msl'], la, lo), sp=bilinear(lat, lon, s['sp'], la, lo),
                                   u10=u, v10=v, orog=bilinear(lat, lon, s['orog'], la, lo), orog_method=s['orog_method'],
                                   cape=bilinear(lat, lon, cape, la, lo), cape_src=cape_src, cin=bilinear(lat, lon, cin, la, lo),
                                   tp=bilinear(lat, lon, tp, la, lo)))
            for a, b in AREAS.items():
                areas.append(dict(model=run.model, init=init, lead=lead, valid=valid, area=a, cape_src=cape_src,
                                  cape_max=box(lat, lon, cape, b, np.nanmax), cape_p90=box(lat, lon, cape, b, lambda x: np.nanpercentile(x, 90)),
                                  cin_max_inhib=box(lat, lon, cin, b, np.nanmin) if cin is not None else None,
                                  conv10_max=box(lat, lon, None if d['div10'] is None else -d['div10'] * 1e5, b, np.nanmax),
                                  mfc_max=box(lat, lon, None if d['mfc2'] is None else -d['mfc2'] * 1e7, b, np.nanmax),
                                  w700_min=box(lat, lon, w700, b, np.nanmin), tp_max=box(lat, lon, tp, b, np.nanmax),
                                  td2_max=box(lat, lon, s['td2'], b, np.nanmax)))
            for name in PROFILE_ST:
                _, la, lo = ST[name]
                j, i, gla, glo, dist = nearest(lat, lon, la, lo)
                rid = f'{run.model}|{init}|{lead}|{name}'
                rows.append(profile_row(run, k, j, i, s, d['lv'], rid)); keys.append((rid, gla, glo, dist))
        run.ds.close()
        print(f'{os.path.basename(path)}: {len(run.ds.lead)} leads', flush=True)
    res = run_parcels(rows)
    for rid, gla, glo, dist in keys:
        model, init, lead, name = rid.split('|')
        r = res.get(rid, {})
        prof = r.get('profile') or []
        z0 = prof[0]['z'] if prof else None
        lvl = {round(l['p']): l for l in prof if l.get('p') is not None}
        lap = None
        if 700 in lvl and 500 in lvl and lvl[700].get('z') is not None and lvl[500].get('z') is not None:
            lap = round((lvl[700]['t'] - lvl[500]['t']) / ((lvl[500]['z'] - lvl[700]['z']) / 1000), 2)
        profiles.append(dict(model=model, init=init, lead=int(lead), station=name, grid_lat=gla, grid_lon=glo, grid_km=dist,
                             ok=r.get('ok', False), reason=r.get('reason'), below_ground=r.get('below_ground'),
                             sb=r.get('sb'), ml=r.get('ml'), mu=r.get('mu'), entraining_sb=r.get('entraining_sb'),
                             convective_temperature=r.get('convective_temperature'), hail_growth_zone=r.get('hail_growth_zone'),
                             lapse_700_500=lap, rh850=rh(lvl.get(850, {}).get('t'), lvl.get(850, {}).get('td')),
                             rh700=rh(lvl.get(700, {}).get('t'), lvl.get(700, {}).get('td')), rh500=rh(lvl.get(500, {}).get('t'), lvl.get(500, {}).get('td')),
                             td850=lvl.get(850, {}).get('td'), shear06=shear06(prof, z0) if z0 is not None else None, z_sfc=z0))
    for nm, obj in (('points', points), ('profiles', profiles), ('areas', areas)):
        with gzip.open(f'{OUT}/{nm}.json.gz', 'wt') as f:
            json.dump(obj, f, separators=(',', ':'))
    meta = dict(files=len(files), points=len(points), profiles=len(profiles), ok_profiles=sum(p['ok'] for p in profiles),
                areas=len(areas), seconds=round(time.time() - t0), note='original forecasts only; observations joined elsewhere')
    json.dump(meta, open(f'{OUT}/meta.json', 'w'), indent=1)
    print(meta)


if __name__ == '__main__':
    main()
