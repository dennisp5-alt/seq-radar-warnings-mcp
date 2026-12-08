// Downloads for the candidate-vs-production backtest (Stage 2). GitHub Actions only, never the Worker.
// One file per (model, run): the exact runs each archived production record used, at the six sampling points,
// with the production fields plus the candidate upper-level fields. Cached and resumable; weighted calls
// counted before each request (Open-Meteo weighting); stops after repeated HTTP 429.
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { Budget, weightOf } from '../backtest-runs/core.mjs';
import { FIELDS } from '../../severe-models.js';
import { CANDIDATE_EXTRA_FIELDS } from '../../candidate/engine.js';
export const DIR='data/backtest-candidate';
const plan=JSON.parse(readFileSync(new URL('./plan.json',import.meta.url)));
export const HOURLY=[...FIELDS,...CANDIDATE_EXTRA_FIELDS];
export const runFile=(model,run)=>`${DIR}/${model}_${run.replace(/[:]/g,'')}.json`;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
export function distinctRuns(){
 const m=new Map();
 for(const c of plan.cases)for(const [model,run] of Object.entries(c.runs))if(run)m.set(model+'|'+run,{model,run});
 return [...m.values()];
}
async function main(){
 mkdirSync(DIR,{recursive:true});
 const statePath=`${DIR}/budget.json`;
 const budget=new Budget(existsSync(statePath)?JSON.parse(readFileSync(statePath)):{},{perDay:plan.budget.weighted_calls_per_day,perRun:plan.budget.weighted_calls_per_run,max429:plan.budget.pause_after_consecutive_429});
 const log=[];const w=weightOf({locations:plan.points.length,variables:HOURLY.length,days:3});
 const idCache={};
 for(const {model,run} of distinctRuns()){
  const f=runFile(model,run);if(existsSync(f))continue;if(budget.stopped)break;
  let done=false;
  for(const id of (idCache[model]?[idCache[model]]:plan.model_ids_single_runs[model])){
   if(!budget.canSpend(w)){log.push({model,run,status:'deferred'});done=true;break;}
   budget.spend(w);
   const q=new URLSearchParams({latitude:plan.points.map(p=>p.latitude).join(','),longitude:plan.points.map(p=>p.longitude).join(','),
    hourly:HOURLY.join(','),models:id,run:run.slice(0,16),forecast_hours:'72',timezone:'Australia/Brisbane',wind_speed_unit:'kmh'});
   const r=await fetch('https://single-runs-api.open-meteo.com/v1/forecast?'+q,{headers:{'user-agent':'seq-weather-backtest (GitHub Actions; contact via repository)'},signal:AbortSignal.timeout(120000)}).catch(e=>({ok:false,status:0,text:async()=>String(e)}));
   budget.status(r.status);const text=await r.text();
   log.push({model,id,run,status:r.status,weight:w,...(r.ok?{}:{detail:text.slice(0,160)})});
   if(r.status===429){await sleep(60000);done=true;break;}
   if(r.status===0||r.status>=500){done=true;break;} // transient: not cached, retried next run
   if(r.ok){
    const j=JSON.parse(text);const list=Array.isArray(j)?j:[j];
    writeFileSync(f,JSON.stringify({model,id,run,list:list.map(l=>({latitude:l.latitude,longitude:l.longitude,elevation:l.elevation,hourly:l.hourly}))}));
    idCache[model]=id;done=true;break;
   }
   // 400: try the next identifier for this model; if none left, cache the refusal so it is reported, not retried.
   if(id===plan.model_ids_single_runs[model].at(-1)||idCache[model]){writeFileSync(f,JSON.stringify({model,run,unavailable:true,reason:text.slice(0,200)}));done=true;break;}
   await sleep(plan.budget.seconds_between_requests*1000);
  }
  await sleep(plan.budget.seconds_between_requests*1000);
 }
 writeFileSync(statePath,JSON.stringify(budget.state,null,1));
 writeFileSync(`${DIR}/last_fetch_log.json`,JSON.stringify({at:new Date().toISOString(),stopped:budget.stopped,weighted_this_run:budget.run,log},null,1));
 console.log('weighted calls this run',budget.run,'total',budget.state.total,budget.stopped||'');
}
if(import.meta.url===`file://${process.argv[1]}`)await main();
