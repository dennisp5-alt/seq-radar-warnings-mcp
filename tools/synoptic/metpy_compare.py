#!/usr/bin/env python3
"""Corrected MetPy comparison for the candidate parcel code (Phase 2).

MetPy (>= 1.0; this run records its version) applies the virtual-temperature correction inside cape_cin: the
environment via virtual_temperature_from_dewpoint and the parcel via its mixing ratio (surface value below the LCL,
saturation above). The JS code (candidate/parcel.js) also uses virtual temperature (virtual=true). Neither is
corrected twice: MetPy is given plain temperature and dew point, and so is the JS code.

For every Phase 1 sounding (72) this computes surface-based and most-unstable CAPE/CIN:
  A  MetPy on the model levels exactly as supplied (Phase 1 method)
  B  MetPy on the JS code's own 5 hPa grid (temperature and mixing ratio linear in ln p, as candidate/parcel.js)
  J  the JS code (unchanged)
and, for GFS profiles, the same after reducing them to ECMWF's 12 open-data levels (resolution sensitivity).
MetPy settings: which_lfc='bottom', which_el='top' (MetPy defaults); most_unstable search depth 300 hPa.
"""
import json, os, subprocess, sys
import numpy as np
import metpy
import metpy.calc as mpcalc
from metpy.units import units

REP = sys.argv[1] if len(sys.argv) > 1 else 'docs/synoptic/phase1/phase1-report.json'
OUT = 'docs/synoptic/metpy-comparison.json'
ECMWF_LEVELS = {1000, 925, 850, 700, 600, 500, 400, 300, 250, 200, 150, 100}
EPS = 0.622


def mixing(p, td):
    e = 6.112 * np.exp(17.67 * td / (td + 243.5))
    return EPS * e / (p - e)


def td_from_r(p, r):
    e = r * p / (EPS + r)
    x = np.log(np.maximum(e, 1e-9) / 6.112)
    return 243.5 * x / (17.67 - x)


def grid5(P, T, TD):
    """The JS environment grid: surface, then every 5 hPa below it, to the top; T and r linear in ln p."""
    ps = [P[0]] + list(np.arange(np.floor((P[0] - 0.5) / 5) * 5, P[-1], -5)) + [P[-1]]
    ps = np.array(sorted(set(ps), reverse=True))
    lnP = np.log(P)
    t = np.interp(-np.log(ps), -lnP, T)
    r = np.interp(-np.log(ps), -lnP, mixing(P, TD))
    return ps, t, np.minimum(td_from_r(ps, r), t)


def mp(P, T, TD):
    p, t, td = P * units.hPa, T * units.degC, TD * units.degC
    out = {}
    try:
        prof = mpcalc.parcel_profile(p, t[0], td[0])
        c, n = mpcalc.cape_cin(p, t, td, prof, which_lfc='bottom', which_el='top')
        out['sb'] = (round(float(c.m), 1), round(float(n.m), 1))
        c, n = mpcalc.most_unstable_cape_cin(p, t, td, depth=300 * units.hPa)
        out['mu'] = (round(float(c.m), 1), round(float(n.m), 1))
    except Exception as e:  # noqa
        out['error'] = str(e)[:100]
    return out


def js(rows):
    json.dump(rows, open('/tmp/mc_in.json', 'w'))
    subprocess.run(['node', 'tools/synoptic/parcels.mjs', '/tmp/mc_in.json', '/tmp/mc_out.json'], check=True, stdout=subprocess.DEVNULL)
    return {r['id']: r for r in json.load(open('/tmp/mc_out.json'))}


def row_from_profile(pid, prof, keep=None):
    s = prof[0]
    h = {'temperature_2m': [s['t']], 'dew_point_2m': [s['td']], 'surface_pressure': [s['p']],
         'wind_speed_10m': [s['ws']], 'wind_direction_10m': [s['wd']]}
    levels = []
    for l in prof[1:]:
        p = int(round(l['p']))
        if keep is not None and p not in keep:
            continue
        levels.append(p)
        h[f'temperature_{p}hPa'] = [l['t']]; h[f'dew_point_{p}hPa'] = [l['td']]
        h[f'geopotential_height_{p}hPa'] = [l['z']]; h[f'wind_speed_{p}hPa'] = [l['ws']]; h[f'wind_direction_{p}hPa'] = [l['wd']]
    return dict(id=pid, h=h, elevation=s['z'], levels=sorted(levels, reverse=True))


def arrays(prof, keep=None):
    L = [prof[0]] + [l for l in prof[1:] if keep is None or int(round(l['p'])) in keep]
    L = [l for l in L if l['td'] is not None]
    return np.array([l['p'] for l in L], float), np.array([l['t'] for l in L], float), np.array([l['td'] for l in L], float)


def main():
    rep = json.load(open(REP))
    snd = {k: v for k, v in rep['soundings'].items() if 'profile' in v}
    rows = [row_from_profile(k, v['profile']) for k, v in snd.items()]
    rows += [row_from_profile(k + '|ec12', v['profile'], ECMWF_LEVELS) for k, v in snd.items() if '_gfs_' in k]
    J = js(rows)
    res = []
    for k, v in snd.items():
        for tag, keep in (('', None),) + ((('|ec12', ECMWF_LEVELS),) if '_gfs_' in k else ()):
            P, T, TD = arrays(v['profile'], keep)
            A = mp(P, T, TD); B = mp(*grid5(P, T, TD)); j = J[k + tag]
            res.append(dict(id=k + tag, model='ecmwf' if '_ecmwf_' in k else 'gfs', reduced=bool(tag), levels=len(P),
                            A=A, B=B, J=dict(sb=(j['sb']['cape'], j['sb']['cin']), mu=(j['mu']['cape'], j['mu']['cin']),
                                              sb_lfc=j['sb']['lfc'], sb_el=j['sb']['el'], truncated=j['sb']['truncated'])))

    def stats(sel, a, key, idx):
        r = [x['J'][key][idx] / x[a][key][idx] for x in sel if a in x and key in x[a] and x[a][key][idx] > 100 and x['J'][key][idx] > 0]
        d = [abs(x['J'][key][idx] - x[a][key][idx]) for x in sel if key in x.get(a, {})]
        return dict(n=len(r), median_ratio=round(float(np.median(r)), 3) if r else None, p10=round(float(np.percentile(r, 10)), 3) if r else None,
                    p90=round(float(np.percentile(r, 90)), 3) if r else None, median_abs=round(float(np.median(d)), 1) if d else None,
                    max_abs=round(float(np.max(d)), 1) if d else None)
    summary = {}
    for name, sel in (('ecmwf_12_levels', [x for x in res if x['model'] == 'ecmwf']), ('gfs_21_levels', [x for x in res if x['model'] == 'gfs' and not x['reduced']]),
                      ('gfs_reduced_to_12', [x for x in res if x['reduced']])):
        summary[name] = {f'{a}_{key}_{"cape" if idx == 0 else "cin"}': stats(sel, a, key, idx) for a in ('A', 'B') for key in ('sb', 'mu') for idx in (0, 1)}
        summary[name]['truncated_profiles'] = sum(1 for x in sel if x['J']['truncated'])
    out = dict(metpy_version=metpy.__version__, numpy=np.__version__,
               method=dict(virtual_temperature='both: MetPy inside cape_cin (environment from dew point, parcel from mixing ratio); JS virtual=true; inputs are plain T/Td for both',
                           which_lfc='bottom', which_el='top', mu_depth_hpa=300,
                           A='MetPy on the supplied model levels', B="MetPy on the JS 5 hPa grid (T and mixing ratio linear in ln p)"),
               summary=summary, cases=res)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(out, open(OUT, 'w'), indent=1)
    print(json.dumps(dict(metpy=metpy.__version__, summary=summary), indent=1))


if __name__ == '__main__':
    main()
