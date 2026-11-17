// Engine responses with the same shape as the live API (see the engine's glance.js, severe.js,
// observations.js, localwarnings.js and accuracy.js), for unit tests that run without a network.
export const NOW=Date.parse('2026-11-17T05:40:00Z'); // 3:40 pm AEST Tue 17 Nov
const part=(id,label,from,to,{tmax,tmin,rain=[0,0,0],pop=10,sky='Partly cloudy',wind=15,dir='SE',gust=[28,35],storms=null})=>({id,label,from_aest:from,to_aest:to,resolved:true,
 models:['ecmwf_ifs025','ncep_gfs_seamless','dwd_icon_global'].map((m,i)=>({model:m,label:m,source_kind:'deterministic',rain_mm:rain[i],temp_max:tmax,temp_min:tmin})),
 temp_max:tmax,temp_min:tmin,sky,pop_max:pop,wind_kmh:wind,wind_dir:dir,gust_range_kmh:gust,storms,rain:rain.some(x=>x>=0.5)?'Showers in some models.':'Mostly dry.'});
export function glance({status='ok',bom=true}={}){
 const bomToday=bom?{date_aest:'2026-11-17',precis:'Partly cloudy. Slight chance of a shower.',min_c:null,max_c:26,chance_of_rain_percent:20,rain_range:null,storm_mentioned:false}:null;
 const bomTomorrow=bom?{date_aest:'2026-11-18',precis:'Showers and possible storms.',min_c:15,max_c:24,chance_of_rain_percent:60,rain_range:'1 to 5 mm',storm_mentioned:true}:null;
 return {status,area_name:'Toowoomba / Darling Downs',now_aest:'2026-11-17T15:00',today_aest:'2026-11-17',tomorrow_aest:'2026-11-18',
  today:{date_aest:'2026-11-17',title:'Today',bom:bomToday,explanation:'Mostly dry this afternoon.',
   temperature:{bom_max:bomToday?.max_c??null,model_max:25.6},rain:{bom:null,models:'Mostly dry.'},wind:{text:'South-easterly winds around 15 km/h.'},
   parts:[part('afternoon','Rest of afternoon','2026-11-17T15:00','2026-11-17T18:00',{tmax:26,tmin:24}),
    part('evening','Evening','2026-11-17T18:00','2026-11-18T00:00',{tmax:22,tmin:18,sky:'Clear'}),
    part('overnight','Overnight','2026-11-18T00:00','2026-11-18T06:00',{tmax:17,tmin:15,sky:'Clear'})]},
  tomorrow:{date_aest:'2026-11-18',title:'Tomorrow',bom:bomTomorrow,explanation:'Showers and storm ingredients in the afternoon.',
   temperature:{bom_max:bomTomorrow?.max_c??null,model_max:23.8},rain:{models:'Showers in most models.'},
   parts:[part('morning','Morning','2026-11-18T06:00','2026-11-18T12:00',{tmax:21,tmin:15,rain:[0.2,0,0.4],pop:30}),
    part('afternoon','Afternoon','2026-11-18T12:00','2026-11-18T18:00',{tmax:24,tmin:21,rain:[3.2,1.1,5.6],pop:70,sky:'Mostly cloudy',storms:'Storm ingredients in 2 of 3 models.'})]},
  bom_status:bom?'ok':'unavailable',bom_issued_local:bom?'4:25 am EST on Tuesday 17 November 2026':null,
  models:[{model:'ecmwf_ifs025',label:'ECMWF IFS',source_kind:'deterministic',fetched_utc:'2026-11-17T05:30:00Z'},
   {model:'ncep_gfs_seamless',label:'NOAA GFS',source_kind:'deterministic',fetched_utc:'2026-11-17T05:30:00Z'},
   {model:'dwd_icon_global',label:'DWD ICON',source_kind:status==='ok'?'deterministic':'ensemble_median_fallback',fetched_utc:'2026-11-17T05:30:00Z'}]};
}
export const severe=({today=1,tomorrow=2}={})=>({status:'ok',checked_utc:'2026-11-17T05:35:00Z',confidence:{label:'Moderate',reasons:['4 models available']},
 models:[{status:'ok'},{status:'ok'},{status:'ok'},{status:'ok'}],
 simple:{what_could_happen:'A few storm ingredients are present, but storms may not form.'},
 timing:{blocks:[{block_start_aest:'2026-11-17T18:00',levels:{development:0}},{block_start_aest:'2026-11-18T00:00',levels:{development:0}},{block_start_aest:'2026-11-18T12:00',levels:{development:tomorrow}}]},
 daily:[{date_aest:'2026-11-17',valid_from_aest:'2026-11-17T15:00',valid_to_aest:'2026-11-18T00:00',complete_day:false,status:'ok',
   levels:{development:today,organised:0,hail:0,wind:1,rain:0},main_period:null},
  {date_aest:'2026-11-18',valid_from_aest:'2026-11-18T00:00',valid_to_aest:'2026-11-19T00:00',complete_day:true,status:'ok',
   levels:{development:tomorrow,organised:1,hail:1,wind:2,rain:1},main_period:{label:'Wed 12 pm–6 pm'}}]});
export const obs=({age=12,temp=24.3}={})=>({status:age<=90?'ok':'stale_observations',station_label:'Toowoomba',observed_utc:new Date(NOW-age*60000).toISOString(),observation_age_minutes:age,
 latest:{temperature_c:temp,apparent_temp_c:23.1,dew_point_c:12.4,relative_humidity_percent:47,wind_direction:'SE',wind_kmh:19,gust_kmh:30,rain_since_9am_mm:0,pressure_msl_hpa:1014.2}});
export const warnings=({local=[],regional=[],ok=true}={})=>({feed_ok:ok,checked_utc:'2026-11-17T05:38:00Z',warnings:[
 ...local.map(t=>({title:t,active:true,relevance:'inside_official_polygon',issued_utc:'2026-11-17T05:00:00Z',url:'https://www.bom.gov.au/qld/warnings/'})),
 ...regional.map(t=>({title:t,active:true,relevance:'district_includes_place',issued_utc:'2026-11-17T04:00:00Z',url:'https://www.bom.gov.au/qld/warnings/'})),
 {title:'Cancelled storm warning',active:false,relevance:'inside_official_polygon'}]});
export const accuracy={status:'ok',at_a_glance:{archived_forecasts:5,verified_forecasts:2,awaiting_outcome:3,observation_days:2,criteria:{min_cases:30}}};
export function snapshot(over={}){
 return {v:3,area:'toowoomba',fetched_utc:new Date(NOW).toISOString(),glance:glance(),obs:obs(),severe:severe(),warnings:warnings(),accuracy,
  radar:{status:'ok',newest_utc:'2026-11-17T05:30:00Z',age_min:10},sources:{glance:{ok:true},observations:{ok:true}},cache:'new',...over};
}
