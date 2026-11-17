// CI helper: saves live engine responses as test fixtures, then runs one real publication against them
// into a throwaway database, so the bulletin text can be reviewed before deployment.
// Usage: node tools/capture.mjs <engine-base-url> <out-dir>
import { writeFileSync, mkdirSync } from 'node:fs';
import { d1 } from '../../test/d1-sqlite.js';
import { publishScheduled } from '../src/publish.js';
const [engine='http://localhost:8787',out='test/fixtures/live']=process.argv.slice(2);
mkdirSync(out,{recursive:true});
const paths={glance:'/api/glance?area=toowoomba',severe:'/api/severe?area=toowoomba',warnings:'/api/warnings?area=toowoomba',
 observations:'/api/observations?station=toowoomba',accuracy:'/api/accuracy?area=toowoomba',radar:'/api/radar',glance_mooloolah:'/api/glance?area=mooloolah'};
for(const [k,p] of Object.entries(paths)){
 try{const r=await fetch(engine+p,{signal:AbortSignal.timeout(60000)});const j=await r.json();
  if(k==='observations')j.history=(j.history||[]).slice(0,4);
  writeFileSync(`${out}/${k}.json`,JSON.stringify(j,null,1));console.log('saved',k,r.status,j.status??'');}
 catch(e){console.log('failed',k,String(e).slice(0,120));}
}
// One publication now, as if the 12:30 slot fired, using the local engine.
const env={PUBLICATIONS:d1(),ENGINE:{fetch:(u,i)=>fetch(engine+new URL(u).pathname+new URL(u).search,i)}};
const today=new Date(Date.now()+36e6).toISOString().slice(0,10);
const r=await publishScheduled(env,{scheduledMs:Date.parse(today+'T12:30:00+10:00'),nowMs:Date.now(),retryMs:5000});
console.log('publish',JSON.stringify(r));
const b=env.PUBLICATIONS.raw.prepare('SELECT * FROM bulletins').all();
writeFileSync(`${out}/bulletin-sample.json`,JSON.stringify({result:r,bulletins:b},null,1));
const again=await publishScheduled(env,{scheduledMs:Date.parse(today+'T12:30:00+10:00'),nowMs:Date.now(),retryMs:0});
console.log('repeat',JSON.stringify(again));
if(r.status!=='published'||again.status!=='duplicate'){console.log('FAIL publication check');process.exit(1);}
console.log('PASS publication check');
