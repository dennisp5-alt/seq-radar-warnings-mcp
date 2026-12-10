// Stage 4 downloads (GitHub Actions only, never the Worker). The Stage 3 files (production fields plus the Stage 3
// extras, one per model run) are restored from the Stage 3 workflow's artifact; this adds ONLY the Stage 4 extra
// fields (surface pressure and the extra pressure levels) for the same runs at the same six points, so all three
// engines are compared on identical inputs. Runs without a Stage 3 file (9 Dec onward) are fetched whole.
// Variables a model's Single Runs product rejects are dropped one at a time and recorded (never silently).
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { Budget, weightOf } from '../backtest-runs/core.mjs';
import { V2_EXTRA_FIELDS } from '../../candidate/v2/engine.js';
import { DIR, HOURLY, runFile, orderedRuns, complete } from './fetch.mjs';
const plan=JSON.parse(readFileSync(new URL('./plan.json',import.meta.url)));
export const EXTRA=V2_EXTRA_FIELDS.filter(f=>!HOURLY.includes(f));
export const x2File=(model,run)=>`${DIR}/x2/${model}_${run.replace(/[:]/g,'')}.json`;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let httpFetch=globalThis.fetch,dispatcher;
try{const u=await import('undici');httpFetch=u.fetch;dispatcher=new u.Agent({connect:{timeout:120000},headersTimeout:300000,bodyTimeout:300000});}catch{}
// Hours needed from each run: to the end of the latest valid day that uses it.
function horizons(){const m=new Map();
 for(const c of plan.cases)for(const [mo,r] of Object.entries(c.runs))if(r){const h=Math.ceil((Date.parse(c.day+'T24:00:00+10:00')-Date.parse(r+':00Z'))/3600000)+1;m.set(mo+'|'+r,Math.max(m.get(mo+'|'+r)||0,h));}
 return m;}
async function main(){
 mkdirSync(DIR+'/x2/pt',{recursive:true});
 const statePath=`${DIR}/budget-v2.json`;
 const budget=new Budget(existsSync(statePath)?JSON.parse(readFileSync(statePath)):{},{perDay:plan.budget.weighted_calls_per_day,perRun:plan.budget.weighted_calls_per_run,max429:plan.budget.pause_after_consecutive_429});
 const log=[],hz=horizons(),deadline=Date.now()+(Number(process.env.FETCH_MINUTES)||300)*60000;
 const ids=plan.model_ids_single_runs;
 const get=async(model,id,run,pt,vars,hours)=>{
  const w=weightOf({locations:1,variables:vars.length,days:Math.ceil(hours/24)});
  for(let attempt=1;attempt<=6;attempt++){
   if(!budget.canSpend(w))return {deferred:true};budget.spend(w);
   const q=new URLSearchParams({latitude:String(pt.latitude),longitude:String(pt.longitude),hourly:vars.join(','),models:id,run:run.slice(0,16),forecast_hours:String(Math.min(96,hours)),timezone:'Australia/Brisbane',wind_speed_unit:'kmh'});
   const t0=Date.now();
   const r=await httpFetch('https://single-runs-api.open-meteo.com/v1/forecast?'+q,{headers:{'user-agent':'seq-weather-backtest (GitHub Actions; contact via repository)'},signal:AbortSignal.timeout(300000),...(dispatcher?{dispatcher}:{})}).catch(e=>({ok:false,status:0,text:async()=>String(e)}));
   const text=await r.text();
   log.push({model,id,run,point:pt.id,status:r.status,ms:Date.now()-t0,attempt,vars:vars.length,...(r.ok?{}:{detail:text.slice(0,200)})});
   if(r.ok)return {json:JSON.parse(text)};
   if(r.status===400)return {refused:text.slice(0,300)};
   await sleep((r.status===429?90:20)*1000*attempt);
  }
  return {failed:true};
 };
 // Fetch vars for one point, dropping any variable the server names as invalid.
 const getPoint=async(model,id,run,pt,vars,hours)=>{
  let v=[...vars];const dropped=[];
  for(let k=0;k<12&&v.length;k++){
   const res=await get(model,id,run,pt,v,hours);
   if(!res.refused)return {...res,dropped};
   const bad=v.find(x=>res.refused.includes(x));
   if(!bad)return {refused:res.refused,dropped};
   dropped.push(bad);v=v.filter(x=>x!==bad);
  }
  return {refused:'no variables left',dropped};
 };
 outer: for(const {model,run} of orderedRuns()){
  const out=x2File(model,run);if(existsSync(out))continue;
  const base=existsSync(runFile(model,run))?JSON.parse(readFileSync(runFile(model,run))):null;
  if(base?.unavailable){writeFileSync(out,JSON.stringify({model,run,unavailable:true,reason:'Stage 3 run unavailable: '+base.reason}));continue;}
  const whole=!base; // no Stage 3 file: fetch every field
  const vars=whole?[...HOURLY,...EXTRA]:EXTRA,hours=hz.get(model+'|'+run)||72;
  const tryIds=base?.id?[base.id]:ids[model];
  let saved=false;
  for(const id of tryIds){
   const list=Array(plan.points.length),dropAll=new Set();let bad=false,stop=null;
   // Points in small parallel batches: the Single Runs server is slow to answer (~40 s), not rate-limited at this pace.
   const CONC=Number(process.env.FETCH_CONCURRENCY)||3;
   const one=async k=>{
    const pf=`${DIR}/x2/pt/${model}_${run.replace(/[:]/g,'')}_${k}.json`;
    if(existsSync(pf)){const j=JSON.parse(readFileSync(pf));list[k]=j;(j.dropped||[]).forEach(d=>dropAll.add(d));return;}
    if(Date.now()>deadline){stop='time';return;}
    const res=await getPoint(model,id,run,plan.points[k],vars,hours);
    if(res.deferred){stop='budget';return;}
    if(res.failed){stop='failed';return;}
    if(res.refused){bad=true;log.push({model,id,run,note:'refused: '+res.refused});return;}
    const j=res.json,loc={latitude:j.latitude,longitude:j.longitude,elevation:j.elevation,hourly:j.hourly,dropped:res.dropped};
    if(whole&&!complete(loc)){bad=true;log.push({model,id,run,note:'identifier returned incomplete core fields'});return;}
    res.dropped.forEach(d=>dropAll.add(d));writeFileSync(pf,JSON.stringify(loc));list[k]=loc;
   };
   for(let k=0;k<plan.points.length&&!bad&&!stop;k+=CONC){
    await Promise.all(Array.from({length:Math.min(CONC,plan.points.length-k)},(_,j)=>one(k+j)));
    await sleep(plan.budget.seconds_between_requests*1000);
   }
   if(stop==='time'){log.push({note:'time limit reached'});break outer;}
   if(stop==='budget')break outer;
   if(stop==='failed'){log.push({model,run,note:'skipped after repeated failures; retried next run'});continue outer;}
   if(!bad){
    writeFileSync(out,JSON.stringify({model,id,run,whole,dropped:[...dropAll],list}));
    if(whole)writeFileSync(runFile(model,run),JSON.stringify({model,id,run,list:list.map(({dropped,...l})=>l)}));
    saved=true;break;
   }
  }
  if(!saved)writeFileSync(out,JSON.stringify({model,run,unavailable:true,reason:'no identifier served the Stage 4 fields'}));
 }
 writeFileSync(statePath,JSON.stringify(budget.state,null,1));
 writeFileSync(`${DIR}/last_fetch_v2_log.json`,JSON.stringify({at:new Date().toISOString(),stopped:budget.stopped,weighted_this_run:budget.run,extra_fields:EXTRA.length,log},null,1));
 console.log('Stage 4 extras: weighted this run',budget.run,'requests',log.length);
}
if(import.meta.url===`file://${process.argv[1]}`)await main();
