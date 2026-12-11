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
import { candidateAssessmentV2, dayLevelsV2, V2_EXTRA_FIELDS, ENGINE_VERSION as V2 } from './v2/engine.js';
import { candidateAssessmentV3, dayLevelsV3, ENGINE_VERSION as V3 } from './v3/engine.js';
// Engine versions stored for every shadow issue, all on the same download: 1 = Stage 3 baseline (frozen),
// 2 = Stage 4. Production rules are re-run on the same data inside each row.
export const ENGINE_VERSIONS=Object.freeze([CANDIDATE_VERSION,V2,V3]); // 3 = Stage 4 addendum (initiation), experimental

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
// The list restricted to the given fields (plus time). Production sees exactly its usual fields; the Stage 3
// baseline sees exactly the fields it was built on, so the larger Stage 4 download changes neither.
export function keepFields(list,fields){
 const keep=new Set(['time',...fields]);
 return list.map(loc=>{const hourly={};for(const [k,v] of Object.entries(loc.hourly||{}))if(keep.has(k))hourly[k]=v;return {...loc,hourly};});
}
export const stripExtras=list=>keepFields(list,FIELDS);
export const V1_FIELDS=Object.freeze([...FIELDS,...CANDIDATE_EXTRA_FIELDS]);
// Fetch with the candidate fields; if a model rejects them, once more without (recorded as missing fields).
// One download per model serves production, Stage 3 and Stage 4: the Stage 4 superset first; if a model rejects
// it, the Stage 3 set; then the production set (each step recorded as omitted fields, never silently).
export async function fetchCandidate(model,points,opts=CANDIDATE_FETCH,fetcher=fetchDeterministic){
 const less=(d,fs)=>/omitted/.test(d.meta?.moisture_fields||'')?fs.filter(f=>!MOISTURE_EXTRA.includes(f)):fs;
 const sets=[[...new Set([...V1_FIELDS,...V2_EXTRA_FIELDS])],[...V1_FIELDS],[...FIELDS]];
 const omitted=[];
 for(let k=0;k<sets.length;k++){
  try{const d=await fetcher(model,points,sets[k],opts);return {...d,fields:less(d,sets[k]),extras_omitted:omitted.length?omitted.join(' | '):null,field_set:['stage4','stage3','production'][k]};}
  catch(e){if(k===sets.length-1||!/HTTP 400|Invalid value|variable/i.test(msg(e)))throw e;omitted.push(msg(e));}
 }
}

export async function recordCandidate(env,lead,nowMs=Date.now(),{fetcher=fetchDeterministic,runs=runInfo,areas=CANDIDATE_AREAS,versions=ENGINE_VERSIONS,context=null}={}){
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
  const present=new Set(((await db.prepare('SELECT engine_version FROM severe_candidate_assessments WHERE area=? AND valid_day_aest=? AND lead=?').bind(area,validDay,lead).all().catch(()=>({results:[]}))).results||[]).map(r=>Number(r.engine_version)));
  const want=versions.filter(v=>!present.has(v));
  if(!want.length){out.push({area,status:'present'});continue;}
  const t0=Date.now();
  const models=Object.keys(MODELS);
  const [res,runList]=await Promise.all([
   Promise.all(models.map(m=>fetchCandidate(m,cfg.points,CANDIDATE_FETCH,fetcher).then(d=>({model:m,list:d.list,fields:d.fields,extras_omitted:d.extras_omitted||null,field_set:d.field_set||null,cache:d.meta?.cache_status||null,source_kind:'deterministic'}),e=>({model:m,error:msg(e)})))),
   Promise.all(models.map(m=>runs(m,nowMs).catch(()=>({run_init_utc:null}))))]);
  const fetched=res.filter(r=>!r.error);
  const tFetch=Date.now();
  if(!fetched.length){out.push({area,status:'no_model_data',errors:res.map(r=>r.error)});continue;}
  let prod;
  try{prod=productionOnSameInputs(fetched.map(f=>({...f,list:stripExtras(f.list)})),cfg.points,fromAest,toAest);}
  catch(e){out.push({area,status:'error',reason:'production rules: '+msg(e)});continue;}
  const production=dayLevels(prod.blocks,validDay,start);
  const runsJson=JSON.stringify(models.map((m,i)=>({model:m,run_init_utc:runList[i]?.run_init_utc??null,status:res[i].error?'unavailable':'ok',
   error:res[i].error||null,extras_omitted:res[i].extras_omitted||null,field_set:res[i].field_set||null,cache:res[i].cache||null})));
  const stored={},failed={};
  for(const v of want){
   const ta=Date.now();let cand,levels,withoutQc,blocks;
   try{
    if(v===CANDIDATE_VERSION){ // Stage 3 baseline: exactly its own fields
     const f1=fetched.map(f=>({...f,list:keepFields(f.list,V1_FIELDS),fields:f.fields.filter(x=>V1_FIELDS.includes(x))}));
     cand=candidateAssessment({fetched:f1,points:cfg.points,fromAest,toAest});
     levels=dayLevels(cand.blocks,validDay,start);withoutQc=dayLevels(cand.blocks_without_qc||cand.blocks,validDay,start);
     blocks={candidate:cand.blocks,production:prod.blocks};
    }else if(v===V3){ // Stage 4 addendum: instability, initiation, conditional severity and confidence kept apart
     const c3=candidateAssessmentV3({fetched,points:cfg.points,fromAest,toAest});
     cand={per_model:c3.v2.per_model,coverage:{...c3.v2.coverage,initiation_states:c3.state_counts},qc:c3.v2.qc,centre:c3.centre};
     levels={...dayLevelsV3(c3.blocks,validDay,start),conditional:dayLevelsV2(c3.blocks_conditional,validDay,start),experimental:true};
     withoutQc=dayLevelsV3(c3.blocks,validDay,start);
     blocks={candidate:c3.blocks,candidate_conditional:c3.blocks_conditional,production:prod.blocks};
    }else{
     cand=candidateAssessmentV2({fetched,points:cfg.points,fromAest,toAest});
     levels={...dayLevelsV2(cand.blocks,validDay,start),top_model:dayLevelsV2(cand.blocks_top,validDay,start)};
     withoutQc=dayLevelsV2(cand.blocks_without_qc,validDay,start);
     blocks={candidate:cand.blocks,candidate_top_model:cand.blocks_top,production:prod.blocks};
    }
   }catch(e){failed[v]=msg(e);continue;}
   await db.prepare('INSERT OR IGNORE INTO severe_candidate_assessments(area,valid_day_aest,lead,engine_version,issued_utc,valid_start_utc,valid_end_utc,status,candidate_levels_json,candidate_levels_without_qc_json,production_same_inputs_json,blocks_json,per_model_json,coverage_json,qc_json,centre_json,runs_json,cost_json,computed_utc) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .bind(area,validDay,lead,v,new Date(nowMs).toISOString(),new Date(start).toISOString(),new Date(dayStart+86400000).toISOString(),
     fetched.length===models.length?'ok':'partial',JSON.stringify(levels),JSON.stringify(withoutQc),
     JSON.stringify({levels:production,per_model:prod.per_model,note:'production rules (severe-core.js, unchanged) on the identical data'}),
     JSON.stringify(blocks),JSON.stringify(cand.per_model),JSON.stringify(cand.coverage),JSON.stringify(cand.qc),JSON.stringify(cand.centre),runsJson,
     JSON.stringify({fetch_ms:tFetch-t0,analysis_ms:Date.now()-ta,requests:models.length,fields_per_request:Math.max(...fetched.map(f=>f.fields.length)),points:cfg.points.length,shared_download:want.length>1||present.size>0,...(context||{})}),
     new Date().toISOString()).run();
   stored[v]=levels;
  }
  const nFail=Object.keys(failed).length;
  out.push({area,status:nFail?(Object.keys(stored).length?'partial_error':'error'):'stored',reason:nFail?Object.entries(failed).map(([v,e])=>'v'+v+': '+e).join('; '):undefined,
   versions:Object.keys(stored).map(Number),candidate:stored[CANDIDATE_VERSION],candidate_v2:stored[V2],candidate_v3:stored[V3],production});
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
