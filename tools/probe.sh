#!/bin/bash
# Lists BOM precis locations and district forecast text, from the reg mirror.
curl -sS -m 60 -o /tmp/p.xml https://reg.bom.gov.au/fwo/IDQ11295.xml
python3 - <<'PY'
import re
x=open('/tmp/p.xml').read()
print(re.findall(r'<issue-time-local[^>]*>([^<]*)<',x)[:1], re.findall(r'<next-routine-issue-time-local[^>]*>([^<]*)<',x)[:1])
names=re.findall(r'<area aac="([^"]+)" description="([^"]+)" type="location" parent-aac="([^"]+)"',x)
want=['toowoomba','brisbane','warwick','kingaroy','mooloolah','maroochydore','nambour','sunshine','caloundra','gatton','oakey','dalby','stanthorpe','maleny','landsborough','beerwah','palmwoods','buderim']
print(len(names),'locations')
for a,d,p in names:
    if any(w in d.lower() for w in want): print(a,d,p)
i=x.find('description="Brisbane" type="location"'); print(x[i:i+1500])
PY
curl -sS -m 60 -o /tmp/d.xml https://reg.bom.gov.au/fwo/IDQ11290.xml; echo "IDQ11290 $(wc -c </tmp/d.xml)"
python3 - <<'PY'
x=open('/tmp/d.xml').read()
i=x.find('aac="QLD_PW013"'); print(x[max(0,i-100):i+2600])
PY
