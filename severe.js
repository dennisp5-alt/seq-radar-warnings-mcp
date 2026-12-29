// Severe Weather Intelligence: experimental thunderstorm-environment assessment.
// Regional, multi-model, valid-time aligned. Official BOM warnings always take precedence.
import { modelDiagnostics } from './storm-diagnostics.js';
import { samplingFor, coverageOf } from './places.js';
import { backtestContext } from './backtest-context.js';
import { resilientJson } from './resilience.js';
import { radarFrames } from './feeds.js';
import { localSeries } from './local-series.js';
import { warningRelevance, LOCAL_RELEVANCE, POSSIBLE_RELEVANCE } from './localwarnings.js';
import { stationObservations } from './observations.js';
import { bomForecast } from './bomforecast.js';
import {
 THRESHOLDS,BOM_SEVERE_CRITERIA,LEVELS,INSUFFICIENT,levelLabel,HAZARDS,num,round,
 pointHours,persistentLevel,timedPeaks,baselineRule,alignedConsensus,levelsOver,maxLevel,blockOf,blockLabel,combineModels,modelSpread,runAge,confidence,aestHour,aestDate
} from './severe-core.js';
import { SAMPLING, MODELS, SEVERE_MODELS, FIELDS, FALLBACK_FIELDS, CORE, fetchDeterministic, fetchFallback, runInfo, coverage, alignedEvidence, analyseModel } from './severe-models.js';
export { SAMPLING, SEVERE_MODELS, FIELDS, runInfo };

export const SEVERE_VERSION='1.0.0-experimental';


const memo=new Map();
const addH=(t,h)=>new Date(Date.parse(t+':00Z')+h*3600000).toISOString().slice(0,16);
const msg=e=>String(e?.message||e).slice(0,160);

function trend(rows,key,hours){
 const a=rows[0]?.[key],b=rows[Math.min(rows.length-1,hours)]?.[key];
 return a===null||b===null||a===undefined||b===undefined?null:round(b-a,1);
}
const HAZARD_TEXT={hail:'large hail (2 cm or larger)',wind:'damaging wind gusts (90 km/h or stronger)',rain:'heavy rain that could cause flash flooding'};
const HAZARD_SHORT={hail:'large hail',wind:'damaging wind gusts',rain:'heavy rain'};
// Model disagreement disclosure (information only; the combined levels and thresholds are unchanged).
// The combined level needs two models at the same town and hour, so a hazard that two or more models each show at
// different times or places, or that one model alone shows, does not reach it. Storm timing often differs between
// models by an hour or two, so those scenarios are physically credible and are disclosed rather than averaged away.
// Only when storms are at least possible (development >= 1) and the combined level for that hazard is below 2.
const listNames=n=>n.length<=1?(n[0]||''):n.slice(0,-1).join(', ')+' and '+n[n.length-1];
export function disagreementNotes(final,perModel,labels={}){
 if(!final)return [];
 const strong=h=>Object.entries(perModel?.[h]||{}).filter(([,x])=>x!==null&&x!==undefined&&x>=2).map(([m])=>m);
 const devModels=strong('development');
 const devFinal=final.development??null;
 // Storms must be at least possible overall, or individually likely in some model.
 if(!((devFinal!==null&&devFinal>=1)||devModels.length))return [];
 const out=[];
 if((devFinal===null||devFinal<2)&&devModels.length){
  const names=devModels.map(m=>labels[m]||m);
  out.push({hazard:'development',basis:'model_guidance',models:devModels,kind:devModels.length>=2?'timing_or_place':'single_model',combined_level:devFinal,
   text:devModels.length>=2
    ?'Possible storms. Model support: '+listNames(names)+' rate storm potential as elevated. Timing: they disagree on the hour or place, so this is not in the storm level above. Uncertainty: storms may not form.'
    :'One model only: storms. Model support: only '+names[0]+' rates storm potential as elevated; the other models rate it lower. Uncertainty: low confidence.'});
 }
 for(const h of ['hail','wind','rain']){
  if(final[h]!==null&&final[h]!==undefined&&final[h]>=2)continue;
  const models=strong(h);
  if(!models.length)continue;
  const names=models.map(m=>labels[m]||m);
  out.push({hazard:h,basis:'model_guidance',models,kind:models.length>=2?'timing_or_place':'single_model',combined_level:final[h]??null,
   text:models.length>=2
    ?'Possible '+HAZARD_SHORT[h]+'. Model support: '+listNames(names)+' show potential for it. Timing: they disagree on the hour or place, so it is not in the levels above. Uncertainty: it may not happen.'
    :'One model only: '+HAZARD_SHORT[h]+'. Model support: only '+names[0]+' shows potential for it; the other models rate it lower. Uncertainty: low confidence, not the expected outcome.'});
 }
 return out;
}
// The official-warning position, stated apart from the model notes so they can't be read as a warning or an all-clear.
// active: a thunderstorm or severe weather warning covers or names the place. local: another BOM warning covers or
// names it. regional: a warning is current for the district, but its area is not confirmed for this place.
export function disclosureOfficialText(state={}){
 if(state.active)return 'Official warnings: a BOM warning is current for this place and takes precedence over this model guidance.';
 if(state.feed_ok===false)return 'Official warnings: BOM warnings could not be checked, so check BOM directly. This model guidance is not a warning.';
 if(state.local)return 'Official warnings: a BOM warning covers or names this place. Check it first; it takes precedence over this model guidance.';
 if(state.regional)return 'Official warnings: a BOM warning is current for this district, but its area is not confirmed for this place. Check it; it takes precedence over this model guidance.';
 if(state.partial)return 'Official warnings: one of the two BOM warning feeds could not be read, so a warning may be missing. Check BOM directly. This model guidance is not a warning.';
 return 'Official warnings: this model guidance is not a BOM warning. Follow BOM warnings.';
}
// Storm rain caveat (wording only; levels, thresholds and rain amounts unchanged). Development-period check,
// Toowoomba region, 16 Nov - 9 Dec: on days the combined storm development level was 2 or higher, rain of 10 mm or
// more fell somewhere in the region on 5 of 6 days, and at Toowoomba and Warwick the measured rain averaged
// 17 mm against a 3.6 mm model median (3 of 6 station-days above the wettest model). On other days it averaged
// 2.6 mm against 1.5 mm. Global models smooth out storm rain, so the caveat applies on storm days only.
export const STORM_RAIN_CAVEAT='Storm rain: models often underestimate it, so local falls could be much heavier than the forecast rain amounts.';
export const stormRainCaveat=final=>!!final&&final.development!==null&&final.development!==undefined&&final.development>=2;
function simpleText(final,where,period,conf,official,notes=[],officialState={}){
 const dev=final.development,org=final.organised;
 let what;
 if(dev===null)what='There is not enough model information to judge the storm environment. Check BOM forecasts and warnings.';
 else if(dev===0)what='The forecast environment gives little support for thunderstorms.';
 else if(dev===1)what='A few storm ingredients are present, but storms may not form.';
 else if(org!==null&&org>=2)what='The environment could support thunderstorms, and some could become severe.';
 else what='The environment could support thunderstorms. Organised severe storms are less supported.';
 const hazards=['hail','wind','rain'].filter(h=>final[h]!==null&&final[h]>=2).map(h=>HAZARD_TEXT[h]);
 return {what_could_happen:what,
  main_hazards:(hazards.length?'If storms form, the environment supports: '+hazards.join('; ')+'.':'No hazard stands out above "some supportive ingredients".')+
   (stormRainCaveat(final)?' '+STORM_RAIN_CAVEAT:'')+
   (notes.length?' Model disagreement (guidance beyond the levels above): '+notes.map(n=>n.text).join(' ')+' '+disclosureOfficialText(officialState):''),
  storm_rain_caveat:stormRainCaveat(final),
  model_disagreement:notes.map(({hazard,basis,models,kind,combined_level})=>({hazard,basis,models,kind,combined_level,official_warning:false})),
  period_that_matters:period?period.label:null,
  where:where,confidence:conf.label,
  official_warnings:official,
  reminder:'Experimental guidance from model ingredients, not a forecast that storms will occur. Follow BOM warnings.'};
}
// Warning type from the BOM title and summary. Any warning screened to the area is shown, not only
// thunderstorm warnings: a Severe Weather Warning for damaging winds or flash flooding matters too.
export function warningType(w){
 const t=(w.title+' '+(w.summary||'')).toLowerCase().replace(/\s+/g,' ');
 if(/severe thunderstorm/.test(t))return 'severe_thunderstorm';
 if(/thunderstorm/.test(t))return 'thunderstorm';
 if(/severe weather|damaging wind|destructive wind|heavy rain|intense rain|flash flood/.test(t))return 'severe_weather';
 if(/flood/.test(t))return 'flood';
 if(/fire/.test(t))return 'fire';
 return 'other';
}
const inactive=w=>/final|cancel|test|past_stated_expiry/i.test(w.validity||'');
async function officialWarnings(area){
 try{
  const r=await warningRelevance(area);
  if(r.feed_ok===false)return {status:r.status,feed_ok:false,checked_utc:r.checked_utc,local_warnings:[],possible_regional_warnings:[],
   possible_local_thunderstorm_warnings:[],text:'Warning feeds could not be checked. Check BOM directly.',official_page:'https://www.bom.gov.au/qld/warnings/'};
  const live=(r.warnings||[]).filter(w=>w.active);
  const view=w=>({title:w.title,type:warningType(w),relevance:w.relevance,relevance_basis:w.relevance_basis,
   issued_utc:w.issued_utc||null,expires:w.expires||null,url:w.url,validity:w.validity,source:w.source});
  const local=live.filter(w=>LOCAL_RELEVANCE.includes(w.relevance));
  const regional=live.filter(w=>POSSIBLE_RELEVANCE.includes(w.relevance));
  const stormy=w=>['severe_thunderstorm','thunderstorm','severe_weather'].includes(warningType(w));
  const partial=r.status==='partial_feed_failure';
  return {status:r.status,feed_ok:true,partial,checked_utc:r.checked_utc,
   local_warnings:local.map(view),possible_regional_warnings:regional.map(view),
   // Kept for older app versions: only warnings that name or contain the place.
   possible_local_thunderstorm_warnings:local.filter(stormy).map(view),
   text:local.some(stormy)?'A BOM warning covers or names this place. It takes precedence over this assessment.':
    local.length?'A BOM warning covers or names this place. Check it first.':
    regional.length?'Possible regional BOM warning nearby; its exact area is not verified for this place.':
    partial?'One of the two BOM warning feeds could not be read, so a warning may be missing. Check BOM directly.':'No active BOM warning matched this area in the feed.',
   coverage_note:'Official polygons are used when the feed supplies them; otherwise the warning text. Open the BOM warning to confirm the area and current status.',
   official_page:'https://www.bom.gov.au/qld/warnings/'};
 }catch(e){return {status:'unavailable',feed_ok:false,error:msg(e),text:'Warning feeds could not be checked. Check BOM directly.',official_page:'https://www.bom.gov.au/qld/warnings/'};}
}
async function observationsFor(cfg,models,nowMs){
 const hour=aestHour(nowMs);
 const res=await Promise.all(cfg.stations.map(s=>stationObservations(s,8).catch(e=>({status:'unavailable',station:s,errors:[msg(e)]}))));
 return res.map(o=>{
  if(o.status!=='ok')return {station:o.station,label:o.station_label||o.station,status:o.status};
  const L=o.latest,loc=o.station_location;
  // Nearest sampled point and the model value for the current hour, to show model moisture bias.
  const near=cfg.points.map((p,k)=>({k,d:Math.hypot(p.latitude-loc.latitude,p.longitude-loc.longitude)})).sort((a,b)=>a.d-b.d)[0];
  const comparisons=models.filter(m=>m.status==='ok'&&m.perPoint[near.k]).map(m=>{
   const r=m.perPoint[near.k].rows.find(x=>x.time_aest===hour);
   return r?{model:m.model,model_dew_point_c:r.dew_point_c,model_temp_c:r.temp_c,
    dew_point_obs_minus_model_c:L.dew_point_c!==null&&r.dew_point_c!==null?round(L.dew_point_c-r.dew_point_c):null}:null;
  }).filter(Boolean);
  const gusts=(o.history||[]).map(h=>h.gust_kmh).filter(x=>x!==null);
  return {station:o.station,label:o.station_label,status:'ok',type:'observed',observed_utc:o.observed_utc,
   age_minutes:o.observation_age_minutes,temperature_c:L.temperature_c,dew_point_c:L.dew_point_c,
   wind:L.wind_direction+' '+(L.wind_kmh??'?')+' km/h',gust_kmh:L.gust_kmh,
   max_recent_gust_kmh:gusts.length?Math.max(...gusts):null,rain_since_9am_mm:L.rain_since_9am_mm,
   compared_with:cfg.points[near.k].name,model_comparison:comparisons};
 });
}
// fetchOpts: request policy for the model data. The app's live requests use the defaults (short timeout,
// skip a host that was just slow). The scheduled archive passes SCHEDULED_FETCH (see severe-history.js).
const rawLists=new Map();
function keepRaw(area,model,v){let m=rawLists.get(area);if(!m){m=new Map();rawLists.set(area,m);}m.set(model,v);}
/** The deterministic lists behind the last severe assessment for an area in this isolate (or null per model). */
export function severeRawLists(area){const m=rawLists.get(area);return m?Object.fromEntries(m):{};}
// Everything that depends on the official warnings: the during-event phase, the confidence note and the summary text.
function officialParts(warn,ctx){
 const officialActive=(warn.possible_local_thunderstorm_warnings||[]).length>0;
 const phase=officialActive||ctx.recentGust>=90?'during_event':ctx.period&&ctx.period.hours_ahead<12?'0–12 h':'12–48 h';
 const conf=confidence({...ctx.confArgs,official:officialActive});
 const simple=simpleText(ctx.final,ctx.where,ctx.period,conf,warn.text,ctx.notes,
  {active:officialActive,local:(warn.local_warnings||[]).length>0,regional:(warn.possible_regional_warnings||[]).length>0,
   partial:!!warn.partial,feed_ok:warn.feed_ok!==false});
 return {officialActive,phase,conf,simple};
}
export function withOfficial(result,warn,ctx){
 if(!ctx)return {...result,official_warnings:warn};
 const {phase,conf,simple}=officialParts(warn,ctx);
 return {...result,official_warnings:warn,phase,confidence:conf,simple};
}
/**
 * Every model at the centre point (the requested place), at one common valid hour: the hour in the key period (or the
 * whole window when no period stands out) with output from the most models; ties go to the strongest mean support
 * (organised, then development class, then CAPE), the same order the per-model evidence uses. A model without output at
 * that hour is listed with a null value, never filled from another hour. The comparison hour is not a probability or a
 * forecast of storm timing.
 */
export function localEvidence(ok,period,centre){ // ties: most models, then mean organised, development, CAPE; then earliest hour
 if(!centre)return null;
 const inPeriod=r=>!period||blockOf(r.time_aest)===period.block_start_aest;
 const byModel=ok.map(m=>new Map((m.perPoint?.[0]?.rows||[]).filter(inPeriod).map(r=>[r.time_aest,r])));
 const score=h=>{
  const rs=byModel.map(x=>x.get(h)).filter(Boolean);
  const mean=f=>rs.length?rs.reduce((s2,r)=>s2+(f(r)??-1),0)/rs.length:-1;
  return [rs.length,mean(r=>r.hazards?.organised),mean(r=>r.hazards?.development),mean(r=>r.cape_jkg)];
 };
 const better=(a,b)=>{for(let i=0;i<a.length;i++){if(a[i]!==b[i])return a[i]>b[i];}return false;};
 let common=null,best=null;
 for(const h of [...new Set(byModel.flatMap(x=>[...x.keys()]))].sort()){const sc=score(h);if(!best||better(sc,best)){best=sc;common=h;}}
 return {point:centre.name,id:centre.id,latitude:centre.latitude,longitude:centre.longitude,
  common_valid_aest:common,models_with_output:best?best[0]:0,
  selection:(period?'Hour in the key period ('+period.label+')':'Hour in the forecast window')+' with output from the most models at this place; ties go to the strongest mean support.',
  note:"Comparison at one place and one valid hour. Each model's own maximum-support hour and point are in evidence[].",
  models:ok.map((m,i)=>{
   const p=m.perPoint?.[0];const r=common?byModel[i].get(common):null;
   return {model:m.model,label:m.label,source_kind:m.source_kind,run_init_utc:m.run?.run_init_utc||null,
    grid:p?{...p.grid,elevation_m:p.elevation_m}:null,valid_time_aest:r?common:null,
    aligned:r?alignedEvidence(r,m.source_kind):null,note:r?null:'No output from this model at the common hour.'};
  })};
}

export async function severeAssessment({area='toowoomba',nowMs=Date.now(),useCache=true,fetchOpts={},withDiagnostics=false}={}){
 const cfg=SAMPLING[area]??samplingFor(area);
 if(!cfg)return {status:'invalid_area',valid_areas:Object.keys(SAMPLING),note:'Any Queensland BOM forecast town is also accepted as q:<town id>.'};
 const key=area+':'+Math.floor(nowMs/600000);
 if(useCache&&memo.has(key)){
  // The model assessment is reused for 10 minutes, but the official-warning part is refreshed on every request
  // (the warnings feed itself is reused for at most a minute), so a new, cancelled or unreadable warning shows promptly.
  const hit=memo.get(key);
  const warn=await officialWarnings(hit.warningArea);
  return withOfficial(hit.result,warn,hit.ctx);
 }
 const checked_utc=new Date(nowMs).toISOString();
 const fromAest=aestHour(nowMs),toAest=aestHour(nowMs+48*3600000);
 rawLists.set(area,new Map()); // only this computation's deterministic lists are kept
 // Run-time lookups start now, alongside the model requests, for both the deterministic run and its
 // ensemble fallback, so a fallback adds no extra wait.
 const detRunsP=Promise.all(Object.keys(MODELS).map(m=>runInfo(m,nowMs)));
 const ensRunsP=Promise.all(Object.keys(MODELS).map(m=>MODELS[m].ensemble?runInfo(m,nowMs,MODELS[m].ensemble):Promise.resolve({run_init_utc:null,age_hours:null,stale:null})));
 const [modelResults,warn,radar,bom]=await Promise.all([
  Promise.all(Object.keys(MODELS).map(async model=>{
   try{const d=await fetchDeterministic(model,cfg.points,undefined,fetchOpts);
    // The raw lists are kept for this isolate so the technical briefing reads this exact data (no second request).
    keepRaw(area,model,{list:d.list,fetched_utc:d.meta?.fetched_utc??null,cache_status:d.meta?.cache_status??null,points:cfg.points.map(p=>p.id),at:nowMs});
    const a=analyseModel(model,d,cfg.points,fromAest,toAest,'deterministic');
    // Shadow diagnostics for the archive only (Stage 3C), from the data already fetched; never shown.
    if(withDiagnostics){try{a.shadow_diagnostics=modelDiagnostics(d.list,fromAest,toAest,cfg.points.map(p=>p.id));}catch(e){a.shadow_diagnostics={error:msg(e)};}}
    return a;}
   catch(primary){
    try{const f=await fetchFallback(model,cfg.points[0],fetchOpts);
     const a=analyseModel(model,f,[cfg.points[0]],fromAest,toAest,'ensemble_control_fallback');
     return {...a,label:MODELS[model].label+' — ensemble control run (fallback)',ensemble_model:f.ensemble_model,
      fallback_reason:msg(primary),fallback_note:'Control member of '+f.ensemble_model+', centre point only. Not the deterministic run; some steps are 3-hourly.'};
    }catch(secondary){return {model,label:MODELS[model].label,status:'unavailable',reason:'Deterministic: '+msg(primary)+'; fallback: '+msg(secondary)};}
   }
  })),
  officialWarnings(cfg.warning_area),
  radarFrames().catch(e=>({status:'unavailable',error:msg(e)})),
  bomForecast({area:cfg.bom_area}).catch(e=>({status:'unavailable',reason:msg(e)}))
 ]);
 const [detRuns,ensRuns]=await Promise.all([detRunsP,ensRunsP]);
 const runs=modelResults.map((m,i)=>m.source_kind==='ensemble_control_fallback'?ensRuns[i]:detRuns[i]);
 modelResults.forEach((m,i)=>Object.assign(m,{run:runs[i]}));
 const ok=modelResults.filter(m=>m.status==='ok');
 const deterministic=ok.filter(m=>m.source_kind==='deterministic');
 const obs=await observationsFor(cfg,ok,nowMs);

 // Model agreement first, at the same point and valid hour; regional, block and daily classes follow.
 const cons=alignedConsensus(ok.map(m=>m.perPoint.map(p=>p.rows)));
 const pointLevels=cons.map(hours=>levelsOver(hours));
 const regionLevel=(m,h)=>maxLevel(m.perPoint.map(p=>p.levels[h])); // single-model view only
 const final={},centre={},perModel={};
 for(const h of HAZARDS){
  final[h]=maxLevel(pointLevels.map(p=>p[h]));
  centre[h]=pointLevels[0]?.[h]??null;
  perModel[h]=Object.fromEntries(ok.map(m=>[m.model,regionLevel(m,h)]));
 }
 const inRange=(from,to)=>x=>x.time_aest>=from&&x.time_aest<to;
 const blockKeys=[...new Set(cons.flatMap(hours=>hours.map(x=>blockOf(x.time_aest))))].sort();
 const blocks=blockKeys.map(b=>{
  const lv=Object.fromEntries(HAZARDS.map(h=>[h,maxLevel(cons.map(hours=>persistentLevel(hours.filter(x=>blockOf(x.time_aest)===b).map(x=>x.levels[h]))))]));
  const hoursAhead=round((Date.parse(b+':00+10:00')-nowMs)/3600000,0);
  // Supporting evidence: point-hours in the block at or above the block's development class (used to
  // choose between blocks of equal class; Phase 8 backtest, docs/BACKTEST.md).
  const top=lv.development??0;
  const support=top<1?0:cons.reduce((s2,hours)=>s2+hours.filter(x=>blockOf(x.time_aest)===b&&(x.levels.development??-1)>=top).length,0);
  return {block_start_aest:b,block_end_aest:addH(b,6),label:blockLabel(b),hours_ahead:Math.max(0,hoursAhead),
   horizon:hoursAhead<12?'0–12 h':'12–48 h',levels:lv,support,labels:Object.fromEntries(HAZARDS.map(h=>[h,levelLabel(lv[h])]))};
 });
 const rank=b=>[(b.levels.organised??-1),(b.levels.development??-1)];
 // The most important period: the highest-class block; among blocks of equal class, the one with the most
 // supporting evidence (backtest 2024–26: storms inside the chosen block on 55 of 91 days, mean miss 1.2 h,
 // versus 42 and 2.3 h when ties went to the earliest block). Other equal blocks are listed, not merged.
 const periodOf=list=>{
  const top=list.length?list.reduce((a,b)=>{const x=rank(a),y=rank(b);
   return y[0]>x[0]||(y[0]===x[0]&&y[1]>x[1])||(y[0]===x[0]&&y[1]===x[1]&&(b.support??0)>(a.support??0))?b:a;}):null;
  if(!top||(top.levels.development??0)<1)return null;
  const same=list.filter(b=>b!==top&&rank(b)[0]===rank(top)[0]&&rank(b)[1]===rank(top)[1]);
  return {...top,blocks_spanned:1,also_supportive:same.map(b=>b.label),tie_break:same.length?'most supporting evidence':null};
 };
 const period=periodOf(blocks);
 // One entry per local date in the window, each with explicit validity, so a daily forecast only
 // shows the assessment for hours that fall inside that day.
 const dates=[...new Set(cons.flatMap(hours=>hours.map(x=>x.time_aest.slice(0,10))))].sort();
 const daily=dates.map(d=>{
  const from=d+'T00:00'<fromAest?fromAest:d+'T00:00',to=addH(d+'T00:00',24)>toAest?toAest:addH(d+'T00:00',24);
  const keep=inRange(from,to);
  const lv=Object.fromEntries(HAZARDS.map(h=>[h,maxLevel(cons.map(hours=>levelsOver(hours,keep)[h]))]));
  const hours=new Set(cons.flatMap(hs=>hs.filter(keep).map(x=>x.time_aest))).size;
  const p=periodOf(blocks.filter(b=>b.block_start_aest.startsWith(d+'T')));
  const best=maxLevel(cons.map(hs=>{const l=levelsOver(hs,keep);return l.organised??l.development;}));
  const where=best!==null&&best>=1?cfg.points.filter((pt,k)=>{const l=cons[k]?levelsOver(cons[k],keep):null;return l&&(l.organised??l.development)===best;}).map(pt=>pt.name):[];
  return {date_aest:d,valid_from_aest:from,valid_to_aest:to,
   valid_from_utc:new Date(Date.parse(from+':00+10:00')).toISOString(),valid_to_utc:new Date(Date.parse(to+':00+10:00')).toISOString(),
   hours_covered:hours,complete_day:hours>=24,status:hours<3?'insufficient_hours':'ok',
   levels:hours<3?Object.fromEntries(HAZARDS.map(h=>[h,null])):lv,labels:Object.fromEntries(HAZARDS.map(h=>[h,levelLabel(hours<3?null:lv[h])])),
   main_period:p?{label:p.label,from_aest:p.block_start_aest,to_aest:p.block_end_aest,also_possible:p.also_supportive}:null,where,
   backtest:hours<3||area!=='toowoomba'?null:backtestContext(lv.development,d)};
 });

 // Geography: each sampled point's combined classes and its sector.
 const geography=cfg.points.map((p,k)=>{
  const lv=pointLevels[k]||Object.fromEntries(HAZARDS.map(h=>[h,null]));
  return {id:p.id,name:p.name,sector:p.sector,latitude:p.latitude,longitude:p.longitude,
   model_grids:Object.fromEntries(ok.filter(m=>m.perPoint[k]).map(m=>[m.model,m.perPoint[k].grid])),
   models_reporting:ok.filter(m=>m.perPoint[k]).length,levels:lv,labels:Object.fromEntries(HAZARDS.map(h=>[h,levelLabel(lv[h])]))};
 });
 const best=Math.max(...geography.map(g=>g.levels.organised??g.levels.development??-1));
 const whereList=best>=1?geography.filter(g=>(g.levels.organised??g.levels.development??-1)===best).map(g=>g.name+' ('+g.sector+')'):[];
 const others=geography.filter(g=>!whereList.includes(g.name+' ('+g.sector+')')).map(g=>g.name);
 const where=!whereList.length?null:!others.length?'Similar across the sampled area':
  whereList.length>geography.length/2?'Across most of the sampled area; less support near '+others.join(', '):
  'Most supportive near '+whereList.join(', ');

 // Valid-time aligned evidence: per model, the hour and point with the strongest support in the key period.
 const evidence=ok.map(m=>{
  let pick=null;
  for(const p of m.perPoint)for(const r of p.rows){
   if(period&&blockOf(r.time_aest)!==period.block_start_aest)continue;
   const s=[r.hazards.organised??-1,r.hazards.development??-1,r.cape_jkg??-1];
   if(!pick||s[0]>pick.s[0]||(s[0]===pick.s[0]&&(s[1]>pick.s[1]||(s[1]===pick.s[1]&&s[2]>pick.s[2]))))pick={s,r,p};
  }
  const c=m.perPoint[0].rows;
  return {model:m.model,label:m.label,source_kind:m.source_kind,run_init_utc:m.run?.run_init_utc||null,
   point:pick?pick.p.point.name:null,grid:pick?{...pick.p.grid,elevation_m:pick.p.elevation_m}:null,
   field_owner:m.source_kind==='deterministic'?m.label+' only — no field is taken from another model':m.ensemble_model+' control run only',
   aligned:pick?alignedEvidence(pick.r,m.source_kind):null,
   centre_timed_peaks:timedPeaks(c),
   forcing:{z500_change_24h_m:{value:trend(c,'z500_m',24),type:'calculated',note:'Falling 500 hPa heights suggest an approaching trough'},
    t500_change_24h_c:{value:trend(c,'t500_c',24),type:'calculated',note:'Mid-level cooling steepens lapse rates'}}};
 });

 // Local model evidence: every model at the requested location (the area's centre point), compared at one common
 // valid hour where the models have output. Each model's own maximum-support hour and point stay in evidence[]
 // (unchanged), so a local comparison and regional maximum support are never mixed.
 const local_evidence=localEvidence(ok,period,cfg.points[0]);
 const local_series=localSeries(ok,cfg.points[0]); // every model, every window hour, at the place (no extra request)

 const missingCore=[...new Set(deterministic.flatMap(m=>CORE.filter(f=>m.coverage[f]==='unavailable')))];
 const shearTrue=ok.some(m=>m.shear_basis.includes('0-6km'));
 const recentGust=Math.max(0,...obs.map(o=>o.max_recent_gust_kmh??0));
 const officialCtx={final,where,period,recentGust,
  notes:disagreementNotes(final,perModel,Object.fromEntries(ok.map(m=>[m.model,MODELS[m.model]?.label||m.model]))),
  confArgs:{models:ok.length,deterministic:deterministic.length,
  fallbacks:ok.length-deterministic.length,spread:modelSpread(ok.map(m=>regionLevel(m,'organised'))),
  hoursAhead:period?period.hours_ahead:null,
  missingCore:[...missingCore,...(shearTrue?[]:['0–6 km shear (approximation used)'])],
  stale:ok.some(m=>m.run?.stale),runUnknown:ok.some(m=>!m.run?.run_init_utc)}};
 const {phase,conf,simple}=officialParts(warn,officialCtx);
 const insufficient=!ok.length||final.development===null;
 const assessments=Object.fromEntries([['development','Thunderstorm development'],['organised','Organised severe thunderstorms'],
  ['hail','Large hail environment'],['wind','Damaging wind environment'],['rain','Heavy rain / flash flooding']].map(([h,name])=>
  [h,{name,level:final[h],label:levelLabel(final[h]),selected_place:levelLabel(centre[h]),by_model:Object.fromEntries(Object.entries(perModel[h]).map(([k,x])=>[k,levelLabel(x)])),
   models_agreeing:final[h]===null?0:ok.filter(m=>pointLevels.some((pl,k)=>pl[h]===final[h]&&(m.perPoint[k]?.levels[h]??-1)>=final[h])).length,
   basis:'Agreement at the same sampled town and hour; by_model shows each model on its own.'}]));
 // storm_mentioned (town précis) is the archived BOM baseline and is unchanged; storm_sources adds the district wording for display.
 const bomDays=(bom.days||[]).slice(0,3).map(d=>({date_aest:d.date_aest,precis:d.precis,storm_mentioned:d.storm_mentioned,storm_sources:d.storm_sources||null}));
 const result={
  status:insufficient?'insufficient_environmental_data':ok.length===SEVERE_MODELS.length&&deterministic.length===SEVERE_MODELS.length?'ok':'partial',
  version:SEVERE_VERSION,experimental:true,area,region:cfg.label,coverage:coverageOf(area),
  regional_verification:cfg.dynamic?{verified:false,text:'Not verified for this region. The rules and the backtest come from the Toowoomba area; storms out west and in the tropics often behave differently (higher cloud bases, dry downbursts, monsoon rain). Treat the classes as a guide to the ingredients only.'}:{verified:area==='toowoomba',text:area==='toowoomba'?'Backtested for this area (docs/BACKTEST.md).':'Same rules as Toowoomba; not separately backtested for this area.'},
  checked_utc,timezone:'Australia/Brisbane',
  window_aest:{from:fromAest,to:toAest},phase,
  official_warnings:warn,
  simple,
  assessments,
  timing:{most_important_period:period?{label:period.label,block_start_aest:period.block_start_aest,blocks_spanned:period.blocks_spanned,horizon:period.horizon,hours_ahead:period.hours_ahead,
   also_possible:period.also_supportive,tie_break:period.tie_break}:null,
   blocks,uncertainty:period?'Six-hour blocks; models commonly misplace storm timing by several hours and location by tens of kilometres.':'No period stands out.'},
  daily,
  geography,
  confidence:conf,
  evidence,
  local_evidence,
  local_series,
  models:modelResults.map(m=>({model:m.model,label:m.label,status:m.status,source_kind:m.source_kind||null,
   ensemble_model:m.ensemble_model||null,run:m.run,fetched_utc:m.fetched_utc||null,latency_ms:m.latency_ms??null,
   points:m.perPoint?m.perPoint.length:0,shear_basis:m.shear_basis||[],field_coverage:m.coverage||null,
   reason:m.reason||m.fallback_reason||null,note:m.fallback_note||null,
   // Present only when the scheduled archive asked for it (withDiagnostics); the app's requests never carry it.
   ...(m.shadow_diagnostics?{shadow_diagnostics:m.shadow_diagnostics}:{})})),
  observations:{type:'observed',stations:obs,note:'BOM automatic weather stations. Positive dew point difference = air moister than the model expected.'},
  radar:{status:radar.status,newest_frame_utc:radar.newest_frame_utc||null,frame_age_minutes:radar.newest_frame_age_minutes??null,
   storm_motion:{status:'unavailable',method:'Radar images are not analysed by this service, so no radar-derived storm track is given.',
    model_estimate:'See mean_wind_850_300 in the evidence: a model estimate of how storms might move, not an observed track.'},
   note:'Past radar frames only (RainViewer); not simulated or forecast radar.'},
  bom_forecast:{status:bom.status,issued_local:bom.issued_local||null,days:bomDays},
  baseline:{existing_app_rule:{today:baselineRule(ok,aestDate(nowMs)),tomorrow:baselineRule(ok,aestDate(nowMs+86400000)),
   rule:'Any model hour 11:00–20:00 at the centre with CAPE ≥ 1000 J/kg and rain ≥ 0.3 mm (limited signal only)'}},
  horizons:{
   '12–48 h':'Model environment: instability, moisture, shear, lapse rates, forcing, model agreement and regional differences.',
   '0–12 h':'Same, from the latest runs, plus current BOM station readings compared with the models.',
   during_event:'BOM warnings, station gusts and rain, and past radar frames. No automated storm tracking.'},
  method_notes:[
   'Each model is analysed on its own profile. Fields are never mixed between models; a field one model lacks stays unavailable for that model.',
   'Every class is judged hour by hour at one grid point, so peaks at different times are never combined.',
   'CIN of 0 is accepted as valid model output (no cap that hour). It never raises a class on its own; only a strong cap lowers one.',
   'Classes describe how supportive the environment is, not a probability, and are not calibrated yet.'],
  unavailable:[
   {field:'Storm-relative helicity',reason:'Needs a defensible storm motion and a finely resolved 0–3 km wind profile; pressure levels here are too coarse (only 850 and 700 hPa below 3 km).'},
   {field:'Downdraft CAPE',reason:'Not supplied by the providers used.'},
   {field:'Radar-derived storm motion',reason:'Radar images are not analysed.'},
   {field:'Surface boundaries and fronts',reason:'Not supplied as a field. Only hinted at by regional differences in dew point and wind.'},
   {field:'Lightning',reason:'No free lightning feed is used.'}],
  thresholds:THRESHOLDS,bom_severe_criteria:BOM_SEVERE_CRITERIA,level_scale:[...LEVELS,INSUFFICIENT],
  disclaimer:'Experimental assessment of the forecast environment. It is not a warning or a probability, and it does not say storms will occur. BOM warnings always take precedence.',
  attribution:'Model data © Open-Meteo.com (CC BY 4.0) from ECMWF, NOAA and DWD. Observations, forecasts and warnings © Bureau of Meteorology. Radar frames: RainViewer.'
 };
 if(useCache){memo.clear();memo.set(key,{result,ctx:officialCtx,warningArea:cfg.warning_area});}
 return result;
}
