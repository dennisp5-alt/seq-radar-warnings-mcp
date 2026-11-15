#!/bin/bash
python3 tools/audit.py
W=https://seq-radar-warnings-mcp.dennisp5.workers.dev
echo "## BOM observation fields at Toowoomba"; curl -sS -m 40 "$W/api/observations?station=toowoomba" | python3 -c "import json,sys;d=json.load(sys.stdin);print(sorted((d.get('latest') or {}).keys()))"
for id in 94552 95551 94568 94575 95575 94555 94562; do curl -sS -m 30 -A 'SEQWeatherIntelligence/0.8' -o /tmp/o.json -w "IDQ60801.$id %{http_code} " "https://reg.bom.gov.au/fwo/IDQ60801/IDQ60801.$id.json"; python3 -c "import json;d=json.load(open('/tmp/o.json'));x=d['observations']['data'][0];print(x['name'],x['lat'],x['lon'],x['local_date_time_full'],x['air_temp'],x['dewpt'])" 2>/dev/null || echo; done
