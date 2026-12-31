"""Independent MetPy reference for dwie/atmos.js (DCAPE, SRH, wet bulb, LCL) on docs/dwie/atmos/cases.json.
SRH layer: 10 m to depth m above ground, MetPy (with_agl) measures from the lowest wind (10 m), so depth - 10 with bottom 0.
Run: python3 tools/dwie/atmos_reference.py > docs/dwie/atmos/metpy-reference.json"""
import json, sys, numpy as np, metpy, metpy.calc as mc
from metpy.units import units
cases = json.load(open('docs/dwie/atmos/cases.json'))['cases']
out = {'metpy': metpy.__version__, 'cases': []}
for c in cases:
    pts = [p for p in c['pts'] if p.get('td') is not None]
    p = np.array([x['p'] for x in pts]) * units.hPa
    t = np.array([x['t'] for x in pts]) * units.degC
    td = np.array([x['td'] for x in pts]) * units.degC
    r = {'id': c['id']}
    try:
        d, _, _ = mc.downdraft_cape(p, t, td); r['dcape'] = round(float(d.m))
    except Exception as e: r['dcape'] = None; r['dcape_error'] = str(e)
    lp, lt = mc.lcl(p[0], t[0], td[0]); r['lcl_hpa'] = round(float(lp.m), 1)
    r['surface_wet_bulb_c'] = round(float(mc.wet_bulb_temperature(p[0], t[0], td[0]).m), 2)
    w = c['wpts']; elev = c['elevation']
    z = np.array([x['z'] - elev for x in w]) * units.m
    u = np.array([x['u'] / 3.6 for x in w]) * units('m/s'); v = np.array([x['v'] / 3.6 for x in w]) * units('m/s')
    if c['motion']:
        su, sv = c['motion']['u'] / 3.6 * units('m/s'), c['motion']['v'] / 3.6 * units('m/s')
        for depth in (1000, 3000):
            try:
                pos, neg, tot = mc.storm_relative_helicity(z, u, v, (depth - 10) * units.m, bottom=0 * units.m, storm_u=su, storm_v=sv)
                r[f'srh_{depth}'] = round(float(tot.m))
            except Exception as e: r[f'srh_{depth}'] = None; r[f'srh_{depth}_error'] = str(e)
    out['cases'].append(r)
print(json.dumps(out, indent=1))
