#!/bin/bash
W=https://seq-radar-warnings-mcp.dennisp5.workers.dev
curl -sS -m 30 "$W/health" | head -c 120; echo
echo "=== warnings"; curl -sS -m 40 "$W/api/warnings?area=toowoomba" | python3 -c "import json,sys;d=json.load(sys.stdin);print(d['status'],d.get('sources_retrieved'),d.get('errors'));[print('-',w['title'],'|',w['issued'],'|',w['regional_screen']) for w in d['warnings'][:8]]"
for a in toowoomba mooloolah warwick; do echo "=== bom $a"; curl -sS -m 40 "$W/api/bom-forecast?area=$a" | python3 -c "
import json,sys;d=json.load(sys.stdin);print(d['status'],d.get('town'),d.get('issued_local'),d.get('district'),d.get('reason'))
for x in d.get('days',[])[:3]: print('  ',x['date_aest'],x['precis'],x['chance_of_rain_percent'],x['rain_range'],x['min_c'],x['max_c'],'|',(x['district_text'] or '')[:140])"; done
echo "=== outlook"; curl -sS -m 40 "$W/api/outlook?area=toowoomba&days=3" | head -c 400; echo
