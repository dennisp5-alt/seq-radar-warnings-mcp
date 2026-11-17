// Stage 2: matched forecast/observation records for later verification (Stage 3). Pure functions.
// Lines up, for one area and day, the independent engine, each model, the plain four-model mean and the
// official BOM forecast with the same observations over identical periods. No scores are computed here.
//
// Definitions (identical for every forecast source and for the observations; docs/ENGINE.md):
//  - Daytime maximum, day D: highest value from D 06:00 to D 21:00 AEST (the afternoon peak).
//  - Overnight minimum, day D: lowest value from D-1 21:00 to D 09:00 AEST.
//    BOM's own climate day runs 09:00 to 09:00; these windows cover the hours that matter and every
//    forecast in the archive can supply them, so all sources are judged on the same span.
//  - Calendar-day rain, day D: 00:00 to 24:00 AEST, the period of BOM's chance of rain and rain range.
//  - Forecast hourly values are instants (temperature) or totals for the hour ending at the valid time (rain).
//  - Observations: BOM station readings with no quality flags; rain from increments of the 9 am total.
//  - A forecast enters a comparison only if it was issued before the period starts, and BOM is taken as
//    the latest BOM forecast issued at or before the engine's issue time (same information time).
import { rainIncrements, matchHourly } from './verify-core.js';

const MS_H=3600000,HALF=1800000;
const num=x=>typeof x==='number'&&Number.isFinite(x)?x:null;
const r1=x=>x===null?null:Math.round(x*10)/10;
const at=(day,hm,addDays=0)=>Date.parse(day+'T'+hm+':00+10:00')+addDays*24*MS_H;
export function windows(day){
 return {tmax:{from:at(day,'06:00'),to:at(day,'21:00')},tmin:{from:at(day,'21:00',-1),to:at(day,'09:00')},rain:{from:at(day,'00:00'),to:at(day,'00:00',1)}};
}
export const PER_MODEL_INDEX=Object.freeze({temp:0,rain:6}); // engine per_model arrays: [temp, rh, dew, wind, gust, cloud, rain, dir]
export const MIN_COVERAGE=0.8;

// Observed values for day D at one station. Missing or thin coverage gives null with a reason, never zero.
export function observedDay(rows,day,nowMs=Date.now()){
 const w=windows(day);
 const clean=(rows||[]).filter(r=>!(Array.isArray(r.flags)?r.flags:JSON.parse(r.flags||'[]')).length);
 const ext=(win,pick)=>{
  if(nowMs<win.to)return {value:null,status:'pending'};
  const v=clean.filter(r=>{const t=Date.parse(r.time_utc);return t>=win.from&&t<=win.to&&num(r.temperature_c)!==null;});
  const halves=new Set(v.map(r=>Math.floor(Date.parse(r.time_utc)/HALF))).size,need=Math.ceil((win.to-win.from)/HALF*MIN_COVERAGE);
  if(halves<need)return {value:null,status:'insufficient',readings:halves,needed:need};
  return {value:pick(v.map(r=>r.temperature_c)),status:'ok',readings:halves};
 };
 const rain=(()=>{
  if(nowMs<w.rain.to)return {value:null,status:'pending'};
  const inc=rainIncrements(clean).filter(i=>i.from_ms>=w.rain.from&&i.to_ms<=w.rain.to);
  const covered=inc.reduce((s,i)=>s+(i.to_ms-i.from_ms),0);
  if(covered<(w.rain.to-w.rain.from)*0.9)return {value:null,status:'insufficient',covered_hours:r1(covered/MS_H)};
  return {value:r1(inc.reduce((s,i)=>s+i.mm,0)),status:'ok',covered_hours:r1(covered/MS_H),rain_day:null};
 })();
 if(rain.status==='ok')rain.rain_day=rain.value>=0.2;
 return {tmax:ext(w.tmax,v=>Math.max(...v)),tmin:ext(w.tmin,v=>Math.min(...v)),rain};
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
 const out={engine:hours.map(h=>({valid_utc:h.valid_utc,temp:num(h.temp),rain:num(h.rain)}))};
 for(const m of models)out[m]=hours.map(h=>({valid_utc:h.valid_utc,temp:num(h.per_model?.[m]?.[PER_MODEL_INDEX.temp]),rain:num(h.per_model?.[m]?.[PER_MODEL_INDEX.rain])}));
 // Plain mean of all four models, only where every model has a value (otherwise it is not a four-model mean).
 out.four_model_mean=hours.map(h=>{
  const v=k=>models.map(m=>num(h.per_model?.[m]?.[PER_MODEL_INDEX[k]]));
  const mean=k=>{const a=v(k);return a.length===models.length&&a.every(x=>x!==null)?a.reduce((s,x)=>s+x,0)/a.length:null;};
  return {valid_utc:h.valid_utc,temp:mean('temp'),rain:mean('rain')};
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
  rain_range_text:r.rain_range_text,precis:r.precis};
}

// All matched records for one area and day. engineRuns: [{run_id, issue_utc, hours:[{valid_utc,temp,rain,per_model}]}]
export function matchedDay({area,day,engineRuns,bomRows,obsRows,station,models,nowMs=Date.now()}){
 const observed=observedDay(obsRows,day,nowMs);
 const obsClean=(obsRows||[]).map(r=>({...r,flags:Array.isArray(r.flags)?r.flags:JSON.parse(r.flags||'[]')}));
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
