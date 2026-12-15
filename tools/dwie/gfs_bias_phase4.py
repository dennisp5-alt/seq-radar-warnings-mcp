# Phase 4E: GFS daytime 2 m dew-point bias, further strata (development days only; observations read locally, only
# statistics written). Adds: diagnosed boundary-layer depth (GFS's own profile, blml-1 θv method), coastal vs inland,
# synoptic regime from the model 850 hPa wind (onshore E–SE vs westerly), and model-vs-model mixing depth contrast.
# Usage: python3 -I tools/dwie/gfs_bias_phase4.py /tmp/p2/points.json.gz /tmp/dwie0/obs3h.json /tmp/p4/bl.json out.json
import sys, json, gzip, math, datetime as dt, collections
LAST_VALID = '2026-12-10T13:00Z'   # 10 Dec 23:00 AEST: nothing later (11 Dec excluded, hold-out from 12 Dec)
pts, obsf, blf, out = sys.argv[1:5]
PT = json.load(gzip.open(pts)); OBS = json.load(open(obsf)); BL = json.load(open(blf))
obs = {(o['station'], o['valid']): o for o in OBS if not o.get('flag') and o['valid'] <= LAST_VALID}
hour = lambda v: (dt.datetime.strptime(v, '%Y-%m-%dT%H:%MZ') + dt.timedelta(hours=10)).hour
COAST = {'brisbane', 'sunshine', 'archerfield', 'brisbanecity', 'nambour'}
st = lambda e: {'n': len(e), 'bias': round(sum(e) / len(e), 2), 'mae': round(sum(abs(x) for x in e) / len(e), 2)} if len(e) >= 15 else {'n': len(e)}
S = collections.defaultdict(list); paired = collections.defaultdict(list)
for p in PT:
    if p['model'] != 'gfs' or p['src'] != 'run' or p['td2'] is None or p['valid'] > LAST_VALID or not (10 <= hour(p['valid']) <= 16): continue
    o = obs.get((p['station'], p['valid']))
    if not o or o['td'] is None: continue
    e = p['td2'] - o['td']
    blg = BL.get(f"gfs|{p['init']}|{p['station']}|{p['valid']}")
    if blg is not None: S[('GFS diagnosed BL depth', '< 1500 m' if blg < 1500 else '1500-2200 m' if blg < 2200 else '≥ 2200 m')].append(e)
    else: S[('GFS diagnosed BL depth', 'not available (no profile at this step)')].append(e)
    S[('location', 'coastal' if p['station'] in COAST else 'inland')].append(e)
    if p.get('u850') is not None and p.get('v850') is not None:
        d = (math.degrees(math.atan2(-p['u850'], -p['v850'])) + 360) % 360
        S[('regime (model 850 hPa wind from)', 'onshore NE–SE (45–160°)' if 45 <= d <= 160 else 'westerly W–NW (225–330°)' if 225 <= d <= 330 else 'other')].append(e)
# IFS vs GFS diagnosed depth at the same station and valid time (both models' own profiles)
by = collections.defaultdict(dict)
for k, v in BL.items():
    m, init, s, valid = k.split('|')
    if valid <= LAST_VALID: by[(s, valid)].setdefault(m, []).append(v)
diff = [sum(d['gfs']) / len(d['gfs']) - sum(d['ecmwf']) / len(d['ecmwf']) for d in by.values() if 'gfs' in d and 'ecmwf' in d]
res = {'strata': {f'{a}|{b}': st(v) for (a, b), v in sorted(S.items())},
       'gfs_minus_ifs_bl_depth_m': {'n': len(diff), 'median': round(sorted(diff)[len(diff) // 2]) if diff else None, 'share_gfs_deeper': round(sum(1 for x in diff if x > 0) / len(diff), 2) if diff else None}}
json.dump(res, open(out, 'w'), indent=1); print(json.dumps(res, indent=1))
