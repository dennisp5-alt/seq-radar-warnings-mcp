# Phase 3 exploratory analysis (night inversions, terrain method check on development days, GFS moisture strata).
# Inputs are local copies: /tmp/p2/points.json.gz (archive model points) and /tmp/dwie0/obs3h.json (observations read
# from D1, never published). Only aggregate statistics are written. Development days only: nothing after
# 10 Dec 23:00 AEST (11 Dec was exposed in the leakage incident; the hold-out from 12 Dec stays sealed).
import gzip, json, math, sys, datetime as dt, collections, statistics as stt
sys.path.insert(0, '/home/claude/seq-radar-warnings-mcp/tools/dwie')
PT = json.load(gzip.open('/tmp/p2/points.json.gz')); OBS = json.load(open('/tmp/dwie0/obs3h.json'))
LAST_VALID = '2026-12-10T13:00Z'
H = {'toowoomba': 640.9, 'oakey': 405.7, 'gatton': 89.0, 'warwick': 475.4, 'amberley': 24.2, 'dalby': 346.2, 'kingaroy': 433.7, 'archerfield': 12.5, 'brisbanecity': 8.1,
     'greenbank': 41.5, 'beaudesert': 47.8, 'brisbane': 4.5, 'applethorpe': 871.6, 'sunshine': 3.4, 'nambour': 53.2, 'wellcamp': 431, 'anduramba': 727}
ESC = {'toowoomba', 'anduramba', 'applethorpe', 'warwick', 'oakey', 'wellcamp', 'dalby', 'kingaroy'}
hour = lambda v: (dt.datetime.strptime(v, '%Y-%m-%dT%H:%MZ') + dt.timedelta(hours=10)).hour
obs = {(o['station'], o['valid']): o for o in OBS if not o.get('flag') and o['valid'] <= LAST_VALID}
st = lambda e: {'n': len(e), 'bias': round(sum(e) / len(e), 2), 'mae': round(sum(abs(x) for x in e) / len(e), 2)} if len(e) >= 15 else {'n': len(e)}
out = {}

# (1) Night inversions: Toowoomba (641 m) minus Gatton (89 m) at 1 am and 4 am AEST. A well-mixed atmosphere
# (6.5 K/km) gives about -3.6 C; values near zero or positive mean a valley inversion (Gatton colder).
inv = []
for (s, v), o in obs.items():
    if s != 'toowoomba' or hour(v) not in (1, 4): continue
    g = obs.get(('gatton', v))
    if g and o['t'] is not None and g['t'] is not None: inv.append((v, o['t'] - g['t'], o.get('wind'), g.get('wind')))
d = [x[1] for x in inv]
cls = lambda x: 'strong inversion (Twb ≥ Gatton +1)' if x >= 1 else 'weak/isothermal (−2 to +1)' if x >= -2 else 'mixed (< −2)'
out['night_inversion'] = {'n_nights_steps': len(d), 'well_mixed_expectation_c': round(-6.5 * (640.9 - 89) / 1000, 1),
    'twb_minus_gatton_c': {'median': round(stt.median(d), 1), 'p10': round(sorted(d)[len(d) // 10], 1), 'p90': round(sorted(d)[9 * len(d) // 10], 1)},
    'classes': dict(collections.Counter(cls(x) for x in d)),
    'gatton_wind_kmh_median_by_class': {k: stt.median([x[3] for x in inv if cls(x[1]) == k and x[3] is not None] or [float('nan')]) for k in set(map(cls, d))}}
klass = {v: cls(x) for v, x, *_ in inv}
# Model errors at Toowoomba and Gatton at night, raw vs a 6.5 K/km correction, split by the observed inversion class.
err = collections.defaultdict(list)
for p in PT:
    if p['src'] != 'run' or p['valid'] > LAST_VALID or p['station'] not in ('toowoomba', 'gatton') or p['t2'] is None or p['orog'] is None: continue
    k = klass.get(p['valid']); o = obs.get((p['station'], p['valid']))
    if not k or not o or o['t'] is None: continue
    dz = (H[p['station']] - p['orog']) / 1000
    err[(p['model'], p['station'], k, 'raw')].append(p['t2'] - o['t'])
    err[(p['model'], p['station'], k, '6.5 K/km')].append(p['t2'] - 6.5 * dz - o['t'])
out['night_model_T_error_by_inversion'] = {'|'.join(k): st(v) for k, v in sorted(err.items())}

# (2) The frozen daytime method (dwie/terrain.js, terrain-day-1) on development days: 10 am, 1 pm, 4 pm AEST.
fz = collections.defaultdict(list)
for p in PT:
    if p['src'] != 'run' or p['valid'] > LAST_VALID or p['t2'] is None or p['orog'] is None or p['station'] not in H: continue
    h = hour(p['valid']); o = obs.get((p['station'], p['valid']))
    if not o or o['t'] is None: continue
    dz_m = H[p['station']] - p['orog']; grp = 'downs' if p['station'] in ESC else 'lowland_coast'
    day = 10 <= h <= 16
    adj = -6.5 * dz_m / 1000 if day and abs(dz_m) <= 600 else 0.0
    w = 'day' if day else 'night'
    fz[(p['model'], grp, w, 'raw')].append(p['t2'] - o['t']); fz[(p['model'], grp, w, 'terrain-day-1')].append(p['t2'] + adj - o['t'])
    if p['station'] == 'toowoomba':
        fz[(p['model'], 'toowoomba', w, 'raw')].append(p['t2'] - o['t']); fz[(p['model'], 'toowoomba', w, 'terrain-day-1')].append(p['t2'] + adj - o['t'])
out['terrain_day_1_development_check'] = {'|'.join(k): st(v) for k, v in sorted(fz.items())}

# (3) GFS 2 m dew point bias: further strata (daytime 10 am - 4 pm only, development days).
S = collections.defaultdict(list)
for p in PT:
    if p['model'] != 'gfs' or p['src'] != 'run' or p['td2'] is None or p['valid'] > LAST_VALID or not (10 <= hour(p['valid']) <= 16): continue
    o = obs.get((p['station'], p['valid']))
    if not o or o['td'] is None or o['t'] is None: continue
    e = p['td2'] - o['td']; dd = o['t'] - o['td']
    ws = math.hypot(p['u10'], p['v10']) * 3.6 if p['u10'] is not None else None
    w850 = math.hypot(p['u850'], p['v850']) * 3.6 if p.get('u850') is not None else None
    keys = [('observed dew-point depression', '< 8 C (moist)' if dd < 8 else '8-14 C' if dd < 14 else '≥ 14 C (dry, deep mixing)'),
            ('observed Td', '< 14 C' if o['td'] < 14 else '14-18 C' if o['td'] < 18 else '≥ 18 C'),
            ('model 10 m wind', '< 10 km/h' if ws is not None and ws < 10 else '10-20 km/h' if ws is not None and ws < 20 else '≥ 20 km/h'),
            ('model 850 hPa wind (mixing down)', '< 20 km/h' if w850 is not None and w850 < 20 else '20-40 km/h' if w850 is not None and w850 < 40 else '≥ 40 km/h'),
            ('model T2 error sign', 'model too warm (> +1)' if p['t2'] - o['t'] > 1 else 'model too cool (< −1)' if p['t2'] - o['t'] < -1 else 'within 1'),
            ('init cycle', p['init'][-3:-1] + ' UTC'),
            ('lead', '0-11 h' if p['lead'] < 12 else '12-23 h' if p['lead'] < 24 else '24+ h')]
    for k in keys: S[k].append(e)
out['gfs_td_bias_daytime_strata'] = {f'{a}|{b}': st(v) for (a, b), v in sorted(S.items())}
json.dump(out, open('/tmp/p3/results3.json', 'w'), indent=1, default=str)
print(json.dumps(out, indent=1, default=str)[:6000])
