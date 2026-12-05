// Technical forecast briefing (post-release audit, item 2): everything a meteorologist, ChatGPT or Claude needs
// to analyse the forecast, assembled from data the app already fetches. No new upstream requests:
//   - per-model hourly surface values: the At a Glance series (appview.modelComparison, same fetch);
//   - per-model CAPE, CIN, lifted index, freezing level, precipitable water, shear, lapse rate and vertical
//     velocity at the centre point: the severe assessment's own request, asked again with the identical URL, which
//     Cloudflare's edge cache answers (cf.cacheEverything, 30 min) without reaching Open-Meteo;
//   - station observations and trends, regional readings, warnings, radar: their existing reuse windows;
//   - local verification: the public accuracy report (no private records).
// Not included: the private independent-engine predictions, and the shadow diagnostics (shadow mode only).
import { modelComparison } from './appview.js';
import { severeAssessment } from './severe.js';
import { fetchDeterministic, SAMPLING, MODELS } from './severe-models.js';
import { samplingFor } from './places.js';
import { stationObservations, regionalObservations } from './observations.js';
import { radarFrames } from './feeds.js';
import { accuracyReport } from './accuracy.js';

const num=x=>x===null||x===undefined||!Number.isFinite(Number(x))?null:Number(x);
const r0=x=>x===null?null:Math.round(x),r1=x=>x===null?null:Math.round(x*10)/10;
const SHORT=Object.freeze({ecmwf_ifs025:'ECMWF',ncep_gfs_seamless:'GFS',dwd_icon_global:'ICON',ukmo_global_deterministic_10km:'UKMO'});
const shortName=m=>SHORT[m]||(MODELS[m]?.label??m);
const clockAest=iso=>{const t=Date.parse(iso??'');if(!Number.isFinite(t))return null;const s=new Date(t+36e6).toISOString();const h=Number(s.slice(11,13));return (h%12||12)+':'+s.slice(14,16)+(h<12?' am':' pm')+' AEST';};
const settle=async p=>{try{return await p();}catch(e){return {status:'unavailable',error:String(e?.message||e).slice(0,160)};}};
const ageMin=(iso,nowMs)=>{const t=Date.parse(iso??'');return Number.isFinite(t)?Math.round((nowMs-t)/60000):null;};
const aest=ms=>new Date(ms+36e6).toISOString().slice(0,16);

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
// Pure: significant disagreements between models, from per-model hourly rows and ingredients.
export function disagreements(perModelHours,ingredients){
 const out=[];
 const by=m=>perModelHours.filter(r=>r.model===m);
 const models=[...new Set(perModelHours.map(r=>r.model))];
 const maxT=models.map(m=>({m,v:Math.max(...by(m).map(r=>r.temperature_c).filter(x=>x!==null))})).filter(x=>Number.isFinite(x.v));
 if(maxT.length>=2){const hi=maxT.reduce((a,b)=>b.v>a.v?b:a),lo=maxT.reduce((a,b)=>b.v<a.v?b:a);
  if(hi.v-lo.v>=3)out.push('Maximum temperature: '+hi.m+' '+r1(hi.v)+'°C vs '+lo.m+' '+r1(lo.v)+'°C ('+r1(hi.v-lo.v)+'° spread).');}
 const rain=models.map(m=>({m,v:by(m).reduce((a,r)=>a+(r.rain_mm??0),0),n:by(m).filter(r=>r.rain_mm!==null).length})).filter(x=>x.n>0);
 const wet=rain.filter(x=>x.v>=5),dry=rain.filter(x=>x.v<0.5);
 if(wet.length&&dry.length)out.push('Rain: '+wet.map(x=>x.m+' '+r1(x.v)+' mm').join(', ')+' vs '+dry.map(x=>x.m+' '+r1(x.v)+' mm').join(', ')+' over the period.');
 const cape=Object.entries(ingredients).map(([m,rows])=>({m,v:Math.max(...rows.map(r=>r.cape_jkg).filter(x=>x!==null))})).filter(x=>Number.isFinite(x.v));
 const big=cape.filter(x=>x.v>=1000),small=cape.filter(x=>x.v<250);
 if(big.length&&small.length)out.push('Instability: peak CAPE '+big.map(x=>x.m+' '+x.v).join(', ')+' J/kg vs '+small.map(x=>x.m+' '+x.v).join(', ')+' J/kg.');
 return out;
}

const INGREDIENT_KEYS=['cape_jkg','cin_jkg','lifted_index','freezing_level_m','pw_mm','shear_10m_500_kmh','shear_850_300_kmh','lapse_700_500_c_per_km','omega_700_pa_s','omega_500_pa_s'];
const SURFACE_KEYS=['temperature_c','rain_mm','pop_percent','humidity_percent','dew_point_c','wind_kmh','gust_kmh','cape_jkg'];

/** Data for the technical briefing. place: APP_PLACES entry. */
export async function technicalData({area,place,env,warnings,nowMs=Date.now(),hours=48}){
 const fromAest=aest(nowMs).slice(0,13)+':00',toAest=aest(nowMs+hours*3600e3).slice(0,13)+':00';
 const cfg=SAMPLING[area]??samplingFor(area);
 const [cmp,sev,obs,regional,radar,acc]=await Promise.all([
  settle(()=>modelComparison({area,hours})),settle(()=>severeAssessment({area})),
  place?.station?settle(()=>stationObservations(place.station,12)):Promise.resolve(null),
  settle(()=>regionalObservations()),settle(()=>radarFrames()),
  env?.WEATHER_DB?settle(()=>accuracyReport(env,{area:'toowoomba',days:90,readOnly:true})):Promise.resolve(null)]);
 // Centre-point ingredients from the severe request (identical URL: answered by the edge cache).
 const ingredients={},ingredientSource={};
 await Promise.all(Object.keys(MODELS).map(async m=>{
  const ran=(sev.models||[]).find(x=>x.model===m);
  const n=shortName(m);
  if(!cfg||ran?.source_kind!=='deterministic'){ingredientSource[n]=ran?.source_kind?'not retrieved (severe assessment used '+ran.source_kind+')':'unavailable in the severe assessment';return;}
  try{const d=await fetchDeterministic(m,cfg.points,undefined,{timeoutMs:4000});ingredients[n]=centreIngredients(d.list[0],fromAest,toAest);ingredientSource[n]='deterministic (severe request, edge cache)';}
  catch(e){ingredientSource[n]='unavailable: '+String(e?.message||e).slice(0,80);}
 }));
 // Same order as the hourly table.
 const ordered={};for(const n of Object.values(SHORT))if(ingredients[n])ordered[n]=ingredients[n];
 const perModelHours=cmp.per_model_hours||[];
 const missing={};
 for(const m of [...new Set(perModelHours.map(r=>r.model))])missing[m]={surface:missingFields(perModelHours.filter(r=>r.model===m),SURFACE_KEYS)};
 for(const [m,rows] of Object.entries(ingredients))(missing[m]??={}).ingredients=missingFields(rows,INGREDIENT_KEYS);
 const v2=acc?.models_v2||null;
 return {
  window_aest:{from:fromAest,to:toAest,hours},
  observations:obs?{status:obs.status,station:obs.station_label,observed_utc:obs.observed_utc??null,age_minutes:obs.observation_age_minutes??null,latest:obs.latest??null,trend_3h:stationTrend(obs.history),error:obs.error??obs.reason??null}:null,
  regional_observations:(regional.station_status||[]).map(s=>({station:s.label,status:s.status,age_minutes:s.observation_age_minutes,temperature_c:s.latest?.temperature_c??null,dew_point_c:s.latest?.dew_point_c??null,
   wind:s.latest?.wind_direction?s.latest.wind_direction+' '+(s.latest.wind_kmh??'?')+' km/h':null,gust_kmh:s.latest?.gust_kmh??null,rain_since_9am_mm:s.latest?.rain_since_9am_mm??null,pressure_msl_hpa:s.latest?.pressure_msl_hpa??null})),
  models:{glance:cmp.models||[],run_times:(cmp.run_times?.models||[]).map(r=>({...r,label:shortName(r.model)})),errors:cmp.errors||[],ingredient_source:ingredientSource},
  per_model_hours:perModelHours,
  ingredients:ordered,
  disagreements:disagreements(perModelHours,ordered),
  agreement:cmp.agreement||null,
  missing_fields:missing,
  storm_environment:sev.status&&sev.status!=='unavailable'?{status:sev.status,experimental:true,daily:(sev.daily||[]).map(d=>({date_aest:d.date_aest,levels:d.levels,labels:d.labels,main_period:d.main_period?.label??null,where:d.where??[]})),
   confidence:sev.confidence??null,thresholds:sev.thresholds??null,note:'Experimental environment classes, not probabilities and not warnings.'}:{status:'unavailable'},
  verification:v2?{scope:acc.scope??null,score_version:v2.score_version??2,comparison:Object.fromEntries(Object.entries(v2.comparison||{}).map(([lead,c])=>[lead,{days_scored:c.days_scored,
   expected_hours_per_day:c.expected_hours_per_day,models:Object.fromEntries(Object.entries(c.models||{}).map(([m,x])=>[m.split('_')[0],{temperature_mae_c:x.mae??null,hours:x.hours??x.n??null}])),ranking:c.ranking?.status??null}])),
   note:'Toowoomba station verification only (public report). Not a measure of accuracy elsewhere.'}:{status:acc?'unavailable':'not_requested'},
  radar:{status:radar.status??'unavailable',newest_frame_utc:radar.newest_frame_utc??null,newest_frame_age_minutes:radar.newest_frame_age_minutes??ageMin(radar.newest_frame_utc,nowMs),
   source:'RainViewer past frames',note:'Past radar only; not analysed for storm motion.'},
  warnings:{status:warnings?.status??'unavailable',feed_ok:warnings?.feed_ok===true,checked_utc:warnings?.checked_utc??null,
   local_active:warnings?.local_active??null,regional_active:warnings?.regional_active??null,errors:(warnings?.errors||[]).slice(0,5),
   active:(warnings?.warnings||[]).filter(w=>w.active).slice(0,10).map(w=>({title:w.title,relevance:w.relevance,issued_utc:w.issued_utc??null}))},
  freshness:{observation_age_minutes:obs?.observation_age_minutes??null,glance_checked_utc:cmp.checked_utc??null,severe_checked_utc:sev.checked_utc??null,
   warnings_checked_utc:warnings?.checked_utc??null,radar_frame_age_minutes:radar.newest_frame_age_minutes??null,
   model_runs:(cmp.run_times?.models||[]).map(r=>({model:r.label,run_init_utc:r.run_init_utc,age_hours:r.run_age_hours,stale:r.stale}))},
  excluded:['independent-engine predictions (private)','shadow diagnostics (shadow mode only)']
 };
}

// Pure: the technical text from technicalData plus the briefing's day facts.
export function technicalText(t,{mode='independent',bomDays=[],comparison=false,warningLine=null}={}){
 const L=[];const fmt=(v,u='')=>v===null||v===undefined?'—':v+u;
 L.push('WINDOW: '+t.window_aest.from+' to '+t.window_aest.to+' AEST ('+t.window_aest.hours+' h)');
 L.push('');L.push('OBSERVATIONS');
 const o=t.observations;
 if(o?.latest){const x=o.latest;L.push('• '+o.station+' ('+fmt(o.age_minutes,' min old')+'): '+fmt(x.temperature_c,'°C')+', dew point '+fmt(x.dew_point_c,'°C')+', RH '+fmt(x.relative_humidity_percent,'%')+', '+(x.wind_direction||'—')+' '+fmt(x.wind_kmh,' km/h')+' gusting '+fmt(x.gust_kmh,' km/h')+', MSLP '+fmt(x.pressure_msl_hpa,' hPa')+', rain since 9 am '+fmt(x.rain_since_9am_mm,' mm'));
  const tr=o.trend_3h;if(tr)L.push('• Trend over '+tr.hours+' h: temperature '+fmt(tr.temperature_change_c,'°')+', dew point '+fmt(tr.dew_point_change_c,'°')+', pressure '+fmt(tr.pressure_change_hpa,' hPa')+', wind '+(tr.wind_then||'—')+' → '+(tr.wind_now||'—'));}
 else L.push('• Station observation unavailable'+(o?.error?' ('+o.error+')':'')+'.');
 for(const s of t.regional_observations)if(s.status==='ok')L.push('  '+s.station+': '+fmt(s.temperature_c,'°C')+', Td '+fmt(s.dew_point_c,'°C')+', '+(s.wind||'—')+', gust '+fmt(s.gust_kmh,' km/h')+', rain '+fmt(s.rain_since_9am_mm,' mm')+', MSLP '+fmt(s.pressure_msl_hpa,' hPa')+' ('+fmt(s.age_minutes,' min')+')');
 else L.push('  '+s.station+': '+s.status);
 L.push('');L.push('MODELS (source, run, retrieval)');
 for(const m of t.models.glance){const run=t.models.run_times.find(r=>r.label===m.label||r.model===m.model);
  L.push('• '+m.label+': '+m.source_kind+(m.fallback_reason?' (fallback: '+m.fallback_reason+')':'')+'; run '+(run?.run_init_utc||'unknown')+(run?.age_hours!=null?' ('+run.age_hours+' h old'+(run.stale?', stale':'')+')':'')+'; retrieved '+(m.fetched_utc||'unknown'));}
 for(const e of t.models.errors)L.push('  error: '+e);
 L.push('');L.push('HOURLY BY MODEL (every 3 h; T °C / rain mm / RH % / Td °C / wind km/h / gust km/h)');
 const models=[...new Set(t.per_model_hours.map(r=>r.model))];
 for(const m of models){L.push('• '+m+':');
  const rows=t.per_model_hours.filter(r=>r.model===m).filter((_,i)=>i%3===0).slice(0,16);
  L.push('  '+rows.map(r=>r.time_aest.slice(8,10)+'/'+r.time_aest.slice(11,13)+'h '+fmt(r.temperature_c)+'/'+fmt(r.rain_mm)+'/'+fmt(r.humidity_percent)+'/'+fmt(r.dew_point_c)+'/'+fmt(r.wind_kmh)+'/'+fmt(r.gust_kmh)).join('  '));}
 L.push('');L.push('INGREDIENTS BY MODEL, CENTRE POINT (every 3 h; CAPE / CIN J/kg, LI, FZL m, PW mm, shear 10m–500 hPa km/h, lapse 700–500 °C/km)');
 for(const [m,rows] of Object.entries(t.ingredients)){L.push('• '+m+':');
  L.push('  '+rows.filter((_,i)=>i%3===0).slice(0,16).map(r=>r.time_aest.slice(8,10)+'/'+r.time_aest.slice(11,13)+'h '+fmt(r.cape_jkg)+'/'+fmt(r.cin_jkg)+' LI '+fmt(r.lifted_index)+' FZL '+fmt(r.freezing_level_m)+' PW '+fmt(r.pw_mm)+' S '+fmt(r.shear_10m_500_kmh)+' Γ '+fmt(r.lapse_700_500_c_per_km)).join('  '));}
 for(const [m,s] of Object.entries(t.models.ingredient_source))if(!/^deterministic/.test(s))L.push('• '+m+': ingredients '+s+'.');
 L.push('');L.push('MODEL DISAGREEMENTS (over the window; the day lines cover each calendar day)');
 if(t.disagreements.length)for(const d of t.disagreements)L.push('• '+d);else L.push('• No large disagreement in temperature, rain or instability over the window.');
 for(const k of ['today','tomorrow'])for(const a of (t.agreement?.[k]?.lines||[]))L.push('• '+k+': '+a);
 L.push('');L.push('STORM ENVIRONMENT (experimental, not a probability, not a warning)');
 if(t.storm_environment.status==='unavailable')L.push('• Unavailable.');
 for(const d of t.storm_environment.daily||[])L.push('• '+d.date_aest+': development '+fmt(d.levels?.development)+', organised '+fmt(d.levels?.organised)+', hail '+fmt(d.levels?.hail)+', wind '+fmt(d.levels?.wind)+', rain '+fmt(d.levels?.rain)+(d.main_period?'; main period '+d.main_period:'')+(d.where.length?'; strongest near '+d.where.join(', '):''));
 if(t.storm_environment.confidence?.label)L.push('• Evidence confidence: '+t.storm_environment.confidence.label);
 if(mode==='bom'||comparison){L.push('');L.push(comparison?'BOM AND INDEPENDENT GUIDANCE SIDE BY SIDE':'BOM FORECAST (© Bureau of Meteorology)');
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
 L.push('• Warnings feed: '+wstate+'; confirmed local: '+(t.warnings.local_active??'—')+', possible regional: '+(t.warnings.regional_active??'—')+'; active: '+(t.warnings.active.length?t.warnings.active.map(w=>w.title.replace(/\s+/g,' ')+' ['+w.relevance+']').join('; '):'none matched'));
 L.push('');L.push('MISSING FIELDS');
 const miss=Object.entries(t.missing_fields).filter(([,x])=>(x.surface||[]).length||(x.ingredients||[]).length);
 if(miss.length)for(const [m,x] of miss)L.push('• '+m+': '+[...(x.surface||[]),...(x.ingredients||[])].join(', '));else L.push('• None over the window.');
 L.push('• Not included: '+t.excluded.join('; ')+'.');
 return L.join('\n');
}
