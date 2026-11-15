// Side-by-side model verification from actual archived runs and BOM AWS observations.
// Same-hour comparisons only; insufficient samples never produce a model winner.
import { STATIONS, stationObservations } from './observations.js';
import { FORECAST_MODELS } from './diagnostics.js';
import { verifyModelRun } from './verification.js';
const models=Object.keys(FORECAST_MODELS);
const round=(x)=>Math.round(x*10)/10;
const nowAestDay=()=>new Date(Date.now()+10*3600000).toISOString().slice(0,10);
const prevDay=(date,n=1)=>new Date(Date.parse(date+'T00:00:00Z')-n*86400000).toISOString().slice(0,10);
const validDate=(x)=>/^\d{4}-\d{2}-\d{2}$/.test(x)&&!Number.isNaN(Date.parse(x+'T00:00:00Z'));
function commonHours(results,metric){
 const available=results.filter(x=>x.status==='partial_verified'&&Array.isArray(x.comparisons));
 if(available.length<2)return {status:'insufficient_models',count:0};
 const maps=available.map(x=>new Map(x.comparisons.filter(v=>v[metric]!==null&&v[metric]!==undefined)
  .map(v=>[v.forecast_time_aest,v[metric]])));
 const intersect=[...maps[0].keys()].filter(hour=>maps.every(m=>m.has(hour)));
 const count=intersect.length;
 const comparison=available.map((v,i)=>{
  const errors=intersect.map(hour=>maps[i].get(hour));
  return {model:v.model,matched_common_hours:count,mean_error:errors.length?round(errors.reduce((a,b)=>a+b,0)/count):null,
   mean_absolute_error:errors.length?round(errors.reduce((a,b)=>a+Math.abs(b),0)/count):null};
 });
 if(count<8)return {status:'too_few_common_hours_to_rank',count,comparison,
   note:'Model ranking withheld; at least eight simultaneous station-comparison hours required.'};
 const ranked=[...comparison].sort((a,b)=>a.mean_absolute_error-b.mean_absolute_error);
 return {status:'rankable_for_this_sample_only',count,comparison,lowest_sample_mae_model:ranked[0].model,
   note:'Lowest mean absolute error for this station/day/common set of hours only; not long-term model superiority.'};
}
export async function verificationSummary({station='toowoomba',day=null}={}){
 const checked_utc=new Date().toISOString();
 if(!Object.hasOwn(STATIONS,station))return {status:'invalid_station',stations:Object.keys(STATIONS)};
 const target=day||prevDay(nowAestDay());
 if(!validDate(target))return {status:'invalid_date',example:'2026-11-14'};
 const today=nowAestDay(),age=Math.round((Date.parse(today+'T00:00:00Z')-Date.parse(target+'T00:00:00Z'))/86400000);
 if(age<1||age>2)return {status:'date_not_in_recent_observations',checked_utc,target_day_aest:target,
   note:'This free comparison intentionally limits verification to yesterday or the day before (BOM rolling recent station feed).'};
 const run_utc=prevDay(target)+'T00:00';
 const observation=await stationObservations(station,400);
 if(!['ok','stale_observations'].includes(observation.status))return {
   status:'observations_unavailable',checked_utc,target_day_aest:target,station,
   observations:observation,results:[],note:'No model accuracy claim without real station observations.'
 };
 const results=await Promise.all(models.map(async model=>{
  try{return await verifyModelRun({station,model,run_utc,target_day_aest:target},observation);}
  catch(e){return {model,status:'error',error:String(e.message||e).slice(0,150)};}
 }));
 const paired=results.filter(x=>x.status==='partial_verified'&&x.matched_hours>0);
 const temp=commonHours(results,'temp_error_c');
 const gust=commonHours(results,'gust_error_kmh');
 return {
  status:paired.length===3?'all_models_compared':paired.length?'partial_comparison':'no_comparable_model_samples',
  checked_utc,station,station_label:observation.station_label,
  observed_data_source:observation.source,
  target_day_aest:target,model_run_initialization_utc:run_utc+'Z',run_selection:'00 UTC on the previous calendar date',
  runs_requested:models.length,runs_with_observation_pairs:paired.length,
  observation_latest_utc:observation.observed_utc,
  comparisons:results.map(x=>({
    model:x.model,status:x.status,matched_hours:x.matched_hours||0,sample_quality:x.sample_quality||'unknown',
    temperature_mae_c:x.temp_statistics_c?.mean_absolute_error??null,
    temperature_mean_error_c:x.temp_statistics_c?.mean_error??null,
    gust_mae_kmh:x.gust_statistics_kmh?.mean_absolute_error??null,
    gust_mean_error_kmh:x.gust_statistics_kmh?.mean_error??null,
    rainfall:x.rainfall_verification??{status:'unavailable'},
    error:x.error||x.reason||null
  })),
  fair_comparison:{temperature:temp,gust},
  notes:[
    'Compares actual BOM station readings with three individually archived model runs with identical nominal initialisation time.',
    'Official model availability is later than initialization time; the selected run was initialized on the previous UTC day.',
    'Common-hour model rankings are suppressed if fewer than eight comparable simultaneous observations exist.',
    'Skill for one day and one station does not establish which model is generally most accurate.',
    'No extra paid API or permanent server-side storage is used.'
  ]
 };
}
