# Phase 4: extract regional grids from the local archive crops (ECMWF and GFS, original forecasts, 0.25° native) for
# development-period studies. Hold-out protection: every lead's valid time is checked against the pre-registered
# periods (same constants as dwie/periods.js, asserted by a test); excluded-day and hold-out steps are never read.
# Usage: python3 -I tools/dwie/archive_grid.py <archive dir> <out.json> seq|tropics
import sys, os, json, glob, datetime as dt
import numpy as np, xarray as xr

DEV_START_UTC = '2026-11-14T14:00:00Z'
DEV_END_UTC = '2026-12-10T14:00:00Z'     # exclusive: 11 Dec AEST and the hold-out (from 12 Dec AEST) are never read
P = lambda s: dt.datetime.strptime(s.replace('Z', ''), '%Y-%m-%dT%H:%M:%S' if s.count(':') == 2 else '%Y-%m-%dT%H:%M')
BOXES = {
    'seq': {'lats': [-26.0, -26.5, -27.0, -27.5, -28.0, -28.5], 'lons': [151.0, 151.5, 152.0, 152.5, 153.0, 153.5]},
    'tropics': {'lats': [float(x) for x in np.arange(-10.0, -26.0, -1.0)], 'lons': [float(x) for x in np.arange(140.0, 166.0, 1.0)]},
}
# Archive variable → (output name, unit, conversion). Winds stay u/v (m/s); specific humidity stays kg/kg; ω in Pa/s.
VARS = {
    'ecmwf': {'msl_meanSea_0': ('msl', 'hPa', 0.01), '2t_heightAboveGround_2': ('t2', '°C', 'K'), '2d_heightAboveGround_2': ('td2', '°C', 'K'),
              '10u_heightAboveGround_10': ('u10', 'm/s', 1), '10v_heightAboveGround_10': ('v10', 'm/s', 1), 'tcwv_entireAtmosphere_0': ('tcwv', 'kg/m²', 1),
              'mucape_mostUnstableParcel_0': ('mucape', 'J/kg', 1), 'lsm_surface_0': ('lsm', 'fraction', 1)},
    'gfs': {'prmsl_meanSea_0': ('msl', 'hPa', 0.01), '2t_heightAboveGround_2': ('t2', '°C', 'K'), '2d_heightAboveGround_2': ('td2', '°C', 'K'),
            '10u_heightAboveGround_10': ('u10', 'm/s', 1), '10v_heightAboveGround_10': ('v10', 'm/s', 1), 'pwat_atmosphereSingleLayer_0': ('tcwv', 'kg/m²', 1),
            'cape_surface_0': ('sbcape', 'J/kg', 1), 'cin_surface_0': ('sbcin', 'J/kg', 1), 'orog_surface_0': ('orog', 'm', 1), 'lsm_surface_0': ('lsm', 'fraction', 1)},
}
LEVELS = [925, 850, 700, 500, 200]

def period_ok(valid):
    t = P(valid); return P(DEV_START_UTC) <= t < P(DEV_END_UTC)

def main(arch, out, box):
    B = BOXES[box]; rows = []; skipped = {'excluded_or_holdout': 0, 'before_development': 0}
    for f in sorted(glob.glob(os.path.join(arch, '*.nc'))):
        d = xr.open_dataset(f); model = d.attrs['model']; init = d.attrs['init_time']
        sub = d.sel(lat=B['lats'], lon=B['lons'])
        for k, lead in enumerate(d['lead'].values):
            valid = str(d['valid_time'].values[k])
            v = valid if valid.endswith('Z') else valid + 'Z'
            if P(v) >= P(DEV_END_UTC): skipped['excluded_or_holdout'] += 1; continue   # never read the data
            if P(v) < P(DEV_START_UTC): skipped['before_development'] += 1; continue
            rec = {'file': os.path.basename(f), 'model': model, 'init': init, 'lead': int(lead), 'valid': v, 'kind': d.attrs.get('kind'), 'fields': {}, 'units': {}}
            for name, (o, unit, conv) in VARS[model].items():
                if name not in sub: continue
                a = sub[name].isel(lead=k).values.astype(float)
                a = a - 273.15 if conv == 'K' else a * conv
                rec['fields'][o] = [[None if not np.isfinite(x) else round(float(x), 4) for x in r] for r in a]; rec['units'][o] = unit
            for p in LEVELS:
                for var, o, unit in (('u', f'u{p}', 'm/s'), ('v', f'v{p}', 'm/s'), ('t', f't{p}', '°C'), ('q', f'q{p}', 'kg/kg'), ('r', f'rh{p}', '%'), ('w', f'w{p}', 'Pa/s'), ('gh', f'z{p}', 'm')):
                    name = f'{var}_isobaricInhPa_{p}'
                    if name not in sub: continue
                    a = sub[name].isel(lead=k).values.astype(float)
                    if var == 't': a = a - 273.15
                    rec['fields'][o] = [[None if not np.isfinite(x) else round(float(x), 6) for x in r] for r in a]; rec['units'][o] = unit
            rows.append(rec)
    json.dump({'box': box, 'lats': B['lats'], 'lons': B['lons'], 'period': [DEV_START_UTC, DEV_END_UTC], 'skipped': skipped, 'rows': rows}, open(out, 'w'))
    print(json.dumps({'rows': len(rows), 'skipped': skipped}))

if __name__ == '__main__':
    main(*sys.argv[1:4])
