// Stage 2: matched forecast/observation records for later verification (Stage 3). Pure functions.
// Lines up, for one area and day, the independent engine, each model, the plain four-model mean and the
// official BOM forecast with the same observations over identical periods. No scores are computed here.
//
// Definitions (identical for every forecast source and for the observations; docs/ENGINE.md):
//  - Daytime maximum, day D: highest value from D 06:00 to D 21:00 AEST (the afternoon peak).
//  - Overnight minimum, day D: lowest value from D-1 21:00 to D 09:00 AEST.
//    BOM's own climate day runs 09:00 to 09:00; these windows cover the hours that matter and every
//    forecast in the archive can supply them, so all sources are judged on the same span.
//  - Calendar-day rain, day D: 00:00 to 24:00 AEST, the period of BOM's chance of rain and rain range,
//    from the station's 9 am counter across its 09:00 reset (calendarDayRain).
//  - Forecast hourly values are instants (temperature) or totals for the hour ending at the valid time (rain).
//  - Observations: BOM station readings with no quality flags (cleanObs).
//  - A forecast enters a comparison only if it was issued before the period starts, and BOM is taken as
//    the latest BOM forecast issued at or before the engine's issue time (same information time).
import { matchHourly, qualityFlags } from './verify-core.js';

const MS_H=3600000,HALF=1800000;
const num=x=>typeof x==='number'&&Number.isFinite(x)?x:null;
const r1=x=>x===null?null:Math.round(x*10)/10;
const at=(day,hm,addDays=0)=>Date.parse(day+'T'+hm+':00+10:00')+addDays*24*MS_H;
export function windows(day){
 return {tmax:{from:at(day,'06:00'),to:at(day,'21:00')},tmin:{from:at(day,'21:00',-1),to:at(day,'09:00')},rain:{from:at(day,'00:00'),to:at(day,'00:00',1)}};
}
export const PER_MODEL_INDEX=Object.freeze({temp:0,gust:4,rain:6}); // engine per_model arrays: [temp, rh, dew, wind, gust, cloud, rain, dir]
export const MIN_COVERAGE=0.8;

// Station readings fit for scoring. A reading is excluded when the archive flagged it (implausible value,
// rain counter decreasing, station moved) or when it fails the same range checks now. "stale_when_fetched"
// describes the feed at capture time, not the reading, so it does not exclude it. Duplicate times keep the
// first copy. Questionable readings are counted, never corrected.
const NOT_A_QUALITY_FLAG=new Set(['stale_when_fetched']);
export function cleanObs(rows){
 const seen=new Set(),out=[];let excluded=0,duplicates=0;
 for(const r of [...(rows||[])].sort((a,b)=>Date.parse(a.time_utc)-Date.parse(b.time_utc))){
  if(seen.has(r.time_utc)){duplicates++;continue;}seen.add(r.time_utc);
  const stored=Array.isArray(r.flags)?r.flags:JSON.parse(r.flags||'[]');
  const flags=[...stored.filter(f=>!NOT_A_QUALITY_FLAG.has(f)),...qualityFlags(r)];
  if(flags.length){excluded++;continue;}
  out.push({...r,flags:[]});
 }
 out.excluded=excluded;out.duplicates=duplicates;
 return out;
}

// Calendar-day rain (00:00–24:00 AEST) from BOM's "rain since 9 am" counter, which resets after the 09:00
// reading (that reading still holds the closing total). Total = (counter at 09:00 − counter at 00:00) +
// counter at 24:00. The counter measures continuously, so a missing reading between those three does not
// lose rain, but each of the three readings must exist (exactly on the time, unflagged) and the counter
// must not decrease within either 9 am segment. Otherwise the total is unknown, never zero.
export function calendarDayRain(rows,day){
 const clean=cleanObs(rows).filter(r=>num(r.rain_since_9am_mm)!==null);
 const at=ms=>clean.find(r=>Date.parse(r.time_utc)===ms);
 const t0=Date.parse(day+'T00:00:00+10:00'),t9=t0+9*MS_H,t24=t0+24*MS_H;
 const a=at(t0),b=at(t9),c=at(t24);
 const missing=[[a,'00:00'],[b,'09:00'],[c,'24:00']].filter(x=>!x[0]).map(x=>x[1]);
 if(missing.length)return {value:null,status:'insufficient',reason:'no clean counter reading at '+missing.join(', ')+' AEST'};
 const seg=(from,to)=>clean.filter(r=>{const t=Date.parse(r.time_utc);return t>=from&&t<=to;});
 const decreases=list=>list.some((r,i)=>i&&num(r.rain_since_9am_mm)+0.05<num(list[i-1].rain_since_9am_mm));
 // The reset shows at the first reading after 09:00, so that reading starts the second segment.
 if(decreases(seg(t0,t9))||decreases(seg(t9+1,t24)))return {value:null,status:'questionable',reason:'rain counter decreased within a 9 am segment'};
 const first=num(b.rain_since_9am_mm)-num(a.rain_since_9am_mm);
 if(first<-0.05)return {value:null,status:'questionable',reason:'counter at 09:00 below counter at 00:00'};
 const v=r1(Math.max(0,first)+num(c.rain_since_9am_mm));
 return {value:v,status:'ok',rain_day:v>=RAIN_DAY_MM_OBS,method:'counter: (09:00 − 00:00) + 24:00'};
}
export const RAIN_DAY_MM_OBS=0.2; // a rain day: 0.2 mm or more (smallest BOM gauge step)

// Observed values for day D at one station. Missing or thin coverage gives null with a reason, never zero.
export function observedDay(rows,day,nowMs=Date.now()){
 const w=windows(day);
 const clean=cleanObs(rows);
 const span=(win,field,pick)=>{
  if(nowMs<win.to)return {value:null,status:'pending'};
  const v=clean.filter(r=>{const t=Date.parse(r.time_utc);return t>=win.from&&t<=win.to&&num(r[field])!==null;});
  const halves=new Set(v.map(r=>Math.floor(Date.parse(r.time_utc)/HALF))).size,need=Math.ceil((win.to-win.from)/HALF*MIN_COVERAGE);
  const coverage=Math.round(Math.min(1,halves/((win.to-win.from)/HALF))*100)/100;
  if(halves<need)return {value:null,status:'insufficient',readings:halves,needed:need,coverage};
  return {value:pick(v.map(r=>num(r[field]))),status:'ok',readings:halves,coverage};
 };
 const rain=nowMs<w.rain.to+30*60000?{value:null,status:'pending'}:calendarDayRain(rows,day);
 // Gusts: highest reported gust in the calendar day. BOM reports the strongest gust in the 10 minutes
 // before each reading, so half-hourly readings sample part of the day: the observed maximum is a lower bound.
 const gust=span({from:w.rain.from+1,to:w.rain.to},'gust_kmh',v=>Math.max(...v));
 return {tmax:span(w.tmax,'temperature_c',v=>Math.max(...v)),tmin:span(w.tmin,'temperature_c',v=>Math.min(...v)),rain,gust,
  readings_excluded:clean.excluded,duplicates_ignored:clean.duplicates};
}

// Daily values from an hourly forecast series [{valid_utc, temp, rain}] over the same windows.
export function forecastDay(series,day,issueMs){
 const w=windows(day);
 const by=new Map(series.map(h=>[Date.parse(h.valid_utc),h]));
 const span=(win,key,pick,{endInclusive=true}={})=>{
  if(!(issueMs<win.from))return {value:null,status:'issued_too_late'};
  const v=[];let missing=0;
  for(let t=win.from+(key==='rain'?MS_H:0);endInclusive?t<=win.to:t<win.to;t+=MS_H){const x=num(by.get(t)?.[key]);if(x===null)missing++;else v.push(x);}
  if(missing)return {value:null,status:'not_covered',missing_hours:missing};
  return {value:r1(pick(v)),status:'ok'};
 };
 return {tmax:span(w.tmax,'temp',v=>Math.max(...v)),tmin:span(w.tmin,'temp',v=>Math.min(...v)),
  rain:span(w.rain,'rain',v=>v.reduce((a,b)=>a+b,0))};
}

// Series for each source from one engine snapshot (its hours with per-model values).
export function seriesFromRun(hours,models){
 const keys=Object.keys(PER_MODEL_INDEX);
 const out={engine:hours.map(h=>({valid_utc:h.valid_utc,...Object.fromEntries(keys.map(k=>[k,num(h[k])]))}))};
 for(const m of models)out[m]=hours.map(h=>({valid_utc:h.valid_utc,...Object.fromEntries(keys.map(k=>[k,num(h.per_model?.[m]?.[PER_MODEL_INDEX[k]])]))}));
 // Plain mean of all four models, only where every model has a value (otherwise it is not a four-model mean).
 out.four_model_mean=hours.map(h=>{
  const mean=k=>{const a=models.map(m=>num(h.per_model?.[m]?.[PER_MODEL_INDEX[k]]));return a.length===models.length&&a.every(x=>x!==null)?a.reduce((s,x)=>s+x,0)/a.length:null;};
  return {valid_utc:h.valid_utc,...Object.fromEntries(keys.map(k=>[k,mean(k)]))};
 });
 return out;
}

// The BOM forecast for day D available at the engine's issue time: the latest issue at or before it.
export function bomAt(bomRows,day,engineIssueMs){
 const c=(bomRows||[]).filter(r=>r.day_aest===day&&Date.parse(r.bom_issue_utc)<=engineIssueMs).sort((a,b)=>Date.parse(b.bom_issue_utc)-Date.parse(a.bom_issue_utc));
 if(!c.length)return null;
 const r=c[0];
 return {bom_issue_utc:r.bom_issue_utc,captured_utc:r.captured_utc,day_index:r.day_index,
  tmax:num(r.max_c),tmin:num(r.min_c),chance_of_rain_percent:num(r.chance_of_rain_percent),rain_min_mm:num(r.rain_min_mm),rain_max_mm:num(r.rain_max_mm),
  rain_range_text:r.rain_range_text,precis:r.precis,storm_mentioned:r.storm_mentioned===null||r.storm_mentioned===undefined?null:!!r.storm_mentioned};
}

// All matched records for one area and day. engineRuns: [{run_id, issue_utc, hours:[{valid_utc,temp,rain,per_model}]}]
export function matchedDay({area,day,engineRuns,bomRows,obsRows,station,models,nowMs=Date.now()}){
 const observed=observedDay(obsRows,day,nowMs);
 const obsClean=cleanObs(obsRows);
 const runs=(engineRuns||[]).map(run=>{
  const issueMs=Date.parse(run.issue_utc);
  const s=seriesFromRun(run.hours,models);
  const daily=Object.fromEntries(Object.entries(s).map(([k,v])=>[k,forecastDay(v,day,issueMs)]));
  const leadDays=Math.round((Date.parse(day+'T00:00:00+10:00')-Date.parse(new Date(issueMs+10*MS_H).toISOString().slice(0,10)+'T00:00:00+10:00'))/(24*MS_H));
  const onDay=h=>new Date(Date.parse(h.valid_utc)+10*MS_H).toISOString().slice(0,10)===day;
  const hourly=Object.fromEntries(Object.entries(s).map(([k,v])=>[k,matchHourly(v.filter(onDay),obsClean,'temp','temperature_c',{issuedMs:issueMs})]));
  return {run_id:run.run_id,issue_utc:run.issue_utc,lead_days:leadDays,daily,bom:bomAt(bomRows,day,issueMs),hourly_temperature_pairs:hourly};
 });
 return {area,day_aest:day,station,observed,runs,
  labels:{observed:'measured_observation (BOM station)',bom:'official_forecast (Bureau of Meteorology, as issued)',engine:'independent_engine (shadow mode)',
   models:'model_forecast (each model as stored in the engine snapshot)',four_model_mean:'model_consensus_mean (plain mean, all four models present)'},
  definitions:{tmax:'06:00–21:00 AEST on the day',tmin:'21:00 the day before to 09:00 AEST',rain:'00:00–24:00 AEST (BOM chance-of-rain period)',
   hourly:'forecast hour paired with a station reading within 10 minutes, issued before the valid time'},
  note:'Matched records only. Scores are computed in Stage 3, once enough days are archived.'};
}
