// Candidate engine scheduled job (Stage 2, shadow only). Off unless env.CANDIDATE_ENGINE === 'shadow'; the
// variable is deliberately NOT set in wrangler.jsonc, so merging this code activates nothing.
//
// Own invocations (slots 38 and 0: 05:00 and 10:00 AEST), 30–60 min BEFORE the production records for the same
// day, so the candidate never sees newer model runs than production did, and a CPU overrun here cannot affect
// any production job. Each run fetches the same four models at the same six points as production, plus the
// upper hail-growth-zone fields, analyses them with BOTH the production rules and the candidate rules on the
// identical data, and stores one insert-once row. No BOM forecast or warning is read.
import { SAMPLING, MODELS, FIELDS, MOISTURE_EXTRA, fetchDeterministic, runInfo, analyseModel } from '../severe-models.js';
import { alignedConsensus, persistentLevel, blockOf, maxLevel, HAZARDS, aestDate, aestHour } from '../severe-core.js';
import { candidateAssessment, CANDIDATE_EXTRA_FIELDS, CANDIDATE_VERSION } from './engine.js';

export const CANDIDATE_SLOTS=Object.freeze({38:'d0',0:'d1'});
export const CANDIDATE_AREAS=Object.freeze(['toowoomba']);
export const CANDIDATE_FETCH=Object.freeze({timeoutMs:15000,retries:1,skipIfSlow:false,markSlowOnTimeout:false,maxPauseMs:20000,jitter:true,cacheTtl:600,usageTag:'candidate'});
export const candidateMode=env=>env?.CANDIDATE_ENGINE==='shadow'?'shadow':'off';
const msg=e=>String(e?.message||e).slice(0,160);

export const CANDIDATE_MIGRATION_SQL=[
 'CREATE TABLE IF NOT EXISTS severe_candidate_assessments (area TEXT NOT NULL, valid_day_aest TEXT NOT NULL, lead TEXT NOT NULL, engine_version INTEGER NOT NULL, issued_utc TEXT NOT NULL, valid_start_utc TEXT NOT NULL, valid_end_utc TEXT NOT NULL, status TEXT NOT NULL, candidate_levels_json TEXT, candidate_levels_without_qc_json TEXT, production_same_inputs_json TEXT, blocks_json TEXT, per_model_json TEXT, coverage_json TEXT, qc_json TEXT, centre_json TEXT, runs_json TEXT, cost_json TEXT, computed_utc TEXT NOT NULL, PRIMARY KEY(area,valid_day_aest,lead,engine_version))',
 "CREATE TRIGGER IF NOT EXISTS severe_candidate_immutable_u BEFORE UPDATE ON severe_candidate_assessments BEGIN SELECT RAISE(ABORT,'candidate records are immutable'); END",
 "CREATE TRIGGER IF NOT EXISTS severe_candidate_immutable_d BEFORE DELETE ON severe_candidate_assessments BEGIN SELECT RAISE(ABORT,'candidate records are immutable'); END"];

// Valid-day classes from 6-hour blocks, exactly as the production archive does (archiveRecord): blocks of the
// valid day that end after the issue time; the day's class is the highest block class.
export function dayLevels(blocks,validDay,startMs){
 const keep=blocks.filter(b=>b.block_start_aest.startsWith(validDay+'T')&&Date.parse(b.block_start_aest+':00+10:00')+6*3600000>startMs);
 return Object.fromEntries(HAZARDS.map(h=>{const ls=keep.map(b=>b.levels[h]).filter(x=>x!==null&&x!==undefined);return [h,ls.length?Math.max(...ls):null];}));
}
// Production rules on given data (the same functions severe.js uses; nothing here changes them).
export function productionOnSameInputs(fetched,points,fromAest,toAest){
 const ok=fetched.map(f=>analyseModel(f.model,{list:f.list,meta:{}},points,fromAest,toAest,'deterministic'));
 const cons=alignedConsensus(ok.map(m=>m.perPoint.map(p=>p.rows)));
 const keys=[...new Set(cons.flatMap(hs=>hs.map(x=>blockOf(x.time_aest))))].sort();
 const blocks=keys.map(b=>({block_start_aest:b,levels:Object.fromEntries(HAZARDS.map(h=>[h,maxLevel(cons.map(hs=>persistentLevel(hs.filter(x=>blockOf(x.time_aest)===b).map(x=>x.levels[h]))))]))}));
 return {blocks,per_model:Object.fromEntries(ok.map(m=>[m.model,Object.fromEntries(HAZARDS.map(h=>[h,maxLevel(m.perPoint.map(p=>p.levels[h]))]))]))};
}
// The production list without the candidate-only fields, so production rules see exactly their usual inputs.
export function stripExtras(list){
 return list.map(loc=>{const hourly={};for(const [k,v] of Object.entries(loc.hourly||{}))if(!CANDIDATE_EXTRA_FIELDS.includes(k))hourly[k]=v;return {...loc,hourly};});
}
// Fetch with the candidate fields; if a model rejects them, once more without (recorded as missing fields).
export async function fetchCandidate(model,points,opts=CANDIDATE_FETCH,fetcher=fetchDeterministic){
 const fields=[...FIELDS,...CANDIDATE_EXTRA_FIELDS];
 const less=(d,fs)=>/omitted/.test(d.meta?.moisture_fields||'')?fs.filter(f=>!MOISTURE_EXTRA.includes(f)):fs;
 try{const d=await fetcher(model,points,fields,opts);return {...d,fields:less(d,fields)};}
 catch(e){
  if(!/HTTP 400|Invalid value|variable/i.test(msg(e)))throw e;
  const d=await fetcher(model,points,FIELDS,opts);
  return {...d,fields:less(d,FIELDS),extras_omitted:msg(e)};
 }
}

export async function recordCandidate(env,lead,nowMs=Date.now(),{fetcher=fetchDeterministic,runs=runInfo,areas=CANDIDATE_AREAS}={}){
 if(candidateMode(env)!=='shadow')return {status:'off'};
 const db=env.WEATHER_DB;
 for(const sql of CANDIDATE_MIGRATION_SQL)await db.prepare(sql).run();
 const sameDay=lead.startsWith('d0');
 const validDay=sameDay?aestDate(nowMs):aestDate(nowMs+86400000);
 const dayStart=Date.parse(validDay+'T00:00:00+10:00'),start=Math.max(dayStart,nowMs);
 const fromAest=sameDay?aestHour(nowMs):validDay+'T00:00',toAest=validDay+'T24:00';
 const out=[];
 for(const area of areas){
  const cfg=SAMPLING[area];
  const have=await db.prepare('SELECT issued_utc FROM severe_candidate_assessments WHERE area=? AND valid_day_aest=? AND lead=? AND engine_version=?').bind(area,validDay,lead,CANDIDATE_VERSION).first().catch(()=>null);
  if(have){out.push({area,status:'present'});continue;}
  const t0=Date.now();
  const models=Object.keys(MODELS);
  const [res,runList]=await Promise.all([
   Promise.all(models.map(m=>fetchCandidate(m,cfg.points,CANDIDATE_FETCH,fetcher).then(d=>({model:m,list:d.list,fields:d.fields,extras_omitted:d.extras_omitted||null,cache:d.meta?.cache_status||null,source_kind:'deterministic'}),e=>({model:m,error:msg(e)})))),
   Promise.all(models.map(m=>runs(m,nowMs).catch(()=>({run_init_utc:null}))))]);
  const fetched=res.filter(r=>!r.error);
  const tFetch=Date.now();
  if(!fetched.length){out.push({area,status:'no_model_data',errors:res.map(r=>r.error)});continue;}
  let cand,prod;
  try{
   cand=candidateAssessment({fetched,points:cfg.points,fromAest,toAest});
   prod=productionOnSameInputs(fetched.map(f=>({...f,list:stripExtras(f.list)})),cfg.points,fromAest,toAest);
  }catch(e){out.push({area,status:'error',reason:msg(e)});continue;}
  const tAnalyse=Date.now();
  const row={candidate:dayLevels(cand.blocks,validDay,start),
   candidate_without_qc:dayLevels(cand.blocks_without_qc||cand.blocks,validDay,start),
   production:dayLevels(prod.blocks,validDay,start)};
  await db.prepare('INSERT OR IGNORE INTO severe_candidate_assessments(area,valid_day_aest,lead,engine_version,issued_utc,valid_start_utc,valid_end_utc,status,candidate_levels_json,candidate_levels_without_qc_json,production_same_inputs_json,blocks_json,per_model_json,coverage_json,qc_json,centre_json,runs_json,cost_json,computed_utc) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
   .bind(area,validDay,lead,CANDIDATE_VERSION,new Date(nowMs).toISOString(),new Date(start).toISOString(),new Date(dayStart+86400000).toISOString(),
    fetched.length===models.length?'ok':'partial',JSON.stringify(row.candidate),JSON.stringify(row.candidate_without_qc),
    JSON.stringify({levels:row.production,per_model:prod.per_model,note:'production rules (severe-core.js, unchanged) on the identical data'}),
    JSON.stringify({candidate:cand.blocks,production:prod.blocks}),JSON.stringify(cand.per_model),JSON.stringify(cand.coverage),JSON.stringify(cand.qc),
    JSON.stringify(cand.centre),JSON.stringify(models.map((m,i)=>({model:m,run_init_utc:runList[i]?.run_init_utc??null,status:res[i].error?'unavailable':'ok',
     error:res[i].error||null,extras_omitted:res[i].extras_omitted||null,cache:res[i].cache||null}))),
    JSON.stringify({fetch_ms:tFetch-t0,analysis_ms:tAnalyse-tFetch,requests:models.length,fields_per_request:FIELDS.length+CANDIDATE_EXTRA_FIELDS.length,points:cfg.points.length}),
    new Date().toISOString()).run();
  out.push({area,status:'stored',candidate:row.candidate,production:row.production});
 }
 return {status:out.map(o=>o.area+':'+o.status).join(' '),results:out};
}

// ---- Stage 3: kill switch and explicit run log ------------------------------------------------------------
// Two independent ways to stop the candidate: the CANDIDATE_ENGINE variable (needs a deploy) and a row in
// engine_switches (takes effect at the next run, no deploy):
//   INSERT OR REPLACE INTO engine_switches(name,value,updated_utc) VALUES('candidate','off',datetime('now'))
// Every run writes a 'started' row to archive_log before any work and a final row after it, so a run that
// Cloudflare stops part-way (CPU or time limit) is visible as a 'started' row with no final row.
export const ARCHIVE_LOG_SQL='CREATE TABLE IF NOT EXISTS archive_log (id INTEGER PRIMARY KEY AUTOINCREMENT, job TEXT NOT NULL, area TEXT NOT NULL, valid_day_aest TEXT NOT NULL, lead TEXT NOT NULL, attempt TEXT NOT NULL, attempt_utc TEXT NOT NULL, status TEXT NOT NULL, models_json TEXT, error TEXT)';
export const SWITCH_SQL='CREATE TABLE IF NOT EXISTS engine_switches (name TEXT PRIMARY KEY, value TEXT NOT NULL, updated_utc TEXT NOT NULL)';
export async function killSwitch(db,name='candidate'){
 try{await db.prepare(SWITCH_SQL).run();const r=await db.prepare('SELECT value FROM engine_switches WHERE name=?').bind(name).first();return r?.value==='off';}
 catch{return false;}
}
async function logRun(db,lead,validDay,nowMs,status,error=null,detail=null){
 try{await db.prepare('INSERT INTO archive_log(job,area,valid_day_aest,lead,attempt,attempt_utc,status,models_json,error) VALUES(?,?,?,?,?,?,?,?,?)')
  .bind('candidate','toowoomba',validDay,lead,'shadow',new Date(nowMs).toISOString(),status,detail?JSON.stringify(detail).slice(0,4000):null,error?String(error).slice(0,300):null).run();}catch{}
}
export async function runCandidate(env,lead,nowMs=Date.now(),deps={}){
 if(candidateMode(env)!=='shadow')return {status:'off'};
 const db=env.WEATHER_DB;await db.prepare(ARCHIVE_LOG_SQL).run().catch(()=>{}); // same definition as severe-history.js
 const validDay=lead.startsWith('d0')?aestDate(nowMs):aestDate(nowMs+86400000);
 if(await killSwitch(db)){await logRun(db,lead,validDay,nowMs,'skipped:kill_switch');return {status:'kill_switch'};}
 const u=await db.prepare("SELECT COALESCE(SUM(weighted),0) w, COALESCE(SUM(http_429),0) e FROM api_usage WHERE day_aest=? AND host LIKE '%open-meteo.com'").bind(aestDate(nowMs)).first().catch(()=>null);
 if(u&&(u.w>=6000||u.e>=10)){await logRun(db,lead,validDay,nowMs,'skipped:budget','Open-Meteo use today '+Math.round(u.w)+' weighted, '+u.e+' HTTP 429');return {status:'skipped_budget'};}
 await logRun(db,lead,validDay,nowMs,'started');
 const t0=Date.now();
 try{
  const r=await recordCandidate(env,lead,nowMs,deps);
  const failed=(r.results||[]).filter(x=>!['stored','present'].includes(x.status));
  await logRun(db,lead,validDay,nowMs,failed.length?'failed:'+failed.map(x=>x.status).join(','):'done:'+r.status,failed[0]?.reason||failed[0]?.errors?.join('; ')||null,{ms:Date.now()-t0,results:(r.results||[]).map(x=>({area:x.area,status:x.status}))});
  return r;
 }catch(e){await logRun(db,lead,validDay,nowMs,'failed:exception',e?.stack||e);return {status:'error',reason:String(e?.message||e)};}
}
