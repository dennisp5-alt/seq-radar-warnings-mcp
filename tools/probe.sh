#!/bin/bash
U=https://publiccontent-qld-alerts.s3.ap-southeast-2.amazonaws.com/content/Feeds/StormFloodCycloneWarnings/StormWarnings_capau.xml
curl -s -A 'SEQWeatherIntelligence probe' "$U" -o cap.xml; echo "## bytes $(wc -c < cap.xml) alerts $(grep -o '<alert' cap.xml | wc -l) polygons $(grep -o '<polygon' cap.xml | wc -l) circles $(grep -o '<circle' cap.xml | wc -l) geocodes $(grep -o '<geocode' cap.xml | wc -l)"
python3 - <<'PY'
import re
x=open('cap.xml').read()
for m in re.finditer(r'<event>(.*?)</event>',x):print('## event',m.group(1)[:100])
for tag in ['msgType','status','sent','expires','areaDesc','references']:
    print('##',tag,re.findall(r'<'+tag+r'>(.*?)</'+tag+'>',x)[:6])
p=re.findall(r'<polygon>(.*?)</polygon>',x,re.S)
print('## polygon sample',[q[:160] for q in p[:2]])
PY
curl -s -A 'SEQWeatherIntelligence probe' https://reg.bom.gov.au/fwo/IDZ00056.warnings_qld.xml | python3 -c "
import sys,re;x=sys.stdin.read();print('## rss items',x.count('<item>'));[print('## rss',t[:120]) for t in re.findall(r'<title>(.*?)</title>',x)[:12]]"
