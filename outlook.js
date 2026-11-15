import { resilientJson } from './resilience.js';
import { REGIONS, FORECAST_MODELS, dateAest } from './diagnostics.js';
// Seven-day daily outlook from the same three free models, side by side. Each model's numbers are
// reported as they came; the app summarises agreement. Missing values stay null, never zero.
const DAILY=['temperature_2m_max','temperature_2m_min','precipitation_sum','wind_gusts_10m_max'];
const numeric=x=>x!==null&&x!==undefined&&Number.isFinite(Number(x))?Number(x):null;
const round=x=>x===null?null:Number(x.toFixed(1));

export async function dailyOutlook({area='toowoomba',days=7}={}){
 const checked_utc=new Date().toISOString(),place=REGIONS[area];
 if(!place)return {status:'invalid_area',valid_areas:Object.keys(REGIONS)};
 const count=Math.max(2,Math.min(7,Number(days)||7));
 const url=new URL('https://api.open-meteo.com/v1/forecast');
 const params={latitude:String(place.latitude),longitude:String(place.longitude),timezone:'Australia/Brisbane',
  forecast_days:String(count),models:Object.keys(FORECAST_MODELS).join(','),daily:DAILY.join(','),wind_speed_unit:'kmh'};
 for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
 let data,meta;
 try{
  ({data,...meta}=await resilientJson(url.toString(),{timeoutMs:12000,retries:1,cacheTtl:1800,maxBytes:400000}));
  if(data?.error)throw new Error('Open-Meteo: '+String(data.reason||'API error').slice(0,120));
 }catch(e){
  return {status:'unavailable',checked_utc,location:place.name,first_day_aest:dateAest(),
   reason:String(e.message||e).slice(0,180),note:'No outlook. Do not read missing data as fine weather.'};
 }
 const d=data?.daily||{},times=Array.isArray(d.time)?d.time:[];
 const value=(field,model,i)=>{
  const series=d[field+'_'+model]??(Object.keys(FORECAST_MODELS).length===1?d[field]:undefined);
  return Array.isArray(series)?round(numeric(series[i])):null;
 };
 const out=times.map((date,i)=>({
  date_aest:date,
  models:Object.keys(FORECAST_MODELS).map(model=>{
   const row={model,model_label:FORECAST_MODELS[model],max_c:value('temperature_2m_max',model,i),
    min_c:value('temperature_2m_min',model,i),rain_mm:value('precipitation_sum',model,i),
    gust_kmh:value('wind_gusts_10m_max',model,i)};
   row.status=[row.max_c,row.min_c,row.rain_mm].some(x=>x!==null)?'ok':'unavailable';
   return row;
  })
 }));
 const working=Object.keys(FORECAST_MODELS).filter(m=>out.some(day=>day.models.find(x=>x.model===m)?.status==='ok'));
 return {
  status:!out.length||!working.length?'unavailable':working.length===Object.keys(FORECAST_MODELS).length?'ok':'partial',
  checked_utc,location:place.name,first_day_aest:times[0]||null,days:out,
  models_with_data:working,source_latency_ms:meta.latency_ms,source_attempts:meta.attempts,
  note:'Daily model guidance for a grid cell, not an official BOM forecast. Rain totals are model amounts, not chances of rain.',
  attribution:'Weather data © Open-Meteo.com, CC BY 4.0; inputs ECMWF/NOAA/DWD per model.'
 };
}
