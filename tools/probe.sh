#!/bin/bash
W=https://seq-radar-warnings-mcp.dennisp5.workers.dev
curl -sS -m 30 "$W/health" | head -c 110; echo
curl -sS -m 60 "$W/api/outlook?area=toowoomba" | python3 -c "import json,sys;d=json.load(sys.stdin);print('outlook',d['status'],len(d.get('days',[])),'days, fallbacks',d.get('ensemble_fallback_models'))"
curl -sS -m 40 "$W/api/bom-forecast?area=toowoomba" | python3 -c "import json,sys;d=json.load(sys.stdin);print('bom',d['status'],d.get('issued_local'),len(d.get('days',[])),'days')"
curl -sS -m 40 "$W/api/warnings" | python3 -c "import json,sys;d=json.load(sys.stdin);print('warnings',d['status'],d.get('total_items'),'entries')"
