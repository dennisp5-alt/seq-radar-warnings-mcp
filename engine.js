// Independent forecast engine, Stage 1: shadow-mode runner and immutable archive.
// Runs twice a day in its own half-hour cron slots (06:00 and 18:00 AEST), fetches the four existing
// models at the severe engine's sampling points, builds a snapshot with engine-core.js and stores it once.
// It never imports the BOM forecast module (tested), never changes an existing table and never feeds the app.
import { SAMPLING, SEVERE_MODELS, FIELDS, MOISTURE_EXTRA, fetchDeterministic, runInfo, coverage } from './severe-models.js';
import { stationObservations } from './observations.js';
import { migrate } from './archive.js';
import { failureKind } from './resilience.js';
import { buildSnapshot, ENGINE_VERSION, EXTRA_FIELDS, LEAD_HOURS, MS_H, aestOf } from './engine-core.js';

export { ENGINE_VERSION };
// Areas and the BOM station recorded as "observed at issue" (context only; v0 does not use it).
export const ENGINE_AREAS=Object.freeze({
 toowoomba:{label:'Toowoomba',station:'toowoomba',station_note:'Toowoomba BOM station (95551), 4 km from the centre point'},
 mooloolah:{label:'Mooloolah Valley',station:'bom:95572',station_note:'Nambour BOM station (95572), 14 km north; there is no BOM station in the valley'}
});
// Half-hour slot of the UTC day → issue time (AEST) and area. One area per invocation keeps each run's CPU
// close to the existing severe job's; no slot is shared with the 05:30, 10:30, 11:00 or 11:30 archive jobs.
// 20:00 UTC = 06:00 AEST, 20:30 = 06:30, 08:00 = 18:00, 08:30 = 18:30.
export const ENGINE_SLOTS=Object.freeze({40:{at:'06:00',area:'toowoomba'},41:{at:'06:30',area:'mooloolah'},
 16:{at:'18:00',area:'toowoomba'},17:{at:'18:30',area:'mooloolah'}});
// The shadow engine's inputs are unchanged by the 5 Dec 2026 moisture fields (shadow diagnostics only).
export const ENGINE_FIELDS=Object.freeze([...new Set([...FIELDS.filter(f=>!MOISTURE_EXTRA.includes(f)),...EXTRA_FIELDS])]);
const iso=ms=>new Date(ms).toISOString();
const msg=e=>String(e?.message||e).slice(0,160);

// Feature switch. Stage 1 permits only "shadow"; "visible" is reserved and runs as shadow; anything else is off.
export function engineMode(env){
 const requested=String(env?.ENGINE_MODE??'off').trim().toLowerCase();
 if(requested==='shadow')return {mode:'shadow',requested};
 if(requested==='visible')return {mode:'shadow',requested,note:'"visible" is not permitted in Stage 1; the engine runs in shadow mode.'};
 return {mode:'off',requested};
}
// Nominal issue slot for a scheduled time: the AEST date and the slot's issue time.
export function issueSlot(scheduledMs,slot,{anySlot=false}={}){
 const half=aestOf(Math.floor(scheduledMs/1800000)*1800000);
 const at=ENGINE_SLOTS[slot]?.at??(anySlot?half.slice(11,16):null);
 return at?half.slice(0,10)+'T'+at:null;
}

// Scheduled runs are not waiting on a person, so model requests get a longer timeout and a retry, and do not
// skip a host that was recently slow for someone else (that rule protects the app's live requests). Models
// that still fail are tried once more after 90 s; the run's issue time does not change.
export const ENGINE_FETCH=Object.freeze({timeoutMs:15000,retries:1,skipIfSlow:false,markSlowOnTimeout:false,cacheTtl:600});
export const RETRY_DELAY_MS=90000;
async function gatherInputs(area,issueMs,{only=SEVERE_MODELS}={}){
 const points=SAMPLING[area].points;
 const from=aestOf(issueMs),to=aestOf(issueMs+(LEAD_HOURS+1)*MS_H);
 const entries=await Promise.all(only.map(async m=>{
  const [data,run]=await Promise.all([
   fetchDeterministic(m,points,ENGINE_FIELDS,ENGINE_FETCH).then(d=>({ok:true,d}),e=>({ok:false,reason:msg(e)})),
   runInfo(m,issueMs).catch(e=>({run_init_utc:null,run_error:msg(e)}))
  ]);
  if(!data.ok)return [m,{status:'unavailable',reason:data.reason,run}];
  const list=data.d.list,c=list[0];
  const cov=coverage(c.hourly,ENGINE_FIELDS,from,to);
  return [m,{status:'ok',run,fetched_utc:data.d.meta?.fetched_utc??iso(Date.now()),
   missing_fields:Object.entries(cov).filter(([,v])=>v==='unavailable').map(([k])=>k),
   centre:{hourly:c.hourly,elevation:c.elevation,latitude:c.latitude,longitude:c.longitude},
   points:list.map(l=>({hourly:l.hourly,elevation:l.elevation}))}];
 }));
 return Object.fromEntries(entries);
}
async function observationAt(area,issueMs){
 try{
  const o=await stationObservations(ENGINE_AREAS[area].station,0);
  if(!o?.latest||!o.observed_utc)return null;
  const L=o.latest;
  return {station:ENGINE_AREAS[area].station,label:o.station_label,note:ENGINE_AREAS[area].station_note,observed_utc:o.observed_utc,
   temperature_c:L.temperature_c??null,relative_humidity_percent:L.relative_humidity_percent??null,dew_point_c:L.dew_point_c??null,
   wind_kmh:L.wind_kmh??null,wind_direction:L.wind_direction??null,gust_kmh:L.gust_kmh??null,rain_since_9am_mm:L.rain_since_9am_mm??null,
   pressure_msl_hpa:L.pressure_msl_hpa??null};
 }catch{return null;}
}

const HOUR_COLS=['temp','temp_lo','temp_hi','rh','rh_lo','rh_hi','dew','dew_lo','dew_hi','wind','wind_lo','wind_hi','dir','dir_spread',
 'gust','gust_lo','gust_hi','cloud','cloud_lo','cloud_hi','rain','rain_lo','rain_hi','rain_models','models_n','thunder_dev','thunder_org'];
// Statements for one snapshot. INSERT OR IGNORE only: a stored snapshot is never replaced (and the
// database refuses UPDATE or DELETE on these tables; see migration 4).
// Hours are written only if this call's run row was the one stored (matching nonce), so two overlapping
// runs for the same slot can never mix their hours.
export function snapshotStatements(db,snap,mode,createdMs,nonce=crypto.randomUUID()){
 const runId=snap.area+'|'+snap.issue_slot_aest;
 const run=db.prepare('INSERT OR IGNORE INTO engine_runs(run_id,area,issue_slot_aest,issue_utc,engine_version,mode,status,models_json,inputs_json,days_json,text_json,thunder_json,hours,nonce,created_utc) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
  .bind(runId,snap.area,snap.issue_slot_aest,snap.issue_utc,snap.engine_version,mode,snap.status,JSON.stringify(snap.models),
   JSON.stringify({models_used:snap.models_used,models_missing:snap.models_missing,observation_at_issue:snap.observation_at_issue,
    fields:ENGINE_FIELDS.length,lead_hours:LEAD_HOURS}),
   JSON.stringify(snap.days||[]),JSON.stringify(snap.text||[]),JSON.stringify(snap.thunder||{}),(snap.hours||[]).length,nonce,iso(createdMs));
 const hours=(snap.hours||[]).map(h=>db.prepare(`INSERT OR IGNORE INTO engine_hours(run_id,valid_utc,lead_h,${HOUR_COLS.join(',')},per_model_json) SELECT ?,?,?,${HOUR_COLS.map(()=>'?').join(',')},? WHERE EXISTS(SELECT 1 FROM engine_runs WHERE run_id=? AND nonce=?)`)
  .bind(runId,h.valid_utc,h.lead_h,...HOUR_COLS.map(c=>h[c]??null),JSON.stringify(h.per_model),runId,nonce));
 return [run,...hours];
}

// One scheduled run. Each area is independent: a failure in one never stops the other, and nothing here
// can throw into the caller (the scheduled handler also isolates it with allSettled).
export async function runEngine(env,{scheduledMs=Date.now(),slot=null,nowMs=null,retryDelayMs=RETRY_DELAY_MS}={}){
 const m=engineMode(env);
 if(m.mode!=='shadow')return {status:'off',mode:m};
 const db=env.WEATHER_DB;if(!db)return {status:'no_database'};
 const issue=issueSlot(scheduledMs,slot,{anySlot:env.ENGINE_TEST_ANY_SLOT==='1'});
 if(!issue)return {status:'not_an_engine_slot',slot};
 try{await migrate(db);}catch(e){return {status:'migration_failed',reason:msg(e)};}
 const results=[];
 // The slot's area; the staging-only ENGINE_TEST_ANY_SLOT switch runs both areas at any time.
 // (Production never sets the switch, so its slots are unchanged; staging no longer depends on the clock.)
 const areas=ENGINE_SLOTS[slot]&&env.ENGINE_TEST_ANY_SLOT!=='1'?[ENGINE_SLOTS[slot].area]:Object.keys(ENGINE_AREAS);
 for(const area of areas){
  const runId=area+'|'+issue;
  try{
   const exists=await db.prepare('SELECT 1 AS x FROM engine_runs WHERE run_id=?').bind(runId).first();
   if(exists){results.push({area,status:'already_stored'});continue;}
   const issueMs=nowMs??Date.now();
   const [inputs,observation]=await Promise.all([gatherInputs(area,issueMs),observationAt(area,issueMs)]);
   // Delayed or failed models get one more try after a pause; the issue time stays the original one, and
   // the retry can only use runs already published before it (checked in buildSnapshot).
   const failed=Object.keys(inputs).filter(k=>inputs[k].status!=='ok');
   if(failed.length){
    const t0=Date.now();
    await new Promise(r=>setTimeout(r,retryDelayMs));
    const again=await gatherInputs(area,issueMs,{only:failed});
    // Diagnostics only (0.19.1): what the first attempt failed with, how many attempts and how long. These
    // fields describe retrieval; they never enter the forecast calculation (buildSnapshot copies them as-is).
    for(const k of failed){
     const first={first_attempt_reason:String(inputs[k].reason||'failed').slice(0,160),first_attempt_kind:failureKind(inputs[k].reason)||'other',attempts:2,retry_elapsed_ms:Date.now()-t0};
     inputs[k]=again[k].status==='ok'?{...again[k],retried:true,...first}:{...again[k],...first,reason:inputs[k].reason+' | retry: '+(again[k].reason||'failed')};
    }
   }
   const snap=buildSnapshot({area,issueMs,issueSlot:issue,inputs,observation});
   const stmts=snapshotStatements(db,snap,m.mode,Date.now());
   await db.batch(stmts); // one transaction: the run and its hours are stored together or not at all
   results.push({area,status:snap.status,hours:snap.hours.length,models:snap.models_used.length,missing:snap.models_missing});
  }catch(e){results.push({area,status:'failed',reason:msg(e)});}
 }
 return {status:'done',mode:m.mode,issue_slot_aest:issue,engine_version:ENGINE_VERSION,results};
}

// Read-only view of stored snapshots (experimental; not used by the app in Stage 1).
export async function engineReport(env,{area='toowoomba',limit=1}={}){
 const m=engineMode(env);
 const base={engine_version:ENGINE_VERSION,mode:m.mode,
  label:'Experimental independent forecast in shadow mode. Not an official forecast, not shown in the app, not yet verified.',
  official_note:'For official forecasts and warnings use the Bureau of Meteorology.'};
 if(m.mode==='off')return {...base,status:'disabled'};
 if(!Object.hasOwn(ENGINE_AREAS,area))return {...base,status:'invalid_area',areas:Object.keys(ENGINE_AREAS)};
 const db=env.WEATHER_DB;if(!db)return {...base,status:'no_database'};
 try{
  const n=Math.max(1,Math.min(4,Number(limit)||1));
  const runs=(await db.prepare('SELECT * FROM engine_runs WHERE area=? ORDER BY issue_slot_aest DESC LIMIT ?').bind(area,n).all()).results||[];
  if(!runs.length)return {...base,status:'no_runs_yet',area};
  const out=[];
  for(const r of runs){
   const hours=(await db.prepare('SELECT * FROM engine_hours WHERE run_id=? ORDER BY valid_utc').bind(r.run_id).all()).results||[];
   out.push({run_id:r.run_id,issue_slot_aest:r.issue_slot_aest,issue_utc:r.issue_utc,engine_version:r.engine_version,status:r.status,
    models:JSON.parse(r.models_json),inputs:JSON.parse(r.inputs_json),days:JSON.parse(r.days_json),text:JSON.parse(r.text_json),
    thunder:JSON.parse(r.thunder_json),hours:hours.map(h=>{const{per_model_json,run_id,...rest}=h;return {...rest,per_model:JSON.parse(per_model_json)};})});
  }
  const count=(await db.prepare('SELECT COUNT(*) AS n FROM engine_runs WHERE area=?').bind(area).first())?.n??null;
  return {...base,status:'ok',area,runs_stored:count,runs:out};
 }catch(e){
  return /no such table/i.test(String(e?.message))?{...base,status:'no_runs_yet',area}:{...base,status:'unavailable',reason:msg(e)};
 }
}
