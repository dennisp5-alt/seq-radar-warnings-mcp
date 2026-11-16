import { resilientJson } from './resilience.js';
import { FORECAST_MODELS, dateAest } from './diagnostics.js';
import { REGIONS, regionOf } from './places.js';
// Seven-day daily outlook from the same three free models, side by side. Each model's numbers are
// reported as they came; the app summarises agreement. Missing values stay null, never zero.
const DAILY=['temperature_2m_max','temperature_2m_min','precipitation_sum','wind_gusts_10m_max'];
const numeric=x=>x!==null&&x!==undefined&&Number.isFinite(Number(x))?Number(x):null;
const round=x=>x===null?null:Number(x.toFixed(1));
const ENSEMBLE=Object.freeze({ecmwf_ifs025:'ecmwf_ifs025_ensemble',ncep_gfs_seamless:'ncep_gefs_seamless',dwd_icon_global:'icon_global_eps'});

async function daily(place,count,models){
 const url=new URL('https://api.open-meteo.com/v1/forecast');
 const params={latitude:String(place.latitude),longitude:String(place.longitude),timezone:'Australia/Brisbane',
  forecast_days:String(count),models:models.join(','),daily:DAILY.join(','),wind_speed_unit:'kmh'};
 for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
 const r=await resilientJson(url.toString(),{timeoutMs:models.length>1?12000:9000,retries:models.length>1?1:0,cacheTtl:1800,maxBytes:400000});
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

export async function dailyOutlook({area='toowoomba',days=7}={}){
 const checked_utc=new Date().toISOString(),place=regionOf(area);
 if(!place)return {status:'invalid_area',valid_areas:Object.keys(REGIONS)};
 const count=Math.max(2,Math.min(7,Number(days)||7));
 const names=Object.keys(FORECAST_MODELS);
 // One request for all three models first; if it fails, each model on its own, and for any still
 // missing, the daily figures from that model's ensemble median, labelled as a fallback.
 let combined=null,firstError=null,meta={};
 try{({data:combined,...meta}=await daily(place,count,names));}catch(e){firstError=e;}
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
 if(!times.length)return {status:'unavailable',checked_utc,location:place.name,first_day_aest:dateAest(),
   reason:String(firstError?.message||firstError||'No daily data').slice(0,180),note:'No outlook. Do not read missing data as fine weather.'};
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
 return {
  status:!working.length?'unavailable':working.length===names.length&&!fallbacks.length?'ok':'partial',
  ensemble_fallback_models:fallbacks,
  checked_utc,location:place.name,first_day_aest:times[0]||null,days:out,
  models_with_data:working,source_latency_ms:meta.latency_ms??null,source_attempts:meta.attempts??null,
  note:'Daily model guidance for a grid cell, not an official BOM forecast. Rain totals are model amounts, not chances of rain.',
  attribution:'Weather data © Open-Meteo.com, CC BY 4.0; inputs ECMWF/NOAA/DWD per model.'
 };
}
