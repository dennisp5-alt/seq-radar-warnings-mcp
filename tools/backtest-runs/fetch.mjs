// Downloads for the ECMWF Single Runs backtest. GitHub Actions only (never the Worker), so the app's live
// and scheduled requests are never competed with from the same address. Every download is cached under
// data/backtest-runs (actions/cache) and skipped when present, so an interrupted job resumes without
// duplicates. Weighted Open-Meteo calls are counted before each request; the job stops for the day at
// the budget or after repeated HTTP 429.
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { Budget, weightOf, latestAvailableRun, runParam, issueMs } from './core.mjs';
export const DIR='data/backtest-runs';
const plan=JSON.parse(readFileSync(new URL('./plan.json',import.meta.url)));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
mkdirSync(DIR,{recursive:true});
const statePath=`${DIR}/budget.json`;
const budget=new Budget(existsSync(statePath)?JSON.parse(readFileSync(statePath)):{},{perDay:plan.budget.weighted_calls_per_day,perRun:plan.budget.weighted_calls_per_run,max429:plan.budget.pause_after_consecutive_429});
const log=[];
export function targetDays(){
 if(plan.mode==='pilot')return plan.pilot_days;
 const out=[];let d=new Date(plan.season.from+'T00:00:00Z');const end=new Date(plan.season.to+'T00:00:00Z');
 while(d<=end){if(plan.season.months.includes(d.getUTCMonth()+1))out.push(d.toISOString().slice(0,10));d=new Date(d.getTime()+86400000);}
 return out;
}
async function get(url,label,weight){
 if(!budget.canSpend(weight)){log.push({label,status:'deferred',reason:budget.stopped||'budget reached'});return null;}
 budget.spend(weight);
 const r=await fetch(url,{headers:{'user-agent':'seq-weather-backtest (GitHub Actions; contact via repository)'},signal:AbortSignal.timeout(120000)}).catch(e=>({ok:false,status:0,text:async()=>String(e)}));
 budget.status(r.status);
 const text=await r.text();
 log.push({label,status:r.status,weight});
 if(r.status===429){const ra=Number(r.headers?.get?.('retry-after'))||60;await sleep(Math.min(300,ra)*1000);return null;}
 if(!r.ok)return {error:r.status+' '+text.slice(0,160)};
 return {text};
}
async function main(){
 const st=plan.station;
 // 1. Observations: METAR temperatures, one file per month (IEM; not Open-Meteo, so not weighted).
 const months=[...new Set(targetDays().map(d=>d.slice(0,7)))];
 for(const ym of months){
  const f=`${DIR}/metar_${st.metar}_${ym}.csv`;if(existsSync(f))continue;
  const [y,m]=ym.split('-').map(Number);const n=new Date(Date.UTC(y,m,1));
  const u=`https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?station=${st.metar}&data=tmpc&year1=${y}&month1=${m}&day1=1&year2=${n.getUTCFullYear()}&month2=${n.getUTCMonth()+1}&day2=1&tz=Etc/UTC&format=onlycomma&missing=empty&trace=empty&direct=no&report_type=3&report_type=4`;
  const r=await fetch(u,{signal:AbortSignal.timeout(180000)});const t=await r.text();
  if(!r.ok){log.push({label:'metar '+ym,status:r.status});continue;}
  writeFileSync(f,t);log.push({label:'metar '+ym,status:200,rows:t.trim().split('\n').length-1});await sleep(10000);
 }
 // 2. Runs genuinely available at each historical issue time. One file per run and model.
 const models=plan.mode==='pilot'?[plan.models.primary,plan.models.probe_operational]:[plan.models.primary];
 for(const day of targetDays())for(const lead of ['d0','d1'])for(const model of models){
  const run=latestAvailableRun(issueMs(lead,day));const f=`${DIR}/${model}_${runParam(run).replace(':','')}.json`;
  if(existsSync(f))continue;
  if(budget.stopped)break;
  const q=new URLSearchParams({latitude:String(st.latitude),longitude:String(st.longitude),hourly:'temperature_2m',models:model,run:runParam(run),forecast_hours:'72',timezone:'GMT',timeformat:'unixtime'});
  const res=await get('https://single-runs-api.open-meteo.com/v1/forecast?'+q,model+' '+runParam(run),weightOf({locations:1,variables:1,days:3}));
  if(!res)continue;
  if(res.error){writeFileSync(f,JSON.stringify({unavailable:true,model,run:runParam(run),reason:res.error}));continue;}
  let j;try{j=JSON.parse(res.text);}catch{j={error:true,reason:'unparseable'};}
  writeFileSync(f,JSON.stringify(j.error?{unavailable:true,model,run:runParam(run),reason:String(j.reason).slice(0,160)}:{model,run:runParam(run),latitude:j.latitude,longitude:j.longitude,elevation:j.elevation,hourly:j.hourly}));
  await sleep(plan.budget.seconds_between_requests*1000);
 }
 writeFileSync(statePath,JSON.stringify(budget.state,null,1));
 writeFileSync(`${DIR}/last_fetch_log.json`,JSON.stringify({at:new Date().toISOString(),stopped:budget.stopped,weighted_this_run:budget.run,log},null,1));
 console.log('weighted calls this run',budget.run,'total',budget.state.total,budget.stopped||'');
}
if(import.meta.url===`file://${process.argv[1]}`)await main();
