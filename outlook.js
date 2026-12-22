import { resilientJson } from './resilience.js';
import { FORECAST_MODELS, dateAest } from './diagnostics.js';
import { REGIONS, regionOf } from './places.js';
// Seven-day daily outlook from the same three free models, side by side. Each model's numbers are
// reported as they came; the app summarises agreement. Missing values stay null, never zero.
const DAILY=['temperature_2m_max','temperature_2m_min','precipitation_sum','wind_gusts_10m_max'];
const numeric=x=>x!==null&&x!==undefined&&Number.isFinite(Number(x))?Number(x):null;
const round=x=>x===null?null:Number(x.toFixed(1));
const ENSEMBLE=Object.freeze({ecmwf_ifs025:'ecmwf_ifs025_ensemble',ncep_gfs_seamless:'ncep_gefs_seamless',dwd_icon_global:'icon_global_eps'});

// Rate-limit handling and last good copy (owner request 21 Dec 2026). Open-Meteo answered HTTP 429 to Brisbane's
// outlook on 20 Dec. After a 429 this isolate waits before asking again (Retry-After, clamped to 1-10 minutes), and
// the per-model and ensemble fallbacks are skipped, since they go to the same rate-limited service. Instead, the
// response carries the last good outlook under `last_good`, labelled with when it was retrieved and its age. The
// top-level status stays 'unavailable', so no client mistakes it for a live forecast (the installed app then shows
// its own saved copy, labelled "Models saved <time>").
const LAST_GOOD_SQL='CREATE TABLE IF NOT EXISTS outlook_last_good (area TEXT NOT NULL, days INTEGER NOT NULL, retrieved_utc TEXT NOT NULL, saved_utc TEXT NOT NULL, payload_json TEXT NOT NULL, PRIMARY KEY(area,days))';
export const LAST_GOOD_MAX_AGE_MS=36*3600e3, LAST_GOOD_SAVE_EVERY_MS=60*60e3;
// One-hour cache (owner request 22 Dec 2026). A complete outlook retrieved less than an hour ago, for today's date,
// is served again instead of asking Open-Meteo, with its original retrieval time (checked_utc) and a `cache` block
// saying so. Model runs arrive about every six hours, so an hour-old copy is still the latest guidance. Concurrent
// requests for the same place in one isolate share a single upstream request. Partial or unavailable outlooks are
// never served from this cache. Other routes (warnings, radar, observations) do not use it.
export const FRESH_CACHE_MS=60*60e3;
const memLastGood=new Map(), inflight=new Map();
let coolUntil=0;
export function _resetOutlookState(){memLastGood.clear();inflight.clear();coolUntil=0;}
const cooldownMs=e=>{const ra=Number(e?.retry_after);return Math.min(600e3,Math.max(60e3,Number.isFinite(ra)&&ra>0?ra*1000:60e3));};
async function saveLastGood(db,area,count,result,nowMs){
 const key=area+'|'+count,prev=memLastGood.get(key);
 memLastGood.set(key,{retrieved_utc:result.checked_utc,payload:result});
 if(!db||(prev&&nowMs-Date.parse(prev.saved_utc||0)<LAST_GOOD_SAVE_EVERY_MS))return;
 try{
  await db.prepare(LAST_GOOD_SQL).run();
  await db.prepare('INSERT OR REPLACE INTO outlook_last_good(area,days,retrieved_utc,saved_utc,payload_json) VALUES(?,?,?,?,?)')
   .bind(area,count,result.checked_utc,new Date(nowMs).toISOString(),JSON.stringify(result)).run();
  memLastGood.get(key).saved_utc=new Date(nowMs).toISOString();
 }catch{}
}
async function readLastGood(db,area,count,{skipMemory=false}={}){
 const key=area+'|'+count;
 if(!skipMemory&&memLastGood.has(key))return memLastGood.get(key);
 if(!db)return null;
 try{
  // SELECT only (connector tools are read-only); a missing table just means no saved copy yet.
  const r=await db.prepare('SELECT retrieved_utc,saved_utc,payload_json FROM outlook_last_good WHERE area=? AND days=?').bind(area,count).first();
  return r?{retrieved_utc:r.retrieved_utc,saved_utc:r.saved_utc,payload:JSON.parse(r.payload_json)}:null;
 }catch{return null;}
}
const aestTime=iso=>new Date(iso).toLocaleString('en-AU',{timeZone:'Australia/Brisbane',weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit',hour12:true});
/** The last good outlook as a clearly labelled block: only days from today on, only if under 36 hours old. Pure. */
export function lastGoodBlock(saved,nowMs,today=dateAest()){
 if(!saved?.payload||!saved.retrieved_utc)return null;
 const ageMin=Math.round((nowMs-Date.parse(saved.retrieved_utc))/60000);
 if(!(ageMin>=0)||ageMin*60000>LAST_GOOD_MAX_AGE_MS)return null;
 const days=(saved.payload.days||[]).filter(d=>d.date_aest>=today);
 if(days.length<2)return null;
 const age=ageMin<90?ageMin+' min':(Math.round(ageMin/6)/10)+' h';
 return {status:'cached_not_live',retrieved_utc:saved.retrieved_utc,age_minutes:ageMin,
  label:'Saved model outlook retrieved '+aestTime(saved.retrieved_utc)+' AEST ('+age+' ago). Not live: the model service could not be reached just now. Newer model runs may differ.',
  source_status:saved.payload.status,models_with_data:saved.payload.models_with_data||[],
  ensemble_fallback_models:saved.payload.ensemble_fallback_models||[],first_day_aest:days[0].date_aest,days,
  attribution:saved.payload.attribution};
}

/** A saved copy that may be served as the current outlook: complete, retrieved under an hour ago, for today. Pure. */
export function freshCopy(saved,nowMs,today=dateAest()){
 const p=saved?.payload;
 if(!p||p.status!=='ok'||!saved.retrieved_utc||p.first_day_aest!==today)return null;
 const ageMs=nowMs-Date.parse(saved.retrieved_utc);
 if(!(ageMs>=0&&ageMs<FRESH_CACHE_MS))return null;
 const ageMin=Math.round(ageMs/60000);
 return {...p,checked_utc:saved.retrieved_utc,cache:{served_from_cache:true,retrieved_utc:saved.retrieved_utc,age_minutes:ageMin,
  max_age_minutes:FRESH_CACHE_MS/60000,label:'Model outlook retrieved '+aestTime(saved.retrieved_utc)+' AEST ('+ageMin+' min ago); reused for up to an hour to stay within the free model service\'s limits.'}};
}
// This isolate's copy first; if it is not fresh, the database copy (another isolate may have a newer one).
async function readFresh(db,area,count,nowMs,today){
 const key=area+'|'+count,mem=freshCopy(memLastGood.get(key),nowMs,today);
 if(mem)return mem;
 const saved=await readLastGood(db,area,count,{skipMemory:true}),fromDb=freshCopy(saved,nowMs,today);
 if(fromDb)memLastGood.set(key,saved);      // keep it in this isolate too (its saved_utc stays the database's)
 return fromDb;
}

async function daily(place,count,models,{noRetryOn429=false}={}){
 const url=new URL('https://api.open-meteo.com/v1/forecast');
 const params={latitude:String(place.latitude),longitude:String(place.longitude),timezone:'Australia/Brisbane',
  forecast_days:String(count),models:models.join(','),daily:DAILY.join(','),wind_speed_unit:'kmh'};
 for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
 const r=await resilientJson(url.toString(),{timeoutMs:models.length>1?12000:9000,retries:models.length>1?1:0,cacheTtl:1800,maxBytes:400000,noRetryOn429});
 if(r.data?.error)throw new Error('Open-Meteo: '+String(r.data.reason||'API error').slice(0,120));
 return r;
}
// With several models in one reply, each series name ends in the model name.
function pick(d,model,many){
 const out={time:d?.time};
 for(const f of DAILY)out[f]=many>1?d?.[f+'_'+model]:d?.[f];
 return out;
}
function median(values){
 const v=values.filter(Number.isFinite).sort((a,b)=>a-b);
 if(!v.length)return null;
 const mid=Math.floor(v.length/2);
 return v.length%2?v[mid]:(v[mid-1]+v[mid])/2;
}
// Each member's own daily max, min, rain total and peak gust first, then the median across members.
// The median of members' daily totals is a total some member actually forecast; summing hourly
// medians is not. 3-hourly ensembles arrive as equal hourly shares of each 3-hour total, so each
// member's daily sum is right.
async function ensembleDaily(place,count,model){
 const url=new URL('https://ensemble-api.open-meteo.com/v1/ensemble');
 const params={latitude:String(place.latitude),longitude:String(place.longitude),timezone:'Australia/Brisbane',
  forecast_days:String(count),models:ENSEMBLE[model],hourly:'temperature_2m,precipitation,wind_gusts_10m',wind_speed_unit:'kmh'};
 for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
 const {data}=await resilientJson(url.toString(),{timeoutMs:11000,retries:0,cacheTtl:1800,maxBytes:2500000});
 const h=data?.hourly;
 if(!Array.isArray(h?.time)||!h.time.length)throw new Error('Missing ensemble timestamps');
 const days={};
 h.time.forEach((t,i)=>{const d=t.slice(0,10);(days[d]??=[]).push(i);});
 const time=Object.keys(days).sort();
 // A day only counts for a member when every hour of it is there, so a short last day is not summed low.
 const memberDaily=(field,fn)=>{
  const keys=Object.keys(h).filter(k=>new RegExp('^'+field+'_member\\d+$').test(k));
  if(keys.length<5)return null;
  return time.map(d=>median(keys.map(k=>{
   const v=days[d].map(i=>numeric(h[k][i]));
   return v.length>=24&&v.every(x=>x!==null)?fn(v):NaN;
  })));
 };
 const out={time,temperature_2m_max:memberDaily('temperature_2m',v=>Math.max(...v)),
  temperature_2m_min:memberDaily('temperature_2m',v=>Math.min(...v)),
  precipitation_sum:memberDaily('precipitation',v=>v.reduce((a,b)=>a+b,0)),
  wind_gusts_10m_max:memberDaily('wind_gusts_10m',v=>Math.max(...v))};
 if(!out.temperature_2m_max&&!out.precipitation_sum)throw new Error('Too few ensemble members');
 return out;
}

// db: read the saved copy (SELECT only). save: also keep a complete outlook as the saved copy (the /api/outlook route).
export async function dailyOutlook({area='toowoomba',days=7,db=null,save=false,nowMs=Date.now()}={}){
 const place=regionOf(area);
 if(!place)return {status:'invalid_area',valid_areas:Object.keys(REGIONS)};
 const count=Math.max(2,Math.min(7,Number(days)||7));
 const today=new Date(nowMs+10*3600e3).toISOString().slice(0,10);
 const fresh=await readFresh(db,area,count,nowMs,today);
 if(fresh)return fresh;
 const key=area+'|'+count;
 if(inflight.has(key))return inflight.get(key);
 const pending=fetchOutlook({area,place,count,today,db,save,nowMs}).finally(()=>{if(inflight.get(key)===pending)inflight.delete(key);});
 inflight.set(key,pending);
 return pending;
}
async function fetchOutlook({area,place,count,today,db,save,nowMs}){
 const checked_utc=new Date(nowMs).toISOString();
 const names=Object.keys(FORECAST_MODELS);
 const unavailable=async(reason,extra={})=>({status:'unavailable',checked_utc,location:place.name,first_day_aest:today,
   reason:String(reason).slice(0,180),...extra,last_good:lastGoodBlock(await readLastGood(db,area,count),nowMs,today),
   note:'No live outlook. Do not read missing data as fine weather. Any last_good block is a saved copy, labelled with its age, not a live forecast.'});
 // Recently rate-limited: don't ask again yet.
 if(nowMs<coolUntil)return unavailable('Model service rate limit (HTTP 429): waiting before asking again',{rate_limited:true,retry_after_utc:new Date(coolUntil).toISOString()});
 // One request for all three models first; if it fails, each model on its own, and for any still
 // missing, the daily figures from that model's ensemble median, labelled as a fallback.
 let combined=null,firstError=null,meta={};
 try{({data:combined,...meta}=await daily(place,count,names,{noRetryOn429:true}));}catch(e){firstError=e;}
 // A 429 means the shared service is refusing this Worker: the separate requests would be refused too.
 if(!combined&&firstError?.upstream_status===429){
  coolUntil=nowMs+cooldownMs(firstError);
  return unavailable('Model service rate limit (HTTP 429)',{rate_limited:true,retry_after_utc:new Date(coolUntil).toISOString()});
 }
 const series={};
 if(combined)for(const m of names)series[m]={kind:'deterministic',daily:pick(combined.daily,m,names.length)};
 else{
  const single=await Promise.all(names.map(async m=>{
   try{return {m,kind:'deterministic',daily:(await daily(place,count,[m])).data.daily};}
   catch{try{return {m,kind:'ensemble_median_fallback',daily:await ensembleDaily(place,count,m)};}catch{return {m,kind:'unavailable',daily:null};}}
  }));
  for(const s of single)series[s.m]={kind:s.kind,daily:s.daily};
 }
 const times=[...new Set(names.flatMap(m=>series[m].daily?.time||[]))].sort().slice(0,count);
 if(!times.length)return unavailable(firstError?.message||firstError||'No daily data');
 const out=times.map(date=>({
  date_aest:date,
  models:names.map(model=>{
   const s=series[model],d=s.daily,i=d?.time?d.time.indexOf(date):-1;
   const v=key=>i<0||!Array.isArray(d[key])?null:round(numeric(d[key][i]));
   const row={model,model_label:FORECAST_MODELS[model]+(s.kind==='ensemble_median_fallback'?' — ensemble median (fallback)':''),
    source_kind:s.kind,max_c:v('temperature_2m_max'),min_c:v('temperature_2m_min'),rain_mm:v('precipitation_sum'),gust_kmh:v('wind_gusts_10m_max')};
   row.status=[row.max_c,row.min_c,row.rain_mm].some(x=>x!==null)?'ok':'unavailable';
   return row;
  })
 }));
 const working=names.filter(m=>out.some(day=>day.models.find(x=>x.model===m)?.status==='ok'));
 const fallbacks=names.filter(m=>series[m].kind==='ensemble_median_fallback'&&working.includes(m));
 const result={
  status:!working.length?'unavailable':working.length===names.length&&!fallbacks.length?'ok':'partial',
  ensemble_fallback_models:fallbacks,
  checked_utc,location:place.name,first_day_aest:times[0]||null,days:out,
  models_with_data:working,source_latency_ms:meta.latency_ms??null,source_attempts:meta.attempts??null,
  note:'Daily model guidance for a grid cell, not an official BOM forecast. Rain totals are model amounts, not chances of rain.',
  attribution:'Weather data © Open-Meteo.com, CC BY 4.0; inputs ECMWF/NOAA/DWD per model.'
 };
 // Only a complete, all-deterministic outlook becomes the saved copy.
 if(result.status==='ok')await saveLastGood(save?db:null,area,count,result,nowMs);
 else if(result.status==='unavailable')return unavailable(firstError?.message||'No model returned data');
 return result;
}
