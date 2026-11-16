// Case study evidence for 16 Nov 2026 (Toowoomba). Run in CI (network): BOM station observations and an
// exact replay of the severe engine on the same model runs the archived 05:30 AEST assessment used.
import { writeFileSync, mkdirSync } from 'node:fs';
import { SAMPLING, FIELDS } from '../severe.js';
import { pointHours, alignedConsensus, persistentLevel, maxLevel, blockOf, HAZARDS, levelsOver } from '../severe-core.js';
const out='capdump/case-16nov';mkdirSync(out,{recursive:true});
const UA={'user-agent':'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36','accept':'application/json'};
// 1. BOM observations (72 h rolling feeds) for the area's stations.
const ST={toowoomba:['IDQ60901','95551'],wellcamp:['IDQ60901','99435'],oakey:['IDQ60901','94552'],warwick:['IDQ60901','94555'],gatton:['IDQ60801','94562'],dalby:['IDQ60801','94542']};
for(const [k,[p,s]] of Object.entries(ST)){
 for(const host of ['https://www.bom.gov.au','https://reg.bom.gov.au']){
  try{const r=await fetch(`${host}/fwo/${p}/${p}.${s}.json`,{headers:UA});const t=await r.text();
   if(r.ok&&t.startsWith('{')){writeFileSync(`${out}/bom_${k}.json`,t);console.log('BOM',k,host,r.status,(JSON.parse(t).observations?.data||[]).length,'rows');break;}
   console.log('BOM',k,host,r.status,t.slice(0,80));
  }catch(e){console.log('BOM',k,host,'error',String(e).slice(0,100));}
 }
}
// 2. Replay: same runs as the archived assessment (models_json of the 2026-11-16 d0 record).
const RUNS={ecmwf_ifs025:'2026-11-15T06:00',ncep_gfs_seamless:'2026-11-15T12:00',dwd_icon_global:'2026-11-15T12:00'};
const pts=SAMPLING.toowoomba.points,fromAest='2026-11-16T05:00',toAest='2026-11-18T05:00';
const perModel={};
for(const [model,run] of Object.entries(RUNS)){
 const u=new URL('https://single-runs-api.open-meteo.com/v1/forecast');
 for(const [k,v] of Object.entries({latitude:pts.map(p=>p.latitude).join(','),longitude:pts.map(p=>p.longitude).join(','),timezone:'Australia/Brisbane',forecast_days:'4',models:model,run,hourly:FIELDS.join(','),wind_speed_unit:'kmh'}))u.searchParams.set(k,v);
 try{const r=await fetch(u);const d=await r.json();
  if(d.error){console.log('RUN',model,run,'error',d.reason);continue;}
  const list=Array.isArray(d)?d:[d];writeFileSync(`${out}/run_${model}.json`,JSON.stringify(list));
  perModel[model]=list.map((loc,k)=>pointHours(loc.hourly,loc.elevation,fromAest,toAest));
  console.log('RUN',model,run,'points',list.length,'hours',perModel[model][0].length);
 }catch(e){console.log('RUN',model,'error',String(e).slice(0,120));}
}
const models=Object.keys(perModel);
const cons=alignedConsensus(models.map(m=>perModel[m]));
const day=h=>h.time_aest.startsWith('2026-11-16');
const blocks=[...new Set(cons.flatMap(hs=>hs.filter(day).map(x=>blockOf(x.time_aest))))].sort();
const result={runs:RUNS,models,blocks:{},daily:{},per_model_blocks:{},ingredients:{}};
for(const b of blocks){
 result.blocks[b]=Object.fromEntries(HAZARDS.map(h=>[h,maxLevel(cons.map(hs=>persistentLevel(hs.filter(x=>blockOf(x.time_aest)===b).map(x=>x.levels[h]))))]));
 result.per_model_blocks[b]=Object.fromEntries(models.map(m=>[m,Object.fromEntries(HAZARDS.map(h=>[h,maxLevel(perModel[m].map(rows=>persistentLevel(rows.filter(r=>blockOf(r.time_aest)===b).map(r=>r.hazards[h]))))]))]));
 // Hail ingredients in the block: per model, the range over points and hours.
 result.ingredients[b]=Object.fromEntries(models.map(m=>{const rs=perModel[m].flatMap(rows=>rows.filter(r=>blockOf(r.time_aest)===b));
  const rng=k=>{const v=rs.map(r=>r[k]).filter(x=>x!==null&&x!==undefined);return v.length?[Math.min(...v),Math.max(...v)]:null;};
  return [m,{cape:rng('cape_jkg'),lapse:rng('lapse_700_500'),fzl_agl:rng('fzl_agl_m'),shear06:rng('shear_0_6km_kmh'),pw:rng('pw_mm'),rain:rng('precip_mm'),
   hail_class_hours:rs.map(r=>r.hazards.hail),lapse_class_hours:rs.map(r=>r.ingredients.lapse),fzl_low_hours:rs.map(r=>r.ingredients.fzl_low)}];}));
}
// Daily as archived: max over blocks of the day that end after the issue time (05:30).
for(const h of HAZARDS)result.daily[h]=maxLevel(blocks.map(b=>result.blocks[b][h]));
writeFileSync(`${out}/replay.json`,JSON.stringify(result,null,1));
console.log('REPLAY daily',JSON.stringify(result.daily));
for(const b of blocks)console.log('REPLAY block',b,JSON.stringify(result.blocks[b]));
