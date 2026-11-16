// Re-run the severe engine on stored engine inputs (deriveHour output) for archived cases, so a proposed
// rule can be compared with the current one on exactly the same inputs. Nothing archived is rewritten.
import { ingredients, hazards, combineModels, persistentLevel, maxLevel, blockOf } from '../severe-core.js';
// rows: per model → per point → hourly rows. levelFn(ingredients, row) → level for the hazard.
export function replayDay(replay,hazard,levelFn){
 const models=Object.keys(replay.models).filter(k=>Array.isArray(replay.models[k]));
 const nPts=replay.models[models[0]].length;
 const perPointHour=[];
 for(let k=0;k<nPts;k++){
  const byTime=new Map();
  for(const m of models)for(const r of replay.models[m][k]){
   const ing=ingredients({...r,mean_wind:r.mean_wind_kmh===null?null:{speed_kmh:r.mean_wind_kmh}},r.precip_near);
   (byTime.get(r.time_aest)||byTime.set(r.time_aest,[]).get(r.time_aest)).push(levelFn(ing,r));
  }
  perPointHour.push([...byTime.entries()].map(([t,v])=>({t,level:combineModels(v)})));
 }
 const blocks=[...new Set(perPointHour.flat().map(x=>blockOf(x.t)))].sort();
 const byBlock=Object.fromEntries(blocks.map(b=>[b,maxLevel(perPointHour.map(hs=>persistentLevel(hs.filter(x=>blockOf(x.t)===b).map(x=>x.level))))]));
 return {day:maxLevel(Object.values(byBlock)),blocks:byBlock};
}
export const baselineLevel=h=>ing=>hazards(ing)[h];
