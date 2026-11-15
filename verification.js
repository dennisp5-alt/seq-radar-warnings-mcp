// Verify an archived single numerical model run against BOM actual AWS observations.
// No database needed; the last ~72h of observations are provided in BOM's public feed.
import { STATIONS,stationObservations } from './observations.js';
import { FORECAST_MODELS } from './diagnostics.js';
const round=(v)=>Math.round(v*10)/10;
const value=(v)=>v===null||v===undefined||v===''||!Number.isFinite(Number(v))?null:Number(v);
const dayAEST=(date)=>new Date(date.getTime()+10*3600000).toISOString().slice(0,10);
function validate(run,day){
 if(!/^\d{4}-\d{2}-\d{2}T(?:00|06|12|18):00$/.test(run))return 'run_utc must be a model cycle, e.g. 2026-11-14T00:00 (UTC)';
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return 'target_day_aest must use YYYY-MM-DD';
 const first=Date.parse(run+'Z');
 const dayStart=Date.parse(day+'T00:00:00+10:00');
 if(!Number.isFinite(first)||!Number.isFinite(dayStart))return 'Invalid date';
 if(first>=Date.now())return 'The model run must be in the past';
 if(dayStart<Date.now()-4*86400000 || dayStart>Date.now()+86400000)return 'Only recent observed days can be verified using free BOM 72-hour readings';
 if(first>dayStart+10*3600000)return 'Model run must initialize before the verification period ends';
 return null;
}
function nearest(history,iso,maxMinutes=35){
 const t=Date.parse(iso),s=history.map(o=>({o,diff:Math.abs(Date.parse(o.time_utc)-t)/60000}))
    .filter(x=>Number.isFinite(x.diff)).sort((a,b)=>a.diff-b.diff)[0];
 return s&&s.diff<=maxMinutes?s:null;
}
export async function verifyModelRun({station='toowoomba',model='ecmwf_ifs025',run_utc,target_day_aest}={}){
 const checked_utc=new Date().toISOString();
 if(!Object.hasOwn(STATIONS,station))return {status:'invalid_station',stations:Object.keys(STATIONS)};
 if(!Object.hasOwn(FORECAST_MODELS,model))return {status:'invalid_model',models:Object.keys(FORECAST_MODELS)};
 const problem=validate(run_utc,target_day_aest);if(problem)return {status:'invalid_request',reason:problem};
 const observations=await stationObservations(station,150);
 if(!['ok','stale_observations'].includes(observations.status))return {status:'observations_unavailable',observations,verified:false};
 try{
  const place=STATIONS[station],u=new URL('https://single-runs-api.open-meteo.com/v1/forecast');
  const params={latitude:String(place.latitude),longitude:String(place.longitude),
   models:model,run:run_utc,timezone:'Australia/Brisbane',forecast_days:'4',
   hourly:'temperature_2m,wind_gusts_10m,precipitation'};
  for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);
  const response=await fetch(u.toString(),{
   headers:{accept:'application/json'},signal:AbortSignal.timeout(13500),
   cf:{cacheEverything:true,cacheTtl:1800}
  });
  if(!response.ok)throw new Error('Single Runs API HTTP '+response.status);
  const data=await response.json();if(data.error)throw new Error(String(data.reason||'Archived run unavailable'));
  const hourly=data.hourly;if(!Array.isArray(hourly?.time))throw new Error('Archived run has no hourly series');
  const forecastRows=hourly.time.map((time,i)=>({
   time_aest:String(time),model_temperature_c:value(hourly.temperature_2m?.[i]),
   model_gust_kmh:value(hourly.wind_gusts_10m?.[i]),model_rain_mm:value(hourly.precipitation?.[i])
  })).filter(o=>o.time_aest.startsWith(target_day_aest+'T'));
  if(!forecastRows.length)throw new Error('Target day outside this archived model run');
  const paired=[];
  for(const forecast of forecastRows){
   const utc=new Date(forecast.time_aest+':00+10:00').toISOString();
   if(Date.parse(utc)<Date.parse(run_utc+'Z'))continue;
   const match=nearest(observations.history,utc);
   if(!match)continue;
   const obs=match.o;
   const temperatureError=forecast.model_temperature_c!==null&&obs.temperature_c!==null?
      round(forecast.model_temperature_c-obs.temperature_c):null;
   const gustError=forecast.model_gust_kmh!==null&&obs.gust_kmh!==null?
      round(forecast.model_gust_kmh-obs.gust_kmh):null;
   paired.push({
      forecast_time_aest:forecast.time_aest,actual_observed_utc:obs.time_utc,
      separation_minutes:round(match.diff),temp_forecast_c:forecast.model_temperature_c,
      temp_observed_c:obs.temperature_c,temp_error_c:temperatureError,
      gust_forecast_kmh:forecast.model_gust_kmh,gust_observed_kmh:obs.gust_kmh,
      gust_error_kmh:gustError
   });
  }
  const errors=(key)=>paired.map(x=>x[key]).filter(x=>x!==null);
  const stats=(key)=>{const e=errors(key);return e.length?{
    n:e.length,mean_error:round(e.reduce((a,b)=>a+b,0)/e.length),
    mean_absolute_error:round(e.reduce((a,b)=>a+Math.abs(b),0)/e.length),
    max_absolute_error:round(Math.max(...e.map(x=>Math.abs(x))))
   }:null;};
  const rainfall={status:'not_verified',reason:'BOM publishes rain since 9am (not individual hourly gauge totals). Do not compare it directly with hourly model rain without reconstructing matching accumulations.'};
  return {
   status:paired.length?'partial_verified':'no_matching_station_hours',
   checked_utc,station:station,model,model_run_initialization_utc:run_utc+'Z',
   target_day_aest,matched_hours:paired.length,
   temp_statistics_c:stats('temp_error_c'),gust_statistics_kmh:stats('gust_error_kmh'),
   rainfall_verification:rainfall,
   comparisons:paired.slice(0,48),
   notes:[
     'This is a genuine archived initialisation of the specified model, not an operational current blend.',
     'Point model grid and point station may differ in altitude and representativeness.',
     'Gust forecasts are grid-cell environmental gusts, not individual thunderstorm gust predictions.',
     'This compares recent station observations only; no historical data is invented.',
     'Model run initialization precedes operational availability by several hours; verify timing when comparing what forecasters could have known.'
   ],
   source:'Open-Meteo Single Runs archived model + BOM automatic station observations'
  };
 }catch(e){
   return {status:'archive_unavailable',checked_utc,model,station,model_run_initialization_utc:run_utc+'Z',
     error:String(e.message||e).slice(0,200),note:'Do not treat missing forecast/observation pairs as zero error.'};
 }
}
