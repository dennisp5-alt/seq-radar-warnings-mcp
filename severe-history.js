// Severe-weather verification archive (Cloudflare D1). Written only by the scheduled handler.
// Assessments are stored BEFORE their valid period; outcomes are added after it ends, from
// traceable sources (BOM warnings logged as they appeared, BOM station gusts and rain).
import { severeAssessment, SAMPLING, warningType } from './severe.js';
import { warningRelevance, LOCAL_RELEVANCE, POSSIBLE_RELEVANCE } from './localwarnings.js';
import { stationObservations } from './observations.js';
import { HAZARDS, contingency, scores, calibration, timingErrorHours, maxHourlyRain, aestDate, round } from './severe-core.js';
import { storeAssessmentBlocks } from './archive.js';
import { isCancellationOrFinal } from './verify-core.js';

export const VERIFY_AREAS=['toowoomba'];
// Observed-event definition, from BOM's severe thunderstorm criteria where an observation exists.
// Hail and tornadoes have no free observation feed, so they are verified only through BOM warnings.
// Legacy (Phase 2): severe_outcomes counts a warning as an event. Phase 7 verification uses hazard_outcomes
// (archive.js / verify-core.js), which keeps warnings and observed hazards apart; this table is kept as is.
export const EVENT_RULES=Object.freeze({gust_kmh:90,one_hour_rain_mm:30,
 note:'Severe event = a BOM severe thunderstorm warning screened to the area, OR a regional BOM station gust ≥ 90 km/h, OR ≥ 30 mm in one hour at a regional station (a flash-flood-rain proxy, not a BOM criterion).'});
const schema=[
 'CREATE TABLE IF NOT EXISTS severe_assessments (area TEXT NOT NULL, valid_day_aest TEXT NOT NULL, lead TEXT NOT NULL, issued_utc TEXT NOT NULL, valid_start_utc TEXT NOT NULL, valid_end_utc TEXT NOT NULL, status TEXT NOT NULL, levels_json TEXT, peak_block_aest TEXT, confidence TEXT, models_json TEXT, evidence_json TEXT, baseline_app INTEGER, baseline_bom INTEGER, missing_json TEXT, PRIMARY KEY(area,valid_day_aest,lead))',
 'CREATE TABLE IF NOT EXISTS severe_events (area TEXT NOT NULL, day_aest TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL, observed_utc TEXT, detail TEXT, logged_utc TEXT NOT NULL, PRIMARY KEY(area,day_aest,kind,ref))',
 'CREATE TABLE IF NOT EXISTS severe_warning_checks (area TEXT NOT NULL, day_aest TEXT NOT NULL, checks INTEGER NOT NULL DEFAULT 0, failures INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(area,day_aest))',
 // Stage 3B: one row per scheduled archive attempt (stored, already present, failed), so a missing issue
 // slot can be explained later instead of only being absent. Diagnostics only; never read by scoring.
 'CREATE TABLE IF NOT EXISTS archive_log (id INTEGER PRIMARY KEY AUTOINCREMENT, job TEXT NOT NULL, area TEXT NOT NULL, valid_day_aest TEXT NOT NULL, lead TEXT NOT NULL, attempt TEXT NOT NULL, attempt_utc TEXT NOT NULL, status TEXT NOT NULL, models_json TEXT, error TEXT)',
 'CREATE TABLE IF NOT EXISTS severe_outcomes (area TEXT NOT NULL, day_aest TEXT NOT NULL, severe_observed INTEGER, severe_warnings INTEGER, thunderstorm_warnings INTEGER, severe_weather_warnings INTEGER, warning_checks INTEGER, max_gust_kmh REAL, max_gust_station TEXT, max_1h_rain_mm REAL, max_rain_station TEXT, stations_with_data INTEGER, first_event_utc TEXT, notes TEXT, verified_utc TEXT NOT NULL, PRIMARY KEY(area,day_aest))'
];
const iso=()=>new Date().toISOString();
const msg=e=>String(e?.message||e).slice(0,160);
export async function ensureSevereTables(db){for(const sql of schema)await db.prepare(sql).run();}

// Pure: what gets archived for one valid day. Exported for tests.
export function archiveRecord(a,validDay,lead,issuedMs){
 const dayStart=Date.parse(validDay+'T00:00:00+10:00'),dayEnd=dayStart+86400000;
 const start=Math.max(dayStart,issuedMs);
 const blocks=(a.timing?.blocks||[]).filter(b=>b.block_start_aest.startsWith(validDay+'T')&&Date.parse(b.block_start_aest+':00+10:00')+6*3600000>start);
 const levels={};
 for(const h of HAZARDS){const ls=blocks.map(b=>b.levels[h]).filter(x=>x!==null&&x!==undefined);levels[h]=ls.length?Math.max(...ls):null;}
 // Peak block: highest class; equal classes go to the block with most supporting evidence (Phase 8 backtest).
 const peak=blocks.length?blocks.reduce((p,b)=>{const x=[(p.levels.organised??-1),(p.levels.development??-1)],y=[(b.levels.organised??-1),(b.levels.development??-1)];
  return y[0]>x[0]||(y[0]===x[0]&&y[1]>x[1])||(y[0]===x[0]&&y[1]===x[1]&&(b.support??0)>(p.support??0))?b:p;}):null;
 const today=aestDate(issuedMs)===validDay;
 const app=a.baseline?.existing_app_rule?.[today?'today':'tomorrow'];
 const bomDay=(a.bom_forecast?.days||[]).find(d=>d.date_aest===validDay);
 return {area:a.area,valid_day_aest:validDay,lead,issued_utc:new Date(issuedMs).toISOString(),
  valid_start_utc:new Date(start).toISOString(),valid_end_utc:new Date(dayEnd).toISOString(),
  status:blocks.length?a.status:'no_blocks_in_valid_period',levels,
  peak_block_aest:peak&&(peak.levels.development??0)>=1?peak.block_start_aest:null,confidence:a.confidence?.label||null,
  models:(a.models||[]).map(m=>({model:m.model,status:m.status,source_kind:m.source_kind,run_init_utc:m.run?.run_init_utc||null,stale:m.run?.stale??null,reason:m.reason||null})),
  evidence:(a.evidence||[]).map(e=>({model:e.model,point:e.point,time:e.aligned?.valid_time_aest||null,
   cape:e.aligned?.cape?.value??null,cin:e.aligned?.cin?.value??null,shear06:e.aligned?.bulk_shear_0_6km?.value??null,
   shear_approx:e.aligned?.wind_difference_10m_500hpa?.value??null,lapse:e.aligned?.lapse_rate_700_500?.value??null,
   pw:e.aligned?.precipitable_water?.value??null,fzl_agl:e.aligned?.freezing_level_agl?.value??null})),
  baseline_app:app===true?1:app===false?0:null,
  baseline_bom:bomDay?(bomDay.storm_mentioned?1:0):null,
  missing:(a.models||[]).filter(m=>m.status!=='ok'||m.source_kind!=='deterministic').map(m=>m.model+': '+(m.reason||m.source_kind))};
}
// Request policy for the scheduled archive. Until 0.19.2 the archive used the app's live-request policy
// (7 s, no retry, skip a host another request had just found slow, reuse a cached assessment), which is why
// the 11:00 records for 25 and 29 Nov and 1 Dec lost ICON and UKMO and fell back to ensemble control runs.
// Nobody waits on the archive, so it now gets a longer timeout, one retry with backoff and jitter (Retry-After
// honoured up to 20 s), never skips a host for someone else's timeout, never marks hosts slow for the app,
// and always builds a fresh assessment at its own issue time. Forecast logic and thresholds are unchanged.
export const SCHEDULED_FETCH=Object.freeze({timeoutMs:15000,retries:1,skipIfSlow:false,markSlowOnTimeout:false,maxPauseMs:20000,jitter:true,cacheTtl:600});
// A second, later chance for an issue slot that stored nothing at all (the 2 Dec next-day record is missing
// with no trace). Runs only when no record exists, so a normal day costs one database read and no requests.
// The record keeps its real issue time; the valid period starts at that time, as for any record.
export const RECOVERY_SLOTS=Object.freeze({d1:4,d0:42}); // 02:00 UTC = 12:00 AEST; 21:00 UTC = 07:00 AEST
// Only the hours inside the record's valid period are kept (the same window as the archived classes).
export async function storeDiagnostics(db,a,validDay,lead,issuedMs){
 const start=Math.max(Date.parse(validDay+'T00:00:00+10:00'),issuedMs);
 const fromAest=new Date(start+10*3600000).toISOString().slice(0,13)+':00',toAest=validDay+'T24:00';
 const rows=(a.models||[]).filter(m=>m.status==='ok'&&m.shadow_diagnostics&&!m.shadow_diagnostics.error);
 let n=0;
 for(const m of rows){
  const hours=m.shadow_diagnostics.hours.filter(h=>h.t>=fromAest&&h.t<toAest);
  await db.prepare('INSERT OR IGNORE INTO severe_diagnostics(area,valid_day_aest,lead,model,diag_version,issued_utc,source_kind,hours_json,fields_json,computed_utc) VALUES(?,?,?,?,?,?,?,?,?,?)')
   .bind(a.area,validDay,lead,m.model,m.shadow_diagnostics.diag_version,new Date(issuedMs).toISOString(),m.source_kind||'deterministic',JSON.stringify(hours),
    JSON.stringify({fields:m.shadow_diagnostics.fields,methods:m.shadow_diagnostics.methods}),new Date().toISOString()).run();n++;
 }
 return n;
}
const modelSummary=a=>(a?.models||[]).map(m=>({model:m.model,status:m.status,source_kind:m.source_kind||null,reason:m.reason?String(m.reason).slice(0,140):null}));
async function logAttempt(db,row){
 try{await db.prepare('INSERT INTO archive_log(job,area,valid_day_aest,lead,attempt,attempt_utc,status,models_json,error) VALUES(?,?,?,?,?,?,?,?,?)')
  .bind(row.job,row.area,row.valid_day_aest,row.lead,row.attempt,new Date(row.nowMs).toISOString(),row.status,row.models?JSON.stringify(row.models):null,row.error||null).run();}catch{}
}
export async function recordSevere(env,lead,nowMs=Date.now(),{attempt='scheduled',onlyIfMissing=false}={}){
 const db=env.WEATHER_DB;await ensureSevereTables(db);
 const validDay=lead==='d0'?aestDate(nowMs):aestDate(nowMs+86400000);
 const out=[];
 for(const area of VERIFY_AREAS){
  if(onlyIfMissing){
   const have=await db.prepare('SELECT issued_utc FROM severe_assessments WHERE area=? AND valid_day_aest=? AND lead=?').bind(area,validDay,lead).first().catch(()=>null);
   if(have){out.push({area,lead,valid_day_aest:validDay,status:'present'});continue;}
  }
  try{
   const a=await severeAssessment({area,nowMs,useCache:false,fetchOpts:SCHEDULED_FETCH,withDiagnostics:true});
   const r=archiveRecord(a,validDay,lead,nowMs);
   // INSERT OR IGNORE: the first pre-event record stands; nothing is rewritten later.
   await db.prepare('INSERT OR IGNORE INTO severe_assessments(area,valid_day_aest,lead,issued_utc,valid_start_utc,valid_end_utc,status,levels_json,peak_block_aest,confidence,models_json,evidence_json,baseline_app,baseline_bom,missing_json) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .bind(r.area,r.valid_day_aest,r.lead,r.issued_utc,r.valid_start_utc,r.valid_end_utc,r.status,JSON.stringify(r.levels),r.peak_block_aest,r.confidence,
     JSON.stringify(r.models),JSON.stringify(r.evidence),r.baseline_app,r.baseline_bom,JSON.stringify(r.missing)).run();
   // Phase 7: every block's classes too (insert-once), so tied peak periods are visible later.
   const blocks=await storeAssessmentBlocks(db,a,validDay,lead,nowMs).catch(()=>0);
   // Stage 3C shadow diagnostics: insert-once, never read by any class or text. Isolated from the record.
   await storeDiagnostics(db,a,validDay,lead,nowMs).catch(()=>0);
   await logAttempt(db,{job:'severe',area,valid_day_aest:validDay,lead,attempt,nowMs,status:'stored:'+r.status,models:modelSummary(a)});
   out.push({area,lead,valid_day_aest:validDay,status:r.status,blocks,attempt});
  }catch(e){
   await logAttempt(db,{job:'severe',area,valid_day_aest:validDay,lead,attempt,nowMs,status:'error',error:msg(e)});
   out.push({area,lead,status:'error',error:msg(e),attempt});
  }
 }
 return out;
}
// Every scheduled run: log BOM thunderstorm warnings that screen to each area, as they appear.
export async function logWarnings(env,nowMs=Date.now()){
 const db=env.WEATHER_DB;await ensureSevereTables(db);
 const out=[];
 for(const area of VERIFY_AREAS){
  const day=aestDate(nowMs),warningArea=SAMPLING[area].warning_area;
  let failed=0,logged=0;
  try{
   const r=await warningRelevance(warningArea);
   if(r.feed_ok===false)failed=1;
   for(const w of (r.warnings||[])){
    const type=warningType(w);
    if(!w.active||![...LOCAL_RELEVANCE,...POSSIBLE_RELEVANCE].includes(w.relevance)||!['severe_thunderstorm','thunderstorm','severe_weather'].includes(type))continue;
    // Cancellation and final notices end a warning; they are not warnings themselves (seen on 15 Nov).
    if(isCancellationOrFinal(w.title))continue;
    const kind={severe_thunderstorm:'bom_severe_thunderstorm_warning',thunderstorm:'bom_thunderstorm_warning',severe_weather:'bom_severe_weather_warning'}[type];
    // The issue time is never invented: without one, the day comes from when it was seen and observed_utc stays empty.
    const day=w.issued_utc?aestDate(Date.parse(w.issued_utc)):aestDate(nowMs);
    await db.prepare('INSERT OR IGNORE INTO severe_events(area,day_aest,kind,ref,observed_utc,detail,logged_utc) VALUES(?,?,?,?,?,?,?)')
     .bind(area,day,kind,(w.title+'|'+(w.issued_utc||'no-issue-time')).slice(0,240),w.issued_utc||null,('['+w.relevance+'] '+w.title+' — '+w.summary).slice(0,400),iso()).run();
    logged++;
   }
  }catch(e){failed=1;}
  await db.prepare('INSERT INTO severe_warning_checks(area,day_aest,checks,failures) VALUES(?,?,1,?) ON CONFLICT(area,day_aest) DO UPDATE SET checks=checks+1,failures=failures+excluded.failures')
   .bind(area,day,failed).run();
  out.push({area,logged,failed});
 }
 return out;
}
// Pure: outcome for one day from logged warnings and station histories. Exported for tests.
export function outcomeFor(day,events,stationResults,warningChecks){
 const start=Date.parse(day+'T00:00:00+10:00'),end=start+86400000;
 const inDay=t=>{const x=Date.parse(t);return x>=start&&x<end;};
 let gust=null,gustStation=null,gustTime=null,rain=null,rainStation=null,withData=0;
 for(const s of stationResults){
  if(s.status!=='ok')continue;
  const rows=(s.history||[]).filter(h=>inDay(h.time_utc));
  if(!rows.length)continue;
  withData++;
  for(const h of rows)if(h.gust_kmh!==null&&(gust===null||h.gust_kmh>gust)){gust=h.gust_kmh;gustStation=s.station_label;gustTime=h.time_utc;}
  const r=maxHourlyRain(rows);
  if(r!==null&&(rain===null||r>rain)){rain=r;rainStation=s.station_label;}
 }
 const severeWarnings=events.filter(e=>e.kind==='bom_severe_thunderstorm_warning');
 const anyWarnings=events.filter(e=>/thunderstorm_warning/.test(e.kind));
 // General Severe Weather Warnings (damaging winds, heavy rain) are recorded but not counted as a
 // thunderstorm event on their own: they can come from non-thunderstorm weather.
 const weatherWarnings=events.filter(e=>e.kind==='bom_severe_weather_warning');
 const gustEvent=gust!==null&&gust>=EVENT_RULES.gust_kmh,rainEvent=rain!==null&&rain>=EVENT_RULES.one_hour_rain_mm;
 const observed=severeWarnings.length>0||gustEvent||rainEvent;
 // No stations and no warning checks: the outcome is unknown, not "no event".
 const known=observed||(withData>0&&warningChecks>=24);
 const times=[...severeWarnings.map(e=>e.observed_utc),gustEvent?gustTime:null].filter(Boolean).sort();
 return {severe_observed:known?(observed?1:0):null,severe_warnings:severeWarnings.length,thunderstorm_warnings:anyWarnings.length,severe_weather_warnings:weatherWarnings.length,
  warning_checks:warningChecks,max_gust_kmh:gust,max_gust_station:gustStation,max_1h_rain_mm:rain,max_rain_station:rainStation,
  stations_with_data:withData,first_event_utc:times[0]||null,
  notes:known?(warningChecks<24?'Warning feed checked '+warningChecks+' of 48 times; a short-lived warning may be missed.':null):'Insufficient observations or warning checks to verify this day.'};
}
export async function verifyOutcomes(env,day){
 const db=env.WEATHER_DB;await ensureSevereTables(db);
 const out=[];
 for(const area of VERIFY_AREAS){
  try{
   const ev=(await db.prepare('SELECT kind,ref,observed_utc FROM severe_events WHERE area=? AND day_aest=?').bind(area,day).all()).results||[];
   const ck=await db.prepare('SELECT checks FROM severe_warning_checks WHERE area=? AND day_aest=?').bind(area,day).first();
   const stations=await Promise.all(SAMPLING[area].stations.map(s=>stationObservations(s,200).catch(e=>({status:'error',error:msg(e)}))));
   const o=outcomeFor(day,ev,stations,Number(ck?.checks||0));
   await db.prepare('INSERT INTO severe_outcomes(area,day_aest,severe_observed,severe_warnings,thunderstorm_warnings,severe_weather_warnings,warning_checks,max_gust_kmh,max_gust_station,max_1h_rain_mm,max_rain_station,stations_with_data,first_event_utc,notes,verified_utc) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(area,day_aest) DO UPDATE SET severe_observed=excluded.severe_observed,severe_warnings=excluded.severe_warnings,thunderstorm_warnings=excluded.thunderstorm_warnings,severe_weather_warnings=excluded.severe_weather_warnings,warning_checks=excluded.warning_checks,max_gust_kmh=excluded.max_gust_kmh,max_gust_station=excluded.max_gust_station,max_1h_rain_mm=excluded.max_1h_rain_mm,max_rain_station=excluded.max_rain_station,stations_with_data=excluded.stations_with_data,first_event_utc=excluded.first_event_utc,notes=excluded.notes,verified_utc=excluded.verified_utc')
    .bind(area,day,o.severe_observed,o.severe_warnings,o.thunderstorm_warnings,o.severe_weather_warnings,o.warning_checks,o.max_gust_kmh,o.max_gust_station,o.max_1h_rain_mm,o.max_rain_station,o.stations_with_data,o.first_event_utc,o.notes,iso()).run();
   out.push({area,day,severe_observed:o.severe_observed});
  }catch(e){out.push({area,day,status:'error',error:msg(e)});}
 }
 return out;
}
// Pure: compare methods on exactly the same days and outcomes. Exported for tests.
export function compareMethods(rows){
 const methods={
  experimental_organised:{label:'Experimental: organised severe ≥ Elevated potential',f:r=>r.levels?.organised===null||r.levels?.organised===undefined?null:r.levels.organised>=2},
  experimental_development:{label:'Experimental: development ≥ Elevated potential',f:r=>r.levels?.development===null||r.levels?.development===undefined?null:r.levels.development>=2},
  baseline_app_rule:{label:'Existing app rule (CAPE ≥ 1000 J/kg with rain)',f:r=>r.baseline_app===null?null:r.baseline_app===1},
  bom_forecast_mentions_storms:{label:'BOM town forecast mentions storms (official reference)',f:r=>r.baseline_bom===null?null:r.baseline_bom===1}
 };
 const observed=r=>r.severe_observed===null||r.severe_observed===undefined?null:r.severe_observed===1;
 // Fair comparison: only days where every method had a forecast and the outcome is known.
 const common=rows.filter(r=>observed(r)!==null&&Object.values(methods).every(m=>m.f(r)!==null));
 const result={};
 for(const [k,m]of Object.entries(methods))
  result[k]={label:m.label,all_days:scores(contingency(rows.map(r=>({forecast:m.f(r),observed:observed(r)})))),
   common_days:scores(contingency(common.map(r=>({forecast:m.f(r),observed:observed(r)}))))};
 const timing=rows.filter(r=>observed(r)&&r.peak_block_aest&&r.first_event_utc).map(r=>timingErrorHours(r.peak_block_aest,r.first_event_utc)).filter(x=>x!==null);
 return {methods:result,common_days:common.length,
  calibration_organised:calibration(rows.map(r=>({level:r.levels?.organised,observed:observed(r)}))),
  timing_error_hours:{cases:timing.length,mean_absolute:timing.length?round(timing.reduce((s,x)=>s+Math.abs(x),0)/timing.length,1):null,
   mean_signed:timing.length?round(timing.reduce((s,x)=>s+x,0)/timing.length,1):null,note:'Positive = events later than the forecast peak period.'}};
}
export async function severeVerification(env,{area='toowoomba',days=90}={}){
 if(!env?.WEATHER_DB)return {status:'not_configured',note:'D1 database not bound.'};
 if(!VERIFY_AREAS.includes(area))return {status:'not_verified_area',verified_areas:VERIFY_AREAS};
 const window=Math.min(365,Math.max(7,Math.floor(Number(days)||90)));
 try{
  const since=aestDate(Date.now()-window*86400000);
  const rows=(await env.WEATHER_DB.prepare('SELECT a.*,o.severe_observed,o.severe_warnings,o.thunderstorm_warnings,o.severe_weather_warnings,o.warning_checks,o.max_gust_kmh,o.max_gust_station,o.max_1h_rain_mm,o.max_rain_station,o.stations_with_data,o.first_event_utc,o.notes FROM severe_assessments a LEFT JOIN severe_outcomes o ON o.area=a.area AND o.day_aest=a.valid_day_aest WHERE a.area=? AND a.valid_day_aest>=? ORDER BY a.valid_day_aest DESC,a.lead LIMIT 800').bind(area,since).all()).results||[];
  const parsed=rows.map(r=>({...r,levels:JSON.parse(r.levels_json||'{}'),models:JSON.parse(r.models_json||'[]'),missing:JSON.parse(r.missing_json||'[]')}));
  const byLead=Object.fromEntries(['d0','d1'].map(l=>[l,compareMethods(parsed.filter(r=>r.lead===l))]));
  const skill=await env.WEATHER_DB.prepare('SELECT model,COUNT(*) AS days,AVG(temp_mae_common_c) AS temp_mae_c,AVG(gust_mae_common_kmh) AS gust_mae_kmh,AVG(ABS(rain_error_mm)) AS rain_abs_error_mm FROM verified_daily WHERE station=? AND day_aest>=? GROUP BY model').bind(area,since).all().catch(()=>({results:[]}));
  return {status:parsed.length?'ok':'no_records_yet',area,checked_utc:iso(),window_days:window,event_rules:EVENT_RULES,
   records:parsed.length,verified_days:parsed.filter(r=>r.severe_observed!==null&&r.severe_observed!==undefined).length,
   leads:{d0:'Issued about 05:30 AEST for the same day (0–18 h ahead)',d1:'Issued about 11:00 AEST for the next day (13–37 h ahead)'},
   by_lead:byLead,model_errors:skill.results||[],
   recent:parsed.slice(0,30).map(r=>({valid_day_aest:r.valid_day_aest,lead:r.lead,issued_utc:r.issued_utc,status:r.status,
    levels:r.levels,peak_block_aest:r.peak_block_aest,confidence:r.confidence,baseline_app:r.baseline_app,baseline_bom:r.baseline_bom,
    observed:r.severe_observed??null,severe_warnings:r.severe_warnings??null,severe_weather_warnings:r.severe_weather_warnings??null,max_gust_kmh:r.max_gust_kmh??null,max_gust_station:r.max_gust_station??null,
    max_1h_rain_mm:r.max_1h_rain_mm??null,first_event_utc:r.first_event_utc??null,notes:r.notes??null,missing:r.missing})),
   note:'Scores need many days and several severe events before they mean anything; until then the sample is reported as insufficient. No success rate is claimed.'};
 }catch(e){return {status:/no such table/i.test(msg(e))?'no_records_yet':'database_error',error:msg(e)};}
}
