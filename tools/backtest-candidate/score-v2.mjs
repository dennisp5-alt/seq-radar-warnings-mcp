// Stage 4 backtest: production (archived and re-run), the Stage 3 candidate (v1) and the Stage 4 candidate (v2, with
// variants) on IDENTICAL inputs and IDENTICAL scored cases. Truth per forecast window (outcome v2 per lead), never
// an input. Writes backtest-candidate/results-v2.json and docs/BACKTEST_STAGE4.md.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { candidateAssessment } from '../../candidate/engine.js';
import { candidateAssessmentV2, dayLevelsV2, weightedLevels, OPTIONS_V2 } from '../../candidate/v2/engine.js';
import { candidateAssessmentV3, dayLevelsV3 } from '../../candidate/v3/engine.js';
import { productionOnSameInputs, stripExtras, keepFields, V1_FIELDS, dayLevels } from '../../candidate/job.js';
import { aestHour } from '../../severe-core.js';
import { runFile } from './fetch.mjs';
import { x2File } from './fetch-v2.mjs';
const plan=JSON.parse(readFileSync(new URL('./plan.json',import.meta.url)));
const POINTS=plan.points;
const V2VAR={v2:OPTIONS_V2,v2_stage3_hail:{...OPTIONS_V2,hail:false},v2_stage3_rain:{...OPTIONS_V2,rain:false},v2_stage3_rules:{...OPTIONS_V2,hail:false,rain:false}};
const fieldsOf=list=>Object.keys(list[0]?.hourly||{}).filter(k=>k!=='time');
function load(model,run){
 const f=runFile(model,run);if(!existsSync(f))return {status:'not_downloaded'};
 const j=JSON.parse(readFileSync(f));if(j.unavailable)return {status:'unavailable',reason:j.reason};
 const xf=x2File(model,run);let x=null,xs='stage4 fields not downloaded';
 if(existsSync(xf)){const xj=JSON.parse(readFileSync(xf));if(xj.unavailable)xs='stage4 fields unavailable';else{x=xj;xs=xj.dropped?.length?'stage4 fields (dropped: '+xj.dropped.join(', ')+')':'stage4 fields complete';}}
 const list=j.list.map((loc,k)=>{const e=x?.list?.[k]?.hourly;if(!e||x.whole)return loc;
  const idx=new Map(e.time.map((t,i)=>[t,i]));const hourly={...loc.hourly};
  for(const [key,arr] of Object.entries(e))if(key!=='time')hourly[key]=loc.hourly.time.map(t=>idx.has(t)?arr[idx.get(t)]:null);
  return {...loc,hourly};});
 return {status:'ok',list,stage4:xs};
}
export function scoreCase(c){
 const got=Object.entries(c.runs).map(([model,run])=>run?{model,run,...load(model,run)}:{model,run,status:'not_in_production_record'});
 const fetched=got.filter(g=>g.status==='ok').map(g=>({model:g.model,list:g.list,fields:fieldsOf(g.list),source_kind:'deterministic'}));
 const issued=Date.parse(c.issued_utc),dayStart=Date.parse(c.day+'T00:00:00+10:00'),start=Math.max(dayStart,issued);
 const fromAest=c.lead==='d0'?aestHour(issued):c.day+'T00:00',toAest=c.day+'T24:00';
 if(!fetched.length)return {day:c.day,lead:c.lead,status:'no_data'};
 const prod=productionOnSameInputs(fetched.map(f=>({...f,list:stripExtras(f.list)})),POINTS,fromAest,toAest);
 const v1=candidateAssessment({fetched:fetched.map(f=>({...f,list:keepFields(f.list,V1_FIELDS),fields:f.fields.filter(x=>V1_FIELDS.includes(x))})),points:POINTS,fromAest,toAest});
 const out={production:dayLevels(prod.blocks,c.day,start),v1:dayLevels(v1.blocks,c.day,start)};
 let main=null;const t0=performance.now();
 for(const [k,o] of Object.entries(V2VAR)){const a=candidateAssessmentV2({fetched,points:POINTS,fromAest,toAest,opts:o});if(k==='v2')main=a;out[k]=dayLevelsV2(a.blocks,c.day,start);}
 const ms=performance.now()-t0;
 out.v2_top=dayLevelsV2(main.blocks_top,c.day,start);out.v2_weighted=weightedLevels(out.v2,out.v2_top);
 const t3=performance.now(),c3=candidateAssessmentV3({fetched,points:POINTS,fromAest,toAest});
 out.v3=dayLevelsV3(c3.blocks,c.day,start);out.v3_conditional=dayLevelsV2(c3.blocks_conditional,c.day,start);
 const v3ms=performance.now()-t3;
 const peak=(c3.centre||[]).map(m=>{const hs=m.hours.filter(h=>h.t.slice(11,13)>='12'&&h.t.slice(11,13)<='20');
  const st={};for(const h of hs)st[h.state]=(st[h.state]||0)+1;return {model:m.model,states:st,min_cin:Math.min(0,...hs.map(h=>h.rel?Number(h.rel.split('/')[1]):0))};});
 const blk=(blocks,startMs)=>blocks.filter(b=>b.block_start_aest.startsWith(c.day+'T')&&Date.parse(b.block_start_aest+':00+10:00')+6*3600000>startMs).map(b=>({h:b.block_start_aest.slice(11,13),dev:b.levels.development}));
 return {day:c.day,lead:c.lead,status:'ok',models_used:fetched.map(f=>f.model),stage4_fields:got.filter(g=>g.status==='ok').map(g=>g.model+': '+g.stage4),
  production_archived:c.production_archived_levels,production_inputs:c.production_inputs,...out,
  confidence:Object.fromEntries(Object.entries(main.coverage).map(([h,x])=>[h,x.confidence])),
  blocks:{production:blk(prod.blocks,start),v1:blk(v1.blocks,start),v2:blk(main.blocks,start),v3:blk(c3.blocks,start)},
  v3_states:c3.state_counts,v3_afternoon:peak,v3_ms:Math.round(v3ms),
  diag:main.per_model.map(m=>({model:m.model,profile:m.profile,pw:m.pw,deep:m.deep_hours,eff:m.eff_shear_hours,rain_amount:m.rain_amount})),
  v2_ms_per_variant:Math.round(ms/Object.keys(V2VAR).length)};
}
// ---- Truth ----------------------------------------------------------------------------------------------
const tOf=(r,hz)=>{const t=plan.truth_by_lead?.[r.day+'|'+r.lead]??plan.truth[r.day];if(!t)return null;
 if(hz==='hail_any'){if(plan.ordinary_hail?.[r.day])return 1;return t.development===0?0:null;}
 if(hz==='gust60'||hz==='gust90'){const g=plan.gusts?.[r.day];const thr=hz==='gust60'?60:90;
  if(!g)return 0; if(g.max_kmh<thr)return 0; return g.thunderstorm===true?1:g.thunderstorm===false?0:null;}
 return t[hz]??null;};
// Which engine field and class threshold each verification question uses.
const Q={development:{f:'development'},organised:{f:'organised'},rain:{f:'rain'},
 hail_large:{f:{production:'hail',production_archived:'hail',v1:'hail',_v2:'severe_hail'},truth:'hail',label:'large hail ≥ 20 mm (v2: severe-hail class)'},
 hail_any:{f:{production:'hail',production_archived:'hail',v1:'hail',_v2:'hail'},truth:'hail_any',label:'any hail reported (v2: ordinary-hail class)'},
 wind_legacy:{f:'wind',truth:'wind',label:'wind class vs 90 km/h (Stage 3 definition, kept)'},
 gust60:{f:'wind',truth:'gust60',label:'strong convective gust ≥ 60 km/h (thunderstorm-attributable)'},
 gust90:{f:'wind',truth:'gust90',label:'severe damaging gust ≥ 90 km/h (thunderstorm-attributable)'}};
const fieldFor=(q,e)=>typeof q.f==='string'?q.f:(q.f[e]??q.f._v2);
export function table(rows,engines,qk,thr){
 const q=Q[qk],common=rows.filter(r=>tOf(r,q.truth||qk)!==null&&engines.every(e=>r[e]?.[fieldFor(q,e)]!==null&&r[e]?.[fieldFor(q,e)]!==undefined));
 const res={n:common.length,excluded:rows.length-common.length,event_issues:common.filter(r=>tOf(r,q.truth||qk)===1).length,
  event_days:new Set(common.filter(r=>tOf(r,q.truth||qk)===1).map(r=>r.day)).size,days:new Set(common.map(r=>r.day)).size};
 for(const e of engines){const t={hits:0,misses:0,false_alarms:0,correct_negatives:0};
  for(const r of common){const o=tOf(r,q.truth||qk),y=r[e][fieldFor(q,e)]>=thr;if(o&&y)t.hits++;else if(o)t.misses++;else if(y)t.false_alarms++;else t.correct_negatives++;}
  const ev=t.hits+t.misses,fc=t.hits+t.false_alarms;
  t.pod=ev?+(t.hits/ev).toFixed(2):null;t.far=fc?+(t.false_alarms/fc).toFixed(2):null;t.csi=ev+t.false_alarms?+(t.hits/(ev+t.false_alarms)).toFixed(2):null;t.bias=ev?+(fc/ev).toFixed(2):null;
  res[e]=t;}
 res.sufficient=res.event_issues>=5&&res.n>=30;return res;
}
const ENGINES=['production_archived','production','v1','v2','v3','v2_top','v2_weighted','v2_stage3_hail','v2_stage3_rain','v2_stage3_rules'];
const QS=[['development',1],['development',2],['organised',1],['hail_large',1],['hail_any',1],['rain',1],['rain',2],['wind_legacy',1],['gust60',1],['gust90',2]];
function main(){
 const all=plan.cases.map(scoreCase),ok=all.filter(r=>r.status==='ok');
 const scored=ok.filter(r=>r.day!=='2026-12-08');
 const splits={all:scored,d0:scored.filter(r=>r.lead==='d0'),d1:scored.filter(r=>r.lead==='d1'),
  november:scored.filter(r=>r.day<'2026-12-01'),december:scored.filter(r=>r.day>='2026-12-01'),
  independent_from_9dec:scored.filter(r=>r.day>='2026-12-09'),
  // Suspected capped environments: computed instability at least "elevated" but no storms in the area.
  capped:scored.filter(r=>tOf(r,'development')===0&&(r.v3?.instability??0)>=2),
  four_models:scored.filter(r=>r.models_used.length===4),fewer_models:scored.filter(r=>r.models_used.length<4)};
 const tables={};
 for(const [s,rows] of Object.entries(splits))for(const [qk,thr] of QS)tables[`${s}|${qk}|>=${thr}`]=table(rows,ENGINES,qk,thr);
 // Quiet issues: every known hazard false and development false.
 const quiet=scored.filter(r=>tOf(r,'development')===0);
 // Conditional severity (version 3): given that storms occurred, were the conditional hazard classes right?
 const stormy=scored.filter(r=>tOf(r,'development')===1);
 const conditional=Object.fromEntries(['hail','rain','wind'].map(h=>{const q=h==='hail'?'hail':h;const rows=stormy.filter(r=>tOf(r,q)!==null&&r.v3_conditional?.[h]!=null);
  return [h,{n:rows.length,events:rows.filter(r=>tOf(r,q)===1).length,conditional_ge2_hits:rows.filter(r=>tOf(r,q)===1&&r.v3_conditional[h]>=2).length,conditional_ge2_false:rows.filter(r=>tOf(r,q)===0&&r.v3_conditional[h]>=2).length}];}));
 const quietFa=Object.fromEntries(ENGINES.map(e=>[e,{issues_with_any_class_ge1:quiet.filter(r=>['development','organised','hail','wind','rain','severe_hail'].some(h=>(r[e]?.[h]??0)>=1)).length,
  with_hazard_ge1:quiet.filter(r=>['hail','wind','rain','severe_hail'].some(h=>(r[e]?.[h]??0)>=1)).length,development_ge2:quiet.filter(r=>(r[e]?.development??0)>=2).length}]));
 // Six-hour block timing on event days.
 const timing=scored.filter(r=>plan.event_blocks?.[r.day]).map(r=>{const eb=plan.event_blocks[r.day];
  return {day:r.day,lead:r.lead,event_block:eb,...Object.fromEntries(['production','v1','v2'].map(e=>{const b=r.blocks[e];const at=b.find(x=>x.h===eb);const mx=Math.max(...b.map(x=>x.dev??-1));
   return [e,{event_block_dev:at?.dev??null,peak_blocks:b.filter(x=>x.dev===mx).map(x=>x.h)}];}))};});
 // Confidence labels vs outcomes (v2), per hazard question.
 const conf={};for(const [qk,hz] of [['hail_large','severe_hail'],['rain','rain'],['organised','organised'],['development','development']]){
  const m={};for(const r of scored){const o=tOf(r,Q[qk].truth||qk);if(o===null)continue;const f=Q[qk].f?.['_v2']??Q[qk].f;const y=(r.v2[typeof f==='string'?f:hz]??0)>=1;if(!y)continue;
   const c=r.confidence[hz]||'none';m[c]??={hits:0,false_alarms:0};o?m[c].hits++:m[c].false_alarms++;}conf[qk]=m;}
 const reproduce=ok.map(r=>({day:r.day,lead:r.lead,same:['development','organised','hail','wind','rain'].every(h=>r.production[h]===r.production_archived[h]),archived:r.production_archived,rerun:r.production,inputs:r.production_inputs}));
 const res={generated:new Date().toISOString(),issues:all.length,ok:ok.length,scored:scored.length,no_data:all.filter(r=>r.status!=='ok').map(r=>r.day+' '+r.lead),
  stage4_fields:Object.fromEntries(ok.map(r=>[r.day+' '+r.lead,r.stage4_fields])),reproduce:{identical:reproduce.filter(x=>x.same).length,of:reproduce.length,differ:reproduce.filter(x=>!x.same)},
  tables,conditional,quiet:{issues:quiet.length,days:new Set(quiet.map(r=>r.day)).size,alarms:quietFa},timing,confidence_vs_outcome:conf,rows:ok,
  cpu:{v2_ms_per_variant_mean:Math.round(ok.reduce((s,r)=>s+r.v2_ms_per_variant,0)/Math.max(1,ok.length)),max:Math.max(0,...ok.map(r=>r.v2_ms_per_variant))}};
 mkdirSync('backtest-candidate',{recursive:true});
 writeFileSync('backtest-candidate/results-v2.json',JSON.stringify(res,null,1));
 writeFileSync('docs/BACKTEST_STAGE4.md',report(res));
 console.log('issues',all.length,'ok',ok.length,'scored',scored.length,'reproduced',res.reproduce.identical+'/'+res.reproduce.of);
}
const L=v=>v===null||v===undefined?'–':String(v);
const cell=t=>`${t.hits}/${t.misses}/${t.false_alarms}/${t.correct_negatives}`+(t.csi!==null?` CSI ${t.csi}`:'')+(t.bias!==null?` b ${t.bias}`:'');
function report(r){
 const E=['production_archived','production','v1','v2','v3','v2_top'];
 const lines=['# Stage 4 backtest: production, Stage 3 (v1) and Stage 4 (v2) on identical inputs','',
  `Generated ${r.generated}. ${r.ok} of ${r.issues} issues with data; ${r.scored} scored (8 Dec excluded: second storm period crosses midnight). Truth: outcome v2 per forecast window (per lead); 7–9 Dec provisional from the evidence records. Each table uses only issues where every engine shown has a forecast and the truth is known, so all engines are scored on the same cases.`,'',
  'Cells: hits/misses/false alarms/correct negatives, CSI, bias (forecasts ÷ events). **No hazard reaches 5 event issues and 30 cases unless marked; nothing here is an accuracy claim.**','',
  '| Question | Thr | Split | n (days) | Event issues (days) | '+E.join(' | ')+' |','|'+'---|'.repeat(5+E.length)];
 for(const s of ['all','d0','d1','november','december','independent_from_9dec','capped','fewer_models'])for(const [qk,thr] of QS){const t=r.tables[`${s}|${qk}|>=${thr}`];if(!t.n)continue;
  lines.push(`| ${Q[qk].label||qk} | ≥${thr} | ${s} | ${t.n} (${t.days}) | ${t.event_issues} (${t.event_days})${t.sufficient?' ✔':''} | ${E.map(e=>cell(t[e])).join(' | ')} |`);}
 lines.push('','## Quiet issues (no storms observed)','',`${r.quiet.issues} issues on ${r.quiet.days} days.`,'','| Engine | Any class ≥1 | Hail, wind or rain ≥1 | Development ≥2 |','|---|---|---|---|');
 for(const [e,x] of Object.entries(r.quiet.alarms))lines.push(`| ${e} | ${x.issues_with_any_class_ge1} | ${x.with_hazard_ge1} | ${x.development_ge2} |`);
 lines.push('','## Six-hour block timing (event days)','','| Day | Lead | Event block | Production (class in block; peak) | v1 | v2 |','|---|---|---|---|---|---|');
 for(const t of r.timing)lines.push(`| ${t.day} | ${t.lead} | ${t.event_block}:00 | ${L(t.production.event_block_dev)}; ${t.production.peak_blocks.join(',')} | ${L(t.v1.event_block_dev)}; ${t.v1.peak_blocks.join(',')} | ${L(t.v2.event_block_dev)}; ${t.v2.peak_blocks.join(',')} |`);
 lines.push('','## Per issue','','| Day | Lead | Prod. archived | Prod. re-run | v1 | v2 (dev/org/hail/wind/rain/severe hail) | v2 top model | Stage 4 fields |','|---|---|---|---|---|---|---|---|');
 const f=o=>['development','organised','hail','wind','rain'].map(h=>L(o?.[h])).join('/'),f2=o=>f(o)+'/'+L(o?.severe_hail);
 for(const x of r.rows)lines.push(`| ${x.day} | ${x.lead} | ${f(x.production_archived)} | ${f(x.production)} | ${f(x.v1)} | ${f2(x.v2)} | ${f2(x.v2_top)} | ${x.stage4_fields.filter(s=>!/complete/.test(s)).join('; ')||'complete'} |`);
 return lines.join('\n')+'\n';
}
if(import.meta.url===`file://${process.argv[1]}`)main();
