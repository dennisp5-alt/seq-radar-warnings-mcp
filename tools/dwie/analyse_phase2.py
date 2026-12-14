# Phase 2 exploratory analysis as run on 14 Dec 2026 (inputs were local copies: /tmp/p2 = tools/dwie/extract_phase2.py output, /tmp/dwie0/obs3h.json = observations read from D1, not published).
import gzip, json, math, statistics as stt, datetime as dt, collections
P = json.load(gzip.open('/tmp/p2/profiles.json.gz')); P0 = {(x['model'], x['init'], x['lead'], x['station']): x for x in json.load(gzip.open('/home/claude/seq-radar-warnings-mcp/docs/synoptic/dwie0/profiles.json.gz'))}; A = json.load(gzip.open('/tmp/p2/areas.json.gz')); PT = json.load(gzip.open('/tmp/p2/points.json.gz'))
OBS = json.load(open('/tmp/dwie0/obs3h.json'))
LAST_VALID = '2026-12-10T13:00Z'   # 10 Dec 23:00 AEST: nothing later (11 Dec exposed, hold-out from 12 Dec)
def aest_day(v): return (dt.datetime.strptime(v, '%Y-%m-%dT%H:%MZ') + dt.timedelta(hours=10)).date().isoformat()
def hour_aest(v): return (dt.datetime.strptime(v, '%Y-%m-%dT%H:%MZ') + dt.timedelta(hours=10)).hour
LBL = {}
for d in ['2026-11-15','2026-11-16','2026-11-29','2026-12-05','2026-12-07','2026-12-09']: LBL[d] = 'local'
for d in ['2026-11-24','2026-11-25','2026-11-26','2026-12-06']: LBL[d] = 'uncertain'
LBL['2026-12-10'] = 'displaced'; LBL['2026-12-08'] = 'continuation'
for k in range(26):
    d = (dt.date(2026,11,15) + dt.timedelta(k)).isoformat(); LBL.setdefault(d, 'quiet')
PH0 = {'2026-11-15':'storm (nocturnal)','2026-11-16':'storm','2026-11-21':'uncertain','2026-11-24':'displaced (warning only)','2026-11-25':'quiet (hard case)','2026-11-26':'quiet','2026-11-27':'uncertain','2026-11-28':'displaced (warning, 11.2 mm/h Gatton)','2026-11-29':'storm','2026-12-03':'displaced (warning only)','2026-12-04':'quiet (hard case)','2026-12-05':'storm','2026-12-06':'quiet (hard case)','2026-12-07':'storm','2026-12-08':'nocturnal continuation','2026-12-09':'storm','2026-12-10':'failed initiation (hard case)'}
out = {'labels': {d: {'protocol': LBL[d], 'phase0': PH0.get(d, 'quiet')} for d in sorted(LBL)}}
iso = lambda s: s.replace('Z', ':00Z') if len(s) == 14 else s
# index helpers
prof = collections.defaultdict(dict)
for p in P: prof[(p['model'], p['init'], p['station'])][p['valid']] = p
area = collections.defaultdict(dict)
for a in A:
    if a['area'] != 'reference_points': area[(a['model'], a['init'], a['area'])][a['valid']] = a
refp = {(a['model'], a['init'], a['valid']): a['ref'] for a in A if a['area'] == 'reference_points'}
def morning_init(day):  # 12 UTC run of the day before (7 am issuance)
    return (dt.date.fromisoformat(day) - dt.timedelta(1)).strftime('%Y-%m-%dT12Z')
def V(day, h_utc, plus=0):
    return (dt.datetime.fromisoformat(day) + dt.timedelta(days=plus, hours=h_utc)).strftime('%Y-%m-%dT%H:%MZ')
g = lambda x, *ks: (lambda v: v)(__import__('functools').reduce(lambda o, k: (o or {}).get(k) if isinstance(o, dict) else None, ks, x))
def pct(vals, v):
    vals = sorted(x for x in vals if x is not None)
    return None if v is None or not vals else round(100 * sum(1 for x in vals if x <= v) / len(vals))

# ---------------- (1) night and elevated convection
nights = {}
for day in sorted(LBL):
    if day > '2026-12-10': continue
    init = morning_init(day)
    for vh in (15, 18):   # 01:00 and 04:00 AEST on D+1
        v = V(day, vh)
        if v > '2026-12-10T18:00Z': continue
        row = {'day': day, 'label': LBL[day], 'valid': v, 'aest': f'{(vh+10)%24:02d}:00 next day'}
        for st in ('toowoomba', 'dalby', 'warwick', 'gatton'):
            p = prof.get(('ecmwf', init, st), {}).get(v)
            if not p: continue
            d = p['d']
            row[st] = dict(mu_cape=g(d, 'mu', 'cape'), mu_cin=g(d, 'mu', 'cin'), mu_start=g(d, 'mu', 'start_hpa'), sb_cape=g(d, 'sb', 'cape'), sb_cin=g(d, 'sb', 'cin'),
                           elevated=g(d, 'elevated_instability', 'elevated'), stable_sfc=g(d, 'elevated_instability', 'surface_stable_layer'), llj=g(d, 'llj_850', 'kmh'),
                           corfidi_down=g(d, 'corfidi', 'downwind'), shear06=g(d, 'shear_0_6km', 'kmh'), pw=g(d, 'precipitable_water', 'mm'))
        a = area.get(('ecmwf', init, 'downs'), {}).get(v)
        if a: row['downs'] = {k: a.get(k) for k in ('llj850_max_kmh', 'qflux850_gkg_ms', 'qflux850_from_deg', 'conv10_max', 'mfc_max', 'w700_min', 'cape_max')}
        nights[(day, vh)] = row
def nstat(key, fn):
    vals = [fn(r) for (d, vh), r in nights.items() if r['label'] == 'quiet']
    return [x for x in vals if x is not None]
bench = {'2026-11-15': 'storms 17-18 AEST, heavy rain 23:00 15 Nov to 00:00 16 Nov', '2026-11-28': 'heavy rain 01:00-05:00 AEST 29 Nov (counted on 29 Nov)', '2026-12-07': 'storms 22:14, signature at Oakey 01:00 AEST 8 Dec (counted once, on 7 Dec)'}
F = {'downs_llj': lambda r: g(r, 'downs', 'llj850_max_kmh'), 'downs_qflux': lambda r: g(r, 'downs', 'qflux850_gkg_ms'), 'downs_conv': lambda r: g(r, 'downs', 'conv10_max'),
     'downs_w700': lambda r: g(r, 'downs', 'w700_min'), 'twb_mu_cape': lambda r: g(r, 'toowoomba', 'mu_cape'), 'dalby_mu_cape': lambda r: g(r, 'dalby', 'mu_cape'),
     'twb_sb_cin': lambda r: g(r, 'toowoomba', 'sb_cin'), 'twb_pw': lambda r: g(r, 'toowoomba', 'pw')}
out['night'] = {'benchmarks': {}, 'quiet_nights_n': len([1 for r in nights.values() if r['label'] == 'quiet'])}
for day, why in bench.items():
    for vh in (15, 18):
        r = nights.get((day, vh))
        if not r: continue
        out['night']['benchmarks'][f'{day} {r["aest"]}'] = {'why': why, 'values': {k: f(r) for k, f in F.items()},
            'percentile_vs_quiet_nights': {k: pct(nstat(k, f), f(r)) for k, f in F.items()},
            'elevated_any': any(g(r, s, 'elevated') for s in ('toowoomba', 'dalby', 'warwick', 'gatton')),
            'stations': {s: r.get(s) for s in ('toowoomba', 'dalby', 'warwick')}, 'qflux_from_deg': g(r, 'downs', 'qflux850_from_deg')}
out['night']['quiet_medians'] = {k: (round(stt.median(nstat(k, f)), 2) if nstat(k, f) else None) for k, f in F.items()}
out['night']['elevated_fraction'] = {lab: round(sum(1 for r in nights.values() if r['label'] == lab and any(g(r, s, 'elevated') for s in ('toowoomba', 'dalby', 'warwick', 'gatton'))) / max(1, sum(1 for r in nights.values() if r['label'] == lab)), 2) for lab in ('quiet', 'local', 'uncertain')}

# ---------------- (2) regional ingredients, overlap, displacement, storm motion, sea breeze and southerly changes
AREAS = ['downs', 'lockyer_ipswich', 'brisbane', 'sunshine_coast']; REP = {'downs': 'toowoomba', 'lockyer_ipswich': 'gatton', 'brisbane': 'brisbane', 'sunshine_coast': 'nambour'}
clim = {}
for ar in AREAS:
    for f in ('conv10_max', 'w700_min', 'mfc_max'):
        clim[(ar, f)] = sorted(x[f] for (m, i, a2), vv in area.items() if m == 'ecmwf' and a2 == ar for v, x in vv.items() if hour_aest(v) in (13, 16) and aest_day(v) <= '2026-12-10' and x.get(f) is not None)
def q(lst, p): return lst[int(p * (len(lst) - 1))] if lst else None
reg = {}
for day in sorted(LBL):
    init = morning_init(day); rec = {}
    for ar in AREAS:
        best = None
        for vh in (3, 6):
            v = V(day, vh); a = area.get(('ecmwf', init, ar), {}).get(v); p = prof.get(('ecmwf', init, REP[ar]), {}).get(v)
            if not a: continue
            ing = {'instability': (a.get('cape_max') or 0) >= 1000, 'convergence': a.get('conv10_max') is not None and a['conv10_max'] >= q(clim[(ar, 'conv10_max')], 0.75),
                   'ascent_700': a.get('w700_min') is not None and a['w700_min'] <= q(clim[(ar, 'w700_min')], 0.25),
                   'moist_mid_levels': (lambda r0: r0 is not None and r0.get('rh500') is not None and r0['rh500'] >= 20)(P0.get(('ecmwf', init, (dt.datetime.strptime(v, '%Y-%m-%dT%H:%MZ') - dt.datetime.strptime(init, '%Y-%m-%dT%HZ')).seconds // 3600 + (dt.datetime.strptime(v, '%Y-%m-%dT%H:%MZ') - dt.datetime.strptime(init, '%Y-%m-%dT%HZ')).days * 24, REP[ar]))),
                   'entrainment_ok': p is not None and (g(p, 'd', 'entraining_cape', 'value') or 0) >= 300}
            n = sum(ing.values())
            if best is None or n > best['overlap']: best = {'valid': v, 'overlap': n, 'ingredients': ing, 'cape_max': a.get('cape_max'), 'conv': a.get('conv10_max'), 'w700': a.get('w700_min')}
        rec[ar] = best
    # storm motion and sea breeze at 16 AEST
    p = prof.get(('ecmwf', init, 'toowoomba'), {}).get(V(day, 6))
    rp = refp.get(('ecmwf', init, V(day, 6))); rp9 = refp.get(('ecmwf', init, V(day, 9))); rp3 = refp.get(('ecmwf', init, V(day, 3)))
    sea = None
    if rp and rp3:
        uc, vc = rp['coast_brisbane'][0], rp['coast_brisbane'][1]
        sea = {'coast_wind_16': {'u': round(uc, 1), 'v': round(vc, 1)}, 'onshore_east_component_ms': round(-uc, 1), 'onshore': uc < -1}
    south = None
    if rp and rp9:
        dv = rp9['coast_brisbane'][1] - rp['coast_brisbane'][1]; dp = rp9['coast_brisbane'][3] - rp['coast_brisbane'][3]; dT = rp9['coast_brisbane'][2] - rp['coast_brisbane'][2]
        south = {'v_change_16_to_19': round(dv, 1), 'msl_change': round(dp, 1), 't_change': round(dT, 1), 'southerly_change_signal': dv > 3 and dp > 0.5}
    reg[day] = {'label': LBL[day], 'areas': rec, 'bunkers': g(p, 'd', 'bunkers') if p else None, 'corfidi': g(p, 'd', 'corfidi') if p else None, 'sea_breeze_brisbane': sea, 'southerly_change': south}
out['regional'] = reg
by = collections.defaultdict(list)
for d, r in reg.items():
    for ar in AREAS:
        if r['areas'].get(ar): by[(r['label'], ar)].append(r['areas'][ar]['overlap'])
out['regional_overlap_mean'] = {f'{l}|{ar}': round(sum(v) / len(v), 2) for (l, ar), v in by.items()}

# ---------------- (3) terrain
OFFICIAL = {'toowoomba': 640.9, 'oakey': 405.7, 'gatton': 89.0, 'warwick': 475.4, 'amberley': 24.2, 'dalby': 346.2, 'kingaroy': 433.7, 'archerfield': 12.5, 'brisbanecity': 8.1,
            'greenbank': 41.5, 'beaudesert': 47.8, 'brisbane': 4.5, 'applethorpe': 871.6, 'sunshine': 3.4, 'nambour': 53.2}
DEM = dict(zip(['toowoomba','wellcamp','oakey','gatton','anduramba','warwick','amberley','dalby','kingaroy','archerfield','brisbanecity','greenbank','beaudesert','brisbane','applethorpe','sunshine','nambour'], [634,431,407,91,727,480,26,346,433,12,12,41,50,3,874,3,55]))
obs = {(o['station'], o['valid']): o for o in OBS if not o.get('flag') and o['valid'] <= LAST_VALID}
orog = collections.defaultdict(list)
for p in PT:
    if p['orog'] is not None: orog[(p['model'], p['station'])].append(p['orog'])
terr = {}
for st in DEM:
    terr[st] = {'official_bom_m': OFFICIAL.get(st), 'dem_m': DEM[st], 'height_source': 'BOM station list' if st in OFFICIAL else 'Copernicus DEM (no BOM height listed)',
                'ecmwf_orog_m': round(stt.median(orog[('ecmwf', st)])) if orog[('ecmwf', st)] else None, 'ecmwf_orog_method': 'derived from MSL and surface pressure (ECMWF open data has no orography)',
                'gfs_orog_m': round(stt.median(orog[('gfs', st)])) if orog[('gfs', st)] else None}
def errs(model, var, adj, window, stations=None):
    e = []
    for p in PT:
        if p['model'] != model or p[var] is None or p['orog'] is None or p['valid'] > LAST_VALID: continue
        if stations and p['station'] not in stations: continue
        h = hour_aest(p['valid'])
        if window == 'day' and h not in (10, 13, 16): continue
        if window == 'night' and h not in (1, 4, 22): continue
        o = obs.get((p['station'], p['valid']))
        if not o or o['t' if var == 't2' else 'td'] is None: continue
        H = OFFICIAL.get(p['station'], DEM[p['station']]); dz = (H - p['orog']) / 1000
        f = p[var] - (adj * dz if adj else 0)
        e.append(f - o['t' if var == 't2' else 'td'])
    return {'n': len(e), 'bias': round(sum(e) / len(e), 2) if e else None, 'mae': round(sum(abs(x) for x in e) / len(e), 2) if e else None}
ESC = ['toowoomba', 'anduramba', 'applethorpe', 'warwick', 'oakey', 'wellcamp', 'dalby', 'kingaroy']; LOW = ['gatton', 'amberley', 'archerfield', 'brisbanecity', 'greenbank', 'beaudesert', 'brisbane', 'sunshine', 'nambour']
tv = {}
for model in ('ecmwf', 'gfs'):
    for grp, sts in (('downs', ESC), ('lowland_coast', LOW), ('toowoomba_only', ['toowoomba'])):
        for win in ('day', 'night'):
            tv[f'{model}|{grp}|{win}'] = {'T_raw': errs(model, 't2', 0, win, sts), 'T_6.5': errs(model, 't2', 6.5, win, sts), 'Td_raw': errs(model, 'td2', 0, win, sts), 'Td_2.0': errs(model, 'td2', 2.0, win, sts)}
out['terrain'] = {'heights': terr, 'validation': tv}

# ---------------- (4) moisture verification strata (exploratory days only)
def strata(model):
    S = collections.defaultdict(list)
    for p in PT:
        if p['model'] != model or p['td2'] is None or p['valid'] > LAST_VALID or p['src'] != 'run': continue
        o = obs.get((p['station'], p['valid']))
        if not o or o['td'] is None: continue
        e = p['td2'] - o['td']; h = hour_aest(p['valid']); day = aest_day(p['valid'])
        lead = p['lead']; cyc = p['init'][-3:-1]
        region = 'downs' if p['station'] in ESC else 'lowland_coast'
        wd = None
        if p['u10'] is not None and p['v10'] is not None and math.hypot(p['u10'], p['v10']) > 1:
            deg = (math.degrees(math.atan2(-p['u10'], -p['v10'])) + 360) % 360
            wd = 'E-SE (onshore)' if 45 <= deg < 180 else 'S-SW' if 180 <= deg < 247.5 else 'W-NW' if 247.5 <= deg < 337.5 else 'N-NE'
        dz = (OFFICIAL.get(p['station'], DEM[p['station']]) - p['orog'])
        keys = [('region', region), ('station', p['station']), ('time_aest', f'{h:02d}'), ('lead', '0-23 h' if lead < 24 else '24-47 h' if lead < 48 else '48+ h'), ('cycle', f'{cyc} UTC'),
                ('model_terrain', 'station >100 m above model' if dz > 100 else 'station >50 m below model' if dz < -50 else 'within 100 m'), ('regime', LBL.get(day, 'quiet'))]
        if wd: keys.append(('wind_10m_model', wd))
        S[('all', 'all')].append(e)
        for k in keys: S[k].append(e)
    return {f'{a}|{b}': {'n': len(v), 'bias': round(sum(v) / len(v), 2), 'mae': round(sum(abs(x) for x in v) / len(v), 2)} for (a, b), v in S.items() if len(v) >= 20}
out['moisture'] = {'ecmwf': strata('ecmwf'), 'gfs': strata('gfs')}
# moisture transport stratum: Downs 850 hPa moisture-flux direction (ECMWF) at the same step
mt = collections.defaultdict(list)
for p in PT:
    if p['model'] != 'gfs' or p['td2'] is None or p['valid'] > LAST_VALID or p['station'] not in ESC: continue
    o = obs.get((p['station'], p['valid'])); a = area.get(('gfs', p['init'], 'downs'), {}).get(p['valid'])
    if not o or not a or a.get('qflux850_from_deg') is None or hour_aest(p['valid']) not in (10, 13, 16): continue
    deg = a['qflux850_from_deg']; k = 'from E-NE (onshore moisture)' if 30 <= deg < 135 else 'from N' if deg < 30 or deg >= 337.5 else 'from W-NW' if deg >= 247.5 else 'from S-SE'
    mt[k].append(p['td2'] - o['td'])
out['moisture']['gfs_downs_day_by_850_moisture_flux'] = {k: {'n': len(v), 'bias': round(sum(v) / len(v), 2)} for k, v in mt.items()}
json.dump(out, open('/tmp/p2a/results2.json', 'w'), indent=1, default=str)
print('ok')
