// Severe-thunderstorm environment calculations. Pure functions only: no network, no clock
// unless passed in, so every rule here can be unit tested and independently reviewed.
//
// Principles (see SEVERE_METHOD.md):
// - Never invent a field. A value a provider did not supply is null and labelled 'unavailable'.
// - Every value carries a type: direct | calculated | approximation | estimated | observed | unavailable.
// - Assessments are qualitative ingredient classes, not probabilities, and never override BOM warnings.

export const LEVELS=Object.freeze([
 'Limited evidence','Some supportive ingredients','Elevated potential','Strongly supportive environment'
]);
export const INSUFFICIENT='Insufficient information';
export const levelLabel=l=>l===null||l===undefined?INSUFFICIENT:LEVELS[Math.max(0,Math.min(3,l))];

// One table of thresholds so a meteorologist can review and tune them in one place.
// [some, elevated, strong] for each ingredient. Sources: commonly used Australian/US forecaster
// ingredient ranges (BOM severe-storm training material, SPC mesoanalysis guidance). They are
// starting points for review, NOT validated for south-east Queensland.
export const THRESHOLDS=Object.freeze({
 cape_jkg:{some:250,elevated:1000,strong:2000,note:'Model CAPE (provider definition varies: surface-based or most-unstable).'},
 lifted_index_c:{some:-1,elevated:-3,strong:-6,note:'Lower is more unstable. Used only when CAPE is missing.'},
 cin_strong_cap_jkg:{value:100,note:'|CIN| above this lowers development by one class (capping inversion).'},
 dew_point_min_c:{value:10,note:'Surface dew point below this caps development at "some" (too dry for sustained storms).'},
 bulk_shear_0_6km_kmh:{some:37,elevated:56,strong:74,note:'≈20, 30, 40 knots: multicell, organised multicell/supercell-supportive, strongly supercell-supportive.'},
 lapse_rate_700_500_c_per_km:{some:6.5,elevated:7.0,strong:7.5,note:'Steep mid-level lapse rates support hail growth.'},
 freezing_level_agl_m:{favourable_below:4300,note:'Lower freezing level above ground helps hail reach the ground unmelted.'},
 precipitable_water_mm:{some:30,elevated:40,strong:50,note:'Column moisture for heavy rain.'},
 wind_700hpa_kmh:{some:40,elevated:55,strong:75,note:'Mid-level wind available to be mixed down in downdrafts.'},
 dry_subcloud_spread_c:{value:15,note:'Surface T−Td at or above this (high cloud base) favours evaporative downbursts.'},
 slow_storm_motion_kmh:{value:20,note:'Mean 850–300 hPa wind at or below this suggests slow storms and rain accumulation.'},
 model_rain_signal_mm:{value:0.5,note:'Modelled hourly rain within ±1 h at the point: model has convection or lift.'},
 ascent_700hpa_ms:{value:0.05,note:'Upward vertical velocity at 700 hPa (positive = upward; checked against model rain) treated as ascent.'},
 persistence_hours:{value:2,note:'A class must hold for at least this many hours at a point to count.'}
});

// BOM's severe thunderstorm criteria (Bureau of Meteorology). Used to describe hazards and to verify.
export const BOM_SEVERE_CRITERIA=Object.freeze([
 'Hailstones 2 cm in diameter or larger',
 'Wind gusts of 90 km/h or stronger',
 'Heavy rainfall which may lead to flash flooding',
 'Tornadoes'
]);

export const num=x=>x!==null&&x!==undefined&&x!==''&&Number.isFinite(Number(x))?Number(x):null;
export const round=(x,n=1)=>x===null||x===undefined||!Number.isFinite(x)?null:Number(x.toFixed(n));

// Meteorological wind (direction the wind blows FROM, degrees) to u/v components.
export function toVector(speed,dir){
 const s=num(speed),d=num(dir);
 if(s===null||d===null)return null;
 const r=d*Math.PI/180;
 return {u:-s*Math.sin(r),v:-s*Math.cos(r)};
}
export function fromVector(vec){
 if(!vec)return null;
 const speed=Math.hypot(vec.u,vec.v);
 let dir=Math.atan2(-vec.u,-vec.v)*180/Math.PI;
 if(dir<0)dir+=360;
 return {speed_kmh:round(speed),from_deg:speed<0.05?null:Math.round(dir)%360};
}
export function vectorDifference(a,b){
 return a&&b?round(Math.hypot(b.u-a.u,b.v-a.v)):null;
}
// Linear interpolation of a wind vector to a height (m above sea level) from levels sorted by height.
export function windAtHeight(levels,heightAsl){
 const ok=levels.filter(l=>l.vec&&num(l.z)!==null).sort((a,b)=>a.z-b.z);
 for(let i=0;i<ok.length-1;i++){
  const lo=ok[i],hi=ok[i+1];
  if(heightAsl>=lo.z&&heightAsl<=hi.z){
   const f=(heightAsl-lo.z)/(hi.z-lo.z);
   return {u:lo.vec.u+f*(hi.vec.u-lo.vec.u),v:lo.vec.v+f*(hi.vec.v-lo.vec.v)};
  }
 }
 return null;
}
// 700–500 hPa lapse rate in °C/km from model temperature and geopotential height.
export function lapseRate(t700,t500,z700,z500){
 const a=num(t700),b=num(t500),za=num(z700),zb=num(z500);
 if([a,b,za,zb].includes(null)||zb<=za)return null;
 return round((a-b)/((zb-za)/1000),2);
}
// Height (m ASL) where temperature crosses 0 °C, interpolated between pressure levels.
export function freezingLevelFromProfile(profile){
 const p=profile.filter(x=>num(x.t)!==null&&num(x.z)!==null).sort((a,b)=>a.z-b.z);
 if(p.length<2)return null;
 if(p[0].t<=0)return null; // below the lowest level used: not resolvable from these levels
 for(let i=0;i<p.length-1;i++){
  if(p[i].t>0&&p[i+1].t<=0)return round(p[i].z+(p[i].t/(p[i].t-p[i+1].t))*(p[i+1].z-p[i].z),0);
 }
 return null;
}
// Espy approximation of the lifted condensation level: ≈125 m per °C of dew point depression.
export function lclEstimate(t,td){
 const a=num(t),b=num(td);
 if(a===null||b===null||b>a+0.5)return null;
 return round(125*Math.max(0,a-b),0);
}

const v=(value,type,unit,method)=>({value:value===null||value===undefined?null:value,
 type:value===null||value===undefined?'unavailable':type,unit,...(method?{method}:{})});

// Derive one hour at one point from a provider's hourly arrays. Missing inputs stay null.
export function deriveHour(h,i,elevation){
 const g=k=>num(h[k]?.[i]);
 const vec=lvl=>toVector(g('wind_speed_'+lvl),g('wind_direction_'+lvl));
 const sfc=toVector(g('wind_speed_10m'),g('wind_direction_10m'));
 const elev=num(elevation);
 const levels=[850,700,600,500,400,300].map(p=>({p,z:g('geopotential_height_'+p+'hPa'),t:g('temperature_'+p+'hPa'),vec:vec(p+'hPa')}));
 const L=Object.fromEntries(levels.map(l=>[l.p,l]));
 // True 0–6 km bulk shear needs the wind at 6 km above ground; interpolate between the
 // pressure levels that bracket it. Without geopotential height it is not attempted.
 let shear06=null;
 if(sfc&&elev!==null){
  const w6=windAtHeight(levels,elev+6000);
  shear06=w6?vectorDifference(sfc,w6):null;
 }
 const approx500=vectorDifference(sfc,L[500].vec);
 const low=vectorDifference(sfc,L[850].vec);
 const lowDepth=elev!==null&&L[850].z!==null?round((L[850].z-elev)/1000,1):null;
 const meanParts=[850,700,500,300].map(p=>L[p].vec);
 const mean=meanParts.every(Boolean)?fromVector({u:meanParts.reduce((s,x)=>s+x.u,0)/4,v:meanParts.reduce((s,x)=>s+x.v,0)/4}):null;
 const fzlDirect=g('freezing_level_height');
 const fzlCalc=fzlDirect===null?freezingLevelFromProfile(levels.filter(l=>[850,700,600,500].includes(l.p))):null;
 const fzl=fzlDirect??fzlCalc;
 const t2=g('temperature_2m'),td2=g('dew_point_2m');
 const w700=L[700].vec?fromVector(L[700].vec):null;
 return {
  time_aest:h.time[i],
  cape_jkg:g('cape'),cin_jkg:g('convective_inhibition'),lifted_index_c:g('lifted_index'),
  temp_c:t2,dew_point_c:td2,dew_point_850_c:g('dew_point_850hPa'),
  precip_mm:g('precipitation'),gust_kmh:g('wind_gusts_10m'),pw_mm:g('total_column_integrated_water_vapour'),
  lapse_700_500:lapseRate(L[700].t,L[500].t,L[700].z,L[500].z),
  shear_0_6km_kmh:shear06,shear_10m_500hpa_kmh:approx500,
  shear_low_kmh:low,shear_low_depth_km:lowDepth,
  fzl_asl_m:fzl,fzl_type:fzlDirect!==null?'direct':fzlCalc!==null?'calculated':'unavailable',
  fzl_agl_m:fzl!==null&&elev!==null?round(fzl-elev,0):null,
  lcl_m:lclEstimate(t2,td2),spread_c:t2!==null&&td2!==null?round(t2-td2):null,
  mean_wind:mean,wind_700_kmh:w700?w700.speed_kmh:null,wind_300_kmh:L[300].vec?fromVector(L[300].vec).speed_kmh:null,
  vv700_ms:g('vertical_velocity_700hPa'),vv500_ms:g('vertical_velocity_500hPa'),
  t500_c:L[500].t,z500_m:L[500].z,
  // Descriptive only (AR3, local series): winds and moisture already fetched; no class or threshold uses them.
  wind_10m:sfc?fromVector(sfc):null,dew_point_700_c:g('dew_point_700hPa'),
  wind_850:L[850].vec?fromVector(L[850].vec):null,wind_700:w700,wind_500:L[500].vec?fromVector(L[500].vec):null
 };
}

const classOf=(x,t,lowerIsMore=false)=>{
 if(x===null)return null;
 if(lowerIsMore)return x<=t.strong?3:x<=t.elevated?2:x<=t.some?1:0;
 return x>=t.strong?3:x>=t.elevated?2:x>=t.some?1:0;
};
const T=THRESHOLDS;
// Ingredient classes for one hour; signal = model rain near this hour (passed in).
export function ingredients(r,rainSignal){
 const cape=classOf(r.cape_jkg,T.cape_jkg),li=classOf(r.lifted_index_c,T.lifted_index_c,true);
 const instability=cape??li;
 const shearValue=r.shear_0_6km_kmh??r.shear_10m_500hpa_kmh;
 const ascent=r.vv700_ms!==null&&r.vv700_ms>=T.ascent_700hpa_ms.value;
 return {
  instability,instability_source:cape!==null?'cape':li!==null?'lifted_index':null,
  // Providers differ in sign (inhibition reported negative or positive); the cap strength is the magnitude.
  capped:r.cin_jkg!==null&&Math.abs(r.cin_jkg)>T.cin_strong_cap_jkg.value,
  cin_known:r.cin_jkg!==null,
  dry:r.dew_point_c!==null&&r.dew_point_c<T.dew_point_min_c.value,
  lift:!!rainSignal||ascent,
  shear:classOf(shearValue,T.bulk_shear_0_6km_kmh),
  shear_source:r.shear_0_6km_kmh!==null?'0-6km':r.shear_10m_500hpa_kmh!==null?'10m-500hPa approximation':null,
  lapse:classOf(r.lapse_700_500,T.lapse_rate_700_500_c_per_km),
  fzl_low:r.fzl_agl_m!==null?r.fzl_agl_m<=T.freezing_level_agl_m.favourable_below:null,
  pw:classOf(r.pw_mm,T.precipitable_water_mm),
  mid_wind:classOf(r.wind_700_kmh,T.wind_700hpa_kmh),
  dry_subcloud:r.spread_c!==null?r.spread_c>=T.dry_subcloud_spread_c.value:null,
  slow:r.mean_wind?r.mean_wind.speed_kmh<=T.slow_storm_motion_kmh.value:null
 };
}
// Hazard classes 0–3 for one hour, or null where a required ingredient is missing.
export function hazards(ing){
 if(ing.instability===null)return {development:null,organised:null,hail:null,wind:null,rain:null};
 let dev=ing.lift?ing.instability:Math.min(ing.instability,1);
 if(ing.capped)dev=Math.max(0,dev-1);
 if(ing.dry)dev=Math.min(dev,1);
 const organised=ing.shear===null?null:Math.min(dev,ing.shear);
 // Hail: instability, organisation (shear) and a hail-growth environment (lapse rate or low freezing level).
 let hailEnv=ing.lapse;
 if(hailEnv===null&&ing.fzl_low!==null)hailEnv=ing.fzl_low?2:1;
 if(hailEnv!==null&&ing.fzl_low===false)hailEnv=Math.min(hailEnv,1);
 const hail=ing.shear===null||hailEnv===null?null:Math.min(dev,ing.shear,hailEnv);
 // Damaging wind: storms plus organisation, strong mid-level wind, or a dry sub-cloud layer.
 const windEnv=Math.max(ing.shear??0,ing.mid_wind??0,ing.dry_subcloud?2:0);
 const wind=ing.shear===null&&ing.mid_wind===null&&ing.dry_subcloud===null?null:Math.min(dev,windEnv);
 // Heavy rain: storms plus column moisture, one class higher when storms would move slowly.
 const rain=ing.pw===null?null:Math.min(dev,Math.min(3,ing.pw+(ing.slow?1:0)));
 return {development:dev,organised,hail,wind,rain};
}
export const HAZARDS=['development','organised','hail','wind','rain'];

// The highest class that holds for at least N hours (not necessarily consecutive) in a set of hours.
export function persistentLevel(values,minHours=T.persistence_hours.value){
 const ok=values.filter(x=>x!==null);
 if(!ok.length)return null;
 for(let l=3;l>0;l--)if(ok.filter(x=>x>=l).length>=minHours)return l;
 return 0;
}
// Six-hour blocks in Australia/Brisbane local time (no daylight saving).
export function blockOf(timeAest){
 const d=String(timeAest).slice(0,10),h=Number(String(timeAest).slice(11,13));
 const start=Math.floor(h/6)*6;
 return d+'T'+String(start).padStart(2,'0')+':00';
}
export function blockLabel(block){
 const d=new Date(block.slice(0,10)+'T00:00:00Z');
 const day=d.toLocaleDateString('en-AU',{weekday:'short',timeZone:'UTC'});
 const h=Number(block.slice(11,13));
 const name=h===0?'overnight':h===6?'morning':h===12?'afternoon':'evening';
 const fmt=x=>x===0||x===24?'midnight':x===12?'midday':(x%12)+(x<12?' am':' pm');
 return day+' '+name+' ('+fmt(h)+'–'+fmt(h+6)+')';
}
// Rows for one model at one point, with each hour's hazard classes.
export function pointHours(hourly,elevation,fromAest,toAest){
 const times=hourly?.time||[];
 const rows=[];
 for(let i=0;i<times.length;i++){
  if(times[i]<fromAest||times[i]>=toAest)continue;
  const r=deriveHour(hourly,i,elevation);r.i=i;rows.push(r); // no object spread: this runs for every point-hour
 }
 for(const r of rows){
  const near=[r.i-1,r.i,r.i+1].map(j=>num(hourly.precipitation?.[j])).filter(x=>x!==null);
  r.ingredients=ingredients(r,near.some(x=>x>=T.model_rain_signal_mm.value));
  r.hazards=hazards(r.ingredients);
 }
 return rows;
}
// Combine model classes: the class at least two models reach (second highest) when two or more
// models report; with one model, that model's class (confidence is then lowered elsewhere).
export function combineModels(levels){
 const ok=levels.filter(x=>x!==null&&x!==undefined).sort((a,b)=>b-a);
 if(!ok.length)return null;
 return ok.length===1?ok[0]:ok[1];
}
export function modelSpread(levels){
 const ok=levels.filter(x=>x!==null&&x!==undefined);
 return ok.length<2?null:Math.max(...ok)-Math.min(...ok);
}
// Model agreement at the same grid point and valid hour: for each point and hour, the class at least
// two models reach there and then (one model alone when it is the only one reporting that point-hour).
// Regional and daily summaries are derived from these aligned values, never from maxima taken at
// different towns or times. perModelPoints: [model][point] -> rows (each with time_aest and hazards).
export function alignedConsensus(perModelPoints){
 const nPoints=Math.max(0,...perModelPoints.map(p=>p.length));
 const points=[];
 for(let k=0;k<nPoints;k++){
  const byTime=new Map();
  for(const pts of perModelPoints){
   const rows=pts[k];if(!rows)continue;
   for(const r of rows){if(!byTime.has(r.time_aest))byTime.set(r.time_aest,[]);byTime.get(r.time_aest).push(r.hazards);}
  }
  points.push([...byTime.keys()].sort().map(t=>{const hz=byTime.get(t);
   return {time_aest:t,models:hz.length,levels:Object.fromEntries(HAZARDS.map(h=>[h,combineModels(hz.map(x=>x[h]))]))};}));
 }
 return points;
}
// Classes over a subset of aligned hours, with the usual persistence rule.
export function levelsOver(hours,keep=()=>true){
 const sel=hours.filter(keep);
 return Object.fromEntries(HAZARDS.map(h=>[h,persistentLevel(sel.map(x=>x.levels[h]))]));
}
export const maxLevel=a=>{const v=a.filter(x=>x!==null&&x!==undefined);return v.length?Math.max(...v):null;};

// Run age in hours and whether it is stale (older than two update cycles plus delivery time).
export function runAge(initUtcSeconds,nowMs,staleHours=18){
 const s=num(initUtcSeconds);
 if(s===null)return {run_init_utc:null,age_hours:null,stale:null};
 const age=(nowMs-s*1000)/3600000;
 return {run_init_utc:new Date(s*1000).toISOString(),age_hours:round(age,1),stale:age>staleHours||age<-1};
}
// Qualitative confidence from the evidence actually available. Returns label and reasons.
export function confidence({models,deterministic,fallbacks,spread,hoursAhead,missingCore,stale,runUnknown=false,official,verified=false}){
 const reasons=[];
 let score=0;
 if(models>=3){score+=2;reasons.push(models+' models available');}
 else if(models===2){score+=1;reasons.push('only 2 models available');}
 else reasons.push(models===1?'only one model available':'no model data');
 if(fallbacks>0){score-=1;reasons.push(fallbacks+' model(s) replaced by an ensemble control run');}
 if(spread!==null){
  if(spread<=1){score+=1;reasons.push('models broadly agree');}
  else{score-=1;reasons.push('models disagree by '+spread+' classes');}
 }
 if(hoursAhead!==null){
  if(hoursAhead<=12){score+=1;reasons.push('event period within 12 hours');}
  else if(hoursAhead>30){score-=1;reasons.push('event period more than 30 hours away');}
 }
 if(missingCore.length){score-=1;reasons.push('missing: '+missingCore.join(', '));}
 if(stale){score-=1;reasons.push('a model run is older than expected');}
 if(runUnknown){score-=1;reasons.push('model run time could not be confirmed');}
 if(official)reasons.push('official BOM warning information present: it takes precedence');
 let label=models===0?INSUFFICIENT:score>=4?'High':score>=2?'Moderate':'Low';
 // Until local verification supports it, the experimental method never reports High confidence.
 if(label==='High'&&!verified){label='Moderate';reasons.push('capped at Moderate until the method is verified locally');}
 return {label,reasons,note:'Confidence describes how consistent and complete the evidence is, not the chance of storms.'};
}

// ---- Verification maths ----
// 2x2 contingency counts from paired booleans. Pairs with an unknown side are skipped.
export function contingency(pairs){
 const c={hits:0,misses:0,false_alarms:0,correct_negatives:0,skipped:0};
 for(const {forecast,observed}of pairs){
  if(typeof forecast!=='boolean'||typeof observed!=='boolean'){c.skipped++;continue;}
  if(forecast&&observed)c.hits++;else if(!forecast&&observed)c.misses++;
  else if(forecast&&!observed)c.false_alarms++;else c.correct_negatives++;
 }
 return c;
}
const ratio=(a,b)=>b>0?round(a/b,3):null;
export function scores(c,minCases=30,minEvents=5){
 const n=c.hits+c.misses+c.false_alarms+c.correct_negatives,events=c.hits+c.misses;
 return {...c,cases:n,observed_events:events,
  pod:ratio(c.hits,c.hits+c.misses),far:ratio(c.false_alarms,c.hits+c.false_alarms),
  csi:ratio(c.hits,c.hits+c.misses+c.false_alarms),bias:ratio(c.hits+c.false_alarms,c.hits+c.misses),
  accuracy:ratio(c.hits+c.correct_negatives,n),
  sample:n>=minCases&&events>=minEvents?'enough_for_provisional_comparison':'insufficient_sample',
  note:'POD = hits/(hits+misses); FAR = false alarms/(hits+false alarms); CSI = hits/(hits+misses+false alarms); bias = forecast yes/observed yes.'};
}
// Observed event frequency by forecast class: the basis for calibration once samples exist.
export function calibration(rows,minPerClass=10){
 return [0,1,2,3].map(l=>{
  const inClass=rows.filter(r=>r.level===l&&typeof r.observed==='boolean');
  const hit=inClass.filter(r=>r.observed).length;
  return {level:l,label:LEVELS[l],cases:inClass.length,observed:hit,
   observed_frequency:inClass.length>=minPerClass?round(hit/inClass.length,2):null};
 });
}
// Hours between the forecast's peak period (block mid-point) and the first observed event.
export function timingErrorHours(blockStartAest,firstEventUtc){
 if(!blockStartAest||!firstEventUtc)return null;
 const mid=Date.parse(blockStartAest+':00+10:00')+3*3600000,ev=Date.parse(firstEventUtc);
 return Number.isFinite(mid)&&Number.isFinite(ev)?round((ev-mid)/3600000,1):null;
}
// Largest one-hour rain from BOM's running since-9am totals (resets at 9 am local).
export function maxHourlyRain(history){
 const rows=(history||[]).filter(r=>r&&r.time_utc&&num(r.rain_since_9am_mm)!==null)
  .map(r=>({t:Date.parse(r.time_utc),rain:num(r.rain_since_9am_mm)})).sort((a,b)=>a.t-b.t);
 let best=null;
 for(let i=0;i<rows.length;i++){
  for(let j=i+1;j<rows.length&&rows[j].t-rows[i].t<=3600000;j++){
   const d=rows[j].rain-rows[i].rain;
   if(d>=0&&(best===null||d>best))best=round(d,1);
  }
 }
 return best;
}
// Australia/Brisbane date for a UTC time (UTC+10, no daylight saving).
export const aestDate=ms=>new Date(ms+10*3600000).toISOString().slice(0,10);
export const aestHour=ms=>new Date(ms+10*3600000).toISOString().slice(0,13)+':00';

// Timed ingredient evidence at the centre: when each ingredient peaks, so separate maxima are never
// presented as if they happened together.
export function timedPeaks(rows){
 const peak=(key,lower=false)=>{
  let best=null;
  for(const r of rows){const x=r[key];if(x===null)continue;if(!best||(lower?x<best.value:x>best.value))best={value:x,time_aest:r.time_aest};}
  return best;
 };
 const cape=peak('cape_jkg'),shear=peak('shear_0_6km_kmh')||peak('shear_10m_500hpa_kmh');
 const cinRows=rows.filter(r=>r.cin_jkg!==null);
 const strongestCap=cinRows.length?cinRows.reduce((a,b)=>Math.abs(b.cin_jkg)>Math.abs(a.cin_jkg)?b:a):null;
 const weakestCap=cinRows.length?cinRows.reduce((a,b)=>Math.abs(b.cin_jkg)<Math.abs(a.cin_jkg)?b:a):null;
 const gap=cape&&shear?Math.abs(Date.parse(cape.time_aest+':00Z')-Date.parse(shear.time_aest+':00Z'))/3600000:null;
 return {peak_cape:cape,peak_shear:shear,
  strongest_cap:strongestCap?{cin_jkg:strongestCap.cin_jkg,time_aest:strongestCap.time_aest}:null,
  weakest_cap:weakestCap?{cin_jkg:weakestCap.cin_jkg,time_aest:weakestCap.time_aest}:null,
  peaks_hours_apart:gap===null?null:round(gap,0),
  note:gap!==null&&gap>1?'Peak instability and peak shear occur '+round(gap,0)+' h apart; they are not a combined setup.':null};
}

// The app's existing rule, kept as the verification baseline: any model hour 11:00–20:00 at the
// centre with CAPE ≥ 1000 J/kg and rain ≥ 0.3 mm (SimpleForecast.kt). A limited signal only.
export function baselineRule(models,day){
 const results=models.filter(m=>m.status==='ok'&&m.source_kind==='deterministic').map(m=>m.perPoint[0].rows
  .filter(r=>r.time_aest.startsWith(day+'T')&&Number(r.time_aest.slice(11,13))>=11&&Number(r.time_aest.slice(11,13))<=20))
  .filter(rows=>rows.length);
 if(!results.length)return null;
 return results.some(rows=>rows.some(r=>(r.cape_jkg??0)>=1000&&(r.precip_mm??0)>=0.3));
}

