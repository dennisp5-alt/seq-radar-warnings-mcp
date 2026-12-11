// Candidate engine version 3: Stage 4 plus the addendum's inhibition and initiation module. SHADOW ONLY, EXPERIMENTAL.
//
// Four separate assessments per issue (all from model data only; no BOM forecasts or warnings):
//   instability   how much buoyant energy is available (computed parcels; provider CAPE only where none computed, so
//                 an unverified extreme provider value cannot dominate)
//   initiation    whether parcels can overcome inhibition and sustain deep convection (candidate/v3/initiation.js)
//   conditional   if storms form, what hazards they could produce (Stage 4 hazard rules, without the initiation cap)
//   confidence    model agreement and coverage, per assessment
// The expected hazard classes (stored as the record's main levels, for comparison with every other engine) are the
// conditional classes limited by initiation. A high-CAPE environment does not by itself get a high initiation class;
// and a dangerous conditional environment stays visible when inhibition is high but lift (a boundary, model convection)
// could overcome it.
import { candidateAssessmentV2, hazardsV2, KEYS, OPTIONS_V2 } from '../v2/engine.js';
import { initiationHour } from './initiation.js';
import { THRESHOLDS as T, persistentLevel, blockOf, combineModels, maxLevel, round } from '../../severe-core.js';
export const ENGINE_VERSION=3;
const KEYS3=Object.freeze([...KEYS,'instability','initiation']);
const STATES=['no instability','convection suppressed','convection possible but inhibited','potential cap erosion','elevated convection possible despite surface inhibition','initiation increasingly favourable'];

function contexts(rows){
 return rows.map((r,k)=>{
  const back=rows[k-3],ph=r.phys,init=null;
  const upslope=ph.wd850!==null&&ph.ws850!==null&&ph.wd850>=40&&ph.wd850<=140&&ph.ws850>=15;
  const prevRain=rows.slice(Math.max(0,k-3),k).some(x=>x.rainSignal);
  return {rain_signal:r.rainSignal,boundary:!!r.ing?.boundary?.supported,ascent:(r.base.vv700_ms??0)>=T.ascent_700hpa_ms.value,upslope,
   outflow:!!(r.boundary&&prevRain),
   moistening:!!(back&&r.base.dew_point_c!=null&&back.base.dew_point_c!=null&&r.base.dew_point_c-back.base.dew_point_c>=1),
   cooling_aloft:!!(back&&ph.t500!=null&&back.phys.t500!=null&&back.phys.t500-ph.t500>=0.5),
   cin_weakening:false,_back:back};
 });
}
export function candidateAssessmentV3({fetched,points,fromAest,toAest,opts=OPTIONS_V2}){
 let per=null;
 const v2=candidateAssessmentV2({fetched,points,fromAest,toAest,opts,onRows:p=>{per=p;}});
 const models=per.map(m=>{
  const rows=m.rows.map(pointRows=>{
   const ctx=contexts(pointRows);
   const out=pointRows.map((r,k)=>{
    const init=initiationHour(r.phys,ctx[k]);
    return {r,init};
   });
   // Trend in the releasable parcel's inhibition (3 h), then re-assess with it.
   for(let k=0;k<out.length;k++){
    const a=out[k].init.releasable,b=out[k-3]?.init.releasable;
    if(a&&b&&Math.abs(b.cin_jkg)-Math.abs(a.cin_jkg)>=25){ctx[k].cin_weakening=true;out[k].init=initiationHour(out[k].r.phys,ctx[k]);}
   }
   return out.map(({r,init})=>{
    const cond=hazardsV2({...r.ing,lift:true,capped:false},{rainCtx:r.rain_ctx,opts});
    const dev=init.cls===null?r.hazards.development:Math.min(r.hazards.development??0,init.cls);
    const exp={development:dev};
    for(const h of KEYS)if(h!=='development')exp[h]=cond[h]===null||cond[h]===undefined?null:Math.min(cond[h],dev);
    // Instability from the computed parcels only (provider CAPE kept in the record, never deciding this class).
    const comp=init.parcels?Math.max(0,...Object.values(init.parcels).map(x=>x.cape??0)):null;
    exp.instability=comp===null?r.ing.instability:comp>=T.cape_jkg.strong?3:comp>=T.cape_jkg.elevated?2:comp>=T.cape_jkg.some?1:0;exp.initiation=init.cls;
    return {time_aest:r.time_aest,hz:exp,cond,init,phys:r.phys};
   });
  });
  return {model:m.model,rows};
 });
 // Consensus per point and hour (two models where possible), then blocks and days, as for version 2.
 const nP=Math.max(0,...models.map(m=>m.rows.length)),cons=[],condCons=[];
 for(let k=0;k<nP;k++){
  const byT=new Map();
  for(const m of models)for(const x of m.rows[k]||[])(byT.get(x.time_aest)??byT.set(x.time_aest,[]).get(x.time_aest)).push(x);
  const ts=[...byT.keys()].sort();
  cons.push(ts.map(t=>({time_aest:t,levels:Object.fromEntries(KEYS3.map(h=>[h,combineModels(byT.get(t).map(x=>x.hz[h]))]))})));
  condCons.push(ts.map(t=>({time_aest:t,levels:Object.fromEntries(KEYS.map(h=>[h,combineModels(byT.get(t).map(x=>x.cond[h]))]))})));
 }
 const blocks=(cc,keys)=>[...new Set(cc.flatMap(hs=>hs.map(x=>blockOf(x.time_aest))))].sort()
  .map(b=>({block_start_aest:b,levels:Object.fromEntries(keys.map(h=>[h,maxLevel(cc.map(hs=>persistentLevel(hs.filter(x=>blockOf(x.time_aest)===b).map(x=>x.levels[h]))))]))}));
 // Initiation states by model at the centre point (for the record and the report).
 const centre=models.map(m=>({model:m.model,hours:(m.rows[0]||[]).map(x=>({t:x.time_aest,state:x.init.state,cls:x.init.cls,inh:x.init.inhibition,F:x.init.forcing,
  rel:x.init.releasable?`${x.init.releasable.parcel} ${x.init.releasable.cape_jkg}/${x.init.releasable.cin_jkg}`:null,
  sb:x.init.parcels?.sb,ml:x.init.parcels?.ml,mu:x.init.parcels?.mu,tc:x.init.convective_temperature?.tc_c??null,gap:x.init.heat_gap_c,
  rh:x.init.moisture?.rh_mean_lcl_500??null,ent:x.init.entrainment?.ratio??null,lim:x.init.limits,lift:x.init.lift,
  stable:(x.init.stable_layers||[]).slice(0,3).map(l=>`${l.base_hpa}-${l.top_hpa} hPa ${l.lapse_c_per_km} °C/km`),
  cape_provider:x.phys.provider_cape}))}));
 const stateCounts={};for(const m of models)for(const pr of m.rows)for(const x of pr){const s=x.init.state;stateCounts[s]=(stateCounts[s]||0)+1;}
 return {engine:'candidate',version:ENGINE_VERSION,experimental:true,options:opts,keys:KEYS3,
  blocks:blocks(cons,KEYS3),blocks_conditional:blocks(condCons,KEYS),v2,centre,state_counts:stateCounts,states:STATES,
  inputs:'model data only (no BOM forecast or warning inputs)'};
}
export function dayLevelsV3(blocks,validDay,startMs,keys=KEYS3){
 const keep=blocks.filter(b=>b.block_start_aest.startsWith(validDay+'T')&&Date.parse(b.block_start_aest+':00+10:00')+6*3600000>startMs);
 return Object.fromEntries(keys.map(h=>{const ls=keep.map(b=>b.levels[h]).filter(x=>x!==null&&x!==undefined);return [h,ls.length?Math.max(...ls):null];}));
}
export { KEYS3 };
