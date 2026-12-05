// Stage 3B (0.19.2): same-day verification pairs, scheduled archive reliability, verification freshness.
// Each test names the defect it guards. Live figures quoted are from the production database on 5 Dec 2026.
import test from 'node:test';
import assert from 'node:assert/strict';
import { d1 } from './d1-sqlite.js';
import { migrate, verifyPoints, POINT_MODELS } from '../archive.js';
import { scoringWindow, verifyPointsV2, pointComparisonV2, finalisePointVerification, isFinal, MIN_WINDOW_HOURS, POINT_SCORE_VERSION, issueSlotOf } from '../point-verify.js';
import { retryPause, resilientJson, resetSlowHosts, markSlow, hostSlow } from '../resilience.js';
import { SCHEDULED_FETCH, RECOVERY_SLOTS, recordSevere, ensureSevereTables } from '../severe-history.js';
import { freshnessOf } from '../engine-skill.js';
import { accuracyReport, clearAccuracyMemo, REPORT_SCOPE } from '../accuracy.js';
import { utcOfAest } from '../verify-core.js';

const H=3600000,MODELS=Object.keys(POINT_MODELS);
const iso=ms=>new Date(ms).toISOString();
// Archived forecast rows exactly as forecast_points stores them: hourly, valid at the end of each hour,
// 33 hours from the issue run, one issue time per lead.
function points(day,lead,{drop=null,tempOf=(m,t)=>20+(t/H)%7*0.5+MODELS.indexOf(m)*0.2}={}){
 const issued=lead==='d0'?utcOfAest(day,'05:30')+38000:utcOfAest(day,'11:00')-24*H+38000;
 const rows=[];
 for(const m of MODELS)for(let t=utcOfAest(day)-6*H;t<=utcOfAest(day)+27*H;t+=H){
  if(drop&&drop(m,t))continue;
  rows.push({station:'toowoomba',model:m,target_day_aest:day,lead,valid_utc:iso(t),issued_utc:iso(issued),temp_c:tempOf(m,t),gust_kmh:30+(t/H)%5,rain_mm:0});
 }
 return rows;
}
// BOM station rows every 30 minutes (quality-checked, no flags).
function obs(day,{skip=null}={}){
 const rows=[];
 for(let t=utcOfAest(day)-3*H;t<=utcOfAest(day)+26*H;t+=30*60000){if(skip&&skip(t))continue;rows.push({time_utc:iso(t),temperature_c:20+(t/H)%7*0.5,gust_kmh:31+(t/H)%5,flags:[]});}
 return rows;
}
const DAY='2026-11-20';

// ---------- Priority 1: same-day pairs ----------
test('scoring window: the 05:30 same-day forecast is scored on 06:00–24:00 AEST (19 hours); next day on all 24',()=>{
 const d0=scoringWindow(DAY,utcOfAest(DAY,'05:30'));
 assert.equal(d0.hours.length,19);
 assert.equal(iso(d0.from_ms),'2026-11-19T20:00:00.000Z','06:00 AEST is 20:00 UTC the previous day');
 assert.equal(iso(d0.to_ms),'2026-11-20T14:00:00.000Z','24:00 AEST is 14:00 UTC');
 const d1=scoringWindow(DAY,utcOfAest(DAY,'11:00')-24*H);
 assert.equal(d1.hours.length,24);
 assert.equal(iso(d1.hours[0]),'2026-11-19T15:00:00.000Z','01:00 AEST, the first valid hour of the AEST day');
 // An issue exactly on the hour never scores that hour.
 assert.equal(scoringWindow(DAY,utcOfAest(DAY,'06:00')).hours.length,18);
});

test('defect (v1): every same-day temperature and gust day is "insufficient_pairs" at 19 of 24 hours; v2 scores it',()=>{
 const pts=points(DAY,'d0'),o=obs(DAY);
 const v1=verifyPoints(pts,o,DAY,Date.now()).filter(r=>r.variable!=='rainfall_day');
 assert.ok(v1.length===8&&v1.every(r=>r.status==='insufficient_pairs'&&r.n===19),'reproduces the live result: 17 of 17 days, all models, n=19');
 const v2=verifyPointsV2(pts,o,DAY);
 assert.equal(v2.length,8);
 for(const r of v2){
  assert.equal(r.status,'ok');assert.equal(r.expected_hours,19);assert.equal(r.common_hours,19);assert.equal(r.n,19);
  assert.equal(r.window_from_utc,'2026-11-19T20:00:00.000Z');assert.equal(r.score_version,POINT_SCORE_VERSION);
 }
});

test('v2 never scores an hour at or before the issue time, even when the archive holds it',()=>{
 // Forecast and observations exist for 01:00–05:00 AEST; a large error there must not reach the score.
 const pts=points(DAY,'d0',{tempOf:(m,t)=>t<=utcOfAest(DAY,'05:30')?99:20+(t/H)%7*0.5});
 const r=verifyPointsV2(pts,obs(DAY),DAY).find(x=>x.variable==='temperature');
 assert.equal(r.status,'ok');assert.equal(r.mae,0,'pre-issue hours excluded');
});

test('v2 next day is identical to v1 on complete days (same pairs, same errors)',()=>{
 const pts=points(DAY,'d1'),o=obs(DAY);
 const v1=verifyPoints(pts,o,DAY,Date.now()).filter(r=>r.variable!=='rainfall_day');
 const v2=verifyPointsV2(pts,o,DAY);
 for(const a of v1){const b=v2.find(x=>x.model===a.model&&x.variable===a.variable);
  assert.equal(b.status,'ok');assert.equal(a.status,'ok');assert.deepEqual([b.n,b.mae,b.bias,b.rmse],[a.n,a.mae,a.bias,a.rmse]);}
});

test('coverage is not lowered: one missing observation hour excludes the day for every model, with the reason',()=>{
 const gap=utcOfAest(DAY,'15:00');
 const v2=verifyPointsV2(points(DAY,'d0'),obs(DAY,{skip:t=>Math.abs(t-gap)<=15*60000}),DAY);
 assert.ok(v2.every(r=>r.status==='observations_incomplete'&&r.obs_hours===18&&r.expected_hours===19&&r.mae===null),'18 of 19 hours is not enough');
 assert.match(v2[0].reason,/18 of 19/);
});

test('missing forecast values are told apart from missing observations, and other models are compared on identical hours only',()=>{
 const gap=utcOfAest(DAY,'12:00');
 const v2=verifyPointsV2(points(DAY,'d0',{drop:(m,t)=>m==='dwd_icon_global'&&t===gap}),obs(DAY),DAY).filter(r=>r.variable==='temperature');
 const icon=v2.find(r=>r.model==='dwd_icon_global');
 assert.equal(icon.status,'forecast_incomplete');assert.equal(icon.forecast_hours,18);
 for(const r of v2.filter(x=>x.model!=='dwd_icon_global')){assert.equal(r.status,'common_sample_incomplete');assert.equal(r.matched_hours,19);assert.equal(r.common_hours,18);}
});

test('a forecast issued late in the day has too few hours and is not scored',()=>{
 const late=points(DAY,'d0').map(p=>({...p,issued_utc:iso(utcOfAest(DAY,'14:30'))}));
 const v2=verifyPointsV2(late,obs(DAY),DAY);
 assert.ok(v2.every(r=>r.status==='window_too_short'&&r.expected_hours<MIN_WINDOW_HOURS));
});

test('rows archived at two issue times in one lead: the later one bounds the window (no pre-issue hour for anyone)',()=>{
 const pts=points(DAY,'d0').map(p=>p.model==='ecmwf_ifs025'?{...p,issued_utc:iso(utcOfAest(DAY,'07:00')+38000)}:p);
 const r=verifyPointsV2(pts,obs(DAY),DAY)[0];
 assert.equal(r.expected_hours,17);assert.equal(r.window_from_utc,iso(utcOfAest(DAY,'08:00')));
});

test('model comparison v2: identical-sample days only; no ranking before 7 days; same-day note',()=>{
 const rows=[];
 for(let k=0;k<3;k++){const d='2026-11-'+String(20+k);rows.push(...verifyPointsV2([...points(d,'d0'),...points(d,'d1')],obs(d),d).map(r=>({...r,day_aest:d})));}
 const c=pointComparisonV2(rows);
 assert.equal(c['d0:temperature'].days_scored,3);assert.equal(c['d0:temperature'].ranking.status,'insufficient_evidence');
 assert.equal(c['d0:temperature'].expected_hours_per_day,19);assert.equal(c['d1:temperature'].expected_hours_per_day,24);
 assert.match(c['d0:temperature'].note,/not directly comparable/);
});

// ---------- Finalisation, immutability and version compatibility ----------
async function archiveDb(days){
 const db=d1();await migrate(db);
 for(const day of days){
  for(const lead of ['d0','d1'])for(const p of points(day,lead))
   db.raw.prepare('INSERT INTO forecast_points(station,model,target_day_aest,lead,valid_utc,issued_utc,temp_c,gust_kmh,rain_mm,source_kind) VALUES(?,?,?,?,?,?,?,?,?,?)').run(p.station,p.model,p.target_day_aest,p.lead,p.valid_utc,p.issued_utc,p.temp_c,p.gust_kmh,p.rain_mm,'deterministic');
  for(const o of obs(day))db.raw.prepare("INSERT OR IGNORE INTO obs_records(station,time_utc,temperature_c,gust_kmh,source,fetched_utc,flags) VALUES('toowoomba',?,?,?,'BOM',?,'[]')").run(o.time_utc,o.temperature_c,o.gust_kmh,o.time_utc);
 }
 return db;
}
test('finalisation: only final days are written; a normal 60-hour wait is not an error; records are immutable; reruns add nothing',async()=>{
 const days=['2026-11-20','2026-11-21','2026-11-22'];
 const db=await archiveDb(days);
 db.raw.prepare("INSERT INTO verification_days VALUES('toowoomba','2026-11-20','d0','ecmwf_ifs025','temperature','insufficient_pairs',19,19,1,0,1,NULL,NULL,'2026-11-21T01:30:00Z')").run();
 const now=utcOfAest('2026-11-24','12:30'); // 21 Nov is final (24 Nov 12:00); 22 Nov is not yet
 assert.equal(isFinal('2026-11-21',now),true);assert.equal(isFinal('2026-11-22',now),false);
 const r=await finalisePointVerification(db,{nowMs:now});
 assert.equal(r.status,'stored');assert.equal(r.days,2);assert.equal(r.records,2*2*4*2);
 const got=db.raw.prepare('SELECT day_aest,lead,status,COUNT(*) AS n FROM point_verification GROUP BY day_aest,lead,status').all();
 assert.deepEqual(got.map(x=>[x.day_aest,x.lead,x.status,x.n]),[['2026-11-20','d0','ok',8],['2026-11-20','d1','ok',8],['2026-11-21','d0','ok',8],['2026-11-21','d1','ok',8]]);
 assert.throws(()=>db.raw.prepare("UPDATE point_verification SET mae=0").run(),/immutable/);
 assert.throws(()=>db.raw.prepare("DELETE FROM point_verification").run(),/immutable/);
 assert.equal((await finalisePointVerification(db,{nowMs:now})).status,'up_to_date');
 assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM point_verification').get().n,32);
 const v1=db.raw.prepare("SELECT status,n FROM verification_days WHERE day_aest='2026-11-20'").get();
 assert.deepEqual([v1.status,v1.n],['insufficient_pairs',19],'version 1 rows are left exactly as they were');
});

test('accuracy report: says it covers Toowoomba only, and carries v2 beside v1',async()=>{
 const db=await archiveDb(['2026-11-20']);
 await finalisePointVerification(db,{nowMs:utcOfAest('2026-11-24','12:30')});
 clearAccuracyMemo();
 const r=await accuracyReport({WEATHER_DB:db},{nowMs:utcOfAest('2026-11-24','12:30')});
 assert.deepEqual(r.scope,REPORT_SCOPE);assert.match(r.scope.note,/not a measure of accuracy for Brisbane/);
 assert.ok(r.models,'version 1 comparison kept');
 assert.equal(r.models_v2.records,16);assert.equal(r.models_v2.comparison['d0:gust'].days_scored,1);
});

// ---------- Priority 2: scheduled archive requests ----------
test('backoff: live-request pauses are exactly as before; scheduled jobs honour Retry-After up to 20 s, with jitter',()=>{
 const old=(e,a)=>e.retryAfter&&Number.isFinite(Number(e.retryAfter))?Math.min(950,Math.max(100,Number(e.retryAfter)*1000)):Math.min(700,180+200*(a-1));
 for(const e of [{},{retryAfter:'0.05'},{retryAfter:'2'},{retryAfter:'oops'}])for(const a of [1,2,3,4])assert.equal(retryPause(e,a),old(e,a));
 assert.equal(retryPause({retryAfter:'7'},1,{maxPauseMs:20000}),7000);
 assert.equal(retryPause({retryAfter:'120'},1,{maxPauseMs:20000}),20000,'never waits without bound');
 assert.equal(retryPause({},1,{maxPauseMs:20000}),2000);assert.equal(retryPause({},2,{maxPauseMs:20000}),4000);
 const j=[0,1].map(x=>retryPause({},1,{maxPauseMs:20000,jitter:true,random:()=>x}));
 assert.deepEqual(j,[1500,2500]);
});

test('scheduled policy: a host the app found slow is still tried, and the archive never marks hosts slow for the app',async()=>{
 assert.equal(SCHEDULED_FETCH.skipIfSlow,false);assert.equal(SCHEDULED_FETCH.markSlowOnTimeout,false);
 assert.ok(SCHEDULED_FETCH.timeoutMs>=15000&&SCHEDULED_FETCH.retries===1);
 resetSlowHosts();
 const u='https://api.open-meteo.com/v1/forecast?models=dwd_icon_global';
 markSlow(u,Date.now(),'severe:dwd_icon_global');
 let calls=0;
 globalThis.fetch=async()=>{calls++;return calls===1?new Response('busy',{status:429,headers:{'retry-after':'0'}}):new Response('{"ok":1}',{status:200});};
 const r=await resilientJson(u,{...SCHEDULED_FETCH,slowKey:'severe:dwd_icon_global',maxPauseMs:1000});
 assert.equal(r.attempts,2,'a 429 is retried once');assert.equal(calls,2);
 resetSlowHosts();
 globalThis.fetch=async()=>Promise.reject(new DOMException('The operation was aborted due to timeout','TimeoutError'));
 await assert.rejects(resilientJson(u,{...SCHEDULED_FETCH,timeoutMs:5,maxPauseMs:1,slowKey:'severe:x'}));
 assert.equal(hostSlow(u,Date.now(),'severe:x'),false,'archive timeouts do not push the app onto fallbacks');
});

test('recovery attempt: does nothing (no requests) when the 11:00 record exists, and the slots avoid other jobs',async()=>{
 assert.deepEqual(RECOVERY_SLOTS,{d1:4,d0:42});
 const db=d1();
 const env={WEATHER_DB:db};
 await ensureSevereTables(db);
 db.raw.prepare("INSERT INTO severe_assessments(area,valid_day_aest,lead,issued_utc,valid_start_utc,valid_end_utc,status) VALUES('toowoomba','2026-12-01','d1','2026-11-30T01:00:38Z','2026-11-30T14:00:00Z','2026-12-01T14:00:00Z','partial')").run();
 let calls=0;globalThis.fetch=async()=>{calls++;return new Response('{}');};
 const r=await recordSevere(env,'d1',Date.parse('2026-11-30T02:00:00Z'),{attempt:'recovery',onlyIfMissing:true});
 assert.deepEqual(r.map(x=>x.status),['present']);assert.equal(calls,0,'no external requests on a normal day');
 const kept=db.raw.prepare("SELECT issued_utc,status FROM severe_assessments WHERE valid_day_aest='2026-12-01'").get();
 assert.deepEqual([kept.issued_utc,kept.status],['2026-11-30T01:00:38Z','partial'],'the first record stands');
});

// ---------- Priority 3: engine verification freshness ----------
test('freshness: a day inside the 60-hour finalisation is "awaiting", not a fault; a missing run and an overdue job are told apart',()=>{
 const now=utcOfAest('2026-12-05','08:09'); // the 5 Dec review
 const rows=['2026-11-28','2026-11-29','2026-11-30','2026-12-01'].map(d=>({day_aest:d,status:'complete',n:15}));
 const f=freshnessOf({nowMs:now,dayRows:rows,runDays:['2026-11-28','2026-11-29','2026-11-30','2026-12-01','2026-12-02','2026-12-03','2026-12-04']});
 assert.equal(f.latest_scored_day,'2026-12-01');assert.equal(f.faults,0);
 const by=Object.fromEntries(f.days.map(d=>[d.day,d.status]));
 assert.equal(by['2026-12-02'],'awaiting_normal_finalisation','final at 12:00 on 5 Dec, scored at 12:30');
 assert.equal(by['2026-12-04'],'awaiting_normal_finalisation');
 const later=utcOfAest('2026-12-05','16:00');
 const g=freshnessOf({nowMs:later,dayRows:rows,runDays:['2026-12-01']});
 assert.equal(g.days.find(d=>d.day==='2026-12-02').status,'missing_forecast_archive');
 const h=freshnessOf({nowMs:later,dayRows:rows,runDays:['2026-12-02']});
 assert.equal(h.days.find(d=>d.day==='2026-12-02').status,'overdue_check_scoring_job');assert.equal(h.faults,1);
});

// ---------- Methodology audit: forecast valid window ----------
import { buildCases } from '../accuracy.js';
test('defect: a same-day forecast is not timed against an event before its issue time (29 Nov 2026); next day still is',()=>{
 const a=lead=>({area:'toowoomba',valid_day_aest:'2026-11-29',lead,issued_utc:lead==='d0'?'2026-11-28T19:30:38.085Z':'2026-11-28T01:00:38.099Z',
  valid_start_utc:lead==='d0'?'2026-11-28T19:30:38.085Z':'2026-11-28T14:00:00.000Z',valid_end_utc:'2026-11-29T14:00:00.000Z',status:'ok',
  levels_json:'{"development":3,"organised":2}',peak_block_aest:'2026-11-29T12:00',models_json:'[]'});
 const out=[{day_aest:'2026-11-29',outcomes_json:'{}',first_measured_severe_utc:'2026-11-28T16:00:00.000Z'}];
 const [d0,d1]=buildCases([a('d0'),a('d1')],out,[]);
 assert.equal(d0.timing.status,'event_before_issue');assert.equal(d0.timing.signed_hours,null);assert.match(d0.outcome_window_note,/before this forecast was issued/);
 assert.equal(d1.timing.status,'scored');assert.equal(d1.timing.signed_hours,-10);assert.equal(d1.outcome_window_note,null);
});

test('recovery records keep their real issue time and are reported apart from the scheduled lead',()=>{
 const pts=[...points(DAY,'d0')].map(p=>({...p,issued_utc:iso(utcOfAest(DAY,'07:00')+30000)}));
 const v2=verifyPointsV2(pts,obs(DAY),DAY).map(r=>({...r,day_aest:DAY}));
 assert.equal(v2[0].expected_hours,17,'window from the real 07:00 issue');
 const sched=verifyPointsV2(points('2026-11-21','d0'),obs('2026-11-21'),'2026-11-21').map(r=>({...r,day_aest:'2026-11-21'}));
 const c=pointComparisonV2([...v2,...sched])['d0:temperature'];
 assert.equal(c.days_scored,1,'only the 05:30 day is in the comparison');
 assert.deepEqual(c.off_schedule_days.length,1);
 const cases=buildCases([{area:'toowoomba',valid_day_aest:DAY,lead:'d1',issued_utc:iso(utcOfAest(DAY,'12:00')-24*H),valid_start_utc:iso(utcOfAest(DAY)),valid_end_utc:iso(utcOfAest(DAY)+24*H),status:'ok',levels_json:'{}',models_json:'[]'}],[],[]);
 assert.equal(cases[0].issue_slot,'off_schedule');
});

// ---------- Owner-approved evidence import (migration 8) ----------
import CASE26 from '../cases/2026-11-25-26-toowoomba.js';
test('25–26 Nov evidence: seeded once with provenance; the about-5 mm report stays unconfirmed and apart from the measured 2.6 mm; it never becomes "no storm"',async()=>{
 const db=d1();await migrate(db);await migrate(db);
 const rows=db.raw.prepare("SELECT id,kind,verification,confidence,size_mm,details_json,source FROM local_reports WHERE day_aest='2026-11-26' ORDER BY id").all();
 assert.equal(rows.length,CASE26.reports.length);
 const by=Object.fromEntries(rows.map(r=>[r.id.replace('2026-11-26-',''),r]));
 assert.equal(by['third-party-5mm'].verification,'third_party_unconfirmed');assert.equal(by['third-party-5mm'].size_mm,null,'not stored as a measurement');
 assert.equal(JSON.parse(by['third-party-5mm'].details_json).confirmed,false);
 assert.equal(by['toowoomba-station-rain'].verification,'measured_bom');assert.equal(JSON.parse(by['toowoomba-station-rain'].details_json).rain_mm,2.6);
 assert.equal(by['no-thunder-seen'].verification,'eyewitness');assert.match(by['no-thunder-seen'].source,/eyewitness/);
 const { hazardOutcomes }=await import('../verify-core.js');
 const h=hazardOutcomes({day:'2026-11-26',stations:[],warnings:[],warningChecks:48,reports:rows.map(r=>({...r})),nowMs:Date.parse('2026-12-01T00:00:00Z')});
 assert.equal(h.outcomes.development.observed,null,'one location seeing no thunder is not proof of no storm');
});

// ---------- Stage 3C: Mooloolah / Nambour unscored records ----------
import { notScored } from '../engine-skill.js';
test('unscored engine records are classified by cause: storm without an observation source is a design limit, not a data failure',()=>{
 const rows=[
  ...Array.from({length:14},(_,k)=>({day_aest:'2026-11-'+(18+k),variable:'storm',lead:'prev_evening',status:'observation_unavailable',observed:{status:'no_observation_source'}})),
  {day_aest:'2026-11-23',variable:'rain',lead:'prev_morning',status:'observation_unavailable',observed:{status:'insufficient',reason:'no clean counter reading at 24:00 AEST'}},
  {day_aest:'2026-11-18',variable:'hourly_temp',lead:'h25_36',status:'observation_unavailable',observed:{status:'insufficient',matched_hours:5,expected_hours:24}},
  {day_aest:'2026-11-18',variable:'hourly_temp',lead:'h37_48',status:'no_forecast',observed:{}},
  {day_aest:'2026-11-20',variable:'tmax',lead:'prev_evening',status:'complete',observed:{}}];
 const n=notScored(rows);
 assert.equal(n.no_observation_source_by_design,14);assert.equal(n.station_measurement_missing,1);
 assert.equal(n.pre_0191_forecast_or_station_unrecorded,1);assert.equal(n.no_forecast,1);
});

// ---------- Stage 3C: regional preparation ----------
import { pointArchiveCost, weightedCalls, REGIONAL_LOCATIONS, regionalPoints } from '../regional.js';
test('regional cost: extra locations in one request are counted, not assumed free; capture stays off by default',async()=>{
 const c=pointArchiveCost();
 assert.equal(c.per_request_now,1.2);assert.equal(c.per_request_with_regional,8.4);
 assert.equal(c.added_per_day,14.4);assert.equal(c.active,false);
 assert.equal(weightedCalls({locations:7,fields:3,models:4,days:3}),8.4);
 assert.equal(REGIONAL_LOCATIONS.length,6);assert.ok(regionalPoints().every(p=>Number.isFinite(p.latitude)));
 const { captureForecastPoints }=await import('../archive.js');
 const db=d1();let url=null;
 globalThis.fetch=async(u)=>{if(String(u).includes('/v1/forecast'))url=new URL(String(u));return new Response(JSON.stringify({hourly:{time:[]}}));};
 await captureForecastPoints({WEATHER_DB:db},'d1',{nowMs:Date.parse('2026-12-05T01:00:00Z')});
 assert.equal(url.searchParams.get('latitude'),'-27.54','Toowoomba only while REGIONAL_POINTS is off');
});
