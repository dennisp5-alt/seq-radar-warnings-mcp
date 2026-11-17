// Read-only production check of the public HTTP API (GET requests only, no credentials).
// Usage: node tools/prodcheck/check.mjs <base-url> [--expect-private] [--expect-version=x.y.z]
// Reports the version, the Stage 3 verification status, and whether the raw engine routes are private.
// With --expect-private, open raw routes fail the check (use after the access fix is deployed).
const args=process.argv.slice(2);
const base=(args.find(a=>!a.startsWith('--'))||'https://seq-radar-warnings-mcp.dennisp5.workers.dev').replace(/\/$/,'');
const expectPrivate=args.includes('--expect-private');
const expectVersion=(args.find(a=>a.startsWith('--expect-version='))||'').split('=')[1]||null;
const fails=[],ok=(c,m)=>{if(!c)fails.push(m);console.log((c?'PASS ':'FAIL ')+m);},info=m=>console.log('INFO '+m);
const get=async p=>{const r=await fetch(base+p,{headers:{'user-agent':'seq-weather production check'}});let j=null;try{j=await r.json();}catch{}return {status:r.status,json:j};};
const aest=ms=>new Date(ms+36e6).toISOString().slice(0,10);
const today=aest(Date.now());

const h=await get('/health');
ok(h.status===200&&h.json?.status==='online','health online ('+h.status+')');
info('version '+h.json?.version);
if(expectVersion)ok(h.json?.version===expectVersion,'version is '+expectVersion);

for(const area of ['toowoomba','mooloolah']){
 const s=await get('/api/engine/skill?area='+area+'&v='+Date.now());
 ok(s.status===200&&s.json?.status==='ok','skill report '+area+' ('+s.status+' '+s.json?.status+')');
 info(area+': mode '+s.json?.mode+'; headline: '+s.json?.headline);
 info(area+': engine runs stored '+s.json?.archive?.engine_runs_stored+', verification records '+s.json?.archive?.verification_records+', first issue '+s.json?.archive?.first_engine_issue);
 const c=s.json?.variables?.tmax?.leads?.prev_evening?.coverage;
 if(c)info(area+': maximum, evening before: possible '+c.possible_days+', complete '+c.complete_matched_days+', needed '+c.needed_for_comparison);
 ok(s.json?.mode==='shadow','engine in shadow mode ('+s.json?.mode+')');
 const raw=JSON.stringify(s.json||{});
 if(s.json?.view)ok(!raw.includes('internal_diagnostics'),'public skill report carries no provisional figures');
 else info('skill report has no public/authorised view yet (pre-v0.17.1)');
}

for(const p of ['/api/engine?area=toowoomba','/api/engine/matched?area=toowoomba&day='+today,'/api/engine/day?area=toowoomba&day='+today,'/api/engine/issue?run_id='+encodeURIComponent('toowoomba|'+today+'T06:00')]){
 const r=await get(p);
 const state=r.status===401?'PRIVATE':r.status===200?'OPEN':'HTTP '+r.status;
 if(expectPrivate)ok(r.status===401,'raw engine route private: '+p.split('?')[0]+' → '+state);
 else info('raw engine route '+p.split('?')[0]+' → '+state);
}

for(const p of ['/api/bom-forecast?area=toowoomba','/api/glance?area=toowoomba','/api/warnings?area=toowoomba']){
 const r=await get(p);ok(r.status===200,'public route still public: '+p.split('?')[0]+' ('+r.status+')');
}
if(fails.length){console.log(fails.length+' production check(s) failed');process.exit(1);}
console.log('Production check complete (read-only).');
