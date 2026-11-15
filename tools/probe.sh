#!/bin/bash
W=https://seq-radar-warnings-mcp.dennisp5.workers.dev
curl -sS -m 30 "$W/health" | head -c 110; echo
curl -sS -m 60 "$W/api/outlook?area=toowoomba" | python3 -c "import json,sys;d=json.load(sys.stdin);print('outlook',d['status'],len(d.get('days',[])),'days, fallbacks',d.get('ensemble_fallback_models'));[print('  ',x['date_aest'],[(m['model'][:5],m['rain_mm'],m['max_c']) for m in x['models']]) for x in d.get('days',[])[:3]]"
curl -sS -m 40 "$W/api/bom-forecast?area=toowoomba" | python3 -c "import json,sys;d=json.load(sys.stdin);print('bom',d['status'],d.get('issued_local'),len(d.get('days',[])),'days')"
