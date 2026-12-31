// Technical forecast briefing (post-release audit, items 2 and final review 1–3): everything a meteorologist,
// ChatGPT or Claude needs to analyse the forecast, from data the app already fetches.
//   - Per-model hourly surface values: the At a Glance series (appview.modelComparison, same fetch).
//   - Per-model CAPE, CIN, lifted index, freezing level, precipitable water, shear, lapse rate and vertical
//     velocity at the centre point: the severe assessment's own lists, kept in memory for this isolate
//     (severe.severeRawLists). Only if they are absent is the identical URL asked again, and then the response's
//     cf-cache-status is reported (HIT = Cloudflare's edge answered; anything else = a real upstream request).
//   - Station observations and trends, regional readings, warnings, radar: their existing reuse windows.
//   - Local verification: the public accuracy report. Seven-day: the daily outlook (three models).
// Each section names its own source, run and fallback state; the surface and ingredient sources can differ.
// Not included: the private independent-engine predictions, and the shadow diagnostics (shadow mode only).
import { modelComparison } from './appview.js';
import { severeAssessment, severeRawLists } from './severe.js';
import { fetchDeterministic, SAMPLING, MODELS } from './severe-models.js';
import { samplingFor } from './places.js';
import { stationObservations, regionalObservations, currentObservations } from './observations.js';
import { radarFrames } from './feeds.js';
import { accuracyReport } from './accuracy.js';

const num=x=>x===null||x===undefined||!Number.isFinite(Number(x))?null:Number(x);
const r0=x=>x===null?null:Math.round(x),r1=x=>x===null?null:Math.round(x*10)/10;
const SHORT=Object.freeze({ecmwf_ifs025:'ECMWF',ncep_gfs_seamless:'GFS',dwd_icon_global:'ICON',ukmo_global_deterministic_10km:'UKMO'});
const shortName=m=>SHORT[m]||(MODELS[m]?.label??m);
const glanceShort=l=>String(l||'').split(' ')[0];
const clockAest=iso=>{const t=Date.parse(iso??'');if(!Number.isFinite(t))return null;const s=new Date(t+36e6).toISOString();const h=Number(s.slice(11,13));return (h%12||12)+':'+s.slice(14,16)+(h<12?' am':' pm')+' AEST';};
const settle=async p=>{try{return await p();}catch(e){return {status:'unavailable',error:String(e?.message||e).slice(0,160)};}};
const ageMin=(iso,nowMs)=>{const t=Date.parse(iso??'');return Number.isFinite(t)?Math.round((nowMs-t)/60000):null;};
const aest=ms=>new Date(ms+36e6).toISOString().slice(0,16);
const addDays=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400e3).toISOString().slice(0,10);
export const HOURLY_LIMIT_HOURS=48;

/** Pure: the validity window of each period, and the part of it hourly model data can cover. */
export function technicalWindow(period,nowMs){
 const nowH=aest(nowMs).slice(0,13)+':00',today=nowH.slice(0,10),tomorrow=addDays(today,1);
 const h48=aest(nowMs+HOURLY_LIMIT_HOURS*3600e3).slice(0,13)+':00';
 const w={today:{from:nowH,to:tomorrow+'T00:00',label:'rest of today'},
  tomorrow:{from:tomorrow+'T00:00',to:addDays(today,2)+'T00:00',label:'tomorrow, full day'},
  next48:{from:nowH,to:h48,label:'rolling 48 hours'},
  week:{from:nowH,to:addDays(today,7)+'T00:00',label:'seven days'}}[period]||null;
 if(!w)return technicalWindow('today',nowMs);
 const hourlyTo=w.to<h48?w.to:h48;
 const hours=Math.round((Date.parse(w.to+':00Z')-Date.parse(w.from+':00Z'))/3600e3);
 return {period,...w,hours,hourly_from:w.from,hourly_to:hourlyTo,hourly_hours:Math.round((Date.parse(hourlyTo+':00Z')-Date.parse(w.from+':00Z'))/3600e3),
  hourly_limited:hourlyTo<w.to,
  note:hourlyTo<w.to?'Hourly model values and atmospheric diagnostics cover only the first '+HOURLY_LIMIT_HOURS+' hours ('+w.from+' to '+hourlyTo+' AEST); later days use the daily outlook only.':null};
}

// Vector difference of two winds (speed km/h, direction degrees FROM), in km/h.
export function bulkShear(s1,d1,s2,d2){
 if([s1,d1,s2,d2].some(v=>v===null))return null;
 const u=(s,d)=>-s*Math.sin(d*Math.PI/180),v=(s,d)=>-s*Math.cos(d*Math.PI/180);
 return Math.hypot(u(s2,d2)-u(s1,d1),v(s2,d2)-v(s1,d1));
}
// Pure: the centre point's hourly ingredients for one model, over [fromAest, toAest).
export function centreIngredients(point,fromAest,toAest){
 const h=point?.hourly||{},t=h.time||[];
 const g=(k,i)=>num(h[k]?.[i]);
 const rows=[];
 for(let i=0;i<t.length;i++){
  if(t[i]<fromAest||t[i]>=toAest)continue;
  const t7=g('temperature_700hPa',i),t5=g('temperature_500hPa',i),z7=g('geopotential_height_700hPa',i),z5=g('geopotential_height_500hPa',i);
  rows.push({time_aest:t[i],cape_jkg:r0(g('cape',i)),cin_jkg:r0(g('convective_inhibition',i)),lifted_index:r1(g('lifted_index',i)),
   freezing_level_m:r0(g('freezing_level_height',i)),pw_mm:r1(g('total_column_integrated_water_vapour',i)),
   shear_10m_500_kmh:r0(bulkShear(g('wind_speed_10m',i),g('wind_direction_10m',i),g('wind_speed_500hPa',i),g('wind_direction_500hPa',i))),
   shear_850_300_kmh:r0(bulkShear(g('wind_speed_850hPa',i),g('wind_direction_850hPa',i),g('wind_speed_300hPa',i),g('wind_direction_300hPa',i))),
   lapse_700_500_c_per_km:t7!==null&&t5!==null&&z7!==null&&z5!==null&&z5>z7?r1((t7-t5)/((z5-z7)/1000)):null,
   omega_700_pa_s:r1(g('vertical_velocity_700hPa',i)),omega_500_pa_s:r1(g('vertical_velocity_500hPa',i))});
 }
 return rows;
}
// Pure: fields that are null in every hour, per model (so a reader knows what is missing, not zero).
export function missingFields(rows,keys){return keys.filter(k=>rows.length&&rows.every(r=>r[k]===null||r[k]===undefined));}
// Pure: trend over the station history (newest first): change across about 3 hours.
export function stationTrend(history){
 if(!Array.isArray(history)||history.length<2)return null;
 const now=history[0],t0=Date.parse(now.time_utc);
 const past=history.find(r=>t0-Date.parse(r.time_utc)>=170*60000)||history[history.length-1];
 const d=k=>num(now[k])!==null&&num(past[k])!==null?r1(now[k]-past[k]):null;
 return {from_utc:past.time_utc,to_utc:now.time_utc,hours:r1((t0-Date.parse(past.time_utc))/3600000),
  temperature_change_c:d('temperature_c'),dew_point_change_c:d('dew_point_c'),pressure_change_hpa:d('pressure_msl_hpa'),
  wind_then:past.wind_direction?past.wind_direction+' '+(past.wind_kmh??'?')+' km/h':null,wind_now:now.wind_direction?now.wind_direction+' '+(now.wind_kmh??'?')+' km/h':null};
}

// Pure: one field compared across models on identical valid hours only. byModel: {model: [{time_aest, [key]}]}.
// A model needs values for at least `minShare` of the window's hours to take part; the comparison then uses
// only the hours where every taking-part model has a value, and needs at least `minHours` of them.
export function comparable(byModel,key,windowHours,{minShare=0.8,minHours=3}={}){
 const vals={};
 for(const [m,rows] of Object.entries(byModel)){const v={};for(const r of rows){const x=num(r[key]);if(x!==null)v[r.time_aest]=x;}vals[m]=v;}
 const need=Math.max(minHours,Math.ceil(windowHours*minShare));
 const used=Object.keys(vals).filter(m=>Object.keys(vals[m]).length>=need);
 const excluded=Object.keys(vals).filter(m=>!used.includes(m)).map(m=>({model:m,hours:Object.keys(vals[m]).length}));
 const hours=used.length?Object.keys(vals[used[0]]).filter(t=>used.every(m=>t in vals[m])).sort():[];
 const assessable=used.length>=2&&hours.length>=minHours;
 return {key,assessable,models:used,excluded,hours,window_hours:windowHours,values:Object.fromEntries(used.map(m=>[m,hours.map(t=>vals[m][t])]))};
}
// Pure: significant disagreements, each on identical valid hours; says when agreement cannot be assessed.
export function disagreements(perModelHours,ingredients,windowHours){
 const by={};for(const r of perModelHours)(by[r.model]??=[]).push(r);
 const out={lines:[],assessed:{},not_assessed:[],notes:[]};
 const note=(c,label)=>{
  if(c.excluded.length)out.notes.push(label+': '+c.excluded.map(e=>e.model+' ('+e.hours+' of '+windowHours+' h with data)').join(', ')+' left out for incomplete data.');
  if(!c.assessable)out.not_assessed.push(label+' (fewer than two models with comparable hours)');
  out.assessed[label]=c.assessable?c.hours.length:0;
 };
 const t=comparable(by,'temperature_c',windowHours);note(t,'temperature');
 if(t.assessable){const mx=t.models.map(m=>({m,v:Math.max(...t.values[m])}));const hi=mx.reduce((a,b)=>b.v>a.v?b:a),lo=mx.reduce((a,b)=>b.v<a.v?b:a);
  if(hi.v-lo.v>=3)out.lines.push('Maximum temperature over '+t.hours.length+' common hours: '+hi.m+' '+r1(hi.v)+'°C vs '+lo.m+' '+r1(lo.v)+'°C ('+r1(hi.v-lo.v)+'° spread).');}
 const r=comparable(by,'rain_mm',windowHours);note(r,'rain');
 if(r.assessable){const tot=r.models.map(m=>({m,v:r.values[m].reduce((a,b)=>a+b,0)}));
  // Totals are over the same complete hours for every model, so "dry" means measured dry in those hours.
  const wet=tot.filter(x=>x.v>=5),dry=tot.filter(x=>x.v<0.5);
  if(wet.length&&dry.length)out.lines.push('Rain over '+r.hours.length+' common hours: '+wet.map(x=>x.m+' '+r1(x.v)+' mm').join(', ')+' vs '+dry.map(x=>x.m+' '+r1(x.v)+' mm').join(', ')+'.');}
 const c=comparable(ingredients,'cape_jkg',windowHours);note(c,'instability (CAPE)');
 if(c.assessable){const pk=c.models.map(m=>({m,v:Math.max(...c.values[m])}));const big=pk.filter(x=>x.v>=1000),small=pk.filter(x=>x.v<250);
  if(big.length&&small.length)out.lines.push('Instability over '+c.hours.length+' common hours: peak CAPE '+big.map(x=>x.m+' '+x.v).join(', ')+' J/kg vs '+small.map(x=>x.m+' '+x.v).join(', ')+' J/kg.');}
 return out;
}

const INGREDIENT_KEYS=['cape_jkg','cin_jkg','lifted_index','freezing_level_m','pw_mm','shear_10m_500_kmh','shear_850_300_kmh','lapse_700_500_c_per_km','omega_700_pa_s','omega_500_pa_s'];
const SURFACE_KEYS=['temperature_c','rain_mm','pop_percent','humidity_percent','dew_point_c','cloud_percent','wind_kmh','wind_dir_deg','gust_kmh','cape_jkg'];

/** Data for the technical briefing. place: APP_PLACES entry; period: today | tomorrow | next48 | week. */
export async function technicalData({area,place,env,warnings,outlook=null,period='today',nowMs=Date.now()}){
 const win=technicalWindow(period,nowMs);
 const cfg=SAMPLING[area]??samplingFor(area);
 const [cmp,sev,obs,regional,radar,acc]=await Promise.all([
  settle(()=>modelComparison({area,hours:HOURLY_LIMIT_HOURS})),settle(()=>severeAssessment({area})),
  place?.station?settle(()=>currentObservations(place.station,12)):Promise.resolve(null),
  settle(()=>regionalObservations()),settle(()=>radarFrames()),
  env?.WEATHER_DB?settle(()=>accuracyReport(env,{area:'toowoomba',days:90,readOnly:true})):Promise.resolve(null)]);
 const inWin=r=>r.time_aest>=win.hourly_from&&r.time_aest<win.hourly_to;
 const perModelHours=(cmp.per_model_hours||[]).filter(inWin);
 // Ingredients: the severe assessment's own lists (same computation as its checked_utc); else the identical URL.
 const raw=severeRawLists(area);
 const sevAt=Date.parse(sev.checked_utc??'');
 const ingredients={},ingredientSource={};
 await Promise.all(Object.keys(MODELS).map(async m=>{
  const n=shortName(m),ran=(sev.models||[]).find(x=>x.model===m);
  const base={model:n,severe_source_kind:ran?.source_kind??null,run_init_utc:ran?.run?.run_init_utc??null,run_age_hours:ran?.run?.age_hours??null,run_stale:ran?.run?.stale??null,
   severe_fetched_utc:ran?.fetched_utc??null,fallback:ran?.ensemble_model?{ensemble_model:ran.ensemble_model,reason:ran.reason??null}:null};
  if(!cfg||ran?.source_kind!=='deterministic'){ingredientSource[n]={...base,status:'not_retrieved',detail:ran?.source_kind?'the severe assessment used '+ran.source_kind+' for this model; no centre-point deterministic ingredients':'unavailable in the severe assessment'};return;}
  const kept=raw[m];
  if(kept&&kept.at===sevAt){ingredients[n]=centreIngredients(kept.list[0],win.hourly_from,win.hourly_to);
   ingredientSource[n]={...base,status:'ok',via:'severe assessment data in memory (no request)',upstream_cache_status:kept.cache_status};return;}
  try{const d=await fetchDeterministic(m,cfg.points,undefined,{timeoutMs:4000});ingredients[n]=centreIngredients(d.list[0],win.hourly_from,win.hourly_to);
   const hit=d.meta?.cache_status==='HIT';
   ingredientSource[n]={...base,status:'ok',via:hit?'identical URL answered by Cloudflare edge cache (HIT; no upstream request)':'identical URL re-requested (cache '+(d.meta?.cache_status||'none')+'; counts as an upstream request)',upstream_cache_status:d.meta?.cache_status??null,fetched_utc:d.meta?.fetched_utc??null};}
  catch(e){ingredientSource[n]={...base,status:'unavailable',detail:String(e?.message||e).slice(0,100)};}
 }));
 const ordered={};for(const n of Object.values(SHORT))if(ingredients[n])ordered[n]=ingredients[n];
 const missing={};
 for(const m of [...new Set(perModelHours.map(r=>r.model))])missing[m]={surface:missingFields(perModelHours.filter(r=>r.model===m),SURFACE_KEYS)};
 for(const [m,rows] of Object.entries(ordered))(missing[m]??={}).ingredients=missingFields(rows,INGREDIENT_KEYS);
 const v2=acc?.models_v2||null;
 const sevDaily=(sev.daily||[]).filter(d=>d.date_aest>=win.from.slice(0,10)&&d.date_aest<win.to.slice(0,10)||d.date_aest===win.from.slice(0,10));
 return {
  window_aest:win,
  observations:obs?{status:obs.status,station:obs.station_label,observed_utc:obs.observed_utc??null,age_minutes:obs.observation_age_minutes??null,latest:obs.latest??null,trend_3h:stationTrend(obs.history),error:obs.error??obs.reason??null,
   ...(obs.field_fallbacks?{field_fallbacks:obs.field_fallbacks}:{})}:null,
  regional_observations:(regional.station_status||[]).map(s=>({station:s.label,status:s.status,age_minutes:s.observation_age_minutes,temperature_c:s.latest?.temperature_c??null,dew_point_c:s.latest?.dew_point_c??null,
   wind:s.latest?.wind_direction?s.latest.wind_direction+' '+(s.latest.wind_kmh??'?')+' km/h':null,gust_kmh:s.latest?.gust_kmh??null,rain_since_9am_mm:s.latest?.rain_since_9am_mm??null,pressure_msl_hpa:s.latest?.pressure_msl_hpa??null})),
  // Two sources, each with its own provenance: surface hourly (At a Glance) and ingredients (severe assessment).
  surface_source:{source:'At a Glance request',checked_utc:cmp.checked_utc??null,models:(cmp.models||[]).map(m=>({model:glanceShort(m.label),source_kind:m.source_kind,ensemble_model:m.ensemble_model??null,
   fallback_reason:m.fallback_reason??null,retrieved_utc:m.fetched_utc??null,run_init_utc:null,run_note:'run time not requested by At a Glance; not inferred from the severe assessment'})),errors:cmp.errors||[]},
  ingredient_source:{source:'Severe assessment request (six sampled points; centre point shown)',checked_utc:sev.checked_utc??null,models:ingredientSource},
  per_model_hours:perModelHours,
  ingredients:ordered,
  disagreements:disagreements(perModelHours,ordered,win.hourly_hours),
  agreement:period==='today'?{today:cmp.agreement?.today??null}:period==='tomorrow'?{tomorrow:cmp.agreement?.tomorrow??null}:cmp.agreement||null,
  missing_fields:missing,
  daily_outlook:period==='week'&&outlook?.days?{status:outlook.status,models:outlook.models_with_data||[],days:outlook.days.slice(0,7).map(d=>({date_aest:d.date_aest,models:(d.models||[]).map(m=>({model:SHORT[m.model]||m.model,source_kind:m.source_kind,max_c:m.max_c,min_c:m.min_c,rain_mm:m.rain_mm,gust_kmh:m.gust_kmh,status:m.status}))}))}:null,
  storm_environment:sev.status&&sev.status!=='unavailable'?{status:sev.status,experimental:true,daily:sevDaily.map(d=>({date_aest:d.date_aest,levels:d.levels,labels:d.labels,main_period:d.main_period?.label??null,where:d.where??[]})),
   confidence:sev.confidence??null,thresholds:sev.thresholds??null,covers_hours:HOURLY_LIMIT_HOURS,note:'Experimental environment classes, not probabilities and not warnings; the assessment covers the next '+HOURLY_LIMIT_HOURS+' hours.'}:{status:'unavailable'},
  verification:v2?{scope:acc.scope??null,score_version:v2.score_version??2,comparison:Object.fromEntries(Object.entries(v2.comparison||{}).map(([lead,c])=>[lead,{days_scored:c.days_scored,
   expected_hours_per_day:c.expected_hours_per_day,models:Object.fromEntries(Object.entries(c.models||{}).map(([m,x])=>[m.split('_')[0],{temperature_mae_c:x.mae??null,hours:x.hours??x.n??null}])),ranking:c.ranking?.status??null}])),
   note:'Toowoomba station verification only (public report). Not a measure of accuracy elsewhere.'}:{status:acc?'unavailable':'not_requested'},
  radar:{status:radar.status??'unavailable',newest_frame_utc:radar.newest_frame_utc??null,newest_frame_age_minutes:radar.newest_frame_age_minutes??ageMin(radar.newest_frame_utc,nowMs),
   source:'RainViewer past frames',note:'Past radar only; not analysed for storm motion.'},
  warnings:{status:warnings?.status??'unavailable',feed_ok:warnings?.feed_ok===true,checked_utc:warnings?.checked_utc??null,
   local_active:warnings?.local_active??null,regional_active:warnings?.regional_active??null,errors:(warnings?.errors||[]).slice(0,5),
   active:(warnings?.warnings||[]).filter(w=>w.active).slice(0,10).map(w=>({title:w.title,relevance:w.relevance,issued_utc:w.issued_utc??null}))},
  freshness:{observation_age_minutes:obs?.observation_age_minutes??null,glance_checked_utc:cmp.checked_utc??null,severe_checked_utc:sev.checked_utc??null,
   warnings_checked_utc:warnings?.checked_utc??null,radar_frame_age_minutes:radar.newest_frame_age_minutes??null},
  excluded:['independent-engine predictions (private)','shadow diagnostics (shadow mode only)']
 };
}

// Pure: the station's own reading, then any rain from another station on its own attributed line.
// A missing rain value stays missing (—); it is never filled, zeroed or combined with another station's total.
export function observationLines(o){
 const fmt=(v,u='')=>v===null||v===undefined?'—':v+u,x=o.latest,L=[];
 L.push('• '+o.station+' ('+fmt(o.age_minutes,' min old')+'): '+fmt(x.temperature_c,'°C')+', dew point '+fmt(x.dew_point_c,'°C')+', RH '+fmt(x.relative_humidity_percent,'%')+', '+(x.wind_direction||'—')+' '+fmt(x.wind_kmh,' km/h')+' gusting '+fmt(x.gust_kmh,' km/h')+', MSLP '+fmt(x.pressure_msl_hpa,' hPa')+', rain since 9 am '+fmt(x.rain_since_9am_mm,' mm'));
 const rf=o.field_fallbacks?.rain_since_9am_mm;
 if(rf)L.push('• '+(rf.status==='alternative_station'?rf.display+' ('+rf.observation_age_minutes+' min old; '+o.station+' rain missing)':o.station+': rain since 9 am unavailable; no suitable alternative station')+'.');
 return L;
}

// Pure: the technical text. detail 'compact' = every 3 hours; 'full' = every hour with every field.
export function technicalText(t,{mode='independent',bomDays=[],comparison=false,warningLine=null,detail='compact'}={}){
 const L=[];const fmt=(v,u='')=>v===null||v===undefined?'—':v+u;
 const w=t.window_aest;
 L.push('VALIDITY: '+w.label+', '+w.from+' to '+w.to+' AEST ('+w.hours+' h)');
 if(w.hourly_limited)L.push('LIMITATION: '+w.note);
 L.push('');L.push('OBSERVATIONS');
 const o=t.observations;
 if(o?.latest){L.push(...observationLines(o));
  const tr=o.trend_3h;if(tr)L.push('• Trend over '+tr.hours+' h: temperature '+fmt(tr.temperature_change_c,'°')+', dew point '+fmt(tr.dew_point_change_c,'°')+', pressure '+fmt(tr.pressure_change_hpa,' hPa')+', wind '+(tr.wind_then||'—')+' → '+(tr.wind_now||'—'));}
 else L.push('• Station observation unavailable'+(o?.error?' ('+o.error+')':'')+'.');
 for(const s of t.regional_observations)if(s.status==='ok')L.push('  '+s.station+': '+fmt(s.temperature_c,'°C')+', Td '+fmt(s.dew_point_c,'°C')+', '+(s.wind||'—')+', gust '+fmt(s.gust_kmh,' km/h')+', rain '+fmt(s.rain_since_9am_mm,' mm')+', MSLP '+fmt(s.pressure_msl_hpa,' hPa')+' ('+fmt(s.age_minutes,' min')+')');
 else L.push('  '+s.station+': '+s.status);
 L.push('');L.push('SOURCES');
 L.push('• Surface hourly values: '+t.surface_source.source+(t.surface_source.checked_utc?', checked '+clockAest(t.surface_source.checked_utc):'')+'. Run times are not requested by this source.');
 for(const m of t.surface_source.models)L.push('  '+m.model+': '+m.source_kind+(m.ensemble_model?' ('+m.ensemble_model+')':'')+(m.fallback_reason?', fallback because '+m.fallback_reason:'')+'; retrieved '+(clockAest(m.retrieved_utc)||'unknown'));
 for(const e of t.surface_source.errors)L.push('  error: '+e);
 L.push('• Ingredients: '+t.ingredient_source.source+(t.ingredient_source.checked_utc?', checked '+clockAest(t.ingredient_source.checked_utc):'')+'.');
 for(const [m,s] of Object.entries(t.ingredient_source.models))L.push('  '+m+': '+(s.severe_source_kind||'unavailable')+(s.fallback?' ('+s.fallback.ensemble_model+')':'')+'; run '+(s.run_init_utc||'unknown')+(s.run_age_hours!=null?' ('+s.run_age_hours+' h old'+(s.run_stale?', stale':'')+')':'')+'; '+(s.status==='ok'?s.via:s.status+(s.detail?': '+s.detail:'')));
 const models=[...new Set(t.per_model_hours.map(r=>r.model))];
 const pick=rows=>detail==='full'?rows:rows.filter((_,i)=>i%3===0);
 const hh=r=>r.time_aest.slice(8,10)+'/'+r.time_aest.slice(11,13)+'h';
 L.push('');
 // No surface rows (the At a Glance request failed or returned nothing for this period): say so, never an empty table.
 const noHourly=!models.length?'• No hourly surface values for this period: the At a Glance request returned none'+(t.surface_source.errors.length?' ('+t.surface_source.errors.join('; ')+')':'')+'. This is a data gap, not calm or dry weather.':null;
 if(detail==='full'){
  L.push('HOURLY BY MODEL, EVERY HOUR (T °C / rain mm / ensemble rain chance % / RH % / Td °C / cloud % / wind km/h from ° / gust km/h / CAPE J/kg)');
  if(noHourly)L.push(noHourly);
  for(const m of models){L.push('• '+m+':');for(const r of t.per_model_hours.filter(x=>x.model===m))L.push('  '+hh(r)+' '+fmt(r.temperature_c)+' / '+fmt(r.rain_mm)+' / '+fmt(r.pop_percent)+' / '+fmt(r.humidity_percent)+' / '+fmt(r.dew_point_c)+' / '+fmt(r.cloud_percent)+' / '+fmt(r.wind_kmh)+' from '+fmt(r.wind_dir_deg)+' / '+fmt(r.gust_kmh)+' / '+fmt(r.cape_jkg));}
  L.push('');L.push('INGREDIENTS BY MODEL, CENTRE POINT, EVERY HOUR (CAPE / CIN J/kg / LI / FZL m / PW mm / shear 10m–500 hPa / shear 850–300 hPa km/h / lapse 700–500 °C/km / ω700 / ω500 Pa/s)');
  for(const [m,rows] of Object.entries(t.ingredients)){L.push('• '+m+':');for(const r of rows)L.push('  '+hh(r)+' '+fmt(r.cape_jkg)+' / '+fmt(r.cin_jkg)+' / '+fmt(r.lifted_index)+' / '+fmt(r.freezing_level_m)+' / '+fmt(r.pw_mm)+' / '+fmt(r.shear_10m_500_kmh)+' / '+fmt(r.shear_850_300_kmh)+' / '+fmt(r.lapse_700_500_c_per_km)+' / '+fmt(r.omega_700_pa_s)+' / '+fmt(r.omega_500_pa_s));}
 }else{
  L.push('HOURLY BY MODEL (every 3 h; T °C / rain mm / RH % / Td °C / wind km/h / gust km/h; full hourly copy: detail=full)');
  if(noHourly)L.push(noHourly);
  for(const m of models){L.push('• '+m+':');L.push('  '+pick(t.per_model_hours.filter(r=>r.model===m)).slice(0,24).map(r=>hh(r)+' '+fmt(r.temperature_c)+'/'+fmt(r.rain_mm)+'/'+fmt(r.humidity_percent)+'/'+fmt(r.dew_point_c)+'/'+fmt(r.wind_kmh)+'/'+fmt(r.gust_kmh)).join('  '));}
  L.push('');L.push('INGREDIENTS BY MODEL, CENTRE POINT (every 3 h; CAPE / CIN J/kg, LI, FZL m, PW mm, shear 10m–500 hPa km/h, lapse 700–500 °C/km)');
  for(const [m,rows] of Object.entries(t.ingredients)){L.push('• '+m+':');
   L.push('  '+pick(rows).slice(0,24).map(r=>hh(r)+' '+fmt(r.cape_jkg)+'/'+fmt(r.cin_jkg)+' LI '+fmt(r.lifted_index)+' FZL '+fmt(r.freezing_level_m)+' PW '+fmt(r.pw_mm)+' S '+fmt(r.shear_10m_500_kmh)+' Γ '+fmt(r.lapse_700_500_c_per_km)).join('  '));}
 }
 if(t.daily_outlook){L.push('');L.push('DAILY OUTLOOK, SEVEN DAYS ('+(t.daily_outlook.models.map(m=>SHORT[m]||m).join(', ')||'models unavailable')+'; daily values, no hourly diagnostics beyond 48 h)');
  for(const d of t.daily_outlook.days)L.push('• '+d.date_aest+': '+d.models.map(m=>m.model+(m.status==='ok'?' max '+fmt(m.max_c,'°')+' min '+fmt(m.min_c,'°')+' rain '+fmt(m.rain_mm,' mm')+' gust '+fmt(m.gust_kmh,' km/h'):' unavailable')+(m.source_kind&&m.source_kind!=='deterministic'?' ['+m.source_kind+']':'')).join('; '));}
 L.push('');L.push('MODEL DISAGREEMENTS (identical valid hours only)');
 const d=t.disagreements;
 for(const x of d.lines)L.push('• '+x);
 for(const n of d.notes)L.push('• '+n);
 if(d.not_assessed.length)L.push('• Agreement could not be assessed for: '+d.not_assessed.join('; ')+'.');
 if(!d.lines.length&&!d.not_assessed.length)L.push('• No large disagreement in temperature, rain or instability over the common hours ('+Object.entries(d.assessed).map(([k,v])=>k+' '+v+' h').join(', ')+').');
 else if(!d.lines.length&&Object.values(d.assessed).some(v=>v))L.push('• No large disagreement where it could be assessed ('+Object.entries(d.assessed).filter(([,v])=>v).map(([k,v])=>k+' '+v+' h').join(', ')+').');
 for(const [k,v] of Object.entries(t.agreement||{}))for(const a of (v?.lines||[]))L.push('• '+k+' (calendar day): '+a);
 L.push('');L.push('STORM ENVIRONMENT (experimental, not a probability, not a warning; covers the next '+(t.storm_environment.covers_hours||48)+' hours)');
 if(t.storm_environment.status==='unavailable')L.push('• Unavailable.');
 for(const x of t.storm_environment.daily||[])L.push('• '+x.date_aest+': development '+fmt(x.levels?.development)+', organised '+fmt(x.levels?.organised)+', hail '+fmt(x.levels?.hail)+', wind '+fmt(x.levels?.wind)+', rain '+fmt(x.levels?.rain)+(x.main_period?'; main period '+x.main_period:'')+(x.where.length?'; strongest near '+x.where.join(', '):''));
 if(t.storm_environment.confidence?.label)L.push('• Evidence confidence: '+t.storm_environment.confidence.label);
 if(mode==='bom'||comparison){L.push('');L.push(comparison?'BOM AND INDEPENDENT GUIDANCE SIDE BY SIDE':'BOM FORECAST (© Bureau of Meteorology)');
  if(!bomDays.length)L.push('• No BOM day in this period.');
  for(const b of bomDays){L.push('• '+b.date+': BOM “'+(b.bom_precis||'unavailable')+'”, min '+fmt(b.bom_min,'°C')+', max '+fmt(b.bom_max,'°C')+', '+(b.bom_rain_chance!==null?b.bom_rain_chance+'% chance of rain':'chance of rain unavailable')+(b.bom_rain_range?' ('+b.bom_rain_range+')':'')+', thunderstorms '+(b.bom_storm?'mentioned':'not mentioned'));
   if(comparison)L.push('  Models: max around '+fmt(b.model_max,'°C')+'; '+(b.model_rain?b.model_rain.replace(/[.\s]+$/,''):'rain guidance unavailable')+'; storm environment level '+fmt(b.storm_level)+(b.bom_max!==null&&b.model_max!==null?'; max difference (models − BOM) '+r1(b.model_max-b.bom_max)+'°':''));}}
 L.push('');L.push('LOCAL VERIFICATION');
 const v=t.verification;
 if(v.comparison){for(const [lead,c] of Object.entries(v.comparison))L.push('• '+lead+' ('+c.days_scored+' days, '+c.expected_hours_per_day+' h/day): '+Object.entries(c.models).map(([m,x])=>m+' MAE '+fmt(x.temperature_mae_c,'°C')).join(', ')+(c.ranking?'; ranking '+c.ranking:''));L.push('• '+v.note);}
 else L.push('• Not available here.');
 L.push('');L.push('RADAR AND WARNINGS');
 L.push('• Radar: '+t.radar.status+', newest frame '+fmt(t.radar.newest_frame_age_minutes,' min old')+' ('+t.radar.source+'; past frames only).');
 if(warningLine)L.push('• Summary: '+warningLine);
 const wstate=!t.warnings.feed_ok?'NOT CHECKED ('+t.warnings.status+')':String(t.warnings.status).startsWith('partial')?'PARTLY CHECKED ('+t.warnings.status+'; failed sources: '+((t.warnings.errors||[]).map(e=>String(e).slice(0,60)).join('; ')||'not named')+'), checked '+(clockAest(t.warnings.checked_utc)||t.warnings.checked_utc):'checked '+(clockAest(t.warnings.checked_utc)||t.warnings.checked_utc);
 L.push('• Warnings feed: '+wstate+'; confirmed local: '+(t.warnings.local_active??'—')+', possible regional: '+(t.warnings.regional_active??'—')+'; active: '+(t.warnings.active.length?t.warnings.active.map(x=>x.title.replace(/\s+/g,' ')+' ['+x.relevance+']').join('; '):'none matched'));
 L.push('');L.push('MISSING FIELDS');
 const miss=Object.entries(t.missing_fields).filter(([,x])=>(x.surface||[]).length||(x.ingredients||[]).length);
 if(miss.length)for(const [m,x] of miss)L.push('• '+m+': '+[...(x.surface||[]),...(x.ingredients||[])].join(', '));else L.push('• None over the window.');
 L.push('• Not included: '+t.excluded.join('; ')+'.');
 return L.join('\n');
}
