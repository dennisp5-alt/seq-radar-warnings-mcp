#!/bin/bash
# Calls the live Worker and candidate sources, and prints what each returns.
W=https://seq-radar-warnings-mcp.dennisp5.workers.dev
UA='SEQWeatherIntelligence/0.7 (personal non-commercial weather tool; +https://github.com/dennisp5-alt)'
show(){ echo "=== $1"; curl -sS -m 40 -A "$UA" -o /tmp/b -w "HTTP %{http_code} %{content_type} %{size_download}B\n" "$1" || true; head -c "${2:-900}" /tmp/b | tr '\n' ' '; echo; }
show "$W/health" 600
show "$W/api/system-health" 2500
echo "=== warnings"
curl -sS -m 40 "$W/api/warnings" > /tmp/w.json
python3 - <<'PY'
import json
d=json.load(open('/tmp/w.json'))
print(d.get('status'),d.get('sources_retrieved'))
print(json.dumps(d.get('errors'),indent=1))
for w in d.get('warnings',[])[:12]: print('-',w['title'],'|',w['issued'],'|',w['validity'],'|',w['source'][-40:])
PY
echo "=== storm today"
curl -sS -m 60 "$W/api/storm?area=toowoomba" > /tmp/s.json
python3 - <<'PY'
import json
d=json.load(open('/tmp/s.json'))
print(d.get('status'),d.get('target_day_aest'))
for m in d.get('models',[]):
    print(m.get('model'),m.get('status'),m.get('source_kind'),m.get('afternoon_precipitation_mm'),m.get('max_cape_jkg'),m.get('reason'))
    for h in m.get('hourly',[]): print('   ',h['time_aest'][11:16],h['precipitation_mm'],h['temp_c'],h['cape_jkg'])
PY
show "$W/api/outlook?area=toowoomba&days=3" 1500
show "$W/api/observations?station=toowoomba" 700
echo "##### direct sources from GitHub"
show "https://www.bom.gov.au/fwo/IDZ00056.warnings_qld.xml" 500
show "https://reg.bom.gov.au/fwo/IDZ00056.warnings_qld.xml" 500
show "https://publiccontent-qld-alerts.s3.ap-southeast-2.amazonaws.com/content/Feeds/StormFloodCycloneWarnings/StormWarnings_capau.xml" 500
echo "##### BOM forecast candidates"
show "https://api.weather.bom.gov.au/v1/locations?search=toowoomba" 800
show "https://api.weather.bom.gov.au/v1/locations/r7hgdp/forecasts/daily" 1800
show "https://api.weather.bom.gov.au/v1/locations/r7hgdp/forecasts/3-hourly" 800
show "https://www.bom.gov.au/fwo/IDQ11295.xml" 800
show "https://reg.bom.gov.au/fwo/IDQ11295.xml" 600
if curl -sS -m 40 -o /tmp/p.xml "ftp://ftp.bom.gov.au/anon/gen/fwo/IDQ11295.xml"; then
  echo "=== FTP IDQ11295 ok $(wc -c </tmp/p.xml)B"
  python3 -c "x=open('/tmp/p.xml').read();i=x.find('description=\"Toowoomba\"');print(x[max(0,i-200):i+2500])"
else echo "FTP failed"; fi
