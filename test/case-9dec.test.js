// 9 Dec 2026 Toowoomba evidence record (migration 14): seeded once, provenance kept separate, pea hail never
// severe, the 48 km/h gust never damaging, USQ wind excluded, earlier cases untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import { d1 } from './d1-sqlite.js';
import { migrate } from '../archive.js';
import CASE from '../cases/2026-12-09-toowoomba.js';

test('migration 14 seeds the 9 Dec reports once with separate provenance classes', async()=>{
 const db=d1();
 const m=await migrate(db);assert.ok(m.applied.includes(14));
 const rows=(await db.prepare("SELECT * FROM local_reports WHERE day_aest='2026-12-09' ORDER BY id").all()).results;
 assert.equal(rows.length,CASE.reports.length);
 const by=Object.fromEntries(rows.map(r=>[r.id.replace('2026-12-09-',''),r]));
 assert.deepEqual([...new Set(rows.map(r=>r.verification))].sort(),['eyewitness','interpretation','measured_bom','third_party_station']);
 assert.equal(by.hail.size_mm,5);assert.equal(JSON.parse(by.hail.details_json).severe,false);assert.ok(by.hail.size_mm<20);
 const g=JSON.parse(by['bom-gust'].details_json);assert.equal(g.gust_kmh,48);assert.equal(g.meets_bom_severe_wind_criterion,false);
 assert.equal(JSON.parse(by['ear-pressure'].details_json).scored,false);
 assert.equal(JSON.parse(by['bom-rain'].details_json).final_9am_mm,13.8);
 for(const id of ['cloud-lowering','outflow-boundary','mammatus'])assert.equal(by[id].verification,'interpretation');
 assert.ok(!rows.some(r=>r.source.startsWith('USQ')&&/gust_kmh|wind_kmh/.test(r.details_json||'')),'USQ wind must not be recorded');
 const again=await migrate(db);assert.deepEqual(again.applied,[]);
 assert.equal((await db.prepare("SELECT COUNT(*) n FROM local_reports WHERE day_aest='2026-12-09'").first()).n,CASE.reports.length);
 assert.equal((await db.prepare("SELECT COUNT(*) n FROM local_reports WHERE day_aest='2026-12-07'").first()).n,6);
});
