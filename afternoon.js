// Afternoon refresh test (Stage 3, owner-approved 8 Dec 2026). Experimental, shadow only.
//
// At 14:30 AEST (slot 9) it builds an afternoon SAME-DAY ('d0_pm') and NEXT-DAY ('d1_pm') assessment from the
// newest model runs, with BOTH the production rules and the candidate rules on the identical inputs, stored in the
// candidate table (severe_candidate_assessments). The 05:30 and 11:00 operational records are never touched and
// no operational table is written. Each lead runs only when at least one model has a run newer than the record it
// refreshes. One download per model serves both leads (in-invocation de-duplication). A budget guard skips all of
// it when today's Open-Meteo use is high or HTTP 429s have occurred, so experiments never crowd out operational
// forecasts or warning retrieval (warnings are fetched first by the scheduler). Off unless AFTERNOON_REFRESH=on.
//
// Run availability is logged at 13:00, 14:00 and 15:00 AEST (slots 6, 8, 10) from free run metadata, so the best
// afternoon time can be chosen from evidence.
import { MODELS, runInfo, fetchDeterministic } from './severe-models.js';
import { aestDate } from './severe-core.js';
import { recordCandidate, killSwitch } from './candidate/job.js';
export const AFTERNOON_SLOT=9;                // 04:30 UTC = 14:30 AEST
export const AVAILABILITY_SLOTS=Object.freeze([6,8,10]);
export const PM_LEADS=Object.freeze({d0_pm:'d0',d1_pm:'d1'});
export const BUDGET=Object.freeze({max_weighted_today:6000,max_429_today:10});
export const afternoonMode=env=>env?.AFTERNOON_REFRESH==='on'?'on':'off';
const RA_SQL='CREATE TABLE IF NOT EXISTS run_availability (model TEXT NOT NULL, run_init_utc TEXT NOT NULL, available_utc TEXT, first_seen_utc TEXT NOT NULL, PRIMARY KEY(model,run_init_utc))';

export async function budgetOk(db,nowMs){
 const r=await db.prepare("SELECT COALESCE(SUM(weighted),0) w, COALESCE(SUM(http_429),0) e FROM api_usage WHERE day_aest=? AND host LIKE '%open-meteo.com'").bind(aestDate(nowMs)).first().catch(()=>null);
 if(!r)return {ok:true,reason:'usage table unavailable'};
 const ok=r.w<BUDGET.max_weighted_today&&r.e<BUDGET.max_429_today;
 return {ok,weighted_today:Math.round(r.w),http_429_today:r.e,reason:ok?null:'Open-Meteo use today '+Math.round(r.w)+' weighted, '+r.e+' HTTP 429'};
}
export async function logAvailability(env,nowMs=Date.now(),runs=runInfo){
 const db=env.WEATHER_DB;await db.prepare(RA_SQL).run();
 const seen=new Date(nowMs).toISOString();
 for(const m of Object.keys(MODELS)){
  const r=await runs(m,nowMs).catch(()=>null);if(!r?.run_init_utc)continue;
  await db.prepare('INSERT OR IGNORE INTO run_availability(model,run_init_utc,available_utc,first_seen_utc) VALUES(?,?,?,?)').bind(m,r.run_init_utc,r.available_utc??null,seen).run();
 }
 return {status:'logged'};
}
// Models whose current run is newer than the run used by the record being refreshed.
export async function newerRuns(db,area,validDay,baseLead,nowMs,runs=runInfo){
 const rec=await db.prepare('SELECT models_json FROM severe_assessments WHERE area=? AND valid_day_aest=? AND lead=?').bind(area,validDay,baseLead).first().catch(()=>null);
 if(!rec)return {status:'no_'+baseLead+'_record',newer:[]};
 const used=Object.fromEntries((JSON.parse(rec.models_json||'[]')).map(m=>[m.model,m.run_init_utc?Date.parse(m.run_init_utc):null]));
 const now=await Promise.all(Object.keys(MODELS).map(async m=>({model:m,run:(await runs(m,nowMs).catch(()=>null))?.run_init_utc??null})));
 return {status:'checked',newer:now.filter(x=>x.run&&!(used[x.model]>=Date.parse(x.run))).map(x=>({model:x.model,was:used[x.model]?new Date(used[x.model]).toISOString():null,now:x.run}))};
}
// One download per model and point set within this invocation.
export function memoFetcher(base=fetchDeterministic){
 const memo=new Map();
 return (model,points,fields,opts)=>{const k=model+'|'+fields.join(',')+'|'+points.map(p=>p.latitude+','+p.longitude).join(';');
  if(!memo.has(k))memo.set(k,base(model,points,fields,opts).catch(e=>{memo.delete(k);throw e;}));return memo.get(k);};
}
export async function afternoonRefresh(env,nowMs=Date.now(),{runs=runInfo,fetcher=memoFetcher(),area='toowoomba'}={}){
 if(afternoonMode(env)!=='on')return {status:'off'};
 const db=env.WEATHER_DB;
 if(await killSwitch(db,'afternoon'))return {status:'kill_switch'};
 const b=await budgetOk(db,nowMs);
 if(!b.ok)return {status:'skipped_budget',...b};
 const out={};
 for(const [lead,base] of Object.entries(PM_LEADS)){
  const validDay=base==='d0'?aestDate(nowMs):aestDate(nowMs+86400000);
  const n=await newerRuns(db,area,validDay,base,nowMs,runs);
  if(n.status!=='checked'){out[lead]=n.status;continue;}
  if(!n.newer.length){out[lead]='skipped_no_newer_run';continue;}
  const r=await recordCandidate({...env,CANDIDATE_ENGINE:'shadow'},lead,nowMs,{fetcher,runs});
  out[lead]=r.status+' (newer: '+n.newer.map(x=>x.model+' '+x.now.slice(5,13)).join(', ')+')';
 }
 return {status:Object.entries(out).map(([k,v])=>k+':'+v).join(' | '),budget:b};
}
