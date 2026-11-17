// Stage 2: official BOM forecasts archived as issued, so the independent engine, each model, the plain
// four-model mean and BOM can later be scored against the same observations. Runs in the engine's slots,
// strictly after the engine has stored its own snapshot; it never passes anything to the engine
// (engine.js cannot reach this module or bomforecast.js; tested).
import { bomForecast } from './bomforecast.js';
import { migrate } from './archive.js';
import { matchedDay } from './verify-pairs.js';
import { SEVERE_MODELS } from './severe-models.js';
import { engineMode } from './engine.js';

// Engine area -> BOM forecast location and the verification station (also in the verification_stations table).
export const BASELINE_AREAS=Object.freeze({
 toowoomba:{bom_area:'toowoomba',bom_town:'Toowoomba',station:'toowoomba',station_wmo:'95551',distance_km:4.5},
 mooloolah:{bom_area:'mooloolah',bom_town:'Nambour',station:'nambour',station_wmo:'95572',distance_km:13.6,
  note:'BOM has no town forecast for Mooloolah Valley; Nambour is the nearest BOM forecast town and the nearest BOM station.'}
});
export const KEEP_DAYS=3; // today, tomorrow and the day after, as issued
const iso=ms=>new Date(ms).toISOString();
const msg=e=>String(e?.message||e).slice(0,160);

// Rows for one BOM forecast as issued. Pure.
export function baselineRows(area,f,{capturedMs,slotAest}){
 const issueMs=Date.parse(f.issued_local);
 if(!Number.isFinite(issueMs))throw new Error('BOM issue time missing or unreadable: '+f.issued_local);
 return (f.days||[]).slice(0,KEEP_DAYS).map((d,i)=>({
  area,bom_town:f.town,bom_aac:f.aac??null,district_aac:f.district_aac??null,bom_issue_utc:iso(issueMs),bom_issue_local:f.issued_local,
  next_issue_local:f.next_issue_local??null,captured_utc:iso(capturedMs),capture_slot_aest:slotAest,day_aest:d.date_aest,day_index:i,
  period_start_local:d.start_local??null,period_end_local:d.end_local??null,min_c:d.min_c??null,max_c:d.max_c??null,
  chance_of_rain_percent:d.chance_of_rain_percent??null,rain_range_text:d.rain_range??null,rain_min_mm:d.rain_min_mm??null,rain_max_mm:d.rain_max_mm??null,
  precis:d.precis??null,district_text:d.district_text??null,icon_code:d.icon_code??null,storm_mentioned:d.storm_mentioned?1:0,
  source:'Bureau of Meteorology town forecast (IDQ11295) and public district forecast (IDQ10606)'}));
}
const COLS=['area','bom_town','bom_aac','district_aac','bom_issue_utc','bom_issue_local','next_issue_local','captured_utc','capture_slot_aest','day_aest','day_index',
 'period_start_local','period_end_local','min_c','max_c','chance_of_rain_percent','rain_range_text','rain_min_mm','rain_max_mm','precis','district_text','icon_code','storm_mentioned','source'];

// Capture the BOM forecast current at this slot for one engine area. A forecast already stored (same BOM
// issue time) is left exactly as first stored. Every attempt is logged. Never throws.
export async function captureBaseline(env,{area,slotAest,nowMs=Date.now()}){
 const db=env.WEATHER_DB;if(!db)return {status:'no_database'};
 const cfg=BASELINE_AREAS[area];if(!cfg)return {status:'invalid_area'};
 const log=async(status,{issue=null,rowsNew=0,reason=null}={})=>{
  try{await db.prepare('INSERT INTO baseline_log(area,capture_slot_aest,captured_utc,status,bom_issue_utc,rows_new,reason) VALUES(?,?,?,?,?,?,?)')
   .bind(area,slotAest,iso(nowMs),status,issue,rowsNew,reason).run();}catch{}
  return {area,status,bom_issue_utc:issue,rows_new:rowsNew,reason};
 };
 try{
  await migrate(db);
  const f=await bomForecast({area:cfg.bom_area});
  if(f.status!=='ok')return log('bom_unavailable',{reason:f.reason||f.status});
  const rows=baselineRows(area,f,{capturedMs:nowMs,slotAest});
  if(!rows.length)return log('bom_no_days');
  const stmts=rows.map(r=>db.prepare(`INSERT OR IGNORE INTO bom_forecasts(${COLS.join(',')}) VALUES(${COLS.map(()=>'?').join(',')})`).bind(...COLS.map(c=>r[c])));
  const res=await db.batch(stmts);
  const added=(Array.isArray(res)?res:[]).reduce((n,x)=>n+(x?.meta?.changes||0),0);
  return log(added?'stored':'unchanged',{issue:rows[0].bom_issue_utc,rowsNew:added,reason:added?null:'this BOM issue was already archived'});
 }catch(e){return log('failed',{reason:msg(e)});}
}

// Read-only matched records for one engine area and day (for review now, scoring in Stage 3).
export async function matchedRecords(env,{area='toowoomba',day,nowMs=Date.now()}={}){
 const base={label:'Matched records for verification (independent engine in shadow mode). No accuracy scores yet.',mode:engineMode(env).mode};
 const cfg=BASELINE_AREAS[area];if(!cfg)return {...base,status:'invalid_area',areas:Object.keys(BASELINE_AREAS)};
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day||''))return {...base,status:'invalid_day',note:'day=YYYY-MM-DD (AEST)'};
 const db=env.WEATHER_DB;if(!db)return {...base,status:'no_database'};
 try{
  const d0=Date.parse(day+'T00:00:00+10:00');
  const isoA=ms=>new Date(ms+36e6).toISOString().slice(0,16);
  // Engine runs issued from two days before up to the end of the day can cover it.
  const runs=(await db.prepare('SELECT run_id,issue_utc,status FROM engine_runs WHERE area=? AND issue_slot_aest>=? AND issue_slot_aest<? ORDER BY issue_slot_aest').bind(area,isoA(d0-48*3600000),isoA(d0+24*3600000)).all()).results||[];
  const engineRuns=[];
  for(const r of runs){
   const hours=(await db.prepare('SELECT valid_utc,temp,rain,per_model_json FROM engine_hours WHERE run_id=? ORDER BY valid_utc').bind(r.run_id).all()).results||[];
   engineRuns.push({run_id:r.run_id,issue_utc:r.issue_utc,hours:hours.map(h=>({valid_utc:h.valid_utc,temp:h.temp,rain:h.rain,per_model:JSON.parse(h.per_model_json)}))});
  }
  const bomRows=(await db.prepare('SELECT * FROM bom_forecasts WHERE area=? AND day_aest=?').bind(area,day).all()).results||[];
  const obsRows=(await db.prepare('SELECT * FROM obs_records WHERE station=? AND time_utc>=? AND time_utc<=?').bind(cfg.station,new Date(d0-3*3600000).toISOString(),new Date(d0+24*3600000).toISOString()).all()).results||[];
  const st=await db.prepare('SELECT * FROM verification_stations WHERE area=? AND station=?').bind(area,cfg.station).first();
  return {...base,status:'ok',...matchedDay({area,day,engineRuns,bomRows,obsRows,models:SEVERE_MODELS,nowMs,
   station:st?{id:st.station,wmo:st.wmo,label:st.label,distance_km:st.distance_km,note:st.note,units:JSON.parse(st.units_json)}:{id:cfg.station,wmo:cfg.station_wmo,distance_km:cfg.distance_km}}),
   counts:{engine_runs:engineRuns.length,bom_issues:new Set(bomRows.map(r=>r.bom_issue_utc)).size,observations:obsRows.length}};
 }catch(e){return /no such table/i.test(String(e?.message))?{...base,status:'no_records_yet'}:{...base,status:'unavailable',reason:msg(e)};}
}
