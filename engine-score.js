// Stage 3: verification records for the independent engine, built once per closed day from the archive.
// Pure scoring (scoreDay) plus a scheduled job (scoreEngine) that stores the records in engine_verification
// (insert-once, immutable). It reads the engine snapshots, the BOM forecasts as issued and the station
// readings; it never changes them, and nothing here can reach the engine's calculation (engine.js does not
// import this module; tested).
//
// Fair-comparison rules (docs/ENGINE.md, Stage 3):
//  - Each lead is a fixed scheduled issue slot relative to the day (the evening before, the morning before,
//    two evenings before), so one forecast per source, lead and day is scored. No "best of several issues".
//    Runs at other times (staging tests) are ignored and reported.
//  - Engine, each model and the four-model mean come from the same snapshot; BOM is the latest BOM issue
//    at or before the engine's issue time.
//  - A model value is used only if the engine used that model, its run was published before the issue time
//    and its grid point is within MAX_GRID_KM of the area's centre.
//  - Windows are those of Stage 2 (verify-pairs.js). Missing stays missing.
import { migrate } from './archive.js';
import { SEVERE_MODELS, SAMPLING } from './severe-models.js';
import { ENGINE_SLOTS } from './engine.js';
import { BASELINE_AREAS } from './baseline.js';
import { windows, observedDay, forecastDay, seriesFromRun, bomAt, cleanObs, RAIN_DAY_MM_OBS } from './verify-pairs.js';
import { timingError, num, aestDate, YES_LEVEL } from './verify-core.js';

// Scoring version 2 (v0.17.1): records only for final days. Version 1 (v0.17.0) could store a day as soon as
// coverage passed. Any version-1 rows are kept untouched (immutable) but never read by the reports.
export const SCORE_VERSION=2;
export const MS_H=3600000,DAY=24*MS_H;
export const MAX_GRID_KM=35;            // model grid point must represent the area (ECMWF 0.25° half-diagonal ≈ 20 km)
// A day's records are stored only once no further readings for it can arrive: BOM's station feeds keep
// about 72 hours, and the archive captures them at 11:30 and 23:30 AEST, so the last capture that can add a
// reading from day D is 23:30 on D+2. Records are therefore built from 60 hours after D ends (the 12:30
// AEST job on D+3), never earlier, even if coverage already passes the minimum: a reading arriving late
// could change a maximum, minimum, gust, rain total or hourly pair, and stored records are immutable.
export const FINAL_AFTER_H=60;
export const EARLIEST_AFTER_H=FINAL_AFTER_H; // kept for readers; equal to FINAL_AFTER_H since v0.17.1
export const MODELS=SEVERE_MODELS;
export const SOURCES=Object.freeze(['engine',...MODELS,'four_model_mean']);
export const LEADS=Object.freeze({
 prev_evening:{dayOffset:-1,slot:'evening',label:'Issued the evening before'},
 prev_morning:{dayOffset:-1,slot:'morning',label:'Issued the morning of the day before'},
 two_evenings:{dayOffset:-2,slot:'evening',label:'Issued two evenings before'}
});
export const HOURLY_BANDS=Object.freeze({h01_12:[0,12],h13_24:[12,24],h25_36:[24,36],h37_48:[36,48]});
export const VARIABLES=Object.freeze({
 tmax:{leads:['prev_evening','prev_morning'],unit:'°C',label:'Daytime maximum (06:00–21:00 AEST)'},
 tmin:{leads:['prev_evening','prev_morning','two_evenings'],unit:'°C',label:'Overnight minimum (21:00 the evening before to 09:00 AEST)'},
 rain:{leads:['prev_evening','prev_morning'],unit:'mm',label:'Calendar-day rain (00:00–24:00 AEST)'},
 gust:{leads:['prev_evening','prev_morning'],unit:'km/h',label:'Strongest gust in the calendar day'},
 storm:{leads:['prev_evening','prev_morning'],unit:'class',label:'Thunderstorm and severe-storm environment'},
 hourly_temp:{leads:Object.keys(HOURLY_BANDS),unit:'°C',label:'Hourly temperature'}
});
export const expectedKeys=()=>Object.entries(VARIABLES).flatMap(([v,c])=>c.leads.map(l=>v+'|'+l));

const r1=x=>x===null||x===undefined||!Number.isFinite(x)?null:Math.round(x*10)/10;
const iso=ms=>new Date(ms).toISOString();
const msg=e=>String(e?.message||e).slice(0,160);
const addDays=(day,n)=>aestDate(Date.parse(day+'T12:00:00+10:00')+n*DAY);
export const dayStart=day=>Date.parse(day+'T00:00:00+10:00');

// Scheduled issue slots of an area ("06:00" and "18:00" for Toowoomba; "06:30" and "18:30" for Mooloolah).
export function areaSlots(area){
 const at=Object.values(ENGINE_SLOTS).filter(s=>s.area===area).map(s=>s.at).sort();
 return {morning:at.find(t=>t<'12:00')??null,evening:at.find(t=>t>='12:00')??null};
}
export function leadSlot(area,day,lead){
 const L=LEADS[lead],t=areaSlots(area)[L.slot];
 return t?addDays(day,L.dayOffset)+'T'+t:null;
}
const km=(a,b)=>{const R=6371,toR=Math.PI/180,dLat=(b.lat-a.lat)*toR,dLon=(b.lon-a.lon)*toR;
 const x=Math.sin(dLat/2)**2+Math.cos(a.lat*toR)*Math.cos(b.lat*toR)*Math.sin(dLon/2)**2;return 2*R*Math.asin(Math.sqrt(x));};
export function areaCentre(area){const p=SAMPLING[area]?.points?.[0];return p?{lat:p.latitude??p.lat,lon:p.longitude??p.lon}:null;}

// Which models of a stored snapshot may be scored, and why the others may not.
export function usableModels(run,area){
 const info=Array.isArray(run.models)?run.models:JSON.parse(run.models_json||'[]');
 const centre=areaCentre(area),issueMs=Date.parse(run.issue_utc);
 const ok=[],excluded=[];
 for(const m of MODELS){
  const x=info.find(i=>i.model===m);
  let why=null;
  if(!x)why='not in the snapshot';
  else if(!x.used)why='not used by the engine ('+(x.status||'unknown')+(x.reason?': '+String(x.reason).slice(0,80):'')+')';
  else if(x.run_available_utc&&Date.parse(x.run_available_utc)>issueMs)why='model run published after the issue time';
  else if(centre&&x.grid&&num(x.grid.latitude)!==null&&num(x.grid.longitude)!==null&&km(centre,{lat:x.grid.latitude,lon:x.grid.longitude})>MAX_GRID_KM)
   why='grid point '+Math.round(km(centre,{lat:x.grid.latitude,lon:x.grid.longitude}))+' km from the area centre (limit '+MAX_GRID_KM+' km)';
  if(why)excluded.push({source:m,reason:why});else ok.push(m);
 }
 return {ok,excluded};
}
// Snapshot hours with values of excluded models removed (never estimated).
function hoursFor(run,okModels){
 return run.hours.map(h=>{
  const pm=typeof h.per_model==='string'?JSON.parse(h.per_model):(h.per_model||(h.per_model_json?JSON.parse(h.per_model_json):{}));
  return {...h,per_model:Object.fromEntries(MODELS.map(m=>[m,okModels.includes(m)?pm[m]??null:null]))};
 });
}
// Strongest forecast gust in calendar day D: hourly values are the strongest gust in the hour ending at
// the valid time, so the 24 hours ending 01:00 … 24:00. All must be present; issued before the day.
export function forecastGust(series,day,issueMs){
 const from=dayStart(day);
 if(!(issueMs<from))return {value:null,status:'issued_too_late'};
 const by=new Map(series.map(h=>[Date.parse(h.valid_utc),num(h.gust)]));
 const v=[];for(let t=from+MS_H;t<=from+DAY;t+=MS_H){const x=by.get(t);if(x===null||x===undefined)return {value:null,status:'not_covered'};v.push(x);}
 return {value:r1(Math.max(...v)),status:'ok'};
}
const okv=x=>x&&x.status==='ok'&&x.value!==null;

// Records for one area and day. runs: [{run_id, issue_slot_aest, issue_utc, status, models|models_json,
// days|days_json, thunder|thunder_json, hours:[{valid_utc, lead_h, temp, rain, gust, per_model}]}].
export function scoreDay({area,day,runs,bomRows=[],obsRows=[],hazard=null,station,nowMs=Date.now()}){
 const observed=observedDay(obsRows,day,nowMs);
 const final=nowMs>=dayStart(day)+DAY+FINAL_AFTER_H*MS_H;
 // Ingestion audit kept with each record: the latest archive capture seen for this station's readings.
 const fetched=(obsRows||[]).map(r=>r.fetched_utc).filter(Boolean).sort();
 const ingest={latest_capture_utc:fetched[fetched.length-1]??null,readings:(obsRows||[]).length};
 const scheduled=new Map(),ignored=[];
 for(const r of runs||[]){
  const isSched=typeof r.issue_slot_aest==='string'&&Object.values(areaSlots(area)).includes(r.issue_slot_aest.slice(11));
  if(!isSched){ignored.push({run_id:r.run_id,reason:'not a scheduled issue slot'});continue;}
  if(scheduled.has(r.issue_slot_aest)){ignored.push({run_id:r.run_id,reason:'duplicate of an issue slot already used'});continue;}
  scheduled.set(r.issue_slot_aest,r);
 }
 const prepared=new Map();
 const prep=r=>{
  if(prepared.has(r.run_id))return prepared.get(r.run_id);
  const u=usableModels(r,area),hours=hoursFor(r,u.ok);
  const p={run:r,issueMs:Date.parse(r.issue_utc),usable:u,series:seriesFromRun(hours,MODELS),
   engineOk:['ok','partial'].includes(r.status)};
  prepared.set(r.run_id,p);return p;
 };
 const out=[];
 const base=(variable,lead,p,extra={})=>({area,day_aest:day,variable,lead,score_version:SCORE_VERSION,station:station?.id??null,
  issue_run_id:p?.run.run_id??null,issue_utc:p?.run.issue_utc??null,
  lead_hours:p?r1((variable==='tmin'?windows(day).tmin.from:variable==='tmax'?windows(day).tmax.from:dayStart(day))/MS_H-p.issueMs/MS_H):null,
  ...extra});
 const statusOf=(engine,obs)=>!engine?'no_forecast':obs.status==='pending'?'pending':!okv(engine)?'forecast_not_usable':!okv(obs)?'observation_unavailable':'complete';

 // Daily temperature, rain and gusts.
 for(const variable of ['tmax','tmin','rain','gust']){
  for(const lead of VARIABLES[variable].leads){
   const slot=leadSlot(area,day,lead),run=scheduled.get(slot);
   const obs=observed[variable];
   if(!run){out.push(base(variable,lead,null,{status:'no_forecast',final,observed:obs,sources:{},exclusions:[{source:'engine',reason:'no stored run for '+slot}]}));continue;}
   const p=prep(run),sources={},exclusions=[...p.usable.excluded];
   if(!p.engineOk)exclusions.push({source:'engine',reason:'engine run status '+run.status});
   for(const k of SOURCES){
    if(k==='engine'&&!p.engineOk){sources[k]={value:null,status:'run_'+run.status};continue;}
    const s=p.series[k];
    const f=variable==='gust'?forecastGust(s,day,p.issueMs):forecastDay(s,day,p.issueMs)[variable];
    if(variable==='rain')sources[k]={...f,rain_day:f.value===null?null:f.value>=RAIN_DAY_MM_OBS};
    else sources[k]=f;
   }
   const bom=bomAt(bomRows,day,p.issueMs);
   if(!bom)sources.bom={value:null,status:'no_baseline',note:'no BOM forecast archived at or before this engine issue'};
   else if(variable==='tmax'||variable==='tmin'){const v=bom[variable];sources.bom={value:v,status:v===null?'not_given':'ok',bom_issue_utc:bom.bom_issue_utc};}
   else if(variable==='rain')sources.bom={value:null,status:bom.chance_of_rain_percent===null?'not_given':'ok',bom_issue_utc:bom.bom_issue_utc,
    chance_percent:bom.chance_of_rain_percent,range_min_mm:bom.rain_min_mm,range_max_mm:bom.rain_max_mm,range_text:bom.rain_range_text,
    note:'BOM gives a chance of rain and a range, not a single amount; scored as a probability and as a range, never as an amount.'};
   else sources.bom={value:null,status:'not_comparable',note:'BOM town forecasts give no gust value'};
   out.push(base(variable,lead,p,{status:statusOf(sources.engine,obs),final,observed:{...obs,archive:ingest},sources,exclusions}));
  }
 }

 // Thunderstorm environment classes against observed storm outcomes (Toowoomba area only).
 for(const lead of VARIABLES.storm.leads){
  const slot=leadSlot(area,day,lead),run=scheduled.get(slot);
  const outcomes=hazard?.outcomes??null;
  const obs=outcomes?{status:'ok',development:outcomes.development?.observed??null,organised:outcomes.organised?.observed??null,
    hail:outcomes.hail?.observed??null,wind:outcomes.wind?.observed??null,rain:outcomes.rain?.observed??null,
    warned_severe:outcomes.organised?.warned??null,first_signature_utc:hazard.first_signature_utc??null,first_measured_severe_utc:hazard.first_measured_severe_utc??null,
    // Provenance of each outcome. Gusts and heavy rain are station measurements; hail is known only from
    // eyewitness or third-party reports (no instrument measures hail); a warning is never an observed event.
    evidence:Object.fromEntries(['development','wind','rain','hail'].map(k=>[k,outcomes[k]?.basis??[]])),
    evidence_kind:{wind:'station measurement',rain:'station measurement',hail:'reports only (eyewitness or third party), not an instrument measurement',
     development:'station convective signature or reports',organised:'any of wind, rain or hail above'}}
   :{status:area==='toowoomba'?'insufficient':'no_observation_source',value:null,
    reason:area==='toowoomba'?'no observed storm outcome computed for this day':'no storm observation source for this area (only the Toowoomba area has the multi-station outcome record)'};
  if(!run){out.push(base('storm',lead,null,{status:'no_forecast',final,observed:obs,sources:{},exclusions:[{source:'engine',reason:'no stored run for '+slot}]}));continue;}
  const p=prep(run);
  const days=Array.isArray(run.days)?run.days:JSON.parse(run.days_json||'[]');
  const th=days.find(d=>d.date_aest===day)?.thunder??null;
  const engine=p.engineOk&&th&&th.development!==null&&th.development!==undefined?{status:'ok',levels:th,value:th.development}:{status:'not_covered',value:null};
  // Timing: earliest 6-hour block of the day at Elevated or higher, against the first measured event time.
  const thunder=run.thunder?run.thunder:JSON.parse(run.thunder_json||'{}');
  const blocks=(thunder.blocks||[]).filter(b=>String(b.block_start_aest).startsWith(day)&&(b.levels?.development??-1)>=YES_LEVEL);
  const evMs=obs.first_signature_utc?Date.parse(obs.first_signature_utc):obs.first_measured_severe_utc?Date.parse(obs.first_measured_severe_utc):null;
  const timing=blocks.length&&evMs?timingError({from_ms:Date.parse(blocks[0].block_start_aest+':00+10:00'),to_ms:Date.parse(blocks[0].block_start_aest+':00+10:00')+6*MS_H},{time_ms:evMs,precision:'measured'}):null;
  const bom=bomAt(bomRows,day,p.issueMs);
  const sources={engine:{...engine,timing},bom:bom?{status:bom.storm_mentioned===null?'not_given':'ok',value:bom.storm_mentioned,bom_issue_utc:bom.bom_issue_utc,
   note:'Storms mentioned in the BOM town forecast wording (not a class, not a warning).'}:{status:'no_baseline',value:null}};
  const st=!okv(engine)?'forecast_not_usable':obs.status!=='ok'?'observation_unavailable':'complete';
  out.push(base('storm',lead,p,{status:st,final,observed:obs,sources,exclusions:p.usable.excluded}));
 }

 // Hourly temperature by lead band: each hour of the day is scored once per band, from the single
 // scheduled run whose lead for that hour falls in the band.
 const clean=cleanObs(obsRows);
 const obsAt=obsIndex(clean);
 const dayFrom=dayStart(day),dayTo=dayFrom+DAY;
 const allRuns=[...scheduled.values()].map(prep);
 for(const p of allRuns)p.byTime??=Object.fromEntries(SOURCES.map(k=>[k,new Map(p.series[k].map(h=>[Date.parse(h.valid_utc),num(h.temp)]))]));
 for(const [band,[lo,hi]] of Object.entries(HOURLY_BANDS)){
  // Compact storage: one row per hour [hour of day (AEST), lead h, observed, ...SOURCES], runs listed once.
  const pairs=[],runs=[],exclusions=new Map();
  for(let t=dayFrom;t<dayTo;t+=MS_H){
   const p=allRuns.find(x=>{const lead=(t-x.issueMs)/MS_H;return lead>lo&&lead<=hi;});
   if(!p)continue;
   let ri=runs.indexOf(p.run.issue_slot_aest);if(ri<0){runs.push(p.run.issue_slot_aest);ri=runs.length-1;}
   const f=SOURCES.map(k=>k==='engine'&&!p.engineOk?null:p.byTime[k].get(t)??null);
   pairs.push([(t-dayFrom)/MS_H,r1((t-p.issueMs)/MS_H),obsAt(t),...f,ri]);
   for(const e of p.usable.excluded)exclusions.set(e.source+e.reason,e);
  }
  const matched=pairs.filter(x=>x[2]!==null&&x[3]!==null).length;
  const forecastHours=pairs.filter(x=>x[3]!==null).length;
  // forecast_incomplete (0.19.1): fewer than 18 hours had an engine forecast from a scheduled run in this band
  // (for example the first days of the archive), so missing observations were not the reason. The rule for a
  // complete band (18 matched hours), the stored values and the day counting are unchanged.
  const status=!pairs.length?'no_forecast':nowMs<dayTo?'pending':matched>=18?'complete':forecastHours<18?'forecast_incomplete':'observation_unavailable';
  out.push({area,day_aest:day,variable:'hourly_temp',lead:band,score_version:SCORE_VERSION,station:station?.id??null,
   issue_run_id:runs.map(s=>area+'|'+s).join(',')||null,issue_utc:null,lead_hours:null,status,final,
   observed:{status:matched>=18?'ok':'insufficient',matched_hours:matched,forecast_hours:forecastHours,expected_hours:24,rule:'a day counts when at least 18 of its 24 hours are paired (±10 min)'},
   sources:{columns:['hour_aest','lead_h','observed',...SOURCES,'run'],runs,pairs},exclusions:[...exclusions.values()]});
 }
 for(const r of out)r.ignored_runs=ignored;
 return {area,day,records:out,observed,ignored_runs:ignored,readings_excluded:observed.readings_excluded};
}

// Station temperature within 10 minutes of a valid time (the same tolerance as matchHourly), nearest first.
function obsIndex(clean){
 const pts=clean.filter(o=>num(o.temperature_c)!==null).map(o=>[Date.parse(o.time_utc),num(o.temperature_c)]);
 return t=>{let best=null,bd=Infinity;for(const [u,v] of pts){const d=Math.abs(u-t);if(d<=10*60000&&d<bd){bd=d;best=v;}}return best;};
}

// ---------- Storage and the scheduled job ----------
const COLS=['area','day_aest','variable','lead','score_version','status','issue_run_id','issue_utc','lead_hours','station','observed_json','sources_json','exclusions_json','computed_utc'];
export function storageRow(r,nowMs){
 return {area:r.area,day_aest:r.day_aest,variable:r.variable,lead:r.lead,score_version:r.score_version,status:r.status,issue_run_id:r.issue_run_id,
  issue_utc:r.issue_utc,lead_hours:r.lead_hours,station:r.station,observed_json:JSON.stringify(r.observed),sources_json:JSON.stringify(r.sources),
  exclusions_json:JSON.stringify({exclusions:r.exclusions||[],ignored_runs:r.ignored_runs||[]}),computed_utc:iso(nowMs)};
}
// One statement for all rows (json_each), so the job stays far below the free plan's query limit.
export const INSERT_SQL=`INSERT OR IGNORE INTO engine_verification(${COLS.join(',')}) SELECT ${COLS.map(c=>`json_extract(value,'$.${c}')`).join(',')} FROM json_each(?)`;

// Scheduled once a day (12:30 AEST, after the 11:30 observation capture). For each area, the days that
// became final in the last few days (60 hours after they end, so day D on D+3, with two retries): records
// not yet stored are computed and stored once. Re-running stores nothing new (insert-once). Never throws.
export async function scoreEngine(env,{nowMs=Date.now(),lookbackDays=5,areas=Object.keys(BASELINE_AREAS)}={}){
 const db=env.WEATHER_DB;if(!db)return {status:'no_database'};
 try{await migrate(db);}catch(e){return {status:'migration_failed',reason:msg(e)};}
 const results=[];
 for(const area of areas){
  const cfg=BASELINE_AREAS[area];
  try{
   const first=(await db.prepare('SELECT MIN(issue_slot_aest) AS f FROM engine_runs WHERE area=?').bind(area).first())?.f;
   if(!first){results.push({area,status:'no_engine_runs'});continue;}
   const days=[];
   for(let k=1;k<=lookbackDays;k++){const d=aestDate(nowMs-k*DAY);if(d>first.slice(0,10)&&nowMs>=dayStart(d)+DAY+FINAL_AFTER_H*MS_H)days.push(d);}
   if(!days.length){results.push({area,status:'nothing_due'});continue;}
   const q=days.map(()=>'?').join(',');
   const have=(await db.prepare(`SELECT day_aest,variable,lead FROM engine_verification WHERE area=? AND score_version=? AND day_aest IN (${q})`).bind(area,SCORE_VERSION,...days).all()).results||[];
   const haveSet=new Set(have.map(h=>h.day_aest+'|'+h.variable+'|'+h.lead));
   const due=days.filter(d=>expectedKeys().some(k=>!haveSet.has(d+'|'+k)));
   if(!due.length){results.push({area,status:'up_to_date',days:days.length});continue;}
   const st=await db.prepare('SELECT * FROM verification_stations WHERE area=?').bind(area).first();
   if(!st||st.station!==cfg.station){results.push({area,status:'station_mismatch',reason:'verification station '+(st?.station||'missing')+' does not match '+cfg.station});continue;}
   const minD=due[due.length-1],maxD=due[0];
   const runs=(await db.prepare('SELECT run_id,issue_slot_aest,issue_utc,status,models_json,days_json,thunder_json FROM engine_runs WHERE area=? AND issue_slot_aest>=? AND issue_slot_aest<=?')
    .bind(area,addDays(minD,-2)+'T00:00',maxD+'T23:59').all()).results||[];
   const hours=runs.length?(await db.prepare(`SELECT run_id,valid_utc,lead_h,temp,rain,gust,per_model_json FROM engine_hours WHERE run_id IN (${runs.map(()=>'?').join(',')}) ORDER BY valid_utc`)
    .bind(...runs.map(r=>r.run_id)).all()).results||[]:[];
   for(const r of runs)r.hours=hours.filter(h=>h.run_id===r.run_id);
   const dq=due.map(()=>'?').join(',');
   const bomRows=(await db.prepare(`SELECT * FROM bom_forecasts WHERE area=? AND day_aest IN (${dq})`).bind(area,...due).all()).results||[];
   const obsRows=(await db.prepare('SELECT * FROM obs_records WHERE station=? AND time_utc>=? AND time_utc<=?')
    .bind(cfg.station,iso(dayStart(minD)-3*MS_H-1),iso(dayStart(maxD)+DAY+30*60000)).all()).results||[];
   const hz=area==='toowoomba'?(await db.prepare(`SELECT day_aest,outcomes_json,first_signature_utc,first_measured_severe_utc FROM hazard_outcomes WHERE area=? AND day_aest IN (${dq})`)
    .bind(area,...due).all()).results||[]:[];
   const rows=[];let pending=0;
   for(const d of due){
    const h=hz.find(x=>x.day_aest===d);
    const res=scoreDay({area,day:d,runs,bomRows,obsRows,hazard:h?{outcomes:JSON.parse(h.outcomes_json),first_signature_utc:h.first_signature_utc,first_measured_severe_utc:h.first_measured_severe_utc}:null,
     station:{id:st.station},nowMs});
    for(const r of res.records){
     if(haveSet.has(d+'|'+r.variable+'|'+r.lead))continue;
     if(r.final)rows.push(storageRow(r,nowMs));else pending++;
    }
   }
   if(rows.length)await db.prepare(INSERT_SQL).bind(JSON.stringify(rows)).run();
   results.push({area,status:'stored',days:due,records_new:rows.length,records_waiting:pending});
  }catch(e){results.push({area,status:'failed',reason:msg(e)});}
 }
 return {status:'done',score_version:SCORE_VERSION,results};
}
