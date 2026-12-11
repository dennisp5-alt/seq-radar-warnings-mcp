// Phase 7: verification archive in the existing D1 database.
// Versioned, additive migrations (existing tables and rows are never altered). Forecast tables are
// insert-once (INSERT OR IGNORE): the first pre-event record stands. Derived results (outcomes and
// scores) are kept in separate tables and may be recomputed from the records.
import { stationObservations, STATIONS } from './observations.js';
import { runInfo } from './severe-models.js';
import { resilientJson } from './resilience.js';
import { qualityFlags, hazardOutcomes, matchHourly, continuous, commonSample, observedRainfallDay, forecastRainfallDay, aestDate, utcOfAest, MS_H } from './verify-core.js';
import CASE_16NOV from './cases/2026-11-16-toowoomba.js';
import CASE_26NOV from './cases/2026-11-25-26-toowoomba.js';
import CASE_7DEC from './cases/2026-12-07-08-toowoomba.js';
import CASE_9DEC from './cases/2026-12-09-toowoomba.js';
import CASE_10DEC from './cases/2026-12-10-toowoomba.js';
import { POINT_MIGRATION_SQL, finalisePointVerification } from './point-verify.js';
import { OUTCOME_MIGRATION_SQL, finaliseOutcomesV2 } from './outcome-v2.js';
import { DIAG_MIGRATION_SQL } from './storm-diagnostics.js';
import { CANDIDATE_MIGRATION_SQL } from './candidate/job.js';
import { regionalPoints, REGIONAL_LOCATIONS } from './regional.js';
import { USAGE_MIGRATION_SQL } from './usage.js';

// Stations archived (16 BOM automatic weather stations; checked against the BOM feeds on 16 Nov 2026).
export const ARCHIVE_STATIONS=['toowoomba','wellcamp','oakey','gatton','anduramba','warwick','amberley','dalby',
 'kingaroy','archerfield','brisbanecity','greenbank','beaudesert','brisbane','applethorpe','sunshine',
 'nambour']; // Nambour from Stage 2 of the independent engine (Mooloolah Valley verification)
// Stations whose measurements count for an area's outcomes: within about 80 km of the area's sampled points.
// Others are archived for future areas but never mixed into Toowoomba's outcomes.
export const AREA_STATIONS=Object.freeze({toowoomba:['toowoomba','wellcamp','oakey','gatton','anduramba','warwick','amberley','dalby']});
export const VERIFY_STATIONS=AREA_STATIONS.toowoomba;
const MOVED_KM=15; // BOM feeds give positions to 0.1°; a portable station redeployed elsewhere moves much further
const kmBetween=(a,b,c,d)=>{const R=6371,x=(d-b)*Math.PI/180*Math.cos((a+c)/2*Math.PI/180),y=(c-a)*Math.PI/180;return R*Math.hypot(x,y);};
export const FORECAST_STATION='toowoomba';
// UKMO added in Phase 8 (from 0.13.0): archived so its temperature and rain skill can be measured before it
// enters the daily forecast. Rankings use only days every model was archived.
export const POINT_MODELS=Object.freeze({ecmwf_ifs025:'ECMWF',ncep_gfs_seamless:'GFS',dwd_icon_global:'ICON',ukmo_global_deterministic_10km:'UKMO'});
const iso=ms=>new Date(ms??Date.now()).toISOString();
const msg=e=>String(e?.message||e).slice(0,160);

export const MIGRATIONS=[
 {version:1,description:'Phase 7 verification archive: observations, forecast points, local reports, block levels, derived outcomes and scores',sql:[
  'CREATE TABLE IF NOT EXISTS obs_records (station TEXT NOT NULL, time_utc TEXT NOT NULL, temperature_c REAL, dew_point_c REAL, relative_humidity_percent REAL, wind_kmh REAL, gust_kmh REAL, rain_since_9am_mm REAL, pressure_msl_hpa REAL, source TEXT NOT NULL, fetched_utc TEXT NOT NULL, flags TEXT NOT NULL DEFAULT \'[]\', PRIMARY KEY(station,time_utc))',
  'CREATE TABLE IF NOT EXISTS forecast_points (station TEXT NOT NULL, model TEXT NOT NULL, target_day_aest TEXT NOT NULL, lead TEXT NOT NULL, valid_utc TEXT NOT NULL, issued_utc TEXT NOT NULL, run_init_utc TEXT, run_available_utc TEXT, lead_hours REAL, grid_lat REAL, grid_lon REAL, grid_elev REAL, temp_c REAL, gust_kmh REAL, rain_mm REAL, source_kind TEXT NOT NULL, PRIMARY KEY(station,model,target_day_aest,lead,valid_utc))',
  'CREATE TABLE IF NOT EXISTS local_reports (id TEXT PRIMARY KEY, area TEXT NOT NULL, day_aest TEXT NOT NULL, kind TEXT NOT NULL, size_mm REAL, time_utc TEXT, time_precision TEXT NOT NULL, description TEXT NOT NULL, source TEXT NOT NULL, verification TEXT NOT NULL, confidence TEXT NOT NULL, details_json TEXT, added_utc TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS assessment_blocks (area TEXT NOT NULL, valid_day_aest TEXT NOT NULL, lead TEXT NOT NULL, block_start_aest TEXT NOT NULL, issued_utc TEXT NOT NULL, levels_json TEXT NOT NULL, PRIMARY KEY(area,valid_day_aest,lead,block_start_aest))',
  'CREATE TABLE IF NOT EXISTS hazard_outcomes (area TEXT NOT NULL, day_aest TEXT NOT NULL, computed_utc TEXT NOT NULL, outcomes_json TEXT NOT NULL, stations_json TEXT NOT NULL, warnings_json TEXT NOT NULL, first_measured_severe_utc TEXT, first_signature_utc TEXT, PRIMARY KEY(area,day_aest))',
  'CREATE TABLE IF NOT EXISTS verification_days (station TEXT NOT NULL, day_aest TEXT NOT NULL, lead TEXT NOT NULL, model TEXT NOT NULL, variable TEXT NOT NULL, status TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, common_hours INTEGER NOT NULL DEFAULT 0, mae REAL, bias REAL, rmse REAL, forecast_total REAL, observed_total REAL, computed_utc TEXT NOT NULL, PRIMARY KEY(station,day_aest,lead,model,variable))',
  'CREATE INDEX IF NOT EXISTS obs_records_by_time ON obs_records(time_utc)'
 ]},
 {version:2,description:'Local reports for the 16 Nov 2026 Toowoomba case (eyewitness and third-party, with provenance)',seed:'case_16nov'},
 {version:3,description:'Daily coverage summary per station (keeps the accuracy report cheap to read)',sql:[
  'CREATE TABLE IF NOT EXISTS station_days (station TEXT NOT NULL, day_aest TEXT NOT NULL, readings INTEGER NOT NULL, half_hours INTEGER NOT NULL, flagged INTEGER NOT NULL, latest_utc TEXT, computed_utc TEXT NOT NULL, PRIMARY KEY(station,day_aest))']},
 // Stage 1 independent engine (shadow mode): immutable snapshots. New tables only; triggers refuse any
 // UPDATE or DELETE so a stored forecast can never be changed after its issue time.
 {version:4,description:'Independent forecast engine snapshots (shadow mode, immutable)',sql:[
  'CREATE TABLE IF NOT EXISTS engine_runs (run_id TEXT PRIMARY KEY, area TEXT NOT NULL, issue_slot_aest TEXT NOT NULL, issue_utc TEXT NOT NULL, engine_version TEXT NOT NULL, mode TEXT NOT NULL, status TEXT NOT NULL, models_json TEXT NOT NULL, inputs_json TEXT NOT NULL, days_json TEXT NOT NULL, text_json TEXT NOT NULL, thunder_json TEXT NOT NULL, hours INTEGER NOT NULL, nonce TEXT NOT NULL, created_utc TEXT NOT NULL, UNIQUE(area,issue_slot_aest))',
  'CREATE TABLE IF NOT EXISTS engine_hours (run_id TEXT NOT NULL, valid_utc TEXT NOT NULL, lead_h REAL NOT NULL, temp REAL, temp_lo REAL, temp_hi REAL, rh REAL, rh_lo REAL, rh_hi REAL, dew REAL, dew_lo REAL, dew_hi REAL, wind REAL, wind_lo REAL, wind_hi REAL, dir REAL, dir_spread REAL, gust REAL, gust_lo REAL, gust_hi REAL, cloud REAL, cloud_lo REAL, cloud_hi REAL, rain REAL, rain_lo REAL, rain_hi REAL, rain_models INTEGER, models_n INTEGER, thunder_dev INTEGER, thunder_org INTEGER, per_model_json TEXT NOT NULL, PRIMARY KEY(run_id,valid_utc))',
  "CREATE TRIGGER IF NOT EXISTS engine_runs_immutable_u BEFORE UPDATE ON engine_runs BEGIN SELECT RAISE(ABORT,'engine snapshots are immutable'); END",
  "CREATE TRIGGER IF NOT EXISTS engine_runs_immutable_d BEFORE DELETE ON engine_runs BEGIN SELECT RAISE(ABORT,'engine snapshots are immutable'); END",
  "CREATE TRIGGER IF NOT EXISTS engine_hours_immutable_u BEFORE UPDATE ON engine_hours BEGIN SELECT RAISE(ABORT,'engine snapshots are immutable'); END",
  "CREATE TRIGGER IF NOT EXISTS engine_hours_immutable_d BEFORE DELETE ON engine_hours BEGIN SELECT RAISE(ABORT,'engine snapshots are immutable'); END"]},
 // Stage 2: official BOM forecasts as issued (baseline for later verification) and the verification
 // station chosen for each engine area. New tables only; forecasts are immutable like engine snapshots.
 {version:5,description:'Stage 2 baselines: BOM forecasts as issued, capture log, verification stations',sql:[
  'CREATE TABLE IF NOT EXISTS bom_forecasts (area TEXT NOT NULL, bom_town TEXT NOT NULL, bom_aac TEXT, district_aac TEXT, bom_issue_utc TEXT NOT NULL, bom_issue_local TEXT NOT NULL, next_issue_local TEXT, captured_utc TEXT NOT NULL, capture_slot_aest TEXT NOT NULL, day_aest TEXT NOT NULL, day_index INTEGER NOT NULL, period_start_local TEXT, period_end_local TEXT, min_c REAL, max_c REAL, chance_of_rain_percent REAL, rain_range_text TEXT, rain_min_mm REAL, rain_max_mm REAL, precis TEXT, district_text TEXT, icon_code INTEGER, storm_mentioned INTEGER, source TEXT NOT NULL, PRIMARY KEY(area,bom_issue_utc,day_aest))',
  'CREATE INDEX IF NOT EXISTS bom_forecasts_by_day ON bom_forecasts(area,day_aest)',
  "CREATE TRIGGER IF NOT EXISTS bom_forecasts_immutable_u BEFORE UPDATE ON bom_forecasts BEGIN SELECT RAISE(ABORT,'archived BOM forecasts are immutable'); END",
  "CREATE TRIGGER IF NOT EXISTS bom_forecasts_immutable_d BEFORE DELETE ON bom_forecasts BEGIN SELECT RAISE(ABORT,'archived BOM forecasts are immutable'); END",
  'CREATE TABLE IF NOT EXISTS baseline_log (id INTEGER PRIMARY KEY AUTOINCREMENT, area TEXT NOT NULL, capture_slot_aest TEXT NOT NULL, captured_utc TEXT NOT NULL, status TEXT NOT NULL, bom_issue_utc TEXT, rows_new INTEGER NOT NULL DEFAULT 0, reason TEXT)',
  'CREATE TABLE IF NOT EXISTS verification_stations (area TEXT NOT NULL, station TEXT NOT NULL, wmo TEXT NOT NULL, label TEXT NOT NULL, latitude REAL NOT NULL, longitude REAL NOT NULL, distance_km REAL NOT NULL, role TEXT NOT NULL, note TEXT, units_json TEXT NOT NULL, added_utc TEXT NOT NULL, PRIMARY KEY(area,station))',
  "INSERT OR IGNORE INTO verification_stations VALUES('toowoomba','toowoomba','95551','Toowoomba',-27.5425,151.9134,4.5,'primary','BOM automatic weather station 4.5 km west-north-west of the engine centre point.','{\"temperature\":\"°C\",\"humidity\":\"%\",\"wind\":\"km/h\",\"gust\":\"km/h\",\"rain\":\"mm since 09:00 AEST\",\"pressure\":\"hPa\"}','2026-11-17T09:30:00Z')",
  "INSERT OR IGNORE INTO verification_stations VALUES('mooloolah','nambour','95572','Nambour',-26.6442,152.9383,13.6,'primary','Nearest BOM station, about 14 km north of Mooloolah Valley; no BOM station in the valley, so scores are approximate.','{\"temperature\":\"°C\",\"humidity\":\"%\",\"wind\":\"km/h\",\"gust\":\"km/h\",\"rain\":\"mm since 09:00 AEST\",\"pressure\":\"hPa\"}','2026-11-17T09:30:00Z')"]},
 // Stage 3: one verification record per area, day, variable, lead and scoring version, built from the archive
 // after the day has closed. Insert-once and immutable; a new scoring method gets a new version, never a rewrite.
 {version:6,description:'Stage 3 verification records for the independent engine (insert-once, immutable)',sql:[
  'CREATE TABLE IF NOT EXISTS engine_verification (area TEXT NOT NULL, day_aest TEXT NOT NULL, variable TEXT NOT NULL, lead TEXT NOT NULL, score_version INTEGER NOT NULL, status TEXT NOT NULL, issue_run_id TEXT, issue_utc TEXT, lead_hours REAL, station TEXT, observed_json TEXT NOT NULL, sources_json TEXT NOT NULL, exclusions_json TEXT NOT NULL, computed_utc TEXT NOT NULL, PRIMARY KEY(area,day_aest,variable,lead,score_version))',
  'CREATE INDEX IF NOT EXISTS engine_verification_by_day ON engine_verification(area,score_version,day_aest)',
  "CREATE TRIGGER IF NOT EXISTS engine_verification_immutable_u BEFORE UPDATE ON engine_verification BEGIN SELECT RAISE(ABORT,'verification records are immutable'); END",
  "CREATE TRIGGER IF NOT EXISTS engine_verification_immutable_d BEFORE DELETE ON engine_verification BEGIN SELECT RAISE(ABORT,'verification records are immutable'); END"]},
 // Stage 3B: point verification scoring version 2 (point-verify.js). New table only; verification_days
 // (version 1) is kept and still written exactly as before.
 {version:7,description:'Point verification v2: scoring window from issue time, per-hour coverage and exclusion reasons (insert-once, immutable)',sql:POINT_MIGRATION_SQL},
 // Owner-approved 5 Dec 2026: eyewitness, third-party (unconfirmed) and measured records for 25–26 Nov, with provenance.
 {version:8,description:'Local reports for 25–26 Nov 2026 Toowoomba (eyewitness, unconfirmed third-party, measured station rain kept separate)',seed:'case_26nov'},
 // Stage 3C: storm outcomes judged on each forecast's own valid period (outcome-v2.js). New table only;
 // hazard_outcomes (version 1) is unchanged and still written.
 {version:9,description:'Storm outcomes v2: forecast-window-respecting, local vs district warnings, confirmed vs unknown (insert-once, immutable)',sql:OUTCOME_MIGRATION_SQL},
 // Stage 3C shadow diagnostics (storm-diagnostics.js): wet-bulb zero, lower hail-growth-zone buoyancy and the
 // hourly evolution of storm ingredients, from data the archive already fetches. Never read by the app.
 {version:10,description:'Shadow storm diagnostics per archived assessment and model (insert-once, immutable)',sql:DIAG_MIGRATION_SQL},
 // Counters (updated in place), not records: measured Open-Meteo use per day and tag.
 {version:11,description:'Measured upstream API use per AEST day and tag (weighted Open-Meteo calls, cache hits, HTTP 429)',sql:USAGE_MIGRATION_SQL},
 // Owner-approved 8 Dec 2026: eyewitness, provisional third-party and BOM-measured records for 7–8 Dec, kept separate.
 {version:12,description:'Local reports for 7–8 Dec 2026 Toowoomba (eyewitness hail and storms, provisional USQ rain, BOM-measured rain and gust kept separate)',seed:'case_7dec'},
 // Stage 2 candidate engine (shadow): new insert-once table only; written only when CANDIDATE_ENGINE=shadow.
 {version:13,description:'Candidate severe engine records, shadow only (candidate and production rules on identical inputs; insert-once, immutable)',sql:CANDIDATE_MIGRATION_SQL},
 {version:14,description:'Local reports for 9 Dec 2026 Toowoomba (eyewitness, interpretation, provisional USQ and BOM-measured evidence kept separate; pea hail not severe; 48 km/h gust not damaging; USQ wind excluded)',seed:'case_9dec'},
 {version:15,description:'Local reports for 10 Dec 2026 Toowoomba (towering cumulus without a local thunderstorm; eyewitness, interpretation, provisional USQ, BOM and model-guidance context kept separate; cause not confirmed)',seed:'case_10dec'}
];

export async function migrate(db){
 await db.prepare('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, description TEXT NOT NULL, applied_utc TEXT NOT NULL)').run();
 const done=new Set(((await db.prepare('SELECT version FROM schema_migrations').all()).results||[]).map(r=>Number(r.version)));
 const applied=[];
 for(const m of MIGRATIONS){
  if(done.has(m.version))continue;
  for(const sql of m.sql||[])await db.prepare(sql).run();
  if(m.seed==='case_16nov')for(const r of CASE_16NOV.reports)await insertReport(db,r);
  if(m.seed==='case_26nov')for(const r of CASE_26NOV.reports)await insertReport(db,r);
  if(m.seed==='case_7dec')for(const r of CASE_7DEC.reports)await insertReport(db,r);
  if(m.seed==='case_9dec')for(const r of CASE_9DEC.reports)await insertReport(db,r);
  if(m.seed==='case_10dec')for(const r of CASE_10DEC.reports)await insertReport(db,r);
  await db.prepare('INSERT OR IGNORE INTO schema_migrations(version,description,applied_utc) VALUES(?,?,?)').bind(m.version,m.description,iso()).run();
  applied.push(m.version);
 }
 return {applied,current:Math.max(0,...done,...applied)};
}
// Reports come from reviewed files in the repository (auditable in git), never from a public endpoint.
export async function insertReport(db,r){
 await db.prepare('INSERT OR IGNORE INTO local_reports(id,area,day_aest,kind,size_mm,time_utc,time_precision,description,source,verification,confidence,details_json,added_utc) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)')
  .bind(r.id,r.area,r.day_aest,r.kind,r.size_mm??null,r.time_utc??null,r.time_precision,r.description,r.source,r.verification,r.confidence,r.details?JSON.stringify(r.details):null,r.added_utc).run();
}
async function batchRun(db,stmts){
 if(!stmts.length)return;
 if(typeof db.batch==='function'){for(let i=0;i<stmts.length;i+=50)await db.batch(stmts.slice(i,i+50));}
 else for(const s of stmts)await s.run();
}

// Pure: BOM station result → rows with quality flags, oldest first. Exported for tests.
export function obsRows(result,fetchedMs){
 const hist=[...(result?.history||[])].sort((a,b)=>Date.parse(a.time_utc)-Date.parse(b.time_utc));
 const rows=hist.map((h,i)=>({...h,flags:qualityFlags(h,hist[i-1]||null)}));
 // The newest reading is stale if it was already more than 90 minutes old when fetched.
 const last=rows[rows.length-1];
 if(last&&fetchedMs!==undefined&&fetchedMs-Date.parse(last.time_utc)>90*60000)last.flags.push('stale_when_fetched');
 return rows;
}
// Scheduled: store the BOM rolling history (about 72 h) for the verification stations. Idempotent.
export async function captureObservations(env,{nowMs=Date.now(),fetchStation=stationObservations}={}){
 const db=env.WEATHER_DB;await migrate(db);
 const out=[];
 for(const station of ARCHIVE_STATIONS){
  try{
   const r=await fetchStation(station,500);
   if(!['ok','stale_observations'].includes(r.status)){out.push({station,status:r.status});continue;}
   const rows=obsRows(r,nowMs);
   // A station (especially a portable one) reporting a position far from its registered one is excluded.
   const reg=STATIONS[station],fl=r.feed_location;
   const moved=reg&&fl&&fl.latitude!==null&&fl.longitude!==null&&kmBetween(reg.latitude,reg.longitude,fl.latitude,fl.longitude)>MOVED_KM;
   if(moved)for(const h of rows)h.flags.push('station_moved');
   await batchRun(db,rows.map(h=>db.prepare('INSERT OR IGNORE INTO obs_records(station,time_utc,temperature_c,dew_point_c,relative_humidity_percent,wind_kmh,gust_kmh,rain_since_9am_mm,pressure_msl_hpa,source,fetched_utc,flags) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
    .bind(station,h.time_utc,h.temperature_c??null,h.dew_point_c??null,h.relative_humidity_percent??null,h.wind_kmh??null,h.gust_kmh??null,h.rain_since_9am_mm??null,h.pressure_msl_hpa??null,r.source||'bom',iso(nowMs),JSON.stringify(h.flags))));
   out.push({station,status:moved?'stored_flagged_moved':'stored',rows:rows.length,flagged:rows.filter(h=>h.flags.length).length});
  }catch(e){out.push({station,status:'error',error:msg(e)});}
 }
 return out;
}

// Pure: one combined Open-Meteo response → forecast point rows for a target day (calendar day plus the
// rainfall day, 00:00 AEST to 09:00 the next day). Exported for tests.
export function forecastRows(data,{target,lead,issuedMs,runs,station=FORECAST_STATION}){
 const from=utcOfAest(target),to=from+33*MS_H;
 const t=data?.hourly?.time||[];
 const rows=[];
 Object.keys(POINT_MODELS).forEach((m,i)=>{
  const g=k=>data.hourly[k+'_'+m]||[];
  const temp=g('temperature_2m'),gust=g('wind_gusts_10m'),rain=g('precipitation');
  if(![...temp,...rain].some(v=>v!==null&&v!==undefined))return; // model absent: no rows, not zeros
  t.forEach((s,k)=>{
   const ms=typeof s==='number'?s*1000:Date.parse(s);
   if(ms<=from||ms>to)return;
   rows.push({station,model:m,target_day_aest:target,lead,valid_utc:iso(ms),issued_utc:iso(issuedMs),
    run_init_utc:runs?.[i]?.run_init_utc||null,run_available_utc:runs?.[i]?.available_utc||null,
    lead_hours:runs?.[i]?.run_init_utc?Math.round((ms-Date.parse(runs[i].run_init_utc))/MS_H):null,
    grid_lat:data.latitude??null,grid_lon:data.longitude??null,grid_elev:data.elevation??null,
    temp_c:temp[k]??null,gust_kmh:gust[k]??null,rain_mm:rain[k]??null,source_kind:'deterministic'});
  });
 });
 return rows;
}
// Scheduled with the severe archive (d0 05:30, d1 11:00 AEST): what the models said, as the system saw it.
// onlyIfMissing: the later recovery attempt, which fetches only when nothing at all was stored for this
// target day and lead (rows from two issue times are never mixed in one lead).
export async function captureForecastPoints(env,lead,{nowMs=Date.now(),onlyIfMissing=false}={}){
 const db=env.WEATHER_DB;await migrate(db);
 const target=lead==='d0'?aestDate(nowMs):aestDate(nowMs+24*MS_H);
 let toowoombaPresent=false;
 if(onlyIfMissing){
  const have=await db.prepare('SELECT COUNT(*) AS n FROM forecast_points WHERE station=? AND target_day_aest=? AND lead=?').bind(FORECAST_STATION,target,lead).first();
  toowoombaPresent=Number(have?.n||0)>0;
  if(toowoombaPresent&&env.REGIONAL_POINTS!=='on')return {status:'present',target,lead};
 }
 const st={latitude:-27.54,longitude:151.91}; // BOM Toowoomba station (95551)
 const url=pts=>{const u=new URL('https://api.open-meteo.com/v1/forecast');
  for(const [k,v] of Object.entries({latitude:pts.map(p=>p.latitude).join(','),longitude:pts.map(p=>p.longitude).join(','),hourly:'temperature_2m,wind_gusts_10m,precipitation',
   models:Object.keys(POINT_MODELS).join(','),forecast_days:'3',timezone:'GMT',timeformat:'unixtime',wind_speed_unit:'kmh'}))u.searchParams.set(k,v);return u.toString();};
 const insert=rows=>batchRun(db,rows.map(x=>db.prepare('INSERT OR IGNORE INTO forecast_points(station,model,target_day_aest,lead,valid_utc,issued_utc,run_init_utc,run_available_utc,lead_hours,grid_lat,grid_lon,grid_elev,temp_c,gust_kmh,rain_mm,source_kind) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
  .bind(x.station,x.model,x.target_day_aest,x.lead,x.valid_utc,x.issued_utc,x.run_init_utc,x.run_available_utc,x.lead_hours,x.grid_lat,x.grid_lon,x.grid_elev,x.temp_c,x.gust_kmh,x.rain_mm,x.source_kind)));
 let out;
 // Toowoomba first, in its own request exactly as before, so a regional failure can never affect it.
 if(toowoombaPresent)out={status:'present',target,lead};
 else try{
  const [r,runs]=await Promise.all([resilientJson(url([st]),{timeoutMs:15000,retries:1,cacheTtl:600,maxBytes:1500000,usageTag:'points_toowoomba'}),
   Promise.all(Object.keys(POINT_MODELS).map(m=>runInfo(m,nowMs).catch(()=>null)))]);
  const list=Array.isArray(r.data)?r.data:[r.data];
  const rows=forecastRows(list[0],{target,lead,issuedMs:nowMs,runs});
  await insert(rows);
  out={status:'stored',target,lead,rows:rows.length,models:[...new Set(rows.map(x=>x.model))],runs};
 }catch(e){out={status:'error',target,lead,error:msg(e)};}
 // Owner-approved 5 Dec 2026: REGIONAL_POINTS=on archives the six regional stations in a second request after
 // Toowoomba. Each station keeps its own rows (station key); one weighted call per location (regional.js).
 if(env.REGIONAL_POINTS==='on'){
  const pts=regionalPoints();
  try{
   let todo=pts;
   if(onlyIfMissing){const have=new Set(((await db.prepare(`SELECT DISTINCT station FROM forecast_points WHERE target_day_aest=? AND lead=? AND station IN (${pts.map(()=>'?').join(',')})`).bind(target,lead,...pts.map(p=>p.station)).all()).results||[]).map(r=>r.station));todo=pts.filter(p=>!have.has(p.station));}
   if(todo.length){
    const runs=out.runs||await Promise.all(Object.keys(POINT_MODELS).map(m=>runInfo(m,nowMs).catch(()=>null)));
    const r=await resilientJson(url(todo),{timeoutMs:15000,retries:1,cacheTtl:600,maxBytes:1500000*todo.length,usageTag:'points_regional'});
    const list=Array.isArray(r.data)?r.data:[r.data];
    const rows=todo.map((p,i)=>list[i]?forecastRows(list[i],{target,lead,issuedMs:nowMs,runs,station:p.station}):[]).flat();
    await insert(rows);
    out.regional={status:'stored',stations:todo.length,rows:rows.length};
   }else out.regional={status:'present'};
  }catch(e){out.regional={status:'error',error:msg(e)};}
 }
 delete out.runs;
 return out;
}
// Block levels from the severe assessment, stored with the existing archive record (insert-once).
export async function storeAssessmentBlocks(db,a,validDay,lead,issuedMs){
 await migrate(db);
 const blocks=(a?.timing?.blocks||[]).filter(b=>b.block_start_aest.startsWith(validDay+'T'));
 await batchRun(db,blocks.map(b=>db.prepare('INSERT OR IGNORE INTO assessment_blocks(area,valid_day_aest,lead,block_start_aest,issued_utc,levels_json) VALUES(?,?,?,?,?,?)')
  .bind(a.area,validDay,lead,b.block_start_aest,iso(issuedMs),JSON.stringify(b.levels))));
 return blocks.length;
}

// ---------- Derived: outcomes and scores for a finished day ----------
export async function readObs(db,stations,fromMs,toMs){
 const rows=(await db.prepare('SELECT * FROM obs_records WHERE time_utc>=? AND time_utc<? ORDER BY time_utc').bind(iso(fromMs),iso(toMs)).all()).results||[];
 return stations.map(s=>({station:s,label:s,rows:rows.filter(r=>r.station===s).map(r=>({...r,flags:JSON.parse(r.flags||'[]')}))}));
}
// Pure: per model, per variable verification for one target day and lead. Exported for tests.
export function verifyPoints(points,obsRowsToowoomba,day,nowMs){
 const byLead={};
 for(const p of points)((byLead[p.lead]??={})[p.model]??=[]).push(p);
 const out=[];
 for(const [lead,byModel] of Object.entries(byLead)){
  for(const [variable,key,obsKey] of [['temperature','temp_c','temperature_c'],['gust','gust_kmh','gust_kmh']]){
   const dayFrom=utcOfAest(day),dayTo=dayFrom+24*MS_H;
   const pairs=Object.fromEntries(Object.entries(byModel).map(([m,hs])=>[m,matchHourly(hs.filter(h=>{const t=Date.parse(h.valid_utc);return t>dayFrom&&t<=dayTo;}),obsRowsToowoomba,key,obsKey,{issuedMs:Date.parse(hs[0].issued_utc)})]));
   const common=commonSample(pairs);
   for(const [m,ps] of Object.entries(common.by_model)){const s=continuous(ps);out.push({lead,model:m,variable,status:s.status,n:s.n,common_hours:common.hours.length,mae:s.mae,bias:s.bias,rmse:s.rmse,forecast_total:null,observed_total:null});}
  }
  const obs=observedRainfallDay(obsRowsToowoomba,day,nowMs);
  for(const [m,hs] of Object.entries(byModel)){
   // A forecast issued after the rainfall day began cannot be scored for the whole day.
   const issued=Date.parse(hs[0].issued_utc),started=utcOfAest(day,'09:00');
   const f=forecastRainfallDay(hs,day);
   const status=issued>started?'issued_after_rainfall_day_began':obs.status!=='complete'?'observation_'+obs.status:f.status!=='complete'?'forecast_incomplete':'ok';
   out.push({lead,model:m,variable:'rainfall_day',status,n:status==='ok'?1:0,common_hours:0,mae:status==='ok'?Math.abs(f.total_mm-obs.total_mm):null,
    bias:status==='ok'?Math.round((f.total_mm-obs.total_mm)*10)/10:null,rmse:null,forecast_total:f.total_mm,observed_total:obs.total_mm});
  }
 }
 return out;
}
// Scheduled daily (11:30 AEST): outcomes and scores for yesterday (calendar day and its 9 am rainfall day).
export async function computeVerification(env,{day,nowMs=Date.now(),area='toowoomba'}={}){
 const db=env.WEATHER_DB;await migrate(db);
 day=day||aestDate(nowMs-24*MS_H);
 const from=utcOfAest(day)-3*MS_H,to=utcOfAest(day)+34*MS_H;
 const stations=await readObs(db,VERIFY_STATIONS,from,to);
 // Without a warning log (fresh database) warnings are unknown: zero checks, so warned stays unknown.
 const warnings=(await db.prepare('SELECT kind,ref,observed_utc,detail FROM severe_events WHERE area=? AND day_aest=?').bind(area,day).all().catch(()=>({results:[]}))).results||[];
 const checks=Number((await db.prepare('SELECT checks FROM severe_warning_checks WHERE area=? AND day_aest=?').bind(area,day).first().catch(()=>null))?.checks||0);
 const reports=(await db.prepare('SELECT * FROM local_reports WHERE area=? AND day_aest=?').bind(area,day).all()).results||[];
 // Coverage summary for every archived station (cheap for the report to read later).
 const dayFrom=utcOfAest(day),dayTo=dayFrom+24*MS_H;
 const all=await readObs(db,ARCHIVE_STATIONS,dayFrom,dayTo);
 await batchRun(db,all.map(s=>{const half=new Set(s.rows.map(r=>Math.floor(Date.parse(r.time_utc)/1800000))).size;
  return db.prepare('INSERT INTO station_days(station,day_aest,readings,half_hours,flagged,latest_utc,computed_utc) VALUES(?,?,?,?,?,?,?) ON CONFLICT(station,day_aest) DO UPDATE SET readings=excluded.readings,half_hours=excluded.half_hours,flagged=excluded.flagged,latest_utc=excluded.latest_utc,computed_utc=excluded.computed_utc')
   .bind(s.station,day,s.rows.length,half,s.rows.filter(r=>r.flags.length).length,s.rows.length?s.rows[s.rows.length-1].time_utc:null,iso(nowMs));}));
 const h=hazardOutcomes({day,stations,warnings,warningChecks:checks,reports,nowMs});
 if(h.status==='ok')await db.prepare('INSERT INTO hazard_outcomes(area,day_aest,computed_utc,outcomes_json,stations_json,warnings_json,first_measured_severe_utc,first_signature_utc) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(area,day_aest) DO UPDATE SET computed_utc=excluded.computed_utc,outcomes_json=excluded.outcomes_json,stations_json=excluded.stations_json,warnings_json=excluded.warnings_json,first_measured_severe_utc=excluded.first_measured_severe_utc,first_signature_utc=excluded.first_signature_utc')
  .bind(area,day,iso(nowMs),JSON.stringify(h.outcomes),JSON.stringify(h.stations),JSON.stringify(h.warnings),h.first_measured_severe_utc,h.first_signature_utc).run();
 const points=(await db.prepare('SELECT * FROM forecast_points WHERE station=? AND target_day_aest=?').bind(FORECAST_STATION,day).all()).results||[];
 const res=verifyPoints(points,stations.find(s=>s.station===FORECAST_STATION).rows,day,nowMs);
 await batchRun(db,res.map(x=>db.prepare('INSERT INTO verification_days(station,day_aest,lead,model,variable,status,n,common_hours,mae,bias,rmse,forecast_total,observed_total,computed_utc) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(station,day_aest,lead,model,variable) DO UPDATE SET status=excluded.status,n=excluded.n,common_hours=excluded.common_hours,mae=excluded.mae,bias=excluded.bias,rmse=excluded.rmse,forecast_total=excluded.forecast_total,observed_total=excluded.observed_total,computed_utc=excluded.computed_utc')
  .bind(FORECAST_STATION,day,x.lead,x.model,x.variable,x.status,x.n,x.common_hours,x.mae,x.bias,x.rmse,x.forecast_total,x.observed_total,iso(nowMs))));
 // Version 2 records for days that have become final (database only; isolated so it cannot affect the above).
 const v2=await finalisePointVerification(db,{station:FORECAST_STATION,nowMs}).catch(e=>({status:'error',error:msg(e)}));
 // Regional stations: each verified on its own (station key), only from its first archived forecast day, so
 // observation-only days before activation are never counted as matched verification.
 const regional={};
 for(const l of REGIONAL_LOCATIONS){const r=await finalisePointVerification(db,{station:l.station,nowMs,maxDays:5}).catch(e=>({status:'error',error:msg(e)}));regional[l.station]=r.status+(r.days?' '+r.days+' days':'');}
 const o2=await finaliseOutcomesV2(db,{area,stations:VERIFY_STATIONS,nowMs}).catch(e=>({status:'error',error:msg(e)}));
 return {status:'computed',day,outcomes:h.status,model_rows:res.length,point_v2:v2.status+(v2.days?' '+v2.days+' days':''),point_v2_regional:regional,outcomes_v2:o2.status+(o2.records?' '+o2.records+' records':'')};
}
