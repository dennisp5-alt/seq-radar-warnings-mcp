#!/bin/bash
python3 - <<'PY'
import json,urllib.request,urllib.parse,time
def get(u):
    for i in range(4):
        try:return json.load(urllib.request.urlopen(u,timeout=60))
        except Exception as e:print('retry',e);time.sleep(4)
f=['precipitation_probability','cloud_cover','relative_humidity_2m','dew_point_2m','weather_code']
ms='ecmwf_ifs025,ncep_gfs_seamless,dwd_icon_global'
q=dict(latitude='-27.56056',longitude='151.95386',forecast_days='3',models=ms,hourly=','.join(f),timezone='Australia/Brisbane')
d=get('https://api.open-meteo.com/v1/forecast?'+urllib.parse.urlencode(q));h=d['hourly']
for k in sorted(h):
    if k=='time':continue
    v=h[k];print('##',k,sum(x is not None for x in v),'/',len(v),'sample',v[36:42])
q2=dict(latitude='-27.56056',longitude='151.95386',forecast_days='3',hourly='precipitation_probability',timezone='Australia/Brisbane')
d=get('https://api.open-meteo.com/v1/forecast?'+urllib.parse.urlencode(q2));print('## best_match pop',sum(x is not None for x in d['hourly']['precipitation_probability']),d['hourly']['precipitation_probability'][36:44],d.get('hourly_units'))
PY
