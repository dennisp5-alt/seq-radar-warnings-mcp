#!/bin/bash
for m in ecmwf_ifs025 ncep_gfs025 dwd_icon; do
 for h in api.open-meteo.com; do echo "## $m $(curl -s -o /dev/null -w '%{http_code}' https://$h/data/$m/static/meta.json) $(curl -s -o /dev/null -w '%{http_code}' -H 'accept: application/json' -A 'SEQWeatherIntelligence/0.7' https://$h/data/$m/static/meta.json)"; done
done
node -e "fetch('https://api.open-meteo.com/data/ecmwf_ifs025/static/meta.json',{headers:{accept:'application/json','user-agent':'SEQWeatherIntelligence/0.7 (personal non-commercial weather tool; +https://github.com/dennisp5-alt)'}}).then(async r=>console.log('## node',r.status,(await r.text()).slice(0,200)))"
node -e "fetch('https://api.open-meteo.com/data/ecmwf_ifs025/static/meta.json').then(async r=>console.log('## node-plain',r.status,(await r.text()).slice(0,200)))"
