// Stage 3C: storm outcomes version 2 (forecast window). Scenarios follow the archived 29 Nov and 3 Dec 2026 days.
import test from 'node:test';
import assert from 'node:assert/strict';
import { d1 } from './d1-sqlite.js';
import { windowedOutcomes, scoresV2, differences, finaliseOutcomesV2, LOCAL_RELEVANCE, POSSIBLE_RELEVANCE, OUTCOME_VERSION } from '../outcome-v2.js';
import * as LW from '../localwarnings.js';
import { migrate, VERIFY_STATIONS } from '../archive.js';
import { ensureSevereTables } from '../severe-history.js';
import { utcOfAest } from '../verify-core.js';

const H=3600000,iso=ms=>new Date(ms).toISOString();
const DAY='2026-11-29';
const A={d0:{lead:'d0',issued_utc:'2026-11-28T19:30:38.085Z',valid_start_utc:'2026-11-28T19:30:38.085Z',valid_end_utc:'2026-11-29T14:00:00.000Z'},
 d1:{lead:'d1',issued_utc:'2026-11-28T01:00:38.099Z',valid_start_utc:'2026-11-28T14:00:00.000Z',valid_end_utc:'2026-11-29T14:00:00.000Z'}};
// Half-hourly rows for a station across the AEST day; tweak(t,row) adjusts individual readings.
function station(id,tweak=()=>{}){
 const rows=[];let rain=0;
 for(let t=utcOfAest(DAY);t<utcOfAest(DAY)+24*H;t+=30*60000){const r={time_utc:iso(t),temperature_c:22,gust_kmh:30,rain_since_9am_mm:rain,flags:[]};tweak(t,r);rain=r.rain_since_9am_mm;rows.push(r);}
 return {station:id,label:id,rows};
}
// Warwick: 32 mm between 01:00 and 02:00 AEST (before the 05:30 issue), as on 29 Nov.
const warwick=()=>station('warwick',(t,r)=>{if(t>=utcOfAest(DAY,'01:30')&&t<=utcOfAest(DAY,'02:00'))r.rain_since_9am_mm+=16;});
// Oakey: a convective signature at 17:54-ish (5 °C drop with a 60 km/h gust inside 30 min).
const oakey=(extra=()=>{})=>station('oakey',(t,r)=>{if(t===utcOfAest(DAY,'18:00')){r.temperature_c=17;r.gust_kmh=60;}extra(t,r);});
const quietSt=id=>station(id);
const W=(hhmm,rel,text='Severe Thunderstorm Warning')=>({kind:'bom_severe_thunderstorm_warning',observed_utc:iso(utcOfAest(DAY,hhmm)),detail:'['+rel+'] '+text});
const EARLY=['00:29','00:59','01:29','01:58','02:27'].map(t=>W(t,'town_named'));

test('relevance lists match the warning module',()=>{
 assert.deepEqual([...LOCAL_RELEVANCE],[...LW.LOCAL_RELEVANCE]);assert.deepEqual([...POSSIBLE_RELEVANCE],[...LW.POSSIBLE_RELEVANCE]);
});

test('29 Nov same day: pre-issue warnings and the 02:00 Warwick rain are excluded; the 18:00 Oakey signature counts',()=>{
 const r=windowedOutcomes({day:DAY,a:A.d0,stations:[warwick(),oakey(),quietSt('toowoomba')],warnings:EARLY,warningChecks:48});
 assert.equal(r.window_from_utc,'2026-11-28T19:30:38.085Z');
 assert.equal(r.warnings.before_issue,5);assert.equal(r.warnings.local,0);
 assert.equal(r.outcomes.rain.observed,false,'no 30 mm hour after issue');
 assert.equal(r.outcomes.rain.local_warning,false);
 assert.equal(r.outcomes.organised.category,'unknown','hail cannot be ruled out without a report, so organised stays unknown, not a hit');
 assert.equal(r.outcomes.development.observed,true);assert.match(r.outcomes.development.basis[0],/oakey/);
 assert.equal(r.first_measured_severe_utc,null);
});

test('29 Nov next day: its window is the whole day, so the same rain and warnings count',()=>{
 const r=windowedOutcomes({day:DAY,a:A.d1,stations:[warwick(),oakey(),quietSt('toowoomba')],warnings:EARLY,warningChecks:48});
 assert.equal(r.outcomes.rain.observed,true);assert.equal(r.outcomes.rain.local_warning,true);
 assert.equal(r.outcomes.organised.category,'confirmed_observed');assert.equal(r.warnings.before_issue,0);
});

test('a pre-issue event followed by a qualifying post-issue event: the later one is used',()=>{
 const later=oakey((t,r)=>{if(t===utcOfAest(DAY,'15:00'))r.gust_kmh=95;});
 const r=windowedOutcomes({day:DAY,a:A.d0,stations:[warwick(),later,quietSt('toowoomba')],warnings:[...EARLY,W('14:40','council_area_includes_place')],warningChecks:48});
 assert.equal(r.outcomes.wind.observed,true);assert.equal(r.first_measured_severe_utc,iso(utcOfAest(DAY,'15:00')));
 assert.equal(r.outcomes.wind.local_warning,true);assert.equal(r.warnings.local,1);assert.equal(r.warnings.before_issue,5);
});

test('3 Dec pattern: district-wide warnings only are kept apart from local warnings and never become a local event',()=>{
 const r=windowedOutcomes({day:DAY,a:A.d0,stations:[quietSt('toowoomba'),quietSt('oakey')],warnings:[W('15:19','possible_regional'),W('16:13','district_includes_place')],warningChecks:48});
 assert.equal(r.outcomes.organised.local_warning,false);assert.equal(r.outcomes.organised.district_warning,true);
 assert.equal(r.outcomes.organised.observed,false);assert.equal(r.outcomes.organised.category,'district_warning_only');
});

test('unknown stays unknown: too few stations or warning checks; a missing report is not proof of no storm',()=>{
 const r=windowedOutcomes({day:DAY,a:A.d0,stations:[quietSt('toowoomba')],warnings:[],warningChecks:48});
 assert.equal(r.outcomes.development.observed,null,'one station and no reports cannot show there was no storm');
 assert.equal(r.outcomes.development.category,'unknown');
 const f=windowedOutcomes({day:DAY,a:A.d0,stations:[quietSt('toowoomba'),quietSt('oakey')],warnings:[],warningChecks:10});
 assert.equal(f.outcomes.wind.local_warning,null,'too few feed checks: warning unknown');
 assert.equal(f.outcomes.development.observed,null,'quiet needs enough warning checks too');
 const q=windowedOutcomes({day:DAY,a:A.d0,stations:[quietSt('toowoomba'),quietSt('oakey')],warnings:[],warningChecks:48});
 assert.equal(q.outcomes.development.observed,false,'well-covered quiet day with full checks: no storm');
});

test('a report without a time is placed only when the window is the whole day',()=>{
 const rep=[{id:'x',kind:'thunder',verification:'eyewitness',time_utc:null}];
 const d0=windowedOutcomes({day:DAY,a:A.d0,stations:[quietSt('toowoomba')],warningChecks:48,reports:rep});
 assert.equal(d0.outcomes.development.observed,null);assert.equal(d0.excluded.reports_time_unknown.length,1);
 const n=windowedOutcomes({day:DAY,a:A.d1,stations:[quietSt('toowoomba')],warningChecks:48,reports:rep});
 assert.equal(n.outcomes.development.observed,true);
});

test('scores and differences: v1 calendar-day hits that v2 does not support are listed with the reason',()=>{
 const r=windowedOutcomes({day:DAY,a:A.d0,stations:[warwick(),oakey(),quietSt('toowoomba')],warnings:EARLY,warningChecks:48});
 const v2=[{...r,day:DAY,lead:'d0',levels:{organised:2,rain:2,development:3}}];
 const v1=[{day:DAY,lead:'d0',outcomes:{rain:{observed:true},organised:{observed:true},development:{observed:true},wind:{observed:false},hail:{observed:null}}}];
 const diff=differences(v1,v2);
 assert.deepEqual(diff.map(d=>d.hazard).sort(),['hail','organised','rain'].filter(h=>h!=='hail').sort());
 assert.match(diff[0].reason,/before the d0 issue/);
 const s=scoresV2(v2);
 assert.equal(s.d0.hazards.rain.observed.false_alarms,1,'heavy rain forecast, none inside the window: a false alarm');
 assert.equal(s.d0.hazards.organised.observed.hits+s.d0.hazards.organised.observed.false_alarms,0,'organised: unknown, skipped (v1 counted a hit)');
});

test('finalise: final days only, both leads, insert-once and immutable; version 1 untouched',async()=>{
 const db=d1();await migrate(db);await ensureSevereTables(db);
 for(const l of ['d0','d1'])db.raw.prepare("INSERT INTO severe_assessments(area,valid_day_aest,lead,issued_utc,valid_start_utc,valid_end_utc,status) VALUES('toowoomba',?,?,?,?,?,'ok')").run(DAY,l,A[l].issued_utc,A[l].valid_start_utc,A[l].valid_end_utc);
 db.raw.prepare("INSERT INTO hazard_outcomes(area,day_aest,computed_utc,outcomes_json,stations_json,warnings_json) VALUES('toowoomba',?,'x','{\"rain\":{\"observed\":true}}','[]','{}')").run(DAY);
 for(const s of [warwick(),oakey(),quietSt('toowoomba')])for(const r of s.rows)db.raw.prepare("INSERT INTO obs_records(station,time_utc,temperature_c,gust_kmh,rain_since_9am_mm,source,fetched_utc,flags) VALUES(?,?,?,?,?,'BOM','x','[]')").run(s.station,r.time_utc,r.temperature_c,r.gust_kmh,r.rain_since_9am_mm);
 for(const w of EARLY)db.raw.prepare("INSERT INTO severe_events VALUES('toowoomba',?,?,?,?,?,?)").run(DAY,w.kind,w.observed_utc,w.observed_utc,w.detail,w.observed_utc);
 db.raw.prepare("INSERT INTO severe_warning_checks VALUES('toowoomba',?,48,0)").run(DAY);
 assert.equal((await finaliseOutcomesV2(db,{stations:VERIFY_STATIONS,nowMs:utcOfAest('2026-12-01','12:00')})).status,'up_to_date','not final before 60 h');
 const r=await finaliseOutcomesV2(db,{stations:VERIFY_STATIONS,nowMs:utcOfAest('2026-12-02','12:30')});
 assert.equal(r.records,2);
 const rows=db.raw.prepare('SELECT lead,outcomes_json FROM hazard_outcomes_v2 ORDER BY lead').all();
 assert.equal(JSON.parse(rows[0].outcomes_json).rain.observed,false);assert.equal(JSON.parse(rows[1].outcomes_json).rain.observed,true);
 assert.throws(()=>db.raw.prepare('UPDATE hazard_outcomes_v2 SET lead=lead').run(),/immutable/);
 assert.equal((await finaliseOutcomesV2(db,{stations:VERIFY_STATIONS,nowMs:utcOfAest('2026-12-02','12:30')})).status,'up_to_date');
 assert.equal(db.raw.prepare("SELECT outcomes_json FROM hazard_outcomes WHERE day_aest=?").get(DAY).outcomes_json,'{"rain":{"observed":true}}','version 1 unchanged');
 assert.equal(OUTCOME_VERSION,2);
});
