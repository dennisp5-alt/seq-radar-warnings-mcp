// Optional free D1 history. No public write endpoints.
// Only the Cloudflare Cron scheduled handler writes persistent verification and feed-health records.
import { verificationSummary } from './verification-summary.js';
import { radarFrames,queenslandWarnings } from './feeds.js';
import { stationObservations } from './observations.js';
import { modelApiHealth } from './resilience.js';

const schema=[
  'CREATE TABLE IF NOT EXISTS verified_daily (station TEXT NOT NULL, day_aest TEXT NOT NULL, model TEXT NOT NULL, run_utc TEXT NOT NULL, temp_common_hours INTEGER NOT NULL DEFAULT 0, temp_mae_common_c REAL, gust_common_hours INTEGER NOT NULL DEFAULT 0, gust_mae_common_kmh REAL, rain_error_mm REAL, rain_status TEXT NOT NULL, matched_hours INTEGER NOT NULL, recorded_at TEXT NOT NULL, PRIMARY KEY (station,day_aest,model,run_utc))',
  'CREATE INDEX IF NOT EXISTS verified_daily_by_day ON verified_daily(day_aest,station)',
  'CREATE TABLE IF NOT EXISTS source_checks (date_utc TEXT NOT NULL, source TEXT NOT NULL, result TEXT NOT NULL, age_minutes REAL, checked_utc TEXT NOT NULL, PRIMARY KEY(date_utc,source))'
];
const modelKeys=['ecmwf_ifs025','ncep_gfs_seamless','dwd_icon_global'];
function previousAestDay(){
 const date=new Date(Date.now()+10*3600000-86400000).toISOString().slice(0,10);
 return date;
}
const iso=()=>new Date().toISOString();
const msg=e=>String(e?.message||e).slice(0,150);
async function ensureTables(db){
 for(const sql of schema)await db.prepare(sql).run();
}
function commonResult(report,metric,key,model){
 const data=report?.fair_comparison?.[metric];
 const item=data?.comparison?.find(x=>x.model===model);
 // The same-hour verification must be at least 8 hours; do not store misleading winner metrics.
 if(!item||Number(data.count)<8)return {n:0,mae:null};
 const n=Number(item.matched_common_hours);
 const mae=item.mean_absolute_error;
 return Number.isFinite(n)&&n>=8&&Number.isFinite(mae)?{n,mae}:{n:0,mae:null};
}
function rowsFromSummary(report){
 if(!report||!Array.isArray(report.comparisons))return [];
 return report.comparisons.filter(x=>modelKeys.includes(x.model)).map(x=>{
  const temperature=commonResult(report,'temperature',null,x.model);
  const gust=commonResult(report,'gust',null,x.model);
  const rain=x.rainfall??{};
  return {
   station:report.station,day_aest:report.target_day_aest,model:x.model,run_utc:report.model_run_initialization_utc,
   temp_common_hours:temperature.n,temp_mae_common_c:temperature.mae,
   gust_common_hours:gust.n,gust_mae_common_kmh:gust.mae,
   rain_error_mm:rain.status==='matched_9am_cumulative'&&Number.isFinite(rain.forecast_minus_observation_mm)?
      rain.forecast_minus_observation_mm:null,
   rain_status:String(rain.status||'unavailable'),
   matched_hours:Number(x.matched_hours||0)
  };
 });
}
async function recordHealth(db){
 const tests=[
  ['rainviewer',()=>radarFrames()],
  ['warnings',()=>queenslandWarnings()],
  ['bom_toowoomba',()=>stationObservations('toowoomba',0)],
  ['open_meteo_api',()=>modelApiHealth()]
 ];
 const results=await Promise.all(tests.map(async([name,fn])=>{
  try{const v=await fn();return {source:name,status:v.status,age:v.newest_frame_age_minutes??v.observation_age_minutes??null};}
  catch(e){return {source:name,status:'unavailable:'+msg(e),age:null};}
 }));
 const at=iso(),date=at.slice(0,10);
 for(const r of results){
  await db.prepare('INSERT INTO source_checks(date_utc,source,result,age_minutes,checked_utc) VALUES(?,?,?,?,?) ON CONFLICT(date_utc,source) DO UPDATE SET result=excluded.result,age_minutes=excluded.age_minutes,checked_utc=excluded.checked_utc')
    .bind(date,r.source,r.status,r.age,at).run();
 }
 return results;
}
export async function scheduledDailyArchive(env){
 if(!env?.WEATHER_DB)return {status:'database_not_configured',stored:false};
 const db=env.WEATHER_DB;
 try{
  await ensureTables(db);
  const day=previousAestDay();
  // Prioritise Toowoomba every day; rotate one additional SEQ station without exceeding free quotas.
  const dayIndex=Math.floor(Date.parse(day+'T00:00:00Z')/86400000);
  const rotating=['brisbane','kingaroy','sunshine','warwick'];
  const stations=['toowoomba',rotating[dayIndex%rotating.length]];
  const checked=[];
  for(const station of stations){
   try{
    const summary=await verificationSummary({station,day});
    const records=rowsFromSummary(summary);
    for(const r of records){
     await db.prepare('INSERT INTO verified_daily(station,day_aest,model,run_utc,temp_common_hours,temp_mae_common_c,gust_common_hours,gust_mae_common_kmh,rain_error_mm,rain_status,matched_hours,recorded_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(station,day_aest,model,run_utc) DO UPDATE SET temp_common_hours=excluded.temp_common_hours,temp_mae_common_c=excluded.temp_mae_common_c,gust_common_hours=excluded.gust_common_hours,gust_mae_common_kmh=excluded.gust_mae_common_kmh,rain_error_mm=excluded.rain_error_mm,rain_status=excluded.rain_status,matched_hours=excluded.matched_hours,recorded_at=excluded.recorded_at')
      .bind(r.station,r.day_aest,r.model,r.run_utc,r.temp_common_hours,r.temp_mae_common_c,r.gust_common_hours,r.gust_mae_common_kmh,r.rain_error_mm,r.rain_status,r.matched_hours,iso()).run();
    }
    checked.push({station,status:summary.status,records:records.length});
   }catch(e){checked.push({station,status:'error',error:msg(e)});}
  }
  const sources=await recordHealth(db);
  return {status:'archive_attempted',stored:true,day_aest:day,stations:checked,sources};
 }catch(e){
  return {status:'archive_failed',stored:false,error:msg(e)};
 }
}
export async function persistentSkillHistory(env,{station='toowoomba',days=60}={}){
 if(!env?.WEATHER_DB)return {status:'not_configured',message:'Free Cloudflare D1 database is not yet bound. Manual CSV history still works.',data:[]};
 if(!['toowoomba','brisbane','kingaroy','sunshine','warwick'].includes(station))return {status:'invalid_station'};
 const count=Math.min(180,Math.max(7,Math.floor(Number(days)||60)));
 try{
  await ensureTables(env.WEATHER_DB);
  const since=new Date(Date.now()-count*86400000).toISOString().slice(0,10);
  const rows=await env.WEATHER_DB.prepare('SELECT day_aest,station,model,run_utc,temp_common_hours,temp_mae_common_c,gust_common_hours,gust_mae_common_kmh,rain_error_mm,rain_status,matched_hours,recorded_at FROM verified_daily WHERE station=? AND day_aest>=? ORDER BY day_aest DESC,model LIMIT 550')
   .bind(station,since).all();
  const data=rows.results||[];
  const perModel=[];
  for(const model of modelKeys){
   const valid=data.filter(r=>r.model===model);
   const temp=valid.filter(r=>Number(r.temp_common_hours)>=8 && Number.isFinite(r.temp_mae_common_c));
   const gust=valid.filter(r=>Number(r.gust_common_hours)>=8 && Number.isFinite(r.gust_mae_common_kmh));
   const summary=arr=>{const n=arr.reduce((s,r)=>s+Number(r[0]),0);return n?{hours:n,mae:Number((arr.reduce((s,r)=>s+Number(r[0])*Number(r[1]),0)/n).toFixed(2))}:{hours:0,mae:null};};
   const t=summary(temp.map(r=>[r.temp_common_hours,r.temp_mae_common_c]));
   const g=summary(gust.map(r=>[r.gust_common_hours,r.gust_mae_common_kmh]));
   perModel.push({model,days_recorded:valid.length,temp_days:temp.length,temperature:t,gust_days:gust.length,gust:g,
    rain_days:valid.filter(r=>r.rain_status==='matched_9am_cumulative').length});
  }
  const daysWithAll=new Set(data.filter(r=>Number(r.temp_common_hours)>=8).map(r=>r.day_aest).filter(day=>modelKeys.every(m=>data.some(r=>r.model===m&&r.day_aest===day&&Number(r.temp_common_hours)>=8))));
  const rankingReady=daysWithAll.size>=7&&perModel.every(p=>p.temperature.hours>=56);
  return {
    status:data.length?'ok':'no_records_yet',station,checked_utc:iso(),window_days:count,records:data.length,
    common_verified_days:daysWithAll.size,model_summaries:perModel,
    ranking_status:rankingReady?'enough_days_for_provisional_skill_comparison':'insufficient_multi_day_evidence',
    note:'Daily scores are based on model errors for common verified hours within that day. Pooled summaries are weighted by common hours; do not interpret them as the chance of thunderstorms. Verify model-day coverage before drawing conclusions.',
    recent:data.slice(0,48)
  };
 }catch(e){return {status:'database_error',error:msg(e),data:[]};}
}
export async function persistentReliabilityHistory(env,{days=30}={}){
 if(!env?.WEATHER_DB)return {status:'not_configured',message:'Free Cloudflare D1 database not yet bound.',data:[]};
 try{
  await ensureTables(env.WEATHER_DB);
  const window=Math.min(180,Math.max(7,Math.floor(Number(days)||30)));
  const since=new Date(Date.now()-window*86400000).toISOString().slice(0,10);
  const v=await env.WEATHER_DB.prepare('SELECT date_utc,source,result,age_minutes,checked_utc FROM source_checks WHERE date_utc>=? ORDER BY date_utc DESC,source LIMIT 550').bind(since).all();
  const data=v.results||[];
  const types=[...new Set(data.map(x=>x.source))];
  const metrics=types.map(source=>{
   const checks=data.filter(x=>x.source===source);
   const ok=checks.filter(r=>source==='rainviewer'?r.result==='ok':source==='warnings'?r.result==='feed_retrieved':source==='open_meteo_api'?r.result==='api_reachable':r.result==='ok');
   return {source,checks:checks.length,successful_checks:ok.length,sampled_success_rate_percent:checks.length?Number((100*ok.length/checks.length).toFixed(1)):null};
  });
  return {status:data.length?'ok':'no_records_yet',checked_utc:iso(),window_days:window,source_metrics:metrics,
    note:'Once-per-day snapshots represent sampled source success, not continuous availability or an uptime SLA.',recent:data.slice(0,60)};
 }catch(e){return {status:'database_error',error:msg(e),data:[]};}
}
