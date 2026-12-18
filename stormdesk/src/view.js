// Pure view model: engine snapshot → what the page shows, with a source and time on every value.
// Rules: observed values only from a fresh station reading; forecasts are labelled BOM (official) or models
// (independent); missing data stays missing, never zero; severe classes keep the engine's 0–3 scale.
import { AREAS } from './data.js';

export const OBS_FRESH_MIN=90;
// A "no warning" result older than this (or from a stale fallback snapshot) is not shown as current.
export const WARN_CURRENT_MIN=30;
const MS_H=3600000;
const aest=ms=>new Date(ms+10*MS_H);
export function clockAest(iso){
 const ms=Date.parse(iso);if(!Number.isFinite(ms))return null;
 const d=aest(ms),h=d.getUTCHours(),m=d.getUTCMinutes();
 return (h%12||12)+(m?':'+String(m).padStart(2,'0'):'')+(h<12?' am':' pm');
}
export function dayAest(iso){
 const ms=Date.parse(iso);if(!Number.isFinite(ms))return null;
 const d=aest(ms);
 return ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getUTCDay()]+' '+d.getUTCDate()+' '+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getUTCMonth()];
}
// "3:40 pm" today, "Mon 16 Nov, 3:40 pm" otherwise.
export function whenAest(iso,nowMs=Date.now()){
 const c=clockAest(iso);if(!c)return null;
 const same=aest(Date.parse(iso)).toISOString().slice(0,10)===aest(nowMs).toISOString().slice(0,10);
 return same?c:dayAest(iso)+', '+c;
}
const localToIso=t=>t?new Date(Date.parse(t+':00+10:00')).toISOString():null;
const isNum=x=>typeof x==='number'&&Number.isFinite(x);
const median=v=>{const a=v.filter(isNum).sort((x,y)=>x-y);if(!a.length)return null;const m=a.length>>1;return a.length%2?a[m]:(a[m-1]+a[m])/2;};
const r1=x=>isNum(x)?Math.round(x*10)/10:null;
const r0=x=>isNum(x)?Math.round(x):null;

export const LEVEL_NAMES=['Limited','Some ingredients','Elevated','Strongly supportive'];
export const HAZARD_ROWS=[['development','Thunderstorms'],['organised','Organised severe storms'],['hail','Large hail'],['wind','Damaging wind'],['rain','Heavy rain']];

// Weather symbol for a period, from model sky/rain/storm wording and the severe class. Night uses the moon.
export function iconFor({sky,rainMm,pop,storms,stormClass,night}){
 if((stormClass??0)>=2||(storms&&/ingredient|storm/i.test(storms)&&(stormClass??0)>=1))return 'storm';
 if(isNum(rainMm)&&rainMm>=1)return 'rain';
 if(isNum(rainMm)&&rainMm>=0.2||(isNum(pop)&&pop>=40))return 'showers';
 const s=String(sky||'').toLowerCase();
 if(/overcast|cloudy(?! periods)|mostly cloudy/.test(s)&&!/partly/.test(s))return 'cloud';
 if(/partly|some cloud|cloud/.test(s))return night?'partly-night':'partly';
 return night?'clear-night':'sun';
}
// Median of each model's total rain across a set of parts (each part lists per-model rain).
function modelRain(parts){
 const tot={};
 for(const p of parts)for(const m of p.models||[])if(isNum(m.rain_mm))tot[m.model]=(tot[m.model]??0)+m.rain_mm;
 const v=Object.values(tot);
 return v.length?{median:r1(median(v)),low:r1(Math.min(...v)),high:r1(Math.max(...v)),models:v.length}:null;
}
const maxOf=(parts,k)=>{const v=parts.map(p=>p[k]).filter(isNum);return v.length?Math.max(...v):null;};
const minOf=(parts,k)=>{const v=parts.map(p=>p[k]).filter(isNum);return v.length?Math.min(...v):null;};
function windOf(parts){
 const p=parts.filter(x=>isNum(x.wind_kmh));
 if(!p.length)return null;
 const g=parts.flatMap(x=>x.gust_range_kmh||[]).filter(isNum);
 const dirs=p.map(x=>x.wind_dir).filter(Boolean);
 const dir=dirs.length?dirs.sort((a,b)=>dirs.filter(x=>x===b).length-dirs.filter(x=>x===a).length)[0]:null;
 return {dir,speed:r0(median(p.map(x=>x.wind_kmh))),gust:g.length?Math.max(...g):null};
}
// Severe class for a local window from the engine's 6-hour blocks (highest block overlapping it).
function blockClass(severe,fromLocal,toLocal){
 const blocks=severe?.timing?.blocks||[];
 const v=blocks.filter(b=>b.block_start_aest<toLocal&&addH(b.block_start_aest,6)>fromLocal).map(b=>b.levels?.development).filter(isNum);
 return v.length?Math.max(...v):null;
}
const addH=(t,h)=>new Date(Date.parse(t+':00Z')+h*MS_H).toISOString().slice(0,16);

export function buildView(snap,{nowMs=Date.now()}={}){
 const a=AREAS[snap.area];
 const g=snap.glance,o=snap.obs,s=snap.severe,w=snap.warnings,acc=snap.accuracy;
 const v={area:snap.area,place:a.label,region:a.region,cache:snap.cache,stale_age_min:snap.stale_age_min??null,stale_reason:snap.stale_reason??null,
  fetched_utc:snap.fetched_utc,updated:whenAest(snap.fetched_utc,nowMs),available:!!(g&&g.today)};
 // Official warnings: active local and possible regional matches only; superseded/expired are inactive in the engine.
 const list=(w?.warnings||[]).filter(x=>x.active);
 const local=list.filter(x=>['inside_official_polygon','council_area_includes_place','town_named'].includes(x.relevance));
 const regional=list.filter(x=>['district_includes_place','possible_regional'].includes(x.relevance));
 const wAge=w?.checked_utc&&Number.isFinite(Date.parse(w.checked_utc))?Math.round((nowMs-Date.parse(w.checked_utc))/60000):null;
 v.warnings={feed_ok:!!w?.feed_ok,checked:w?.checked_utc?whenAest(w.checked_utc,nowMs):null,age_min:wAge,
  current:!!w?.feed_ok&&wAge!==null&&wAge>=-5&&wAge<=WARN_CURRENT_MIN&&snap.cache!=='stale',
  local:local.slice(0,4).map(x=>({title:x.title,issued:x.issued_utc?whenAest(x.issued_utc,nowMs):null,url:safeUrl(x.url),basis:x.relevance==='inside_official_polygon'?'Inside the official warning area':x.relevance==='town_named'?'Names '+a.label:'Council area includes '+a.label})),
  regional:regional.slice(0,3).map(x=>({title:x.title,issued:x.issued_utc?whenAest(x.issued_utc,nowMs):null,url:safeUrl(x.url)})),
  regional_count:regional.length};
 // Now: a station reading only when it is fresh.
 const fresh=o&&o.status==='ok'&&isNum(o.latest?.temperature_c)&&isNum(o.observation_age_minutes)&&o.observation_age_minutes<=OBS_FRESH_MIN;
 const today=g?.today,tomorrow=g?.tomorrow;
 v.now=fresh?{kind:'observed',temp:o.latest.temperature_c,feels:o.latest.apparent_temp_c??null,time:clockAest(o.observed_utc),age:o.observation_age_minutes,
   station:(a.stationNote||o.station_label+' station'),humidity:o.latest.relative_humidity_percent??null,dew:o.latest.dew_point_c??null,
   wind_dir:o.latest.wind_direction&&o.latest.wind_direction!=='CALM'?o.latest.wind_direction:null,calm:o.latest.wind_direction==='CALM',
   wind:o.latest.wind_kmh??null,gust:o.latest.gust_kmh??null,rain9:o.latest.rain_since_9am_mm??null,pressure:o.latest.pressure_msl_hpa??null}
  :{kind:'forecast',temp:today?.temperature?.bom_max??today?.temperature?.model_max??null,
   source:isNum(today?.temperature?.bom_max)?'BOM forecast maximum for today':'Model forecast maximum for today',
   reason:o?.observed_utc?'Latest station reading is from '+whenAest(o.observed_utc,nowMs)+', too old to show as current.':'No station reading available right now.'};
 if(!g||!today){v.days=[];v.summary=null;}
 else{
  const tParts=today.parts||[];
  const dayParts=tParts.filter(p=>['morning','afternoon'].includes(p.id)||(/^Rest of (morning|afternoon)/.test(p.label)));
  const nightParts=tParts.filter(p=>['evening','overnight','early_morning'].includes(p.id));
  const tmParts=(tomorrow?.parts||[]).filter(p=>['morning','afternoon'].includes(p.id));
  const bomT=today.bom,bomTm=tomorrow?.bom;
  const sevDay=d=>(s?.daily||[]).find(x=>x.date_aest===d)?.levels?.development??null;
  const nightFrom=nightParts[0]?.from_aest,nightTo=nightParts.at(-1)?.to_aest;
  const panel=(id,title,when,parts,{bom,temp,tempLabel,stormClass,night})=>{
   const rain=modelRain(parts),wind=windOf(parts);
   const pop=maxOf(parts,'pop_max');
   const sky=parts.map(p=>p.sky).filter(Boolean)[Math.floor(parts.length/2)]||parts[0]?.sky||null;
   return {id,title,when,
    icon:iconFor({sky,rainMm:rain?.median,pop,storms:parts.map(p=>p.storms).filter(Boolean).join(' '),stormClass,night}),
    sky,temp,tempLabel,
    rain_chance:bom&&isNum(bom.chance_of_rain_percent)?{value:bom.chance_of_rain_percent,source:'BOM'}:isNum(pop)?{value:pop,source:'models, peak hour'}:null,
    rain_amount:bom?.rain_range?{text:bom.rain_range,source:'BOM'}:rain?{text:rain.median+' mm',range:rain.low===rain.high?null:rain.low+'–'+rain.high+' mm',source:'models'}:null,
    model_rain:rain,wind,storm:stormClass,bom_storms:bom?bom.storm_mentioned:null,resolved:parts.some(p=>p.resolved)};
  };
  const tMax=bomT?.max_c??null,tMaxModel=today.temperature?.model_max??null;
  const nightMin=bomTm?.min_c??null,nightMinModel=minOf(nightParts,'temp_min');
  v.days=[];
  if(dayParts.length)v.days.push(panel('today','Today',dayAest(localToIso(dayParts[0].from_aest)),dayParts,
   {bom:bomT,temp:isNum(tMax)?tMax:tMaxModel,tempLabel:isNum(tMax)?'Max · BOM':'Max · models',stormClass:sevDay(today.date_aest)}));
  if(nightParts.length)v.days.push(panel('tonight','Tonight',null,nightParts,
   {bom:null,temp:isNum(nightMin)?nightMin:nightMinModel,tempLabel:isNum(nightMin)?'Min · BOM':'Min · models',night:true,
    stormClass:nightFrom?blockClass(s,nightFrom,nightTo):null}));
  if(tomorrow)v.days.push(panel('tomorrow','Tomorrow',dayAest(localToIso(tomorrow.date_aest+'T06:00')),tmParts.length?tmParts:(tomorrow.parts||[]),
   {bom:bomTm,temp:isNum(bomTm?.max_c)?bomTm.max_c:tomorrow.temperature?.model_max??null,tempLabel:isNum(bomTm?.max_c)?'Max · BOM':'Max · models',stormClass:sevDay(tomorrow.date_aest)}));
  v.summary={
   today_max:{bom:tMax,model:r0(tMaxModel)},
   tonight_min:{bom:nightMin,model:r0(nightMinModel)},
   rain_chance:bomT&&isNum(bomT.chance_of_rain_percent)?{value:bomT.chance_of_rain_percent,source:'BOM',period:'today'}:null,
   rain_amount:{bom:bomT?.rain_range||null,model:modelRain(tParts)},
   precis:bomT?.precis||null,explanation:today.explanation||null,
   bom_issued:g.bom_issued_local?String(g.bom_issued_local):null,bom_status:g.bom_status,
   models:(g.models||[]).map(m=>({label:m.label,kind:m.source_kind})),model_status:g.status};
 }
 // Severe environment: today and tomorrow, 0–3 per hazard, with confidence and validity.
 if(s&&Array.isArray(s.daily)&&s.daily.length){
  const days=s.daily.slice(0,2);
  v.severe={status:s.status,days:days.map(d=>({date:d.date_aest,label:d.date_aest===today?.date_aest?'Today':d.date_aest===tomorrow?.date_aest?'Tomorrow':dayAest(localToIso(d.date_aest+'T12:00')),
    from:clockAest(localToIso(d.valid_from_aest)),to:d.valid_to_aest?.endsWith('T00:00')?'midnight':clockAest(localToIso(d.valid_to_aest)),
    complete:d.complete_day,levels:d.levels||{},main_period:d.main_period?.label||null,ok:d.status==='ok'})),
   confidence:s.confidence?.label||null,confidence_reasons:(s.confidence?.reasons||[]).slice(0,3),
   models:(s.models||[]).filter(m=>m.status==='ok').length,models_total:(s.models||[]).length,
   issued:s.checked_utc?whenAest(s.checked_utc,nowMs):null,
   verification:s.regional_verification?.verified?'The rules were backtested on the 2024–26 storm seasons for the Toowoomba area.'
    :s.regional_verification?.text?String(s.regional_verification.text).replace(/\s*\(docs\/[^)]*\)/g,''):null,
   simple:s.simple||null};
 }else v.severe=null;
 // Accuracy: counts only; scores appear on the accuracy page once the engine's minimum sample is met.
 const ag=acc?.at_a_glance;
 v.accuracy=ag?{archived:ag.archived_forecasts,verified:ag.verified_forecasts,awaiting:ag.awaiting_outcome,observation_days:ag.observation_days,
  min_cases:ag.criteria?.min_cases??null,status:acc.status}:acc?{status:acc.status}:null;
 v.radar=snap.radar&&snap.radar.status==='ok'?{time:whenAest(snap.radar.newest_utc,nowMs),age:snap.radar.age_min}:null;
 v.sources=snap.sources||{};
 v.partial=!!(g&&g.status!=='ok')||Object.values(v.sources).some(x=>x&&!x.ok);
 return v;
}
// Only official http(s) links are rendered.
export function safeUrl(u){try{const x=new URL(u);return /^https?:$/.test(x.protocol)?x.href:null;}catch{return null;}}
