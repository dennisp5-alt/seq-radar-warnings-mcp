// Phase 7 verification: engine rules, D1 archive (real SQLite), the 16 Nov 2026 case and the report.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { d1 } from './d1-sqlite.js';
import { parseBomRows } from '../observations.js';
import { qualityFlags, thirdPartyFlags, rainfallDayOf, rainfallWindow, observedRainfallDay, rainIncrements, maxRainInHour, forecastRainfallDay,
 continuous, matchHourly, commonSample, rankModels, timingError, stationEvidence, hazardOutcomes, scoreSevere, diagnostics, evaluateCandidate,
 isCancellationOrFinal, CRITERIA, utcOfAest } from '../verify-core.js';
import { migrate, MIGRATIONS, obsRows, captureObservations, forecastRows, verifyPoints, computeVerification, storeAssessmentBlocks, VERIFY_STATIONS, ARCHIVE_STATIONS, AREA_STATIONS } from '../archive.js';
import { buildCases, severeScores, modelComparison, accuracyReport, accuracyDay, accuracyCase, clearAccuracyMemo } from '../accuracy.js';
import CASE from '../cases/2026-11-16-toowoomba.js';
import PROPOSALS, { CANDIDATES } from '../cases/proposals.js';
import { replayDay, baselineLevel } from '../cases/replay-engine.js';
import { HAZARDS } from '../severe-core.js';

const H=3600000;
const FEED_TIME=Date.parse('2026-11-16T08:21:00Z'); // BOM feed issued 18:21 AEST
const bom=s=>JSON.parse(readFileSync(new URL('./fixtures/cases/bom-2026-11-16-'+s+'.json',import.meta.url))).observations.data;
const stationRows=s=>obsRows({history:parseBomRows(bom(s),s)},FEED_TIME);
// Saved 16 Nov feeds exist for six stations; the others are treated as having no data (unknown, not zero).
const FIX=['toowoomba','wellcamp','oakey','warwick','gatton','dalby'];
const STATIONS=()=>VERIFY_STATIONS.map(s=>({station:s,label:s,rows:FIX.includes(s)?stationRows(s):[]}));
const fixtureFetch=async s=>FIX.includes(s)?({status:'ok',source:'fixture',history:parseBomRows(bom(s),s)}):({status:'unavailable_not_zero'});
const REPLAY=JSON.parse(readFileSync(new URL('./fixtures/cases/2026-11-16-replay.json',import.meta.url)));
// Warnings exactly as logged in production D1 on 15–16 Nov (detail trimmed).
const WARN16=[
 {kind:'bom_severe_thunderstorm_warning',observed_utc:'2026-11-16T02:32:21.000Z',detail:'[possible_regional] 16/12:32 EST Severe Thunderstorm Warning for parts of Darling Downs and Granite Belt'},
 {kind:'bom_severe_thunderstorm_warning',observed_utc:'2026-11-16T03:10:02.000Z',detail:'[town_named] 16/13:10 EST Severe Thunderstorm Warning - Southeast Queensland for parts of Southern Downs, Toowoomba'},
 {kind:'bom_severe_thunderstorm_warning',observed_utc:'2026-11-16T05:31:15.000Z',detail:'[town_named] 16/15:31 EST Severe Thunderstorm Warning - Southeast Queensland for parts of Ipswich, Toowoomba'}];
const CANCELLED15=[{kind:'bom_severe_thunderstorm_warning',observed_utc:'2026-11-15T12:32:30.000Z',detail:'15/22:32 EST Cancellation of Severe Thunderstorm Warning - Southeast Queensland for Western Downs and Toowoomba'}];

// ---------- Time, rainfall day and quality ----------
test('Brisbane time and the 9 am rainfall day: a 09:00 reading closes the previous day (as BOM reports it)',()=>{
 assert.equal(rainfallDayOf(Date.parse('2026-11-16T23:00:00Z')),'2026-11-16','09:00 AEST 17 Nov ends rainfall day 16 Nov');
 assert.equal(rainfallDayOf(Date.parse('2026-11-16T23:10:00Z')),'2026-11-17');
 assert.equal(rainfallDayOf(Date.parse('2026-11-16T22:59:00Z')),'2026-11-16');
 assert.equal(rainfallDayOf(Date.parse('2026-11-15T23:30:00Z')),'2026-11-16','09:30 AEST 16 Nov');
 const w=rainfallWindow('2026-11-16');
 assert.equal(w.from_utc,'2026-11-15T23:00:00.000Z');assert.equal(w.to_utc,'2026-11-16T23:00:00.000Z');
 // Real feed: the 09:00 reading still carries the closing total, the reset follows.
 const t=stationRows('toowoomba');
 assert.equal(t.find(r=>r.time_utc==='2026-11-15T23:00:00Z').rain_since_9am_mm,22.4);
 assert.equal(t.find(r=>r.time_utc==='2026-11-15T23:30:00Z').rain_since_9am_mm,0);
 assert.ok(t.every(r=>!r.flags.includes('rain_counter_decreased')),'resets are not flagged as faults');
});

test('rainfall days from the real feeds: closed days complete, today open and never scored',()=>{
 const t=stationRows('toowoomba');
 const d15=observedRainfallDay(t,'2026-11-15',FEED_TIME);
 assert.equal(d15.status,'complete');assert.equal(d15.total_mm,22.4);
 const d16=observedRainfallDay(t,'2026-11-16',FEED_TIME);
 assert.equal(d16.status,'open');assert.equal(d16.total_mm,null);assert.equal(d16.so_far_mm,11);
 assert.equal(observedRainfallDay(stationRows('oakey'),'2026-11-15',FEED_TIME).total_mm,45.8);
 assert.equal(observedRainfallDay([],'2026-11-10',FEED_TIME).status,'missing','no readings: unknown, not zero');
});

test('rainfall: incomplete end, counter faults, and no hourly rain across gaps or resets',()=>{
 const mk=(t,v)=>({time_utc:new Date(Date.parse(t)).toISOString(),rain_since_9am_mm:v});
 const day='2026-11-10',after=Date.parse('2026-11-12T00:00:00Z');
 const early=[mk('2026-11-10T00:00:00Z',0),mk('2026-11-10T20:00:00Z',5)]; // last reading 06:00 AEST, 3 h before close
 assert.equal(observedRainfallDay(early,day,after).status,'incomplete');
 const fault=[mk('2026-11-10T00:00:00Z',4),mk('2026-11-10T01:00:00Z',2),mk('2026-11-10T22:30:00Z',3)];
 assert.equal(observedRainfallDay(fault,day,after).status,'questionable');
 const gap=[mk('2026-11-10T00:00:00Z',0),mk('2026-11-10T02:00:00Z',8)];
 assert.deepEqual(rainIncrements(gap),[],'2-hour gap: no interval rain derived');
 const reset=[mk('2026-11-10T22:30:00Z',20),mk('2026-11-10T23:00:00Z',22),mk('2026-11-10T23:30:00Z',0.4)];
 assert.deepEqual(rainIncrements(reset).map(x=>x.mm),[2],'nothing derived across the 9 am reset');
 assert.equal(maxRainInHour(stationRows('toowoomba').filter(r=>r.time_utc>'2026-11-15T23:00')).mm,11);
 assert.equal(maxRainInHour(stationRows('gatton').filter(r=>r.time_utc>'2026-11-15T23:00')).mm,14.8);
});

test('quality flags: implausible values flagged and excluded, never corrected',()=>{
 assert.deepEqual(qualityFlags({time_utc:'2026-11-16T05:00:00Z',temperature_c:61,dew_point_c:15,gust_kmh:300,wind_kmh:10,relative_humidity_percent:120,pressure_msl_hpa:850}),
  ['temperature_implausible','gust_implausible','humidity_implausible','pressure_implausible']);
 assert.deepEqual(qualityFlags({time_utc:'x',temperature_c:15,dew_point_c:18}),['dew_point_above_temperature']);
 const w=CASE.reports.find(r=>r.kind==='station_reading');
 assert.deepEqual(thirdPartyFlags({time_utc:w.time_utc,...w.details}),['soil_temperature_implausible'],'WeatherMation soil −20 °C flagged; its pressure is station-level and plausible');
 const stale=obsRows({history:[{time_utc:'2026-11-16T05:00:00Z',temperature_c:20}]},Date.parse('2026-11-16T07:00:00Z'));
 assert.deepEqual(stale[0].flags,['stale_when_fetched']);
 const pairs=matchHourly([{valid_utc:'2026-11-16T05:00:00.000Z',t:20}],[{time_utc:'2026-11-16T05:00:00Z',temperature_c:61,flags:['temperature_implausible']}],'t','temperature_c');
 assert.equal(pairs.length,0,'flagged observation not used');
});

// ---------- Matching and continuous scores ----------
test('same-hour matching: forecasts issued after the valid time are never paired',()=>{
 const f=[{valid_utc:'2026-11-16T04:00:00.000Z',t:25},{valid_utc:'2026-11-16T05:00:00.000Z',t:24},{valid_utc:'2026-11-16T06:00:00.000Z',t:20}];
 const o=[{time_utc:'2026-11-16T04:00:00Z',temperature_c:26},{time_utc:'2026-11-16T05:08:00Z',temperature_c:22},{time_utc:'2026-11-16T06:20:00Z',temperature_c:18}];
 const p=matchHourly(f,o,'t','temperature_c',{issuedMs:Date.parse('2026-11-16T04:30:00Z')});
 assert.deepEqual(p.map(x=>x.valid_utc),['2026-11-16T05:00:00.000Z'],'04:00 issued too late; 06:00 has no reading within 10 min');
});
test('continuous scores: MAE, bias and RMSE, withheld below the minimum sample',()=>{
 const s=continuous([{forecast:2,observed:1},{forecast:0,observed:1},{forecast:3,observed:1}],3);
 assert.equal(s.mae,1.33);assert.equal(s.bias,0.67);assert.equal(s.rmse,1.41);assert.equal(s.status,'ok');
 assert.equal(continuous([{forecast:1,observed:0}]).status,'insufficient_pairs');
 assert.equal(continuous([{forecast:null,observed:0}]).n,0);
});
test('model comparison uses identical samples, and ranking needs enough common days',()=>{
 const c=commonSample({a:[{valid_utc:'1'},{valid_utc:'2'},{valid_utc:'3'}],b:[{valid_utc:'2'},{valid_utc:'3'}],c:[{valid_utc:'3'},{valid_utc:'2'},{valid_utc:'9'}]});
 assert.deepEqual(c.hours,['2','3']);assert.ok(Object.values(c.by_model).every(x=>x.length===2));
 const day=(m1,m2)=>({common:true,stats:{x:{mae:m1},y:{mae:m2}}});
 assert.equal(rankModels([day(1,2),day(1,2)]).status,'insufficient_evidence');
 const r=rankModels(Array.from({length:7},()=>day(1,2)));
 assert.equal(r.status,'provisional');assert.equal(r.ranking[0].model,'x');
});

// ---------- Timing ----------
test('timing: measured events scored against the forecast period; approximate times are not',()=>{
 const p={from_ms:Date.parse('2026-11-16T06:00:00+10:00'),to_ms:Date.parse('2026-11-16T12:00:00+10:00')};
 const t=timingError(p,{time_ms:Date.parse('2026-11-16T05:52:00Z'),precision:'measured'});
 assert.equal(t.status,'scored');assert.equal(t.signed_hours,3.9);assert.equal(t.inside_period,false);
 assert.equal(timingError(p,{time_ms:Date.parse('2026-11-16T00:30:00Z'),precision:'measured'}).signed_hours,0);
 assert.equal(timingError(p,{time_ms:Date.parse('2026-11-15T19:00:00Z'),precision:'measured'}).signed_hours,-1);
 assert.equal(timingError(p,{time_ms:Date.parse('2026-11-16T05:00:00Z'),precision:'approximate'}).status,'approximate_not_scored');
 assert.equal(timingError(p,null).status,'no_event_time');
});

// ---------- Outcomes: warnings and observations kept apart ----------
test('16 Nov from the real feeds: measured 91 km/h at Wellcamp, convective signatures, warnings separate',()=>{
 const ev=stationEvidence(STATIONS(),'2026-11-16');
 const w=ev.find(s=>s.station==='wellcamp');
 assert.deepEqual(w.max_gust,{kmh:91,time_utc:'2026-11-16T05:52:00Z'});
 assert.equal(w.convective_signature_utc,'2026-11-16T05:56:00Z');
 assert.equal(ev.find(s=>s.station==='toowoomba').convective_signature_utc,'2026-11-16T06:05:00Z');
 const h=hazardOutcomes({day:'2026-11-16',stations:STATIONS(),warnings:WARN16,warningChecks:37,reports:CASE.reports,nowMs:Date.parse('2026-11-17T02:00:00Z')});
 const o=h.outcomes;
 assert.equal(o.wind.observed,true);assert.match(o.wind.basis[0],/wellcamp gust 91 km\/h \(measured\)/);
 assert.equal(o.hail.observed,true);assert.match(o.hail.basis[0],/40 mm hail \(eyewitness, moderate confidence\)/);
 assert.equal(o.development.observed,true);assert.equal(o.organised.observed,true);
 assert.equal(o.rain.observed,null,'feeds end at 18:00, so station coverage is short: heavy rain stays unknown');
 assert.equal(o.organised.warned,true);assert.equal(h.warnings.severe_local,2,'possible-regional warning not counted as local');
 assert.equal(h.first_measured_severe_utc,'2026-11-16T05:52:00Z');
 assert.ok(!o.rain.basis.some(b=>/runoff/.test(b)),'reported runoff is not a measurement');
});
test('a warning without confirmed severe weather stays a warning; observed is judged separately',()=>{
 const quietRows=st=>Array.from({length:48},(_,k)=>({time_utc:new Date(utcOfAest('2026-11-20')+k*1800000).toISOString(),temperature_c:22,gust_kmh:20,rain_since_9am_mm:0,flags:[]}));
 const st=['a','b','c'].map(s=>({station:s,label:s,rows:quietRows(s)}));
 const h=hazardOutcomes({day:'2026-11-20',stations:st,warnings:WARN16.map(w=>({...w})),warningChecks:48,reports:[],nowMs:Date.parse('2026-11-22T00:00:00Z')});
 assert.equal(h.outcomes.organised.warned,true);
 assert.equal(h.outcomes.wind.observed,false);
 assert.equal(h.outcomes.hail.observed,null,'warned day without reports: hail unknown, not "no hail"');
 assert.equal(h.outcomes.organised.observed,null);
});
test('a hail report counts even when no BOM station detects anything',()=>{
 const st=['a','b'].map(s=>({station:s,label:s,rows:Array.from({length:48},(_,k)=>({time_utc:new Date(utcOfAest('2026-11-21')+k*1800000).toISOString(),temperature_c:22,gust_kmh:20,rain_since_9am_mm:0,flags:[]}))}));
 const h=hazardOutcomes({day:'2026-11-21',stations:st,warnings:[],warningChecks:48,nowMs:Date.parse('2026-11-23T00:00:00Z'),
  reports:[{kind:'hail',size_mm:25,verification:'eyewitness',confidence:'high'}]});
 assert.equal(h.outcomes.hail.observed,true);assert.equal(h.outcomes.wind.observed,false);assert.equal(h.outcomes.organised.observed,true);
 const small=hazardOutcomes({day:'2026-11-21',stations:st,warnings:[],warningChecks:48,nowMs:Date.parse('2026-11-23T00:00:00Z'),reports:[{kind:'hail',size_mm:10,verification:'eyewitness',confidence:'high'}]});
 assert.equal(small.outcomes.hail.observed,null,'small hail: not large hail, and not proof of no large hail');
 assert.equal(small.outcomes.development.observed,true,'any hail shows a thunderstorm');
});
test('a quiet day is a correct negative only with full coverage, no warnings and no reports',()=>{
 const st=n=>['a','b','c'].map(s=>({station:s,label:s,rows:Array.from({length:n},(_,k)=>({time_utc:new Date(utcOfAest('2026-11-22')+k*1800000).toISOString(),temperature_c:24,gust_kmh:25,rain_since_9am_mm:0,flags:[]}))}));
 const ok=hazardOutcomes({day:'2026-11-22',stations:st(48),warnings:[],warningChecks:48,reports:[],nowMs:Date.parse('2026-11-24T00:00:00Z')});
 for(const k of ['development','organised','hail','wind','rain'])assert.equal(ok.outcomes[k].observed,false,k);
 const thin=hazardOutcomes({day:'2026-11-22',stations:st(10),warnings:[],warningChecks:48,reports:[],nowMs:Date.parse('2026-11-24T00:00:00Z')});
 for(const k of ['development','organised','hail','wind','rain'])assert.equal(thin.outcomes[k].observed,null,'missing readings: '+k+' unknown');
 const few=hazardOutcomes({day:'2026-11-22',stations:st(48),warnings:[],warningChecks:3,reports:[],nowMs:Date.parse('2026-11-24T00:00:00Z')});
 assert.equal(few.outcomes.organised.warned,null,'too few warning-feed checks: warned unknown');
 assert.equal(hazardOutcomes({day:'2026-11-22',stations:st(48),nowMs:Date.parse('2026-11-22T10:00:00Z')}).status,'day_not_finished');
});
test('cancellation and final notices are not warnings',()=>{
 assert.equal(isCancellationOrFinal(CANCELLED15[0].detail),true);
 assert.equal(isCancellationOrFinal('Final Flood Warning for the Upper Condamine'),true);
 assert.equal(isCancellationOrFinal(WARN16[1].detail),false);
 const h=hazardOutcomes({day:'2026-11-15',stations:[],warnings:CANCELLED15,warningChecks:30,reports:[],nowMs:Date.parse('2026-11-17T00:00:00Z')});
 assert.equal(h.outcomes.organised.warned,false);assert.equal(h.warnings.cancellations_excluded,1);
});

// ---------- Scores ----------
test('severe scores read insufficient evidence until enough cases, with no percentages shown',()=>{
 const one=[{levels:{organised:2},outcomes:{organised:{observed:true}}}];
 const s=scoreSevere(one,'organised');
 assert.equal(s.status,'insufficient_evidence');assert.equal(s.hits,1);assert.equal(s.pod,null);assert.equal(s.csi,null);
 const many=[...Array(25)].map(()=>({levels:{organised:0},outcomes:{organised:{observed:false}}})).concat(
  [...Array(4)].map(()=>({levels:{organised:2},outcomes:{organised:{observed:true}}})),[...Array(2)].map(()=>({levels:{organised:0},outcomes:{organised:{observed:true}}})),
  [{levels:{organised:3},outcomes:{organised:{observed:false}}}]);
 const p=scoreSevere(many,'organised');
 assert.equal(p.status,'provisional');assert.equal(p.cases,32);assert.equal(p.pod,0.667);assert.equal(p.far,0.2);assert.equal(p.csi,0.571);assert.equal(p.bias,0.833);
 const unknown=scoreSevere([{levels:{hail:0},outcomes:{hail:{observed:null}}}],'hail');
 assert.equal(unknown.cases,0);assert.equal(unknown.skipped,1,'unknown outcomes are skipped, not counted as correct negatives');
});

// ---------- 16 Nov case: replay and proposals ----------
test('replay on the archived runs reproduces the archived 05:30 forecast exactly, block by block',()=>{
 const daily=Object.fromEntries(HAZARDS.map(h=>[h,replayDay(REPLAY,h,baselineLevel(h)).day]));
 assert.deepEqual(daily,CASE.archived_forecast.levels);
 const b=replayDay(REPLAY,'organised',baselineLevel('organised')).blocks;
 assert.equal(b['2026-11-16T06:00'],2);assert.equal(b['2026-11-16T12:00'],2,'afternoon tied with morning: the archived 06:00 peak was a tie-break');
});
test('proposal: freezing-level-aware hail turns the 16 Nov miss into a hit, but is not adopted on one case',()=>{
 const c=CANDIDATES.hail_fzl_aware;
 assert.equal(replayDay(REPLAY,'hail',baselineLevel('hail')).day,0);
 assert.equal(replayDay(REPLAY,'hail',c.level).day,2);
 const s=PROPOSALS.summary.candidates[0];
 assert.deepEqual([s.baseline_hail_class['2026-11-16'],s.candidate_hail_class['2026-11-16']],[0,2],'stored summary matches the recomputation');
 const ev=evaluateCandidate([{id:'2026-11-16',observed:{hail:true}}],'hail',baselineLevel('hail'),c.level,{combine:(cs,fn)=>replayDay(REPLAY,'hail',fn).day});
 assert.equal(ev.baseline.scores.misses,1);assert.equal(ev.candidate.scores.hits,1);
 assert.equal(ev.evidence,'insufficient_evidence');assert.equal(ev.adopt,false);
 assert.deepEqual(PROPOSALS.summary.adopted,[]);
});
test('the case keeps provenance: eyewitness, third-party station, measured and warnings are distinct',()=>{
 const kinds=new Set(CASE.reports.map(r=>r.verification));
 assert.deepEqual([...kinds].sort(),['eyewitness','third_party_station']);
 assert.ok(CASE.reports.filter(r=>r.verification==='eyewitness').every(r=>r.time_utc===null&&r.time_precision==='unknown'),'eyewitness times are not invented');
 assert.ok(CASE.not_scored.some(x=>/storm-environment map/.test(x)),'Phase 6 map not scored retrospectively');
 assert.ok(CASE.assessment.some(a=>a.hazard==='hail'&&/miss/.test(a.result)));
 assert.ok(CASE.assessment.some(a=>a.hazard==='wind'&&/hit/.test(a.result)),'genuine successes are recorded as well as weaknesses');
});

// ---------- D1 archive (real SQLite) ----------
async function legacyDb(){
 const db=d1();
 // Existing production tables with a record, as they are before Phase 7.
 db.raw.exec("CREATE TABLE severe_assessments (area TEXT NOT NULL, valid_day_aest TEXT NOT NULL, lead TEXT NOT NULL, issued_utc TEXT NOT NULL, valid_start_utc TEXT NOT NULL, valid_end_utc TEXT NOT NULL, status TEXT NOT NULL, levels_json TEXT, peak_block_aest TEXT, confidence TEXT, models_json TEXT, evidence_json TEXT, baseline_app INTEGER, baseline_bom INTEGER, missing_json TEXT, PRIMARY KEY(area,valid_day_aest,lead))");
 db.raw.exec("CREATE TABLE severe_events (area TEXT NOT NULL, day_aest TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL, observed_utc TEXT, detail TEXT, logged_utc TEXT NOT NULL, PRIMARY KEY(area,day_aest,kind,ref))");
 db.raw.exec("CREATE TABLE severe_warning_checks (area TEXT NOT NULL, day_aest TEXT NOT NULL, checks INTEGER NOT NULL DEFAULT 0, failures INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(area,day_aest))");
 const models=JSON.stringify(Object.entries(CASE.archived_forecast.runs).map(([model,run])=>({model,status:'ok',source_kind:'deterministic',run_init_utc:run.replace('Z',':00.000Z'),stale:false,reason:null})));
 db.raw.prepare('INSERT INTO severe_assessments VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run('toowoomba','2026-11-16','d0','2026-11-15T19:30:32.278Z','2026-11-15T19:30:32.278Z','2026-11-16T14:00:00.000Z','ok',
  JSON.stringify(CASE.archived_forecast.levels),'2026-11-16T06:00','Moderate',models,'[]',1,1,'[]');
 for(const w of WARN16)db.raw.prepare('INSERT INTO severe_events VALUES(?,?,?,?,?,?,?)').run('toowoomba','2026-11-16',w.kind,w.detail.slice(0,60),w.observed_utc,w.detail,w.observed_utc);
 db.raw.prepare('INSERT INTO severe_warning_checks VALUES(?,?,?,?)').run('toowoomba','2026-11-16',37,0);
 return db;
}
test('migrations: versioned, idempotent, additive; existing records untouched; case reports seeded once',async()=>{
 const db=await legacyDb();
 const before=db.raw.prepare('SELECT * FROM severe_assessments').all();
 const m1=await migrate(db);assert.deepEqual(m1.applied,MIGRATIONS.map(m=>m.version));
 const m2=await migrate(db);assert.deepEqual(m2.applied,[]);assert.equal(m2.current,14);
 assert.deepEqual(db.raw.prepare('SELECT * FROM severe_assessments').all(),before,'existing forecast record unchanged');
 assert.equal(db.raw.prepare("SELECT COUNT(*) AS n FROM local_reports WHERE day_aest='2026-11-16'").get().n,CASE.reports.length);
 assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM schema_migrations').get().n,14);
});
test('scheduled observation capture is idempotent; forecast blocks are insert-once',async()=>{
 const db=await legacyDb();const env={WEATHER_DB:db};
 const fetchStation=fixtureFetch;
 const a=await captureObservations(env,{nowMs:FEED_TIME,fetchStation});
 const n1=db.raw.prepare('SELECT COUNT(*) AS n FROM obs_records').get().n;
 await captureObservations(env,{nowMs:FEED_TIME,fetchStation});
 assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM obs_records').get().n,n1,'second run adds nothing');
 assert.equal(a.length,ARCHIVE_STATIONS.length);
 assert.deepEqual(a.filter(x=>x.status==='stored').map(x=>x.station).sort(),[...FIX].sort());
 assert.ok(a.filter(x=>!FIX.includes(x.station)).every(x=>x.status==='unavailable_not_zero'),'stations without data are reported, not stored as zeros');
 const assessment={area:'toowoomba',timing:{blocks:[{block_start_aest:'2026-11-17T12:00',levels:{organised:1}}]}};
 await storeAssessmentBlocks(db,assessment,'2026-11-17','d1',Date.parse('2026-11-16T01:00:00Z'));
 await storeAssessmentBlocks(db,{...assessment,timing:{blocks:[{block_start_aest:'2026-11-17T12:00',levels:{organised:3}}]}},'2026-11-17','d1',Date.parse('2026-11-16T02:00:00Z'));
 assert.equal(JSON.parse(db.raw.prepare('SELECT levels_json FROM assessment_blocks').get().levels_json).organised,1,'first pre-event record stands');
});
test('forecast points: valid window, lead hours, missing models give no rows (not zeros)',()=>{
 const t0=Date.parse('2026-11-16T14:00:00Z')/1000;const time=Array.from({length:40},(_,k)=>t0+k*3600);
 const data={latitude:-27.5,longitude:151.9,elevation:690,hourly:{time,temperature_2m_ecmwf_ifs025:time.map(()=>20),wind_gusts_10m_ecmwf_ifs025:time.map(()=>30),precipitation_ecmwf_ifs025:time.map(()=>0.1),
  temperature_2m_ncep_gfs_seamless:time.map(()=>null),precipitation_ncep_gfs_seamless:time.map(()=>null)}};
 const rows=forecastRows(data,{target:'2026-11-17',lead:'d1',issuedMs:Date.parse('2026-11-16T01:00:00Z'),runs:[{run_init_utc:'2026-11-16T00:00:00.000Z'}]});
 assert.equal(rows.length,33,'00:00 AEST to 09:00 next day');assert.ok(rows.every(r=>r.model==='ecmwf_ifs025'));
 assert.equal(rows[0].valid_utc,'2026-11-16T15:00:00.000Z');assert.equal(rows[0].lead_hours,15);
 assert.equal(forecastRainfallDay(rows,'2026-11-17').total_mm,2.4);
 assert.equal(forecastRainfallDay(rows.slice(0,20),'2026-11-17').status,'incomplete');
});
test('rainfall-day scores: forecasts issued after 9 am are not scored for that day; open days are pending',()=>{
 const mk=(issued,model)=>Array.from({length:33},(_,k)=>({model,lead:'d0',issued_utc:issued,valid_utc:new Date(utcOfAest('2026-11-16')+(k+1)*H).toISOString(),rain_mm:0.5,temp_c:20,gust_kmh:20}));
 const obs=stationRows('toowoomba');
 const late=verifyPoints(mk('2026-11-16T01:00:00.000Z','ecmwf_ifs025'),obs,'2026-11-16',FEED_TIME).find(r=>r.variable==='rainfall_day');
 assert.equal(late.status,'issued_after_rainfall_day_began');
 const early=verifyPoints(mk('2026-11-15T19:30:00.000Z','ecmwf_ifs025'),obs,'2026-11-16',FEED_TIME).find(r=>r.variable==='rainfall_day');
 assert.equal(early.status,'observation_open','16 Nov rainfall day still open at 18:21');
 const closed=verifyPoints(mk('2026-11-14T19:30:00.000Z','ecmwf_ifs025').map(r=>({...r,valid_utc:new Date(Date.parse(r.valid_utc)-24*H).toISOString()})),obs,'2026-11-15',FEED_TIME).find(r=>r.variable==='rainfall_day');
 assert.equal(closed.status,'ok');assert.equal(closed.observed_total,22.4);assert.equal(closed.forecast_total,12);assert.equal(closed.bias,-10.4);
});
test('end to end on SQLite: outcomes stored separately; re-running changes nothing; report and day view',async()=>{
 const db=await legacyDb();const env={WEATHER_DB:db};
 await captureObservations(env,{nowMs:FEED_TIME,fetchStation:fixtureFetch});
 const now=Date.parse('2026-11-17T01:30:00Z');
 const r1=await computeVerification(env,{day:'2026-11-16',nowMs:now});
 await computeVerification(env,{day:'2026-11-16',nowMs:now});
 assert.equal(r1.outcomes,'ok');
 assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM hazard_outcomes').get().n,1);
 const rep=await accuracyReport(env,{nowMs:now,days:30});
 assert.equal(rep.status,'ok');
 const c=rep.review[0];
 assert.equal(c.day,'2026-11-16');assert.equal(c.outcomes.hail.observed,true);assert.equal(c.outcomes.wind.observed,true);
 assert.equal(c.timing.status,'scored');assert.equal(c.timing.signed_hours,3.9);
 assert.equal(rep.severe.d0.hazards.hail.observed.misses,1);assert.equal(rep.severe.d0.hazards.wind.observed.hits,1);
 assert.equal(rep.severe.d0.hazards.hail.observed.status,'insufficient_evidence');assert.equal(rep.severe.d0.hazards.hail.observed.pod,null);
 assert.ok(rep.diagnostics.find(d=>d.id==='hail_underestimated').count===1);
 assert.equal(rep.diagnostics.find(d=>d.id==='hail_underestimated').status,'seen_too_few_times');
 assert.ok(Object.values(rep.models).every(m=>m.ranking.status==='insufficient_evidence'));
 const day=await accuracyDay(env,{date:'2026-11-16'});
 assert.equal(day.forecast.assessments[0].issued_before_valid,true);
 assert.deepEqual(day.forecast.assessments[0].levels,CASE.archived_forecast.levels,'the original forecast, not a recomputation');
 assert.equal(day.observed.warnings.length,3);assert.equal(day.case_study,CASE.id);
 const cs=await accuracyCase(env,{id:CASE.id});
 assert.equal(cs.status,'ok');assert.equal(cs.live_archive.outcomes.hail.observed,true);
});
test('a brand-new database: the report, day view and case all work and say there are no records yet',async()=>{
 const env={WEATHER_DB:d1()};
 const r=await accuracyReport(env,{nowMs:Date.parse('2026-11-17T01:30:00Z')});
 assert.equal(r.status,'no_records_yet');assert.equal(r.at_a_glance.archived_forecasts,0);
 const day=await accuracyDay(env,{date:'2026-11-16'});
 assert.equal(day.status,'ok','the seeded 16 Nov reports are there');assert.equal(day.forecast.assessments.length,0);assert.equal(day.observed.reports.length,CASE.reports.length);
 assert.equal((await accuracyDay(env,{date:'2026-11-10'})).status,'no_records');
 assert.equal((await accuracyCase(env,{id:CASE.id})).status,'ok');
 const v=await computeVerification(env,{day:'2026-11-16',nowMs:Date.parse('2026-11-17T01:30:00Z')});
 assert.equal(v.status,'computed');
});
test('stations: 17 archived (Nambour from Stage 2), 8 count for Toowoomba; a moved portable station is excluded',async()=>{
 assert.equal(ARCHIVE_STATIONS.length,17);assert.equal(new Set(ARCHIVE_STATIONS).size,17);
 assert.deepEqual(AREA_STATIONS.toowoomba,VERIFY_STATIONS);
 assert.ok(['anduramba','amberley'].every(s=>VERIFY_STATIONS.includes(s)));
 assert.ok(['brisbanecity','beaudesert','applethorpe','kingaroy'].every(s=>!VERIFY_STATIONS.includes(s)),'distant stations never count for Toowoomba');
 const db=d1();const env={WEATHER_DB:db};
 const rows=[{time_utc:'2026-11-16T05:00:00Z',temperature_c:25,gust_kmh:95,rain_since_9am_mm:1}];
 const r=await captureObservations(env,{nowMs:FEED_TIME,fetchStation:async s=>s==='anduramba'?{status:'ok',source:'x',history:rows,feed_location:{latitude:-23.4,longitude:150.5}}:
  s==='toowoomba'?{status:'ok',source:'x',history:rows,feed_location:{latitude:-27.5,longitude:151.9}}:{status:'unavailable_not_zero'}});
 assert.equal(r.find(x=>x.station==='anduramba').status,'stored_flagged_moved');
 assert.equal(r.find(x=>x.station==='toowoomba').status,'stored','0.1° feed rounding is not a move');
 const stored=db.raw.prepare("SELECT station,flags FROM obs_records").all();
 assert.ok(JSON.parse(stored.find(x=>x.station==='anduramba').flags).includes('station_moved'));
 const ev=stationEvidence([{station:'anduramba',label:'a',rows:[{...rows[0],flags:['station_moved']}]}],'2026-11-16');
 assert.equal(ev[0].max_gust,null,'readings from a moved station are not used');
});
test('the report reads a small daily coverage summary, not every stored reading',async()=>{
 const db=await legacyDb();const env={WEATHER_DB:db};
 await captureObservations(env,{nowMs:FEED_TIME,fetchStation:fixtureFetch});
 const now=Date.parse('2026-11-17T01:30:00Z');
 await computeVerification(env,{day:'2026-11-16',nowMs:now});
 const sd=db.raw.prepare("SELECT * FROM station_days WHERE day_aest='2026-11-16'").all();
 assert.equal(sd.length,ARCHIVE_STATIONS.length,'one summary row per archived station');
 assert.equal(sd.find(x=>x.station==='toowoomba').readings,61);assert.equal(sd.find(x=>x.station==='anduramba').readings,0);
 const src=readFileSync(new URL('../accuracy.js',import.meta.url),'utf8');
 assert.doesNotMatch(src,/FROM obs_records/,'the report never scans raw readings');
 const rep=await accuracyReport(env,{nowMs:now+1,days:30});
 const tw=rep.evidence_quality.stations.find(s=>s.station==='toowoomba');
 assert.equal(tw.in_area,true);assert.equal(tw.readings,61);assert.equal(tw.days,1);
 assert.equal(rep.evidence_quality.stations.find(s=>s.station==='applethorpe').in_area,false);
 assert.equal(rep.evidence_quality.area_stations,8);
});
test('a record issued after its valid period began is shown but never scored',()=>{
 const cases=buildCases([{valid_day_aest:'2026-11-18',lead:'d0',issued_utc:'2026-11-18T03:00:00Z',valid_start_utc:'2026-11-17T20:00:00Z',valid_end_utc:'2026-11-18T14:00:00Z',status:'ok',levels_json:'{"organised":2}',models_json:'[]'}],
  [{day_aest:'2026-11-18',outcomes_json:JSON.stringify({organised:{observed:true}})}],[]);
 assert.equal(cases[0].issued_before_valid,false);
 assert.equal(severeScores(cases).d0.hazards.organised.observed.cases,0);
});
test('model comparison reports per lead and withholds rankings without identical-sample days',()=>{
 const row=(d,m,i)=>({day_aest:d,lead:'d1',model:m,variable:'temperature',status:'ok',n:24,mae:1+i,bias:0,rmse:1+i});
 const rows=['ecmwf_ifs025','ncep_gfs_seamless','dwd_icon_global','ukmo_global_deterministic_10km'].map((m,i)=>row('2026-11-17',m,i));
 // A day archived before UKMO was added is reported, but is not an identical-sample day.
 rows.push(...['ecmwf_ifs025','ncep_gfs_seamless','dwd_icon_global'].map((m,i)=>row('2026-11-16',m,i)));
 const mc=modelComparison(rows);
 assert.equal(mc['d1:temperature'].models.ecmwf_ifs025.mae,1);assert.equal(mc['d1:temperature'].common_days,1);
 assert.equal(mc['d1:temperature'].models.ukmo_global_deterministic_10km.mae,4);
 assert.equal(mc['d1:temperature'].ranking.status,'insufficient_evidence');assert.equal(mc['d0:temperature'].days,0);
});
test('no public write path: the report modules only read, and reports come from reviewed files',()=>{
 const src=readFileSync(new URL('../accuracy.js',import.meta.url),'utf8');
 assert.doesNotMatch(src,/INSERT|UPDATE|DELETE/,'accuracy.js is read-only');
 const idx=readFileSync(new URL('../index.js',import.meta.url),'utf8');
 assert.doesNotMatch(idx,/request\.method===['"]POST['"][^\n]*accuracy/);
});
