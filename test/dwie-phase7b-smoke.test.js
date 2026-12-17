// Phase 7B: the owner-authorised one-use gridded smoke test (17 Dec 2026). Narrow, single-use, fail-closed; every
// standing approval switch stays off; the gridded constant stays 0; the durable ledger records the single use.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { smokeTestPlan, smokeScopeProblems, priorSmokeUse, VERTICAL_VELOCITY, interpretVerticalVelocity } from '../dwie/gridmask.js';
import { APPROVALS } from '../dwie/approvals.js';
import { LIMITS, Ledger, MemoryStore, AccountingError } from '../dwie/ledger.js';
import { VARIABLES } from '../dwie/grid.js';

const auth = JSON.parse(readFileSync('docs/dwie/phase7b/smoke-authorisation.json', 'utf8'));
const plan = smokeTestPlan(), urlSha256 = createHash('sha256').update(plan.url).digest('hex');
const BEFORE = Date.parse('2026-12-17T10:00:00Z');

test('authorisation record covers exactly the audited request: IFS 0.25°, 1 day, 36 points, 29 variables, 104.4 weighted, reserve 110', () => {
  assert.equal(auth.authorised_by, 'Dennis Perren (project owner)'); assert.equal(auth.single_use, true);
  assert.deepEqual([plan.model, plan.days, plan.points, VARIABLES.length, plan.weighted, plan.reserve], ['ecmwf_ifs025', 1, 36, 29, 104.4, 110]);
  assert.equal(urlSha256, auth.scope.url_sha256);
  if (auth.status === 'open') assert.deepEqual(smokeScopeProblems(plan, auth, { urlSha256, nowMs: BEFORE }), []);
});

test('standing switches stay off and the gridded constant stays zero', () => {
  assert.ok(Object.values(APPROVALS).every(a => a.enabled === false)); assert.equal(APPROVALS.gridded_pilot.enabled, false);
  assert.equal(LIMITS.GRIDDED_DAILY_WEIGHTED, 0); assert.equal(LIMITS.API_HOURLY_WEIGHTED, 300); assert.equal(LIMITS.API_DAILY_WEIGHTED, 1500);
});

test('fails closed on any mismatch, expiry, closure or switched-on approval', () => {
  const open = { ...auth, status: 'open' };
  assert.match(smokeScopeProblems(plan, open, { urlSha256: 'x'.repeat(64), nowMs: BEFORE }).join(), /manifest differs/);
  assert.match(smokeScopeProblems({ ...plan, days: 3 }, open, { urlSha256, nowMs: BEFORE }).join(), /days 3/);
  assert.match(smokeScopeProblems({ ...plan, weighted: 313.2 }, open, { urlSha256, nowMs: BEFORE }).join(), /weighted/);
  assert.match(smokeScopeProblems(plan, open, { urlSha256, nowMs: Date.parse('2026-12-18T00:00:00Z') }).join(), /expired/);
  assert.match(smokeScopeProblems(plan, { ...open, status: 'closed' }, { urlSha256, nowMs: BEFORE }).join(), /closed/);
  assert.match(smokeScopeProblems(plan, open, { urlSha256, nowMs: BEFORE, approvals: { ...APPROVALS, gridded_pilot: { enabled: true } } }).join(), /standing approval switch is on/);
  assert.deepEqual(smokeScopeProblems(plan, null), ['no smoke-test authorisation record']);
});

test('single use: the ledger refuses a second smoke reservation; the override applies to one reservation only', async () => {
  const L = new Ledger(new MemoryStore(), { now: () => BEFORE });
  const one = await L.reserve({ run_id: 'actions:1:gridded_smoke:1', kind: 'api', pool: 'gridded', amount: 110, env: 't', purpose: auth.scope.run_purpose, limits: { ...LIMITS, GRIDDED_DAILY_WEIGHTED: 110 } });
  assert.equal(one.pool, 'gridded');
  await L.settle({ run_id: 'actions:1:gridded_smoke:1', actual: 104.4, requests: [{ id: 'r1', weighted: 104.4, status: 200 }] });
  const doc = await L.snapshot();
  assert.equal(priorSmokeUse(doc).length, 1);
  await assert.rejects(L.reserve({ run_id: 'x:gridded_extra:1', kind: 'api', pool: 'gridded', amount: 1, env: 't', purpose: 'other' }), /gridded allowance: .* > 0/);
  assert.equal(Ledger.hourUse(doc, BEFORE + 60e3), 104.4);
  await assert.rejects(L.reserve({ run_id: 'x:std:1', kind: 'api', amount: 200, env: 't', purpose: 'p' }), AccountingError);   // 104.4 + 200 > 300 per rolling hour
});

test('vertical velocity remains stored and uninterpreted', () => {
  assert.equal(VERTICAL_VELOCITY.status, 'stored, not interpreted'); assert.throws(() => interpretVerticalVelocity(-0.1));
});

test('after the run: authorisation closed, single use recorded, refused from now on', () => {
  assert.equal(auth.status, 'closed'); assert.equal(auth.closure.actual_weighted, 104.4); assert.equal(auth.closure.reserved_weighted, 110);
  assert.match(smokeScopeProblems(plan, auth, { urlSha256, nowMs: BEFORE }).join(), /authorisation is closed/);
  const r = JSON.parse(readFileSync('docs/dwie/live/gridded_smoke-202612170939.json', 'utf8'));
  assert.deepEqual(r.accounting, { run_id: 'actions:50022811525:gridded_smoke:1', reserved: 110, actual: 104.4, requests: 1 });
  assert.equal(createHash('sha256').update(readFileSync(r.items.ecmwf_ifs025.raw_file)).digest('hex'), auth.closure.raw_sha256);
  assert.equal(LIMITS.GRIDDED_DAILY_WEIGHTED, 0);
});

test('smoke-test analysis: offline, checksum-verified, no defects; weaknesses recorded; vertical velocity not interpreted', () => {
  const a = JSON.parse(readFileSync('docs/dwie/phase7b/smoke/analysis.json', 'utf8'));
  assert.equal(a.source.raw_sha256, auth.closure.raw_sha256);
  assert.deepEqual(a.findings.filter(f => f.severity === 'defect'), []);
  assert.equal(a.sampling.points, 36); assert.equal(a.sampling.distinct_model_cells, 36); assert.ok(a.sampling.row_order_north_to_south && a.sampling.col_order_west_to_east);
  assert.deepEqual(a.time.step_hours, [3]); assert.equal(a.time.steps, 8);
  assert.deepEqual(a.completeness.filter(c => !c.returned).map(c => c.variable), ['convective_inhibition', 'lifted_index', 'boundary_layer_height']);
  assert.equal(a.consistency.dew_point_above_temperature, 0);
  assert.ok(a.findings.some(f => f.severity === 'weakness' && /above 100 %/.test(f.text)));
  assert.equal(a.vertical_velocity.status, 'stored, not interpreted');
  const src = readFileSync('tools/dwie/smoke-analysis.mjs', 'utf8');
  assert.doesNotMatch(src, /\bfetch\(|https?:\/\/|ledger\.reserve|outcome|verification_/);
});

test('post-smoke-test engineering (gridqc-1): RH clamp, any-level masking, edge confidence, inactive costed manifests', async () => {
  const { clampRh, rhQc, maskLevels, derivativeConfidence, proposedGridCost, PROPOSED_GRIDS, RAW_GRID_NOTICE } = await import('../dwie/gridqc.js');
  const { parseGrid } = await import('../dwie/grid.js');
  const { gunzipSync } = await import('node:zlib');
  assert.deepEqual([clampRh(101), clampRh(-2), clampRh(55), clampRh(null)], [100, 0, 55, null]);
  const P = parseGrid(JSON.parse(gunzipSync(readFileSync('docs/dwie/live/gridded_smoke-raw-202612170939.json.gz')).toString()), 'ecmwf_ifs025');
  const q = rhQc(P); assert.equal(q.report.relative_humidity_500hPa.above_100, 4); assert.ok(q.clamped.relative_humidity_500hPa.flat(2).every(x => x <= 100));
  assert.equal(P.fields.relative_humidity_500hPa.flat(2).filter(x => x > 100).length, 4, 'raw values are not altered');
  const m = maskLevels(P, 1); assert.equal(m.levels[925].counts['below ground'], 1); assert.equal(m.levels[850].counts['below ground'] ?? 0, 0); assert.equal(m.levels[925].below_ground_values_served_and_removed, 4);
  assert.match(m.surface_pressure_source, /estimate/);
  assert.deepEqual(derivativeConfidence([['centred', 'one-sided', 'missing']])[0].map(x => x && x.split(' ')[0]), ['standard', 'lower', null]);
  const c = Object.keys(PROPOSED_GRIDS).map(g => proposedGridCost(g));
  assert.deepEqual(c.map(x => [x.points, x.variables, x.weighted, x.within_hour, x.active]), [[36, 29, 104.4, true, false], [36, 30, 108, true, false], [64, 30, 192, true, false], [121, 30, 363, false, false]]);
  assert.equal(RAW_GRID_NOTICE.mask_required, true);
  const notice = JSON.parse(readFileSync('docs/dwie/live/gridded_smoke-raw-202612170939.NOTICE.json', 'utf8'));
  assert.equal(notice.raw_sha256, auth.closure.raw_sha256); assert.match(notice.protected_period, /not for evaluation/);
  assert.equal(smokeTestPlan().weighted, 104.4, 'the smoke-test manifest itself is unchanged');
});
