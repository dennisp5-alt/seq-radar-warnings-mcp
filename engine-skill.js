// Stage 3: skill report for the independent engine, from the stored verification records only.
// Read-only. Pure aggregation (buildSkill) plus D1 readers for the API.
//
// Statistical rules (docs/ENGINE.md, Stage 3):
//  - The unit of evidence is the weather day. Hourly pairs are summed per day and resampled by day, so many
//    hours from a few days never count as many independent cases.
//  - Headline comparisons need at least MIN_DAYS complete matched days for that area, variable and lead,
//    on the identical sample for both sources; rain occurrence and storms also need MIN_EVENTS events.
//  - Uncertainty: non-overlapping block bootstrap over days (blocks of BLOCK consecutive days, for persistence),
//    BOOT resamples, fixed seed. "Lower error" is stated only when the whole 95% interval is on one side.
//  - Below the minimum, figures appear only under internal_diagnostics, labelled as not for publication.
//  - Only real-time archived forecasts are here; historical backtests are never mixed in.
import { SOURCES, MODELS, VARIABLES, HOURLY_BANDS, LEADS, SCORE_VERSION, DAY, MS_H, dayStart, EARLIEST_AFTER_H } from './engine-score.js';
import { contingency, scores, aestDate, num, YES_LEVEL, CRITERIA } from './verify-core.js';
import { BASELINE_AREAS } from './baseline.js';
import { engineMode } from './engine.js';

export const MIN_DAYS=30,MIN_EVENTS=5,BOOT=400,BLOCK=3,MIN_TIMING=CRITERIA.min_timing_cases;
export const COLLECTING='Collecting verification data — insufficient evidence for a reliable model ranking.';
export const SOURCE_LABELS=Object.freeze({engine:'Independent engine (median of four models)',ecmwf_ifs025:'ECMWF',ncep_gfs_seamless:'GFS',
 dwd_icon_global:'ICON',ukmo_global_deterministic_10km:'UKMO',four_model_mean:'Four-model mean',bom:'BOM official forecast'});
const r2=x=>x===null||x===undefined||!Number.isFinite(x)?null:Math.round(x*100)/100;
const r3=x=>x===null||x===undefined||!Number.isFinite(x)?null:Math.round(x*1000)/1000;
const ok=x=>x&&x.status==='ok'&&num(x.value)!==null;
const PROVISIONAL='Internal diagnostics — fewer than '+MIN_DAYS+' matched days. Not an accuracy result and not for publication.';

// ---------- Statistics ----------
function rng(seedText){let h=2166136261;for(const c of String(seedText))h=Math.imul(h^c.charCodeAt(0),16777619);
 return ()=>{h+=0x6D2B79F5;let t=h;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};}
// items: per-day {a, b, n} (sums of a source's and the reference's statistic over that day's pairs).
// Returns the 95% interval of (Σa−Σb)/Σn under a moving-block bootstrap by day.
// Non-overlapping block bootstrap: consecutive days are summed into blocks of BLOCK days (keeping
// day-to-day persistence inside a block), and whole blocks are resampled with replacement.
export function blockBootstrap(items,seed,{B=BOOT,block=BLOCK}={}){
 const n=items.length;if(n<2)return null;
 const nb=Math.ceil(n/block),A=new Float64Array(nb),Bv=new Float64Array(nb),Nv=new Float64Array(nb);
 items.forEach((x,i)=>{const j=Math.floor(i/block);A[j]+=x.a;Bv[j]+=x.b;Nv[j]+=x.n;});
 const rand=rng(seed),stats=new Float64Array(B);let m=0;
 for(let b=0;b<B;b++){
  let sa=0,sb=0,sn=0;
  for(let k=0;k<nb;k++){const i=Math.floor(rand()*nb);sa+=A[i];sb+=Bv[i];sn+=Nv[i];}
  if(sn)stats[m++]=(sa-sb)/sn;
 }
 const st=stats.subarray(0,m).sort();
 return [r3(st[Math.floor(0.025*(m-1))]),r3(st[Math.ceil(0.975*(m-1))])];
}
const errStats=pairs=>{
 if(!pairs.length)return {n:0,mae:null,bias:null,rmse:null};
 const e=pairs.map(p=>p.f-p.o),n=e.length;
 return {n,mae:r2(e.reduce((s,x)=>s+Math.abs(x),0)/n),bias:r2(e.reduce((s,x)=>s+x,0)/n),rmse:r2(Math.sqrt(e.reduce((s,x)=>s+x*x,0)/n))};
};
function verdict(n,ci){
 if(n<MIN_DAYS)return 'insufficient_evidence';
 if(!ci)return 'insufficient_evidence';
 if(ci[1]<0)return 'engine_lower_error';
 if(ci[0]>0)return 'engine_higher_error';
 return 'no_clear_difference';
}
const VERDICT_TEXT={insufficient_evidence:'Not enough matched days for a comparison.',engine_lower_error:'The engine had lower error on the same days (95% interval below zero).',
 engine_higher_error:'The engine had higher error on the same days (95% interval above zero).',no_clear_difference:'No clear difference on the same days (95% interval includes zero).'};

// Paired comparison on days where both sources and the observation exist. dayItems(day) → {a,b,n} or null.
function compare(days,ref,dayItem,seed,metric='mae'){
 const items=days.map(dayItem).filter(Boolean);
 const nDays=items.length,N=items.reduce((s,x)=>s+x.n,0);
 const eng=N?items.reduce((s,x)=>s+x.a,0)/N:null,oth=N?items.reduce((s,x)=>s+x.b,0)/N:null;
 const ci=nDays>=MIN_DAYS?blockBootstrap(items,seed):null;
 const v=verdict(nDays,ci);
 return {versus:ref,versus_label:SOURCE_LABELS[ref],metric,matched_days:nDays,pairs:N,engine:r2(eng),reference:r2(oth),
  difference:r3(eng!==null&&oth!==null?eng-oth:null),ci95:ci,verdict:v,verdict_text:VERDICT_TEXT[v],
  skill_score:v==='insufficient_evidence'||!oth?null:r3(1-eng/oth)};
}

// ---------- Continuous daily variables (tmax, tmin, rain amount, gust) ----------
function continuousGroup(rows,variable,lead,{sources,minCoverage,withBom}){
 const complete=rows.filter(r=>r.status==='complete'&&ok(r.observed)&&(r.observed.coverage===undefined||r.observed.coverage>=minCoverage));
 const pairOf=(r,k)=>ok(r.sources[k])?{f:num(r.sources[k].value),o:num(r.observed.value)}:null;
 const own=Object.fromEntries([...sources,...(withBom?['bom']:[])].map(k=>[k,errStats(complete.map(r=>pairOf(r,k)).filter(Boolean))]));
 for(const k of Object.keys(own))own[k].label=SOURCE_LABELS[k];
 const absItem=(r,k)=>{const e=pairOf(r,'engine'),x=pairOf(r,k);return e&&x?{a:Math.abs(e.f-e.o),b:Math.abs(x.f-x.o),n:1,day:r.day_aest}:null;};
 const refs=[...sources.filter(k=>k!=='engine'),...(withBom?['bom']:[])];
 const comparisons=refs.map(k=>compare(complete,k,r=>absItem(r,k),[r0(rows),variable,lead,k].join('|')));
 // Common sample: days with every model source present (identical days for the ranking).
 const common=complete.filter(r=>sources.every(k=>pairOf(r,k)));
 const commonStats=Object.fromEntries(sources.map(k=>[k,errStats(common.map(r=>pairOf(r,k)))]));
 const ranking=common.length>=MIN_DAYS?sources.map(k=>({source:k,label:SOURCE_LABELS[k],mae:commonStats[k].mae})).sort((a,b)=>a.mae-b.mae):null;
 return {complete,own,comparisons,common:{matched_days:common.length,needed:Math.max(0,MIN_DAYS-common.length),
  mae:Object.fromEntries(sources.map(k=>[k,commonStats[k].mae])),ranking,ranking_note:ranking?'Same days for every source. Lower MAE is better; differences inside the comparison intervals are not meaningful.':COLLECTING}};
}
const r0=rows=>rows[0]?.area||'';

// ---------- Hourly temperature (per day sums, resampled by day) ----------
function hourlyGroup(rows,band,{sources}){
 const complete=rows.filter(r=>r.status==='complete');
 const col=k=>3+SOURCES.indexOf(k);
 const dayPairs=r=>(r.sources.pairs||[]).filter(p=>p[2]!==null);
 const own=Object.fromEntries(sources.map(k=>{
  const c=col(k);
  const ps=complete.flatMap(r=>dayPairs(r).filter(p=>p[c]!==null).map(p=>({f:p[c],o:p[2]})));
  return [k,{...errStats(ps),days:complete.filter(r=>dayPairs(r).some(p=>p[c]!==null)).length,label:SOURCE_LABELS[k]}];
 }));
 const e=col('engine');
 const comparisons=sources.filter(k=>k!=='engine').map(k=>{const c=col(k);return compare(complete,k,r=>{
  let a=0,b=0,n=0;for(const p of dayPairs(r))if(p[e]!==null&&p[c]!==null){a+=Math.abs(p[e]-p[2]);b+=Math.abs(p[c]-p[2]);n++;}
  return n?{a,b,n,day:r.day_aest}:null;
 },[r0(rows),'hourly',band,k].join('|'));});
 const hoursExpected=rows.length*24,hoursMatched=rows.reduce((s,r)=>s+(r.observed?.matched_hours||0),0);
 return {complete,own,comparisons,hours:{expected:hoursExpected,matched:hoursMatched,unmatched:hoursExpected-hoursMatched}};
}

// ---------- Rain occurrence, BOM probability and range ----------
function rainGroup(rows,{sources}){
 const complete=rows.filter(r=>r.status==='complete'&&ok(r.observed));
 const obsYes=r=>r.observed.rain_day===true;
 const occ=Object.fromEntries(sources.map(k=>{
  const c=contingency(complete.map(r=>({forecast:typeof r.sources[k]?.rain_day==='boolean'?r.sources[k].rain_day:null,observed:r.observed.rain_day??null})));
  const s=scores(c,MIN_DAYS,MIN_EVENTS);
  const enough=s.sample!=='insufficient_sample'&&c.false_alarms+c.correct_negatives>=MIN_EVENTS;
  return [k,{label:SOURCE_LABELS[k],hits:c.hits,misses:c.misses,false_alarms:c.false_alarms,correct_negatives:c.correct_negatives,cases:s.cases,observed_rain_days:s.observed_events,
   status:enough?'ok':'insufficient_evidence',pod:enough?s.pod:null,far:enough?s.far:null,csi:enough?s.csi:null,frequency_bias:enough?s.bias:null}];
 }));
 // BOM chance of rain: Brier score (and, for a yes/no forecast, the same score equals its error rate).
 const bomDays=complete.filter(r=>r.sources.bom?.status==='ok'&&num(r.sources.bom.chance_percent)!==null);
 const brier=list=>list.length?r3(list.reduce((s,x)=>s+(x.p-x.o)**2,0)/list.length):null;
 const bp=bomDays.map(r=>({p:num(r.sources.bom.chance_percent)/100,o:obsYes(r)?1:0,day:r.day_aest}));
 const wet=bp.filter(x=>x.o===1).length,dry=bp.length-wet;
 const enoughB=bp.length>=MIN_DAYS&&wet>=MIN_EVENTS&&dry>=MIN_EVENTS;
 const base=bp.length?wet/bp.length:null;
 const bs=brier(bp),bsClim=base===null?null:base*(1-base);
 const bomBrier={days:bp.length,rain_days:wet,dry_days:dry,status:enoughB?'ok':'insufficient_evidence',
  brier:enoughB?bs:null,brier_skill_vs_sample_frequency:enoughB&&bsClim?r3(1-bs/bsClim):null,
  note:'Brier score of BOM\'s chance of rain against a rain day (≥ 0.2 mm). The reference is the observed rain-day frequency of the same days (in-sample), so the skill figure is indicative.'};
 // BOM range: where the measured amount fell. Never treated as a single predicted amount.
 const rng=complete.filter(r=>r.sources.bom?.status==='ok'&&num(r.sources.bom.range_min_mm)!==null&&num(r.sources.bom.range_max_mm)!==null);
 const where=r=>{const v=num(r.observed.value),lo=num(r.sources.bom.range_min_mm),hi=num(r.sources.bom.range_max_mm);return v<lo?'below':v>hi?'above':'within';};
 const range={days:rng.length,within:rng.filter(r=>where(r)==='within').length,below:rng.filter(r=>where(r)==='below').length,above:rng.filter(r=>where(r)==='above').length,
  status:rng.length>=MIN_DAYS?'ok':'insufficient_evidence',note:'How often the measured amount fell inside BOM\'s published range (for example "0 to 2 mm"). A count, not an error score.'};
 // Engine against BOM on the same days, both as Brier scores (the engine's yes/no scores 0 or 1 per day).
 const paired=bomDays.filter(r=>typeof r.sources.engine?.rain_day==='boolean');
 const engVsBom=compare(paired,'bom',r=>{const o=obsYes(r)?1:0,e=r.sources.engine.rain_day?1:0,p=num(r.sources.bom.chance_percent)/100;return {a:(e-o)**2,b:(p-o)**2,n:1,day:r.day_aest};},[r0(rows),'rain_brier'].join('|'),'brier');
 // Event minimums are counted on the paired sample itself, not on the (possibly larger) BOM-only days.
 const pWet=paired.filter(obsYes).length,pDry=paired.length-pWet;
 engVsBom.paired_rain_days=pWet;engVsBom.paired_dry_days=pDry;
 if(engVsBom.verdict!=='insufficient_evidence'&&!(pWet>=MIN_EVENTS&&pDry>=MIN_EVENTS)){engVsBom.verdict='insufficient_evidence';engVsBom.verdict_text=VERDICT_TEXT.insufficient_evidence+' (too few rain or dry days in the paired sample)';engVsBom.ci95=null;engVsBom.skill_score=null;}
 engVsBom.note='Brier score on identical days: BOM\'s chance of rain against the engine\'s yes/no rain day (≥ 0.2 mm). No probability is made up from how many models show rain.';
 return {occurrence:occ,bom_probability:bomBrier,bom_range:range,engine_vs_bom_brier:engVsBom};
}

// ---------- Storms (Toowoomba area outcomes only) ----------
const HAZ=['development','organised','hail','wind','rain'];
const HAZ_LABEL={development:'Thunderstorms',organised:'Severe storms',hail:'Large hail (reports only; no instrument measures hail)',wind:'Damaging wind (measured gusts)',rain:'Heavy rain (measured)'};
function stormGroup(rows){
 const usable=rows.filter(r=>r.status==='complete');
 const hazards=Object.fromEntries(HAZ.map(h=>{
  const c=contingency(usable.map(r=>({forecast:r.sources.engine?.levels?.[h]===null||r.sources.engine?.levels?.[h]===undefined?null:r.sources.engine.levels[h]>=YES_LEVEL,observed:r.observed?.[h]??null})));
  const s=scores(c,MIN_DAYS,MIN_EVENTS),enough=s.sample!=='insufficient_sample';
  return [h,{label:HAZ_LABEL[h],hits:c.hits,misses:c.misses,false_alarms:c.false_alarms,correct_negatives:c.correct_negatives,unknown_outcome:c.skipped,
   observed_events:s.observed_events,status:enough?'ok':'insufficient_evidence',pod:enough?s.pod:null,far:enough?s.far:null,csi:enough?s.csi:null}];
 }));
 const bc=contingency(usable.map(r=>({forecast:typeof r.sources.bom?.value==='boolean'?r.sources.bom.value:null,observed:r.observed?.development??null})));
 const bs=scores(bc,MIN_DAYS,MIN_EVENTS),bEnough=bs.sample!=='insufficient_sample';
 const timings=usable.map(r=>r.sources.engine?.timing).filter(t=>t&&t.status==='scored');
 return {forecast_yes:'class Elevated or higher (the severe assessment\'s own threshold)',hazards,
  bom_storm_wording:{label:'Storms mentioned in the BOM town forecast',hits:bc.hits,misses:bc.misses,false_alarms:bc.false_alarms,correct_negatives:bc.correct_negatives,
   status:bEnough?'ok':'insufficient_evidence',pod:bEnough?bs.pod:null,far:bEnough?bs.far:null},
  timing:{cases:timings.length,status:timings.length>=MIN_TIMING?'ok':'insufficient_evidence',
   late:timings.filter(t=>t.signed_hours>0).length,early:timings.filter(t=>t.signed_hours<0).length,inside:timings.filter(t=>t.signed_hours===0).length,
   mean_signed_hours:timings.length>=MIN_TIMING?r2(timings.reduce((s,t)=>s+t.signed_hours,0)/timings.length):null},
  notes:['A warning is not proof of a severe event; observed outcomes come from station measurements and reports with provenance.',
   'Eyewitness hail reports are kept with their provenance and are not instrument measurements.',
   'Days without enough station coverage are unknown, not "no storm".']};
}

// ---------- Coverage ----------
function coverage(rows,possibleDays,{sources,withBom}){
 const stored=rows.length;
 const eligible=rows.filter(r=>r.variable==='hourly_temp'?r.status!=='no_forecast':ok(r.sources.engine)||r.sources.engine?.status==='ok').length;
 const obsOk=rows.filter(r=>r.variable==='hourly_temp'?r.observed?.status==='ok':r.variable==='storm'?r.observed?.status==='ok':ok(r.observed)).length;
 const complete=rows.filter(r=>r.status==='complete').length;
 const excluded={};
 for(const r of rows.filter(x=>x.status!=='complete')){
  const why=r.status==='no_forecast'?'no engine forecast for this issue slot':r.status==='forecast_not_usable'?'engine forecast '+(r.sources.engine?.status||'missing')
   :r.status==='forecast_incomplete'?'engine forecast covers fewer than 18 hours of the day'
   :r.status==='observation_unavailable'?'observation '+(r.observed?.status||'missing')+(r.observed?.reason?': '+r.observed.reason:''):r.status;
  excluded[why]=(excluded[why]||0)+1;
 }
 const missing={};
 if(rows[0]?.variable!=='hourly_temp')for(const k of [...sources,...(withBom?['bom']:[])]){
  const n=rows.filter(r=>r.status==='complete'&&!ok(r.sources[k])&&!(k==='bom'&&r.variable==='rain'&&r.sources.bom?.status==='ok')).length;
  if(n)missing[k]=n;
 }
 return {possible_days:possibleDays,days_scored:stored,awaiting_records:Math.max(0,possibleDays-stored),eligible_forecast_days:eligible,
  observation_days:obsOk,complete_matched_days:complete,excluded_days:excluded,source_missing_on_complete_days:missing,
  needed_for_comparison:Math.max(0,MIN_DAYS-complete)};
}

// ---------- Diagnostics (recorded for Stage 4; nothing changes automatically) ----------
function diagnostics(groups){
 const out=[];const st=(n,c)=>!c?'not_seen':n>=MIN_DAYS&&c>=3?'repeated_pattern':'seen_too_few_times';
 for(const v of ['tmax','tmin']){
  const g=groups[v]?.prev_evening;if(!g)continue;
  const e=g.own.engine;
  if(e.n)out.push({id:v+'_bias',title:(v==='tmax'?'Daytime maximum':'Overnight minimum')+' signed bias (issued the evening before)',
   value:e.bias,unit:'°C',days:e.n,status:e.n<10?'too_few_days':Math.abs(e.bias)>=1?(e.bias>0?'warm_bias':'cool_bias')+(e.n<MIN_DAYS?'_provisional':''):'no_material_bias'});
 }
 const rain=groups.rain?.prev_evening;
 if(rain){const o=rain.rain.occurrence.engine;
  out.push({id:'missed_rain',title:'Rain days the engine did not forecast',count:o.misses,days:o.cases,status:st(o.cases,o.misses)});
  out.push({id:'false_rain',title:'Engine rain days that stayed dry',count:o.false_alarms,days:o.cases,status:st(o.cases,o.false_alarms)});
  const heavy=rain.complete.filter(r=>ok(r.sources.engine)&&num(r.sources.engine.value)>num(r.observed.value)+5&&num(r.sources.engine.value)>2*num(r.observed.value));
  out.push({id:'excessive_rain',title:'Engine rain amount more than 5 mm and double the measured amount',count:heavy.length,days:rain.complete.length,status:st(rain.complete.length,heavy.length),
   cases:heavy.map(r=>r.day_aest)});
 }
 const storm=groups.storm?.prev_evening?.storm;
 if(storm)out.push({id:'storm_timing',title:'Storm timing against the first measured event',count:storm.timing.cases,late:storm.timing.late,early:storm.timing.early,status:storm.timing.status});
 const tx=groups.tmax?.prev_evening;
 if(tx){const dis=tx.complete.filter(r=>{const v=MODELS.map(m=>num(r.sources[m]?.value)).filter(x=>x!==null);return v.length===MODELS.length&&Math.max(...v)-Math.min(...v)>=3;});
  out.push({id:'model_disagreement',title:'Days the four models\' maximum temperatures were 3 °C or more apart',count:dis.length,days:tx.complete.length,
   engine_mae_on_those_days:errStats(dis.map(r=>({f:num(r.sources.engine.value),o:num(r.observed.value)}))).mae,status:st(tx.complete.length,dis.length)});}
 return out.map(d=>({...d,note:'Recorded for Stage 4 review. No forecast rule, weight or threshold changes automatically.'}));
}
function dataQuality(all){
 const excl={},bomMissing=new Set(),ignored=new Set();let partialRuns=new Set();
 for(const r of all){
  for(const e of r.exclusions?.exclusions||[]){const k=e.source+': '+e.reason.replace(/\d+ km/,'N km');excl[k]=(excl[k]||0)+1;}
  for(const g of r.exclusions?.ignored_runs||[])ignored.add(g.run_id+' ('+g.reason+')');
  if(r.sources?.bom?.status==='no_baseline'&&r.issue_run_id)bomMissing.add(r.issue_run_id);
 }
// Stage 3C: why records were not scored, by cause. Stored statuses are kept as written (records are
 // immutable); this only classifies them, so a permanent design limit is not read as a daily data failure.
 return {model_exclusions:excl,engine_issues_without_bom_baseline:[...bomMissing].sort(),runs_ignored:[...ignored].sort(),
  not_scored:notScored(all),
  note:'Model values are excluded (not estimated) when the engine did not use the model, its run was published after the issue time, or its grid point is too far from the area.'};
}
// Pure: classify unscored records. Storm records outside Toowoomba have no storm observation source by design
// (no multi-station outcome record there); hourly records from before 0.19.1 did not store forecast hours, so
// their cause is not recorded; rain counter gaps are station outages (BOM sent no rain value), which correctly
// exclude the day.
export function notScored(all){
 const out={no_observation_source_by_design:0,station_measurement_missing:0,pre_0191_forecast_or_station_unrecorded:0,no_forecast:0,other:0,examples:[]};
 for(const r of all){
  if(r.status==='complete')continue;
  const o=r.observed||{};
  let k;
  if(r.status==='no_forecast')k='no_forecast';
  else if(o.status==='no_observation_source')k='no_observation_source_by_design';
  // Before 0.19.1 hourly records did not store forecast hours, so a short forecast and a station gap look alike.
  else if(r.variable==='hourly_temp'&&r.status==='observation_unavailable'&&o.forecast_hours===undefined)k='pre_0191_forecast_or_station_unrecorded';
  else if(r.status==='observation_unavailable')k='station_measurement_missing';
  else k='other';
  out[k]++;if(out.examples.length<12&&k!=='no_observation_source_by_design')out.examples.push({day:r.day_aest,variable:r.variable,lead:r.lead,status:r.status,cause:k,reason:o.reason||null});
 }
 return out;
}

// A source's own error figures are published only when that source has MIN_DAYS matched days itself.
function publishable(own,hourly){
 return Object.fromEntries(Object.entries(own).map(([k,e])=>{
  const days=hourly?e.days:e.n;
  return [k,days>=MIN_DAYS?e:{label:e.label,n:e.n,...(hourly?{days:e.days}:{}),status:'insufficient_evidence',mae:null,bias:null,rmse:null,needed_days:MIN_DAYS-days}];
 }));
}

// ---------- The report ----------
export function buildSkill(rows,{area,from,to,possibleDays,leads=null,variables=null,sources=SOURCES,minCoverage=0.8,firstIssue=null,runsStored=null}){
 const src=['engine',...sources.filter(s=>s!=='engine'&&SOURCES.includes(s))];
 const out={},groups={};
 let anyPublished=false;
 for(const [v,cfg] of Object.entries(VARIABLES)){
  if(variables&&!variables.includes(v))continue;
  out[v]={label:cfg.label,unit:cfg.unit,leads:{}};groups[v]={};
  for(const lead of cfg.leads){
   if(leads&&!leads.includes(lead))continue;
   const rs=rows.filter(r=>r.variable===v&&r.lead===lead);
   const withBom=v==='tmax'||v==='tmin';
   const cov=coverage(rs,possibleDays,{sources:src,withBom});
   const L={label:v==='hourly_temp'?'Lead '+HOURLY_BANDS[lead][0]+'–'+HOURLY_BANDS[lead][1]+' h':LEADS[lead].label,coverage:cov};
   if(v==='storm'){
    const s=stormGroup(rs);groups[v][lead]={storm:s};L.storm=s;
    if(Object.values(s.hazards).some(h=>h.status==='ok'))anyPublished=true;
   }else{
    const g=v==='hourly_temp'?hourlyGroup(rs,lead,{sources:src}):continuousGroup(rs,v,lead,{sources:src,minCoverage,withBom});
    groups[v][lead]=g;
    const pub=g.comparisons.filter(c=>c.verdict!=='insufficient_evidence');
    if(pub.length)anyPublished=true;
    const n=g.complete.length;
    L.results=n>=MIN_DAYS?{status:'ok',errors:publishable(g.own,v==='hourly_temp'),comparisons:g.comparisons,common_sample:g.common}
     :{status:'insufficient_evidence',message:COLLECTING,complete_matched_days:n,needed:MIN_DAYS-n};
    if(v==='hourly_temp')L.hours=g.hours;
    if(v==='rain'){g.rain=rainGroup(rs,{sources:src});L.rain=g.rain;if(g.rain.engine_vs_bom_brier.verdict!=='insufficient_evidence')anyPublished=true;}
    if(n>0&&n<MIN_DAYS)L.internal_diagnostics={label:PROVISIONAL,errors:g.own,comparisons:g.comparisons.map(({verdict,verdict_text,skill_score,ci95,...c})=>c)};
   }
   out[v].leads[lead]=L;
  }
 }
 const cfg=BASELINE_AREAS[area];
 return {status:'ok',area,score_version:SCORE_VERSION,period:{from,to,possible_days:possibleDays},
  headline:anyPublished?'Comparisons with at least '+MIN_DAYS+' matched days are shown under results; everything else is still collecting.':COLLECTING,
  archive:{first_engine_issue:firstIssue,engine_runs_stored:runsStored,verification_records:rows.length,
   note:'Only forecasts archived in real time before the weather are scored. Historical backtests are not mixed in.'},
  station:{id:cfg?.station,wmo:cfg?.station_wmo,distance_km:cfg?.distance_km,approximate:area==='mooloolah',
   note:area==='mooloolah'?'Nambour station is about 14 km north of Mooloolah Valley. Scores describe Nambour\'s weather, not a particular property in the valley.':'Toowoomba station (95551), 4.5 km from the engine centre point.'},
  variables:out,diagnostics:diagnostics(groups),data_quality:dataQuality(rows),
  rules:{minimum_days:MIN_DAYS,minimum_events:MIN_EVENTS,uncertainty:'95% interval from a block bootstrap over days (non-overlapping '+BLOCK+'-day blocks of consecutive scored days, '+BOOT+' resamples, fixed seed)',
   unit_of_evidence:'weather day; hourly pairs are summed per day and resampled by day',
   leads:Object.fromEntries(Object.entries(LEADS).map(([k,l])=>[k,l.label])),
   windows:{tmax:'06:00–21:00 AEST',tmin:'21:00 the evening before to 09:00 AEST',rain:'00:00–24:00 AEST from the 9 am counter across its reset',gust:'00:00–24:00 AEST; the station reports the strongest gust in the 10 minutes before each reading, so the measured maximum is a lower bound'},
   same_sample:'Every comparison uses only days where both sources and the observation exist; the ranking uses days where all model sources exist.'},
  label:'Verification of the experimental independent engine (shadow mode). Not shown in the app.'};
}

// ---------- Freshness (Stage 3B) ----------
// Why the newest scored day lags: a day is final 60 hours after it ends and is scored at the next 12:30 AEST
// run (day D on D+3). Pure, so a normal wait is never reported as a fault. dayRows: [{day_aest,status,n}]
// for recent days; runDays: AEST days that had at least one stored engine run issued on or before them.
export const SCORING_GRACE_MS=2*MS_H; // the 12:30 run after finalisation, plus slack
export function freshnessOf({nowMs,dayRows=[],runDays=[],lookback=7}){
 const days=[];
 for(let k=1;k<=lookback;k++){
  const d=aestDate(nowMs-k*DAY);
  const finalAt=dayStart(d)+DAY+EARLIEST_AFTER_H*MS_H,expectedBy=finalAt+SCORING_GRACE_MS;
  const rs=dayRows.filter(r=>r.day_aest===d),n=rs.reduce((s,r)=>s+Number(r.n||0),0);
  const missingObs=rs.filter(r=>r.status==='observation_unavailable').reduce((s,r)=>s+Number(r.n||0),0);
  let status;
  if(n>0)status=missingObs===n?'final_observations_unavailable':missingObs?'verified_some_observations_unavailable':'verified';
  else if(nowMs<finalAt)status='awaiting_normal_finalisation';
  else if(nowMs<expectedBy)status='awaiting_scheduled_scoring';
  else if(!runDays.includes(d))status='missing_forecast_archive';
  else status='overdue_check_scoring_job';
  days.push({day:d,status,records:n,observation_unavailable_records:missingObs,final_at_utc:new Date(finalAt).toISOString(),
   fault:status==='overdue_check_scoring_job'});
 }
 const latest=days.find(x=>x.records>0)?.day??null;
 return {latest_scored_day:latest,rule:'Day D is final 60 hours after it ends and is scored at 12:30 AEST on D+3. A newer day still waiting is normal, not a fault.',
  faults:days.filter(x=>x.fault).length,days};
}

// ---------- D1 readers ----------
// Repeat reads are served from the edge cache in index.js (one hour), not from memory here.
export const parseRecord=r=>({...r,observed:JSON.parse(r.observed_json),sources:JSON.parse(r.sources_json),exclusions:JSON.parse(r.exclusions_json),
 observed_json:undefined,sources_json:undefined,exclusions_json:undefined});
const isDay=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||'');
const list=(s,allowed)=>s?String(s).split(',').map(x=>x.trim()).filter(x=>allowed.includes(x)):null;

// Public view: no provisional figures. Internal diagnostics and diagnostics with fewer than MIN_DAYS days
// are visible only to authorised callers (engine-access.js).
export function publicView(r){
 const out=structuredClone(r);
 const maskCmp=c=>c&&c.verdict==='insufficient_evidence'?{...c,engine:null,reference:null,difference:null,ci95:null,skill_score:null,withheld:'fewer than '+MIN_DAYS+' matched days'}:c;
 const maskTable=t=>t&&t.status==='insufficient_evidence'?{...t,hits:null,misses:null,false_alarms:null,correct_negatives:null,withheld:'not enough cases or events'}:t;
 for(const v of Object.values(out.variables||{}))for(const L of Object.values(v.leads||{})){
  delete L.internal_diagnostics;
  if(L.results?.comparisons)L.results.comparisons=L.results.comparisons.map(maskCmp);
  if(L.results?.common_sample&&!L.results.common_sample.ranking)L.results.common_sample.mae=null;
  if(L.rain){
   for(const k of Object.keys(L.rain.occurrence))L.rain.occurrence[k]=maskTable(L.rain.occurrence[k]);
   if(L.rain.bom_range.status!=='ok')Object.assign(L.rain.bom_range,{within:null,below:null,above:null,withheld:'fewer than '+MIN_DAYS+' days'});
   L.rain.engine_vs_bom_brier=maskCmp(L.rain.engine_vs_bom_brier);
  }
  if(L.storm){
   for(const k of Object.keys(L.storm.hazards))L.storm.hazards[k]=maskTable(L.storm.hazards[k]);
   L.storm.bom_storm_wording=maskTable(L.storm.bom_storm_wording);
   if(L.storm.timing.status!=='ok')Object.assign(L.storm.timing,{late:null,early:null,inside:null,withheld:'fewer than '+MIN_TIMING+' timed cases'});
  }
 }
 const shown=(out.diagnostics||[]).filter(d=>(d.days??d.count??0)>=MIN_DAYS&&!/provisional|too_few/.test(d.status||''));
 out.diagnostics_withheld=(out.diagnostics||[]).length-shown.length;
 out.diagnostics=shown;
 out.view='public';
 return out;
}

export async function skillReport(env,q={},nowMs=Date.now(),{authorised=false}={}){
 const area=q.area||'toowoomba';
 const base={mode:engineMode(env).mode};
 if(!BASELINE_AREAS[area])return {...base,status:'invalid_area',areas:Object.keys(BASELINE_AREAS)};
 const db=env.WEATHER_DB;if(!db)return {...base,status:'no_database'};
 const lastClosed=aestDate(nowMs-DAY-EARLIEST_AFTER_H*MS_H);
 const days=Math.max(1,Math.min(365,Number(q.days)||90));
 const to=isDay(q.to)&&q.to<lastClosed?q.to:lastClosed;
 const from=isDay(q.from)?q.from:aestDate(dayStart(to)-(days-1)*DAY+12*MS_H);
 const minCoverage=Math.max(0.8,Math.min(1,Number(q.min_coverage)||0.8));
 try{
  const first=await db.prepare('SELECT MIN(issue_slot_aest) AS f, COUNT(*) AS n FROM engine_runs WHERE area=?').bind(area).first();
  const rows=((await db.prepare('SELECT * FROM engine_verification WHERE area=? AND score_version=? AND day_aest>=? AND day_aest<=? ORDER BY day_aest').bind(area,SCORE_VERSION,from,to).all()).results||[]).map(parseRecord);
  const startDay=first?.f?aestDate(Date.parse(first.f.slice(0,10)+'T12:00:00+10:00')+DAY):null;
  const a=startDay&&startDay>from?startDay:from;
  const possible=startDay&&a<=to?Math.round((dayStart(to)-dayStart(a))/DAY)+1:0;
  const r=buildSkill(rows,{area,from,to,possibleDays:possible,leads:list(q.lead,[...Object.keys(LEADS),...Object.keys(HOURLY_BANDS)]),
   variables:list(q.variable,Object.keys(VARIABLES)),sources:list(q.model,SOURCES)||SOURCES,minCoverage,firstIssue:first?.f??null,runsStored:first?.n??0});
  const fr=aestDate(nowMs-8*DAY);
  const dayRows=(await db.prepare('SELECT day_aest,status,COUNT(*) AS n FROM engine_verification WHERE area=? AND score_version=? AND day_aest>=? GROUP BY day_aest,status').bind(area,SCORE_VERSION,fr).all()).results||[];
  const runSlots=(await db.prepare('SELECT DISTINCT substr(issue_slot_aest,1,10) AS d FROM engine_runs WHERE area=? AND issue_slot_aest>=?').bind(area,aestDate(nowMs-10*DAY)).all()).results||[];
  // A day can be scored from runs issued on it or up to two days before (leads d0–d2).
  const runDays=[];for(const x of runSlots)for(let k=0;k<=2;k++)runDays.push(aestDate(dayStart(x.d)+k*DAY+12*MS_H));
  r.freshness=freshnessOf({nowMs,dayRows,runDays});
  const full={...base,...r,filters:{area,from,to,days,lead:q.lead||'all',variable:q.variable||'all',model:q.model||'all',min_coverage:minCoverage}};
  const res=authorised?{...full,view:'authorised'}:publicView(full);
  return res;
 }catch(e){return /no such table/i.test(String(e?.message))?{...base,status:'no_records_yet',headline:COLLECTING}:{...base,status:'unavailable',reason:String(e?.message||e).slice(0,160)};}
}

// One day's stored verification records, with links to the forecasts exactly as issued.
export async function verifiedDay(env,{area='toowoomba',day,nowMs=Date.now()}={}){
 if(!BASELINE_AREAS[area])return {status:'invalid_area',areas:Object.keys(BASELINE_AREAS)};
 if(!isDay(day))return {status:'invalid_day',note:'day=YYYY-MM-DD (AEST)'};
 const db=env.WEATHER_DB;if(!db)return {status:'no_database'};
 try{
  const rows=((await db.prepare('SELECT * FROM engine_verification WHERE area=? AND day_aest=? AND score_version=? ORDER BY variable,lead').bind(area,day,SCORE_VERSION).all()).results||[]).map(parseRecord);
  const runs=[...new Set(rows.flatMap(r=>String(r.issue_run_id||'').split(',')).filter(Boolean))];
  const closesMs=dayStart(day)+DAY+EARLIEST_AFTER_H*MS_H;
  return {status:rows.length?'ok':nowMs<closesMs?'not_closed':'not_scored_yet',area,day_aest:day,score_version:SCORE_VERSION,
   note:rows.length?'Stored verification records for this day. The forecasts are linked exactly as issued, before the weather.':nowMs<closesMs?'Records are built once no more readings can arrive: from the 12:30 AEST run three days later.':'No records yet: no engine run covered this day, or the job has not run since the day became final.',
   forecasts_as_issued:runs.map(id=>({run_id:id,link:'/api/engine/issue?run_id='+encodeURIComponent(id)})),records:rows};
 }catch(e){return /no such table/i.test(String(e?.message))?{status:'no_records_yet'}:{status:'unavailable',reason:String(e?.message||e).slice(0,160)};}
}

// One engine snapshot exactly as stored at its issue time.
export async function issueAsStored(env,{run_id}={}){
 const db=env.WEATHER_DB;if(!db)return {status:'no_database'};
 if(!/^[a-z]+\|\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(run_id||''))return {status:'invalid_run_id',note:'run_id=<area>|YYYY-MM-DDTHH:MM (AEST issue slot)'};
 try{
  const r=await db.prepare('SELECT * FROM engine_runs WHERE run_id=?').bind(run_id).first();
  if(!r)return {status:'not_found',run_id};
  const hours=(await db.prepare('SELECT * FROM engine_hours WHERE run_id=? ORDER BY valid_utc').bind(run_id).all()).results||[];
  return {status:'ok',label:'Independent engine forecast exactly as stored at its issue time (shadow mode; not an official forecast). Stored records cannot be changed.',
   run_id,issue_slot_aest:r.issue_slot_aest,issue_utc:r.issue_utc,created_utc:r.created_utc,engine_version:r.engine_version,run_status:r.status,
   models:JSON.parse(r.models_json),days:JSON.parse(r.days_json),text:JSON.parse(r.text_json),thunder:JSON.parse(r.thunder_json),
   hours:hours.map(h=>{const{per_model_json,run_id:_r,...rest}=h;return {...rest,per_model:JSON.parse(per_model_json)};})};
 }catch(e){return {status:'unavailable',reason:String(e?.message||e).slice(0,160)};}
}
