// Downloads for the candidate-vs-production backtest (Stage 2). GitHub Actions only, never the Worker.
// One file per (model, run): the exact runs each archived production record used, at the six sampling points,
// with the production fields plus the candidate upper-level fields. Cached and resumable; weighted calls
// counted before each request (Open-Meteo weighting); stops after repeated HTTP 429.
import { existsSync, mkdirSync, writeFileSync, readFileSync, unlinkSync } from 'node:fs';
import { Budget, weightOf } from '../backtest-runs/core.mjs';
import { FIELDS } from '../../severe-models.js';
import { CANDIDATE_EXTRA_FIELDS } from '../../candidate/engine.js';
export const DIR='data/backtest-candidate';
const plan=JSON.parse(readFileSync(new URL('./plan.json',import.meta.url)));
export const HOURLY=[...FIELDS,...CANDIDATE_EXTRA_FIELDS];
export const runFile=(model,run)=>`${DIR}/${model}_${run.replace(/[:]/g,'')}.json`;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// The Single Runs server can take minutes to open a run it has not served recently (first point up to 200 s,
// later points under 1 s), longer than Node's built-in 10 s connect timeout ("fetch failed", 8 Dec 2026).
// undici's own fetch with a 120 s connect timeout is used when installed (the workflow installs it).
let httpFetch=globalThis.fetch,dispatcher;
try{const u=await import('undici');httpFetch=u.fetch;dispatcher=new u.Agent({connect:{timeout:120000},headersTimeout:300000,bodyTimeout:300000});}catch{}
export function distinctRuns(){
 const m=new Map();
 for(const c of plan.cases)for(const [model,run] of Object.entries(c.runs))if(run)m.set(model+'|'+run,{model,run});
 return [...m.values()];
}
// Priority: storm and event days first, so an interrupted run still covers the cases that matter most.
const PRIORITY=['2026-12-10','2026-12-09','2026-12-07','2026-11-16','2026-11-29','2026-12-08','2026-12-05','2026-11-28','2026-11-24','2026-12-03'];
export function orderedRuns(){
 const rank=d=>{const i=PRIORITY.indexOf(d);return i<0?99:i;};
 const m=new Map();
 for(const c of [...plan.cases].sort((x,y)=>rank(x.day)-rank(y.day)||x.day.localeCompare(y.day)))
  for(const [model,run] of Object.entries(c.runs))if(run&&!m.has(model+'|'+run))m.set(model+'|'+run,{model,run});
 return [...m.values()];
}
// A response counts as complete only if it carries the core surface and upper-air fields (the GFS 0.25° product
// alone has no 2 m fields: 8 Dec 2026). Incomplete cached files are removed and fetched again.
export const CORE_FIELDS=['temperature_2m','dew_point_2m','cape','temperature_500hPa','wind_speed_500hPa'];
export const complete=loc=>CORE_FIELDS.every(f=>(loc?.hourly?.[f]||[]).some(v=>v!==null&&v!==undefined));
const pointFile=(model,run,k)=>`${DIR}/pt/${model}_${run.replace(/[:]/g,'')}_${k}.json`;
async function main(){
 mkdirSync(DIR+'/pt',{recursive:true});
 const statePath=`${DIR}/budget.json`;
 const budget=new Budget(existsSync(statePath)?JSON.parse(readFileSync(statePath)):{},{perDay:plan.budget.weighted_calls_per_day,perRun:plan.budget.weighted_calls_per_run,max429:plan.budget.pause_after_consecutive_429});
 const log=[];const w=weightOf({locations:1,variables:HOURLY.length,days:3});
 const deadline=Date.now()+(Number(process.env.FETCH_MINUTES)||300)*60000;
 const idCache={};
 // One location per request, one request at a time: multi-location requests for 39 variables timed out and the
 // abandoned requests then counted as concurrent (HTTP 429 "Too many concurrent requests"), 8 Dec 2026.
 const get=async(model,id,run,pt)=>{
  for(let attempt=1;attempt<=6;attempt++){
   if(!budget.canSpend(w))return {deferred:true};
   budget.spend(w);
   const q=new URLSearchParams({latitude:String(pt.latitude),longitude:String(pt.longitude),hourly:HOURLY.join(','),models:id,run:run.slice(0,16),forecast_hours:'72',timezone:'Australia/Brisbane',wind_speed_unit:'kmh'});
   const t0=Date.now();
   const r=await httpFetch('https://single-runs-api.open-meteo.com/v1/forecast?'+q,{headers:{'user-agent':'seq-weather-backtest (GitHub Actions; contact via repository)'},signal:AbortSignal.timeout(300000),...(dispatcher?{dispatcher}:{})}).catch(e=>({ok:false,status:0,text:async()=>String(e)}));
   const text=await r.text();
   log.push({model,id,run,point:pt.id,status:r.status,ms:Date.now()-t0,attempt,...(r.ok?{}:{detail:text.slice(0,160)})});
   if(r.ok)return {json:JSON.parse(text)};
   if(r.status===400)return {refused:text.slice(0,200)};
   await sleep((r.status===429?90:20)*1000*attempt); // 429 / timeout / network: back off, then retry
  }
  return {failed:true};
 };
 for(const {model,run} of orderedRuns()){ // drop incomplete cached results so they are fetched again
  const f=runFile(model,run);if(!existsSync(f))continue;const j=JSON.parse(readFileSync(f));
  if(!j.unavailable&&!(j.list||[]).every(complete)){unlinkSync(f);for(let k=0;k<plan.points.length;k++){const pf=pointFile(model,run,k);if(existsSync(pf))unlinkSync(pf);}log.push({model,run,note:'incomplete cached result removed'});}
 }
 outer: for(const {model,run} of orderedRuns()){
  const f=runFile(model,run);if(existsSync(f))continue;
  const ids=idCache[model]?[idCache[model]]:plan.model_ids_single_runs[model];
  let list=[],refusedAll=true,reason='';
  for(const id of ids){
   list=[];let refused=false;
   for(let k=0;k<plan.points.length;k++){
    if(Date.now()>deadline){log.push({note:'time limit reached'});break outer;}
    const pf=pointFile(model,run,k);
    if(existsSync(pf)){list.push(JSON.parse(readFileSync(pf)));continue;}
    const res=await get(model,id,run,plan.points[k]);
    if(res.deferred)break outer;
    if(res.failed){log.push({model,run,note:'skipped after repeated failures; retried on the next run'});continue outer;}
    if(res.refused){refused=true;reason=res.refused;break;}
    const j=res.json,loc={latitude:j.latitude,longitude:j.longitude,elevation:j.elevation,hourly:j.hourly};
    if(!complete(loc)){refused=true;reason='identifier '+id+' returned no '+CORE_FIELDS.filter(f=>!(loc.hourly?.[f]||[]).some(v=>v!==null)).join(', ');log.push({model,id,run,note:reason});break;}
    writeFileSync(pf,JSON.stringify(loc));list.push(loc);
    await sleep(plan.budget.seconds_between_requests*1000);
   }
   if(!refused){refusedAll=false;idCache[model]=id;writeFileSync(f,JSON.stringify({model,id,run,list}));break;}
  }
  if(refusedAll)writeFileSync(f,JSON.stringify({model,run,unavailable:true,reason}));
 }
 writeFileSync(statePath,JSON.stringify(budget.state,null,1));
 writeFileSync(`${DIR}/last_fetch_log.json`,JSON.stringify({at:new Date().toISOString(),stopped:budget.stopped,weighted_this_run:budget.run,log},null,1));
 console.log('weighted calls this run',budget.run,'total',budget.state.total,'requests',log.length);
}
if(import.meta.url===`file://${process.argv[1]}`)await main();
