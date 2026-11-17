// Staging check for the Stage 1 independent engine (shadow mode): runs the half-hourly scheduled job with
// the staging-only ENGINE_TEST_ANY_SLOT switch, against live Open-Meteo, then checks the stored snapshots.
// Usage: node tools/e2e/engine.mjs http://localhost:8787 e2e
import { writeFileSync, mkdirSync } from 'node:fs';
const [base='http://localhost:8787',out='e2e']=process.argv.slice(2);
mkdirSync(out,{recursive:true});
const fails=[],ok=(c,m)=>{if(!c)fails.push(m);console.log((c?'PASS ':'FAIL ')+m);};
// Raw engine routes are private: send the staging token (ENGINE_API_TOKEN, generated per CI run) as a Bearer header.
const AUTH=process.env.ENGINE_API_TOKEN?{authorization:'Bearer '+process.env.ENGINE_API_TOKEN}:{};
const get=async p=>{const r=await fetch(base+p,{headers:AUTH});return r.json();};
const before=await get('/api/engine?area=toowoomba');
ok(['no_runs_yet','ok'].includes(before.status),'engine report served before the run ('+before.status+')');
await fetch(base+'/__scheduled?cron='+encodeURIComponent('*/30 * * * *'));
let reports={};
// Areas run one after the other; with timeouts and the retry pause one area can take a few minutes.
for(let i=0;i<100;i++){
 await new Promise(r=>setTimeout(r,5000));
 reports={toowoomba:await get('/api/engine?area=toowoomba'),mooloolah:await get('/api/engine?area=mooloolah')};
 if(Object.values(reports).every(r=>r.status==='ok'))break;
 if(i%12===11)console.log('  waiting for snapshots: '+Object.entries(reports).map(([a,r])=>a+'='+r.status).join(' '));
}
for(const [area,r] of Object.entries(reports)){
 writeFileSync(`${out}/engine-${area}.json`,JSON.stringify(r,null,1));
 ok(r.status==='ok','engine snapshot stored for '+area+' ('+r.status+')');
 const run=r.runs?.[0];if(!run)continue;
 console.log('  '+area,run.issue_slot_aest,run.status,'models',run.models.map(m=>m.model+':'+m.status+(m.used?'':'(unused)')+(m.retried?' (retried)':'')+' run '+(m.run_init_utc||'?')+(m.reason?' — '+m.reason:'')).join(' | '));
 // Open-Meteo rate-limits GitHub's shared runner addresses at times; that is reported as a skip with the
 // reasons, not as a failure of this branch. Storage, labels and idempotency are still checked.
 const upstream=run.status==='insufficient_models'&&run.models.every(m=>/429|rate|timed out|timeout|503|limit/i.test(m.reason||''));
 if(upstream){console.log('SKIP '+area+' forecast content: Open-Meteo refused or timed out from CI');ok(run.hours.length===0,area+' stored a visible gap with no hours');continue;}
 ok(['ok','partial'].includes(run.status),area+' snapshot status '+run.status);
 ok(run.hours.length>=40&&run.hours.every(h=>h.lead_h>0&&h.lead_h<=48),area+' has '+run.hours.length+' hours, all after issue and within 48 h');
 ok(run.models.filter(m=>m.used).length>=2,area+' uses at least two models');
 ok(run.models.every(m=>!m.used||!m.run_available_utc||Date.parse(m.run_available_utc)<=Date.parse(run.issue_utc)),area+' uses no model run published after issue');
 const h=run.hours.find(x=>x.temp!==null);
 ok(h&&h.temp_lo<=h.temp&&h.temp<=h.temp_hi,area+' median lies within the model range');
 ok(/shadow mode/.test(r.label)&&/Not an official forecast/.test(r.label),area+' labelled experimental shadow output');
 console.log('  '+area+' summary: '+(run.text||[]).map(t=>t.heading+': '+t.text).join(' / ').slice(0,600));
}
// A second scheduled run in the same slot must not add snapshots.
await fetch(base+'/__scheduled?cron='+encodeURIComponent('*/30 * * * *'));
await new Promise(r=>setTimeout(r,8000));
const again=await get('/api/engine?area=toowoomba');
ok(again.runs_stored===reports.toowoomba?.runs_stored,'repeat run in the same slot stored nothing new ('+again.runs_stored+')');
// Stage 2: the BOM forecast current at the engine slot is archived after the engine, and matched records are served.
const tomorrow=new Date(Date.now()+34*3600000).toISOString().slice(0,10);
for(const area of ['toowoomba','mooloolah']){
 let m;
 for(let i=0;i<12;i++){m=await get('/api/engine/matched?area='+area+'&day='+tomorrow);if((m.counts?.bom_issues||0)>=1)break;await new Promise(r=>setTimeout(r,5000));}
 writeFileSync(`${out}/matched-${area}.json`,JSON.stringify(m,null,1));
 ok(m.status==='ok','matched records served for '+area+' '+tomorrow+' ('+m.status+(m.reason?' '+m.reason:'')+')');
 ok(m.station?.wmo===(area==='toowoomba'?'95551':'95572'),area+' verified against station '+m.station?.wmo+' '+(m.station?.distance_km??'?')+' km');
 const bomOk=(m.counts?.bom_issues||0)>=1;
 if(!bomOk)console.log('SKIP '+area+' BOM baseline content: no BOM issue archived (BOM may have refused CI) — counts '+JSON.stringify(m.counts));
 else{
  const run=m.runs?.find(r=>r.bom);
  ok(run&&Number.isFinite(run.bom.tmax??run.bom.tmin)&&run.bom.bom_issue_utc<=run.issue_utc,area+' BOM forecast issued at or before the engine ('+run?.bom?.bom_issue_utc+' <= '+run?.issue_utc+')');
 }
 const r=m.runs?.[m.runs.length-1];
 if(r)console.log('  '+area+' matched: lead '+r.lead_days+' d, engine max '+r.daily.engine.tmax.value+', four-model mean max '+r.daily.four_model_mean.tmax.value+', BOM max '+(r.bom?.tmax??'—')+', observed '+m.observed.tmax.status);
 ok(/No accuracy scores yet/.test(m.label),area+' matched records carry no scores');
}
if(fails.length){console.log(fails.length+' engine check(s) failed');process.exit(1);}
