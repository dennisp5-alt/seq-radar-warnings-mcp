// Candidate severe-storm engine (Stage 2, owner-approved 8 Dec 2026). SHADOW MODE ONLY.
//
// Runs beside the production engine on the same model data and is never shown in the app, never changes a
// production class, threshold or text, and is stored in its own insert-once table. It is an independent
// engine: its only inputs are model data and the sampling points. BOM forecasts and warnings are NOT inputs
// (they remain official guidance and the verification reference); measured observations feed only the
// separately labelled nowcast layer (nowcastBoundary), never the pre-event classes.
//
// Changes from production, each switchable for the backtest (OPTIONS):
//  1 hail     multi-ingredient: hail-growth-zone parcel buoyancy (now sampled to 300 hPa), lapse rates, wet-bulb
//             zero / freezing level as a melting limit, deep shear and instability together. High CAPE alone
//             never raises hail: it needs growth-zone support and a melting level that is not limiting.
//  2 elevated approximate parcel CAPE/CIN from the model's own levels (candidate/parcel.js): surface, mixed
//             layer and elevated parcels; terrain-aware. Provider CAPE is not assumed surface-based.
//  3 boundary wind-change and temperature-drop signals in the model's own hourly series; counted only with
//             instability, moisture and forcing; raises organisation by at most one class, only with shear.
//  4 rain     moisture (provider or profile precipitable water), propagation (Corfidi vectors), repeated
//             convection, surface moisture-flux convergence and warm-cloud depth. Model rain totals are never
//             multiplied; model rain is used only as a signal of convection.
//  5 missing  per-model field availability, per-hazard effective coverage, confidence and uncertainty
//             reported separately; a hazard without its inputs is "insufficient", never "limited".
//  6 QC       suspicious provider CAPE is flagged against the model's own profile and the other models (no
//             fixed rejection threshold); raw values are kept; consensus is given with and without them.
import { deriveHour, ingredients as prodIngredients, hazards as prodHazards, THRESHOLDS as T, num, round,
 persistentLevel, blockOf, alignedConsensus, levelsOver, maxLevel, HAZARDS, toVector, fromVector } from '../severe-core.js';
import { parcels, buildProfile, buoyancyFrom, precipitableWater, mixingRatio } from './parcel.js';
import { wetBulb, pressureAt } from '../storm-diagnostics.js';

export const CANDIDATE_VERSION=1;
export const CANDIDATE_EXTRA_FIELDS=Object.freeze(['temperature_400hPa','temperature_300hPa','geopotential_height_300hPa']);
export const OPTIONS_ALL=Object.freeze({hail:true,elevated:true,boundary:true,rain:true,qc:true});
// Candidate-only settings (production THRESHOLDS are imported read-only and never changed).
export const CANDIDATE_SETTINGS=Object.freeze({
 hgz_buoyancy_c:{some:2,elevated:4,strong:6,note:'Parcel minus environment (virtual) at sampled levels between −10 and −30 °C.'},
 wbz_agl_m:{favourable_max:3000,limiting_above:3800,note:'Wet-bulb zero above ground: above 3800 m melting limits hail to "some".'},
 elevated:{sb_max_jkg:100,mu_min_jkg:250,note:'Elevated convection: surface parcel nearly stable, an elevated parcel buoyant.'},
 boundary:{shift_deg:60,temp_drop_c:2,window_h:3,min_after_kmh:10,moist_td2_c:12,moist_td850_c:8,
  note:'Model wind change of at least 60° with a 2 °C fall within 3 h; supported only with instability, moisture and forcing.'},
 propagation:{backbuilding_max_kmh:15,note:'Corfidi upwind propagation vector at or below this: cells can regenerate over the same area.'},
 repeated:{min_episodes:2,gap_h:2,note:'Two or more separate modelled convective episodes at a point within the window.'},
 mfc:{strong_g_per_kg_h:1.0,note:'Surface moisture-flux convergence across the sampled points (least-squares plane), g/kg per hour.'},
 warm_cloud_m:{deep:3000,note:'Freezing level minus cloud base: deep warm cloud favours efficient rain.'},
 qc:{own_profile_factor:2,own_profile_margin_jkg:1000,cross_model_factor:3,cross_model_margin_jkg:2000,investigate_jkg:6000,
  note:'Questionable only when provider CAPE exceeds the model\'s own profile bound AND is a cross-model outlier or extreme. No fixed rejection threshold.'}
});
const S=CANDIDATE_SETTINGS;
const cls=(x,t)=>x===null||x===undefined?null:x>=t.strong?3:x>=t.elevated?2:x>=t.some?1:0;
const angDiff=(a,b)=>{const d=Math.abs(((a-b)%360+540)%360-180);return d;};
const median=a=>{const s=[...a].sort((x,y)=>x-y);return s.length?s.length%2?s[(s.length-1)/2]:(s[s.length/2-1]+s[s.length/2])/2:null;};

// Wet-bulb zero above ground (same method as storm-diagnostics.js: 2 m and every level with a dew point,
// linear between bracketing wet-bulb values; unresolved above the highest dew point, with its lower bound).
function wbzOnly(h,i,elevation){
 const g=k=>num(h[k]?.[i]),elev=num(elevation),t2=g('temperature_2m'),td2=g('dew_point_2m');
 const lapse=(()=>{const a=g('temperature_600hPa'),b=g('temperature_500hPa'),za=g('geopotential_height_600hPa'),zb=g('geopotential_height_500hPa');
  return a===null||b===null||za===null||zb===null?null:round((a-b)/((zb-za)/1000),1);})();
 if(elev===null||t2===null||td2===null)return {wbz_agl_m:{value:null,type:'unavailable'},lapse_600_500:{value:lapse}};
 const pts=[{z:elev,tw:wetBulb(t2,td2,pressureAt(elev)),approx:true}];
 for(const p of [850,700,600,500]){const t=g('temperature_'+p+'hPa'),td=g('dew_point_'+p+'hPa'),z=g('geopotential_height_'+p+'hPa');
  if(t!==null&&td!==null&&z!==null&&z>elev)pts.push({z,p,tw:wetBulb(t,td,p)});}
 if(pts[0].tw<=0)return {wbz_agl_m:{value:0,type:'calculated'},lapse_600_500:{value:lapse}};
 for(let k=1;k<pts.length;k++){const a=pts[k-1],b=pts[k];
  if(b.tw<=0)return {wbz_agl_m:{value:Math.round(a.z+(b.z-a.z)*a.tw/(a.tw-b.tw)-elev),type:a.approx?'approximate':'calculated'},lapse_600_500:{value:lapse}};}
 const top=pts.at(-1);
 return {wbz_agl_m:{value:null,type:'unresolved',lower_bound_agl_m:Math.round(top.z-elev)},lapse_600_500:{value:lapse}};
}
// ---- Per point-hour physics -------------------------------------------------------------------------------
export function hourPhysics(h,i,elevation){
 const base=deriveHour(h,i,elevation);
 const prof=buildProfile(h,i,elevation);
 const pc=parcels(h,i,elevation,{prof});
 const g=k=>num(h[k]?.[i]);
 // Hail-growth zone: virtual buoyancy of the most unstable available parcel at every supplied level whose
 // environmental temperature lies between −10 and −30 °C (700–300 hPa).
 let hgz={value:null,type:'unavailable',reason:'no profile'};
 const b=buoyancyFrom(pc,[700,600,500,400,300]);
 if(b){
  const zone=b.values.filter(v=>v.b!==null&&v.te!==null&&v.te<=-10&&v.te>=-30);
  hgz=zone.length?{value:round(Math.max(...zone.map(v=>v.b)),1),type:'approximate',levels_hpa:zone.map(v=>v.p),
   top_sampled:zone.some(v=>v.te<=-25),start_hpa:b.start_hpa}:{value:null,type:'unavailable',reason:'no supplied level between −10 and −30 °C'};
 }
 const diag=wbzOnly(h,i,elevation);
 const pwProvider=g('total_column_integrated_water_vapour');
 const pwCalc=pwProvider===null&&prof.ok?precipitableWater(h,i,elevation,prof):null;
 if(pc.ok)delete pc.mu_samples; // not stored
 return {base,parcels:pc,hgz,wbz:diag.wbz_agl_m,lapse_600_500:diag.lapse_600_500.value,
  pw:pwProvider!==null?{mm:pwProvider,source:'provider'}:pwCalc?{mm:pwCalc.mm,source:'profile (approximate, to '+pwCalc.top_hpa+' hPa)'}:{mm:null,source:'unavailable'},
  provider_cape:g('cape'),provider_cin:g('convective_inhibition'),
  q2:(()=>{const t=g('temperature_2m'),td=g('dew_point_2m');return t===null||td===null?null:1000*(mixingRatio(1000,Math.min(td,t))??NaN);})(),
  u10v10:toVector(g('wind_speed_10m'),g('wind_direction_10m'))};
}

// ---- Series-level signals at one point (model guidance, pre-event) ---------------------------------------
export function boundarySignals(h,idx){
 const B=S.boundary,out=new Map();
 for(const i of idx){
  let sig=null;
  for(let k=1;k<=B.window_h&&!sig;k++){
   const j=i-k;if(j<0)break;
   const d0=num(h.wind_direction_10m?.[j]),d1=num(h.wind_direction_10m?.[i]),s1=num(h.wind_speed_10m?.[i]);
   const t0=num(h.temperature_2m?.[j]),t1=num(h.temperature_2m?.[i]);
   if(d0===null||d1===null||s1===null||t0===null||t1===null)continue;
   if(angDiff(d0,d1)>=B.shift_deg&&s1>=B.min_after_kmh&&t0-t1>=B.temp_drop_c)
    sig={from_dir:d0,to_dir:d1,temp_drop_c:round(t0-t1,1),over_h:k,speed_after_kmh:s1};
  }
  out.set(i,sig);
 }
 return out;
}
// Corfidi vectors (km/h): mean 850–300 hPa cloud-layer wind minus the 850 hPa low-level jet (upwind propagation).
export function corfidi(h,i){
 const v=p=>toVector(num(h['wind_speed_'+p+'hPa']?.[i]),num(h['wind_direction_'+p+'hPa']?.[i]));
 const parts=[850,700,500,300].map(v);if(parts.some(x=>!x))return null;
 const mean={u:parts.reduce((s,x)=>s+x.u,0)/4,v:parts.reduce((s,x)=>s+x.v,0)/4};
 const up={u:mean.u-parts[0].u,v:mean.v-parts[0].v},down={u:mean.u+up.u,v:mean.v+up.v};
 const sp=x=>Math.hypot(x.u,x.v);
 return {mean_kmh:round(sp(mean),0),upwind_kmh:round(sp(up),0),downwind_kmh:round(sp(down),0)};
}
// Surface moisture-flux convergence (g/kg per hour) across the sampled points at one hour: least-squares plane
// fit of q·u and q·v (2 m mixing ratio, 10 m wind) over the points' positions. Positive = convergence.
// Approximate: the points are 30–80 km apart, so this is a coarse, area-scale estimate.
export function moistureFluxConvergence(points,phys){
 const rows=[];
 const lat0=points[0].latitude,lon0=points[0].longitude;
 for(let k=0;k<points.length;k++){
  const p=phys[k];if(!p||p.q2===null||!p.u10v10||!Number.isFinite(p.q2))continue;
  const x=(points[k].longitude-lon0)*111.32*Math.cos(lat0*Math.PI/180)*1000,y=(points[k].latitude-lat0)*110.57*1000;
  const ms=1/3.6;rows.push({x,y,qu:p.q2*p.u10v10.u*ms,qv:p.q2*p.u10v10.v*ms});
 }
 if(rows.length<3)return null;
 const fit=key=>{ // solve normal equations for f = a + b x + c y
  let n=rows.length,sx=0,sy=0,sxx=0,syy=0,sxy=0,sf=0,sxf=0,syf=0;
  for(const r of rows){sx+=r.x;sy+=r.y;sxx+=r.x*r.x;syy+=r.y*r.y;sxy+=r.x*r.y;sf+=r[key];sxf+=r.x*r[key];syf+=r.y*r[key];}
  const A=[[n,sx,sy],[sx,sxx,sxy],[sy,sxy,syy]],B=[sf,sxf,syf];
  const det=m=>m[0][0]*(m[1][1]*m[2][2]-m[1][2]*m[2][1])-m[0][1]*(m[1][0]*m[2][2]-m[1][2]*m[2][0])+m[0][2]*(m[1][0]*m[2][1]-m[1][1]*m[2][0]);
  const D=det(A);if(Math.abs(D)<1e-6)return null;
  const col=(c)=>A.map((row,ri)=>row.map((v,ci)=>ci===c?B[ri]:v));
  return {b:det(col(1))/D,c:det(col(2))/D};
 };
 const fu=fit('qu'),fv=fit('qv');if(!fu||!fv)return null;
 return round(-(fu.b+fv.c)*3600,2); // g/kg per s → per hour
}
// Separate convective episodes at one point: hours with development ≥ 2 and model rain ≥ 0.5 mm, split by gaps.
function episodes(rows){
 let n=0,last=-99;
 for(const r of rows){if((r.hazards.development??0)>=2&&(r.base.precip_mm??0)>=T.model_rain_signal_mm.value){if(r.k-last>S.repeated.gap_h)n++;last=r.k;}}
 return n;
}

// ---- Ingredients and hazards ------------------------------------------------------------------------------
export function candidateIngredients(r,{rainSignal,boundary,opts=OPTIONS_ALL,qcQuestionable=false}){
 const prod=prodIngredients(r.base,rainSignal);
 const ing={...prod,notes:[]};
 // Instability: provider CAPE unless flagged questionable; the approximate elevated-parcel value where larger.
 const mu=r.parcels.ok?r.parcels.mu_approx:null,sb=r.parcels.ok?r.parcels.parcels.sb:null;
 let cape=r.provider_cape,src='provider',cin=r.provider_cin;
 if(opts.qc&&qcQuestionable&&mu){cape=mu.cape_jkg;cin=mu.cin_jkg;src='computed (provider value questionable)';ing.notes.push('provider CAPE flagged; computed parcel used');}
 if(opts.elevated&&mu&&(cape===null||mu.cape_jkg>cape)){cape=mu.cape_jkg;cin=mu.cin_jkg;src='computed '+mu.parcel;}
 if(cape!==null){ing.instability=cls(cape,T.cape_jkg);ing.instability_source=src;}
 ing.cape_used=cape;ing.cin_used=cin;
 ing.capped=cin!==null&&Math.abs(cin)>T.cin_strong_cap_jkg.value;
 ing.elevated=!!(opts.elevated&&mu&&sb&&sb.cape_jkg<S.elevated.sb_max_jkg&&mu.parcel!=='sb'&&mu.parcel!=='ml'&&mu.cape_jkg>=S.elevated.mu_min_jkg);
 // An elevated parcel takes its moisture from aloft: surface dryness does not cap it.
 if(ing.elevated)ing.dry=false;
 // Boundary: model guidance only; supported with instability, moisture and forcing.
 const moist=(r.base.dew_point_c??-99)>=S.boundary.moist_td2_c||(r.base.dew_point_850_c??-99)>=S.boundary.moist_td850_c;
 const forcing=!!rainSignal||(r.base.vv700_ms??0)>=T.ascent_700hpa_ms.value;
 ing.boundary=opts.boundary&&boundary?{...boundary,supported:(ing.instability??0)>=1&&moist&&forcing,moist,forcing}:null;
 if(ing.boundary?.supported)ing.lift=true;
 // Hail-growth support.
 ing.hgz=opts.hail?cls(r.hgz.value,S.hgz_buoyancy_c):null;
 const w=r.wbz;
 ing.melt=!opts.hail?null:w.type==='calculated'||w.type==='approximate'?(w.value<=S.wbz_agl_m.favourable_max?'favourable':w.value>S.wbz_agl_m.limiting_above?'limiting':'neutral')
  :w.type==='unresolved'?(w.lower_bound_agl_m>S.wbz_agl_m.limiting_above?'limiting':null):null;
 // Rain.
 ing.pw=r.pw.mm!==null?cls(r.pw.mm,T.precipitable_water_mm):null;ing.pw_source=r.pw.source;
 return ing;
}
export function candidateHazards(ing,{rainCtx=null,opts=OPTIONS_ALL}={}){
 if(ing.instability===null)return {development:null,organised:null,hail:null,wind:null,rain:null};
 let dev=ing.lift?ing.instability:Math.min(ing.instability,1);
 if(ing.capped)dev=Math.max(0,dev-1);
 if(ing.dry)dev=Math.min(dev,1);
 const boost=opts.boundary&&ing.boundary?.supported&&(ing.shear??0)>=1&&ing.instability>=2?1:0;
 const organised=ing.shear===null?null:Math.min(dev,ing.shear+boost);
 // Hail.
 let hail;
 if(opts.hail){
  const supports=[ing.lapse,ing.hgz].filter(x=>x!==null&&x!==undefined);
  let env=supports.length?Math.max(...supports):null;
  if(env!==null){
   const melt=ing.melt??(ing.fzl_low===null?null:ing.fzl_low?'neutral':'limiting');
   if(melt==='limiting')env=Math.min(env,1);
   if(melt===null)env=Math.min(env,2); // melting level unknown: no top class
  }
  const shearCap=ing.shear===null?null:Math.min(3,ing.shear+1); // weak shear: at most "some" (pulse hail)
  hail=env===null||shearCap===null?null:Math.min(dev,env,shearCap);
 }else{
  let hailEnv=ing.lapse;if(hailEnv===null&&ing.fzl_low!==null)hailEnv=ing.fzl_low?2:1;
  if(hailEnv!==null&&ing.fzl_low===false)hailEnv=Math.min(hailEnv,1);
  hail=ing.shear===null||hailEnv===null?null:Math.min(dev,ing.shear,hailEnv);
 }
 // Wind: production rule (not part of this stage's changes), on the candidate development class.
 const windEnv=Math.max(ing.shear??0,ing.mid_wind??0,ing.dry_subcloud?2:0);
 const wind=ing.shear===null&&ing.mid_wind===null&&ing.dry_subcloud===null?null:Math.min(dev,windEnv);
 // Heavy rain.
 let rain;
 if(ing.pw===null)rain=null;
 else if(opts.rain&&rainCtx){
  const duration=rainCtx.backbuilding||rainCtx.slow_cells||rainCtx.repeated?1:0;
  const support=[rainCtx.backbuilding,rainCtx.repeated,rainCtx.mfc_strong].filter(Boolean).length;
  const efficient=duration&&support>=2&&rainCtx.deep_warm_cloud?1:0;
  rain=Math.min(dev,Math.min(3,ing.pw+duration+efficient));
 }else rain=Math.min(dev,Math.min(3,ing.pw+(ing.slow?1:0)));
 return {development:dev,organised,hail,wind,rain};
}

// ---- QC of provider CAPE (all models; motivated by UKMO) --------------------------------------------------
// perModel: [{model, phys:[point][hourIndex]->physics}] at aligned hours. Returns flags keyed model|point|time.
export function capeQc(perModel){
 const Q=S.qc,flags=new Map(),decisions=[];
 const byKey=new Map();
 for(const m of perModel)for(let k=0;k<m.points.length;k++)for(const r of m.points[k]){
  const key=k+'|'+r.time_aest;(byKey.get(key)??byKey.set(key,[]).get(key)).push({model:m.model,v:r.phys.provider_cape});
 }
 for(const m of perModel)for(let k=0;k<m.points.length;k++)for(const r of m.points[k]){
  const p=r.phys.provider_cape;if(p===null)continue;
  const own=r.phys.parcels.ok?Math.max(r.phys.parcels.parcels.sb.cape_jkg,r.phys.parcels.mu_approx.cape_jkg):null;
  const others=(byKey.get(k+'|'+r.time_aest)||[]).filter(x=>x.model!==m.model&&x.v!==null).map(x=>x.v);
  const med=others.length>=2?median(others):null;
  const f={exceeds_own_profile:own!==null&&p>Q.own_profile_factor*own+Q.own_profile_margin_jkg,
   cross_model_outlier:med!==null&&p>Q.cross_model_factor*Math.max(med,1)&&p-med>Q.cross_model_margin_jkg,
   extreme:p>=Q.investigate_jkg};
  const questionable=f.exceeds_own_profile&&(f.cross_model_outlier||f.extreme);
  if(f.exceeds_own_profile||f.cross_model_outlier||f.extreme){
   flags.set(m.model+'|'+k+'|'+r.time_aest,{...f,questionable});
   decisions.push({model:m.model,point:k,time_aest:r.time_aest,provider_cape:Math.round(p),own_profile_max:own,other_models_median:med===null?null:Math.round(med),
    ...f,questionable,decision:questionable?'kept raw; computed parcel CAPE used for this hour in the QC consensus':'kept and used (flag only)'});
  }
 }
 return {flags,decisions};
}
// How a provider's CAPE relates to the computed parcels (does it look surface-based or most-unstable?).
export function capeDefinitionCheck(m){
 const sbR=[],muR=[];
 for(const pts of m.points)for(const r of pts){
  const p=r.phys.provider_cape;if(p===null||!r.phys.parcels.ok)continue;
  const sb=r.phys.parcels.parcels.sb.cape_jkg,mu=r.phys.parcels.mu_approx.cape_jkg;
  if(sb>=200)sbR.push(p/sb);if(mu>=200)muR.push(p/mu);
 }
 const rs=a=>a.length?round(median(a),2):null;
 return {hours_compared:sbR.length,median_ratio_to_surface_parcel:rs(sbR),median_ratio_to_most_unstable_approx:rs(muR),
  note:'Ratios near 1 suggest the provider value matches that parcel; well above 1 for both suggests a different definition, integration above 300 hPa, or a data problem. The definition is not assumed.'};
}

// ---- One model, all points --------------------------------------------------------------------------------
export function analyseModelCandidate(model,list,points,fromAest,toAest){
 const pts=list.map((loc)=>{
  const h=loc.hourly,times=h?.time||[],idx=[];
  for(let i=0;i<times.length;i++)if(times[i]>=fromAest&&times[i]<toAest)idx.push(i);
  const bnd=boundarySignals(h,idx);
  return idx.map((i,k)=>{
   const near=[i-1,i,i+1].map(j=>num(h.precipitation?.[j])).filter(x=>x!==null);
   return {k,i,time_aest:times[i],phys:hourPhysics(h,i,loc.elevation),rainSignal:near.some(x=>x>=T.model_rain_signal_mm.value),boundary:bnd.get(i),corfidi:corfidi(h,i)};
  });
 });
 return {model,points:pts};
}
// Finish one model's hazards once QC flags and area-wide signals (MFC) are known.
function finishModel(m,{qcFlags,mfcByTime,opts,useQc}){
 return m.points.map((rows,k)=>{
  const out=rows.map(r=>{
   const q=useQc?qcFlags.get(m.model+'|'+k+'|'+r.time_aest):null;
   const ing=candidateIngredients({...r.phys},{rainSignal:r.rainSignal,boundary:r.boundary,opts,qcQuestionable:!!q?.questionable});
   return {...r,base:r.phys.base,ing};
  });
  // First pass (no rain context) gives development for the episode count.
  for(const r of out)r.hazards=candidateHazards(r.ing,{opts:{...opts,rain:false}});
  const nEp=episodes(out);
  for(const r of out){
   const c=r.corfidi,fzl=r.base.fzl_agl_m,lcl=r.base.lcl_m;
   const ctx={backbuilding:!!(c&&c.mean_kmh>T.slow_storm_motion_kmh.value&&c.upwind_kmh<=S.propagation.backbuilding_max_kmh),
    slow_cells:!!(c&&c.mean_kmh<=T.slow_storm_motion_kmh.value),repeated:nEp>=S.repeated.min_episodes,
    mfc_strong:(mfcByTime.get(r.time_aest)??-99)>=S.mfc.strong_g_per_kg_h,deep_warm_cloud:fzl!==null&&lcl!==null&&fzl-lcl>=S.warm_cloud_m.deep};
   r.rain_ctx={...ctx,episodes:nEp,mfc_g_per_kg_h:mfcByTime.get(r.time_aest)??null,corfidi:c};
   r.hazards=candidateHazards(r.ing,{rainCtx:ctx,opts});
  }
  return out;
 });
}

// ---- Coverage, missing fields, confidence -----------------------------------------------------------------
const NEEDS={development:['cape|parcel','dew_point_2m','precipitation|vertical_velocity_700hPa'],
 organised:['wind (shear)'],hail:['wind (shear)','lapse|hail-growth zone','wet-bulb zero|freezing level'],
 wind:['wind (shear)|wind_700hPa|surface spread'],rain:['precipitable water (provider or profile)']};
export function fieldAvailability(list,fields,fromAest,toAest){
 const h=list[0]?.hourly||{},times=h.time||[];
 const idx=times.map((t,i)=>t>=fromAest&&t<toAest?i:-1).filter(i=>i>=0);
 const out={};
 for(const f of fields){const v=idx.filter(i=>num(h[f]?.[i])!==null).length;out[f]=idx.length?round(v/idx.length,2):null;}
 return {hours:idx.length,fraction:out,missing:fields.filter(f=>out[f]===0),partial:fields.filter(f=>out[f]>0&&out[f]<0.9)};
}
function hazardCoverage(rows){
 const n=rows.length;
 return Object.fromEntries(HAZARDS.map(hz=>[hz,n?round(rows.filter(r=>r.hazards[hz]!==null).length/n,2):null]));
}

// ---- Whole assessment -------------------------------------------------------------------------------------
// fetched: [{model, list, fields, source_kind}] — the SAME data the production engine analysed.
export function candidateAssessment({fetched,points,fromAest,toAest,opts=OPTIONS_ALL}){
 const ok=fetched.filter(f=>f&&Array.isArray(f.list)&&f.list.length);
 const analysed=ok.map(f=>({...analyseModelCandidate(f.model,f.list,points,fromAest,toAest),source_kind:f.source_kind,fields:f.fields||[],list:f.list}));
 const qc=opts.qc?capeQc(analysed):{flags:new Map(),decisions:[]};
 // Area-wide surface moisture-flux convergence per hour, per model (only when every point is present).
 const mfc=new Map(analysed.map(m=>{
  const map=new Map();
  if(m.points.length===points.length){const n=m.points[0]?.length||0;
   for(let j=0;j<n;j++){const t=m.points[0][j].time_aest;map.set(t,moistureFluxConvergence(points,m.points.map(p=>p[j]?.phys)));}}
  return [m.model,map];}));
 const run=useQc=>{
  const per=analysed.map(m=>({model:m.model,source_kind:m.source_kind,rows:finishModel(m,{qcFlags:qc.flags,mfcByTime:mfc.get(m.model),opts,useQc})}));
  const cons=alignedConsensus(per.map(m=>m.rows.map(rows=>rows.map(r=>({time_aest:r.time_aest,hazards:r.hazards})))));
  const pointLevels=cons.map(hours=>levelsOver(hours));
  const levels=Object.fromEntries(HAZARDS.map(hz=>[hz,maxLevel(pointLevels.map(p=>p[hz]))]));
  const blockKeys=[...new Set(cons.flatMap(hs=>hs.map(x=>blockOf(x.time_aest))))].sort();
  const blocks=blockKeys.map(b=>({block_start_aest:b,levels:Object.fromEntries(HAZARDS.map(hz=>[hz,maxLevel(cons.map(hs=>persistentLevel(hs.filter(x=>blockOf(x.time_aest)===b).map(x=>x.levels[hz]))))]))}));
  return {per,levels,blocks};
 };
 const withQc=run(true),raw=opts.qc?run(false):withQc;
 const perModel=withQc.per.map(m=>{
  const all=m.rows.flat();
  const lv=Object.fromEntries(HAZARDS.map(hz=>[hz,maxLevel(m.rows.map(rows=>persistentLevel(rows.map(r=>r.hazards[hz]))))]));
  const src=analysed.find(a=>a.model===m.model);
  return {model:m.model,source_kind:m.source_kind,levels:lv,hazard_coverage:hazardCoverage(all),
   fields:fieldAvailability(src.list,src.fields,fromAest,toAest),
   pw_source:[...new Set(all.map(r=>r.ing.pw_source))],
   elevated_hours:all.filter(r=>r.ing.elevated).length,
   boundary_hours:{signal:all.filter(r=>r.ing.boundary).length,supported:all.filter(r=>r.ing.boundary?.supported).length},
   qc_questionable_hours:qc.decisions.filter(d=>d.model===m.model&&d.questionable).length,
   qc_flagged_hours:qc.decisions.filter(d=>d.model===m.model).length,
   cape_definition:capeDefinitionCheck(src)};
 });
 const attempted=fetched.length;
 const coverage=Object.fromEntries(HAZARDS.map(hz=>{
  const eff=perModel.filter(m=>(m.hazard_coverage[hz]??0)>=0.8);
  const vals=eff.map(m=>m.levels[hz]).filter(x=>x!==null);
  const spread=vals.length>=2?Math.max(...vals)-Math.min(...vals):null;
  const qcHit=hz!=='rain'&&perModel.some(m=>m.qc_questionable_hours>0);
  const confidence=eff.length>=3&&spread!==null&&spread<=1&&!qcHit?'moderate-high':eff.length>=2?'moderate':eff.length===1?'low':'none';
  return [hz,{effective_models:eff.map(m=>m.model),models_attempted:attempted,effective_coverage:attempted?round(eff.length/attempted,2):0,
   confidence,uncertainty_spread_classes:spread,status:withQc.levels[hz]===null?'insufficient (inputs missing; not "limited")':'assessed',
   needs:NEEDS[hz]}];
 }));
 // Summary diagnostics for the record (centre point, compact).
 const centre=withQc.per.map(m=>({model:m.model,hours:m.rows[0]?.map(r=>({t:r.time_aest,
  cape_p:r.phys.provider_cape===null?null:Math.round(r.phys.provider_cape),
  sb:r.phys.parcels.ok?r.phys.parcels.parcels.sb.cape_jkg:null,mu:r.phys.parcels.ok?r.phys.parcels.mu_approx.cape_jkg:null,
  mu_from:r.phys.parcels.ok?r.phys.parcels.mu_approx.parcel:null,hgz:r.phys.hgz.value,wbz:r.phys.wbz.value??null,
  pw:r.phys.pw.mm,pw_src:r.phys.pw.source==='provider'?'p':r.phys.pw.mm===null?'n':'c',
  bnd:r.ing.boundary?(r.ing.boundary.supported?'S':'s'):null,elev:r.ing.elevated||undefined,
  rain_ctx:r.rain_ctx?[r.rain_ctx.backbuilding?'B':'',r.rain_ctx.slow_cells?'L':'',r.rain_ctx.repeated?'R':'',r.rain_ctx.mfc_strong?'M':'',r.rain_ctx.deep_warm_cloud?'W':''].join(''):null,
  hz:HAZARDS.map(x=>r.hazards[x])}))||[]}));
 return {engine:'candidate',version:CANDIDATE_VERSION,options:opts,levels:withQc.levels,levels_without_qc:raw.levels,
  blocks:withQc.blocks,blocks_without_qc:raw.blocks,per_model:perModel,coverage,qc:{decisions:qc.decisions.slice(0,200),total:qc.decisions.length,
   questionable:qc.decisions.filter(d=>d.questionable).length},centre,
  inputs:'model data only (no BOM forecast or warning inputs)',settings_version:CANDIDATE_VERSION};
}

// ---- Nowcast layer (measured observations only; never part of the pre-event classes) ----------------------
// rows: station observations (time_utc, wind_dir_deg or wind_direction text, temperature_c, gust_kmh).
const DIRS={N:0,NNE:22.5,NE:45,ENE:67.5,E:90,ESE:112.5,SE:135,SSE:157.5,S:180,SSW:202.5,SW:225,WSW:247.5,W:270,WNW:292.5,NW:315,NNW:337.5};
export function nowcastBoundary(rows,{beforeUtcMs=Infinity}={}){
 const r=rows.filter(x=>Date.parse(x.time_utc)<=beforeUtcMs).sort((a,b)=>Date.parse(a.time_utc)-Date.parse(b.time_utc));
 const dir=x=>num(x.wind_dir_deg)??(DIRS[String(x.wind_direction||'').toUpperCase()]??null);
 const events=[];
 for(let j=1;j<r.length;j++)for(let i=j-1;i>=0;i--){
  const dt=(Date.parse(r[j].time_utc)-Date.parse(r[i].time_utc))/60000;if(dt>60)break;
  const d0=dir(r[i]),d1=dir(r[j]),t0=num(r[i].temperature_c),t1=num(r[j].temperature_c);
  if(d0===null||d1===null||t0===null||t1===null)continue;
  if(angDiff(d0,d1)>=60&&t0-t1>=3&&(num(r[j].gust_kmh)??0)>=40){events.push({time_utc:r[j].time_utc,temp_drop_c:round(t0-t1,1),gust_kmh:num(r[j].gust_kmh),from:d0,to:d1});break;}
 }
 return {layer:'nowcast (measured BOM station observations)',events,
  note:'Measured wind change with a temperature fall and gusts. Shown separately; never used in the pre-event candidate classes.'};
}
