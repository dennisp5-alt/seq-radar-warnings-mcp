// Forecast at a glance: next few hours, tonight and tomorrow by day part, for the Now screen.
// One combined Open-Meteo request for ECMWF, GFS and ICON (per-model and ensemble fallbacks only on
// failure), plus the official BOM town forecast. Wording is generated from the data by fixed rules;
// nothing here is a probability, and BOM's chance of rain is never presented as a chance of storms.
import { resilientJson } from './resilience.js';
import { REGIONS } from './diagnostics.js';
import { bomForecast } from './bomforecast.js';

export const GLANCE_MODELS=Object.freeze({ecmwf_ifs025:'ECMWF',ncep_gfs_seamless:'GFS',dwd_icon_global:'ICON'});
const ENSEMBLE={ecmwf_ifs025:'ecmwf_ifs025_ensemble',ncep_gfs_seamless:'ncep_gefs_seamless',dwd_icon_global:'icon_global_eps'};
const FIELDS=['temperature_2m','precipitation','wind_speed_10m','wind_direction_10m','wind_gusts_10m','cape'];
const ENS_FIELDS=['temperature_2m','precipitation','wind_speed_10m','wind_gusts_10m','cape'];
// Rule constants, in one place for review.
export const RULES=Object.freeze({
 wet_hour_mm:0.2,       // an hour with at least this much modelled rain counts as wet
 wet_part_mm:0.5,       // a day part with at least this total counts as showing rain
 storm_cape_jkg:500,    // storm ingredients: CAPE at least this with rain in the same hour
 storm_rain_mm:0.5,
 amounts_differ_ratio:3,// wettest model total ≥ 3× driest wet total → "amounts differ"
 wind_stronger_kmh:15,  // gusts rising by this much over the next hours → "winds strengthening"
 temp_change_c:3
});
const num=x=>x!==null&&x!==undefined&&Number.isFinite(Number(x))?Number(x):null;
const round=(x,n=0)=>x===null?null:Number(x.toFixed(n));
const median=a=>{const s=a.filter(x=>x!==null).sort((x,y)=>x-y);if(!s.length)return null;const m=Math.floor(s.length/2);return s.length%2?s[m]:(s[m-1]+s[m])/2;};
export const aestNow=ms=>new Date(ms+10*3600000);
const iso=d=>d.toISOString().slice(0,16);
const addHours=(t,h)=>iso(new Date(Date.parse(t+':00Z')+h*3600000));
const day=t=>t.slice(0,10);
const hourOf=t=>Number(t.slice(11,13));

// Day parts relative to the current Brisbane time. Hours are local "YYYY-MM-DDTHH:00" strings.
export function dayParts(nowMs){
 const now=aestNow(nowMs),h=now.getUTCHours();
 const today=iso(now).slice(0,10)+'T00:00';
 const at=(base,hh)=>addHours(base,hh);
 const cur=iso(now).slice(0,13)+':00';
 // Before 6 am the day ahead is still today's date; from 6 am it is tomorrow.
 const tomorrow=h<6?today:at(today,24);
 const focusTitle=h<6?'Today':'Tomorrow';
 const parts=[];
 if(h<6)parts.push({id:'rest_of_tonight',label:'Rest of tonight',from:cur,to:at(today,6)});
 else if(h<18)parts.push({id:'rest_of_today',label:'Rest of today',from:cur,to:at(today,18)},{id:'tonight',label:'Tonight',from:at(today,18),to:at(today,30)});
 else parts.push({id:'tonight',label:'Tonight',from:cur,to:at(today,30)});
 const tLabel=new Date(Date.parse(tomorrow+':00Z')).toLocaleDateString('en-AU',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'});
 const tomorrowParts=[
  {id:'morning',label:'Morning',span:'6 am–midday',from:at(tomorrow,6),to:at(tomorrow,12)},
  {id:'afternoon',label:'Afternoon',span:'midday–6 pm',from:at(tomorrow,12),to:at(tomorrow,18)},
  {id:'evening',label:'Evening',span:'6 pm–midnight',from:at(tomorrow,18),to:at(tomorrow,24)},
  {id:'overnight',label:'Overnight',span:'midnight–6 am',from:at(tomorrow,24),to:at(tomorrow,30)}];
 return {now_aest:cur,today:day(today),tomorrow:day(tomorrow),tomorrow_label:tLabel,focus_title:focusTitle,parts,tomorrowParts};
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
 const maxT=temps.length?Math.max(...temps):null;
 const warmest=maxT===null?null:series.time[idx.find(i=>g('temperature_2m',i)===maxT)];
 const peakGust=gusts.length?gusts.reduce((a,b)=>b.v>a.v?b:a):null;
 return {hours:rainIdx.length,expected,complete:rainIdx.length===expected,rain_mm:round(rain,1),wet_hours:wet,
  peak_rain_time:peakI!==null&&g('precipitation',peakI)>=RULES.wet_hour_mm?series.time[peakI]:null,
  temp_min:temps.length?round(Math.min(...temps)):null,temp_max:maxT===null?null:round(maxT),warmest_time:warmest,
  gust_max:peakGust?round(peakGust.v):null,gust_time:peakGust?.t||null,
  wind_mean:speeds.length?round(speeds.reduce((a,b)=>a+b,0)/speeds.length):null,wind_dir:dir===null?null:compass(dir),
  storm_hours:storm,has_cape:idx.some(i=>g('cape',i)!==null)};
}
// Plain-English description of one day part from all available models.
export function describePart(part,models){
 const avail=models.map(m=>({m,s:modelSpan(m.series,part.from,part.to)})).filter(x=>x.s);
 const n=avail.length;
 const out={id:part.id,label:part.label,span:part.span||null,from_aest:part.from,to_aest:part.to,models_with_data:n,
  models:avail.map(x=>({model:x.m.model,label:x.m.label,source_kind:x.m.source_kind,rain_mm:x.s.rain_mm,temp_max:x.s.temp_max,temp_min:x.s.temp_min,gust_max:x.s.gust_max,storm_hours:x.s.storm_hours.length}))};
 if(!n){out.summary='Model guidance does not cover this period.';out.resolved=false;return out;}
 out.resolved=true;
 const wet=avail.filter(x=>x.s.rain_mm>=RULES.wet_part_mm);
 const peakTimes=wet.map(x=>x.s.peak_rain_time).filter(Boolean);
 const spreadH=peakTimes.length>1?(Math.max(...peakTimes.map(t=>Date.parse(t+':00Z')))-Math.min(...peakTimes.map(t=>Date.parse(t+':00Z'))))/3600000:0;
 const peakMid=peakTimes.length?median(peakTimes.map(t=>Date.parse(t+':00Z'))):null;
 const peakT=peakMid===null?null:iso(new Date(Math.round(peakMid/3600000)*3600000));
 let rain;
 if(!wet.length)rain='Mostly dry in the models.';
 else{
  const amounts=wet.map(x=>x.s.rain_mm);
  const differ=Math.max(...amounts)>=RULES.amounts_differ_ratio*Math.min(...amounts)&&Math.max(...amounts)>=2;
  const when=peakT?(spreadH<=3?', most likely '+timeWord(peakT):', though the models differ on timing'):'';
  if(wet.length===n)rain=(n===1?'The available model shows':n===2?'Both available models show':'All three models show')+' showers or rain'+when+'.'+(differ?' They differ on how much will fall.':'');
  else rain=wet.length+' of '+n+' models show showers'+when+'; the others are mostly dry.';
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
 const capeKnown=avail.some(x=>x.s.has_cape);
 let storms=null;
 if(stormy.length){
  const first=stormy.map(x=>Date.parse(x.s.storm_hours[0]+':00Z'));
  const close=(Math.max(...first)-Math.min(...first))/3600000<=3;
  const mid=iso(new Date(Math.round(median(first)/3600000)*3600000));
  storms=stormy.length>=2&&close?'Models agree storm ingredients are present, mainly '+timeWord(mid)+'.':
   stormy.length>=2?'Some models show storm ingredients, but at different times.':
   'One model shows storm ingredients; the others do not.';
  out.storm_ingredients_aest=stormy.length>=2&&close?mid:null;
 }else if(capeKnown)storms='No storm ingredients in the models for this period.';
 out.storms=storms;out.storm_models=stormy.length;
 const fallbacks=avail.filter(x=>x.m.source_kind!=='deterministic').length;
 out.summary=[rain,storms&&stormy.length?storms:null].filter(Boolean).join(' ');
 if(fallbacks)out.source_note=fallbacks+' of '+n+' models are ensemble-median fallbacks.';
 if(avail.some(x=>!x.s.complete))out.incomplete=true;
 return out;
}
// Next few hours: an hourly timeline from model medians and short trend statements.
export function nextHours(models,fromAest,hours=6){
 const times=Array.from({length:hours},(_,k)=>addHours(fromAest,k+1));
 const rows=times.map(t=>{
  const vals=models.map(m=>{const i=m.series.time.indexOf(t);return i<0?null:{temp:num(m.series.temperature_2m?.[i]),rain:num(m.series.precipitation?.[i]),
   gust:num(m.series.wind_gusts_10m?.[i]),wind:num(m.series.wind_speed_10m?.[i]),cape:num(m.series.cape?.[i])};}).filter(Boolean);
  const rains=vals.map(v=>v.rain).filter(x=>x!==null);
  return {time_aest:t,label:clock(t),models:rains.length,temp_c:round(median(vals.map(v=>v.temp))),
   rain_mm:rains.length?round(median(rains),1):null,wet_models:rains.filter(r=>r>=RULES.wet_hour_mm).length,
   gust_kmh:round(median(vals.map(v=>v.gust))),wind_kmh:round(median(vals.map(v=>v.wind))),
   storm_models:vals.filter(v=>(v.cape??-1)>=RULES.storm_cape_jkg&&(v.rain??-1)>=RULES.storm_rain_mm).length};
 });
 const ok=rows.filter(r=>r.models>0);
 const lines=[];
 if(!ok.length)return {rows,summary:['Model guidance for the next few hours is unavailable.']};
 const early=ok.slice(0,2),late=ok.slice(-3);
 const wetShare=rs=>rs.length?rs.reduce((s,r)=>s+r.wet_models/r.models,0)/rs.length:0;
 const e=wetShare(early),l=wetShare(late);
 if(e<0.34&&l>=0.5)lines.push('Showers may develop, most likely after '+late.find(r=>r.wet_models/r.models>=0.5).label+'.');
 else if(e>=0.5&&l<0.34)lines.push('Showers are expected to ease over the next few hours.');
 else if(e>=0.5&&l>=0.5)lines.push('Showers or rain are likely to continue in the models.');
 else if(ok.some(r=>r.wet_models>0))lines.push('Mostly dry, though one model shows a passing shower.');
 else lines.push('No rain in the models for the next few hours.');
 const t0=ok[0].temp_c,t1=ok[ok.length-1].temp_c;
 if(t0!==null&&t1!==null&&Math.abs(t1-t0)>=RULES.temp_change_c)lines.push('Temperatures '+(t1>t0?'rising':'falling')+' to about '+t1+'°.');
 const g=ok.map(r=>r.gust_kmh).filter(x=>x!==null);
 if(g.length>1&&Math.max(...g)-g[0]>=RULES.wind_stronger_kmh)lines.push('Winds strengthening, modelled gusts to about '+Math.max(...g)+' km/h.');
 const st=ok.filter(r=>r.storm_models>=2);
 if(st.length)lines.push('Models show storm ingredients from about '+st[0].label+'.');
 else if(ok.some(r=>r.storm_models===1))lines.push('One model shows storm ingredients; the others do not.');
 return {rows,summary:lines};
}
// BOM's day forecast, with a plain explanation that never turns chance of rain into chance of storms.
export function bomLine(bomDay){
 if(!bomDay)return null;
 const bits=[];
 if(bomDay.chance_of_rain_percent!==null&&bomDay.chance_of_rain_percent!==undefined)bits.push(bomDay.chance_of_rain_percent+'% chance of rain');
 if(bomDay.rain_range)bits.push(bomDay.rain_range);
 return {date_aest:bomDay.date_aest,precis:bomDay.precis||null,min_c:bomDay.min_c??null,max_c:bomDay.max_c??null,
  chance_of_rain_percent:bomDay.chance_of_rain_percent??null,rain_range:bomDay.rain_range||null,
  storm_mentioned:!!bomDay.storm_mentioned,district_text:bomDay.district_text||null,
  rain_text:bits.length?'BOM: '+bits.join(', ')+'.':null,
  storm_text:bomDay.storm_mentioned?'BOM forecasts thunderstorms.':'BOM does not mention thunderstorms.'};
}
export function headlineExplanation(bom,parts){
 const wetParts=parts.filter(p=>p.resolved&&p.rain&&!/Mostly dry/.test(p.rain));
 const dryParts=parts.filter(p=>p.resolved&&/Mostly dry/.test(p.rain||''));
 const unresolved=parts.filter(p=>!p.resolved);
 const s=[];
 if(wetParts.length&&dryParts.length)s.push('The models keep the '+dryParts.map(p=>p.label.toLowerCase()).join(' and ')+' mostly dry, with showers more likely in the '+wetParts.map(p=>p.label.toLowerCase()).join(' and ')+'.');
 else if(wetParts.length)s.push('The models show showers at times through the day.');
 else if(dryParts.length)s.push('The models keep the day mostly dry.');
 const stormParts=parts.filter(p=>p.storm_models>=2&&p.storm_ingredients_aest);
 if(stormParts.length)s.push((bom?.storm_mentioned?'Atmospheric conditions in the models support storms, ':'Although BOM does not mention storms, the models show storm ingredients, ')+'mainly in the '+stormParts.map(p=>p.label.toLowerCase()).join(' and ')+'; exact timing and location remain uncertain.');
 else if(bom?.storm_mentioned)s.push('BOM forecasts thunderstorms; the models do not agree on a clear period for them.');
 if(unresolved.length)s.push('Model guidance does not cover the '+unresolved.map(p=>p.label.toLowerCase()).join(' and ')+'.');
 return s.join(' ')||null;
}

function decode(data,model){
 const h=data?.hourly;
 if(!Array.isArray(h?.time))return null;
 const series={time:h.time};
 for(const f of FIELDS){const k=h[f+'_'+model]?f+'_'+model:f;series[f]=h[k]||null;}
 return series.precipitation&&series.precipitation.some(x=>x!==null)?series:null;
}
async function fetchModels(place){
 const base={latitude:String(place.latitude),longitude:String(place.longitude),timezone:'Australia/Brisbane',forecast_days:'3',wind_speed_unit:'kmh'};
 const url=q=>{const u=new URL('https://api.open-meteo.com/v1/forecast');for(const [k,v]of Object.entries({...base,...q}))u.searchParams.set(k,v);return u.toString();};
 const out={},errors=[];
 try{
  const r=await resilientJson(url({models:Object.keys(GLANCE_MODELS).join(','),hourly:FIELDS.join(',')}),{timeoutMs:9000,retries:1,cacheTtl:900,maxBytes:1500000});
  for(const m of Object.keys(GLANCE_MODELS)){const s=decode(r.data,m);if(s)out[m]={series:s,source_kind:'deterministic',fetched_utc:r.fetched_utc};}
 }catch(e){errors.push('combined: '+String(e.message||e).slice(0,90));}
 await Promise.all(Object.keys(GLANCE_MODELS).filter(m=>!out[m]).map(async m=>{
  try{
   const r=await resilientJson(url({models:m,hourly:FIELDS.join(',')}),{timeoutMs:7000,retries:0,cacheTtl:900,maxBytes:600000});
   const s=decode(r.data,m);if(!s)throw new Error('no values');out[m]={series:s,source_kind:'deterministic',fetched_utc:r.fetched_utc};
  }catch(e){
   try{
    const u=new URL('https://ensemble-api.open-meteo.com/v1/ensemble');
    for(const [k,v]of Object.entries({...base,models:ENSEMBLE[m],hourly:ENS_FIELDS.join(',')}))u.searchParams.set(k,v);
    const r=await resilientJson(u.toString(),{timeoutMs:9000,retries:0,cacheTtl:900,maxBytes:2500000});
    const h=r.data?.hourly;if(!Array.isArray(h?.time))throw new Error('no ensemble times');
    const series={time:h.time,wind_direction_10m:null};
    for(const f of ENS_FIELDS){const keys=Object.keys(h).filter(k=>k===f||new RegExp('^'+f+'_member\\d+$').test(k));
     series[f]=h.time.map((_,i)=>{const v=median(keys.map(k=>num(h[k][i])));return v===null?null:round(v,1);});}
    if(!series.precipitation.some(x=>x!==null))throw new Error('no ensemble rain');
    out[m]={series,source_kind:'ensemble_median_fallback',ensemble_model:ENSEMBLE[m],fetched_utc:r.fetched_utc};
   }catch(e2){errors.push(m+': '+String(e.message||e).slice(0,60)+'; ensemble: '+String(e2.message||e2).slice(0,60));}
  }
 }));
 return {models:Object.keys(GLANCE_MODELS).filter(m=>out[m]).map(m=>({model:m,label:GLANCE_MODELS[m],...out[m]})),errors};
}
// Pure assembly, exported for tests.
export function buildGlance({place,models,bom,nowMs,errors=[]}){
 const dp=dayParts(nowMs);
 const bomDays=bom?.days||[];
 const bomToday=bomLine(bomDays.find(d=>d.date_aest===dp.today));
 const bomTomorrow=bomLine(bomDays.find(d=>d.date_aest===dp.tomorrow));
 const near=dp.parts.map(p=>describePart(p,models));
 const tomorrowParts=dp.tomorrowParts.map(p=>describePart(p,models));
 const whole=describePart({id:'tomorrow',label:'Tomorrow',from:dp.tomorrowParts[0].from.slice(0,10)+'T00:00',to:dp.tomorrowParts[3].from},models);
 return {
  status:models.length===3&&models.every(m=>m.source_kind==='deterministic')?'ok':models.length?'partial':'unavailable',
  area_name:place.name,now_aest:dp.now_aest,today_aest:dp.today,tomorrow_aest:dp.tomorrow,
  next_hours:nextHours(models,dp.now_aest),
  near_term:near,
  tomorrow:{date_aest:dp.tomorrow,title:dp.focus_title,label:dp.tomorrow_label,bom:bomTomorrow,
   explanation:headlineExplanation(bomTomorrow,tomorrowParts),
   temperature:{bom_min:bomTomorrow?.min_c??null,bom_max:bomTomorrow?.max_c??null,model_max:whole.temp_max??null,warmest_aest:whole.warmest_aest??null,
    warmest_text:whole.warmest_aest?'Warmest around '+clock(whole.warmest_aest)+' in the models.':null},
   rain:{bom:bomTomorrow?.rain_text||null,models:whole.rain||null,peak_aest:whole.rain_peak_aest??null},
   wind:{text:whole.wind||null,gust_range_kmh:whole.gust_range_kmh??null,strongest_aest:whole.strongest_wind_aest??null,
    strongest_text:whole.strongest_wind_aest?'Strongest around '+clock(whole.strongest_wind_aest)+'.':null,
    gust_note:'Modelled environmental gusts, not thunderstorm gusts.'},
   storms:{bom:bomTomorrow?bomTomorrow.storm_text:null,models:whole.storms||null,period_aest:whole.storm_ingredients_aest??null},
   parts:tomorrowParts},
  bom_today:bomToday,bom_issued_local:bom?.issued_local||null,bom_status:bom?.status||'unavailable',
  models:models.map(m=>({model:m.model,label:m.label,source_kind:m.source_kind,ensemble_model:m.ensemble_model||null,fetched_utc:m.fetched_utc||null})),
  errors,
  notes:['Model wording comes from ECMWF, GFS and ICON hourly values at one grid point; it is guidance, not an official forecast.',
   '"Storm ingredients" means modelled instability (CAPE ≥ '+RULES.storm_cape_jkg+' J/kg) with modelled rain in the same hour; it is not a chance of storms.',
   'BOM\'s chance of rain is a chance of rain, not of thunderstorms. Official BOM warnings take precedence.'],
  attribution:'Model data © Open-Meteo.com (CC BY 4.0) from ECMWF, NOAA and DWD. Forecast © Bureau of Meteorology.'
 };
}
const memo=new Map();
export async function forecastGlance({area='toowoomba',nowMs=Date.now(),useCache=true}={}){
 const place=REGIONS[area];
 if(!place)return {status:'invalid_area',valid_areas:Object.keys(REGIONS)};
 const key=area+':'+Math.floor(nowMs/600000);
 if(useCache&&memo.has(key))return memo.get(key);
 const [m,bom]=await Promise.all([fetchModels(place),bomForecast({area}).catch(e=>({status:'unavailable',reason:String(e.message||e)}))]);
 const result={...buildGlance({place,models:m.models,bom,nowMs,errors:m.errors}),checked_utc:new Date(nowMs).toISOString()};
 if(useCache){memo.clear();memo.set(key,result);}
 return result;
}
