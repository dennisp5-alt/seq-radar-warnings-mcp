#!/bin/bash
B=https://seq-radar-warnings-mcp.dennisp5.workers.dev
python3 - <<PY
import json,urllib.request,time
B='$B'
def get(p):
    t=time.time();r=urllib.request.urlopen(urllib.request.Request(B+p,headers={'user-agent':'probe'}),timeout=60);return json.load(r),round(time.time()-t,1)
d,t=get('/health');print('## health',t,'s version',d.get('version'))
g,t=get('/api/glance?area=toowoomba');print('## glance',t,'s',g.get('status'),'| today',g.get('today',{}).get('label'),'| tomorrow',g.get('tomorrow',{}).get('label'),'| models',[m['label']+':'+m['source_kind'] for m in g.get('models',[])])
print('## next12',' '.join(g.get('next_hours',{}).get('summary',[]))[:300])
print('## today parts',[p['label'] for p in g.get('today',{}).get('parts',[])])
s,t=get('/api/severe?area=toowoomba');print('## severe',t,'s',s.get('status'),'| daily',[(x['date_aest'],x['levels'].get('organised'),(x.get('main_period') or {}).get('label')) for x in s.get('daily',[])])
w,t=get('/api/warnings?area=toowoomba');print('## warnings',t,'s feed_ok',w.get('feed_ok'),'| sources',[x.get('source','')[:60]+':'+str(x.get('entries')) for x in w.get('sources_retrieved',[])],'| active',[x['relevance']+': '+x['title'][:60] for x in w.get('warnings',[]) if x.get('active') and x['relevance']!='not_matched'])
PY
