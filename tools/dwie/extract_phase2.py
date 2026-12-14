#!/usr/bin/env python3
"""DWIE Phase 2 extraction (versioned dataset 'dwie-p2-v1'): every archived run, the 127 originals, the night
supplements (valn_) and the forward runs. Forecast data only (no observations). Adds to Phase 0's series:
  - profile rows at 7 stations for EVERY step (day and night), for dwie/diagnostics.js (MetPy-validated parcels);
  - area series: 850 hPa wind maximum (low-level jet proxy), 850 hPa moisture flux (mean magnitude and direction),
    MSL pressure minimum and its position, 10 m wind components at coastal and inland reference points.
Usage: SYN_IN=/tmp/arch SYN_OUT=/tmp/p2 python3 tools/dwie/extract_phase2.py
"""
import glob, gzip, json, math, os, sys, time, datetime as dt
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'synoptic'))
from analyse import Run, derive, profile_row, nearest
from extract_validation import ST, PROFILE_ST, AREAS, bilinear, box

IN = os.environ.get('SYN_IN', 'data/validation'); OUT = os.environ.get('SYN_OUT', 'out/dwie-p2')
COAST_INLAND = {'coast_brisbane': (-27.40, 153.20), 'coast_sunshine': (-26.60, 153.15), 'inland_ipswich': (-27.60, 152.70), 'inland_gatton': (-27.55, 152.30), 'escarpment': (-27.55, 152.00)}


def main():
    t0 = time.time()
    files = sorted(glob.glob(f'{IN}/val_*.nc') + glob.glob(f'{IN}/valn_*.nc'))
    os.makedirs(OUT, exist_ok=True)
    points, areas, rows, keys = [], [], [], []
    for path in files:
        run = Run(path); kind = 'night_supplement' if os.path.basename(path).startswith('valn_') else 'run'
        init = run.init.strftime('%Y-%m-%dT%HZ'); lat, lon = run.lat, run.lon
        for k, lead in enumerate(run.ds.lead.values.tolist()):
            valid = (run.init + dt.timedelta(hours=lead)).strftime('%Y-%m-%dT%H:%MZ')
            d = derive(run, k); s = d['sfc']
            cape, cape_src, cin = d.get('provider_cape', (None, None, None))
            tp = run.get(k, ['tp']); w700 = run.pl(k, 'w', 700)
            u850, v850 = run.pl(k, 'u', 850), run.pl(k, 'v', 850)
            q850 = run.pl(k, 'q', 850)
            if q850 is None and run.pl(k, 'r', 850) is not None:     # GFS: q from RH and T (stated)
                t8 = run.pl(k, 't', 850) - 273.15; e = run.pl(k, 'r', 850) / 100 * 6.112 * np.exp(17.67 * t8 / (t8 + 243.5)); q850 = 0.622 * e / (850 - 0.378 * e)
            ws850 = None if u850 is None else np.hypot(u850, v850) * 3.6
            for name, (wmo, la, lo) in ST.items():
                points.append(dict(model=run.model, init=init, lead=lead, valid=valid, station=name, src=kind,
                                   t2=bilinear(lat, lon, s['t2'], la, lo), td2=bilinear(lat, lon, s['td2'], la, lo), msl=bilinear(lat, lon, s['msl'], la, lo),
                                   sp=bilinear(lat, lon, s['sp'], la, lo), u10=bilinear(lat, lon, s['u10'], la, lo), v10=bilinear(lat, lon, s['v10'], la, lo),
                                   orog=bilinear(lat, lon, s['orog'], la, lo), orog_method=s['orog_method'], tp=bilinear(lat, lon, tp, la, lo),
                                   u850=bilinear(lat, lon, u850, la, lo), v850=bilinear(lat, lon, v850, la, lo)))
            ref = {n: (bilinear(lat, lon, s['u10'], la, lo), bilinear(lat, lon, s['v10'], la, lo), bilinear(lat, lon, s['t2'], la, lo), bilinear(lat, lon, s['msl'], la, lo)) for n, (la, lo) in COAST_INLAND.items()}
            for a, b in AREAS.items():
                rec = dict(model=run.model, init=init, lead=lead, valid=valid, area=a, src=kind, cape_src=cape_src,
                           cape_max=box(lat, lon, cape, b, np.nanmax), cin_max_inhib=box(lat, lon, cin, b, np.nanmin) if cin is not None else None,
                           conv10_max=box(lat, lon, None if d['div10'] is None else -d['div10'] * 1e5, b, np.nanmax),
                           mfc_max=box(lat, lon, None if d['mfc2'] is None else -d['mfc2'] * 1e7, b, np.nanmax),
                           w700_min=box(lat, lon, w700, b, np.nanmin), tp_max=box(lat, lon, tp, b, np.nanmax), td2_max=box(lat, lon, s['td2'], b, np.nanmax),
                           llj850_max_kmh=box(lat, lon, ws850, b, np.nanmax), msl_min=box(lat, lon, s['msl'], b, np.nanmin))
                if q850 is not None and u850 is not None:
                    jj = np.where((lat >= b[0]) & (lat <= b[1]))[0]; ii = np.where((lon >= b[2]) & (lon <= b[3]))[0]
                    qu, qv = float(np.nanmean((q850 * u850)[np.ix_(jj, ii)])), float(np.nanmean((q850 * v850)[np.ix_(jj, ii)]))
                    rec['qflux850_gkg_ms'] = round(1000 * math.hypot(qu, qv), 2); rec['qflux850_from_deg'] = round((math.degrees(math.atan2(-qu, -qv)) + 360) % 360)
                areas.append(rec)
            areas.append(dict(model=run.model, init=init, lead=lead, valid=valid, area='reference_points', src=kind, ref=ref))
            for name in PROFILE_ST:
                _, la, lo = ST[name]
                j, i, gla, glo, dist = nearest(lat, lon, la, lo)
                rid = f'{run.model}|{init}|{lead}|{name}|{kind}'
                rows.append(profile_row(run, k, j, i, s, d['lv'], rid)); keys.append(dict(id=rid, grid_lat=gla, grid_lon=glo, grid_km=dist, valid=valid))
        run.ds.close()
    json.dump(rows, open(f'{OUT}/rows.json', 'w')); json.dump(keys, open(f'{OUT}/keys.json', 'w'))
    for nm, obj in (('points', points), ('areas', areas)):
        with gzip.open(f'{OUT}/{nm}.json.gz', 'wt') as f: json.dump(obj, f, separators=(',', ':'))
    meta = dict(dataset='dwie-p2-v1', files=len(files), night_supplements=sum(1 for f in files if os.path.basename(f).startswith('valn_')),
                points=len(points), areas=len(areas), profile_rows=len(rows), seconds=round(time.time() - t0), note='original forecasts only')
    json.dump(meta, open(f'{OUT}/meta.json', 'w'), indent=1); print(meta)


if __name__ == '__main__':
    main()
