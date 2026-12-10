// Stage 3: verification of the independent engine. Synthetic controlled cases plus real archived
// observations (Toowoomba 95551, 15–16 Nov 2026). No network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { d1 } from './d1-sqlite.js';
import { migrate } from '../archive.js';
import { calendarDayRain, observedDay, cleanObs } from '../verify-pairs.js';
import { scoreDay, scoreEngine, usableModels, leadSlot, storageRow, SOURCES, MODELS, expectedKeys, SCORE_VERSION, INSERT_SQL } from '../engine-score.js';
import { buildSkill, blockBootstrap, parseRecord, COLLECTING, MIN_DAYS, skillReport, verifiedDay, issueAsStored } from '../engine-skill.js';

const real=JSON.parse(readFileSync(new URL('./fixtures/obs/toowoomba-2026-11-15-16.json',import.meta.url),'utf8'));
import { H, D, ds, iso, aest, addDays, observations, makeRun, bomFor, runsFor, hazardFor, FINAL, simulate } from './stage3-world.js';
const get=(recs,v,l,day)=>recs.find(r=>r.variable===v&&r.lead===l&&(!day||r.day_aest===day));

// ---------- Observations ----------
test('real Toowoomba readings, 16 Nov 2026: calendar-day rain across the 09:00 counter reset, maximum, minimum and gust',()=>{
 const r=calendarDayRain(real.rows,'2026-11-16');
 // Counter 16.2 mm at 00:00, 22.4 mm at 09:00 (closing total), reset, 11.0 mm at 24:00: (22.4 − 16.2) + 11.0.
 assert.equal(r.status,'ok');assert.equal(r.value,17.2);assert.equal(r.rain_day,true);
 const o=observedDay(real.rows,'2026-11-16',Date.parse('2026-11-17T06:00:00Z'));
 assert.equal(o.tmax.value,26.3);assert.equal(o.tmin.value,16.3);assert.equal(o.gust.value,72);assert.equal(o.rain.value,17.2);
 assert.ok(o.tmax.coverage>=0.95);
});

test('rain: a missing 09:00 or midnight reading, or a decreasing counter, leaves the total unknown, never zero',()=>{
 const noNine=real.rows.filter(r=>r.time_utc!=='2026-11-15T23:00:00Z');
 assert.deepEqual([calendarDayRain(noNine,'2026-11-16').status,calendarDayRain(noNine,'2026-11-16').value],['insufficient',null]);
 assert.match(calendarDayRain(noNine,'2026-11-16').reason,/09:00/);
 const noMidnight=real.rows.filter(r=>r.time_utc!=='2026-11-16T14:00:00Z');
 assert.equal(calendarDayRain(noMidnight,'2026-11-16').value,null);
 const dropped=real.rows.map(r=>r.time_utc==='2026-11-16T10:00:00Z'?{...r,rain_since_9am_mm:3}:r);
 assert.equal(calendarDayRain(dropped,'2026-11-16').status,'questionable');
 // Readings between the three anchor times may be missing: the counter keeps measuring.
 const sparse=real.rows.filter(r=>['2026-11-15T14:00:00Z','2026-11-15T23:00:00Z','2026-11-16T14:00:00Z'].includes(r.time_utc)||r.time_utc.endsWith(':00:00Z')&&Number(r.time_utc.slice(11,13))%6===0);
 assert.equal(calendarDayRain(sparse,'2026-11-16').value,17.2);
});

test('zero rain is a measured zero; missing rain is unknown',()=>{
 const day='2026-11-20';                                         // not a rain day in the synthetic world
 assert.deepEqual(calendarDayRain(observations(day,day),day),{value:0,status:'ok',rain_day:false,method:'counter: (09:00 − 00:00) + 24:00'});
 const gap=observations(day,day,{skip:t=>t>=ds(day)+8*H&&t<=ds(day)+10*H});
 assert.equal(calendarDayRain(gap,day).value,null);
});

test('questionable readings are excluded, not corrected; duplicates are counted once',()=>{
 const rows=[...real.rows.map(r=>r.time_utc==='2026-11-16T02:00:00Z'?{...r,temperature_c:61}:r),
  {...real.rows.find(r=>r.time_utc==='2026-11-16T03:30:00Z'),temperature_c:40},
  ...real.rows.filter(r=>r.time_utc==='2026-11-16T01:00:00Z').map(r=>({...r,flags:'["station_moved"]'}))];
 const c=cleanObs(rows);
 assert.equal(c.excluded,1,'implausible 61 °C excluded');assert.equal(c.duplicates,2);
 assert.equal(observedDay(rows,'2026-11-16',Date.parse('2026-11-17T06:00:00Z')).tmax.value,26.3,'first copy of a duplicate kept, 61 °C not used');
 assert.ok(!cleanObs([{...real.rows[0],flags:'["stale_when_fetched"]'}]).excluded,'a stale feed at capture does not disqualify the reading');
});

// ---------- Matching ----------
test('fixed issue slots per lead: two forecasts for the same day are scored separately, each once',()=>{
 const recs=simulate('toowoomba','2026-12-03',1);
 const ev=get(recs,'tmax','prev_evening'),mo=get(recs,'tmax','prev_morning');
 assert.equal(ev.issue_run_id,'toowoomba|2026-12-02T18:00');assert.equal(mo.issue_run_id,'toowoomba|2026-12-02T06:00');
 assert.ok(Math.abs(ev.lead_hours-12)<0.1&&Math.abs(mo.lead_hours-24)<0.1,'lead to the window start: '+ev.lead_hours+' / '+mo.lead_hours);
 assert.equal(get(recs,'tmin','two_evenings').issue_run_id,'toowoomba|2026-12-01T18:00');
 assert.equal(leadSlot('mooloolah','2026-12-03','prev_evening'),'2026-12-02T18:30');
 assert.equal(recs.filter(r=>r.variable==='tmax').length,2);
 assert.deepEqual(recs.map(r=>r.variable+'|'+r.lead).sort(),expectedKeys().sort());
 for(const r of recs.filter(r=>!['hourly_temp','storm'].includes(r.variable)))assert.equal(r.status,'complete',r.variable+' '+r.lead+' '+r.status);
});

test('runs at other times are ignored and reported; a same-day 06:00 issue is never used for that day\'s maximum',()=>{
 const day='2026-12-03';
 const dup={...makeRun('toowoomba',addDays(day,-1)+'T18:00',{bias:{ecmwf_ifs025:9}}),run_id:'copy'};
 const runs=[...runsFor('toowoomba',day),makeRun('toowoomba',addDays(day,-1)+'T20:30',{bias:{}}),dup];
 const r=scoreDay({area:'toowoomba',day,runs,bomRows:[],obsRows:observations(day,day),station:{id:'toowoomba'},nowMs:FINAL(day)});
 assert.deepEqual(r.ignored_runs,[{run_id:'toowoomba|'+addDays(day,-1)+'T20:30',reason:'not a scheduled issue slot'},{run_id:'copy',reason:'duplicate of an issue slot already used'}]);
 assert.equal(r.records.find(x=>x.variable==='tmax'&&x.lead==='prev_evening').issue_run_id,'toowoomba|'+addDays(day,-1)+'T18:00','the first stored record for the slot, not a later copy');
 assert.ok(!r.records.some(x=>x.issue_run_id==='toowoomba|'+day+'T06:00'&&['tmax','tmin','rain'].includes(x.variable)),'issued after the window began');
});

test('hourly pairs: within 10 minutes, from the one run whose lead falls in the band, issued before the hour',()=>{
 const day='2026-12-03';
 const obs=observations(day,day,{skip:t=>new Date(t).getUTCMinutes()===0&&new Date(t+10*H).getUTCHours()===12}); // no reading at 12:00 AEST
 const r=scoreDay({area:'toowoomba',day,runs:runsFor('toowoomba',day),obsRows:obs.map(o=>new Date(o.time_utc).getUTCMinutes()===30?{...o,time_utc:iso(Date.parse(o.time_utc)-15*60000)}:o),station:{id:'toowoomba'},nowMs:FINAL(day)});
 const b=r.records.find(x=>x.variable==='hourly_temp'&&x.lead==='h01_12');
 const P=b.sources.pairs,c=b.sources.columns;
 assert.deepEqual(c.slice(0,4),['hour_aest','lead_h','observed','engine']);
 const noon=P.find(p=>p[0]===12);
 assert.equal(noon[2],null,'the 12:00 reading is missing and the nearest other is 15 minutes away: no pair');
 assert.ok(P.every(p=>p[1]>0&&p[1]<=12));
 assert.equal(new Set(P.map(p=>p[0])).size,P.length,'each hour once per band');
 assert.deepEqual(b.sources.runs,[addDays(day,-1)+'T18:00',day+'T06:00']);
 assert.equal(b.sources.pairs.length,19,'hours 00–18; 19–23 need the 18:00 run of the day itself, not supplied here');
 assert.equal(b.observed.matched_hours,18);assert.equal(b.status,'complete');
});

test('models: published after issue, missing, unused or on a distant grid point are excluded, never estimated; the four-model mean needs all four',()=>{
 const day='2026-12-03';
 const runs=runsFor('toowoomba',day,{models:{ukmo_global_deterministic_10km:{run_available_utc:'2099-01-01T00:00:00Z'},dwd_icon_global:{grid:{latitude:-28.6,longitude:151.95}}}});
 const u=usableModels(runs[2],'toowoomba');
 assert.deepEqual(u.ok,['ecmwf_ifs025','ncep_gfs_seamless']);
 assert.match(u.excluded.find(e=>e.source==='ukmo_global_deterministic_10km').reason,/published after/);
 assert.match(u.excluded.find(e=>e.source==='dwd_icon_global').reason,/km from the area centre/);
 const r=scoreDay({area:'toowoomba',day,runs,bomRows:[],obsRows:observations(day,day),station:{id:'toowoomba'},nowMs:FINAL(day)});
 const t=r.records.find(x=>x.variable==='tmax'&&x.lead==='prev_evening');
 assert.equal(t.sources.dwd_icon_global.value,null);assert.equal(t.sources.four_model_mean.value,null);
 assert.equal(t.status,'complete','engine itself is still scored');
 const missing=scoreDay({area:'toowoomba',day,runs:runsFor('toowoomba',day,{models:{ncep_gfs_seamless:{used:false,status:'timeout'}}}),obsRows:observations(day,day),station:{id:'toowoomba'},nowMs:FINAL(day)});
 const m=missing.records.find(x=>x.variable==='tmin'&&x.lead==='prev_evening');
 assert.equal(m.sources.ncep_gfs_seamless.value,null);assert.match(m.exclusions.find(e=>e.source==='ncep_gfs_seamless').reason,/not used by the engine \(timeout/);
});

test('BOM: the issue available at the engine issue time; a later issue is never attached; a missing baseline is reported',()=>{
 const day='2026-12-03';
 const early=bomFor('toowoomba',day),late={...bomFor('toowoomba',day,'T19:00:00+10:00',{shift:5})};
 const r=scoreDay({area:'toowoomba',day,runs:runsFor('toowoomba',day),bomRows:[early,late],obsRows:observations(day,day),station:{id:'toowoomba'},nowMs:FINAL(day)});
 const ev=r.records.find(x=>x.variable==='tmax'&&x.lead==='prev_evening');
 assert.equal(ev.sources.bom.bom_issue_utc,early.bom_issue_utc);assert.equal(ev.sources.bom.value,early.max_c);
 const mo=r.records.find(x=>x.variable==='tmax'&&x.lead==='prev_morning');
 assert.equal(mo.sources.bom.status,'no_baseline','06:00 run: the BOM issue of 16:20 that day did not exist yet');
 const rain=r.records.find(x=>x.variable==='rain'&&x.lead==='prev_evening');
 assert.equal(rain.sources.bom.value,null,'a BOM range is not a single amount');assert.equal(rain.sources.bom.range_text,'2 to 8 mm');
 assert.equal(r.records.find(x=>x.variable==='gust').sources.bom.status,'not_comparable');
});

test('missing observations give "observation unavailable", not a score',()=>{
 const day='2026-12-03';
 const r=scoreDay({area:'toowoomba',day,runs:runsFor('toowoomba',day),obsRows:observations(day,day,{skip:t=>t>ds(day)+8*H&&t<ds(day)+16*H}),station:{id:'toowoomba'},nowMs:FINAL(day)});
 const t=r.records.find(x=>x.variable==='tmax'&&x.lead==='prev_evening');
 assert.equal(t.status,'observation_unavailable');assert.equal(t.observed.value,null);assert.equal(t.observed.status,'insufficient');
 const early=scoreDay({area:'toowoomba',day,runs:runsFor('toowoomba',day),obsRows:observations(day,day,{skip:t=>t>ds(day)+8*H&&t<ds(day)+16*H}),station:{id:'toowoomba'},nowMs:ds(day)+D+13*H});
 assert.equal(early.records.find(x=>x.variable==='tmax').final,false,'not final while readings could still arrive');
});

test('storms: unknown outcomes are not negatives; Mooloolah has no storm observation source',()=>{
 const day='2026-12-04';
 const known=scoreDay({area:'toowoomba',day,runs:runsFor('toowoomba',day),obsRows:observations(day,day),hazard:hazardFor(day),station:{id:'toowoomba'},nowMs:FINAL(day)});
 const s=known.records.find(x=>x.variable==='storm'&&x.lead==='prev_evening');
 assert.equal(s.status,'complete');assert.equal(s.observed.development,false);assert.equal(s.observed.hail,null,'hail unknown without a report');
 const unknown=scoreDay({area:'toowoomba',day,runs:runsFor('toowoomba',day),obsRows:observations(day,day),hazard:null,station:{id:'toowoomba'},nowMs:FINAL(day)});
 assert.equal(unknown.records.find(x=>x.variable==='storm').status,'observation_unavailable');
 const moo=scoreDay({area:'mooloolah',day,runs:runsFor('mooloolah',day),obsRows:observations(day,day),station:{id:'nambour'},nowMs:FINAL(day)});
 assert.equal(moo.records.find(x=>x.variable==='storm').observed.status,'no_observation_source');
 const skill=buildSkill(simulate('toowoomba','2026-12-01',6).map(r=>r.variable==='storm'&&r.day_aest==='2026-12-02'?{...r,observed:{...r.observed,development:null}}:r),{area:'toowoomba',from:'2026-12-01',to:'2026-12-06',possibleDays:6});
 const dev=skill.variables.storm.leads.prev_evening.storm.hazards.development;
 assert.equal(dev.unknown_outcome,1);assert.equal(dev.hits+dev.misses+dev.false_alarms+dev.correct_negatives,5);assert.equal(dev.status,'insufficient_evidence');
});

// ---------- Skill ----------
test('insufficient samples: the collecting message, no ranking, provisional figures kept apart',()=>{
 const recs=simulate('toowoomba','2026-12-01',8);
 const s=buildSkill(recs,{area:'toowoomba',from:'2026-12-01',to:'2026-12-08',possibleDays:8});
 assert.equal(s.headline,COLLECTING);
 const L=s.variables.tmax.leads.prev_evening;
 assert.equal(L.results.status,'insufficient_evidence');assert.equal(L.results.message,'Collecting verification data — insufficient evidence for a reliable model ranking.');
 assert.equal(L.coverage.complete_matched_days,8);assert.equal(L.coverage.needed_for_comparison,22);
 assert.match(L.internal_diagnostics.label,/not for publication/);
 assert.ok(L.internal_diagnostics.comparisons.every(c=>c.verdict===undefined&&c.ci95===undefined),'no verdicts below the minimum');
});

test('hundreds of hourly pairs from a few days do not reach the 30-day minimum',()=>{
 const recs=simulate('toowoomba','2026-12-01',3);
 const s=buildSkill(recs,{area:'toowoomba',from:'2026-12-01',to:'2026-12-03',possibleDays:3});
 const L=s.variables.hourly_temp.leads.h13_24;
 assert.ok(L.internal_diagnostics.errors.engine.n>=60,'hours: '+L.internal_diagnostics.errors.engine.n);
 assert.equal(L.results.status,'insufficient_evidence');
 assert.ok(L.internal_diagnostics.comparisons.every(c=>c.matched_days<=3));
});

test('enough days: signed bias kept, comparisons on identical days, verdicts only when the interval excludes zero',()=>{
 const recs=simulate('toowoomba','2026-11-01',40);
 const s=buildSkill(recs,{area:'toowoomba',from:'2026-11-01',to:'2026-12-10',possibleDays:40});
 const L=s.variables.tmax.leads.prev_evening;
 assert.equal(L.results.status,'ok');
 assert.ok(L.results.errors.ncep_gfs_seamless.bias<-1.2,'GFS cool bias '+L.results.errors.ncep_gfs_seamless.bias);
 assert.ok(L.results.errors.dwd_icon_global.bias>0.7,'ICON warm bias '+L.results.errors.dwd_icon_global.bias);
 const vsGfs=L.results.comparisons.find(c=>c.versus==='ncep_gfs_seamless');
 assert.equal(vsGfs.verdict,'engine_lower_error');assert.ok(vsGfs.ci95[1]<0);
 const vsMean=L.results.comparisons.find(c=>c.versus==='four_model_mean');
 assert.equal(vsMean.verdict,'no_clear_difference','median and mean are close: no claim of improvement ('+JSON.stringify(vsMean.ci95)+')');
 assert.equal(vsMean.skill_score!==null,true);
 assert.equal(L.results.common_sample.matched_days,40);assert.equal(L.results.common_sample.ranking.length,SOURCES.length);
 assert.notEqual(s.headline,COLLECTING);
 // BOM is compared on the days it has a baseline only.
 const vsBom=L.results.comparisons.find(c=>c.versus==='bom');assert.equal(vsBom.matched_days,40);
});

test('comparisons use identical samples: a model missing on some days shrinks only its own comparison and the ranking',()=>{
 const recs=simulate('toowoomba','2026-11-01',40).map(r=>r.variable==='tmax'&&r.day_aest<'2026-11-15'?{...r,sources:{...r.sources,ukmo_global_deterministic_10km:{value:null,status:'not_covered'},four_model_mean:{value:null,status:'not_covered'}}}:r);
 const L=buildSkill(recs,{area:'toowoomba',from:'2026-11-01',to:'2026-12-10',possibleDays:40}).variables.tmax.leads.prev_evening;
 assert.equal(L.results.comparisons.find(c=>c.versus==='ukmo_global_deterministic_10km').matched_days,26);
 assert.equal(L.results.comparisons.find(c=>c.versus==='ukmo_global_deterministic_10km').verdict,'insufficient_evidence');
 assert.equal(L.results.comparisons.find(c=>c.versus==='ecmwf_ifs025').matched_days,40);
 assert.equal(L.results.common_sample.matched_days,26);assert.equal(L.results.common_sample.ranking,null);
 assert.equal(L.coverage.source_missing_on_complete_days.ukmo_global_deterministic_10km,14);
});

test('warm and cool bias diagnostics; recorded for Stage 4 only',()=>{
 const warm=buildSkill(simulate('toowoomba','2026-11-01',35,{bias:{ecmwf_ifs025:2,ncep_gfs_seamless:2,dwd_icon_global:2,ukmo_global_deterministic_10km:2}}),{area:'toowoomba',from:'2026-11-01',to:'2026-12-05',possibleDays:35});
 const d=warm.diagnostics.find(x=>x.id==='tmax_bias');
 assert.equal(d.status,'warm_bias');assert.ok(d.value>1.5);assert.match(d.note,/No forecast rule, weight or threshold changes automatically/);
 const cool=buildSkill(simulate('toowoomba','2026-11-01',12,{bias:{ecmwf_ifs025:-2,ncep_gfs_seamless:-2,dwd_icon_global:-2,ukmo_global_deterministic_10km:-2}}),{area:'toowoomba',from:'2026-11-01',to:'2026-11-12',possibleDays:12});
 assert.equal(cool.diagnostics.find(x=>x.id==='tmin_bias').status,'cool_bias_provisional');
});

test('rain: occurrence, BOM probability (Brier) and range kept apart; no probability from model counts',()=>{
 const recs=simulate('toowoomba','2026-11-01',45,{rainBias:0});
 const L=buildSkill(recs,{area:'toowoomba',from:'2026-11-01',to:'2026-12-15',possibleDays:45}).variables.rain.leads.prev_evening;
 assert.equal(L.rain.occurrence.engine.misses,0);assert.equal(L.rain.occurrence.engine.status,'ok');
 assert.equal(L.rain.bom_probability.status,'ok');assert.ok(L.rain.bom_probability.brier>0&&L.rain.bom_probability.brier<0.2);
 assert.equal(L.rain.bom_range.within+L.rain.bom_range.below+L.rain.bom_range.above,45);
 assert.ok(!('bom' in L.results.errors),'BOM has no single rain amount to score');
 assert.match(L.rain.engine_vs_bom_brier.note,/No probability is made up/);
 const wet=buildSkill(simulate('toowoomba','2026-11-01',35,{rainBias:0.6}),{area:'toowoomba',from:'2026-11-01',to:'2026-12-05',possibleDays:35});
 assert.ok(wet.diagnostics.find(x=>x.id==='false_rain').count>=20,'every dry day forecast wet');
});

test('bootstrap: resampled by day, reproducible, wide when evidence is thin',()=>{
 const items=Array.from({length:40},(_,i)=>({a:1+(i%2),b:1.5,n:1}));
 assert.deepEqual(blockBootstrap(items,'x'),blockBootstrap(items,'x'));
 const ci=blockBootstrap(items,'x');assert.ok(ci[0]<0&&ci[1]>-0.2,'mean difference 0, interval '+ci);
 const strong=blockBootstrap(Array.from({length:40},()=>({a:24,b:48,n:24})),'y');assert.deepEqual(strong,[-1,-1],'day sums divided by the pair count');
});

// ---------- Storage, job and API ----------
async function seededDb(area,first,n){
 const db=d1();await migrate(db);
 for(let i=-2;i<n;i++){
  const day=addDays(first,i);
  for(const r of runsFor(area,day).slice(1,3)){
   db.raw.prepare('INSERT OR IGNORE INTO engine_runs(run_id,area,issue_slot_aest,issue_utc,engine_version,mode,status,models_json,inputs_json,days_json,text_json,thunder_json,hours,nonce,created_utc) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(r.run_id,area,r.issue_slot_aest,r.issue_utc,'0.1.0-shadow','shadow',r.status,JSON.stringify(r.models),'{}',JSON.stringify(r.days),'[]',JSON.stringify(r.thunder),r.hours.length,'n',r.issue_utc);
   for(const h of r.hours)db.raw.prepare('INSERT OR IGNORE INTO engine_hours(run_id,valid_utc,lead_h,temp,gust,rain,per_model_json) VALUES(?,?,?,?,?,?,?)').run(r.run_id,h.valid_utc,h.lead_h,h.temp,h.gust,h.rain,JSON.stringify(h.per_model));
  }
  const b=bomFor(area,day);
  db.raw.prepare("INSERT OR IGNORE INTO bom_forecasts(area,bom_town,bom_issue_utc,bom_issue_local,captured_utc,capture_slot_aest,day_aest,day_index,min_c,max_c,chance_of_rain_percent,rain_min_mm,rain_max_mm,rain_range_text,storm_mentioned,source) VALUES(?,'Town',?,?,?,'x',?,?,?,?,?,?,?,?,?,'BOM')")
   .run(area,b.bom_issue_utc,b.bom_issue_utc,b.captured_utc,day,1,b.min_c,b.max_c,b.chance_of_rain_percent,b.rain_min_mm,b.rain_max_mm,b.rain_range_text,b.storm_mentioned);
 }
 const st=area==='toowoomba'?'toowoomba':'nambour';
 for(const o of observations(addDays(first,-1),addDays(first,n)))db.raw.prepare("INSERT OR IGNORE INTO obs_records(station,time_utc,temperature_c,gust_kmh,rain_since_9am_mm,source,fetched_utc,flags) VALUES(?,?,?,?,?,'BOM','x','[]')").run(st,o.time_utc,o.temperature_c,o.gust_kmh,o.rain_since_9am_mm);
 return db;
}

test('scheduled job: stores records only for final days, once, idempotently, and never touches forecasts',async()=>{
 const db=await seededDb('toowoomba','2026-12-01',6);
 const env={WEATHER_DB:db,ENGINE_MODE:'shadow'};
 const runsBefore=db.raw.prepare('SELECT COUNT(*) n, SUM(LENGTH(models_json)) s FROM engine_runs').get();
 const hoursBefore=db.raw.prepare('SELECT COUNT(*) n, SUM(temp) s FROM engine_hours').get();
 const now=Date.parse('2026-12-07T02:30:00Z');                 // 12:30 AEST 7 Dec: final days (60 h after they end) are 2–4 Dec
 const a=await scoreEngine(env,{nowMs:now,areas:['toowoomba']});
 assert.equal(a.results[0].status,'stored');assert.deepEqual(a.results[0].days,['2026-12-04','2026-12-03','2026-12-02']);
 assert.equal(db.raw.prepare("SELECT COUNT(*) n FROM engine_verification WHERE day_aest>='2026-12-05'").get().n,0,'days 5–6 Dec are not final yet: nothing stored');
 const n1=db.raw.prepare('SELECT COUNT(*) n FROM engine_verification').get().n;
 assert.equal(n1,45,'15 records a day for 3 days: '+n1);
 const again=await scoreEngine(env,{nowMs:now+60000,areas:['toowoomba']});
 assert.equal(db.raw.prepare('SELECT COUNT(*) n FROM engine_verification').get().n,n1,'a repeat adds nothing');
 assert.ok(['up_to_date','stored'].includes(again.results[0].status));
 assert.equal(again.results[0].records_new??0,0);
 assert.deepEqual(db.raw.prepare('SELECT COUNT(*) n, SUM(LENGTH(models_json)) s FROM engine_runs').get(),runsBefore);
 assert.deepEqual(db.raw.prepare('SELECT COUNT(*) n, SUM(temp) s FROM engine_hours').get(),hoursBefore);
 assert.throws(()=>db.raw.prepare("UPDATE engine_verification SET status='x'").run(),/immutable/);
 assert.throws(()=>db.raw.prepare('DELETE FROM engine_verification').run(),/immutable/);
 assert.equal((await migrate(db)).applied.length,0);
 // The skill report and the day view read the stored records.
 const s=await skillReport(env,{area:'toowoomba',days:'30'},now);
 assert.equal(s.status,'ok');assert.equal(s.headline,COLLECTING);
 assert.equal(s.variables.tmax.leads.prev_evening.coverage.complete_matched_days,3);
 assert.equal(s.view,'public');assert.equal(s.variables.tmax.leads.prev_evening.internal_diagnostics,undefined,'no provisional figures in the public view');
 const sa=await skillReport(env,{area:'toowoomba',days:'30'},now,{authorised:true});
 assert.equal(sa.view,'authorised');assert.match(sa.variables.tmax.leads.prev_evening.internal_diagnostics.label,/not for publication/);
 const day=await verifiedDay(env,{area:'toowoomba',day:'2026-12-04',nowMs:now});
 assert.equal(day.status,'ok');assert.ok(day.forecasts_as_issued.some(f=>f.run_id==='toowoomba|2026-12-03T18:00'));
 assert.equal((await verifiedDay(env,{area:'toowoomba',day:'2026-12-05',nowMs:now})).status,'not_closed','5 Dec is not final until 12:00 AEST 8 Dec');
 const iss=await issueAsStored(env,{run_id:'toowoomba|2026-12-04T18:00'});
 assert.equal(iss.status,'ok');assert.equal(iss.hours.length,48);
 assert.equal((await issueAsStored(env,{run_id:'x; DROP TABLE'})).status,'invalid_run_id');
 assert.equal((await verifiedDay(env,{area:'toowoomba',day:'2026-12-20',nowMs:now})).status,'not_closed');
});

test('scheduled job: a day whose readings are incomplete waits, then is stored as final with the reason',async()=>{
 const db=await seededDb('toowoomba','2026-12-01',3);
 db.raw.prepare("DELETE FROM obs_records WHERE time_utc>='2026-12-02T22:00:00Z' AND time_utc<='2026-12-03T06:00:00Z'").run();
 const env={WEATHER_DB:db,ENGINE_MODE:'shadow'};
 await scoreEngine(env,{nowMs:Date.parse('2026-12-04T02:30:00Z'),areas:['toowoomba']});
 const waiting=db.raw.prepare("SELECT COUNT(*) n FROM engine_verification WHERE day_aest='2026-12-03' AND variable='tmax'").get().n;
 assert.equal(waiting,0,'not final yet: readings could still arrive');
 await scoreEngine(env,{nowMs:Date.parse('2026-12-06T02:30:00Z'),areas:['toowoomba']});
 const r=parseRecord(db.raw.prepare("SELECT * FROM engine_verification WHERE day_aest='2026-12-03' AND variable='tmax' AND lead='prev_evening'").get());
 assert.equal(r.status,'observation_unavailable');assert.equal(r.observed.status,'insufficient');
});

test('scheduled job: refuses a verification-station mismatch and reports it',async()=>{
 const db=await seededDb('mooloolah','2026-12-01',3);
 db.raw.exec("DROP TRIGGER IF EXISTS x; CREATE TABLE vs2 AS SELECT * FROM verification_stations; DELETE FROM verification_stations WHERE area='mooloolah'; INSERT INTO verification_stations SELECT 'mooloolah','toowoomba',wmo,label,latitude,longitude,distance_km,role,note,units_json,added_utc FROM vs2 WHERE area='mooloolah'");
 const r=await scoreEngine({WEATHER_DB:db,ENGINE_MODE:'shadow'},{nowMs:Date.parse('2026-12-04T02:30:00Z'),areas:['mooloolah']});
 assert.equal(r.results[0].status,'station_mismatch');
 assert.equal(db.raw.prepare('SELECT COUNT(*) n FROM engine_verification').get().n,0);
});

test('storage: one statement for all rows; Mooloolah records name Nambour and are labelled approximate',async()=>{
 assert.match(INSERT_SQL,/json_each\(\?\)/);assert.equal((INSERT_SQL.match(/\?/g)||[]).length,1);
 const db=await seededDb('mooloolah','2026-12-01',3);
 const env={WEATHER_DB:db,ENGINE_MODE:'shadow'};
 await scoreEngine(env,{nowMs:Date.parse('2026-12-04T02:30:00Z'),areas:['mooloolah']});
 const r=db.raw.prepare("SELECT station FROM engine_verification WHERE area='mooloolah' LIMIT 1").get();
 assert.equal(r.station,'nambour');
 const s=await skillReport(env,{area:'mooloolah'},Date.parse('2026-12-04T02:30:00Z'));
 assert.equal(s.station.approximate,true);assert.match(s.station.note,/not a particular property/);
 assert.equal(s.version,undefined);assert.equal(s.score_version,SCORE_VERSION);
});

test('independence: the engine cannot reach the scoring modules, and scoring writes only its own table',()=>{
 const seen=new Set(),stack=['engine.js'];
 while(stack.length){const f=stack.pop();if(seen.has(f))continue;seen.add(f);
  const src=readFileSync(new URL('../'+f,import.meta.url),'utf8');
  const dir=f.includes('/')?f.slice(0,f.lastIndexOf('/')+1):'';
  for(const m of src.matchAll(/^import[^'"]*['"](\.{1,2}\/[^'"]+)['"]/gm)){ // resolve relative to the importing file
   const outp=[];for(const x of (dir+m[1]).split('/')){if(x==='.'||x==='')continue;if(x==='..')outp.pop();else outp.push(x);}stack.push(outp.join('/'));}}
 for(const b of ['engine-score.js','engine-skill.js','baseline.js','bomforecast.js','verify-pairs.js'])assert.ok(!seen.has(b),b+' reachable from engine.js');
 for(const f of ['engine-score.js','engine-skill.js']){
  const src=readFileSync(new URL('../'+f,import.meta.url),'utf8');
  for(const m of src.matchAll(/\b(INSERT|UPDATE|DELETE)\s+(OR\s+\w+\s+)?(INTO|FROM)?\s*(\w+)/g))assert.equal(m[4],'engine_verification',f+': '+m[0]);
 }
});
