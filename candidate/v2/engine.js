// Candidate severe-storm engine, STAGE 4 (engine version 2). SHADOW MODE ONLY; owner-approved 10 Dec 2026.
//
// Runs beside production and beside the frozen Stage 3 candidate (candidate/engine.js, version 1) on the SAME
// downloaded model data, and is stored as its own insert-once rows. Its only inputs are model data and the
// sampling points: BOM forecasts and warnings are never inputs.
//
// Changes from Stage 3 (each switchable for the backtest, OPTIONS_V2):
//  profile  fuller model profiles (candidate/v2/profile.js): model surface pressure, 16 pressure levels where
//           supplied, true 100 hPa mixed layer, max-θe most-unstable parcel, CAPE to the equilibrium level with
//           explicit truncation, fuller precipitable water. Provider CAPE is kept beside the computed values.
//  hail     separate ORDINARY hail and SEVERE hail (≥ 20 mm) classes from combined ingredients: growth-zone
//           buoyancy, 700–500 hPa lapse rate, effective shear, wet-bulb zero above ground, convective depth and
//           parcel instability. Growth-zone buoyancy alone is never sufficient; there is no lapse-rate veto; weak
//           shear still allows ordinary (pulse) hail and, with very strong instability and growth, low-end severe.
//  rain     conditional: a moist atmosphere alone gives at most "some" (1). Higher classes need modelled storm
//           initiation and either slow/back-building propagation or repeated convection; the top class also
//           needs efficiency (deep warm cloud) and further support. Profile-derived precipitable water is used
//           with the same weight as the provider's (no automatic penalty). Model rain amounts are reported
//           separately and never set the hazard class.
//  signals  no class cap for few models: consensus class, the highest single-model class, agreement, per-hazard
//           coverage and a confidence label are all recorded, so a credible one-model signal stays visible.
import { deriveHour, ingredients as prodIngredients, THRESHOLDS as T, num, round, persistentLevel, blockOf,
 combineModels, maxLevel, HAZARDS, toVector } from '../../severe-core.js';
import { boundarySignals, corfidi, moistureFluxConvergence, capeQc, capeDefinitionCheck, fieldAvailability,
 CANDIDATE_EXTRA_FIELDS as V1_EXTRA } from '../engine.js';
import { mixingRatio } from '../parcel.js';
import { buildProfileV2, parcelsV2, hailGrowthZone, precipitableWaterV2, effectiveShear, LEVELS_V2 } from './profile.js';
import { wetBulb, pressureAt } from '../../storm-diagnostics.js';

export const ENGINE_VERSION=2;
export const KEYS=Object.freeze([...HAZARDS,'severe_hail']);
const NEW_LEVELS=[1000,975,950,925,900,800];
export const V2_EXTRA_FIELDS=Object.freeze([...new Set([...V1_EXTRA,'surface_pressure',
 ...NEW_LEVELS.flatMap(p=>['temperature_'+p+'hPa','dew_point_'+p+'hPa','geopotential_height_'+p+'hPa','wind_speed_'+p+'hPa','wind_direction_'+p+'hPa']),
 'wind_speed_600hPa','wind_direction_600hPa','geopotential_height_600hPa','dew_point_400hPa','dew_point_300hPa',
 ...[250,200,150,100].flatMap(p=>['temperature_'+p+'hPa','geopotential_height_'+p+'hPa'])])]);
export const OPTIONS_V2=Object.freeze({profile:true,hail:true,rain:true,elevated:true,boundary:true,qc:true});
export const SETTINGS_V2=Object.freeze({
 hgz_buoyancy_c:{some:2,elevated:4,strong:6,note:'Most-unstable parcel minus environment (virtual), max over −10 to −30 °C, on the 5 hPa grid.'},
 wbz_agl_m:{favourable_max:3000,limiting_above:3800,note:'Wet-bulb zero above ground; above 3800 m melting limits hail.'},
 deep_el_temp_c:-20,
 severe_hail:{note:'≥ 20 mm: growth zone ≥ "elevated", instability ≥ "elevated", deep convection, melting not limiting, and effective shear ≥ "some" (or the pulse path: growth and instability "strong" with lapse ≥ "elevated", at most class 1).'},
 rain:{note:'Moisture alone ≤ 1. ≥ 2 needs modelled initiation (development ≥ 2 with a model rain signal) and slow, back-building or repeated convection. 3 also needs deep warm cloud and two of back-building, repeated, moisture-flux convergence.'},
 boundary:{shift_deg:60,temp_drop_c:2,window_h:3,min_after_kmh:10,moist_td2_c:12,moist_td850_c:8},
 propagation:{backbuilding_max_kmh:15},repeated:{min_episodes:2,gap_h:2},mfc:{strong_g_per_kg_h:1.0},warm_cloud_m:{deep:3000},
 elevated:{sb_max_jkg:100,mu_min_jkg:250}
});
const S=SETTINGS_V2;
const cls=(x,t)=>x===null||x===undefined?null:x>=t.strong?3:x>=t.elevated?2:x>=t.some?1:0;

// Wet-bulb zero above ground from 2 m and every profile level with a dew point.
function wbzV2(prof){
 if(!prof.ok)return {value:null,type:'unavailable'};
 const pts=prof.levels.filter(l=>l.td!==null&&l.z!==null).map((l,k)=>({z:l.z,tw:wetBulb(l.t,l.td,k===0?prof.p_sfc_hpa:l.p)}));
 if(pts[0].tw<=0)return {value:0,type:'calculated'};
 for(let k=1;k<pts.length;k++){const a=pts[k-1],b=pts[k];
  if(b.tw<=0)return {value:Math.round(a.z+(b.z-a.z)*a.tw/(a.tw-b.tw)-prof.elevation_m),type:'calculated'};}
 return {value:null,type:'unresolved',lower_bound_agl_m:Math.round(pts.at(-1).z-prof.elevation_m)};
}

export function hourPhysicsV2(h,i,elevation){
 const base=deriveHour(h,i,elevation),g=k=>num(h[k]?.[i]);
 const prof=buildProfileV2(h,i,elevation),pc=parcelsV2(prof);
 const pwProvider=g('total_column_integrated_water_vapour'),pwProf=prof.ok?precipitableWaterV2(prof):null;
 const eff=prof.ok&&pc.ok?effectiveShear(prof,pc):{kmh:null,type:'unavailable'};
 const t2=g('temperature_2m'),td2=g('dew_point_2m');
 const phys={base,hgz:pc.ok?hailGrowthZone(pc):{value:null,type:'unavailable'},wbz:wbzV2(prof),
  pw:pwProvider!==null?{mm:pwProvider,source:'provider'}:pwProf?{mm:pwProf.mm,source:'profile to '+pwProf.top_hpa+' hPa'}:{mm:null,source:'unavailable'},
  pw_both:{provider:pwProvider,profile:pwProf?.mm??null,profile_to_300:pwProf?.to_300_mm??null,profile_top_hpa:pwProf?.top_hpa??null,complete_column:pwProf?.complete_column??null},
  provider_cape:g('cape'),provider_cin:g('convective_inhibition'),eff_shear:eff,
  t500:g('temperature_500hPa'),u850:toVector(g('wind_speed_850hPa'),g('wind_direction_850hPa')),wd850:g('wind_direction_850hPa'),ws850:g('wind_speed_850hPa'),
  q2:t2===null||td2===null?null:1000*(mixingRatio(1000,Math.min(td2,t2))??NaN),u10v10:toVector(g('wind_speed_10m'),g('wind_direction_10m')),
  profile:prof.ok?{p_sfc:Math.round(prof.p_sfc_hpa*10)/10,method:prof.p_sfc_method,levels:prof.levels_used.length,top:Math.round(prof.top_hpa)}:{reason:prof.reason}};
 // Kept (not stored) for the Stage 4 addendum's inhibition diagnostics; nothing in version 2 reads them.
 Object.defineProperty(phys,'profile_obj',{value:prof,enumerable:false});Object.defineProperty(phys,'parcels_full',{value:pc,enumerable:false});
 // v1-compatible view for the shared QC and definition checks.
 phys.parcels=pc.ok?{ok:true,parcels:pc.parcels,mu_approx:{...pc.mu,parcel:pc.parcels.mu?'mu':'sb'},truncated:pc.truncated}:{ok:false,reason:pc.reason};
 return phys;
}

export function ingredientsV2(r,{rainSignal,boundary,opts=OPTIONS_V2,qcQuestionable=false}){
 const ing={...prodIngredients(r.base,rainSignal),notes:[]};
 const mu=r.parcels.ok?r.parcels.mu_approx:null,sb=r.parcels.ok?r.parcels.parcels.sb:null;
 let cape=r.provider_cape,src='provider',cin=r.provider_cin;
 if(opts.qc&&qcQuestionable&&mu){cape=mu.cape_jkg;cin=mu.cin_jkg;src='computed (provider value questionable)';}
 if(opts.elevated&&mu&&(cape===null||mu.cape_jkg>cape)){cape=mu.cape_jkg;cin=mu.cin_jkg;src='computed '+mu.parcel;}
 if(cape!==null){ing.instability=cls(cape,T.cape_jkg);ing.instability_source=src;}
 ing.cape_used=cape;ing.cin_used=cin;ing.cape_truncated=!!(mu&&mu.truncated&&src.startsWith('computed'));
 ing.capped=cin!==null&&Math.abs(cin)>T.cin_strong_cap_jkg.value;
 ing.elevated=!!(opts.elevated&&mu&&sb&&sb.cape_jkg<S.elevated.sb_max_jkg&&mu.start_hpa<sb.start_hpa-25&&mu.cape_jkg>=S.elevated.mu_min_jkg);
 if(ing.elevated)ing.dry=false;
 const moist=(r.base.dew_point_c??-99)>=S.boundary.moist_td2_c||(r.base.dew_point_850_c??-99)>=S.boundary.moist_td850_c;
 const forcing=!!rainSignal||(r.base.vv700_ms??0)>=T.ascent_700hpa_ms.value;
 ing.boundary=opts.boundary&&boundary?{...boundary,supported:(ing.instability??0)>=1&&moist&&forcing}:null;
 if(ing.boundary?.supported)ing.lift=true;
 ing.hgz=cls(r.hgz.value,S.hgz_buoyancy_c);
 const w=r.wbz;
 ing.melt=w.type==='calculated'?(w.value<=S.wbz_agl_m.favourable_max?'favourable':w.value>S.wbz_agl_m.limiting_above?'limiting':'neutral')
  :w.type==='unresolved'?(w.lower_bound_agl_m>S.wbz_agl_m.limiting_above?'limiting':null):null;
 ing.eff_shear=r.eff_shear.kmh!==null?cls(r.eff_shear.kmh,T.bulk_shear_0_6km_kmh):null;
 ing.hail_shear=ing.eff_shear??ing.shear;ing.hail_shear_source=ing.eff_shear!==null?'effective (approximate)':ing.shear_source;
 ing.deep=mu?(mu.truncated||(mu.el_temp_c!==null&&mu.el_temp_c<=S.deep_el_temp_c)):null;
 ing.pw=r.pw.mm!==null?cls(r.pw.mm,T.precipitable_water_mm):null;ing.pw_source=r.pw.source;
 return ing;
}

// Ordinary and severe (≥ 20 mm) hail. dev: development class.
export function hailV2(ing,dev){
 if(dev===null||ing.hail_shear===null&&ing.hgz===null&&ing.lapse===null)return {hail:null,severe_hail:null};
 if(dev===0)return {hail:0,severe_hail:0};
 const growth=[ing.hgz,ing.lapse].filter(x=>x!==null&&x!==undefined);
 if(!growth.length)return {hail:null,severe_hail:null};
 const supports=[(ing.hgz??0)>=1,(ing.lapse??0)>=1,ing.deep===true,(ing.instability??0)>=2].filter(Boolean).length;
 const growthOk=(ing.hgz??0)>=1||(ing.lapse??0)>=1;
 let hail=0;
 if(growthOk&&supports>=2){
  hail=1;
  if(supports>=3&&Math.max(ing.hgz??0,ing.lapse??0)>=2)hail=2;
  if(supports===4&&(ing.hgz??0)>=2&&(ing.hail_shear??0)>=1&&(ing.instability??0)>=3)hail=3;
 }
 if(ing.melt==='limiting')hail=Math.min(hail,1);
 if(ing.melt===null)hail=Math.min(hail,2);
 hail=Math.min(dev,hail);
 // Severe hail.
 let sev=0;
 const core=(ing.hgz??0)>=2&&(ing.instability??0)>=2&&ing.deep===true&&ing.melt!=='limiting'&&ing.melt!==null;
 if(core){
  if((ing.hail_shear??0)>=1){
   sev=1;
   if((ing.hail_shear??0)>=2&&(ing.lapse??0)>=1)sev=2;
   if((ing.hail_shear??0)>=3&&(ing.hgz??0)>=3&&(ing.instability??0)>=3&&ing.melt==='favourable')sev=3;
  }else if((ing.hgz??0)>=3&&(ing.instability??0)>=3&&(ing.lapse??0)>=2)sev=1; // pulse storm in weak shear
 }
 if(ing.hail_shear===null&&sev>1)sev=1;
 return {hail,severe_hail:Math.min(dev,hail,sev)};
}

export function hazardsV2(ing,{rainCtx=null,opts=OPTIONS_V2}={}){
 if(ing.instability===null)return {development:null,organised:null,hail:null,wind:null,rain:null,severe_hail:null};
 let dev=ing.lift?ing.instability:Math.min(ing.instability,1);
 if(ing.capped)dev=Math.max(0,dev-1);
 if(ing.dry)dev=Math.min(dev,1);
 const boost=opts.boundary&&ing.boundary?.supported&&(ing.shear??0)>=1&&ing.instability>=2?1:0;
 const organised=ing.shear===null?null:Math.min(dev,ing.shear+boost);
 let hail,severe_hail;
 if(opts.hail)({hail,severe_hail}=hailV2(ing,dev));
 else{ // Stage 3 rule, for the ablation
  const sup=[ing.lapse,ing.hgz].filter(x=>x!==null&&x!==undefined);let env=sup.length?Math.max(...sup):null;
  if(env!==null){if(ing.melt==='limiting')env=Math.min(env,1);if(ing.melt===null)env=Math.min(env,2);}
  const cap=ing.shear===null?null:Math.min(3,ing.shear+1);hail=env===null||cap===null?null:Math.min(dev,env,cap);severe_hail=hail;
 }
 const windEnv=Math.max(ing.shear??0,ing.mid_wind??0,ing.dry_subcloud?2:0);
 const wind=ing.shear===null&&ing.mid_wind===null&&ing.dry_subcloud===null?null:Math.min(dev,windEnv);
 let rain=null;
 if(ing.pw!==null){
  if(opts.rain&&rainCtx){
   const initiation=dev>=2&&rainCtx.rain_signal;
   const duration=rainCtx.backbuilding||rainCtx.slow_cells||rainCtx.repeated;
   const support=[rainCtx.backbuilding,rainCtx.repeated,rainCtx.mfc_strong].filter(Boolean).length;
   rain=Math.min(1,ing.pw);
   if(initiation&&duration&&ing.pw>=2)rain=2;
   if(rain===2&&rainCtx.deep_warm_cloud&&support>=2)rain=3;
   rain=Math.min(dev,rain);
  }else if(rainCtx){ // Stage 3 rule, for the ablation
   const duration=rainCtx.backbuilding||rainCtx.slow_cells||rainCtx.repeated?1:0;
   const support=[rainCtx.backbuilding,rainCtx.repeated,rainCtx.mfc_strong].filter(Boolean).length;
   rain=Math.min(dev,Math.min(3,ing.pw+duration+(duration&&support>=2&&rainCtx.deep_warm_cloud?1:0)));
  }else rain=Math.min(dev,ing.pw);
 }
 return {development:dev,organised,hail,wind,rain,severe_hail};
}

export function analyseModelV2(model,list,points,fromAest,toAest){
 return {model,points:list.map(loc=>{
  const h=loc.hourly,times=h?.time||[],idx=[];
  for(let i=0;i<times.length;i++)if(times[i]>=fromAest&&times[i]<toAest)idx.push(i);
  const bnd=boundarySignals(h,idx);
  return idx.map((i,k)=>{const near=[i-1,i,i+1].map(j=>num(h.precipitation?.[j])).filter(x=>x!==null);
   return {k,i,time_aest:times[i],phys:hourPhysicsV2(h,i,loc.elevation),rainSignal:near.some(x=>x>=T.model_rain_signal_mm.value),boundary:bnd.get(i),corfidi:corfidi(h,i),precip:num(h.precipitation?.[i])};});
 })};
}
function episodes(rows){let n=0,last=-99;
 for(const r of rows){if((r.hazards.development??0)>=2&&(r.precip??0)>=T.model_rain_signal_mm.value){if(r.k-last>S.repeated.gap_h)n++;last=r.k;}}
 return n;}
function finishModel(m,{qcFlags,mfcByTime,opts,useQc}){
 return m.points.map((rows,k)=>{
  const out=rows.map(r=>{const q=useQc?qcFlags.get(m.model+'|'+k+'|'+r.time_aest):null;
   return {...r,base:r.phys.base,ing:ingredientsV2(r.phys,{rainSignal:r.rainSignal,boundary:r.boundary,opts,qcQuestionable:!!q?.questionable})};});
  for(const r of out)r.hazards=hazardsV2(r.ing,{opts});
  const nEp=episodes(out);
  for(const r of out){const c=r.corfidi,fzl=r.base.fzl_agl_m,lcl=r.base.lcl_m;
   const ctx={backbuilding:!!(c&&c.mean_kmh>T.slow_storm_motion_kmh.value&&c.upwind_kmh<=S.propagation.backbuilding_max_kmh),
    slow_cells:!!(c&&c.mean_kmh<=T.slow_storm_motion_kmh.value),repeated:nEp>=S.repeated.min_episodes,rain_signal:r.rainSignal,
    mfc_strong:(mfcByTime.get(r.time_aest)??-99)>=S.mfc.strong_g_per_kg_h,deep_warm_cloud:fzl!==null&&lcl!==null&&fzl-lcl>=S.warm_cloud_m.deep};
   r.rain_ctx={...ctx,episodes:nEp};r.hazards=hazardsV2(r.ing,{rainCtx:ctx,opts});}
  return out;
 });
}
// Aligned consensus over KEYS: per point and hour, the class two models reach (one model alone where it is the
// only one), plus the single highest model class and how many models reach it.
function consensus(per){
 const nP=Math.max(0,...per.map(m=>m.rows.length)),pts=[];
 for(let k=0;k<nP;k++){const byT=new Map();
  for(const m of per)for(const r of m.rows[k]||[]){(byT.get(r.time_aest)??byT.set(r.time_aest,[]).get(r.time_aest)).push({model:m.model,hz:r.hazards});}
  pts.push([...byT.keys()].sort().map(t=>{const xs=byT.get(t);
   return {time_aest:t,models:xs.length,levels:Object.fromEntries(KEYS.map(h=>[h,combineModels(xs.map(x=>x.hz[h]))])),
    top:Object.fromEntries(KEYS.map(h=>[h,maxLevel(xs.map(x=>x.hz[h]))]))};}));}
 return pts;
}
const blocksOf=(cons,field)=>[...new Set(cons.flatMap(hs=>hs.map(x=>blockOf(x.time_aest))))].sort()
 .map(b=>({block_start_aest:b,levels:Object.fromEntries(KEYS.map(h=>[h,maxLevel(cons.map(hs=>persistentLevel(hs.filter(x=>blockOf(x.time_aest)===b).map(x=>x[field][h]))))]))}));

export function candidateAssessmentV2({fetched,points,fromAest,toAest,opts=OPTIONS_V2,onRows=null}){
 const ok=fetched.filter(f=>f&&Array.isArray(f.list)&&f.list.length);
 const analysed=ok.map(f=>({...analyseModelV2(f.model,f.list,points,fromAest,toAest),source_kind:f.source_kind,fields:f.fields||[],list:f.list}));
 const qc=opts.qc?capeQc(analysed):{flags:new Map(),decisions:[]};
 const mfc=new Map(analysed.map(m=>{const map=new Map();
  if(m.points.length===points.length){const n=m.points[0]?.length||0;
   for(let j=0;j<n;j++)map.set(m.points[0][j].time_aest,moistureFluxConvergence(points,m.points.map(p=>p[j]?.phys)));}
  return [m.model,map];}));
 const run=useQc=>{
  const per=analysed.map(m=>({model:m.model,rows:finishModel(m,{qcFlags:qc.flags,mfcByTime:mfc.get(m.model),opts,useQc})}));
  const cons=consensus(per);
  return {per,blocks:blocksOf(cons,'levels'),blocks_top:blocksOf(cons,'top')};
 };
 const withQc=run(true),raw=opts.qc?run(false):withQc;
 if(onRows)onRows(withQc.per,analysed); // the addendum engine (version 3) builds on these rows; version 2 output is unchanged
 const perModel=withQc.per.map(m=>{
  const all=m.rows.flat(),src=analysed.find(a=>a.model===m.model);
  const lv=Object.fromEntries(KEYS.map(hz=>[hz,maxLevel(m.rows.map(rows=>persistentLevel(rows.map(r=>r.hazards[hz]))))]));
  const pr=all.map(r=>r.phys.profile).filter(p=>p.levels!==undefined);
  const pwB=all.map(r=>r.phys.pw_both).filter(x=>x.provider!==null&&x.profile!==null);
  const precip=m.rows.map(rows=>rows.reduce((s,r)=>s+(r.precip??0),0));
  return {model:m.model,levels:lv,
   hazard_coverage:Object.fromEntries(KEYS.map(hz=>[hz,all.length?round(all.filter(r=>r.hazards[hz]!==null).length/all.length,2):null])),
   fields:fieldAvailability(src.list,src.fields,fromAest,toAest),
   profile:{hours:all.length,usable:pr.length,surface_pressure_from_model:pr.filter(p=>p.method==='model').length,
    levels_median:pr.length?pr.map(p=>p.levels).sort((a,b)=>a-b)[pr.length>>1]:null,top_hpa_min:pr.length?Math.min(...pr.map(p=>p.top)):null,
    truncated_cape_hours:all.filter(r=>r.phys.parcels.ok&&r.phys.parcels.truncated).length},
   pw:{sources:[...new Set(all.map(r=>r.ing.pw_source.replace(/ to \d+ hPa/,'')))],
    provider_minus_profile_mm:pwB.length?round(pwB.reduce((s,x)=>s+x.provider-x.profile,0)/pwB.length,1):null,
    complete_column_share:all.length?round(all.filter(r=>r.phys.pw_both.complete_column).length/all.length,2):null,hours_both:pwB.length},
   rain_amount:{note:'model rain, reported separately; never sets the hazard class',max_point_total_mm:round(Math.max(0,...precip),1),
    max_hourly_mm:round(Math.max(0,...all.map(r=>r.precip??0)),1)},
   elevated_hours:all.filter(r=>r.ing.elevated).length,deep_hours:all.filter(r=>r.ing.deep).length,
   eff_shear_hours:all.filter(r=>r.ing.eff_shear!==null).length,
   qc_questionable_hours:qc.decisions.filter(d=>d.model===m.model&&d.questionable).length,
   cape_definition:capeDefinitionCheck(src)};
 });
 const attempted=fetched.length;
 // Confidence per hazard: magnitude, agreement, coverage. No class cap for few models.
 const coverage=Object.fromEntries(KEYS.map(hz=>{
  const eff=perModel.filter(m=>(m.hazard_coverage[hz]??0)>=0.8);
  const vals=eff.map(m=>m.levels[hz]).filter(x=>x!==null);
  const top=vals.length?Math.max(...vals):null,atTop=eff.filter(m=>m.levels[hz]===top).map(m=>m.model);
  const spread=vals.length>=2?top-Math.min(...vals):null;
  const qcHit=hz!=='rain'&&perModel.some(m=>m.qc_questionable_hours>0);
  const confidence=!eff.length?'none':eff.length===1?'low (one model)':atTop.length===1&&top>=1?'low (one-model signal at the top class)':
   eff.length>=3&&spread<=1&&!qcHit?'high':'moderate';
  return [hz,{effective_models:eff.map(m=>m.model),models_attempted:attempted,effective_coverage:attempted?round(eff.length/attempted,2):0,
   top_model_class:top,models_at_top:atTop,spread_classes:spread,confidence}];
 }));
 const centre=withQc.per.map(m=>({model:m.model,hours:m.rows[0]?.map(r=>({t:r.time_aest,cape_p:r.phys.provider_cape===null?null:Math.round(r.phys.provider_cape),
  sb:r.phys.parcels.ok?r.phys.parcels.parcels.sb.cape_jkg:null,ml:r.phys.parcels.ok?r.phys.parcels.parcels.ml?.cape_jkg??null:null,
  mu:r.phys.parcels.ok?r.phys.parcels.mu_approx.cape_jkg:null,tr:r.phys.parcels.ok&&r.phys.parcels.truncated?1:undefined,
  hgz:r.phys.hgz.value,wbz:r.phys.wbz.value??null,es:r.phys.eff_shear.kmh,deep:r.ing.deep?1:0,
  pw:r.phys.pw.mm,pwp:r.phys.pw_both.profile,hz:KEYS.map(x=>r.hazards[x])}))||[]}));
 return {engine:'candidate',version:ENGINE_VERSION,options:opts,keys:KEYS,blocks:withQc.blocks,blocks_top:withQc.blocks_top,
  blocks_without_qc:raw.blocks,per_model:perModel,coverage,
  qc:{decisions:qc.decisions.slice(0,100),total:qc.decisions.length,questionable:qc.decisions.filter(d=>d.questionable).length},centre,
  inputs:'model data only (no BOM forecast or warning inputs)'};
}
// Day classes from 6-hour blocks (as the production archive), over KEYS.
export function dayLevelsV2(blocks,validDay,startMs){
 const keep=blocks.filter(b=>b.block_start_aest.startsWith(validDay+'T')&&Date.parse(b.block_start_aest+':00+10:00')+6*3600000>startMs);
 return Object.fromEntries(KEYS.map(h=>{const ls=keep.map(b=>b.levels[h]).filter(x=>x!==null&&x!==undefined);return [h,ls.length?Math.max(...ls):null];}));
}
// Confidence-weighted alternative (tested, not adopted): consensus, raised to one below the single highest model
// class where that model is at least two classes above the consensus (so a strong one-model signal shows).
export function weightedLevels(cons,top){
 return Object.fromEntries(KEYS.map(h=>{const c=cons[h],t=top[h];if(c===null||c===undefined)return [h,t??null];return [h,t!==null&&t>=c+2?t-1:c];}));
}
export { LEVELS_V2 };
