// 7–8 Dec 2026 Toowoomba evidence record (migration 12): seeded once, provenance kept separate,
// the 82 km/h gust never treated as severe wind, and the archive untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import { d1 } from './d1-sqlite.js';
import { migrate } from '../archive.js';
import CASE from '../cases/2026-12-07-08-toowoomba.js';
import { windowedOutcomes } from '../outcome-v2.js';

test('migration 12 seeds the 7 Dec reports once, with separate provenance classes', async()=>{
 const db=d1();
 const m=await migrate(db);assert.ok(m.applied.includes(12));assert.equal(m.current,12);
 const rows=(await db.prepare("SELECT * FROM local_reports WHERE area='toowoomba' AND day_aest='2026-12-07' ORDER BY id").all()).results;
 assert.equal(rows.length,6);
 const by=Object.fromEntries(rows.map(r=>[r.id.replace('2026-12-07-',''),r]));
 assert.equal(by.hail.verification,'eyewitness');assert.equal(by.hail.size_mm,24);assert.deepEqual(JSON.parse(by.hail.details_json).size_range_mm,[24,32]);
 assert.equal(by.hail.time_utc,null,'the hail was not timed by the observer, so it must not be placed in a same-day window');
 assert.equal(by['wind-driven-hail'].verification,'eyewitness');
 assert.equal(by['storm-periods'].verification,'eyewitness');
 assert.equal(by['usq-rain'].verification,'third_party_station');assert.equal(JSON.parse(by['usq-rain'].details_json).provisional,true);
 assert.equal(by['bom-rain'].verification,'measured_bom');assert.equal(JSON.parse(by['bom-rain'].details_json).rain_mm,74.8);
 const g=JSON.parse(by['bom-gust'].details_json);
 assert.equal(by['bom-gust'].verification,'measured_bom');assert.equal(g.gust_kmh,82);assert.equal(g.meets_bom_severe_wind_criterion,false);
 // Insert-once: a second migrate run applies nothing and duplicates nothing.
 const again=await migrate(db);assert.deepEqual(again.applied,[]);
 assert.equal((await db.prepare("SELECT COUNT(*) n FROM local_reports WHERE day_aest='2026-12-07'").first()).n,6);
 // Earlier cases are still present (the archive is preserved).
 assert.ok((await db.prepare("SELECT COUNT(*) n FROM local_reports WHERE day_aest='2026-11-16'").first()).n>0);
});

test('outcome v2: eyewitness hail scores only on a whole-day window; the 82 km/h gust is not severe wind', ()=>{
 const reports=CASE.reports.map(r=>({...r}));
 const day='2026-12-07';
 const stations=[{station:'toowoomba',rows:[
  {time_utc:'2026-12-07T12:00:00Z',temperature_c:21.4,gust_kmh:43,rain_since_9am_mm:2.6,flags:[]},
  {time_utc:'2026-12-07T12:14:00Z',temperature_c:18.3,gust_kmh:82,rain_since_9am_mm:22.8,flags:[]},
  {time_utc:'2026-12-07T12:22:00Z',temperature_c:18.7,gust_kmh:82,rain_since_9am_mm:40.2,flags:[]},
  {time_utc:'2026-12-07T12:55:00Z',temperature_c:17.9,gust_kmh:69,rain_since_9am_mm:62.2,flags:[]}]}];
 const d1Window={issued_utc:'2026-12-06T01:00:38Z',valid_start_utc:'2026-12-06T14:00:00Z',valid_end_utc:'2026-12-07T14:00:00Z'};
 const d0Window={issued_utc:'2026-12-06T19:30:38Z',valid_start_utc:'2026-12-06T19:30:38Z',valid_end_utc:'2026-12-07T14:00:00Z'};
 const whole=windowedOutcomes({day,a:d1Window,stations,reports});
 const same=windowedOutcomes({day,a:d0Window,stations,reports});
 assert.equal(whole.outcomes?.hail?.observed??whole.hail?.observed,true,'day-ahead: eyewitness 24 mm hail is large hail (>= 20 mm), labelled eyewitness');
 assert.notEqual(same.outcomes?.hail?.observed??same.hail?.observed,true,'same-day: untimed report is not placed in the window');
 const w=whole.outcomes?.wind??whole.wind;
 assert.notEqual(w?.observed,true,'82 km/h is below the 90 km/h criterion');
});
