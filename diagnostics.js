import { resilientJson } from './resilience.js';
// Extra storm ingredients from the free Open-Meteo non-commercial forecast API.
// Values describe numerical environments; no calculated severe-weather warning or hail-size probability.
export const REGIONS=Object.freeze({
 toowoomba:{name:'Toowoomba / Darling Downs',latitude:-27.56056,longitude:151.95386},
 brisbane:{name:'Brisbane',latitude:-27.47,longitude:153.03},
 mooloolah:{name:'Mooloolah Valley / Sunshine Coast',latitude:-26.76551,longitude:152.95871},
 kingaroy:{name:'Kingaroy / South Burnett',latitude:-26.54,longitude:151.84},
 warwick:{name:'Warwick / Southern Downs',latitude:-28.21,longitude:152.10}
});
export const FORECAST_MODELS=Object.freeze({
 ecmwf_ifs025:'ECMWF IFS 0.25°',
 ncep_gfs_seamless:'NOAA GFS Seamless',
 dwd_icon_global:'DWD ICON Global'
});
// Smaller deterministic requests reduce latency and upstream timeouts. Extended
// shear is optional; missing pressure-level fields remain null, never zero.
const FIELDS=[
 'temperature_2m','dew_point_2m','precipitation','cape','wind_gusts_10m',
 'wind_speed_10m','wind_direction_10m',
 'wind_speed_850hPa','wind_direction_850hPa','wind_speed_500hPa','wind_direction_500hPa'
];
const ENSEMBLE_MODELS=Object.freeze({
 ecmwf_ifs025:'ecmwf_ifs025_ensemble',
 ncep_gfs_seamless:'ncep_gefs_seamless',
 dwd_icon_global:'icon_global_eps'
});
const ENSEMBLE_FIELDS=['temperature_2m','dew_point_2m','precipitation','cape','wind_gusts_10m'];

const numeric=x=>x!==null&&x!==undefined&&Number.isFinite(Number(x))?Number(x):null;
const round=(x,n=1)=>x===null?null:Number(x.toFixed(n));
function vector(speed,dir){
 if(speed===null||dir===null)return null;
 const rad=dir*Math.PI/180;
 return {u:-speed*Math.sin(rad),v:-speed*Math.cos(rad)};
}
function shear(speedA,dirA,speedB,dirB){
 const a=vector(numeric(speedA),numeric(dirA));
 const b=vector(numeric(speedB),numeric(dirB));
 return a&&b?round(Math.hypot(b.u-a.u,b.v-a.v)):null;
}
export function dateAest(){
 return new Date(Date.now()+10*3600*1000).toISOString().slice(0,10);
}
function dateDelta(a,b){
 return Math.round((Date.parse(a+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))/86400000);
}
export function decodeHourly(json,targetDay){
 const h=json?.hourly||{},times=h.time;
 if(!Array.isArray(times))throw new Error('Hourly timestamp array unavailable');
 const out=[];
 for(let i=0;i<times.length;i++){
  const time=times[i];
  if(!String(time).startsWith(targetDay+'T'))continue;
  const hh=Number(time.slice(11,13));
  if(!Number.isInteger(hh)||hh<11||hh>20)continue;
  const value=k=>numeric(h[k]?.[i]);
  out.push({
    time_aest:time,
    temp_c:value('temperature_2m'),dew_point_c:value('dew_point_2m'),
    precipitation_mm:value('precipitation'),cape_jkg:value('cape'),lifted_index_c:value('lifted_index'),
    cin_jkg:value('convective_inhibition'),freezing_level_m_asl:value('freezing_level_height'),
    environmental_gust_kmh:value('wind_gusts_10m'),
    shear_850_to_500hpa_kmh:shear(value('wind_speed_850hPa'),value('wind_direction_850hPa'),value('wind_speed_500hPa'),value('wind_direction_500hPa')),
    shear_10m_to_500hpa_kmh_approx:shear(value('wind_speed_10m'),value('wind_direction_10m'),value('wind_speed_500hPa'),value('wind_direction_500hPa'))
  });
 }
 if(!out.length)throw new Error('No hourly data for requested local day');
 return out;
}
function summarise(place,model,data,targetDay,sourceKind,meta={}){
 const rows=decodeHourly(data,targetDay);
 const vals=k=>rows.map(r=>r[k]).filter(x=>x!==null);
 const max=k=>vals(k).length?Math.max(...vals(k)):null;
 const total=vals('precipitation_mm').length?round(vals('precipitation_mm').reduce((a,b)=>a+b,0)):null;
 const missing=Object.entries({
   CAPE:max('cape_jkg'),CIN:max('cin_jkg'),lifted_index:max('lifted_index_c'),
   freezing_level:max('freezing_level_m_asl'),deep_layer_shear:max('shear_10m_to_500hpa_kmh_approx')
 }).filter(([,v])=>v===null).map(([k])=>k);
 const isFallback=sourceKind==='ensemble_median_fallback';
 return {
   model,model_label:FORECAST_MODELS[model]+(isFallback?' — ensemble median (fallback)':''),
   status:'ok',source_kind:sourceKind,source_model:isFallback?ENSEMBLE_MODELS[model]:model,
   ensemble_member_count:isFallback?meta.member_count:null,
   source_note:isFallback?
      'This is the median of ensemble members, not the missing deterministic model run. Not a severe-storm probability.'+
      (model==='dwd_icon_global'?'':' This ensemble runs in 3-hour steps: each hourly rain value is an equal share of a 3-hour total, so totals add up correctly but timing is only to the nearest 3 hours.'):
      'Deterministic grid forecast, not observed weather or a storm warning.',
   grid:{latitude:data.latitude,longitude:data.longitude},max_cape_jkg:max('cape_jkg'),
   max_shear_850_to_500hpa_kmh:max('shear_850_to_500hpa_kmh'),
   max_approx_10m_to_500hpa_shear_kmh:max('shear_10m_to_500hpa_kmh_approx'),
   peak_environmental_gust_kmh:max('environmental_gust_kmh'),
   afternoon_precipitation_mm:total,
   missing_variables:missing,source_attempts:meta.attempts||1,
   source_latency_ms:meta.latency_ms??null,fetched_utc:meta.fetched_utc||new Date().toISOString(),hourly:rows
 };
}
function median(values){
 const ordered=values.filter(Number.isFinite).sort((a,b)=>a-b);
 if(!ordered.length)return null;
 const mid=Math.floor(ordered.length/2);
 return round(ordered.length%2?ordered[mid]:(ordered[mid-1]+ordered[mid])/2);
}
async function openEnsembleMedian(place,model,targetDay){
 const url=new URL('https://ensemble-api.open-meteo.com/v1/ensemble');
 const params={latitude:String(place.latitude),longitude:String(place.longitude),timezone:'Australia/Brisbane',
   forecast_days:String(Math.max(1,dateDelta(targetDay,dateAest())+1)),
   models:ENSEMBLE_MODELS[model],hourly:ENSEMBLE_FIELDS.join(','),wind_speed_unit:'kmh'};
 for(const [k,v]of Object.entries(params))url.searchParams.set(k,v);
 const {data,...meta}=await resilientJson(url.toString(),{
   timeoutMs:10500,retries:0,cacheTtl:900,maxBytes:2100000
 });
 if(data?.error)throw new Error('Ensemble API: '+String(data.reason||'API error').slice(0,110));
 const h=data?.hourly;
 if(!Array.isArray(h?.time)||!h.time.length)throw new Error('Missing ensemble timestamps');
 const memberKeys=Object.keys(h).filter(k=>/^precipitation_member\d+$/.test(k)&&Array.isArray(h[k]));
 if(memberKeys.length<5)throw new Error('Fewer than five valid ensemble members');
 const hourly={time:h.time};
 for(const field of ENSEMBLE_FIELDS){
  const keys=Object.keys(h).filter(k=>new RegExp('^'+field+'_member\\d+$').test(k)&&Array.isArray(h[k]));
  hourly[field]=h.time.map((_,i)=>median(keys.map(k=>numeric(h[k][i]))));
 }
 return summarise(place,model,{...data,hourly},targetDay,'ensemble_median_fallback',
    {...meta,member_count:memberKeys.length});
}
async function openMeteoModel(place,model,targetDay){
 const url=new URL('https://api.open-meteo.com/v1/forecast');
 const params={latitude:String(place.latitude),longitude:String(place.longitude),
   timezone:'Australia/Brisbane',forecast_days:String(Math.max(1,dateDelta(targetDay,dateAest())+1)),
   models:model,hourly:FIELDS.join(','),wind_speed_unit:'kmh'};
 for(const [key,value]of Object.entries(params))url.searchParams.set(key,value);
 try{
  const {data,...meta}=await resilientJson(url.toString(),{
    timeoutMs:7000,retries:0,cacheTtl:900,maxBytes:1400000
  });
  if(data?.error)throw new Error('Open-Meteo: '+String(data.reason||'API error').slice(0,120));
  return summarise(place,model,data,targetDay,'deterministic',meta);
 }catch(primaryError){
  try{
   return await openEnsembleMedian(place,model,targetDay);
  }catch(secondaryError){
   const e=new Error('Deterministic unavailable: '+String(primaryError.message||primaryError).slice(0,65)
     +'; ensemble fallback unavailable: '+String(secondaryError.message||secondaryError).slice(0,65));
   throw e;
  }
 }
}

export async function stormDiagnostics({area='toowoomba',date=null,model='all'}={}){
 const checked_utc=new Date().toISOString(), place=REGIONS[area];
 if(!place)return {status:'invalid_area',valid_areas:Object.keys(REGIONS)};
 const day=date||dateAest(),delta=dateDelta(day,dateAest());
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(delta)||delta<0||delta>2)
   return {status:'invalid_date',note:'Choose today, tomorrow or the following day in Australia/Brisbane.'};
 if(model!=='all'&&!Object.hasOwn(FORECAST_MODELS,model))return {status:'invalid_model',models:Object.keys(FORECAST_MODELS)};
 const chosen=model==='all'?Object.keys(FORECAST_MODELS):[model];
 const results=await Promise.all(chosen.map(async name=>{
  try{return await openMeteoModel(place,name,day);}catch(e){return {model:name,status:'unavailable',reason:String(e.message||e).slice(0,180)};}
 }));
 return {
  status:results.every(x=>x.status==='ok'&&x.source_kind==='deterministic')?'ok':results.some(x=>x.status==='ok')?'partial':'unavailable',
  deterministic_count:results.filter(x=>x.status==='ok'&&x.source_kind==='deterministic').length,
  fallback_ensemble_count:results.filter(x=>x.status==='ok'&&x.source_kind==='ensemble_median_fallback').length,
  checked_utc,location:place.name,target_day_aest:day,time_window_aest:'11:00–20:00',
  source:'Open-Meteo public non-commercial forecast API',models:results,
  guidance:[
    'Model output is NOT an official warning or a thunderstorm probability.',
    'CAPE indicates instability only; initiation requires lift and sufficient moisture, and storm organisation also depends on shear.',
    '10 m to 500 hPa and 850–500 hPa vector differences are proxy shear measures, NOT standard observed 0–6 km bulk shear.',
    'Missing CIN, freezing-level or lifted-index values are reported as unavailable, not zero.',
    '10 m gust forecast is environmental, not a prediction of gusts beneath thunderstorms.',
    'The public API gives latest available forecast, but this endpoint does not report each model initialization time.',
    'Ensemble-median fallbacks are labelled separately and MUST NOT be treated as a deterministic ECMWF/GFS/ICON run.',
    'Model hourly precipitation represents a grid cell and may miss intense local storm rainfall.'
  ],
  fallback_official_forecast:'https://www.bom.gov.au/places/qld/toowoomba/forecast/',
  source_status_note:results.every(x=>x.status==='ok'&&x.source_kind==='deterministic')?
    'All deterministic models returned data':results.some(x=>x.status==='ok')?
    'DEGRADED: some deterministic forecasts were unavailable. Available ensemble medians are clearly labelled as fallback, not equivalent models.':
    'Forecast and ensemble sources unavailable. Do not treat missing data as agreement or an all-clear.',
  attribution:'Weather data © Open-Meteo.com, CC BY 4.0; inputs ECMWF/NOAA/DWD per model.'
 };
}
