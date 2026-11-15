#!/bin/bash
B=https://seq-radar-warnings-mcp.dennisp5.workers.dev
python3 - <<PY
import json,urllib.request,time
B='$B'
def get(p):
    t=time.time()
    try:
        r=urllib.request.urlopen(urllib.request.Request(B+p,headers={'user-agent':'probe'}),timeout=60);d=json.load(r);return d,round(time.time()-t,1)
    except Exception as e:return {'error':str(e)},round(time.time()-t,1)
d,t=get('/health');print('## health',t,d.get('version'),d.get('data_endpoints'))
d,t=get('/api/glance?area=toowoomba');print('## glance',t,d.get('status'),d.get('now_aest'),len(d.get('hourly',[])),d.get('next_hours',{}).get('summary'),'|',d.get('tomorrow',{}).get('explanation'))
for p in d.get('tomorrow',{}).get('parts',[]):print('##  ',p['label'],'|',p['summary'])
d,t=get('/api/glance?area=brisbane');print('## glance brisbane',t,d.get('status'),d.get('area_name'))
d,t=get('/api/severe?area=toowoomba');print('## severe',t,d.get('status'),d.get('phase'),d.get('simple',{}).get('what_could_happen'),d.get('simple',{}).get('period_that_matters'),d.get('confidence',{}).get('label'),d.get('official_warnings',{}).get('text'))
d,t=get('/api/severe-verification?area=toowoomba');print('## verification',t,d.get('status'),d.get('records'))
d,t=get('/api/observations?station=toowoomba');print('## obs',t,d.get('status'),{k:d.get('latest',{}).get(k) for k in ['temperature_c','apparent_temp_c','dew_point_c','pressure_msl_hpa']})
d,t=get('/api/storm?area=toowoomba');print('## storm (existing)',t,d.get('status'))
d,t=get('/api/outlook?area=toowoomba');print('## outlook (existing)',t,d.get('status'))
PY
