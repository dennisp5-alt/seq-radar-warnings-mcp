// Phase 7: Forecast Accuracy report (read-only). Assembles archived forecasts, separately stored outcomes
// and scores into one payload for the Android Accuracy screen and the /accuracy web page.
import { migrate, ARCHIVE_STATIONS, AREA_STATIONS, POINT_MODELS } from './archive.js';
import { STATIONS } from './observations.js';
import { ensureSevereTables } from './severe-history.js';
import { CRITERIA, HAZARD_KEYS, scoreSevere, timingError, rankModels, diagnostics, contingency, scores, utcOfAest, aestDate, MS_H, num } from './verify-core.js';
import CASE_16NOV from './cases/2026-11-16-toowoomba.js';
import PROPOSALS from './cases/proposals.js';
import { pointComparisonV2, POINT_SCORE_VERSION, LEAD_WINDOWS, issueSlotOf } from './point-verify.js';
import { scoresV2, differences, OUTCOME_VERSION } from './outcome-v2.js';

// Stage 3B: what this report covers. The app opens it from every location, so it says so plainly.
export const REPORT_SCOPE=Object.freeze({verified_area:'toowoomba',station:'BOM Toowoomba (95551)',
 label:'Toowoomba verification only',
 note:'Every score here is for Toowoomba (the Toowoomba station and BOM stations within about 80 km). It is not a measure of accuracy for Brisbane, the Sunshine Coast, Mooloolah Valley, Warwick, Kingaroy or any other place, and no Toowoomba result is applied to other places.'});

const iso=ms=>new Date(ms??Date.now()).toISOString();
const msg=e=>String(e?.message||e).slice(0,160);
const J=(s,d=null)=>{try{return s?JSON.parse(s):d;}catch{return d;}};
export const HAZARD_LABELS={development:'Thunderstorms',organised:'Severe storms',hail:'Large hail',wind:'Damaging wind',rain:'Heavy rain'};
export const LEAD_LABELS={d0:'Same day (issued 05:30)',d1:'Next day (issued 11:00 the day before)'};

// Pure: archived records + outcomes → one case per (day, lead). Exported for tests.
export function buildCases(assessments,outcomes,blocks){
 const out=new Map(outcomes.map(o=>[o.day_aest,o]));
 return assessments.map(a=>{
  const o=out.get(a.valid_day_aest);
  const levels=J(a.levels_json,{});
  const bl=blocks.filter(b=>b.valid_day_aest===a.valid_day_aest&&b.lead===a.lead).map(b=>({start:b.block_start_aest,levels:J(b.levels_json,{})})).sort((x,y)=>x.start<y.start?-1:1);
  const rank=l=>[(l.organised??-1),(l.development??-1)];
  const top=bl.length?bl.reduce((p,b)=>{const x=rank(p.levels),y=rank(b.levels);return y[0]>x[0]||(y[0]===x[0]&&y[1]>x[1])?b:p;}):null;
  const tied=top?bl.filter(b=>rank(b.levels)[0]===rank(top.levels)[0]&&rank(b.levels)[1]===rank(top.levels)[1]).map(b=>b.start):[];
  const peak=a.peak_block_aest;
  const period=peak?{from_ms:Date.parse(peak+':00+10:00'),to_ms:Date.parse(peak+':00+10:00')+6*MS_H}:null;
  const ev=o?.first_measured_severe_utc?{time_ms:Date.parse(o.first_measured_severe_utc),precision:'measured'}:null;
  // Stage 3B: a same-day forecast cannot be timed against an event that happened before it was issued
  // (29 Nov: Warwick 32.4 mm in an hour at about 02:00 AEST; the forecast was issued at 05:30).
  const beforeIssue=!!ev&&ev.time_ms<Date.parse(a.issued_utc);
  const models=J(a.models_json,[]);
  return {day:a.valid_day_aest,lead:a.lead,issued_utc:a.issued_utc,issue_slot:issueSlotOf(a.lead,a.issued_utc,a.valid_day_aest),valid_start_utc:a.valid_start_utc,valid_end_utc:a.valid_end_utc,
   issued_before_valid:Date.parse(a.issued_utc)<=Date.parse(a.valid_start_utc),status:a.status,levels,confidence:a.confidence,
   peak_block_aest:peak,tied_peak_blocks:tied.length>1?tied:null,blocks:bl,
   models_used:models.filter(m=>m.status==='ok'&&m.source_kind==='deterministic').length,models,
   baseline_app:a.baseline_app,baseline_bom:a.baseline_bom,
   outcomes:o?J(o.outcomes_json):null,outcome_computed_utc:o?.computed_utc||null,
   timing:beforeIssue?{status:'event_before_issue',signed_hours:null,note:'The first measured severe event was before this forecast was issued, so it is not scored for timing.'}
    :period&&ev?timingError(period,ev):{status:o?'no_measured_event':'outcome_pending',signed_hours:null},
   // The day outcome may still rest on that earlier event (outcomes are per calendar day); flagged, not rescored.
   outcome_window_note:beforeIssue?'A measured severe event occurred before this forecast was issued; the calendar-day outcome may credit it.':null};
 });
}
// Pure: per lead, per hazard, scores against observed hazards and, separately, against warnings.
export function severeScores(cases){
 const res={};
 for(const lead of ['d0','d1']){
  // Scheduled issue slot only: a recovery record issued at another time has another lead time.
  const cs=cases.filter(c=>c.lead===lead&&c.issued_before_valid&&c.issue_slot==='scheduled');
  const off=cases.filter(c=>c.lead===lead&&c.issue_slot!=='scheduled');
  res[lead]={label:LEAD_LABELS[lead],records:cs.length,with_outcome:cs.filter(c=>c.outcomes).length,
   off_schedule_records:off.map(c=>({day:c.day,issued_utc:c.issued_utc})),hazards:{}};
  for(const h of HAZARD_KEYS)res[lead].hazards[h]={label:HAZARD_LABELS[h],observed:scoreSevere(cs,h,{source:'observed'}),warned:scoreSevere(cs,h,{source:'warned'})};
  // Baselines against observed thunderstorms, on exactly the same days as the experimental class.
  const common=cs.filter(c=>c.outcomes?.development?.observed!=null&&c.levels?.development!=null&&c.baseline_app!=null&&c.baseline_bom!=null);
  const sc=f=>{const s=scores(contingency(common.map(c=>({forecast:f(c),observed:c.outcomes.development.observed}))),CRITERIA.min_cases,CRITERIA.min_events);
   return {...s,status:s.sample==='insufficient_sample'?'insufficient_evidence':'provisional',accuracy:undefined};};
  res[lead].baselines={common_days:common.length,experimental:sc(c=>c.levels.development>=2),app_rule:sc(c=>c.baseline_app===1),bom_forecast:sc(c=>c.baseline_bom===1)};
  const t=cs.map(c=>c.timing).filter(t=>t?.status==='scored');
  res[lead].timing={scored_cases:t.length,status:t.length>=CRITERIA.min_timing_cases?'provisional':'insufficient_evidence',
   mean_signed_hours:t.length>=CRITERIA.min_timing_cases?Math.round(t.reduce((s,x)=>s+x.signed_hours,0)/t.length*10)/10:null,
   mean_absolute_hours:t.length>=CRITERIA.min_timing_cases?Math.round(t.reduce((s,x)=>s+x.absolute_hours,0)/t.length*10)/10:null,
   inside_period:t.filter(x=>x.inside_period).length,cases:t.map(x=>x.signed_hours)};
 }
 return res;
}
// Pure: model comparison per lead and variable, on identical samples only.
export function modelComparison(rows){
 const out={};
 for(const lead of ['d0','d1'])for(const variable of ['temperature','gust','rainfall_day']){
  const rs=rows.filter(r=>r.lead===lead&&r.variable===variable);
  const days=[...new Set(rs.map(r=>r.day_aest))].sort();
  const perDay=days.map(d=>{const ds=rs.filter(r=>r.day_aest===d);
   const all=Object.keys(POINT_MODELS).every(m=>ds.some(r=>r.model===m&&r.status==='ok'));
   return {day:d,common:all,stats:Object.fromEntries(Object.keys(POINT_MODELS).map(m=>{const r=ds.find(x=>x.model===m&&x.status==='ok');return [m,r?{mae:num(r.mae),bias:num(r.bias),rmse:num(r.rmse),n:r.n}:null];}))};});
  const models=Object.fromEntries(Object.entries(POINT_MODELS).map(([m,label])=>{
   const ok=rs.filter(r=>r.model===m&&r.status==='ok');
   const n=ok.reduce((s,r)=>s+Number(r.n||0),0);
   const w=k=>n?Math.round(ok.reduce((s,r)=>s+Number(r[k]??0)*Number(r.n||0),0)/n*100)/100:null;
   return [m,{label,days:ok.length,pairs:n,mae:w('mae'),bias:w('bias'),rmse:variable==='rainfall_day'?null:w('rmse'),
    not_scored:Object.entries(rs.filter(r=>r.model===m&&r.status!=='ok').reduce((a,r)=>(a[r.status]=(a[r.status]||0)+1,a),{})).map(([k,v])=>k+': '+v)}];}));
  out[lead+':'+variable]={lead,variable,units:variable==='temperature'?'°C':variable==='gust'?'km/h':'mm',days:days.length,
   common_days:perDay.filter(d=>d.common).length,models,ranking:rankModels(perDay,'mae',variable==='rainfall_day'?14:CRITERIA.min_rank_days)};
 }
 return out;
}
// Pure: observation coverage and quality per station.
// obsStats: per station {readings, half_hours, flagged, days, latest} from the daily station_days summary.
export function coverage(obsStats,checks,area='toowoomba'){
 return {stations:ARCHIVE_STATIONS.map(s=>{const x=obsStats.find(o=>o.station===s)||{};
  return {station:s,label:STATIONS[s]?.label||s,in_area:AREA_STATIONS[area].includes(s),portable:!!STATIONS[s]?.portable,
   readings:Number(x.readings||0),flagged:Number(x.flagged||0),days:Number(x.days||0),latest_utc:x.latest||null,
   coverage:x.days?Math.min(1,Number(x.half_hours||0)/(Number(x.days)*48)):null};}),
  area_stations:AREA_STATIONS[area].length,
  warning_feed:{days:checks.length,checks:checks.reduce((s,c)=>s+Number(c.checks||0),0),failures:checks.reduce((s,c)=>s+Number(c.failures||0),0),
   days_under_24_checks:checks.filter(c=>Number(c.checks)<24).length}};
}

const memo=new Map();
export function clearAccuracyMemo(){memo.clear();}
// readOnly: only SELECTs reach the database (no migrations or table creation); used by the read-only
// MCP app tools. A database without the tables yet reports no_records_yet.
export async function accuracyReport(env,{area='toowoomba',days=90,nowMs=Date.now(),readOnly=false}={}){
 const key=area+':'+days+':'+Math.floor(nowMs/600000)+(readOnly?':ro':'');
 if(memo.has(key))return memo.get(key);
 const r=await buildReport(env,{area,days,nowMs,readOnly});
 if(r.status==='ok'||r.status==='no_records_yet'){memo.clear();memo.set(key,r);}
 return r;
}
async function buildReport(env,{area,days,nowMs,readOnly=false}){
 const db=env?.WEATHER_DB;
 if(!db)return {status:'not_configured',note:'D1 database not bound.'};
 if(area!=='toowoomba')return {status:'not_verified_area',verified_areas:['toowoomba']};
 try{
  if(!readOnly){await migrate(db);await ensureSevereTables(db);} // a fresh database has no severe archive yet
  const window=Math.min(365,Math.max(7,Math.floor(Number(days)||90)));
  const since=aestDate(nowMs-window*86400000);
  const q=async(sql,...b)=>((await db.prepare(sql).bind(...b).all()).results||[]);
  const [assess,outs,blocks,vd,obs,checks,reports]=await Promise.all([
   q('SELECT * FROM severe_assessments WHERE area=? AND valid_day_aest>=? ORDER BY valid_day_aest DESC,lead',area,since),
   q('SELECT * FROM hazard_outcomes WHERE area=? AND day_aest>=?',area,since),
   q('SELECT * FROM assessment_blocks WHERE area=? AND valid_day_aest>=?',area,since),
   q('SELECT * FROM verification_days WHERE day_aest>=?',since),
   q('SELECT station,SUM(readings) AS readings,SUM(half_hours) AS half_hours,SUM(flagged) AS flagged,COUNT(*) AS days,MAX(latest_utc) AS latest FROM station_days WHERE day_aest>=? GROUP BY station',since),
   q('SELECT * FROM severe_warning_checks WHERE area=? AND day_aest>=?',area,since),
   q('SELECT id,day_aest,kind,size_mm,time_precision,verification,confidence,description,source FROM local_reports WHERE area=? AND day_aest>=? ORDER BY day_aest DESC',area,since)]);
  const cases=buildCases(assess,outs,blocks);
  const sev=severeScores(cases);
  // Version 2 point records (Stage 3B); absent before migration 7 has run, which is not an error.
  const pv2=await q('SELECT * FROM point_verification WHERE station=? AND score_version=? AND day_aest>=?','toowoomba',POINT_SCORE_VERSION,since).catch(()=>[]);
  // Storm outcomes version 2 (forecast window); absent before migration 9, which is not an error.
  const ov2=(await q('SELECT * FROM hazard_outcomes_v2 WHERE area=? AND outcome_version=? AND day_aest>=?',area,OUTCOME_VERSION,since).catch(()=>[]))
   .map(r=>{const c=cases.find(x=>x.day===r.day_aest&&x.lead===r.lead);return {day:r.day_aest,lead:r.lead,issue_slot:c?.issue_slot,levels:c?.levels,outcomes:J(r.outcomes_json,{}),excluded:J(r.excluded_json,{}),warnings:J(r.warnings_json,{}),window_from_utc:r.window_from_utc};})
   .filter(r=>r.issue_slot==='scheduled');
  const dev=sev.d0.hazards.development.observed;
  return {status:cases.length?'ok':'no_records_yet',area,scope:REPORT_SCOPE,checked_utc:iso(nowMs),window_days:window,
   at_a_glance:{archived_forecasts:cases.length,verified_forecasts:cases.filter(c=>c.outcomes).length,
    awaiting_outcome:cases.filter(c=>!c.outcomes).length,
    storm_forecasts:{hits:dev.hits,misses:dev.misses,false_alarms:dev.false_alarms,correct_negatives:dev.correct_negatives,status:dev.status,lead:'d0'},
    timing_scored:sev.d0.timing.scored_cases+sev.d1.timing.scored_cases,
    observation_days:Math.max(0,...coverage(obs,checks).stations.map(s=>s.days)),
    criteria:{severe_gust_kmh:CRITERIA.severe_gust_kmh,heavy_rain_1h_mm:CRITERIA.heavy_rain_1h_mm,large_hail_mm:CRITERIA.large_hail_mm,
     min_cases:CRITERIA.min_cases,min_events:CRITERIA.min_events,min_rank_days:CRITERIA.min_rank_days}},
   severe:sev,
   models:modelComparison(vd),
   // Version 2 storm outcomes beside version 1 (severe), never replacing it.
   severe_v2:{outcome_version:OUTCOME_VERSION,records:ov2.length,scores:scoresV2(ov2),differences:differences(cases,ov2),
    definition:'Judged only on each forecast\'s valid period (same day: from the 05:30 issue). Events before the issue are excluded. Confirmed observations, local warnings and district-wide warnings are kept apart; unknown stays unknown; a missing report is never proof of no storm.'},
   // Kept alongside version 1 (models), never replacing it. Version 1 cannot score same-day temperature or
   // gust (it asks for 24 hours from a forecast issued at 05:30); version 2 scores the hours after issue.
   models_v2:{score_version:POINT_SCORE_VERSION,windows:LEAD_WINDOWS,records:pv2.length,comparison:pointComparisonV2(pv2),
    note:'Hourly errors on identical valid hours, written once a day is final (60 h after it ends). Version 1 results are unchanged.'},
   review:cases.slice(0,40).map(c=>({day:c.day,lead:c.lead,issued_utc:c.issued_utc,levels:c.levels,peak_block_aest:c.peak_block_aest,tied_peak_blocks:c.tied_peak_blocks,
    confidence:c.confidence,models_used:c.models_used,timing:c.timing,
    outcomes:c.outcomes?Object.fromEntries(HAZARD_KEYS.map(h=>[h,{observed:c.outcomes[h]?.observed??null,warned:c.outcomes[h]?.warned??null,basis:c.outcomes[h]?.basis||[]}])):null,
    reports:reports.filter(r=>r.day_aest===c.day).length})),
   evidence_quality:{...coverage(obs,checks),reports:reports.map(r=>({...r})),
    notes:['Outcomes for Toowoomba use the '+AREA_STATIONS.toowoomba.length+' BOM stations within about 80 km; the others are archived for future areas.','BOM station readings are measurements at points; storms between stations can be missed.','Eyewitness reports are kept with their provenance and confidence and are never treated as measurements.',
     'A BOM warning is warning evidence, not proof that severe weather occurred at a place.','Missing readings are unknown, never zero rain or "no event".']},
   diagnostics:diagnostics(cases),
   proposals:PROPOSALS.summary,
   cases:[{id:CASE_16NOV.id,title:CASE_16NOV.title,label:CASE_16NOV.label}],
   method:['Forecasts come from the immutable pre-event archive; outcomes are computed afterwards into separate tables.',
    'Forecast "yes" = class Elevated potential or higher. Scores (POD, FAR, CSI, bias) need '+CRITERIA.min_cases+' matched cases and '+CRITERIA.min_events+' observed events; until then they read Insufficient evidence.',
    'Models are compared only on hours every model has; rankings need '+CRITERIA.min_rank_days+' such days (14 for rainfall days).',
    'Rainfall uses the 9 am rainfall day and is scored only after it closes, from a clean reading within 45 minutes of 9 am.']};
 }catch(e){
  if(readOnly&&/no such table/i.test(msg(e)))return {status:'no_records_yet',note:'No accuracy archive tables yet.'};
  return {status:'database_error',error:msg(e)};
 }
}

// One historical day as it was forecast (no hindsight), with what happened shown separately.
export async function accuracyDay(env,{date,area='toowoomba'}={}){
 const db=env?.WEATHER_DB;
 if(!db)return {status:'not_configured'};
 if(!/^\d{4}-\d{2}-\d{2}$/.test(String(date||'')))return {status:'invalid_date',example:'2026-11-16'};
 try{
  await migrate(db);await ensureSevereTables(db); // a fresh database has no severe archive yet
  const q=async(sql,...b)=>((await db.prepare(sql).bind(...b).all()).results||[]);
  const [assess,out,blocks,points,events,reports,vd]=await Promise.all([
   q('SELECT * FROM severe_assessments WHERE area=? AND valid_day_aest=?',area,date),
   q('SELECT * FROM hazard_outcomes WHERE area=? AND day_aest=?',area,date),
   q('SELECT * FROM assessment_blocks WHERE area=? AND valid_day_aest=?',area,date),
   q('SELECT model,lead,issued_utc,run_init_utc,run_available_utc,MIN(lead_hours) AS lead_min,MAX(lead_hours) AS lead_max,MAX(temp_c) AS temp_max,MAX(gust_kmh) AS gust_max,COUNT(*) AS hours,grid_lat,grid_lon,grid_elev FROM forecast_points WHERE target_day_aest=? GROUP BY model,lead',date),
   q('SELECT kind,observed_utc,detail FROM severe_events WHERE area=? AND day_aest=? ORDER BY observed_utc',area,date),
   q('SELECT * FROM local_reports WHERE area=? AND day_aest=?',area,date),
   q('SELECT * FROM verification_days WHERE day_aest=?',date)]);
  const cases=buildCases(assess,out,blocks);
  return {status:assess.length||events.length||reports.length?'ok':'no_records',date,
   forecast:{note:'As archived before the day; nothing here is recomputed.',
    assessments:cases.map(c=>({lead:c.lead,issued_utc:c.issued_utc,issued_before_valid:c.issued_before_valid,levels:c.levels,confidence:c.confidence,peak_block_aest:c.peak_block_aest,
     tied_peak_blocks:c.tied_peak_blocks,blocks:c.blocks,models:c.models})),
    model_points:points},
   observed:{note:'Separate from the forecast. Warnings are warning evidence; outcomes need measurements or reports.',
    outcomes:out[0]?J(out[0].outcomes_json):null,stations:out[0]?J(out[0].stations_json,[]):[],first_measured_severe_utc:out[0]?.first_measured_severe_utc||null,
    warnings:events.map(e=>({kind:e.kind,issued_utc:e.observed_utc,text:String(e.detail||'').replace(/\s+/g,' ').slice(0,220),cancellation:/cancellation|final/i.test(e.detail||'')})),
    reports},
   scores:vd,
   case_study:date===CASE_16NOV.reports[0].day_aest?CASE_16NOV.id:null};
 }catch(e){return {status:'database_error',error:msg(e)};}
}

export async function accuracyCase(env,{id}={}){
 if(id!==CASE_16NOV.id)return {status:'unknown_case',cases:[CASE_16NOV.id]};
 let live=null;
 if(env?.WEATHER_DB){try{live=await accuracyDay(env,{date:'2026-11-16'});}catch{}}
 return {status:'ok',...CASE_16NOV,proposals:PROPOSALS.summary,live_archive:live&&live.status==='ok'?{outcomes:live.observed.outcomes,first_measured_severe_utc:live.observed.first_measured_severe_utc,
  warnings:live.observed.warnings.length,stations:live.observed.stations}:null};
}
