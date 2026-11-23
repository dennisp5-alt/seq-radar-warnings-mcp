// Independent forecast engine, v0 (Stage 1, shadow mode): pure functions, no network, no storage.
// Combines the four existing models (ECMWF, GFS, ICON, UKMO) hour by hour with a robust median, reports the
// range across models and which models were missing, and reuses the severe engine's thunderstorm rules.
// It never reads BOM forecasts: its only inputs are model values and their run metadata (tested).
import { pointHours, alignedConsensus, persistentLevel, maxLevel, blockOf, blockLabel, levelLabel, HAZARDS, num, LEVELS } from './severe-core.js';

export const ENGINE_VERSION='0.1.0-shadow';
export const MS_H=3600000;
export const LEAD_HOURS=48;
export const MIN_MODELS=2;          // fewer than two models: no combined value for that hour
export const RAIN_HOUR_MM=0.2;      // a model "shows rain" in an hour at 0.2 mm or more (smallest BOM gauge step)
export const RAIN_DAY_MM=1;         // a model "shows rain" on a day at 1 mm or more
// [stored name, Open-Meteo field, decimals]
export const VARIABLES=Object.freeze([
 ['temp','temperature_2m',1],['rh','relative_humidity_2m',0],['dew','dew_point_2m',1],
 ['wind','wind_speed_10m',0],['gust','wind_gusts_10m',0],['cloud','cloud_cover',0],['rain','precipitation',1]
]);
export const EXTRA_FIELDS=Object.freeze(['relative_humidity_2m','cloud_cover']); // not in the severe field list

const r=(x,d)=>x===null||x===undefined?null:Math.round(x*10**d)/10**d;
export function median(values){
 const v=values.filter(x=>x!==null&&x!==undefined&&Number.isFinite(x)).sort((a,b)=>a-b);
 if(!v.length)return null;
 const m=v.length>>1;
 return v.length%2?v[m]:(v[m-1]+v[m])/2;
}
const mean=(v,d)=>{const x=v.filter(y=>y!==null&&y!==undefined);return x.length?r(x.reduce((a,b)=>a+b,0)/x.length,d):null;};
const angDiff=(a,b)=>{const d=Math.abs(a-b)%360;return d>180?360-d:d;};
// Circular median: the model direction with the smallest total angular distance to the others.
export function circularMedian(degs){
 const v=degs.filter(x=>x!==null&&x!==undefined&&Number.isFinite(x));
 if(!v.length)return null;
 let best=v[0],bestSum=Infinity;
 for(const c of v){const s=v.reduce((t,x)=>t+angDiff(c,x),0);if(s<bestSum-1e-9){best=c;bestSum=s;}}
 return best;
}
// Largest angular gap between any two model directions (0 when one model).
export function directionSpread(degs){
 const v=degs.filter(x=>x!==null&&x!==undefined&&Number.isFinite(x));
 let m=0;for(let i=0;i<v.length;i++)for(let j=i+1;j<v.length;j++)m=Math.max(m,angDiff(v[i],v[j]));
 return v.length?Math.round(m):null;
}
export const aestOf=ms=>new Date(ms+10*MS_H).toISOString().slice(0,16);
export const utcOfAest=t=>Date.parse(t+':00+10:00');

// Hours strictly after issue, up to LEAD_HOURS ahead, from each model's centre-point series.
// models: {model: {hourly}} for usable models only. Returns rows with median/low/high/n per variable.
export function combineHours(models,issueMs,{leadHours=LEAD_HOURS}={}){
 const names=Object.keys(models);
 const times=new Set();
 for(const m of names)for(const t of models[m].hourly?.time||[]){const ms=utcOfAest(t);if(ms>issueMs&&ms<=issueMs+leadHours*MS_H)times.add(t);}
 const index=Object.fromEntries(names.map(m=>[m,new Map((models[m].hourly?.time||[]).map((t,i)=>[t,i]))]));
 return [...times].sort().map(t=>{
  const ms=utcOfAest(t),row={valid_utc:new Date(ms).toISOString(),valid_aest:t,lead_h:Math.round((ms-issueMs)/MS_H*10)/10,per_model:{}};
  const val=(m,f)=>{const i=index[m].get(t);return i===undefined?null:num(models[m].hourly?.[f]?.[i]);};
  for(const m of names)row.per_model[m]=[...VARIABLES.map(([,f])=>val(m,f)),val(m,'wind_direction_10m')];
  const present=names.filter(m=>row.per_model[m].some(x=>x!==null));
  row.models_n=present.length;row.models_missing=names.filter(m=>!present.includes(m));
  VARIABLES.forEach(([k,,d],vi)=>{
   const v=names.map(m=>row.per_model[m][vi]).filter(x=>x!==null);
   const enough=v.length>=MIN_MODELS;
   row[k]=enough?r(median(v),d):null;row[k+'_lo']=enough?r(Math.min(...v),d):null;row[k+'_hi']=enough?r(Math.max(...v),d):null;row[k+'_n']=v.length;
  });
  const rainV=names.map(m=>row.per_model[m][6]).filter(x=>x!==null);
  row.rain_models=rainV.length>=MIN_MODELS?rainV.filter(x=>x>=RAIN_HOUR_MM).length:null;
  const dirs=names.map(m=>row.per_model[m][7]);
  row.dir=dirs.filter(x=>x!==null).length>=MIN_MODELS?circularMedian(dirs):null;
  row.dir_spread=dirs.filter(x=>x!==null).length>=MIN_MODELS?directionSpread(dirs):null;
  return row;
 });
}

// Thunderstorm classes with the severe engine's own rules (severe-core), over the engine's window.
// analyses: [{model, perPointHourly:[{hourly, elevation}]}] — the same sampling points as the severe engine.
export function thunderClasses(analyses,issueMs,{leadHours=LEAD_HOURS}={}){
 const fromAest=aestOf(issueMs+MS_H-(issueMs%MS_H)),toAest=aestOf(issueMs+(leadHours+1)*MS_H);
 const usable=analyses.map(a=>a.perPointHourly.map(p=>pointHours(p.hourly,p.elevation,fromAest,toAest)))
  .filter(pts=>pts.some(rows=>rows.some(x=>x.hazards.development!==null)));
 if(usable.length<MIN_MODELS)return {status:'insufficient_models',models_used:usable.length,hours:{},blocks:[],days:{}};
 const cons=alignedConsensus(usable);
 const hours={};
 for(const pt of cons)for(const x of pt){
  if(utcOfAest(x.time_aest)<=issueMs)continue;
  const h=hours[x.time_aest]??={development:null,organised:null};
  h.development=maxLevel([h.development,x.levels.development]);h.organised=maxLevel([h.organised,x.levels.organised]);
 }
 const keys=[...new Set(cons.flatMap(pt=>pt.map(x=>blockOf(x.time_aest))))].sort();
 const blocks=keys.map(b=>{
  const lv=Object.fromEntries(HAZARDS.map(h=>[h,maxLevel(cons.map(pt=>persistentLevel(pt.filter(x=>blockOf(x.time_aest)===b&&utcOfAest(x.time_aest)>issueMs).map(x=>x.levels[h]))))]));
  return {block_start_aest:b,label:blockLabel(b),levels:lv};
 }).filter(b=>HAZARDS.some(h=>b.levels[h]!==null));
 const days={};
 for(const b of blocks){const d=b.block_start_aest.slice(0,10);const cur=days[d]??=Object.fromEntries(HAZARDS.map(h=>[h,null]));for(const h of HAZARDS)cur[h]=maxLevel([cur[h],b.levels[h]]);}
 return {status:'ok',models_used:usable.length,hours,blocks,days};
}

// Daily summaries per AEST calendar day covered by the window, with per-model ranges.
export function dailySummaries(rows,models,thunder){
 const byDay={};
 for(const x of rows)(byDay[x.valid_aest.slice(0,10)]??=[]).push(x);
 return Object.entries(byDay).map(([day,hs])=>{
  const per=m=>hs.map(h=>h.per_model[m]).filter(Boolean);
  const modelStat=(vi,fn)=>models.map(m=>{const v=per(m).map(p=>p[vi]).filter(x=>x!==null);return v.length>=Math.max(1,Math.floor(hs.length*0.75))?fn(v):null;}).filter(x=>x!==null);
  const tmax=modelStat(0,v=>Math.max(...v)),tmin=modelStat(0,v=>Math.min(...v));
  const rainTot=modelStat(6,v=>v.reduce((a,b)=>a+b,0)),gmax=modelStat(4,v=>Math.max(...v));
  const stat=(v,d)=>v.length>=MIN_MODELS?{median:r(median(v),d),low:r(Math.min(...v),d),high:r(Math.max(...v),d),models:v.length}:null;
  return {date_aest:day,from_aest:hs[0].valid_aest,to_aest:hs[hs.length-1].valid_aest,hours:hs.length,partial:hs.length<24,
   temp_max:stat(tmax,1),temp_min:hs.length>=12?stat(tmin,1):null,rain_total:stat(rainTot,1),
   rain_models:rainTot.length>=MIN_MODELS?rainTot.filter(x=>x>=RAIN_DAY_MM).length:null,
   gust_max:stat(gmax,0),cloud_mean:mean(hs.map(h=>h.cloud),0),
   thunder:thunder?.days?.[day]||null};
 });
}

const dayName=d=>new Date(d+'T00:00:00Z').toLocaleDateString('en-AU',{weekday:'long',day:'numeric',month:'short',timeZone:'UTC'});
const hourText=t=>{const h=Number(t.slice(11,13));return (h%12||12)+(h<12?' am':' pm');};
// Plain-English lines from fixed rules; every number comes from the stored values.
export function summaryText(days,nModels){
 return days.map(d=>{
  const s=[];
  if(d.temp_max)s.push(`Top temperature about ${Math.round(d.temp_max.median)} °C (models ${Math.round(d.temp_max.low)}–${Math.round(d.temp_max.high)} °C)`+(d.temp_min?`, low about ${Math.round(d.temp_min.median)} °C`:'')+'.');
  if(d.rain_total){
   const n=d.rain_total.models;
   s.push(d.rain_models===0?`All ${n} models keep it below ${RAIN_DAY_MM} mm.`:
    `${d.rain_models} of ${n} models give ${RAIN_DAY_MM} mm or more; middle estimate ${d.rain_total.median} mm (range ${d.rain_total.low}–${d.rain_total.high} mm).`);
  }
  if(d.gust_max)s.push(`Strongest gusts about ${Math.round(d.gust_max.median)} km/h (models ${Math.round(d.gust_max.low)}–${Math.round(d.gust_max.high)}).`);
  if(d.thunder&&d.thunder.development!==null)s.push(`Thunderstorm environment: ${levelLabel(d.thunder.development)} (experimental, same rules as the severe assessment).`);
  const disagree=[];
  if(d.temp_max&&d.temp_max.high-d.temp_max.low>=3)disagree.push(`top temperature (${Math.round(d.temp_max.high-d.temp_max.low)} °C apart)`);
  if(d.rain_total&&d.rain_models>0&&d.rain_models<d.rain_total.models)disagree.push('whether it rains');
  if(disagree.length)s.push('Models disagree on '+disagree.join(' and ')+'.');
  const part=!d.partial?'':d.from_aest.slice(11,13)==='00'?` (until ${hourText(d.to_aest)})`:` (from ${hourText(d.from_aest)})`;
  return {date_aest:d.date_aest,heading:dayName(d.date_aest)+part,text:s.join(' '),disagreement:disagree};
 });
}

// The whole snapshot from model inputs. inputs: {model: {status, reason, run, centre:{hourly,elevation}, points:[{hourly,elevation}]}}
export function buildSnapshot({area,issueMs,issueSlot,inputs,observation=null}){
 const models=Object.keys(inputs);
 const usable={};
 const modelInfo=models.map(m=>{
  const x=inputs[m];
  const after=x.run?.available_utc&&Date.parse(x.run.available_utc)>issueMs; // published after issue: never used
  const ok=x.status==='ok'&&!after&&x.centre?.hourly;
  if(ok)usable[m]={hourly:x.centre.hourly};
  return {model:m,status:after?'excluded_published_after_issue':x.status,reason:x.reason||null,used:!!ok,retried:!!x.retried,
   ...(x.first_attempt_reason?{first_attempt_reason:x.first_attempt_reason,first_attempt_kind:x.first_attempt_kind??null,attempts:x.attempts??2,retry_elapsed_ms:x.retry_elapsed_ms??null}:{}),
   run_init_utc:x.run?.run_init_utc??null,run_available_utc:x.run?.available_utc??null,run_age_hours:x.run?.age_hours??null,
   stale:x.run?.stale??null,run_error:x.run?.run_error??null,data_fetched_utc:x.fetched_utc??null,
   missing_fields:x.missing_fields||[],grid:x.centre?{latitude:x.centre.latitude??null,longitude:x.centre.longitude??null,elevation_m:x.centre.elevation??null}:null};
 });
 const used=Object.keys(usable);
 const base={area,issue_slot_aest:issueSlot,issue_utc:new Date(issueMs).toISOString(),engine_version:ENGINE_VERSION,
  models:modelInfo,models_used:used,models_missing:models.filter(m=>!used.includes(m)),
  observation_at_issue:observation&&observation.observed_utc&&Date.parse(observation.observed_utc)<=issueMs?observation:null};
 if(used.length<MIN_MODELS)return {...base,status:'insufficient_models',hours:[],days:[],text:[],thunder:{status:'insufficient_models'}};
 const hours=combineHours(usable,issueMs);
 const thunder=thunderClasses(models.filter(m=>usable[m]&&inputs[m].points).map(m=>({model:m,perPointHourly:inputs[m].points})),issueMs);
 for(const h of hours){const t=thunder.hours?.[h.valid_aest];h.thunder_dev=t?.development??null;h.thunder_org=t?.organised??null;}
 const days=dailySummaries(hours,used,thunder);
 return {...base,status:used.length===models.length?'ok':'partial',hours,days,text:summaryText(days,used.length),
  thunder:{status:thunder.status,models_used:thunder.models_used,blocks:thunder.blocks},
  labels:{kind:'Experimental independent forecast (shadow mode). Not an official forecast and not shown in the app.',
   classes:LEVELS,observed:'observation_at_issue is a measurement, not a prediction.'}};
}
