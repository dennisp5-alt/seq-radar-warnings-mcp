import { resilientJson } from './resilience.js';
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
function compareRainSince9am(rows,history,targetDay,runUtc){
  const dayStart=Date.parse(targetDay+'T09:00:00+10:00');
  if(Date.parse(runUtc+'Z')>dayStart)return {
    status:'not_comparable',reason:'Selected model run initialized after 9am local; it cannot cover the full 9am accumulation period.'
  };
  const byHour=new Map(rows.map(r=>[Number(r.time_aest.slice(11,13)),r]));
  for(let hour=23;hour>=11;hour--){
    const t=targetDay+'T'+String(hour).padStart(2,'0')+':00';
    const check=nearest(history,new Date(t+':00+10:00').toISOString(),20);
    if(!check||check.o.rain_since_9am_mm===null)continue;
    let total=0,complete=true;
    for(let h=10;h<=hour;h++){
      const r=byHour.get(h);
      if(!r||r.model_rain_mm===null){complete=false;break;}
      total+=r.model_rain_mm;
    }
    if(!complete)continue;
    return {
      status:'matched_9am_cumulative',forecast_window_aest:targetDay+' 09:00–'+String(hour).padStart(2,'0')+':00',
      forecast_accumulation_mm:round(total),bom_observed_since9am_mm:check.o.rain_since_9am_mm,
      forecast_minus_observation_mm:round(total-check.o.rain_since_9am_mm),
      matching_station_observation_utc:check.o.time_utc,observation_time_difference_minutes:round(check.diff),
      note:'This compares the model 9am-to-hour accumulation against BOM rain since 9am. Radar/localised storms may cause large point vs grid differences. Not an hour-by-hour rain error.'
    };
  }
  return {status:'not_comparable',reason:'No sufficiently aligned complete model-hour sequence and BOM 9am cumulative measurement.'};
}
export async function verifyModelRun({station='toowoomba',model='ecmwf_ifs025',run_utc,target_day_aest}={},observations_override=null){
 const checked_utc=new Date().toISOString();
 if(!Object.hasOwn(STATIONS,station))return {status:'invalid_station',stations:Object.keys(STATIONS)};
 if(!Object.hasOwn(FORECAST_MODELS,model))return {status:'invalid_model',models:Object.keys(FORECAST_MODELS)};
 const problem=validate(run_utc,target_day_aest);if(problem)return {status:'invalid_request',reason:problem};
 const observations=observations_override||await stationObservations(station,400);
 if(!['ok','stale_observations'].includes(observations.status))return {status:'observations_unavailable',observations,verified:false};
 try{
  const place=STATIONS[station],u=new URL('https://single-runs-api.open-meteo.com/v1/forecast');
  const params={latitude:String(place.latitude),longitude:String(place.longitude),
   models:model,run:run_utc,timezone:'Australia/Brisbane',forecast_days:'4',
   hourly:'temperature_2m,wind_gusts_10m,precipitation'};
  for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);
  const {data,attempts,latency_ms,fetched_utc}=await resilientJson(u.toString(),{
    timeoutMs:13500,retries:1,cacheTtl:1800,maxBytes:2000000
  });if(data.error)throw new Error(String(data.reason||'Archived run unavailable'));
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
  const rainfall=compareRainSince9am(forecastRows,observations.history,target_day_aest,run_utc);
  return {
   status:paired.length?'partial_verified':'no_matching_station_hours',
   checked_utc,station:station,model,model_run_initialization_utc:run_utc+'Z',
   target_day_aest,matched_hours:paired.length,
   sample_quality:paired.length>=12?'substantial':paired.length>=5?'limited':'insufficient_for_ranking',
   matched_hour_coverage_percent:round(paired.length/24*100),
   source_attempts:attempts,source_latency_ms:latency_ms,source_fetched_utc:fetched_utc,
   temp_statistics_c:stats('temp_error_c'),gust_statistics_kmh:stats('gust_error_kmh'),
   rainfall_verification:rainfall,
   comparisons:paired.slice(0,48),
   notes:[
     'This is a genuine archived initialisation of the specified model, not an operational current blend.',
     'Point model grid and point station may differ in altitude and representativeness.',
     'Gust forecasts are grid-cell environmental gusts, not individual thunderstorm gust predictions.',
     'This compares recent station observations only; no historical data is invented.',
     'Rainfall error is provided only when a full 9am-to-hour model accumulation and matching BOM cumulative measurement both exist.',
     'Model run initialization precedes operational availability by several hours; verify timing when comparing what forecasters could have known.'
   ],
   source:'Open-Meteo Single Runs archived model + BOM automatic station observations'
  };
 }catch(e){
   return {status:'archive_unavailable',checked_utc,model,station,model_run_initialization_utc:run_utc+'Z',
     error:String(e.message||e).slice(0,200),note:'Do not treat missing forecast/observation pairs as zero error.'};
 }
}
