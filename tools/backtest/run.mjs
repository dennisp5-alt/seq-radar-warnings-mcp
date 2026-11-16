// Phase 8 backtest run: replay the severe engine on two warm seasons and verify it against airport
// thunderstorm reports. Writes backtest/results.json and docs/BACKTEST.md. Nothing in the app changes.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { DIR, SEASONS, MODELS, months } from './fetch.mjs';
import { AREA_AIRPORTS, parseIemCsv, observedDay, engineDay, blockError, contingencyAt, byClass, paired } from './core.mjs';

const BASE=['ecmwf_ifs025','ncep_gfs_seamless','dwd_icon_global'];
const LABEL={ecmwf_ifs025:'ECMWF',ncep_gfs_seamless:'GFS',dwd_icon_global:'ICON',ukmo_global_deterministic_10km:'UKMO'};
// Load model months into per-model, per-point hourly series covering every season day.
function loadModel(m){
 const pts=[];
 for(const ym of months()){
  const f=`${DIR}/model_${m}_${ym}.json`;if(!existsSync(f))continue;
  const list=JSON.parse(readFileSync(f,'utf8'));
  list.forEach((loc,k)=>{
   const p=pts[k]??={latitude:loc.latitude,longitude:loc.longitude,elevation:loc.elevation,hourly:{time:[]}};
   const seen=new Set(p.hourly.time);
   loc.hourly.time.forEach((t,i)=>{if(seen.has(t))return;p.hourly.time.push(t);
    for(const [k2,v] of Object.entries(loc.hourly))if(k2!=='time')(p.hourly[k2]??=[]).push(v[i]);});
  });
 }
 return pts.length?pts:null;
}
const days=[];
for(const [a,b] of SEASONS){for(let t=Date.parse(a+'T00:00:00Z');t<=Date.parse(b+'T00:00:00Z');t+=86400000)days.push(new Date(t).toISOString().slice(0,10));}
const seasonOf=d=>SEASONS.findIndex(([a,b])=>d>=a&&d<=b);
console.log('days',days.length);
const obs=Object.keys(AREA_AIRPORTS).flatMap(id=>existsSync(`${DIR}/metar_${id}.csv`)?parseIemCsv(readFileSync(`${DIR}/metar_${id}.csv`,'utf8')):[]);
console.log('metar rows',obs.length,'airports',[...new Set(obs.map(o=>o.station))].join(' '));
const series=Object.fromEntries(MODELS.map(m=>[m,loadModel(m)]));
for(const m of MODELS)console.log('model',m,series[m]?series[m][0].hourly.time.length+' hours':'missing');

const rows=[];
for(const d of days){
 const o=observedDay(obs,d);
 const b=engineDay(series,d,{models:BASE});
 const u=series.ukmo_global_deterministic_10km?engineDay(series,d,{models:MODELS}):{status:'no_ukmo'};
 rows.push({day:d,season:seasonOf(d),obs:o,base:b,ukmo:u});
}
// ---------- Scores ----------
const pairsFor=(sel,key,obsKey='thunderstorm')=>rows.filter(sel).map(r=>({day:r.day,level:r[key].status==='ok'?r[key].levels.development:null,observed:r.obs[obsKey]}));
const result={generated_utc:new Date().toISOString(),seasons:SEASONS,airports:AREA_AIRPORTS,
 coverage:{days:rows.length,observed_known:rows.filter(r=>r.obs.thunderstorm!==null).length,thunder_days:rows.filter(r=>r.obs.thunderstorm===true).length,
  engine_ok:rows.filter(r=>r.base.status==='ok').length,ukmo_ok:rows.filter(r=>r.ukmo.status==='ok').length},
 development:{},organised_vs_gust:{},timing:{},ukmo:{},per_season:{}};
const all=pairsFor(()=>true,'base');
for(const L of [1,2,3])result.development['at_or_above_'+L]=contingencyAt(all,L);
result.development.by_class=byClass(all);
result.per_season=Object.fromEntries(SEASONS.map((s,i)=>[s.join('..'),{development_ge2:contingencyAt(pairsFor(r=>r.season===i,'base'),2),by_class:byClass(pairsFor(r=>r.season===i,'base'))}]));
// Severe gusts (≥ 90 km/h at an airport) against the organised-severe class: few events expected.
const og=rows.map(r=>({level:r.base.status==='ok'?r.base.levels.organised:null,observed:r.obs.severe_gust}));
result.organised_vs_gust={at_or_above_2:contingencyAt(og,2),note:'Airport gusts ≥ 90 km/h are rare; this is indicative only.'};
// Timing: first thunderstorm report vs the forecast peak block, earliest-of-tied (current) vs by-evidence.
const tdays=rows.filter(r=>r.obs.thunderstorm&&r.obs.first_thunder_utc&&r.base.status==='ok'&&r.base.peak_earliest);
const te=tdays.map(r=>blockError(r.base.peak_earliest,r.obs.first_thunder_utc)),tv=tdays.map(r=>blockError(r.base.peak_evidence,r.obs.first_thunder_utc));
const stat=a=>({cases:a.length,inside:a.filter(x=>x===0).length,mean_signed:a.length?Math.round(a.reduce((s,x)=>s+x,0)/a.length*10)/10:null,
 mean_abs:a.length?Math.round(a.reduce((s,x)=>s+Math.abs(x),0)/a.length*10)/10:null,later:a.filter(x=>x>0).length,earlier:a.filter(x=>x<0).length});
result.timing={current_earliest_of_ties:stat(te),candidate_by_evidence:stat(tv),days_with_tied_peak:tdays.filter(r=>r.base.tied>1).length,
 first_thunder_hour_aest:Object.entries(tdays.reduce((a,r)=>{const h=new Date(Date.parse(r.obs.first_thunder_utc)+36e6).getUTCHours();a[h]=(a[h]||0)+1;return a;},{})).sort((a,b)=>a[0]-b[0])};
// UKMO as a fourth model, on exactly the same days.
const same=rows.filter(r=>r.base.status==='ok'&&r.ukmo.status==='ok');
const pb=same.map(r=>({level:r.base.levels.development,observed:r.obs.thunderstorm})),pu=same.map(r=>({level:r.ukmo.levels.development,observed:r.obs.thunderstorm}));
result.ukmo={days:same.length,baseline_ge2:contingencyAt(pb,2),with_ukmo_ge2:contingencyAt(pu,2),paired:paired(pb,pu),
 baseline_by_class:byClass(pb),with_ukmo_by_class:byClass(pu)};
// Per-model skill alone (each model's own development class, single-model view) for context.
result.single_model={};
for(const m of MODELS){if(!series[m])continue;
 const p=rows.map(r=>{const e=engineDay({[m]:series[m],[m+'_dup']:series[m]},r.day,{models:[m,m+'_dup']});return {level:e.status==='ok'?e.levels.development:null,observed:r.obs.thunderstorm};});
 result.single_model[LABEL[m]]=contingencyAt(p,2);}
mkdirSync('backtest',{recursive:true});
writeFileSync('backtest/results.json',JSON.stringify(result,null,1));
writeFileSync('backtest/days.json',JSON.stringify(rows.map(r=>({day:r.day,thunder:r.obs.thunderstorm,first:r.obs.first_thunder_utc,gust:r.obs.max_gust_kt,
 dev:r.base.levels?.development??null,org:r.base.levels?.organised??null,peak:r.base.peak_earliest||null,peak_ev:r.base.peak_evidence||null,tied:r.base.tied??null,
 dev_ukmo:r.ukmo.levels?.development??null}))));
// ---------- Report ----------
const pct=x=>x===null?'—':(x*100).toFixed(0)+'%';
const c2=result.development.at_or_above_2,c1=result.development.at_or_above_1;
const tab=c=>`| ${c.hits} | ${c.misses} | ${c.false_alarms} | ${c.correct_negatives} | ${pct(c.pod)} | ${pct(c.far)} | ${c.csi??'—'} | ${c.bias??'—'} |`;
const md=`# Phase 8 backtest: thunderstorm development, 2024–25 and 2025–26 seasons

Generated ${result.generated_utc} by \`tools/backtest\` (GitHub Actions). Nothing in the app was changed by this run.

## What was tested
- **Forecast:** the current severe engine (\`severe-core.js\`, unchanged thresholds), with ECMWF, GFS and ICON at the six Toowoomba sampling points, for every day from 1 Oct to 31 Mar in both seasons. Window 05:00–24:00 AEST, as for the 05:30 same-day assessment.
- **Model data:** Open-Meteo historical-forecast archive. It joins the first hours of successive model runs, so it is **short-range (near analysis), not a day-ahead forecast**. This tests whether the rules read the storm environment correctly, which is an upper bound on same-day skill, not next-day skill.
- **Observed:** airport reports (METAR) from ${Object.keys(AREA_AIRPORTS).join(', ')} via the Iowa Environmental Mesonet. Automatic stations report **TS** (lightning within about 10 NM) and **VCTS** (10–30 NM). A thunderstorm day = any TS or VCTS in the window. A no-thunderstorm day needs at least two airports reporting for ≥ 80 % of the window; otherwise the day is unknown and skipped.
- **Not tested:** hail (airport sensors cannot detect it) and heavy rain (rain remarks are incomplete).

## Coverage
${result.coverage.days} days; observation known on ${result.coverage.observed_known}; thunderstorm on ${result.coverage.thunder_days}. Engine ran on ${result.coverage.engine_ok} days (needs ≥ 2 models).

## Thunderstorm development
| Forecast "yes" | Hits | Misses | False alarms | Correct negatives | POD | FAR | CSI | Bias |
|---|---|---|---|---|---|---|---|---|
| ≥ Some ingredients (1) ${tab(c1)}
| ≥ Elevated potential (2) ${tab(c2)}
| ≥ Strongly supportive (3) ${tab(result.development.at_or_above_3)}

**How often thunderstorms were reported, by forecast class:**
| Class | Days | Thunderstorm days | Frequency |
|---|---|---|---|
${[0,1,2,3].map(l=>{const x=result.development.by_class[l];return `| ${l} | ${x.days} | ${x.observed} | ${pct(x.frequency)} |`;}).join('\n')}

Per season (≥ Elevated): ${Object.entries(result.per_season).map(([k,v])=>`${k}: POD ${pct(v.development_ge2.pod)}, FAR ${pct(v.development_ge2.far)}, CSI ${v.development_ge2.csi??'—'} (${v.development_ge2.cases} days)`).join('; ')}.

## Timing of the peak period
Days with thunderstorms and a forecast peak: ${result.timing.current_earliest_of_ties.cases}. Of these, ${result.timing.days_with_tied_peak} had **tied** top blocks.

| Peak choice | Inside the peak block | Later | Earlier | Mean signed (h) | Mean absolute (h) |
|---|---|---|---|---|---|
| Current: earliest of tied blocks | ${result.timing.current_earliest_of_ties.inside} | ${result.timing.current_earliest_of_ties.later} | ${result.timing.current_earliest_of_ties.earlier} | ${result.timing.current_earliest_of_ties.mean_signed} | ${result.timing.current_earliest_of_ties.mean_abs} |
| Candidate: tied block with most supporting point-hours | ${result.timing.candidate_by_evidence.inside} | ${result.timing.candidate_by_evidence.later} | ${result.timing.candidate_by_evidence.earlier} | ${result.timing.candidate_by_evidence.mean_signed} | ${result.timing.candidate_by_evidence.mean_abs} |

First thunderstorm report, hour AEST (days): ${result.timing.first_thunder_hour_aest.map(([h,n])=>h+':00 ('+n+')').join(', ')}.

## UK Met Office 10 km as a fourth model
Same ${result.ukmo.days} days. ≥ Elevated: current three models POD ${pct(result.ukmo.baseline_ge2.pod)}, FAR ${pct(result.ukmo.baseline_ge2.far)}, CSI ${result.ukmo.baseline_ge2.csi}; with UKMO POD ${pct(result.ukmo.with_ukmo_ge2.pod)}, FAR ${pct(result.ukmo.with_ukmo_ge2.far)}, CSI ${result.ukmo.with_ukmo_ge2.csi}.
On days where they disagree: current right and UKMO version wrong ${result.ukmo.paired.baseline_right_candidate_wrong}; UKMO version right and current wrong ${result.ukmo.paired.candidate_right_baseline_wrong}.

Four-model engine, how often thunderstorms were reported by class (used for the Severe tab's backtest context, classes 2 and 3 pooled):

| Class | Days | Thunderstorm days | Frequency |
|---|---|---|---|
${[0,1,2,3].map(l=>{const x=result.ukmo.with_ukmo_by_class[l];return `| ${l} | ${x.days} | ${x.observed} | ${pct(x.frequency)} |`;}).join('\n')}

## Single models (each on its own, ≥ Elevated)
${Object.entries(result.single_model).map(([k,v])=>`- ${k}: POD ${pct(v.pod)}, FAR ${pct(v.far)}, CSI ${v.csi} (${v.cases} days)`).join('\n')}

## Severe gusts (indicative)
Organised-severe ≥ Elevated against an airport gust ≥ 90 km/h: ${result.organised_vs_gust.at_or_above_2.events} event day(s), POD ${pct(result.organised_vs_gust.at_or_above_2.pod)}. Too few events to judge.

## Caveats
- Airports sample points, not the whole area: a thunderstorm between them can be missed, which inflates the false-alarm ratio.
- The forecast is near-analysis. Real same-day and next-day forecasts will score lower, and the Phase 7 archive measures those.
- Results describe the thunderstorm-environment rules, not hail or heavy rain.
`;
writeFileSync('docs/BACKTEST.md',md);
console.log(md);
