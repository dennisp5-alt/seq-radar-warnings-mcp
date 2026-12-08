// Scores production vs candidate on identical inputs (the cached Single Runs files), per hazard, lead and
// data-quality condition, with ablations (each candidate change switched off in turn) and the 7–8 Dec
// regression detail. Writes backtest-candidate/results.json and docs/BACKTEST_CANDIDATE.md.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { candidateAssessment, OPTIONS_ALL } from '../../candidate/engine.js';
import { productionOnSameInputs, stripExtras, dayLevels } from '../../candidate/job.js';
import { HAZARDS, aestHour } from '../../severe-core.js';
import { DIR, runFile } from './fetch.mjs';
const plan=JSON.parse(readFileSync(new URL('./plan.json',import.meta.url)));
const POINTS=plan.points;
const VARIANTS={candidate:OPTIONS_ALL,no_hail:{...OPTIONS_ALL,hail:false},no_elevated:{...OPTIONS_ALL,elevated:false},
 no_boundary:{...OPTIONS_ALL,boundary:false},no_rain:{...OPTIONS_ALL,rain:false},no_qc:{...OPTIONS_ALL,qc:false}};
const load=(model,run)=>{const f=runFile(model,run);if(!existsSync(f))return {status:'not_downloaded'};const j=JSON.parse(readFileSync(f));return j.unavailable?{status:'unavailable',reason:j.reason}:{status:'ok',list:j.list};};
const fieldsOf=list=>Object.keys(list[0]?.hourly||{}).filter(k=>k!=='time');

export function scoreCase(c){
 const got=Object.entries(c.runs).map(([model,run])=>run?{model,run,...load(model,run)}:{model,run,status:'not_in_production_record'});
 const fetched=got.filter(g=>g.status==='ok').map(g=>({model:g.model,list:g.list,fields:fieldsOf(g.list),source_kind:'deterministic'}));
 const issued=Date.parse(c.issued_utc),dayStart=Date.parse(c.day+'T00:00:00+10:00'),start=Math.max(dayStart,issued);
 const fromAest=c.lead==='d0'?aestHour(issued):c.day+'T00:00',toAest=c.day+'T24:00';
 if(!fetched.length)return {day:c.day,lead:c.lead,status:'no_data',models:got.map(g=>({model:g.model,status:g.status}))};
 const t0=performance.now();
 const prod=productionOnSameInputs(fetched.map(f=>({...f,list:stripExtras(f.list)})),POINTS,fromAest,toAest);
 const t1=performance.now();
 const out={};let cand=null;
 for(const [k,opts] of Object.entries(VARIANTS)){const a=candidateAssessment({fetched,points:POINTS,fromAest,toAest,opts});if(k==='candidate')cand=a;out[k]=dayLevels(a.blocks,c.day,start);}
 const t2=performance.now();
 const pwMissing=cand.per_model.filter(m=>m.pw_source.every(s=>s!=='provider')).map(m=>m.model);
 return {day:c.day,lead:c.lead,status:'ok',models_used:fetched.map(f=>f.model),models:got.map(g=>({model:g.model,run:g.run,status:g.status})),
  quality:fetched.length===4?(pwMissing.length?'4 models; provider PW missing for '+pwMissing.length:'4 models, all fields'):fetched.length+' models',
  production:dayLevels(prod.blocks,c.day,start),production_archived:c.production_archived_levels,production_archived_inputs:c.production_inputs,
  ...out,candidate_without_qc:dayLevels(cand.blocks_without_qc,c.day,start),coverage:cand.coverage,qc:{questionable:cand.qc.questionable,flagged:cand.qc.total},
  per_model:cand.per_model.map(m=>({model:m.model,levels:m.levels,elevated_hours:m.elevated_hours,boundary:m.boundary_hours,qc_q:m.qc_questionable_hours,missing:m.fields.missing,pw:m.pw_source,cape_definition:m.cape_definition})),
  centre:['2026-12-07','2026-12-08','2026-11-16','2026-11-29'].includes(c.day)?cand.centre:undefined,
  cpu_ms:{production:Math.round(t1-t0),candidate_all_variants:Math.round(t2-t1)}};
}
// 2x2 table per hazard at a class threshold, only where truth is known (true/false).
export function contingency(rows,engine,hz,thr){
 const t={hits:0,misses:0,false_alarms:0,correct_negatives:0,unknown_truth:0,no_forecast:0};
 for(const r of rows){const truth=plan.truth[r.day]?.[hz];const f=r[engine]?.[hz];
  if(truth===null||truth===undefined){t.unknown_truth++;continue;}if(f===null||f===undefined){t.no_forecast++;continue;}
  const yes=f>=thr;if(truth&&yes)t.hits++;else if(truth)t.misses++;else if(yes)t.false_alarms++;else t.correct_negatives++;}
 const ev=t.hits+t.misses;t.events=ev;t.n=ev+t.false_alarms+t.correct_negatives;
 t.pod=ev?+(t.hits/ev).toFixed(2):null;t.far=t.hits+t.false_alarms?+(t.false_alarms/(t.hits+t.false_alarms)).toFixed(2):null;
 t.csi=t.hits+t.misses+t.false_alarms?+(t.hits/(t.hits+t.misses+t.false_alarms)).toFixed(2):null;
 t.sufficient=ev>=5&&t.n>=30; // the app's own minimum before any skill claim (severe-core.js scores())
 return t;
}
function main(){
 const rows=plan.cases.filter(c=>plan.truth[c.day]).map(scoreCase);
 const ok=rows.filter(r=>r.status==='ok');
 const scored=ok.filter(r=>r.day!=='2026-12-08');
 const engines=['production','candidate','no_hail','no_elevated','no_boundary','no_rain','no_qc'];
 const tables={};
 for(const lead of ['all','d0','d1'])for(const q of ['all','4 models'])for(const thr of [1,2]){
  const sel=scored.filter(r=>(lead==='all'||r.lead===lead)&&(q==='all'||r.models_used.length===4));
  tables[`${lead}|${q}|>=${thr}`]=Object.fromEntries(HAZARDS.map(hz=>[hz,Object.fromEntries(engines.map(e=>[e,contingency(sel,e,hz,thr)]))]));
 }
 const reproduce=ok.map(r=>({day:r.day,lead:r.lead,same:HAZARDS.every(h=>r.production[h]===r.production_archived[h]),production:r.production,archived:r.production_archived,archived_inputs:r.production_archived_inputs}));
 const cpu=ok.map(r=>r.cpu_ms.candidate_all_variants/Object.keys(VARIANTS).length);
 const res={generated:new Date().toISOString(),issues:rows.length,ok:ok.length,no_data:rows.filter(r=>r.status!=='ok').map(r=>r.day+' '+r.lead),
  reproduce_summary:{identical:reproduce.filter(x=>x.same).length,of:reproduce.length},reproduce,tables,rows,
  cpu_ms_per_candidate_run_node:{mean:Math.round(cpu.reduce((a,b)=>a+b,0)/Math.max(1,cpu.length)),max:Math.round(Math.max(0,...cpu))}};
 mkdirSync('backtest-candidate',{recursive:true});
 writeFileSync('backtest-candidate/results.json',JSON.stringify(res,null,1));
 writeFileSync('docs/BACKTEST_CANDIDATE.md',report(res));
 console.log('issues',rows.length,'ok',ok.length,'reproduced',res.reproduce_summary);
}
const L=v=>v===null||v===undefined?'–':String(v);
function report(r){
 const lines=['# Candidate vs production backtest (Stage 2, shadow)','',`Generated ${r.generated} by \`tools/backtest-candidate\` (GitHub Actions). Identical inputs for both engines: the model runs each archived production record used, from the Open-Meteo Single Runs API.`,'',
  `Issues: ${r.issues} (${r.ok} with data). Production rules re-run on this data reproduce the archived production classes exactly for ${r.reproduce_summary.identical} of ${r.reproduce_summary.of} issues (differences come from degraded live inputs on those days or from Single Runs vs live API data).`,'',
  '**Sample size:** far below the app\'s minimum for a skill claim (30 cases with 5 or more events per hazard). Every figure below is descriptive only.','',
  '## Per issue (day class: development / organised / hail / wind / rain)','','| Day | Lead | Truth | Production | Candidate | Quality |','|---|---|---|---|---|---|'];
 for(const x of r.rows.filter(x=>x.status==='ok')){const t=plan.truth[x.day];const f=o=>HAZARDS.map(h=>L(o?.[h])).join('/');
  lines.push(`| ${x.day} | ${x.lead} | ${HAZARDS.map(h=>t[h]===null?'?':t[h]).join('/')} | ${f(x.production)} | ${f(x.candidate)} | ${x.quality} |`);}
 lines.push('','## Contingency at "Some" or higher (≥1) and "Elevated" or higher (≥2), all issues','','| Hazard | Threshold | Engine | Hits | Misses | False alarms | Correct neg. | Events | POD | FAR | CSI |','|---|---|---|---|---|---|---|---|---|---|---|');
 for(const thr of [1,2])for(const hz of HAZARDS)for(const e of ['production','candidate']){const t=r.tables[`all|all|>=${thr}`][hz][e];
  lines.push(`| ${hz} | ≥${thr} | ${e} | ${t.hits} | ${t.misses} | ${t.false_alarms} | ${t.correct_negatives} | ${t.events} | ${L(t.pod)} | ${L(t.far)} | ${L(t.csi)} |`);}
 return lines.join('\n')+'\n';
}
if(import.meta.url===`file://${process.argv[1]}`)main();
