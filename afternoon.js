// Afternoon refresh of the next-day storm record (Stage 2 investigation, owner-approved 8 Dec 2026).
// OFF unless AFTERNOON_REFRESH=on (not set in wrangler.jsonc). When on, at 13:00 AEST it stores an ADDITIONAL
// record under its own lead key 'd1_pm'; the 05:30 same-day and 11:00 next-day records are never touched
// (severe_assessments is insert-once, keyed by lead). It requests model data only when at least one model has a
// genuinely newer run than the 11:00 record used (run metadata is free of weighted calls), so a day with no new
// run costs nothing. Verification summaries still report d0 and d1 only, so nothing existing changes.
import { MODELS, runInfo } from './severe-models.js';
import { aestDate } from './severe-core.js';
export const AFTERNOON_SLOT=6; // 03:00 UTC = 13:00 AEST
export const AFTERNOON_LEAD='d1_pm';
export const afternoonMode=env=>env?.AFTERNOON_REFRESH==='on'?'on':'off';

export async function newerRuns(db,area,validDay,nowMs,runs=runInfo){
 const rec=await db.prepare("SELECT models_json FROM severe_assessments WHERE area=? AND valid_day_aest=? AND lead='d1'").bind(area,validDay).first().catch(()=>null);
 if(!rec)return {status:'no_d1_record',newer:[]};
 const used=Object.fromEntries((JSON.parse(rec.models_json||'[]')).map(m=>[m.model,m.run_init_utc?Date.parse(m.run_init_utc):null]));
 const now=await Promise.all(Object.keys(MODELS).map(async m=>({model:m,run:(await runs(m,nowMs).catch(()=>null))?.run_init_utc??null})));
 const newer=now.filter(x=>x.run&&(used[x.model]===null||used[x.model]===undefined||Date.parse(x.run)>used[x.model]))
  .map(x=>({model:x.model,d1_run:used[x.model]?new Date(used[x.model]).toISOString():null,now_run:x.run}));
 return {status:'checked',newer};
}
export async function afternoonRefresh(env,nowMs=Date.now(),{record,runs=runInfo,area='toowoomba'}={}){
 if(afternoonMode(env)!=='on')return {status:'off'};
 const validDay=aestDate(nowMs+86400000);
 const n=await newerRuns(env.WEATHER_DB,area,validDay,nowMs,runs);
 if(n.status!=='checked')return {status:n.status};
 if(!n.newer.length)return {status:'skipped_no_newer_run'};
 const r=await record(env,AFTERNOON_LEAD,nowMs,{attempt:'afternoon'});
 return {status:'stored',newer:n.newer.map(x=>x.model+' '+x.now_run),result:r};
}
