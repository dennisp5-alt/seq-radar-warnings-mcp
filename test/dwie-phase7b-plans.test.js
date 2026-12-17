// Phase 7B preparation (nothing activated): pressure-level profile plan (prof-1), joint diagnostics (joint-1),
// isolated live-investigation flow (liveflow-1). Exact costs, guards, and no network, schedule or production code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { profileCost, PROFILE_OPTIONS } from '../dwie/profileplan.js';
import { jointDiagnostics } from '../dwie/joint.js';
import { advance, requestKind, FlowError, STATES } from '../dwie/liveflow.js';
import { DET_VARS, targetCost } from '../dwie/targets.js';

const T = JSON.parse(readFileSync('docs/dwie/targets/tgt-christmas-day-2026-5d7403fc.json', 'utf8'));

test('prof-1: exact costs, separate task part, frozen det manifest unchanged, inactive', () => {
  const c = Object.keys(PROFILE_OPTIONS).map(o => profileCost(T, o));
  assert.deepEqual(c.map(x => [x.per_run_weighted, x.per_day_weighted, x.per_31_days_weighted, x.fits_one_hour, x.active]), [[13.2, 13.2, 409, true, false], [50.4, 50.4, 1562, true, false], [50.4, 100.8, 3125, true, false]]);
  assert.equal(DET_VARS.length, 15); assert.equal(targetCost(T, 'det').total, 24);
  assert.ok(c.every(x => x.items.every(i => i.part === 'prof')));
  const src = readFileSync('dwie/profileplan.js', 'utf8'); assert.doesNotMatch(src, /\bfetch\(|reserve\(/);
});

test('joint-1: co-located CAPE and dew point per step from the frozen raw data; unchanged thresholds', () => {
  const raw = JSON.parse(gunzipSync(readFileSync('docs/dwie/live/target-tgt-christmas-day-2026-5d7403fc-raw-202612161001.json.gz')).toString());
  const ifs = jointDiagnostics(raw.ecmwf_ifs025.main[1].hourly, '2026-12-25');
  assert.deepEqual(ifs.cape_max_with_simultaneous_dew_point, { cape: 770, dew_point_c: 16.9, aest: '2026-12-25 16:00' });
  assert.equal(ifs.steps_with_both_values, 8); assert.equal(ifs.thresholds.status, 'existing severe thresholds (unchanged)');
  const aigfs = jointDiagnostics(raw.ncep_aigfs025.main[1].hourly, '2026-12-25');
  assert.equal(aigfs.steps_with_both_values, 0); assert.equal(aigfs.co_occurrence_share, null);
  for (const f of readdirSync('dwie').filter(f => /^report|screens|narrative/.test(f))) assert.doesNotMatch(readFileSync(`dwie/${f}`, 'utf8'), /joint\.js|jointDiagnostics/, `${f} must not use the proposal`);
});

test('liveflow-1: reading stored records never enters acquisition; acquisition guards hold; freeze before BOM', () => {
  assert.deepEqual(requestKind({ kind: 'read' }), { kind: 'read', api_weighted: 0, state_change: false, note: 'remote retrieval of stored frozen records (read-only)' });
  assert.throws(() => advance({ kind: 'read', state: 'draft' }, { to: 'submitted' }), /only acquisition/);
  const ctx = { owner: 'Dennis Perren', todayAest: '2026-12-20', usedToday: 0, nowUtc: '2026-12-20T01:00:00Z' };
  let r = { id: 'req-1', kind: 'acquire', state: 'draft', target: { places: [{ lat: -27.5, lon: 151.9 }], focus_day: '2026-12-27' } };
  assert.throws(() => advance({ ...r, target: { ...r.target, focus_day: '2026-12-10' } }, { to: 'submitted' }, ctx), /past target dates/);
  r = advance(r, { to: 'submitted' }, ctx);
  assert.throws(() => advance(r, { to: 'planned' }, ctx), /submitted → planned is not allowed/);
  assert.throws(() => advance(r, { to: 'approved', by: 'someone else', authorised_utc: 'x', request_id: 'req-1' }, ctx), /owner/);
  r = advance(r, { to: 'approved', by: 'Dennis Perren', authorised_utc: '2026-12-20T00:59:00Z', request_id: 'req-1' }, ctx);
  assert.throws(() => advance(r, { to: 'planned', plan: { total_weighted: 1600, url_sha256: [], items: [] } }, ctx), /daily allowance/);
  assert.throws(() => advance(r, { to: 'planned', plan: { total_weighted: 320, url_sha256: [], items: [{ weighted: 320 }] } }, ctx), /hourly limit/);
  r = advance(r, { to: 'planned', plan: { total_weighted: 74.4, url_sha256: ['a'], items: [{ weighted: 24 }, { weighted: 50.4 }] } }, ctx);
  assert.throws(() => advance(r, { to: 'reserved', reservation: { run_id: 'x', amount: 10 } }, ctx), /covering the plan/);
  r = advance(r, { to: 'reserved', reservation: { run_id: 'actions:1:target_det:1', amount: 77 } }, ctx);
  assert.throws(() => advance(r, { to: 'acquired', raw: [{ sha256: 'f'.repeat(64), bom: true }] }, ctx), /BOM data may not be acquired before the freeze/);
  r = advance(r, { to: 'acquired', raw: [{ sha256: 'f'.repeat(64) }] }, ctx);
  assert.throws(() => advance(r, { to: 'bom_retrieved', bom_retrieved_utc: '2026-12-20T02:00:00Z' }, ctx), /acquired → bom_retrieved is not allowed/);
  r = advance(r, { to: 'frozen', frozen_sha256: 'e'.repeat(64) }, ctx);
  assert.throws(() => advance(r, { to: 'bom_retrieved', bom_retrieved_utc: '2026-12-20T00:30:00Z' }, ctx), /after the freeze/);
  r = advance(r, { to: 'bom_retrieved', bom_retrieved_utc: '2026-12-20T03:00:00Z' }, ctx);
  r = advance(advance(r, { to: 'compared' }, ctx), { to: 'published' }, ctx);
  assert.deepEqual(r.history.map(h => h.to), ['submitted', 'approved', 'planned', 'reserved', 'acquired', 'frozen', 'bom_retrieved', 'compared', 'published']);
  assert.equal(STATES.length, 12);
  assert.doesNotMatch(readFileSync('dwie/liveflow.js', 'utf8').replace(/^\/\/.*$/gm, ''), /\bfetch\(|workers\.dev|cloudflare|setInterval|cron/i);
});
