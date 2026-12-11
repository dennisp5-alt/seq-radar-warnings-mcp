// 10 Dec 2026 benchmark (migration 15): towering cumulus without a local thunderstorm. Provenance kept separate; the
// hypothesis is recorded as unconfirmed; USQ wind excluded; earlier cases untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import { d1 } from './d1-sqlite.js';
import { migrate } from '../archive.js';
import CASE from '../cases/2026-12-10-toowoomba.js';
test('migration 15 seeds the 10 Dec record once, classes kept apart, cause not confirmed',async()=>{
 const db=d1();const m=await migrate(db);assert.ok(m.applied.includes(15));
 const rows=(await db.prepare("SELECT * FROM local_reports WHERE day_aest='2026-12-10'").all()).results;
 assert.equal(rows.length,CASE.reports.length);
 assert.deepEqual([...new Set(rows.map(r=>r.verification))].sort(),['eyewitness','interpretation','measured_bom','model_guidance','third_party_station']);
 const hyp=rows.find(r=>r.id.endsWith('hypothesis'));assert.equal(JSON.parse(hyp.details_json).confirmed,false);
 assert.ok(!rows.some(r=>r.kind==='thunder'||r.kind==='hail'),'no storm evidence recorded');
 assert.ok(!rows.some(r=>r.source.startsWith('USQ')&&/gust|wind_kmh/.test(r.details_json.replace('wind_excluded',''))));
 assert.deepEqual((await migrate(db)).applied,[]);
 assert.equal((await db.prepare("SELECT COUNT(*) n FROM local_reports WHERE day_aest='2026-12-09'").first()).n,17);
});
