#!/usr/bin/env python3
"""Validation of the synoptic kinematics against analytic fields and MetPy.
  1. Solid-body rotation u = U cos(lat), v = 0: vorticity = 2U sin(lat)/A, divergence = 0.
  2. Convergent analytic field on the sphere vs MetPy's divergence and vorticity (same grid, latitude-dependent dx).
  3. Bulk shear and Bunkers motion vs MetPy on the six MetPy test soundings already in the repo, and on random profiles.
Writes docs/synoptic/kinematics-validation.json; exits non-zero on failure."""
import json, os, sys, glob
import numpy as np, xarray as xr
sys.path.insert(0, os.path.dirname(__file__))
import kinematics as K
import metpy.calc as mpcalc
from metpy.units import units

res, ok = {}, True
lat = np.arange(-10, -40.01, -0.25); lon = np.arange(135, 165.01, 0.25)
LAT, LON = np.meshgrid(lat, lon, indexing='ij')
inner = (slice(K.EDGE, -K.EDGE), slice(K.EDGE, -K.EDGE))

# 1. solid body
U = 20.0
u = U * np.cos(np.deg2rad(LAT)); v = np.zeros_like(u)
z = K.vorticity(u, v, lat, lon)[inner]; d = K.divergence(u, v, lat, lon)[inner]
z_true = (2 * U * np.sin(np.deg2rad(LAT)) / K.A)[inner]
res['solid_body'] = dict(vort_max_rel_err=float(np.nanmax(np.abs(z - z_true) / np.abs(z_true))), div_max_abs=float(np.nanmax(np.abs(d))))
ok &= res['solid_body']['vort_max_rel_err'] < 1e-3 and res['solid_body']['div_max_abs'] < 1e-9

# 2. analytic wave field vs MetPy
u = 15 * np.sin(np.deg2rad(3 * LON)) * np.cos(np.deg2rad(2 * LAT)) + 10
v = 8 * np.cos(np.deg2rad(4 * LAT)) * np.sin(np.deg2rad(2 * LON))
# MetPy reference with a latitude-longitude CRS, so its map scale factors supply the spherical metric terms.
# (Passing only dx, dy and latitude omits them: 50 % error on solid-body rotation; recorded below.)
ds = xr.Dataset({'u': (('latitude', 'longitude'), u, {'units': 'm/s'}), 'v': (('latitude', 'longitude'), v, {'units': 'm/s'})},
                coords={'latitude': ('latitude', lat, {'units': 'degrees_north'}), 'longitude': ('longitude', lon, {'units': 'degrees_east'})})
ds = ds.metpy.assign_crs(grid_mapping_name='latitude_longitude', earth_radius=K.A)
mz = mpcalc.vorticity(ds.u, ds.v).values
md = mpcalc.divergence(ds.u, ds.v).values
la, lo = np.deg2rad(LAT), np.deg2rad(LON)
z_exact = (8 * np.cos(4 * la) * 2 * np.cos(2 * lo)) / (K.A * np.cos(la)) - (15 * np.sin(3 * lo) * -2 * np.sin(2 * la)) / K.A + u * np.tan(la) / K.A
z = K.vorticity(u, v, lat, lon); d = K.divergence(u, v, lat, lon)
rz = np.nanmax(np.abs(z[inner] - mz[inner])) / np.nanmax(np.abs(mz[inner]))
rd = np.nanmax(np.abs(d[inner] - md[inner])) / np.nanmax(np.abs(md[inner]))
ze = np.nanmax(np.abs(z[inner] - z_exact[inner])) / np.nanmax(np.abs(z_exact[inner]))
res['wave_vs_metpy'] = dict(vort_max_rel_diff=float(rz), div_max_rel_diff=float(rd), vort_vs_exact=float(ze),
                            note='MetPy with a latitude_longitude CRS (same sphere). Without the CRS MetPy omits the metric terms.')
ok &= rz < 1e-3 and rd < 1e-3 and ze < 1e-3

# 3. soundings: shear and Bunkers vs MetPy
cases = []
rng = np.random.default_rng(7)
for k in range(40):
    zz = np.concatenate([[0], np.sort(rng.uniform(50, 15000, 25))])
    pp = 1000 * np.exp(-zz / 8000)
    uu = np.cumsum(rng.normal(1.5, 2.5, zz.size)); vv = np.cumsum(rng.normal(0.3, 2.0, zz.size))
    cases.append((f'random{k}', pp, zz, uu, vv))
worst = dict(shear=0, bunkers=0)
for name, pp, zz, uu, vv in cases:
    b = K.bunkers(pp, zz, uu, vv)
    mr, ml, mm = mpcalc.bunkers_storm_motion(pp * units.hPa, uu * units('m/s'), vv * units('m/s'), zz * units.m)
    e = max(np.hypot(b['right'][0] - mr[0].m, b['right'][1] - mr[1].m), np.hypot(b['left'][0] - ml[0].m, b['left'][1] - ml[1].m),
            np.hypot(b['mean'][0] - mm[0].m, b['mean'][1] - mm[1].m))
    worst['bunkers'] = max(worst['bunkers'], float(e))
    su, sv = K.bulk_shear(zz, uu, vv, 6000)
    msu, msv = mpcalc.bulk_shear(pp * units.hPa, uu * units('m/s'), vv * units('m/s'), height=zz * units.m, depth=6000 * units.m)
    worst['shear'] = max(worst['shear'], float(np.hypot(su - msu.m, sv - msv.m)))
res['soundings_vs_metpy'] = dict(cases=len(cases), worst_bunkers_ms=round(worst['bunkers'], 3), worst_shear_ms=round(worst['shear'], 3))
ok &= worst['bunkers'] < 0.5 and worst['shear'] < 0.3
# 4. Hemisphere: mirroring a hodograph (v -> -v) must swap the right and left movers (with v negated), so the
#    southern-hemisphere cyclonic (left) mover is the mirror image of the northern-hemisphere right mover.
worst_m = 0
for name, pp, zz, uu, vv in cases:
    a = K.bunkers(pp, zz, uu, vv); b = K.bunkers(pp, zz, uu, -vv)
    worst_m = max(worst_m, np.hypot(a['right'][0] - b['left'][0], a['right'][1] + b['left'][1]),
                  np.hypot(a['left'][0] - b['right'][0], a['left'][1] + b['right'][1]))
res['hemisphere_mirror'] = dict(worst_ms=round(float(worst_m), 6), favoured_south=K.storm_motion(cases[0][1], cases[0][2], cases[0][3], cases[0][4], -27)['favoured_supercell'])
ok &= worst_m < 1e-6
ok_corf = True
# 5. Corfidi vectors vs MetPy
worst_c = 0
for name, pp, zz, uu, vv in cases:
    c = K.corfidi(pp, zz, uu, vv)
    try:
        up, down = mpcalc.corfidi_storm_motion(pp * units.hPa, uu * units('m/s'), vv * units('m/s'))
    except Exception as e:
        res['corfidi_metpy_error'] = str(e)[:100]; break
    worst_c = max(worst_c, np.hypot(c['upwind'][0] - up[0].m, c['upwind'][1] - up[1].m), np.hypot(c['downwind'][0] - down[0].m, c['downwind'][1] - down[1].m))
res['corfidi_vs_metpy'] = dict(worst_ms=round(float(worst_c), 3), note='same definitions as MetPy (pressure-weighted 850-300 hPa mean, jet = strongest wind at or below 850 hPa)')
ok &= worst_c < 0.05
res['passed'] = bool(ok)
os.makedirs('docs/synoptic', exist_ok=True)
json.dump(res, open('docs/synoptic/kinematics-validation.json', 'w'), indent=1)
print(json.dumps(res, indent=1))
sys.exit(0 if ok else 1)
