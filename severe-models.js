// Severe-engine model inputs: sampling points, model list, fields, fetching and per-model analysis.
// Moved unchanged from severe.js (Stage 1 of the independent engine) so other modules can reuse the same
// inputs without importing severe.js, which also reads the BOM forecast for its baseline comparison.
// severe.js re-exports everything it exported before; behaviour is identical.
import { resilientJson } from './resilience.js';
import { num, runAge, pointHours, persistentLevel, HAZARDS, blockOf } from './severe-core.js';
const msg=e=>String(e?.message||e).slice(0,160);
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

export const MODELS=Object.freeze({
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
export const SURFACE=['temperature_2m','dew_point_2m','precipitation','cape','convective_inhibition','lifted_index',
 'freezing_level_height','wind_speed_10m','wind_direction_10m','wind_gusts_10m','total_column_integrated_water_vapour'];
export const PRESSURE=[
 ...[850,700,600,500].map(p=>'temperature_'+p+'hPa'),'dew_point_850hPa','dew_point_700hPa',
 // Owner-approved 5 Dec 2026 (shadow diagnostics only): wet-bulb zero above 700 hPa. Present for ECMWF, GFS and
 // ICON (probed); a request that rejects them is repeated once without them (fetchDeterministic).
 'dew_point_600hPa','dew_point_500hPa',
 ...[850,700,600,500,400].map(p=>'geopotential_height_'+p+'hPa'),
 ...[850,700,500,400,300].flatMap(p=>['wind_speed_'+p+'hPa','wind_direction_'+p+'hPa']),
 'vertical_velocity_700hPa','vertical_velocity_500hPa'];
export const FIELDS=[...SURFACE,...PRESSURE];
export const MOISTURE_EXTRA=Object.freeze(['dew_point_600hPa','dew_point_500hPa']);
// Prepared for a later, evidence-based decision (the −30 °C top of the hail-growth zone); NOT requested.
export const PREPARED_NOT_REQUESTED=Object.freeze(['temperature_400hPa','temperature_300hPa']);
// The ensemble API returns every member, so fallbacks ask for the centre point and core fields only.
export const FALLBACK_FIELDS=['temperature_2m','dew_point_2m','precipitation','cape','convective_inhibition','lifted_index',
 'freezing_level_height','wind_speed_10m','wind_direction_10m','temperature_700hPa','temperature_500hPa',
 'geopotential_height_700hPa','geopotential_height_500hPa','wind_speed_500hPa','wind_direction_500hPa',
 'wind_speed_850hPa','wind_direction_850hPa','wind_speed_700hPa','wind_direction_700hPa','wind_speed_300hPa','wind_direction_300hPa'];
export const CORE=['cape','wind_speed_500hPa','temperature_2m','dew_point_2m'];

export async function fetchDeterministic(model,points,fields=FIELDS,opts={}){
 try{return await fetchDeterministicOnce(model,points,fields,opts);}
 catch(e){
  // An unsupported variable must not fail an otherwise working model request: one retry without the extras.
  const extras=fields.filter(f=>MOISTURE_EXTRA.includes(f));
  if(!extras.length||!/HTTP 400|Invalid value|variable/i.test(String(e?.message||e)))throw e;
  const r=await fetchDeterministicOnce(model,points,fields.filter(f=>!extras.includes(f)),opts);
  r.meta={...r.meta,moisture_fields:'omitted after rejection: '+String(e?.message||e).slice(0,80)};
  return r;
 }
}
async function fetchDeterministicOnce(model,points,fields,opts){
 const url=new URL('https://api.open-meteo.com/v1/forecast');
 const q={latitude:points.map(p=>p.latitude).join(','),longitude:points.map(p=>p.longitude).join(','),
  timezone:'Australia/Brisbane',forecast_days:'3',models:model,hourly:fields.join(','),wind_speed_unit:'kmh'};
 for(const [k,x]of Object.entries(q))url.searchParams.set(k,x);
 const r=await resilientJson(url.toString(),{timeoutMs:7000,retries:0,cacheTtl:1800,maxBytes:2500000,skipIfSlow:true,markSlowOnTimeout:true,slowKey:'severe:'+model,usageTag:'severe',...opts});
 if(r.data?.error)throw new Error('Open-Meteo: '+String(r.data.reason||'error').slice(0,100));
 const list=Array.isArray(r.data)?r.data:[r.data];
 if(list.length!==points.length)throw new Error('Expected '+points.length+' locations, got '+list.length);
 return {list,meta:r};
}
// Ensemble control run (the unperturbed member), centre point only. Not a deterministic run.
export async function fetchFallback(model,point,opts={}){
 const ens=MODELS[model].ensemble;
 if(!ens)throw new Error('No ensemble fallback carries the storm fields for this model');
 const url=new URL('https://ensemble-api.open-meteo.com/v1/ensemble');
 const q={latitude:String(point.latitude),longitude:String(point.longitude),timezone:'Australia/Brisbane',
  forecast_days:'3',models:ens,hourly:FALLBACK_FIELDS.join(','),wind_speed_unit:'kmh'};
 for(const [k,x]of Object.entries(q))url.searchParams.set(k,x);
 const r=await resilientJson(url.toString(),{timeoutMs:8000,retries:0,cacheTtl:1800,maxBytes:3500000,...opts});
 if(r.data?.error)throw new Error('Ensemble: '+String(r.data.reason||'error').slice(0,100));
 const d=Array.isArray(r.data)?r.data[0]:r.data;
 const hourly={time:d?.hourly?.time};
 for(const f of FALLBACK_FIELDS)hourly[f]=d?.hourly?.[f]||null; // un-suffixed keys = control member
 if(!Array.isArray(hourly.time)||!hourly.cape)throw new Error('Ensemble control run missing');
 return {list:[{...d,hourly}],meta:r,ensemble_model:ens};
}
export const ENSEMBLE_META={ecmwf_ifs025_ensemble:'ecmwf_ifs025_ensemble',ncep_gefs_seamless:'ncep_gefs025'};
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
export function coverage(hourly,fields,fromAest,toAest){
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
export function alignedEvidence(r,source){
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
export function analyseModel(model,fetched,points,fromAest,toAest,sourceKind){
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
