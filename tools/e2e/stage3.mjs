// Staging check for Stage 3 (engine verification). Two phases:
//  before — the live staging archive (today's run only): reports say "collecting", day view "not closed".
//  after  — after tools/e2e/stage3-seed.mjs has seeded a synthetic past archive into the LOCAL database:
//           run the scheduled job, check stored records, the skill report, filters, the day view, the
//           forecast-as-issued route and that a repeat run stores nothing new.
// Usage: node tools/e2e/stage3.mjs http://localhost:8787 e2e before|after
import { writeFileSync, mkdirSync } from 'node:fs';
const [base='http://localhost:8787',out='e2e',phase='before']=process.argv.slice(2);
mkdirSync(out,{recursive:true});
const fails=[],ok=(c,m)=>{if(!c)fails.push(m);console.log((c?'PASS ':'FAIL ')+m);};
// Raw engine routes are private: send the staging token (ENGINE_API_TOKEN, generated per CI run) as a Bearer header.
const AUTH=process.env.ENGINE_API_TOKEN?{authorization:'Bearer '+process.env.ENGINE_API_TOKEN}:{};
const get=async p=>{const r=await fetch(base+p,{headers:AUTH});return r.json();};
const status=async(p,h={})=>(await fetch(base+p,{headers:h})).status;
const COLLECTING='Collecting verification data — insufficient evidence for a reliable model ranking.';
const aest=ms=>new Date(ms+36e6).toISOString().slice(0,10);
// The latest day the job can score now (final 60 hours after it ends), whatever the time of day.
const today=aest(Date.now()),lastClosed=aest(Date.now()-84*3600e3),notFinal=aest(Date.now()-864e5);

if(phase==='before'){
 ok(!!process.env.ENGINE_API_TOKEN,'staging token present for the private routes');
 for(const p of ['/api/engine?area=toowoomba','/api/engine/matched?area=toowoomba&day='+today,'/api/engine/day?area=toowoomba&day='+today,'/api/engine/issue?run_id='+encodeURIComponent('toowoomba|'+today+'T06:00')]){
  ok(await status(p)===401,'private without a token: '+p.split('?')[0]);
  ok(await status(p,{authorization:'Bearer wrong-token-'+'x'.repeat(40)})===401,'private with a wrong token: '+p.split('?')[0]);
  ok(await status(p+'&token='+encodeURIComponent(process.env.ENGINE_API_TOKEN||''))===401,'a token in the URL is never accepted: '+p.split('?')[0]);
 }
 const pub=await (await fetch(base+'/api/engine/skill?area=toowoomba')).json();
 ok(pub.view==='public'&&!JSON.stringify(pub).includes('internal_diagnostics'),'skill report public without provisional figures');
 const ok200=await status('/api/bom-forecast?area=toowoomba');ok(ok200===200,'official BOM forecast still public ('+ok200+')');
 const s=await get('/api/engine/skill?area=toowoomba');
 writeFileSync(`${out}/stage3-skill-before.json`,JSON.stringify(s,null,1));
 ok(s.status==='ok'&&s.headline===COLLECTING,'skill report served, collecting ('+s.status+')');
 ok(s.archive?.engine_runs_stored>=1&&s.archive.verification_records===0,'archive counted: '+s.archive?.engine_runs_stored+' run(s), '+s.archive?.verification_records+' records');
 const m=await get('/api/engine/skill?area=mooloolah&variable=tmax&lead=prev_evening');
 ok(m.station?.approximate===true&&Object.keys(m.variables||{}).join()==='tmax'&&Object.keys(m.variables.tmax.leads).join()==='prev_evening','filters and Nambour approximation flag');
 const d=await get('/api/engine/day?area=toowoomba&day='+today);
 ok(d.status==='not_closed','today is not closed ('+d.status+')');
 const e=await get('/api/engine?area=toowoomba');
 const run=e.runs?.[0];
 if(run){const iss=await get('/api/engine/issue?run_id='+encodeURIComponent(run.run_id));
  ok(iss.status==='ok'&&iss.hours.length===run.hours.length&&iss.issue_utc===run.issue_utc,'forecast exactly as issued: '+run.run_id+' ('+iss.hours?.length+' hours)');}
 const bad=await get('/api/engine/issue?run_id='+encodeURIComponent("x' OR 1=1"));
 ok(bad.status==='invalid_run_id','malformed run id refused');
}else{
 const before=(await get('/api/engine/skill?area=toowoomba&days=10&v='+Date.now())).archive?.verification_records??0;
 await fetch(base+'/__scheduled?cron='+encodeURIComponent('*/30 * * * *'));
 let d;
 for(let i=0;i<30;i++){await new Promise(r=>setTimeout(r,4000));d=await get('/api/engine/day?area=toowoomba&day='+lastClosed);if(d.status==='ok')break;}
 writeFileSync(`${out}/stage3-day.json`,JSON.stringify(d,null,1));
 ok(d.status==='ok','records stored for '+lastClosed+' by the scheduled job ('+d.status+', '+(d.records?.length||0)+' records)');
 const tmax=d.records?.find(r=>r.variable==='tmax'&&r.lead==='prev_evening');
 ok(tmax?.status==='complete'&&tmax.issue_run_id==='toowoomba|'+aest(Date.parse(lastClosed+'T12:00:00+10:00')-864e5)+'T18:00','maximum scored from the evening-before run ('+tmax?.status+', '+tmax?.issue_run_id+')');
 ok(tmax&&typeof tmax.observed.value==='number'&&typeof tmax.sources.engine.value==='number'&&tmax.sources.bom?.status==='ok','engine, observation and BOM values present');
 const rain=d.records?.find(r=>r.variable==='rain'&&r.lead==='prev_evening');
 ok(rain&&rain.observed.status==='ok'&&rain.sources.bom.value===null&&rain.sources.bom.range_text,'rain: counter total, BOM kept as chance and range');
 const nf=await get('/api/engine/day?area=toowoomba&day='+notFinal);
 ok(nf.status==='not_closed','yesterday is not final yet: nothing stored ('+nf.status+')');
 const s=await get('/api/engine/skill?area=toowoomba&days=10&v2='+Date.now());
 writeFileSync(`${out}/stage3-skill-after.json`,JSON.stringify(s,null,1));
 const c=s.variables?.tmax?.leads?.prev_evening?.coverage;
 ok(c&&c.complete_matched_days>=2&&c.complete_matched_days<30,'coverage counted: '+JSON.stringify(c&&{possible:c.possible_days,complete:c.complete_matched_days,needed:c.needed_for_comparison}));
 ok(s.headline===COLLECTING&&s.variables.tmax.leads.prev_evening.results.status==='insufficient_evidence','still collecting: no ranking published');
 ok(/not for publication/.test(s.variables.tmax.leads.prev_evening.internal_diagnostics?.label||''),'provisional figures labelled as not for publication');
 const n1=s.archive.verification_records;
 ok(n1>before,'verification records: '+before+' → '+n1);
 await fetch(base+'/__scheduled?cron='+encodeURIComponent('*/30 * * * *'));
 await new Promise(r=>setTimeout(r,8000));
 const n2=(await get('/api/engine/skill?area=toowoomba&days=10&v3='+Date.now())).archive.verification_records;
 ok(n2===n1,'a repeat run stores nothing new ('+n1+' → '+n2+')');
 const run=tmax&&await get('/api/engine/issue?run_id='+encodeURIComponent(tmax.issue_run_id));
 ok(run?.status==='ok'&&run.hours.length===48,'the scored forecast is available exactly as issued');
}
if(fails.length){console.log(fails.length+' Stage 3 check(s) failed');process.exit(1);}
