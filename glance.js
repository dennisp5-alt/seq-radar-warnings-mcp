// Forecast at a glance: next few hours, tonight and tomorrow by day part, for the Now screen.
// One combined Open-Meteo request for ECMWF, GFS, ICON and UKMO (per-model and ensemble fallbacks only on
// failure), plus the official BOM town and district forecasts. Wording is generated from the data by fixed rules.
// The only probability shown is the hourly chance of rain each model's ensemble supplies (via Open-Meteo);
// the share of models showing rain is never presented as a probability, and BOM's chance of rain is
// never presented as a chance of storms.
import { resilientJson, isTimeout, failureKind } from './resilience.js';
import { REGIONS, regionOf } from './places.js';
import { bomForecast, stormSources } from './bomforecast.js';

// UKMO Global 10 km added in 0.18.0. Probed 21 Nov 2026 (tools/probe/glance-ukmo.mjs): it returns every glance
// field, including precipitation_probability, in the same combined request (16 kB for four models against
// 12 kB for three). Its ensemble (ukmo_global_ensemble_20km, 17 members) carries every fallback field.
export const GLANCE_MODELS=Object.freeze({ecmwf_ifs025:'ECMWF',ncep_gfs_seamless:'GFS',dwd_icon_global:'ICON',ukmo_global_deterministic_10km:'UKMO'});
export const GLANCE_MODEL_COUNT=Object.keys(GLANCE_MODELS).length;
const ENSEMBLE={ecmwf_ifs025:'ecmwf_ifs025_ensemble',ncep_gfs_seamless:'ncep_gefs_seamless',dwd_icon_global:'icon_global_eps',ukmo_global_deterministic_10km:'ukmo_global_ensemble_20km'};
const FIELDS=['temperature_2m','precipitation','wind_speed_10m','wind_direction_10m','wind_gusts_10m','cape',
 'relative_humidity_2m','dew_point_2m','cloud_cover','precipitation_probability'];
const ENS_FIELDS=['temperature_2m','precipitation','wind_speed_10m','wind_gusts_10m','cape','relative_humidity_2m','dew_point_2m','cloud_cover'];
// Investigation evidence (AR3 decisions, 29 Dec 2026): layered cloud and pressure at the place's grid point, added to the
// same combined deterministic request. OFF unless the Worker variable INVESTIGATION_SURFACE_EXTRAS is '1', because they
// raise the request's weight from 4.0 to 6.0 (Open-Meteo: locations × variables ÷ 10, with 4 models): measured before use.
// Descriptive only: no rule, class or threshold reads them.
export const SURFACE_EXTRA_FIELDS=Object.freeze(['cloud_cover_low','cloud_cover_mid','cloud_cover_high','pressure_msl','surface_pressure']);
let surfaceExtras=false;
/** Set once per request from the Worker environment (index.js). */
export function configureGlance({extras=false}={}){surfaceExtras=!!extras;}
export function glanceFields(){return surfaceExtras?[...FIELDS,...SURFACE_EXTRA_FIELDS]:FIELDS;}
// Rule constants, in one place for review.
export const RULES=Object.freeze({
 wet_hour_mm:0.2,       // an hour with at least this much modelled rain counts as wet
 wet_part_mm:0.5,       // a day part with at least this total counts as showing rain
 storm_cape_jkg:500,    // storm ingredients: CAPE at least this with rain in the same hour
 storm_rain_mm:0.5,
 amounts_differ_ratio:3,// wettest model total ≥ 3× driest wet total → "amounts differ"
 wind_stronger_kmh:15,  // gusts rising by this much over the next hours → "winds strengthening"
 temp_change_c:3,
 humid_change_c:2,      // dew point change that counts as becoming more or less humid
 humid_dew_c:16,        // dew point at or above this reads as humid
 cloud_clear:20,cloud_partly:50,cloud_mostly:80, // median cloud cover bands (%)
 temp_spread_c:3,       // model maxima differing by more than this → "models differ on temperature"
 rain_agree_models:2    // an hour counts in a rain or storm period when at least this many models show it
});
const joinList=a=>a.length<=1?a.join(''):a.slice(0,-1).join(', ')+' and '+a[a.length-1];
const WORD=['no','one','two','three','four','five','six'];
const word=n=>WORD[n]??String(n);
const cap1=x=>x.charAt(0).toUpperCase()+x.slice(1);
const num=x=>x!==null&&x!==undefined&&Number.isFinite(Number(x))?Number(x):null;
const round=(x,n=0)=>x===null?null:Number(x.toFixed(n));
const median=a=>{const s=a.filter(x=>x!==null).sort((x,y)=>x-y);if(!s.length)return null;const m=Math.floor(s.length/2);return s.length%2?s[m]:(s[m-1]+s[m])/2;};
export const aestNow=ms=>new Date(ms+10*3600000);
const iso=d=>d.toISOString().slice(0,16);
const addHours=(t,h)=>iso(new Date(Date.parse(t+':00Z')+h*3600000));
const day=t=>t.slice(0,10);
const hourOf=t=>Number(t.slice(11,13));

// Day parts relative to the current Brisbane time. Hours are local "YYYY-MM-DDTHH:00" strings.
const SPANS=[['early_morning','Early morning','midnight–6 am',0,6],['morning','Morning','6 am–midday',6,12],['afternoon','Afternoon','midday–6 pm',12,18],
 ['evening','Evening','6 pm–midnight',18,24],['overnight','Overnight','midnight–6 am',24,30]];
const longDate=d=>new Date(Date.parse(d+'T00:00:00Z')).toLocaleDateString('en-AU',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'});
// Day parts relative to the current Brisbane time. Today keeps every part that has not finished
// (the current one starts at this hour); tomorrow is always the next calendar date.
export function dayParts(nowMs){
 const now=aestNow(nowMs),h=now.getUTCHours();
 const today=iso(now).slice(0,10)+'T00:00';
 const at=(base,hh)=>addHours(base,hh);
 const cur=iso(now).slice(0,13)+':00';
 const tomorrow=at(today,24);
 const todayParts=SPANS.filter(([id,,,s,e])=>(id!=='early_morning'||h<6)&&at(today,e)>cur).map(([id,label,span,s,e])=>{
  const started=at(today,s)<cur;
  // A part already under way keeps its own name with when it ends ("Early morning", "until 6 am"), so at
  // 5:54 am it reads as early morning, not "rest of tonight". started=true tells the phone it is under way.
  return {id,label,span:started?'until '+span.split('–')[1]:span,started,from:started?cur:at(today,s),to:at(today,e)};
 });
 const tomorrowParts=SPANS.slice(1).map(([id,label,span,s,e])=>({id,label,span,from:at(tomorrow,s),to:at(tomorrow,e)}));
 // Kept for older app versions.
 const parts=[];
 if(h<6)parts.push({id:'rest_of_tonight',label:'Rest of tonight',from:cur,to:at(today,6)});
 else if(h<18)parts.push({id:'rest_of_today',label:'Rest of today',from:cur,to:at(today,18)},{id:'tonight',label:'Tonight',from:at(today,18),to:at(today,30)});
 else parts.push({id:'tonight',label:'Tonight',from:cur,to:at(today,30)});
 return {now_aest:cur,today:day(today),tomorrow:day(tomorrow),today_label:longDate(day(today)),tomorrow_label:longDate(day(tomorrow)),
  focus_title:'Tomorrow',parts,todayParts,tomorrowParts};
}
const timeWord=t=>{const h=hourOf(t);return h<3?'after midnight':h<6?'early morning':h<9?'early morning':h<12?'mid to late morning':h<15?'early afternoon':h<18?'late afternoon':h<21?'evening':'late evening';};
const clock=t=>{const h=hourOf(t);return h===0?'midnight':h===12?'midday':(h%12)+(h<12?' am':' pm');};
const COMPASS=['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
const compass=d=>d===null?null:COMPASS[Math.round(((d%360)+360)%360/22.5)%16];
const WINDNAME={N:'northerly',NNE:'north to northeasterly',NE:'northeasterly',ENE:'east to northeasterly',E:'easterly',ESE:'east to southeasterly',SE:'southeasterly',SSE:'south to southeasterly',S:'southerly',SSW:'south to southwesterly',SW:'southwesterly',WSW:'west to southwesterly',W:'westerly',WNW:'west to northwesterly',NW:'northwesterly',NNW:'north to northwesterly'};

// Per-model values for a span of hours. A model with fewer than half the hours is treated as missing.
export function modelSpan(series,from,to){
 const idx=series.time.map((t,i)=>t>=from&&t<to?i:-1).filter(i=>i>=0);
 const expected=Math.round((Date.parse(to+':00Z')-Date.parse(from+':00Z'))/3600000);
 const g=(k,i)=>num(series[k]?.[i]);
 const rainIdx=idx.filter(i=>g('precipitation',i)!==null);
 if(!expected||rainIdx.length<Math.ceil(expected/2))return null;
 const rain=rainIdx.reduce((s,i)=>s+g('precipitation',i),0);
 const wet=rainIdx.filter(i=>g('precipitation',i)>=RULES.wet_hour_mm).map(i=>series.time[i]);
 const peakI=rainIdx.reduce((b,i)=>b===null||g('precipitation',i)>g('precipitation',b)?i:b,null);
 const temps=idx.map(i=>g('temperature_2m',i)).filter(x=>x!==null);
 const gusts=idx.map(i=>({t:series.time[i],v:g('wind_gusts_10m',i)})).filter(x=>x.v!==null);
 const speeds=idx.map(i=>g('wind_speed_10m',i)).filter(x=>x!==null);
 let u=0,v=0,nd=0;
 for(const i of idx){const s=g('wind_speed_10m',i),d=g('wind_direction_10m',i);if(s===null||d===null)continue;const r=d*Math.PI/180;u+=-s*Math.sin(r);v+=-s*Math.cos(r);nd++;}
 const dir=nd?((Math.atan2(-u,-v)*180/Math.PI)+360)%360:null;
 const storm=idx.filter(i=>(g('cape',i)??-1)>=RULES.storm_cape_jkg&&(g('precipitation',i)??-1)>=RULES.storm_rain_mm).map(i=>series.time[i]);
 // Instability counts as known for a model only when it covers at least half the hours, as rain must.
 const capeHours=idx.filter(i=>g('cape',i)!==null).length;
 // Instability on its own (CAPE at or above the same threshold, with or without rain in that hour).
 const unstable=idx.filter(i=>(g('cape',i)??-1)>=RULES.storm_cape_jkg).map(i=>series.time[i]);
 const capes=idx.map(i=>g('cape',i)).filter(x=>x!==null);
 const maxT=temps.length?Math.max(...temps):null;
 const warmest=maxT===null?null:series.time[idx.find(i=>g('temperature_2m',i)===maxT)];
 const peakGust=gusts.length?gusts.reduce((a,b)=>b.v>a.v?b:a):null;
 return {hours:rainIdx.length,expected,complete:rainIdx.length===expected,rain_mm:round(rain,1),wet_hours:wet,
  peak_rain_time:peakI!==null&&g('precipitation',peakI)>=RULES.wet_hour_mm?series.time[peakI]:null,
  temp_min:temps.length?round(Math.min(...temps)):null,temp_max:maxT===null?null:round(maxT),warmest_time:warmest,
  gust_max:peakGust?round(peakGust.v):null,gust_time:peakGust?.t||null,
  wind_mean:speeds.length?round(speeds.reduce((a,b)=>a+b,0)/speeds.length):null,wind_dir:dir===null?null:compass(dir),
  storm_hours:storm,cape_hours:capeHours,has_cape:capeHours>=Math.ceil(expected/2),
  unstable_hours:unstable,cape_max:capes.length?Math.max(...capes):null,
  cloud:avg(idx.map(i=>g('cloud_cover',i))),
  dew_start:first(idx.map(i=>g('dew_point_2m',i))),dew_end:first(idx.map(i=>g('dew_point_2m',i)).reverse()),
  dew_mean:avg(idx.map(i=>g('dew_point_2m',i))),rh_mean:avg(idx.map(i=>g('relative_humidity_2m',i))),
  temp_start:first(idx.map(i=>g('temperature_2m',i))),temp_end:first(idx.map(i=>g('temperature_2m',i)).reverse()),
  pop_max:maxOf(idx.map(i=>g('precipitation_probability',i))),
  dir_start:compass(dirOf(idx.slice(0,3))),dir_end:compass(dirOf(idx.slice(-3)))};
 function dirOf(ii){let a=0,b=0,n=0;for(const i of ii){const s=g('wind_speed_10m',i),d=g('wind_direction_10m',i);if(s===null||d===null)continue;const r=d*Math.PI/180;a+=-s*Math.sin(r);b+=-s*Math.cos(r);n++;}return n?((Math.atan2(-a,-b)*180/Math.PI)+360)%360:null;}
}
const avg=a=>{const v=a.filter(x=>x!==null);return v.length?v.reduce((x,y)=>x+y,0)/v.length:null;};
const first=a=>a.find(x=>x!==null)??null;
const maxOf=a=>{const v=a.filter(x=>x!==null);return v.length?Math.max(...v):null;};
// Sky wording from modelled cloud cover; "sunny" only for daytime parts.
export function skyWord(cloud,night){
 if(cloud===null)return null;
 if(cloud<RULES.cloud_clear)return night?'Clear':'Mostly sunny';
 if(cloud<RULES.cloud_partly)return 'Partly cloudy';
 if(cloud<RULES.cloud_mostly)return 'Mostly cloudy';
 return 'Cloudy';
}
// Plain-English description of one day part from all available models.
export function describePart(part,models){
 const avail=models.map(m=>({m,s:modelSpan(m.series,part.from,part.to)})).filter(x=>x.s);
 const n=avail.length;
 const out={id:part.id,label:part.label,span:part.span||null,from_aest:part.from,to_aest:part.to,models_with_data:n,
  // Each model on its own (never blended), as supplied; null = not supplied.
  models:avail.map(x=>({model:x.m.model,label:x.m.label,source_kind:x.m.source_kind,rain_mm:x.s.rain_mm,temp_max:x.s.temp_max,temp_min:x.s.temp_min,gust_max:x.s.gust_max,storm_hours:x.s.storm_hours.length,
   wind_mean:x.s.wind_mean,wind_dir:x.s.wind_dir,cape_max:x.s.cape_max,instability_hours:x.s.unstable_hours.length,pop_max:x.s.pop_max,rh_mean:x.s.rh_mean,cloud:x.s.cloud,dew_mean:x.s.dew_mean}))};
 if(!n){out.summary='Model guidance does not cover this period.';out.resolved=false;return out;}
 out.resolved=true;
 const wet=avail.filter(x=>x.s.rain_mm>=RULES.wet_part_mm);
 const peakTimes=wet.map(x=>x.s.peak_rain_time).filter(Boolean);
 const spreadH=peakTimes.length>1?(Math.max(...peakTimes.map(t=>Date.parse(t+':00Z')))-Math.min(...peakTimes.map(t=>Date.parse(t+':00Z'))))/3600000:0;
 const peakMid=peakTimes.length?median(peakTimes.map(t=>Date.parse(t+':00Z'))):null;
 const peakT=peakMid===null?null:iso(new Date(Math.round(peakMid/3600000)*3600000));
 let rain;
 if(!wet.length)rain='Mostly dry in the main model runs.';
 else{
  const amounts=wet.map(x=>x.s.rain_mm);
  const differ=Math.max(...amounts)>=RULES.amounts_differ_ratio*Math.min(...amounts)&&Math.max(...amounts)>=2;
  const when=peakT?(spreadH<=3?', most likely '+timeWord(peakT):', though they differ on timing'):'';
  if(wet.length===n)rain=(n===1?'The available model shows':n===2?'Both available models show':'All '+word(n)+' models show')+' showers or rain'+when+'.'+(differ?' They differ on how much will fall.':'');
  else if(n>=4&&wet.length*2===n)rain=cap1(word(wet.length))+' models ('+joinList(wet.map(x=>x.m.label))+') show showers'+when+'; '+word(n-wet.length)+' remain mostly dry.';
  else rain=cap1(word(wet.length))+' of '+word(n)+' models '+(wet.length===1?'shows':'show')+' showers'+when+' ('+joinList(wet.map(x=>x.m.label))+'); '+(n-wet.length===1?'the other is':'the others are')+' mostly dry.';
 }
 out.rain=rain;out.rain_peak_aest=wet.length&&spreadH<=3?peakT:null;
 out.rain_model_range_mm=wet.length?[Math.min(...avail.map(x=>x.s.rain_mm)),Math.max(...avail.map(x=>x.s.rain_mm))]:null;
 const tmax=median(avail.map(x=>x.s.temp_max)),tmin=median(avail.map(x=>x.s.temp_min));
 out.temp_max=tmax===null?null:round(tmax);out.temp_min=tmin===null?null:round(tmin);
 const warm=avail.map(x=>x.s.warmest_time).filter(Boolean);
 out.warmest_aest=warm.length?iso(new Date(Math.round(median(warm.map(t=>Date.parse(t+':00Z')))/3600000)*3600000)):null;
 const gusts=avail.map(x=>x.s.gust_max).filter(x=>x!==null);
 const wind=median(avail.map(x=>x.s.wind_mean));
 const dirs=avail.map(x=>x.s.wind_dir).filter(Boolean);
 const dir=dirs.length?dirs.sort((a,b)=>dirs.filter(x=>x===b).length-dirs.filter(x=>x===a).length)[0]:null;
 out.wind_kmh=wind===null?null:round(wind);out.wind_dir=dir;
 out.gust_range_kmh=gusts.length?[Math.min(...gusts),Math.max(...gusts)]:null;
 const gt=avail.map(x=>x.s.gust_time).filter(Boolean);
 out.strongest_wind_aest=gt.length?iso(new Date(Math.round(median(gt.map(t=>Date.parse(t+':00Z')))/3600000)*3600000)):null;
 out.wind=wind===null?'Wind guidance unavailable.':
  (dir?WINDNAME[dir][0].toUpperCase()+WINDNAME[dir].slice(1)+' winds':'Winds')+' around '+round(wind)+' km/h'+
  (gusts.length?', modelled gusts '+(Math.min(...gusts)===Math.max(...gusts)?Math.min(...gusts):Math.min(...gusts)+'–'+Math.max(...gusts))+' km/h':'')+'.';
 // Storm ingredients: models with same-hour instability and rain. Agreement only if their hours are close.
 const stormy=avail.filter(x=>x.s.storm_hours.length);
 const withCape=avail.filter(x=>x.s.has_cape),withoutCape=avail.filter(x=>!x.s.has_cape);
 let storms=null;
 if(stormy.length){
  const first=stormy.map(x=>Date.parse(x.s.storm_hours[0]+':00Z'));
  const close=(Math.max(...first)-Math.min(...first))/3600000<=3;
  const mid=iso(new Date(Math.round(median(first)/3600000)*3600000));
  storms=stormy.length>=2&&close?'Models agree storm ingredients are present, mainly '+timeWord(mid)+'.':
   stormy.length>=2?'Some models show storm ingredients, but at different times.':
   'One model shows storm ingredients; the others do not.';
  out.storm_ingredients_aest=stormy.length>=2&&close?mid:null;
 }else if(!withCape.length){
  // Missing instability is never read as no instability.
  storms='Insufficient model data to assess thunderstorm potential.';
 }else{
  // The routine trigger (same-hour CAPE and rain at one grid point) is narrow. Instability on its own is
  // reported separately, so a model with CAPE but little rain in that hour is never read as "no ingredients".
  const unstable=withCape.filter(x=>x.s.unstable_hours.length),calm=withCape.filter(x=>!x.s.unstable_hours.length);
  if(unstable.length){
   const peak=Math.round(Math.max(...unstable.map(x=>x.s.cape_max))/10)*10;
   const who=unstable.length===1&&withCape.length>=3?'Most models show little instability, but '+unstable[0].m.label+' indicates greater atmospheric instability (up to '+peak+' J/kg)':
    joinList(unstable.map(x=>x.m.label))+(unstable.length===1?' shows':' show')+' some atmospheric instability (up to '+peak+' J/kg)'+(calm.length?'; '+joinList(calm.map(x=>x.m.label))+(calm.length===1?' shows':' show')+' little':'');
   storms=who+'. The routine storm trigger (CAPE ≥ '+RULES.storm_cape_jkg+' J/kg with rain ≥ '+RULES.storm_rain_mm+' mm in the same hour) is not met in any model, so thunderstorm development remains uncertain.';
  }else storms='Current model guidance shows limited support for thunderstorm development: CAPE stays below '+RULES.storm_cape_jkg+' J/kg in '+joinList(withCape.map(x=>x.m.label))+' at this grid point.';
  if(withoutCape.length)storms+=' '+joinList(withoutCape.map(x=>x.m.label))+' supplied no instability data.';
 }
 out.storms=storms;out.storm_models=stormy.length;
 const unstableAll=withCape.filter(x=>x.s.unstable_hours.length);
 out.storm_check={status:stormy.length?'ingredients':!withCape.length?'insufficient_data':unstableAll.length?'instability_only':'limited',
  models_checked:withCape.map(x=>x.m.label),models_without_cape:withoutCape.map(x=>x.m.label),
  instability_models:unstableAll.map(x=>x.m.label),trigger_models:stormy.map(x=>x.m.label),
  per_model:Object.fromEntries(avail.map(x=>[x.m.label,{cape_max:x.s.cape_max,instability_hours:x.s.unstable_hours.length,trigger_hours:x.s.storm_hours.length,cape_coverage:x.s.has_cape}])),
  rule:'Trigger: CAPE ≥ '+RULES.storm_cape_jkg+' J/kg and rain ≥ '+RULES.storm_rain_mm+' mm in the same hour, at the selected grid point. Instability: CAPE ≥ '+RULES.storm_cape_jkg+' J/kg in any hour.'};
 const fallbacks=avail.filter(x=>x.m.source_kind!=='deterministic').length;
 // Sky, temperature and humidity: one sentence from the medians of the models.
 const night=/tonight|evening|overnight/.test(part.id);
 const cloud=median(avail.map(x=>x.s.cloud));
 const sky=skyWord(cloud===null?null:cloud,night);
 const t0=median(avail.map(x=>x.s.temp_start)),t1=median(avail.map(x=>x.s.temp_end));
 const d0=median(avail.map(x=>x.s.dew_start)),d1=median(avail.map(x=>x.s.dew_end)),dm=median(avail.map(x=>x.s.dew_mean));
 let tempText=null;
 if(t0!==null&&t1!==null){
  if(t1-t0>=2)tempText='warming to around '+round(Math.max(t1,out.temp_max??t1))+'°';
  else if(t0-t1>=2)tempText=(out.temp_max!==null&&out.temp_max>round(t1)+2?'around '+out.temp_max+'° early, ':'')+'cooling to around '+round(Math.min(t1,out.temp_min??t1))+'°';
  else if(out.temp_min!==null&&out.temp_max!==null)tempText=out.temp_min===out.temp_max?'around '+out.temp_max+'°':out.temp_min+'–'+out.temp_max+'°';
 }
 let humid=null;
 if(d0!==null&&d1!==null&&d1-d0>=RULES.humid_change_c)humid='becoming more humid';
 else if(d0!==null&&d1!==null&&d0-d1>=RULES.humid_change_c)humid='becoming less humid';
 else if(dm!==null&&dm>=RULES.humid_dew_c)humid='humid';
 const lead=[sky,humid==='humid'?'humid':null].filter(Boolean).join(' and ');
 const s1=[lead||null,tempText,humid&&humid!=='humid'?humid:null].filter(Boolean).join(', ');
 out.sky=sky;out.cloud_pct=cloud===null?null:round(cloud);out.humidity=humid;out.dew_point_c=dm===null?null:round(dm);
 out.rh_pct=round(median(avail.map(x=>x.s.rh_mean)));
 // Rain amounts and the ensembles' chance of rain, kept apart from the model-count wording.
 const pops=avail.map(x=>x.s.pop_max).filter(x=>x!==null);
 out.pop_max=pops.length?round(median(pops)):null;
 const wetAmounts=wet.map(x=>x.s.rain_mm);
 out.rain_amounts=wet.length?(Math.min(...wetAmounts)===Math.max(...wetAmounts)?wetAmounts[0]+' mm':Math.min(...wetAmounts)+'–'+Math.max(...wetAmounts)+' mm')+' in the wetter models':null;
 const rainFull=rain+(wet.length&&out.rain_amounts?' Amounts '+out.rain_amounts.replace(' in the wetter models','')+'.':'')+
  (out.pop_max===null?'':!wet.length&&out.pop_max>=30?' Their ensembles still give up to a '+out.pop_max+'% chance of a shower in some hours.':' Highest hourly ensemble chance of rain: '+out.pop_max+'%.');
 // pop_max: for each model, its highest hourly ensemble probability in the part; then the median across the
 // models that supply one. A summary of hourly values, not a probability of rain over the whole part.
 out.pop_basis=pops.length?'median of '+pops.length+' model'+(pops.length===1?'':'s')+'\' highest hourly ensemble chance (more than 0.1 mm in an hour)':null;
 out.pop_models=pops.length;
 out.rain_detail=rainFull;
 // Wind change across the part.
 const ds=avail.map(x=>x.s.dir_start).filter(Boolean),de=avail.map(x=>x.s.dir_end).filter(Boolean);
 const mode=a=>a.length?a.slice().sort((p,q)=>a.filter(x=>x===q).length-a.filter(x=>x===p).length)[0]:null;
 const turn=mode(ds)&&mode(de)&&mode(ds)!==mode(de)&&(wind??0)>=8?' turning '+WINDNAME[mode(de)]:'';
 out.wind_change=turn?turn.trim():null;
 if(turn&&out.wind)out.wind=out.wind.replace(/\.$/,'')+','+turn+'.';
 out.summary=[s1?s1.charAt(0).toUpperCase()+s1.slice(1)+'.':null,rainFull,storms&&stormy.length?storms:null].filter(Boolean).join(' ');
 if(fallbacks)out.source_note=fallbacks+' of '+n+' models are ensemble-median fallbacks.';
 if(avail.some(x=>!x.s.complete))out.incomplete=true;
 return out;
}
// One hour across the models at the same grid point and valid time.
export function hourRow(models,t){
 const vals=models.map(m=>{const i=m.series.time.indexOf(t);if(i<0)return null;const g=k=>num(m.series[k]?.[i]);
  return {temp:g('temperature_2m'),rain:g('precipitation'),gust:g('wind_gusts_10m'),wind:g('wind_speed_10m'),dir:g('wind_direction_10m'),
   cape:g('cape'),rh:g('relative_humidity_2m'),dew:g('dew_point_2m'),cloud:g('cloud_cover'),pop:g('precipitation_probability')};}).filter(Boolean);
 const rains=vals.map(v=>v.rain).filter(x=>x!==null);
 const temps=vals.map(v=>v.temp).filter(x=>x!==null);
 const pops=vals.map(v=>v.pop).filter(x=>x!==null);
 let u=0,w=0,n=0;for(const v of vals){if(v.wind===null||v.dir===null)continue;const r=v.dir*Math.PI/180;u+=-v.wind*Math.sin(r);w+=-v.wind*Math.cos(r);n++;}
 const h=hourOf(t);
 return {time_aest:t,label:clock(t),day:new Date(Date.parse(t.slice(0,10)+'T00:00:00Z')).toLocaleDateString('en-AU',{weekday:'short',timeZone:'UTC'}),
  night:h<6||h>=19,models:rains.length,temp_c:round(median(temps)),temp_spread_c:temps.length>1?round(Math.max(...temps)-Math.min(...temps)):null,
  rain_mm:rains.length?round(median(rains),1):null,rain_max_mm:rains.length?round(Math.max(...rains),1):null,
  wet_models:rains.filter(r=>r>=RULES.wet_hour_mm).length,
  pop_pct:pops.length?Math.round(pops.reduce((x,y)=>x+y,0)/pops.length):null,
  cloud_pct:round(median(vals.map(v=>v.cloud))),rh_pct:round(median(vals.map(v=>v.rh))),dew_c:round(median(vals.map(v=>v.dew))),
  gust_kmh:round(median(vals.map(v=>v.gust))),wind_kmh:round(median(vals.map(v=>v.wind))),
  wind_dir:n?compass(((Math.atan2(-u,-w)*180/Math.PI)+360)%360):null,
  storm_models:vals.filter(v=>(v.cape??-1)>=RULES.storm_cape_jkg&&(v.rain??-1)>=RULES.storm_rain_mm).length,
  unstable_models:vals.filter(v=>(v.cape??-1)>=RULES.storm_cape_jkg).length,cape_models:vals.filter(v=>v.cape!==null).length};
}
// Next 12 hours: immediate conditions and later changes, both from all 12 aligned hours.
export function nextHours(models,fromAest,hours=12){
 const rows=Array.from({length:hours},(_,k)=>hourRow(models,addHours(fromAest,k+1)));
 const ok=rows.filter(r=>r.models>0);
 if(!ok.length)return {rows,summary:['Model guidance for the next 12 hours is unavailable.'],later:null};
 const lines=[];
 const agreed=r=>r.wet_models>=Math.min(RULES.rain_agree_models,r.models);
 const wetIdx=ok.map((r,i)=>agreed(r)?i:-1).filter(i=>i>=0);
 const until=i=>ok[i]?ok[i].label:null;
 if(!wetIdx.length){
  const one=ok.find(r=>r.wet_models>0);
  lines.push('Mostly dry for the next 12 hours'+(one?', though one model shows a shower around '+one.label:'')+'.');
 }else{
  const first=wetIdx[0],last=wetIdx[wetIdx.length-1];
  const endText=last<ok.length-1?' until about '+until(last+1):'';
  if(first===0)lines.push('Showers or rain in the models'+(endText?endText+', then mostly dry':' through the next 12 hours')+'.');
  else lines.push('Mostly dry until about '+ok[first].label+', then showers in the models'+(endText||' for the rest of the period')+'.');
 }
 const storm=ok.filter(r=>r.storm_models>=Math.min(RULES.rain_agree_models,r.models)&&r.storm_models>0);
 if(storm.length){
  const a=storm[0],b=storm[storm.length-1],n=Math.max(...storm.map(r=>r.storm_models));
  lines.push('Storm ingredients in '+n+' of '+a.models+' models '+(a===b?'around '+a.label:'between '+a.label+' and '+clock(addHours(b.time_aest,1)))+'; whether storms develop remains uncertain.');
 }else{const one=ok.find(r=>r.storm_models===1);if(one)lines.push('One model shows storm ingredients around '+one.label+'; the others do not.');
  else{
   // Instability without the trigger: said as such, with when it ends, and never as storms expected.
   const un=ok.map((r,i)=>r.unstable_models>0?i:-1).filter(i=>i>=0);
   if(un.length){const a=ok[un[0]],last=un[un.length-1],n=Math.max(...un.map(i=>ok[i].unstable_models));
    lines.push('Some atmospheric instability in '+n+' of '+a.models+' models '+(un[0]===last?'around '+a.label:'from '+a.label+' until about '+clock(addHours(ok[last].time_aest,1)))+', but the routine storm trigger is not met; thunderstorm development remains uncertain.');}
   else if(ok.every(r=>r.cape_models===0))lines.push('Insufficient model data to assess thunderstorm potential.');
  }}
 const temps=ok.map(r=>r.temp_c);
 if(temps.every(x=>x!==null)){
  const t0=temps[0],te=temps[temps.length-1],tm=Math.max(...temps),tn=Math.min(...temps);
  const at=ok[temps.indexOf(tm)].label,lo=ok[temps.indexOf(tn)].label;
  if(tm-t0>=RULES.temp_change_c&&te<=tm-RULES.temp_change_c)lines.push('Warming to about '+tm+'° by '+at+', then cooling to about '+te+'°.');
  else if(tm-t0>=RULES.temp_change_c)lines.push('Warming to about '+tm+'° by '+at+'.');
  else if(t0-tn>=RULES.temp_change_c)lines.push('Cooling to about '+tn+'° by '+lo+'.');
 }
 const d0=ok[0].dew_c,d1=ok[ok.length-1].dew_c;
 if(d0!==null&&d1!==null&&Math.abs(d1-d0)>=RULES.humid_change_c)lines.push('Becoming '+(d1>d0?'more':'less')+' humid.');
 const head=ok.slice(0,3),tail=ok.slice(-3);
 const c0=median(head.map(r=>r.cloud_pct)),c1=median(tail.map(r=>r.cloud_pct));
 if(c0!==null&&c1!==null&&c1-c0>=30)lines.push('Cloud increasing.');else if(c0!==null&&c1!==null&&c0-c1>=30)lines.push('Cloud clearing.');
 const g=ok.map(r=>r.gust_kmh);
 if(g.every(x=>x!==null)&&Math.max(...g)-g[0]>=RULES.wind_stronger_kmh)lines.push('Winds strengthening, modelled gusts to about '+Math.max(...g)+' km/h around '+ok[g.indexOf(Math.max(...g))].label+'.');
 const mode=a=>{const v=a.filter(Boolean);return v.length?v.slice().sort((p,q)=>v.filter(x=>x===q).length-v.filter(x=>x===p).length)[0]:null;};
 const w0=mode(head.map(r=>r.wind_dir)),w1=mode(tail.map(r=>r.wind_dir));
 if(w0&&w1&&w0!==w1&&median(tail.map(r=>r.wind_kmh))>=8)lines.push('Winds turning '+WINDNAME[w1]+'.');
 return {rows,summary:lines,later:null};
}
// Contiguous periods where enough models agree on rain or storm ingredients. Rain amounts and storm
// environment are reported separately.
export function periods(rows,models,key){
 const hit=r=>r.models>0&&r[key]>=Math.min(RULES.rain_agree_models,r.models);
 const out=[];let cur=null;
 for(const r of rows){
  if(hit(r)){if(cur&&Date.parse(r.time_aest+':00Z')-Date.parse(cur.last+':00Z')<=2*3600000){cur.last=r.time_aest;cur.rows.push(r);}else{cur={first:r.time_aest,last:r.time_aest,rows:[r]};out.push(cur);}}
 }
 return out.map(p=>{
  const to=addHours(p.last,1);
  const totals=models.map(m=>{let sum=0,n=0;for(const t of p.rows.map(r=>r.time_aest)){const i=m.series.time.indexOf(t);const v=i<0?null:num(m.series.precipitation?.[i]);if(v!==null){sum+=v;n++;}}return n?round(sum,1):null;}).filter(x=>x!==null);
  const pops=p.rows.map(r=>r.pop_pct).filter(x=>x!==null);
  const dayName=t=>new Date(Date.parse(t.slice(0,10)+'T00:00:00Z')).toLocaleDateString('en-AU',{weekday:'short',timeZone:'UTC'});
  return {from_aest:p.first,to_aest:to,label:dayName(p.first)+' '+clock(p.first)+'–'+(day(to)!==day(p.first)?dayName(to)+' ':'')+clock(to),
   hours:p.rows.length,max_models:Math.max(...p.rows.map(r=>r[key])),
   rain_mm_range:key==='wet_models'&&totals.length?[Math.min(...totals),Math.max(...totals)]:null,
   peak_pop_pct:pops.length?Math.max(...pops):null};
 });
}
// Where the models agree, disagree or lack data, for the day ahead.
export function agreement(whole,models,fromAest,toAest){
 const lines=[];
 const maxima=(whole.models||[]).map(m=>m.temp_max).filter(x=>x!==null);
 if(maxima.length>1){
  const sp=Math.max(...maxima)-Math.min(...maxima);
  const ms=(whole.models||[]).filter(m=>m.temp_max!==null);
  const lo=ms.reduce((a,b)=>b.temp_max<a.temp_max?b:a),hi=ms.reduce((a,b)=>b.temp_max>a.temp_max?b:a);
  lines.push(sp<=RULES.temp_spread_c?'Temperatures: the models agree on the maximum within '+sp+'°.':
   'Temperatures: the models differ by '+sp+'° on the maximum ('+lo.label+' '+lo.temp_max+'° to '+hi.label+' '+hi.temp_max+'°).');
 }
 if(whole.rain)lines.push('Rain: '+whole.rain.charAt(0).toLowerCase()+whole.rain.slice(1)+(whole.rain_amounts?' Totals '+whole.rain_amounts+'.':''));
 if(whole.storms)lines.push('Storm ingredients: '+whole.storms.charAt(0).toLowerCase()+whole.storms.slice(1));
 const missing=[];
 for(const m of models){
  const idx=m.series.time.map((t,i)=>t>=fromAest&&t<toAest?i:-1).filter(i=>i>=0);
  const gone=FIELDS.filter(f=>!idx.some(i=>num(m.series[f]?.[i])!==null));
  if(gone.length)missing.push(m.label+' lacks '+gone.map(f=>f.replace(/_2m|_10m/g,'').replace(/_/g,' ')).join(', '));
 }
 const fallbacks=models.filter(m=>m.source_kind!=='deterministic').map(m=>m.label);
 if(fallbacks.length)lines.push('Fallback: '+fallbacks.join(', ')+' replaced by '+(fallbacks.length>1?'ensemble medians':'an ensemble median')+'.');
 if(models.length<GLANCE_MODEL_COUNT)lines.push('Only '+models.length+' of '+GLANCE_MODEL_COUNT+' models available'+(models.length?' ('+models.map(m=>m.label).join(', ')+')':'')+'.');
 return {lines,missing,fallbacks};
}
// BOM's day forecast, with a plain explanation that never turns chance of rain into chance of storms.
// Thunderstorm wording comes from the town forecast and the district forecast separately, each with its
// own issue time, and BOM's sentences are quoted as written.
const WEEKDAY=d=>new Date(Date.parse(d+'T00:00:00Z')).toLocaleDateString('en-AU',{weekday:'short',timeZone:'UTC'});
export function issuedText(local,today){
 if(!local||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(local))return null;
 const h=Number(local.slice(11,13)),mi=local.slice(14,16);
 const t=(h%12||12)+':'+mi+(h<12?' am':' pm');
 return local.slice(0,10)===today?t:WEEKDAY(local.slice(0,10))+' '+t;
}
export function bomStormLines(src,today){
 if(!src)return {status:'unknown',lines:['BOM forecast unavailable.']};
 const {town,district}=src;
 const tName='BOM '+(town.place?town.place+' ':'')+'town forecast',dName='BOM '+(district.place?district.place+' ':'')+'district forecast';
 const when=x=>{const t=issuedText(x,today);return t?' (issued '+t+')':'';};
 const lines=[];
 if(town.status==='unavailable')lines.push(tName+': not available.');
 else lines.push(tName+when(town.issued_local)+': “'+town.text+'”'+(town.status==='mentioned'?'':' Thunderstorms not mentioned.'));
 if(district.status==='mentioned')lines.push(dName+when(district.issued_local)+': “'+district.storm_sentences.join(' ')+'”');
 else if(district.status==='not_mentioned')lines.push(dName+when(district.issued_local)+': thunderstorms not mentioned.');
 else lines.push(dName+': not available to check.');
 const status=town.status==='mentioned'?'town':district.status==='mentioned'?'district_only':
  town.status==='not_mentioned'&&district.status==='not_mentioned'?'none':'unknown';
 if(status==='district_only')lines.push('The town forecast does not mention thunderstorms but the district forecast does. The district forecast covers the whole district, so it does not say whether storms will reach '+(town.place||'this town')+'.');
 else if(status==='none')lines.push('Neither BOM forecast mentions thunderstorms. That is BOM\'s wording, not a guarantee that none will form.');
 else if(status==='unknown'&&town.status==='not_mentioned')lines.push('The district forecast could not be checked, so BOM\'s thunderstorm outlook is incomplete.');
 return {status,lines};
}
export function bomLine(bomDay,today=null){
 if(!bomDay)return null;
 const bits=[];
 if(bomDay.chance_of_rain_percent!==null&&bomDay.chance_of_rain_percent!==undefined)bits.push(bomDay.chance_of_rain_percent+'% chance of rain');
 if(bomDay.rain_range)bits.push(bomDay.rain_range);
 const src=bomDay.storm_sources||stormSources({town:bomDay.town||null,precis:bomDay.precis,townIssued:bomDay.issued_local||null,
  district:bomDay.district||null,districtText:bomDay.district_text,districtIssued:null,districtChecked:!!bomDay.district_text});
 const storm=bomStormLines(src,today);
 return {date_aest:bomDay.date_aest,precis:bomDay.precis||null,min_c:bomDay.min_c??null,max_c:bomDay.max_c??null,
  chance_of_rain_percent:bomDay.chance_of_rain_percent??null,rain_range:bomDay.rain_range||null,
  storm_mentioned:!!bomDay.storm_mentioned,district_text:bomDay.district_text||null,
  storm_sources:src,storm_status:storm.status,storm_mentioned_district:src.district.status==='mentioned',storm_lines:storm.lines,
  rain_text:bits.length?'BOM: '+bits.join(', ')+'.':null,
  storm_text:storm.lines.join(' ')};
}
// BOM-free explanation for independent output (briefing independent mode, connector). Built only from the
// four models' hourly values in each part; no BOM wording, storm status or figures can reach it (tested).
export function independentExplanation(parts){
 const wetParts=parts.filter(p=>p.resolved&&p.rain&&!/Mostly dry/.test(p.rain));
 const dryParts=parts.filter(p=>p.resolved&&/Mostly dry/.test(p.rain||''));
 const unresolved=parts.filter(p=>!p.resolved);
 const s=[];
 const names=ps=>joinList(ps.map(p=>p.label.toLowerCase()));
 if(wetParts.length&&dryParts.length)s.push('The models show showers in the '+names(wetParts)+', with the '+names(dryParts)+' mostly dry.');
 else if(wetParts.length)s.push('The models show showers at times through the day.');
 else if(dryParts.length)s.push('The models keep the day mostly dry.');
 const stormParts=parts.filter(p=>p.storm_models>=2&&p.storm_ingredients_aest);
 const unstable=parts.filter(p=>p.resolved&&p.storm_check?.status==='instability_only');
 if(stormParts.length)s.push('The models show storm ingredients, mainly in the '+names(stormParts)+'; exact timing and location remain uncertain.');
 else if(unstable.length)s.push('Some models show atmospheric instability in the '+names(unstable)+' without a clear trigger; development at this location is uncertain.');
 if(unresolved.length)s.push('Model guidance does not cover the '+names(unresolved)+'.');
 return s.join(' ')||null;
}
export function headlineExplanation(bom,parts){
 const wetParts=parts.filter(p=>p.resolved&&p.rain&&!/Mostly dry/.test(p.rain));
 const dryParts=parts.filter(p=>p.resolved&&/Mostly dry/.test(p.rain||''));
 const unresolved=parts.filter(p=>!p.resolved);
 const s=[];
 const names=ps=>joinList(ps.map(p=>p.label.toLowerCase()));
 if(wetParts.length&&dryParts.length)s.push('The models show showers in the '+names(wetParts)+', with the '+names(dryParts)+' mostly dry.');
 else if(wetParts.length)s.push('The models show showers at times through the day.');
 else if(dryParts.length)s.push('The models keep the day mostly dry.');
 const stormParts=parts.filter(p=>p.storm_models>=2&&p.storm_ingredients_aest);
 const st=bom?.storm_status??(bom?.storm_mentioned?'town':bom?'none':'unknown');
 if(stormParts.length)s.push((st==='town'||st==='district_only'?'Atmospheric conditions in the models support storms, ':st==='none'?'Although BOM does not mention storms, the models show storm ingredients, ':'The models show storm ingredients, ')+'mainly in the '+names(stormParts)+'; exact timing and location remain uncertain.');
 else{
  // Instability without the routine trigger, in parts still to come: only said with BOM's own storm wording,
  // and the rainfall clause only when most models are dry in those parts.
  const unstable=parts.filter(p=>p.resolved&&p.storm_check?.status==='instability_only');
  const dryMost=unstable.length&&unstable.every(p=>(p.models||[]).filter(m=>(m.rain_mm??0)>=RULES.wet_part_mm).length*2<(p.models||[]).length);
  if((st==='town'||st==='district_only')&&unstable.length)
   s.push('Isolated thunderstorms remain possible in the '+names(unstable)+': BOM mentions them and some models show atmospheric instability'+(dryMost?', although most models favour limited rainfall':'')+'. Development at this location is uncertain.');
  else if(st==='town')s.push('BOM forecasts thunderstorms; the models do not agree on a clear period for them.');
  else if(st==='district_only')s.push('BOM\'s district forecast mentions thunderstorms; the models at this grid point do not agree on a clear period for them.');
 }
 if(unresolved.length)s.push('Model guidance does not cover the '+names(unresolved)+'.');
 return s.join(' ')||null;
}

function decode(data,model){
 const h=data?.hourly;
 if(!Array.isArray(h?.time))return null;
 const series={time:h.time};
 for(const f of glanceFields()){const k=h[f+'_'+model]?f+'_'+model:f;series[f]=h[k]||null;}
 return series.precipitation&&series.precipitation.some(x=>x!==null)?series:null;
}
async function fetchModels(place){
 const base={latitude:String(place.latitude),longitude:String(place.longitude),timezone:'Australia/Brisbane',forecast_days:'3',wind_speed_unit:'kmh'};
 const url=q=>{const u=new URL('https://api.open-meteo.com/v1/forecast');for(const [k,v]of Object.entries({...base,...q}))u.searchParams.set(k,v);return u.toString();};
 const out={},errors=[];let combinedTimedOut=false,combinedSkipped=false;
 try{
  // One attempt with a short wait; a timeout marks the host slow so later requests go straight to the
  // ensemble fallback for a few minutes instead of waiting again.
  const r=await resilientJson(url({models:Object.keys(GLANCE_MODELS).join(','),hourly:glanceFields().join(',')}),{timeoutMs:6000,retries:0,cacheTtl:900,maxBytes:1500000,skipIfSlow:true,markSlowOnTimeout:true,slowKey:'glance-combined'});
  for(const m of Object.keys(GLANCE_MODELS)){const s=decode(r.data,m);if(s)out[m]={series:s,source_kind:'deterministic',fetched_utc:r.fetched_utc};}
 }catch(e){errors.push('combined: '+String(e.message||e).slice(0,110));combinedTimedOut=isTimeout(e);combinedSkipped=!!e?.skipped;}
 await Promise.all(Object.keys(GLANCE_MODELS).filter(m=>!out[m]).map(async m=>{
  try{
   // After a timeout the same host is not asked again per model; only a model missing from an
   // otherwise good combined answer is retried on its own.
   // The reason is kept for diagnostics: a fresh timeout, or skipped because the combined request timed out
   // within the last SLOW_HOLD_MS (5 min).
   if(combinedTimedOut)throw new Error(combinedSkipped?'deterministic skipped: recently slow (combined request timed out earlier)':'deterministic combined request timed out');
   const r=await resilientJson(url({models:m,hourly:glanceFields().join(',')}),{timeoutMs:6000,retries:0,cacheTtl:900,maxBytes:600000,skipIfSlow:true,markSlowOnTimeout:true,slowKey:'glance:'+m});
   const s=decode(r.data,m);if(!s)throw new Error('no values');out[m]={series:s,source_kind:'deterministic',fetched_utc:r.fetched_utc};
  }catch(e){
   try{
    const u=new URL('https://ensemble-api.open-meteo.com/v1/ensemble');
    for(const [k,v]of Object.entries({...base,models:ENSEMBLE[m],hourly:ENS_FIELDS.join(',')}))u.searchParams.set(k,v);
    const r=await resilientJson(u.toString(),{timeoutMs:8000,retries:0,cacheTtl:900,maxBytes:2500000});
    const h=r.data?.hourly;if(!Array.isArray(h?.time))throw new Error('no ensemble times');
    const series={time:h.time,wind_direction_10m:null};
    for(const f of ENS_FIELDS){const keys=Object.keys(h).filter(k=>k===f||new RegExp('^'+f+'_member\\d+$').test(k));
     series[f]=h.time.map((_,i)=>{const v=median(keys.map(k=>num(h[k][i])));return v===null?null:round(v,1);});}
    if(!series.precipitation.some(x=>x!==null))throw new Error('no ensemble rain');
    // Chance of rain from the members themselves: share of members with at least 0.1 mm in the hour.
    const rk=Object.keys(h).filter(k=>k==='precipitation'||/^precipitation_member\d+$/.test(k));
    series.precipitation_probability=h.time.map((_,i)=>{const v=rk.map(k=>num(h[k][i])).filter(x=>x!==null);return v.length>=5?Math.round(100*v.filter(x=>x>=0.1).length/v.length):null;});
    out[m]={series,source_kind:'ensemble_median_fallback',ensemble_model:ENSEMBLE[m],fetched_utc:r.fetched_utc,
     fallback_reason:failureKind(e)||'deterministic_unavailable',fallback_detail:String(e.message||e).slice(0,140)};
   }catch(e2){errors.push(m+': '+String(e.message||e).slice(0,60)+'; ensemble: '+String(e2.message||e2).slice(0,60));}
  }
 }));
 return {models:Object.keys(GLANCE_MODELS).filter(m=>out[m]).map(m=>({model:m,label:GLANCE_MODELS[m],...out[m]})),errors};
}
// Pure assembly, exported for tests.
// One dated day section: BOM first, then model detail, parts and agreement, with its validity window.
export function daySection(title,date,label,partDefs,bomDay,models){
 const parts=partDefs.map(p=>describePart(p,models));
 const from=partDefs.length?partDefs[0].from:date+'T00:00',to=partDefs.length?partDefs[partDefs.length-1].to:addHours(date+'T00:00',30);
 // Whole-day figures cover the calendar day (not the following overnight), from the first remaining hour.
 const dayEnd=addHours(date+'T00:00',24);
 const whole=describePart({id:title.toLowerCase(),label:title,from,to:from<dayEnd?dayEnd:to},models);
 return {date_aest:date,title,label,valid_from_aest:from,valid_to_aest:to,bom:bomDay,
  explanation:headlineExplanation(bomDay,parts),
  explanation_independent:independentExplanation(parts),
  temperature:{bom_min:bomDay?.min_c??null,bom_max:bomDay?.max_c??null,model_max:whole.temp_max??null,warmest_aest:whole.warmest_aest??null,
   warmest_text:whole.warmest_aest?'Warmest around '+clock(whole.warmest_aest)+' in the models.':null},
  conditions:[whole.sky,whole.humidity].filter(Boolean).join(', ')||null,
  rain:{bom:bomDay?.rain_text||null,models:whole.rain||null,detail:whole.rain_detail||null,peak_aest:whole.rain_peak_aest??null,pop_max:whole.pop_max??null},
  wind:{text:whole.wind||null,gust_range_kmh:whole.gust_range_kmh??null,strongest_aest:whole.strongest_wind_aest??null,
   strongest_text:whole.strongest_wind_aest?'Strongest around '+clock(whole.strongest_wind_aest)+'.':null,
   gust_note:'Modelled environmental gusts, not thunderstorm gusts.'},
  storms:{bom:bomDay?bomDay.storm_text:null,bom_lines:bomDay?bomDay.storm_lines:null,bom_status:bomDay?bomDay.storm_status:'unknown',
   models:whole.storms||null,models_check:whole.storm_check||null,period_aest:whole.storm_ingredients_aest??null},
  parts,agreement:agreement(whole,models,from,from<dayEnd?dayEnd:to)};
}
// ECMWF IFS 0.25 open data is 3-hourly up to 144 h (00, 03 … UTC = 10:00, 13:00 … AEST); Open-Meteo interpolates to hourly.
const NATIVE_3H=new Set(['ecmwf_ifs025']);
/**
 * Pure: per-model hourly cloud and pressure at the place's grid point for the next 48 hours (investigation evidence).
 * Total cloud cover is always included (already fetched). Layered cloud and pressure appear only when they were
 * requested. pressure_tendency_3h is derived: the same model's MSL pressure minus its own value three hours earlier.
 */
export function investigationSurface(models,nowAest){
 const times=Array.from({length:48},(_,k)=>addHours(nowAest,k+1));
 const keys=['cloud_cover',...SURFACE_EXTRA_FIELDS];
 const out=models.map(m=>{
  const idx=times.map(t=>m.series.time.indexOf(t));
  const values={};
  for(const k of keys){if(!Array.isArray(m.series[k]))continue;values[k]=idx.map(i=>i<0?null:num(m.series[k][i]));}
  if(Array.isArray(m.series.pressure_msl)){const p=m.series.pressure_msl,T=m.series.time;
   values.pressure_tendency_3h=idx.map(i=>{if(i<0)return null;const j=T.indexOf(addHours(T[i],-3));const a=num(p[i]),b=j<0?null:num(p[j]);return a===null||b===null?null:round(a-b,1);});}
  // Run times are not in this request, so lead time is bounded only by the 48-hour window plus a run up to 12 hours old.
  // UTC hours 00, 03 … are native for every model here; ECMWF's other hours are interpolated; UKMO becomes 3-hourly
  // beyond 54 h lead, so its other hours more than 42 h ahead are unknown. GFS (1-hourly to 120 h) and ICON (to 78 h) are native.
  const native=times.map((t,k)=>{if(m.source_kind!=='deterministic')return 'U';const on3=((hourOf(t)-10)%3+3)%3===0;
   if(on3)return 'N';if(NATIVE_3H.has(m.model))return 'I';if(m.model==='ukmo_global_deterministic_10km'&&k+1>42)return 'U';return 'N';}).join('');
  return {model:m.model,label:m.label,source_kind:m.source_kind,ensemble_model:m.ensemble_model??null,fetched_utc:m.fetched_utc??null,values,resolution:native,
   unavailable:keys.filter(k=>!Array.isArray(m.series[k])||!m.series[k].some(x=>x!==null))};
 });
 return {schema:'surface-1',source:'At a Glance request (Open-Meteo forecast API, one grid point nearest the place centre)',valid_aest:times,
  requested_extras:surfaceExtras,models:out,
  dictionary:{cloud_cover:{unit:'%',type:'direct',definition:'total cloud cover'},cloud_cover_low:{unit:'%',type:'direct',definition:'low cloud cover (Open-Meteo: up to 3 km)'},
   cloud_cover_mid:{unit:'%',type:'direct',definition:'mid cloud cover (Open-Meteo: 3 to 8 km)'},cloud_cover_high:{unit:'%',type:'direct',definition:'high cloud cover (Open-Meteo: above 8 km)'},
   pressure_msl:{unit:'hPa',type:'direct',definition:'mean sea-level pressure'},surface_pressure:{unit:'hPa',type:'direct',definition:'pressure at the model surface (depends on the grid point elevation)'},
   pressure_tendency_3h:{unit:'hPa',type:'derived',definition:'the same model\'s mean sea-level pressure minus its own value three hours earlier (same run, same grid point)'}},
  resolution_legend:'N native model time step; I interpolated by Open-Meteo (ECMWF is 3-hourly); U unknown (ensemble median fallback)',
  note:'Descriptive investigation evidence only: no class, rule or threshold reads these values. Ensemble fallbacks carry total cloud only.'};
}
// Pure assembly, exported for tests.
export function buildGlance({place,models,bom,nowMs,errors=[]}){
 const dp=dayParts(nowMs);
 const bomDays=bom?.days||[];
 const bomToday=bomLine(bomDays.find(d=>d.date_aest===dp.today),dp.today);
 const bomTomorrow=bomLine(bomDays.find(d=>d.date_aest===dp.tomorrow),dp.today);
 const hourly48=Array.from({length:48},(_,k)=>hourRow(models,addHours(dp.now_aest,k+1)));
 return {
  status:models.length===GLANCE_MODEL_COUNT&&models.every(m=>m.source_kind==='deterministic')?'ok':models.length?'partial':'unavailable',
  models_expected:GLANCE_MODEL_COUNT,
  area_name:place.name,now_aest:dp.now_aest,today_aest:dp.today,tomorrow_aest:dp.tomorrow,
  next_hours:nextHours(models,dp.now_aest),
  hourly:hourly48,
  investigation_surface:investigationSurface(models,dp.now_aest),
  rain_periods:periods(hourly48,models,'wet_models'),
  storm_periods:periods(hourly48,models,'storm_models'),
  near_term:dp.parts.map(p=>describePart(p,models)),
  today:daySection('Today',dp.today,dp.today_label,dp.todayParts,bomToday,models),
  tomorrow:daySection('Tomorrow',dp.tomorrow,dp.tomorrow_label,dp.tomorrowParts,bomTomorrow,models),
  bom_today:bomToday,bom_issued_local:bom?.issued_local||null,bom_status:bom?.status||'unavailable',
  bom_district:bom?.district||null,bom_district_issued_local:bom?.district_issued_local||null,bom_district_status:bom?.district_status||(bom?.status==='ok'?'unknown':'unavailable'),
  bom_town:bom?.town||null,
  models:models.map(m=>({model:m.model,label:m.label,source_kind:m.source_kind,ensemble_model:m.ensemble_model||null,fetched_utc:m.fetched_utc||null,
   ...(m.fallback_reason?{fallback_reason:m.fallback_reason,fallback_detail:m.fallback_detail||null}:{})})),
  errors,
  notes:['Model wording comes from ECMWF, GFS, ICON and UKMO hourly values at the same grid point and times; it is guidance, not an official forecast. "Agree" means at least '+RULES.rain_agree_models+' models.',
   'Chance of rain: each model\'s hourly ensemble probability (more than 0.1 mm in an hour). A day part shows the median across models of each model\'s highest hour; the hourly row shows their mean. Neither is a probability of rain over the whole period, and neither is BOM\'s daily chance of rain. "2 of 4 models" describes agreement on measurable rain (at least '+RULES.wet_hour_mm+' mm in an hour), not a probability.',
   'Storm wording separates three things: atmospheric instability (CAPE ≥ '+RULES.storm_cape_jkg+' J/kg in any hour), the routine storm trigger (that CAPE with rain ≥ '+RULES.storm_rain_mm+' mm in the same hour) and missing data. All are at the selected grid point, in ECMWF, GFS, ICON and UKMO, and none is a chance of storms. The experimental severe assessment (/api/severe) is a separate, wider check (several places across the region, shear and lift) and can find supportive conditions this check does not.',
   'BOM thunderstorm wording is reported from the town forecast and the district forecast separately. "Not mentioned" is BOM\'s wording, not a statement that storms cannot occur.',
   'BOM\'s chance of rain is a daily chance of rain, not of thunderstorms. Official BOM warnings take precedence.'],
  attribution:'Model data © Open-Meteo.com (CC BY 4.0) from ECMWF, NOAA and DWD. Forecast © Bureau of Meteorology.'
 };
}
const memo=new Map();
export const DEGRADED_REUSE_MS=2*60000;
export async function forecastGlance({area='toowoomba',nowMs=Date.now(),useCache=true}={}){
 const place=regionOf(area);
 if(!place)return {status:'invalid_area',valid_areas:Object.keys(REGIONS)};
 const key=area+':'+(surfaceExtras?'x:':'')+Math.floor(nowMs/600000);
 // A complete (all deterministic) result is reused for its 10-minute window. A degraded one only for
 // DEGRADED_REUSE_MS, so a single upstream timeout does not pin ensemble fallbacks for up to 10 minutes.
 const hit=useCache?memo.get(key):null;
 if(hit&&(hit.result.status==='ok'||nowMs-hit.at<DEGRADED_REUSE_MS))return hit.result;
 const [m,bom]=await Promise.all([fetchModels(place),bomForecast({area}).catch(e=>({status:'unavailable',reason:String(e.message||e)}))]);
 const result={...buildGlance({place,models:m.models,bom,nowMs,errors:m.errors}),checked_utc:new Date(nowMs).toISOString()};
 if(useCache){memo.clear();memo.set(key,{result,at:nowMs});series.clear();series.set(area,{key,models:m.models});}
 return result;
}
// The model series behind the last glance for an area (same fetch), for read-only per-model comparison.
const series=new Map();
export function glanceModels(area){const s=series.get(area);return s?{models:s.models}:null;}
