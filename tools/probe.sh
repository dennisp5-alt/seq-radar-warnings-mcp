#!/bin/bash
python3 - <<'PY'
import json,urllib.request,urllib.parse
for m in ['ecmwf_ifs025','ncep_gfs_seamless','dwd_icon_global']:
    f=[f'{v}_{l}hPa' for v in ['wind_direction','vertical_velocity'] for l in [1000,925,850,700,500,300]]
    q=dict(latitude='-27.56056',longitude='151.95386',forecast_days='2',models=m,hourly=','.join(f))
    d=json.load(urllib.request.urlopen('https://api.open-meteo.com/v1/forecast?'+urllib.parse.urlencode(q),timeout=60))
    h=d['hourly']; print('##',m,{k:sum(v is not None for v in h[k]) for k in f})
PY
