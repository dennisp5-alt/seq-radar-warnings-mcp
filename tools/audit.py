"""Phase 1 audit: which severe-weather fields each Open-Meteo model actually returns for SEQ."""
import json, sys, urllib.request, urllib.parse
SURFACE = ['temperature_2m','dew_point_2m','relative_humidity_2m','surface_pressure','pressure_msl','precipitation',
  'cape','convective_inhibition','lifted_index','freezing_level_height','boundary_layer_height',
  'total_column_integrated_water_vapour','cloud_cover_low','wind_speed_10m','wind_direction_10m','wind_gusts_10m',
  'updraft','showers','weather_code','visibility']
LEVELS = [1000, 925, 850, 700, 600, 500, 400, 300, 250, 200]
PLV = ['temperature','dew_point','relative_humidity','geopotential_height','wind_speed','wind_direction','vertical_velocity']
PRESSURE = [f'{v}_{l}hPa' for v in PLV for l in LEVELS]
def get(url):
    try:
        with urllib.request.urlopen(url, timeout=60) as r: return json.load(r)
    except Exception as e:
        try: return json.load(e)
        except Exception: return {'error': True, 'reason': str(e)[:160]}
def audit(base, model, fields, label):
    present, absent, nulls = [], [], []
    for i in range(0, len(fields), 40):
        chunk = fields[i:i+40]
        q = dict(latitude='-27.56056', longitude='151.95386', timezone='Australia/Brisbane', forecast_days='3',
                 models=model, hourly=','.join(chunk), wind_speed_unit='kmh')
        d = get(base + '?' + urllib.parse.urlencode(q))
        if d.get('error'):
            # One unknown variable fails the whole request, so test that chunk one field at a time.
            for f in chunk:
                q['hourly'] = f
                e = get(base + '?' + urllib.parse.urlencode(q))
                if e.get('error'): absent.append(f)
                else:
                    h = e.get('hourly', {})
                    vals = [v for k, s in h.items() if k != 'time' and (k == f or k.startswith(f + '_member')) for v in s]
                    (present if any(v is not None for v in vals) else nulls).append(f)
            continue
        h = d.get('hourly', {})
        for f in chunk:
            vals = [v for k, s in h.items() if k != 'time' and (k == f or k.startswith(f + '_member')) for v in s]
            if not vals: absent.append(f)
            elif any(v is not None for v in vals): present.append(f)
            else: nulls.append(f)
    print(f'## {label} ({model})')
    print('  returns values:', ' '.join(present))
    print('  all null      :', ' '.join(nulls))
    print('  not offered   :', ' '.join(absent))
    sys.stdout.flush()
F = 'https://api.open-meteo.com/v1/forecast'
E = 'https://ensemble-api.open-meteo.com/v1/ensemble'
for m in ['ecmwf_ifs025', 'ncep_gfs_seamless', 'dwd_icon_global', 'bom_access_global']:
    audit(F, m, SURFACE + PRESSURE, 'deterministic')
for m in ['ecmwf_ifs025_ensemble', 'ncep_gefs_seamless', 'icon_global_eps']:
    audit(E, m, SURFACE + [f'{v}_{l}hPa' for v in ['temperature','geopotential_height','wind_speed','wind_direction','relative_humidity'] for l in [850, 700, 500, 300]], 'ensemble')
# Several points in one request, as regional sampling needs.
q = dict(latitude='-27.56,-27.18,-28.21,-27.55', longitude='151.95,151.26,152.10,152.28', timezone='Australia/Brisbane',
         forecast_days='2', models='ncep_gfs_seamless', hourly='cape,temperature_500hPa')
d = get(F + '?' + urllib.parse.urlencode(q))
print('## multi-point request:', 'list of', len(d), 'locations' if isinstance(d, list) else d.get('reason'))
if isinstance(d, list): print('  elevations', [x.get('elevation') for x in d], 'grid', [(x['latitude'], x['longitude']) for x in d])
# Model run times exposed?
d = get(F + '?latitude=-27.56&longitude=151.95&models=ecmwf_ifs025,ncep_gfs_seamless,dwd_icon_global&hourly=cape&forecast_days=1')
print('## response keys', sorted(d.keys()) if isinstance(d, dict) else type(d))
m = get('https://api.open-meteo.com/data/ecmwf_ifs025/static/meta.json')
print('## ECMWF meta', {k: m.get(k) for k in ['last_run_initialisation_time', 'last_run_availability_time', 'update_interval_seconds']} if isinstance(m, dict) else m)
for k in ['ncep_gfs025', 'dwd_icon']:
    m = get(f'https://api.open-meteo.com/data/{k}/static/meta.json'); print('##', k, 'meta', {x: m.get(x) for x in ['last_run_initialisation_time', 'last_run_availability_time']} if isinstance(m, dict) else m)
