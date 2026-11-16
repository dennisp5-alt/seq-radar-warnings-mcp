// Phase 7: verification engine. Pure functions only (no network, no database), so every rule is tested.
//
// Principles:
//  - A forecast is compared only with observations for the same place, valid period and units, and only
//    if it was issued before that period.
//  - Missing observations stay unknown. They never become zero rain or "no event".
//  - An official warning is warning evidence. A physically observed hazard needs a measurement or a
//    report, and the two are scored separately.
//  - Scores are shown only with enough matched cases; otherwise "Insufficient evidence".
import { contingency, scores } from './severe-core.js';
export { contingency, scores };

export const MS_H=3600000;
const r1=x=>x===null||x===undefined||!Number.isFinite(x)?null:Math.round(x*10)/10;
const r2=x=>x===null||x===undefined||!Number.isFinite(x)?null:Math.round(x*100)/100;
export const num=x=>x===null||x===undefined||x===''||x==='-'||!Number.isFinite(Number(x))?null:Number(x);
export const aestDate=ms=>new Date(ms+10*MS_H).toISOString().slice(0,10);
export const aestTime=ms=>new Date(ms+10*MS_H).toISOString().slice(0,16);
export const utcOfAest=(date,hhmm='00:00')=>Date.parse(date+'T'+hhmm+':00+10:00');

// Observed-event criteria. BOM severe thunderstorm criteria where an observation can show them; the
// one-hour rain figure is a flash-flood proxy, not a BOM criterion.
export const CRITERIA=Object.freeze({
 severe_gust_kmh:90,
 heavy_rain_1h_mm:30,
 large_hail_mm:20,
 // A station "convective signature": a sudden cool change with gusts and rain, used only as supporting
 // evidence that a thunderstorm passed the station (BOM stations do not report thunder).
 signature_temp_drop_c:4,signature_window_min:30,signature_gust_kmh:50,
 min_cases:30,min_events:5,           // contingency scores (POD, FAR, CSI, bias)
 min_continuous_n:24,                 // hourly pairs for MAE/bias/RMSE of one model
 min_rank_days:7,                     // days with all models on identical samples before any ranking
 min_timing_cases:5
});

// ---------- Observation quality ----------
// Flags for one BOM row (and the row before it, for the rain counter). Staleness is judged on the newest
// reading at capture time (archive.js), not on history rows, which are old by nature. Flags are kept with the data;
// a flagged value is excluded from scoring, never silently corrected.
export function qualityFlags(row,prev=null){
 const f=[];
 const t=num(row.temperature_c),td=num(row.dew_point_c),g=num(row.gust_kmh),w=num(row.wind_kmh),rh=num(row.relative_humidity_percent),
  p=num(row.pressure_msl_hpa),rain=num(row.rain_since_9am_mm);
 if(t!==null&&(t<-10||t>50))f.push('temperature_implausible');
 if(t!==null&&td!==null&&td>t+0.5)f.push('dew_point_above_temperature');
 if(g!==null&&(g<0||g>250))f.push('gust_implausible');
 if(g!==null&&w!==null&&g+1<w)f.push('gust_below_mean_wind');
 if(rh!==null&&(rh<0||rh>100))f.push('humidity_implausible');
 if(p!==null&&(p<900||p>1080))f.push('pressure_implausible');
 if(rain!==null&&rain<0)f.push('rain_negative');
 if(prev&&rain!==null&&num(prev.rain_since_9am_mm)!==null&&rainfallDayOf(Date.parse(prev.time_utc))===rainfallDayOf(Date.parse(row.time_utc))&&rain+0.05<num(prev.rain_since_9am_mm))
  f.push('rain_counter_decreased');
 return f;
}
// Third-party readings (for example a WeatherMation screenshot) get the same range checks, plus
// any value the source itself shows as implausible (e.g. a -20 °C soil temperature).
export function thirdPartyFlags(reading){
 const f=qualityFlags({time_utc:reading.time_utc,temperature_c:reading.temperature_c,relative_humidity_percent:reading.relative_humidity_percent,
  rain_since_9am_mm:reading.rain_since_9am_mm});
 if(num(reading.soil_temperature_c)!==null&&(reading.soil_temperature_c<-5||reading.soil_temperature_c>60))f.push('soil_temperature_implausible');
 if(num(reading.station_pressure_hpa)!==null&&(reading.station_pressure_hpa<800||reading.station_pressure_hpa>1060))f.push('pressure_implausible');
 return f;
}

// ---------- Rainfall (Australian 9 am rainfall day) ----------
// The rainfall day D runs from 09:00 AEST on D to 09:00 AEST on D+1 and carries the date D. BOM's reading
// at exactly 09:00 still holds the closing day's total (the reset shows at the next reading; checked on the
// 13–16 Nov 2026 Toowoomba, Wellcamp, Oakey and Gatton feeds), so a 09:00 reading belongs to the day ending.
export function rainfallDayOf(ms){return aestDate(ms-9*MS_H-1);}
export function rainfallWindow(day){const from=utcOfAest(day,'09:00');return {day,from_ms:from,to_ms:from+24*MS_H,
 from_utc:new Date(from).toISOString(),to_utc:new Date(from+24*MS_H).toISOString()};}

// Observed rainfall-day total from BOM "rain since 9 am" readings. Complete only when the day has
// closed and a clean reading exists within 45 minutes before its end; otherwise open or incomplete.
export function observedRainfallDay(rows,day,nowMs){
 const w=rainfallWindow(day);
 const inDay=(rows||[]).filter(r=>{const t=Date.parse(r.time_utc);return t>w.from_ms&&t<=w.to_ms&&num(r.rain_since_9am_mm)!==null;})
  .sort((a,b)=>Date.parse(a.time_utc)-Date.parse(b.time_utc));
 const flags=new Set();
 for(let i=1;i<inDay.length;i++)for(const f of qualityFlags(inDay[i],inDay[i-1]))if(f.startsWith('rain'))flags.add(f);
 const last=inDay[inDay.length-1]||null;
 const base={day,window_utc:[w.from_utc,w.to_utc],readings:inDay.length,last_reading_utc:last?.time_utc||null,flags:[...flags]};
 if(nowMs<=w.to_ms)return {...base,status:'open',total_mm:null,so_far_mm:last?num(last.rain_since_9am_mm):null,
  note:'The rainfall day ends at 9 am; the amount so far is provisional and is not scored.'};
 if(!last)return {...base,status:'missing',total_mm:null,note:'No readings for this rainfall day. Unknown, not zero.'};
 if(flags.size)return {...base,status:'questionable',total_mm:null,so_far_mm:num(last.rain_since_9am_mm),note:'The rain counter decreased within the day; total not trusted.'};
 if(w.to_ms-Date.parse(last.time_utc)>45*60000)return {...base,status:'incomplete',total_mm:null,so_far_mm:num(last.rain_since_9am_mm),
  note:'Last reading more than 45 minutes before 9 am; rain after it is unknown.'};
 return {...base,status:'complete',total_mm:num(last.rain_since_9am_mm)};
}
// Rain in intervals between consecutive cumulative readings, only when they are at most maxGapMin apart,
// in the same rainfall day and not decreasing. Never derived across missing samples or a reset.
export function rainIncrements(rows,maxGapMin=35){
 const s=(rows||[]).filter(r=>num(r.rain_since_9am_mm)!==null).map(r=>({t:Date.parse(r.time_utc),v:num(r.rain_since_9am_mm)})).sort((a,b)=>a.t-b.t);
 const out=[];
 for(let i=1;i<s.length;i++){
  const a=s[i-1],b=s[i];
  if(b.t-a.t>maxGapMin*60000||rainfallDayOf(a.t)!==rainfallDayOf(b.t)||b.v+0.05<a.v)continue;
  out.push({from_ms:a.t,to_ms:b.t,mm:r1(b.v-a.v)});
 }
 return out;
}
// Largest rain within any 60-minute span made only of valid consecutive increments (no gaps).
export function maxRainInHour(rows){
 const inc=rainIncrements(rows);
 let best=null;
 for(let i=0;i<inc.length;i++){
  let sum=0;
  for(let j=i;j<inc.length;j++){
   if(j>i&&inc[j].from_ms!==inc[j-1].to_ms)break;
   if(inc[j].to_ms-inc[i].from_ms>MS_H)break;
   sum+=inc[j].mm;
   if(best===null||sum>best.mm)best={mm:r1(sum),from_utc:new Date(inc[i].from_ms).toISOString(),to_utc:new Date(inc[j].to_ms).toISOString()};
  }
 }
 return best;
}
// Forecast rainfall for the same rainfall day from hourly model values (each the total of the hour
// ending at its valid time): the 24 hours ending 10:00 … 09:00. All 24 must be present.
export function forecastRainfallDay(hours,day){
 const w=rainfallWindow(day);
 const by=new Map((hours||[]).map(h=>[Date.parse(h.valid_utc),num(h.rain_mm)]));
 let sum=0,n=0;
 for(let t=w.from_ms+MS_H;t<=w.to_ms;t+=MS_H){const v=by.get(t);if(v!==null&&v!==undefined){sum+=v;n++;}}
 return n===24?{status:'complete',total_mm:r1(sum),hours:24}:{status:'incomplete',total_mm:null,hours:n,note:'Forecast does not cover the whole rainfall day.'};
}

// ---------- Continuous variables ----------
export function continuous(pairs,min=CRITERIA.min_continuous_n){
 const e=(pairs||[]).filter(p=>num(p.forecast)!==null&&num(p.observed)!==null).map(p=>num(p.forecast)-num(p.observed));
 if(!e.length)return {n:0,status:'no_pairs',mae:null,bias:null,rmse:null};
 const n=e.length,mae=e.reduce((s,x)=>s+Math.abs(x),0)/n,bias=e.reduce((s,x)=>s+x,0)/n,rmse=Math.sqrt(e.reduce((s,x)=>s+x*x,0)/n);
 return {n,status:n>=min?'ok':'insufficient_pairs',mae:r2(mae),bias:r2(bias),rmse:r2(rmse)};
}
// Same-hour matching: a forecast hour pairs with an observation within maxMin minutes of it, and only
// if the forecast was issued before the valid time.
export function matchHourly(forecastHours,obsRows,key,obsKey,{maxMin=10,issuedMs}={}){
 const obs=(obsRows||[]).filter(o=>num(o[obsKey])!==null&&!(o.flags||[]).length).map(o=>({t:Date.parse(o.time_utc),v:num(o[obsKey])}));
 const out=[];
 for(const h of forecastHours||[]){
  const t=Date.parse(h.valid_utc);
  if(issuedMs!==undefined&&!(issuedMs<t))continue;
  let best=null;for(const o of obs){const d=Math.abs(o.t-t);if(d<=maxMin*60000&&(!best||d<best.d))best={...o,d};}
  if(best&&num(h[key])!==null)out.push({valid_utc:h.valid_utc,forecast:num(h[key]),observed:best.v});
 }
 return out;
}
// Models compared only on the hours every one of them has (identical samples).
export function commonSample(byModel){
 const keys=Object.keys(byModel);
 if(keys.length<2)return {hours:[],by_model:byModel};
 const sets=keys.map(k=>new Set(byModel[k].map(p=>p.valid_utc)));
 const hours=[...sets[0]].filter(h=>sets.every(s=>s.has(h))).sort();
 const keep=new Set(hours);
 return {hours,by_model:Object.fromEntries(keys.map(k=>[k,byModel[k].filter(p=>keep.has(p.valid_utc))]))};
}
// Ranking only with enough days on which every model has identical samples.
export function rankModels(dayResults,metric='mae',minDays=CRITERIA.min_rank_days){
 const days=dayResults.filter(d=>d.common&&Object.values(d.stats).every(s=>s&&s[metric]!==null));
 if(days.length<minDays)return {status:'insufficient_evidence',days:days.length,needed:minDays,ranking:null};
 const models=Object.keys(days[0].stats);
 const avg=Object.fromEntries(models.map(m=>[m,r2(days.reduce((s,d)=>s+d.stats[m][metric],0)/days.length)]));
 return {status:'provisional',days:days.length,ranking:models.sort((a,b)=>avg[a]-avg[b]).map(m=>({model:m,[metric]:avg[m]}))};
}

// ---------- Timing ----------
// A forecast period against an observed event time. Inside the period = 0; after it = positive hours
// from its end; before it = negative hours to its start. Only exact (measured) times are scored.
export function timingError(period,event){
 if(!period?.from_ms||!period?.to_ms||!event?.time_ms)return {status:'no_event_time',signed_hours:null};
 const precision=event.precision||'unknown';
 const t=event.time_ms;
 const signed=t<period.from_ms?(t-period.from_ms)/MS_H:t>=period.to_ms?(t-period.to_ms)/MS_H:0;
 const fromMid=(t-(period.from_ms+period.to_ms)/2)/MS_H;
 return {status:precision==='measured'?'scored':'approximate_not_scored',precision,signed_hours:r1(signed),absolute_hours:r1(Math.abs(signed)),
  hours_from_period_middle:r1(fromMid),inside_period:signed===0};
}

// ---------- Station evidence for a day ----------
// Measured station evidence over one AEST calendar day (gusts, one-hour rain, convective signatures).
export function stationEvidence(stations,day){
 const from=utcOfAest(day),to=from+24*MS_H;
 return stations.map(s=>{
  const rows=(s.rows||[]).filter(r=>{const t=Date.parse(r.time_utc);return t>=from&&t<to;}).sort((a,b)=>Date.parse(a.time_utc)-Date.parse(b.time_utc));
  const clean=rows.filter(r=>!(r.flags||[]).some(f=>/implausible|below_mean|station_moved/.test(f)));
  let gust=null;for(const r of clean)if(num(r.gust_kmh)!==null&&(!gust||num(r.gust_kmh)>gust.kmh))gust={kmh:num(r.gust_kmh),time_utc:r.time_utc};
  // Expected about 48 routine readings a day; coverage counts distinct half-hours with a reading.
  const halfHours=new Set(rows.map(r=>Math.floor(Date.parse(r.time_utc)/(30*60000)))).size;
  const sig=[];
  for(let i=0;i<clean.length;i++)for(let j=i+1;j<clean.length;j++){
   const a=clean[i],b=clean[j],dt=(Date.parse(b.time_utc)-Date.parse(a.time_utc))/60000;
   if(dt>CRITERIA.signature_window_min)break;
   if(num(a.temperature_c)!==null&&num(b.temperature_c)!==null&&num(a.temperature_c)-num(b.temperature_c)>=CRITERIA.signature_temp_drop_c&&
      (num(b.gust_kmh)??0)>=CRITERIA.signature_gust_kmh){sig.push(b.time_utc);break;}
  }
  return {station:s.station,label:s.label,readings:rows.length,coverage:Math.min(1,halfHours/48),max_gust:gust,max_rain_1h:maxRainInHour(clean),
   convective_signature_utc:sig[0]||null};
 });
}

// ---------- Hazard outcomes: warnings and observations kept apart ----------
// warnings: BOM warning records logged for the area (cancellations and final notices excluded here).
// reports: local reports with provenance ({kind,size_mm,time_utc,precision,verification,confidence}).
// Returns, per hazard, warned (warning evidence) and observed (physical evidence), each true, false or
// null (unknown), with the basis for each.
export const HAZARD_KEYS=['development','organised','hail','wind','rain'];
export function isCancellationOrFinal(text){return /\b(cancellation|cancelled|final)\b/i.test(String(text||''));}
export function hazardOutcomes({day,stations,warnings=[],warningChecks=0,reports=[],nowMs}){
 const dayEnd=utcOfAest(day)+24*MS_H;
 if(nowMs!==undefined&&nowMs<dayEnd)return {status:'day_not_finished',day,outcomes:null,note:'Outcomes are judged only after the day ends.'};
 const ev=stationEvidence(stations,day);
 const covered=ev.filter(s=>s.coverage>=0.8);
 const live=warnings.filter(w=>!isCancellationOrFinal(w.detail||w.title));
 const local=live.filter(w=>/\[(inside_official_polygon|council_area_includes_place|town_named)\]/.test(w.detail||'')||w.relevance&&['inside_official_polygon','council_area_includes_place','town_named'].includes(w.relevance));
 const severeLocal=local.filter(w=>/severe thunderstorm/i.test(w.detail||w.title||''));
 const warned=warningChecks>=24||severeLocal.length?severeLocal.length>0:null; // too few feed checks: unknown
 const rep=k=>reports.filter(r=>r.kind===k);
 const hailReports=rep('hail').filter(r=>num(r.size_mm)!==null&&num(r.size_mm)>=CRITERIA.large_hail_mm);
 const thunder=[...rep('thunder'),...rep('hail'),...rep('lightning')];
 const gustEv=ev.filter(s=>s.max_gust&&s.max_gust.kmh>=CRITERIA.severe_gust_kmh);
 const rainEv=ev.filter(s=>s.max_rain_1h&&s.max_rain_1h.mm>=CRITERIA.heavy_rain_1h_mm);
 const sigEv=ev.filter(s=>s.convective_signature_utc);
 const anyRain=ev.some(s=>(s.max_rain_1h?.mm??0)>=1);
 // No storms at all: enough station coverage, no convective signature or rain, no warnings, no reports.
 const quiet=covered.length>=2&&!sigEv.length&&!anyRain&&warned===false&&!thunder.length;
 const o={};
 o.development={observed:thunder.length||sigEv.length?true:quiet?false:null,
  basis:[...thunder.map(r=>'report: '+r.kind+' ('+r.verification+')'),...sigEv.map(s=>'station signature: '+s.label)],};
 o.wind={observed:gustEv.length?true:covered.length>=2?false:null,
  basis:gustEv.map(s=>s.label+' gust '+s.max_gust.kmh+' km/h (measured)'),
  caveat:gustEv.length?null:'No measured gust ≥ '+CRITERIA.severe_gust_kmh+' km/h at '+covered.length+' station(s) with good coverage; damaging gusts between stations would not be detected.'};
 o.rain={observed:rainEv.length?true:covered.length>=2?false:null,
  basis:rainEv.map(s=>s.label+' '+s.max_rain_1h.mm+' mm in an hour (measured)'),
  caveat:'Criterion: ≥ '+CRITERIA.heavy_rain_1h_mm+' mm in 60 minutes at a station. Reported runoff is an inferred intensity, not a measurement.'};
 o.hail={observed:hailReports.length?true:quiet?false:null,basis:hailReports.map(r=>'report: '+r.size_mm+' mm hail ('+r.verification+', '+r.confidence+' confidence)'),
  caveat:hailReports.length?null:'No station measures hail; without a report hail is unknown (only a day with no storms at all counts as no hail).'};
 const sev=[o.wind,o.rain,o.hail];
 o.organised={observed:sev.some(x=>x.observed===true)?true:sev.every(x=>x.observed===false)?false:null,basis:sev.flatMap(x=>x.basis)};
 for(const k of HAZARD_KEYS)o[k].warned=k==='development'?(warned===null&&!local.length?null:local.length>0):warned;
 return {status:'ok',day,outcomes:o,stations:ev,warnings:{checks:warningChecks,local:local.length,severe_local:severeLocal.length,cancellations_excluded:warnings.length-live.length},
  first_measured_severe_utc:[...gustEv.map(s=>s.max_gust.time_utc),...rainEv.map(s=>s.max_rain_1h.to_utc)].sort()[0]||null,
  first_signature_utc:sigEv.map(s=>s.convective_signature_utc).sort()[0]||null};
}

// ---------- Severe forecast scoring ----------
// Forecast "yes" = class Elevated potential (2) or higher. Scored only where the archived forecast exists
// and the observed outcome is known.
export const YES_LEVEL=2;
export function scoreSevere(cases,hazard,{source='observed',min=CRITERIA}={}){
 const pairs=cases.map(c=>({forecast:c.levels?.[hazard]===null||c.levels?.[hazard]===undefined?null:c.levels[hazard]>=YES_LEVEL,
  observed:c.outcomes?.[hazard]?.[source]??null}));
 const s=scores(contingency(pairs),min.min_cases,min.min_events);
 return {...s,status:s.sample==='insufficient_sample'?'insufficient_evidence':'provisional',
  pod:s.sample==='insufficient_sample'?null:s.pod,far:s.sample==='insufficient_sample'?null:s.far,
  csi:s.sample==='insufficient_sample'?null:s.csi,bias:s.sample==='insufficient_sample'?null:s.bias,
  accuracy:undefined};
}

// ---------- Diagnostics: repeated errors ----------
export function diagnostics(cases,{min=3}={}){
 const late=cases.filter(c=>c.timing?.status==='scored'&&c.timing.signed_hours>0);
 const hailMiss=cases.filter(c=>c.outcomes?.hail?.observed===true&&(c.levels?.hail??3)<YES_LEVEL);
 const rainMiss=cases.filter(c=>c.outcomes?.rain?.observed===true&&(c.levels?.rain??3)<YES_LEVEL);
 const thin=cases.filter(c=>(c.models_used??3)<3);
 const f=(id,title,list,cause)=>({id,title,cases:list.map(c=>c.day+' ('+c.lead+')'),count:list.length,
  status:list.length>=min?'repeated_pattern':list.length?'seen_too_few_times':'not_seen',likely_cause:list.length?cause:null});
 return [
  f('late_timing','Storms later than the forecast peak period',late,'The peak period is the earliest of equally ranked 6-hour blocks; afternoon storms after a tied morning block count as late.'),
  f('hail_underestimated','Large hail with a hail class below Elevated',hailMiss,'Hail-growth environment is set by the 700–500 hPa lapse rate; a favourable low freezing level cannot raise it.'),
  f('heavy_rain_underestimated','Heavy rain with a rain class below Elevated',rainMiss,'Rain class needs precipitable water, which ICON does not supply; consensus then rests on two models.'),
  f('reduced_model_coverage','Fewer than three models in the forecast',thin,'Model timeouts or fallbacks.')
 ];
}

// ---------- Proposals: evaluate a candidate rule on archived cases without rewriting them ----------
// cases: [{id, hours:{model:[rows per point…]}, observed:{hazard:boolean|null}}]; ruleFn(row)→level.
// Returns baseline and candidate contingency on exactly the same cases, and whether evidence suffices.
export function evaluateCandidate(cases,hazard,baselineFn,candidateFn,{combine,min=CRITERIA}={}){
 const run=fn=>cases.map(c=>({id:c.id,level:combine(c,fn),observed:c.observed?.[hazard]??null}));
 const b=run(baselineFn),k=run(candidateFn);
 const score=list=>scores(contingency(list.map(x=>({forecast:x.level===null?null:x.level>=YES_LEVEL,observed:x.observed}))),min.min_cases,min.min_events);
 const sb=score(b),sk=score(k);
 return {hazard,cases:cases.length,baseline:{levels:b,scores:sb},candidate:{levels:k,scores:sk},
  evidence:sb.sample==='insufficient_sample'?'insufficient_evidence':'enough_for_provisional_comparison',
  adopt:false,note:'Candidates are never adopted automatically. A change needs better scores across many archived events, not one case.'};
}
