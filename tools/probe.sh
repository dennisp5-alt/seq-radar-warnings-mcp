#!/bin/bash
curl -s https://seq-radar-warnings-mcp.dennisp5.workers.dev/health | python3 -c "import json,sys;d=json.load(sys.stdin);print('## deployed version',d.get('version'))"
curl -s 'https://seq-radar-warnings-mcp.dennisp5.workers.dev/api/glance?area=toowoomba' | python3 -c "import json,sys;d=json.load(sys.stdin);print('## deployed glance has today section:', 'today' in d, '| now', d.get('now_aest'))"
