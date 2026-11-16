#!/bin/bash
# Phase 5A probe: which atmospheric fields does each existing Open-Meteo model return for Toowoomba?
# Saves raw responses to capdump/atmos/ so tests can use real samples.
mkdir -p capdump/atmos
python3 - <<'PY'
import json,urllib.request,urllib.error,time
B='https://seq-radar-warnings-mcp.dennisp5.workers.dev'
def get(u,timeout=60):
    t=time.time()
    try:
        r=urllib.request.urlopen(urllib.request.Request(u,headers={'user-agent':'seq-weather-probe'}),timeout=timeout)
        return r.status,json.load(r),round(time.time()-t,1)
    except urllib.error.HTTPError as e:
        return e.code,e.read().decode()[:300],round(time.time()-t,1)
    except Exception as e:
        return 0,str(e)[:200],round(time.time()-t,1)
# Live timing of production 0.9.2
for p in ['/health','/api/glance?area=toowoomba','/api/severe?area=toowoomba']:
    s,d,t=get(B+p)
    info=d.get('version') if isinstance(d,dict) and 'version' in d else ((d.get('status'),sorted({str(m.get('source_kind')) for m in d.get('models',[])})) if isinstance(d,dict) else d[:80])
    print('## live',p,s,t,'s',info)
LAT,LON=-27.5598,151.9507
MODELS=['ecmwf_ifs025','gfs_seamless','ncep_gfs_seamless','icon_global','dwd_icon_global','icon_seamless']
VARS=['wet_bulb_temperature_2m','total_column_integrated_water_vapour','convective_cloud_base','convective_cloud_top',
      'precipitation_type','freezing_level_height','rain','showers','snowfall','hail','weather_code','precipitation','cape','lifted_index','convective_inhibition','dew_point_2m','temperature_2m']
F='https://api.open-meteo.com/v1/forecast'
res={}
for m in MODELS:
    res[m]={}
    for v in VARS:
        u=f'{F}?latitude={LAT}&longitude={LON}&hourly={v}&models={m}&forecast_days=3&timezone=GMT&timeformat=unixtime'
        s,d,t=get(u,30)
        if s==200:
            vals=d['hourly'].get(v,[])
            nn=[x for x in vals if x is not None]
            res[m][v]={'status':200,'unit':d.get('hourly_units',{}).get(v),'n':len(vals),'non_null':len(nn),
                       'min':min(nn) if nn else None,'max':max(nn) if nn else None,'distinct':sorted(set(nn))[:12] if nn and len(set(nn))<=12 else None,
                       'first_time':d['hourly']['time'][0],'interval_s':(d['hourly']['time'][1]-d['hourly']['time'][0]) if len(d['hourly']['time'])>1 else None,
                       'grid':[d.get('latitude'),d.get('longitude'),d.get('elevation')],'ms':t}
        else:
            res[m][v]={'status':s,'error':d if isinstance(d,str) else str(d)[:200]}
        print(m,v,json.dumps(res[m][v])[:260])
json.dump(res,open('capdump/atmos/availability.json','w'),indent=1)
# Full samples, one per model, all candidate fields that worked
for m in ['ecmwf_ifs025','ncep_gfs_seamless','dwd_icon_global']:
    ok=[v for v in VARS if res[m][v].get('status')==200]
    u=f'{F}?latitude={LAT}&longitude={LON}&hourly={",".join(ok)}&models={m}&forecast_days=3&timezone=GMT&timeformat=unixtime'
    s,d,t=get(u)
    json.dump(d,open(f'capdump/atmos/sample_{m}.json','w'))
    print('## sample',m,s,t,'s',len(ok),'fields')
# Combined request, as glance does it
ok=sorted(set.intersection(*[{v for v in VARS if res[m][v].get('status')==200} for m in ['ecmwf_ifs025','ncep_gfs_seamless','dwd_icon_global']]))
u=f'{F}?latitude={LAT}&longitude={LON}&hourly={",".join(VARS[:4])}&models=ecmwf_ifs025,ncep_gfs_seamless,dwd_icon_global&forecast_days=3&timezone=GMT&timeformat=unixtime'
s,d,t=get(u);print('## combined 4 new fields',s,t,'s',(sorted(d['hourly'].keys()) if s==200 else d))
if s==200:
    json.dump(d,open('capdump/atmos/sample_combined.json','w'))
    for k,v in d['hourly'].items():
        if k!='time':print('   ',k,'non-null',sum(x is not None for x in v),'/',len(v),'unit',d['hourly_units'].get(k))
# Ensemble host (used for fallbacks)
E='https://ensemble-api.open-meteo.com/v1/ensemble'
for m in ['ecmwf_ifs025','gfs025','icon_global']:
    for v in VARS[:5]+['freezing_level_height']:
        s,d,t=get(f'{E}?latitude={LAT}&longitude={LON}&hourly={v}&models={m}&forecast_days=2&timezone=GMT',30)
        print('## ensemble',m,v,s,(sum(x is not None for x in d['hourly'].get(v,[])) if s==200 else str(d)[:120]))
# Run times
for m in ['ecmwf_ifs025','ncep_gfs025','dwd_icon']:
    s,d,t=get(f'https://api.open-meteo.com/data/{m}/static/meta.json',20)
    print('## meta',m,s,(d if isinstance(d,str) else {k:d.get(k) for k in ('last_run_initialisation_time','last_run_availability_time','temporal_resolution_seconds')}))
PY
