// Severe Weather Intelligence: experimental thunderstorm-environment assessment.
// Regional, multi-model, valid-time aligned. Official BOM warnings always take precedence.
import { samplingFor, coverageOf } from './places.js';
import { backtestContext } from './backtest-context.js';
import { resilientJson } from './resilience.js';
import { radarFrames } from './feeds.js';
import { warningRelevance, LOCAL_RELEVANCE, POSSIBLE_RELEVANCE } from './localwarnings.js';
import { stationObservations } from './observations.js';
import { bomForecast } from './bomforecast.js';
import {
 THRESHOLDS,BOM_SEVERE_CRITERIA,LEVELS,INSUFFICIENT,levelLabel,HAZARDS,num,round,
 pointHours,persistentLevel,timedPeaks,baselineRule,alignedConsensus,levelsOver,maxLevel,blockOf,blockLabel,combineModels,modelSpread,runAge,confidence,aestHour,aestDate
} from './severe-core.js';

export const SEVERE_VERSION='1.0.0-experimental';

// Sampling points: town coordinates from the Open-Meteo geocoding service (GeoNames), checked
// 15 Nov 2026. Roughly 30–80 km apart, coarser than ECMWF's ~25 km grid so neighbours differ.
const P=(id,name,sector,latitude,longitude)=>({id,name,sector,latitude,longitude});
export const SAMPLING=Object.freeze({
 toowoomba:{label:'Toowoomba & Darling Downs',warning_area:'toowoomba',bom_area:'toowoomba',
  stations:['toowoomba','oakey','dalby','warwick','gatton'],points:[
  P('toowoomba','Toowoomba','centre',-27.56056,151.95386),
  P('dalby','Dalby','west · Darling Downs',-27.18169,151.26205),
  P('millmerran','Millmerran','south-west',-27.87913,151.27058),
  P('warwick','Warwick','south · Southern Downs',-28.21901,152.03438),
  P('gatton','Gatton','east · Lockyer Valley',-27.55873,152.27618),
  P('ipswich','Ipswich','east · towards Brisbane',-27.62343,152.76067)]},
 warwick:{label:'Warwick & Southern Downs',warning_area:'warwick',bom_area:'warwick',
  stations:['warwick','toowoomba','oakey'],points:[
  P('warwick','Warwick','centre',-28.21901,152.03438),
  P('inglewood','Inglewood','west',-28.41592,151.08066),
  P('stanthorpe','Stanthorpe','south · Granite Belt',-28.65425,151.93388),
  P('killarney','Killarney','east · ranges',-28.33268,152.29424),
  P('toowoomba','Toowoomba','north',-27.56056,151.95386)]},
 brisbane:{label:'Brisbane & surrounds',warning_area:'brisbane',bom_area:'brisbane',
  stations:['brisbane','gatton','sunshine'],points:[
  P('brisbane','Brisbane','centre',-27.47,153.03),
  P('ipswich','Ipswich','west',-27.62343,152.76067),
  P('gatton','Gatton','far west · Lockyer Valley',-27.55873,152.27618),
  P('beaudesert','Beaudesert','south · Scenic Rim',-27.98691,152.99657),
  P('caboolture','Caboolture','north',-27.08465,152.9511)]},
 mooloolah:{label:'Sunshine Coast hinterland',warning_area:'sunshine',bom_area:'mooloolah',
  stations:['sunshine','kingaroy','brisbane'],points:[
  P('mooloolah','Mooloolah Valley','centre',-26.76551,152.95871),
  P('nambour','Nambour','north',-26.62613,152.95941),
  P('gympie','Gympie','north-west',-26.18979,152.665),
  P('esk','Esk','west · Brisbane Valley',-27.23895,152.42223),
  P('caboolture','Caboolture','south',-27.08465,152.9511)]},
 kingaroy:{label:'Kingaroy & South Burnett',warning_area:'kingaroy',bom_area:'kingaroy',
  stations:['kingaroy','dalby','oakey'],points:[
  P('kingaroy','Kingaroy','centre',-26.54,151.84),
  P('murgon','Murgon','north',-26.2417,151.94048),
  P('nanango','Nanango','south-east',-26.67157,152.0021),
  P('jandowae','Jandowae','south-west',-26.78411,151.1124),
  P('crowsnest','Crows Nest','south',-27.25993,152.05164)]}
});

const MODELS=Object.freeze({
 ecmwf_ifs025:{label:'ECMWF IFS 0.25°',meta:'ecmwf_ifs025',ensemble:'ecmwf_ifs025_ensemble'},
 ncep_gfs_seamless:{label:'NOAA GFS',meta:'ncep_gfs025',ensemble:'ncep_gefs_seamless'},
 // ICON EPS carries no CAPE or pressure-level fields (audited 15 Nov 2026), so no fallback for ICON.
 dwd_icon_global:{label:'DWD ICON Global',meta:'dwd_icon',ensemble:null},
 // UK Met Office global 10 km (Phase 8): has CAPE, CIN, gusts and pressure levels; no lifted index, freezing
 // level or TCWV (the freezing level is then interpolated from pressure levels). Backtest 2024–26: adding it
 // raised CSI for ≥ Elevated from 0.381 to 0.5 (docs/BACKTEST.md). No ensemble fallback.
 ukmo_global_deterministic_10km:{label:'UK Met Office Global 10 km',meta:'ukmo_global_deterministic_10km',ensemble:null}
});
export const SEVERE_MODELS=Object.freeze(Object.keys(MODELS));
const SURFACE=['temperature_2m','dew_point_2m','precipitation','cape','convective_inhibition','lifted_index',
 'freezing_level_height','wind_speed_10m','wind_direction_10m','wind_gusts_10m','total_column_integrated_water_vapour'];
const PRESSURE=[
 ...[850,700,600,500].map(p=>'temperature_'+p+'hPa'),'dew_point_850hPa','dew_point_700hPa',
 ...[850,700,600,500,400].map(p=>'geopotential_height_'+p+'hPa'),
 ...[850,700,500,400,300].flatMap(p=>['wind_speed_'+p+'hPa','wind_direction_'+p+'hPa']),
 'vertical_velocity_700hPa','vertical_velocity_500hPa'];
export const FIELDS=[...SURFACE,...PRESSURE];
// The ensemble API returns every member, so fallbacks ask for the centre point and core fields only.
const FALLBACK_FIELDS=['temperature_2m','dew_point_2m','precipitation','cape','convective_inhibition','lifted_index',
 'freezing_level_height','wind_speed_10m','wind_direction_10m','temperature_700hPa','temperature_500hPa',
 'geopotential_height_700hPa','geopotential_height_500hPa','wind_speed_500hPa','wind_direction_500hPa',
 'wind_speed_850hPa','wind_direction_850hPa','wind_speed_700hPa','wind_direction_700hPa','wind_speed_300hPa','wind_direction_300hPa'];
const CORE=['cape','wind_speed_500hPa','temperature_2m','dew_point_2m'];

const memo=new Map();
const addH=(t,h)=>new Date(Date.parse(t+':00Z')+h*3600000).toISOString().slice(0,16);
const msg=e=>String(e?.message||e).slice(0,160);

async function fetchDeterministic(model,points){
 const url=new URL('https://api.open-meteo.com/v1/forecast');
 const q={latitude:points.map(p=>p.latitude).join(','),longitude:points.map(p=>p.longitude).join(','),
  timezone:'Australia/Brisbane',forecast_days:'3',models:model,hourly:FIELDS.join(','),wind_speed_unit:'kmh'};
 for(const [k,x]of Object.entries(q))url.searchParams.set(k,x);
 const r=await resilientJson(url.toString(),{timeoutMs:7000,retries:0,cacheTtl:1800,maxBytes:2500000,skipIfSlow:true,markSlowOnTimeout:true});
 if(r.data?.error)throw new Error('Open-Meteo: '+String(r.data.reason||'error').slice(0,100));
 const list=Array.isArray(r.data)?r.data:[r.data];
 if(list.length!==points.length)throw new Error('Expected '+points.length+' locations, got '+list.length);
 return {list,meta:r};
}
// Ensemble control run (the unperturbed member), centre point only. Not a deterministic run.
async function fetchFallback(model,point){
 const ens=MODELS[model].ensemble;
 if(!ens)throw new Error('No ensemble fallback carries the storm fields for this model');
 const url=new URL('https://ensemble-api.open-meteo.com/v1/ensemble');
 const q={latitude:String(point.latitude),longitude:String(point.longitude),timezone:'Australia/Brisbane',
  forecast_days:'3',models:ens,hourly:FALLBACK_FIELDS.join(','),wind_speed_unit:'kmh'};
 for(const [k,x]of Object.entries(q))url.searchParams.set(k,x);
 const r=await resilientJson(url.toString(),{timeoutMs:8000,retries:0,cacheTtl:1800,maxBytes:3500000});
 if(r.data?.error)throw new Error('Ensemble: '+String(r.data.reason||'error').slice(0,100));
 const d=Array.isArray(r.data)?r.data[0]:r.data;
 const hourly={time:d?.hourly?.time};
 for(const f of FALLBACK_FIELDS)hourly[f]=d?.hourly?.[f]||null; // un-suffixed keys = control member
 if(!Array.isArray(hourly.time)||!hourly.cape)throw new Error('Ensemble control run missing');
 return {list:[{...d,hourly}],meta:r,ensemble_model:ens};
}
const ENSEMBLE_META={ecmwf_ifs025_ensemble:'ecmwf_ifs025_ensemble',ncep_gefs_seamless:'ncep_gefs025'};
// Model run time from Open-Meteo's published metadata; the S3 mirror is used when the API host fails.
export async function runInfo(model,nowMs,ensembleModel=null){
 const name=ensembleModel?ENSEMBLE_META[ensembleModel]:MODELS[model].meta;
 const errors=[];
 for(const host of ['https://api.open-meteo.com','https://openmeteo.s3.amazonaws.com']){
  try{
   const r=await resilientJson(host+'/data/'+name+'/static/meta.json',{timeoutMs:3000,retries:0,cacheTtl:900,maxBytes:400000});
   if(num(r.data?.last_run_initialisation_time)===null)throw new Error('run time missing');
   return {...runAge(r.data.last_run_initialisation_time,nowMs),
    available_utc:num(r.data?.last_run_availability_time)?new Date(r.data.last_run_availability_time*1000).toISOString():null,
    run_source:name+(model==='ncep_gfs_seamless'&&!ensembleModel?' (GFS 0.25° run time; the seamless blend may include other GFS grids)':'')};
  }catch(e){errors.push(msg(e));}
 }
 return {run_init_utc:null,age_hours:null,stale:null,run_error:errors.join(' | ').slice(0,200)};
}
function coverage(hourly,fields,fromAest,toAest){
 const idx=(hourly?.time||[]).map((t,i)=>t>=fromAest&&t<toAest?i:-1).filter(i=>i>=0);
 const out={};
 for(const f of fields){
  const arr=hourly?.[f];
  const n=Array.isArray(arr)?idx.filter(i=>num(arr[i])!==null).length:0;
  out[f]=n===0?'unavailable':n===idx.length?'complete':'partial ('+n+'/'+idx.length+' h)';
 }
 return out;
}
// Values at one aligned model hour and grid point, with type labels.
function alignedEvidence(r,source){
 const t=(value,type,unit,method)=>({value,type:value===null||value===undefined?'unavailable':type,unit,...(method?{method}:{})});
 const d=source==='deterministic'?'direct':'direct (ensemble control)';
 return {
  valid_time_aest:r.time_aest,
  cape:t(r.cape_jkg,d,'J/kg'),
  cin:t(r.cin_jkg,d,'J/kg','signed as supplied by the provider; cap strength uses the magnitude'),
  lifted_index:t(r.lifted_index_c,d,'°C'),
  temperature:t(r.temp_c,d,'°C'),dew_point:t(r.dew_point_c,d,'°C'),dew_point_850hpa:t(r.dew_point_850_c,d,'°C'),
  precipitable_water:t(r.pw_mm,d,'mm'),
  lapse_rate_700_500:t(r.lapse_700_500,'calculated','°C/km','(T700 − T500) ÷ (Z500 − Z700)'),
  bulk_shear_0_6km:t(r.shear_0_6km_kmh,'calculated','km/h','10 m wind vs wind interpolated to 6 km above ground between bracketing pressure levels (geopotential height); coarse vertical resolution'),
  wind_difference_10m_500hpa:t(r.shear_10m_500hpa_kmh,'approximation','km/h','10 m to 500 hPa vector difference; NOT 0–6 km shear'),
  low_level_shear:t(r.shear_low_kmh,'approximation','km/h','10 m to 850 hPa vector difference over '+(r.shear_low_depth_km??'?')+' km above ground'),
  freezing_level_agl:t(r.fzl_agl_m,r.fzl_type==='direct'?d:'calculated','m',r.fzl_type==='calculated'?'0 °C height interpolated between 850–500 hPa, minus ground height':'provider freezing level minus ground height'),
  cloud_base_estimate:t(r.lcl_m,'estimated','m above ground','≈125 m × (T − Td) (Espy)'),
  mean_wind_850_300:t(r.mean_wind,'estimated','km/h / from°','mean of 850, 700, 500, 300 hPa winds; storms often move near this, deviant storms do not'),
  wind_700hpa:t(r.wind_700_kmh,d,'km/h'),wind_300hpa:t(r.wind_300_kmh,d,'km/h'),
  vertical_velocity_700hpa:t(r.vv700_ms,d,'m/s','provider vertical velocity; positive = upward (checked against model rain, 15 Nov 2026)'),
  model_rain:t(r.precip_mm,d,'mm/h','grid-cell rain, not a storm rain rate')
 };
}
function analyseModel(model,fetched,points,fromAest,toAest,sourceKind){
 const perPoint=fetched.list.map((loc,k)=>{
  const point=points[k];
  const rows=pointHours(loc.hourly,loc.elevation,fromAest,toAest);
  const levels=Object.fromEntries(HAZARDS.map(h=>[h,persistentLevel(rows.map(r=>r.hazards[h]))]));
  const blocks={};
  for(const r of rows)(blocks[blockOf(r.time_aest)]??=[]).push(r);
  const blockLevels=Object.fromEntries(Object.entries(blocks).map(([b,rs])=>
   [b,Object.fromEntries(HAZARDS.map(h=>[h,persistentLevel(rs.map(r=>r.hazards[h]))]))]));
  return {point,elevation_m:num(loc.elevation),grid:{latitude:loc.latitude,longitude:loc.longitude},rows,levels,blockLevels};
 });
 const centre=perPoint[0];
 const shearSources=new Set(centre.rows.map(r=>r.ingredients.shear_source).filter(Boolean));
 return {model,label:MODELS[model].label,status:'ok',source_kind:sourceKind,perPoint,
  coverage:coverage(centre?fetched.list[0].hourly:null,sourceKind==='deterministic'?FIELDS:FALLBACK_FIELDS,fromAest,toAest),
  shear_basis:[...shearSources],fetched_utc:fetched.meta.fetched_utc,latency_ms:fetched.meta.latency_ms};
}
function trend(rows,key,hours){
 const a=rows[0]?.[key],b=rows[Math.min(rows.length-1,hours)]?.[key];
 return a===null||b===null||a===undefined||b===undefined?null:round(b-a,1);
}
const HAZARD_TEXT={hail:'large hail (2 cm or larger)',wind:'damaging wind gusts (90 km/h or stronger)',rain:'heavy rain that could cause flash flooding'};
function simpleText(final,where,period,conf,official){
 const dev=final.development,org=final.organised;
 let what;
 if(dev===null)what='There is not enough model information to judge the storm environment. Check BOM forecasts and warnings.';
 else if(dev===0)what='The forecast environment gives little support for thunderstorms.';
 else if(dev===1)what='A few storm ingredients are present, but storms may not form.';
 else if(org!==null&&org>=2)what='The environment could support thunderstorms, and some could become severe.';
 else what='The environment could support thunderstorms. Organised severe storms are less supported.';
 const hazards=['hail','wind','rain'].filter(h=>final[h]!==null&&final[h]>=2).map(h=>HAZARD_TEXT[h]);
 return {what_could_happen:what,
  main_hazards:hazards.length?'If storms form, the environment supports: '+hazards.join('; ')+'.':'No hazard stands out above "some supportive ingredients".',
  period_that_matters:period?period.label:null,
  where:where,confidence:conf.label,
  official_warnings:official,
  reminder:'Experimental guidance from model ingredients, not a forecast that storms will occur. Follow BOM warnings.'};
}
// Warning type from the BOM title and summary. Any warning screened to the area is shown, not only
// thunderstorm warnings: a Severe Weather Warning for damaging winds or flash flooding matters too.
export function warningType(w){
 const t=(w.title+' '+(w.summary||'')).toLowerCase().replace(/\s+/g,' ');
 if(/severe thunderstorm/.test(t))return 'severe_thunderstorm';
 if(/thunderstorm/.test(t))return 'thunderstorm';
 if(/severe weather|damaging wind|destructive wind|heavy rain|intense rain|flash flood/.test(t))return 'severe_weather';
 if(/flood/.test(t))return 'flood';
 if(/fire/.test(t))return 'fire';
 return 'other';
}
const inactive=w=>/final|cancel|test|past_stated_expiry/i.test(w.validity||'');
async function officialWarnings(area){
 try{
  const r=await warningRelevance(area);
  if(r.feed_ok===false)return {status:r.status,feed_ok:false,checked_utc:r.checked_utc,local_warnings:[],possible_regional_warnings:[],
   possible_local_thunderstorm_warnings:[],text:'Warning feeds could not be checked. Check BOM directly.',official_page:'https://www.bom.gov.au/qld/warnings/'};
  const live=(r.warnings||[]).filter(w=>w.active);
  const view=w=>({title:w.title,type:warningType(w),relevance:w.relevance,relevance_basis:w.relevance_basis,
   issued_utc:w.issued_utc||null,expires:w.expires||null,url:w.url,validity:w.validity,source:w.source});
  const local=live.filter(w=>LOCAL_RELEVANCE.includes(w.relevance));
  const regional=live.filter(w=>POSSIBLE_RELEVANCE.includes(w.relevance));
  const stormy=w=>['severe_thunderstorm','thunderstorm','severe_weather'].includes(warningType(w));
  return {status:r.status,feed_ok:true,checked_utc:r.checked_utc,
   local_warnings:local.map(view),possible_regional_warnings:regional.map(view),
   // Kept for older app versions: only warnings that name or contain the place.
   possible_local_thunderstorm_warnings:local.filter(stormy).map(view),
   text:local.some(stormy)?'A BOM warning covers or names this place. It takes precedence over this assessment.':
    local.length?'A BOM warning covers or names this place. Check it first.':
    regional.length?'Possible regional BOM warning nearby; its exact area is not verified for this place.':'No active BOM warning matched this area in the feed.',
   coverage_note:'Official polygons are used when the feed supplies them; otherwise the warning text. Open the BOM warning to confirm the area and current status.',
   official_page:'https://www.bom.gov.au/qld/warnings/'};
 }catch(e){return {status:'unavailable',feed_ok:false,error:msg(e),text:'Warning feeds could not be checked. Check BOM directly.',official_page:'https://www.bom.gov.au/qld/warnings/'};}
}
async function observationsFor(cfg,models,nowMs){
 const hour=aestHour(nowMs);
 const res=await Promise.all(cfg.stations.map(s=>stationObservations(s,8).catch(e=>({status:'unavailable',station:s,errors:[msg(e)]}))));
 return res.map(o=>{
  if(o.status!=='ok')return {station:o.station,label:o.station_label||o.station,status:o.status};
  const L=o.latest,loc=o.station_location;
  // Nearest sampled point and the model value for the current hour, to show model moisture bias.
  const near=cfg.points.map((p,k)=>({k,d:Math.hypot(p.latitude-loc.latitude,p.longitude-loc.longitude)})).sort((a,b)=>a.d-b.d)[0];
  const comparisons=models.filter(m=>m.status==='ok'&&m.perPoint[near.k]).map(m=>{
   const r=m.perPoint[near.k].rows.find(x=>x.time_aest===hour);
   return r?{model:m.model,model_dew_point_c:r.dew_point_c,model_temp_c:r.temp_c,
    dew_point_obs_minus_model_c:L.dew_point_c!==null&&r.dew_point_c!==null?round(L.dew_point_c-r.dew_point_c):null}:null;
  }).filter(Boolean);
  const gusts=(o.history||[]).map(h=>h.gust_kmh).filter(x=>x!==null);
  return {station:o.station,label:o.station_label,status:'ok',type:'observed',observed_utc:o.observed_utc,
   age_minutes:o.observation_age_minutes,temperature_c:L.temperature_c,dew_point_c:L.dew_point_c,
   wind:L.wind_direction+' '+(L.wind_kmh??'?')+' km/h',gust_kmh:L.gust_kmh,
   max_recent_gust_kmh:gusts.length?Math.max(...gusts):null,rain_since_9am_mm:L.rain_since_9am_mm,
   compared_with:cfg.points[near.k].name,model_comparison:comparisons};
 });
}
export async function severeAssessment({area='toowoomba',nowMs=Date.now(),useCache=true}={}){
 const cfg=SAMPLING[area]??samplingFor(area);
 if(!cfg)return {status:'invalid_area',valid_areas:Object.keys(SAMPLING),note:'Any Queensland BOM forecast town is also accepted as q:<town id>.'};
 const key=area+':'+Math.floor(nowMs/600000);
 if(useCache&&memo.has(key))return memo.get(key);
 const checked_utc=new Date(nowMs).toISOString();
 const fromAest=aestHour(nowMs),toAest=aestHour(nowMs+48*3600000);
 // Run-time lookups start now, alongside the model requests, for both the deterministic run and its
 // ensemble fallback, so a fallback adds no extra wait.
 const detRunsP=Promise.all(Object.keys(MODELS).map(m=>runInfo(m,nowMs)));
 const ensRunsP=Promise.all(Object.keys(MODELS).map(m=>MODELS[m].ensemble?runInfo(m,nowMs,MODELS[m].ensemble):Promise.resolve({run_init_utc:null,age_hours:null,stale:null})));
 const [modelResults,warn,radar,bom]=await Promise.all([
  Promise.all(Object.keys(MODELS).map(async model=>{
   try{return analyseModel(model,await fetchDeterministic(model,cfg.points),cfg.points,fromAest,toAest,'deterministic');}
   catch(primary){
    try{const f=await fetchFallback(model,cfg.points[0]);
     const a=analyseModel(model,f,[cfg.points[0]],fromAest,toAest,'ensemble_control_fallback');
     return {...a,label:MODELS[model].label+' — ensemble control run (fallback)',ensemble_model:f.ensemble_model,
      fallback_reason:msg(primary),fallback_note:'Control member of '+f.ensemble_model+', centre point only. Not the deterministic run; some steps are 3-hourly.'};
    }catch(secondary){return {model,label:MODELS[model].label,status:'unavailable',reason:'Deterministic: '+msg(primary)+'; fallback: '+msg(secondary)};}
   }
  })),
  officialWarnings(cfg.warning_area),
  radarFrames().catch(e=>({status:'unavailable',error:msg(e)})),
  bomForecast({area:cfg.bom_area}).catch(e=>({status:'unavailable',reason:msg(e)}))
 ]);
 const [detRuns,ensRuns]=await Promise.all([detRunsP,ensRunsP]);
 const runs=modelResults.map((m,i)=>m.source_kind==='ensemble_control_fallback'?ensRuns[i]:detRuns[i]);
 modelResults.forEach((m,i)=>Object.assign(m,{run:runs[i]}));
 const ok=modelResults.filter(m=>m.status==='ok');
 const deterministic=ok.filter(m=>m.source_kind==='deterministic');
 const obs=await observationsFor(cfg,ok,nowMs);

 // Model agreement first, at the same point and valid hour; regional, block and daily classes follow.
 const cons=alignedConsensus(ok.map(m=>m.perPoint.map(p=>p.rows)));
 const pointLevels=cons.map(hours=>levelsOver(hours));
 const regionLevel=(m,h)=>maxLevel(m.perPoint.map(p=>p.levels[h])); // single-model view only
 const final={},centre={},perModel={};
 for(const h of HAZARDS){
  final[h]=maxLevel(pointLevels.map(p=>p[h]));
  centre[h]=pointLevels[0]?.[h]??null;
  perModel[h]=Object.fromEntries(ok.map(m=>[m.model,regionLevel(m,h)]));
 }
 const inRange=(from,to)=>x=>x.time_aest>=from&&x.time_aest<to;
 const blockKeys=[...new Set(cons.flatMap(hours=>hours.map(x=>blockOf(x.time_aest))))].sort();
 const blocks=blockKeys.map(b=>{
  const lv=Object.fromEntries(HAZARDS.map(h=>[h,maxLevel(cons.map(hours=>persistentLevel(hours.filter(x=>blockOf(x.time_aest)===b).map(x=>x.levels[h]))))]));
  const hoursAhead=round((Date.parse(b+':00+10:00')-nowMs)/3600000,0);
  // Supporting evidence: point-hours in the block at or above the block's development class (used to
  // choose between blocks of equal class; Phase 8 backtest, docs/BACKTEST.md).
  const top=lv.development??0;
  const support=top<1?0:cons.reduce((s2,hours)=>s2+hours.filter(x=>blockOf(x.time_aest)===b&&(x.levels.development??-1)>=top).length,0);
  return {block_start_aest:b,block_end_aest:addH(b,6),label:blockLabel(b),hours_ahead:Math.max(0,hoursAhead),
   horizon:hoursAhead<12?'0–12 h':'12–48 h',levels:lv,support,labels:Object.fromEntries(HAZARDS.map(h=>[h,levelLabel(lv[h])]))};
 });
 const rank=b=>[(b.levels.organised??-1),(b.levels.development??-1)];
 // The most important period: the highest-class block; among blocks of equal class, the one with the most
 // supporting evidence (backtest 2024–26: storms inside the chosen block on 55 of 91 days, mean miss 1.2 h,
 // versus 42 and 2.3 h when ties went to the earliest block). Other equal blocks are listed, not merged.
 const periodOf=list=>{
  const top=list.length?list.reduce((a,b)=>{const x=rank(a),y=rank(b);
   return y[0]>x[0]||(y[0]===x[0]&&y[1]>x[1])||(y[0]===x[0]&&y[1]===x[1]&&(b.support??0)>(a.support??0))?b:a;}):null;
  if(!top||(top.levels.development??0)<1)return null;
  const same=list.filter(b=>b!==top&&rank(b)[0]===rank(top)[0]&&rank(b)[1]===rank(top)[1]);
  return {...top,blocks_spanned:1,also_supportive:same.map(b=>b.label),tie_break:same.length?'most supporting evidence':null};
 };
 const period=periodOf(blocks);
 // One entry per local date in the window, each with explicit validity, so a daily forecast only
 // shows the assessment for hours that fall inside that day.
 const dates=[...new Set(cons.flatMap(hours=>hours.map(x=>x.time_aest.slice(0,10))))].sort();
 const daily=dates.map(d=>{
  const from=d+'T00:00'<fromAest?fromAest:d+'T00:00',to=addH(d+'T00:00',24)>toAest?toAest:addH(d+'T00:00',24);
  const keep=inRange(from,to);
  const lv=Object.fromEntries(HAZARDS.map(h=>[h,maxLevel(cons.map(hours=>levelsOver(hours,keep)[h]))]));
  const hours=new Set(cons.flatMap(hs=>hs.filter(keep).map(x=>x.time_aest))).size;
  const p=periodOf(blocks.filter(b=>b.block_start_aest.startsWith(d+'T')));
  const best=maxLevel(cons.map(hs=>{const l=levelsOver(hs,keep);return l.organised??l.development;}));
  const where=best!==null&&best>=1?cfg.points.filter((pt,k)=>{const l=cons[k]?levelsOver(cons[k],keep):null;return l&&(l.organised??l.development)===best;}).map(pt=>pt.name):[];
  return {date_aest:d,valid_from_aest:from,valid_to_aest:to,
   valid_from_utc:new Date(Date.parse(from+':00+10:00')).toISOString(),valid_to_utc:new Date(Date.parse(to+':00+10:00')).toISOString(),
   hours_covered:hours,complete_day:hours>=24,status:hours<3?'insufficient_hours':'ok',
   levels:hours<3?Object.fromEntries(HAZARDS.map(h=>[h,null])):lv,labels:Object.fromEntries(HAZARDS.map(h=>[h,levelLabel(hours<3?null:lv[h])])),
   main_period:p?{label:p.label,from_aest:p.block_start_aest,to_aest:p.block_end_aest,also_possible:p.also_supportive}:null,where,
   backtest:hours<3||area!=='toowoomba'?null:backtestContext(lv.development,d)};
 });

 // Geography: each sampled point's combined classes and its sector.
 const geography=cfg.points.map((p,k)=>{
  const lv=pointLevels[k]||Object.fromEntries(HAZARDS.map(h=>[h,null]));
  return {id:p.id,name:p.name,sector:p.sector,latitude:p.latitude,longitude:p.longitude,
   model_grids:Object.fromEntries(ok.filter(m=>m.perPoint[k]).map(m=>[m.model,m.perPoint[k].grid])),
   models_reporting:ok.filter(m=>m.perPoint[k]).length,levels:lv,labels:Object.fromEntries(HAZARDS.map(h=>[h,levelLabel(lv[h])]))};
 });
 const best=Math.max(...geography.map(g=>g.levels.organised??g.levels.development??-1));
 const whereList=best>=1?geography.filter(g=>(g.levels.organised??g.levels.development??-1)===best).map(g=>g.name+' ('+g.sector+')'):[];
 const others=geography.filter(g=>!whereList.includes(g.name+' ('+g.sector+')')).map(g=>g.name);
 const where=!whereList.length?null:!others.length?'Similar across the sampled area':
  whereList.length>geography.length/2?'Across most of the sampled area; less support near '+others.join(', '):
  'Most supportive near '+whereList.join(', ');

 // Valid-time aligned evidence: per model, the hour and point with the strongest support in the key period.
 const evidence=ok.map(m=>{
  let pick=null;
  for(const p of m.perPoint)for(const r of p.rows){
   if(period&&blockOf(r.time_aest)!==period.block_start_aest)continue;
   const s=[r.hazards.organised??-1,r.hazards.development??-1,r.cape_jkg??-1];
   if(!pick||s[0]>pick.s[0]||(s[0]===pick.s[0]&&(s[1]>pick.s[1]||(s[1]===pick.s[1]&&s[2]>pick.s[2]))))pick={s,r,p};
  }
  const c=m.perPoint[0].rows;
  return {model:m.model,label:m.label,source_kind:m.source_kind,run_init_utc:m.run?.run_init_utc||null,
   point:pick?pick.p.point.name:null,grid:pick?{...pick.p.grid,elevation_m:pick.p.elevation_m}:null,
   field_owner:m.source_kind==='deterministic'?m.label+' only — no field is taken from another model':m.ensemble_model+' control run only',
   aligned:pick?alignedEvidence(pick.r,m.source_kind):null,
   centre_timed_peaks:timedPeaks(c),
   forcing:{z500_change_24h_m:{value:trend(c,'z500_m',24),type:'calculated',note:'Falling 500 hPa heights suggest an approaching trough'},
    t500_change_24h_c:{value:trend(c,'t500_c',24),type:'calculated',note:'Mid-level cooling steepens lapse rates'}}};
 });

 const missingCore=[...new Set(deterministic.flatMap(m=>CORE.filter(f=>m.coverage[f]==='unavailable')))];
 const shearTrue=ok.some(m=>m.shear_basis.includes('0-6km'));
 const officialActive=(warn.possible_local_thunderstorm_warnings||[]).length>0;
 const recentGust=Math.max(0,...obs.map(o=>o.max_recent_gust_kmh??0));
 const phase=officialActive||recentGust>=90?'during_event':period&&period.hours_ahead<12?'0–12 h':'12–48 h';
 const conf=confidence({models:ok.length,deterministic:deterministic.length,
  fallbacks:ok.length-deterministic.length,spread:modelSpread(ok.map(m=>regionLevel(m,'organised'))),
  hoursAhead:period?period.hours_ahead:null,
  missingCore:[...missingCore,...(shearTrue?[]:['0–6 km shear (approximation used)'])],
  stale:ok.some(m=>m.run?.stale),runUnknown:ok.some(m=>!m.run?.run_init_utc),official:officialActive});
 const insufficient=!ok.length||final.development===null;
 const assessments=Object.fromEntries([['development','Thunderstorm development'],['organised','Organised severe thunderstorms'],
  ['hail','Large hail environment'],['wind','Damaging wind environment'],['rain','Heavy rain / flash flooding']].map(([h,name])=>
  [h,{name,level:final[h],label:levelLabel(final[h]),selected_place:levelLabel(centre[h]),by_model:Object.fromEntries(Object.entries(perModel[h]).map(([k,x])=>[k,levelLabel(x)])),
   models_agreeing:final[h]===null?0:ok.filter(m=>pointLevels.some((pl,k)=>pl[h]===final[h]&&(m.perPoint[k]?.levels[h]??-1)>=final[h])).length,
   basis:'Agreement at the same sampled town and hour; by_model shows each model on its own.'}]));
 const bomDays=(bom.days||[]).slice(0,3).map(d=>({date_aest:d.date_aest,precis:d.precis,storm_mentioned:d.storm_mentioned}));
 const result={
  status:insufficient?'insufficient_environmental_data':ok.length===SEVERE_MODELS.length&&deterministic.length===SEVERE_MODELS.length?'ok':'partial',
  version:SEVERE_VERSION,experimental:true,area,region:cfg.label,coverage:coverageOf(area),
  regional_verification:cfg.dynamic?{verified:false,text:'Not verified for this region. The rules and the backtest come from the Toowoomba area; storms out west and in the tropics often behave differently (higher cloud bases, dry downbursts, monsoon rain). Treat the classes as a guide to the ingredients only.'}:{verified:area==='toowoomba',text:area==='toowoomba'?'Backtested for this area (docs/BACKTEST.md).':'Same rules as Toowoomba; not separately backtested for this area.'},
  checked_utc,timezone:'Australia/Brisbane',
  window_aest:{from:fromAest,to:toAest},phase,
  official_warnings:warn,
  simple:simpleText(final,where,period,conf,warn.text),
  assessments,
  timing:{most_important_period:period?{label:period.label,block_start_aest:period.block_start_aest,blocks_spanned:period.blocks_spanned,horizon:period.horizon,hours_ahead:period.hours_ahead,
   also_possible:period.also_supportive,tie_break:period.tie_break}:null,
   blocks,uncertainty:period?'Six-hour blocks; models commonly misplace storm timing by several hours and location by tens of kilometres.':'No period stands out.'},
  daily,
  geography,
  confidence:conf,
  evidence,
  models:modelResults.map(m=>({model:m.model,label:m.label,status:m.status,source_kind:m.source_kind||null,
   ensemble_model:m.ensemble_model||null,run:m.run,fetched_utc:m.fetched_utc||null,latency_ms:m.latency_ms??null,
   points:m.perPoint?m.perPoint.length:0,shear_basis:m.shear_basis||[],field_coverage:m.coverage||null,
   reason:m.reason||m.fallback_reason||null,note:m.fallback_note||null})),
  observations:{type:'observed',stations:obs,note:'BOM automatic weather stations. Positive dew point difference = air moister than the model expected.'},
  radar:{status:radar.status,newest_frame_utc:radar.newest_frame_utc||null,frame_age_minutes:radar.newest_frame_age_minutes??null,
   storm_motion:{status:'unavailable',method:'Radar images are not analysed by this service, so no radar-derived storm track is given.',
    model_estimate:'See mean_wind_850_300 in the evidence: a model estimate of how storms might move, not an observed track.'},
   note:'Past radar frames only (RainViewer); not simulated or forecast radar.'},
  bom_forecast:{status:bom.status,issued_local:bom.issued_local||null,days:bomDays},
  baseline:{existing_app_rule:{today:baselineRule(ok,aestDate(nowMs)),tomorrow:baselineRule(ok,aestDate(nowMs+86400000)),
   rule:'Any model hour 11:00–20:00 at the centre with CAPE ≥ 1000 J/kg and rain ≥ 0.3 mm (limited signal only)'}},
  horizons:{
   '12–48 h':'Model environment: instability, moisture, shear, lapse rates, forcing, model agreement and regional differences.',
   '0–12 h':'Same, from the latest runs, plus current BOM station readings compared with the models.',
   during_event:'BOM warnings, station gusts and rain, and past radar frames. No automated storm tracking.'},
  method_notes:[
   'Each model is analysed on its own profile. Fields are never mixed between models; a field one model lacks stays unavailable for that model.',
   'Every class is judged hour by hour at one grid point, so peaks at different times are never combined.',
   'CIN of 0 is accepted as valid model output (no cap that hour). It never raises a class on its own; only a strong cap lowers one.',
   'Classes describe how supportive the environment is, not a probability, and are not calibrated yet.'],
  unavailable:[
   {field:'Storm-relative helicity',reason:'Needs a defensible storm motion and a finely resolved 0–3 km wind profile; pressure levels here are too coarse (only 850 and 700 hPa below 3 km).'},
   {field:'Downdraft CAPE',reason:'Not supplied by the providers used.'},
   {field:'Radar-derived storm motion',reason:'Radar images are not analysed.'},
   {field:'Surface boundaries and fronts',reason:'Not supplied as a field. Only hinted at by regional differences in dew point and wind.'},
   {field:'Lightning',reason:'No free lightning feed is used.'}],
  thresholds:THRESHOLDS,bom_severe_criteria:BOM_SEVERE_CRITERIA,level_scale:[...LEVELS,INSUFFICIENT],
  disclaimer:'Experimental assessment of the forecast environment. It is not a warning or a probability, and it does not say storms will occur. BOM warnings always take precedence.',
  attribution:'Model data © Open-Meteo.com (CC BY 4.0) from ECMWF, NOAA and DWD. Observations, forecasts and warnings © Bureau of Meteorology. Radar frames: RainViewer.'
 };
 if(useCache){memo.clear();memo.set(key,result);}
 return result;
}
