#!/bin/bash
python3 - <<'PY'
import json,urllib.request,urllib.parse
def get(u):
    import time
    for i in range(4):
        try:return json.load(urllib.request.urlopen(u,timeout=60))
        except Exception as e:
            print('retry',e);time.sleep(5)
    raise SystemExit('fail '+u)
for n in ['Warwick','Murgon','Jandowae','Goondiwindi','Oakey','Crows Nest','Esk','Laidley','Chinchilla','Allora']:
    r=get('https://geocoding-api.open-meteo.com/v1/search?'+urllib.parse.urlencode(dict(name=n,count=20,country_code='AU')))
    q=[x for x in r.get('results',[]) if x.get('admin1')=='Queensland']
    print('## GEO',n,[(x['latitude'],x['longitude'],x.get('elevation'),x.get('population')) for x in q[:2]])
for n in []:#,'Millmerran','Pittsworth','Warwick','Gatton','Ipswich','Stanthorpe','Killarney','Inglewood','Beaudesert','Caboolture','Nambour','Gympie','Nanango','Murgon','Jandowae','Goondiwindi','Oakey','Crows Nest','Esk','Laidley','Chinchilla','Allora']:
    r=get('https://geocoding-api.open-meteo.com/v1/search?'+urllib.parse.urlencode(dict(name=n,count=5,country_code='AU')))
    q=[x for x in r.get('results',[]) if x.get('admin1')=='Queensland']
    print('## GEO',n,[(x['latitude'],x['longitude'],x.get('elevation'),x.get('population')) for x in q[:2]])
q=dict(latitude='-27.56',longitude='151.95',forecast_days='2',models='ecmwf_ifs025',hourly='vertical_velocity_500hPa,geopotential_height_400hPa,wind_speed_400hPa,cape,total_column_integrated_water_vapour',wind_speed_unit='kmh')
d=get('https://api.open-meteo.com/v1/forecast?'+urllib.parse.urlencode(q));print('## UNITS',d['hourly_units'])
for m in ['ncep_gefs_seamless','ecmwf_ifs025_ensemble']:
    q=dict(latitude='-27.56,-27.18',longitude='151.95,151.26',forecast_days='2',models=m,hourly='cape,temperature_500hPa,wind_speed_500hPa,wind_direction_500hPa',wind_speed_unit='kmh',timezone='Australia/Brisbane')
    d=get('https://ensemble-api.open-meteo.com/v1/ensemble?'+urllib.parse.urlencode(q))
    h=d[0]['hourly'];print('## ENS',m,type(d).__name__,len(d),[k for k in h if 'member' not in k],'nonnull cape ctl',sum(v is not None for v in h.get('cape',[])),'of',len(h['time']),'t500',sum(v is not None for v in h.get('temperature_500hPa',[])))
PY
