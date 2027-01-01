// Phase 4 tests: hold-out protection, ledger extensions and later Phase 4 modules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Ledger, MemoryStore, emptyDoc, AccountingError, RESERVATION_TTL_MS, LIMITS } from '../dwie/ledger.js';
import { PERIODS, periodOf, guardRecords, developmentOnly, operationalEvidence, HoldoutError } from '../dwie/periods.js';

const ROOT = new URL('..', import.meta.url).pathname;
const T0 = Date.parse('2026-12-15T02:00Z');

// ---------------- hold-out protection
test('periods: boundaries are the pre-registered ones and cannot drift', () => {
  assert.deepEqual({ ...PERIODS }, { DEV_START_UTC: '2026-11-14T14:00:00Z', DEV_END_UTC: '2026-12-10T14:00:00Z', EXCLUDED_END_UTC: '2026-12-11T14:00:00Z', HOLDOUT_START_UTC: '2026-12-11T14:00:00Z', DEV_DAYS: 26 });
  assert.equal(periodOf('2026-12-10T13:59Z'), 'development');   // 10 Dec 23:59 AEST
  assert.equal(periodOf('2026-12-10T14:00Z'), 'excluded');      // 11 Dec AEST
  assert.equal(periodOf('2026-12-11T14:00Z'), 'holdout');       // 12 Dec AEST
  assert.equal(periodOf('2026-11-14T13:59Z'), 'before_development');
  assert.equal((Date.parse(PERIODS.DEV_END_UTC) - Date.parse(PERIODS.DEV_START_UTC)) / 864e5, PERIODS.DEV_DAYS);
});
test('periods: development, tuning and evaluation cannot touch the excluded day or the hold-out', () => {
  const recs = [{ valid: '2026-12-09T03:00Z' }, { valid: '2026-12-12T03:00Z' }];
  assert.throws(() => guardRecords(recs, { purpose: 'development' }), HoldoutError);
  assert.throws(() => guardRecords(recs, { purpose: 'tuning' }), /holdout record/);
  assert.throws(() => guardRecords([recs[0]], { purpose: 'evaluation' }), /Phase 7/);
  assert.throws(() => guardRecords([{ valid: '2026-12-11T03:00Z' }], { purpose: 'development' }), /excluded record/);
  assert.equal(guardRecords(recs, { purpose: 'prospective_investigation' }).length, 2);
  const d = developmentOnly(recs); assert.equal(d.records.length, 1); assert.equal(d.dropped.holdout, 1);
  const ev = operationalEvidence([{ valid: '2026-12-16T01:00Z' }, { valid: '2026-12-16T05:00Z' }], '2026-12-16T02:00Z');
  assert.equal(ev.evidence.length, 1); assert.equal(ev.withheld_after_issue, 1);
});
test('periods: every DWIE analysis script declares a development cut-off no later than 10 Dec AEST', () => {
  const dir = join(ROOT, 'tools/dwie');
  const analysis = readdirSync(dir).filter(f => /^(analyse|sensitivity|parcel_research|gfs_bias|nocturnal)/.test(f));
  assert.ok(analysis.length >= 3);
  for (const f of analysis) {
    const s = readFileSync(join(dir, f), 'utf8');
    const m = s.match(/LAST_VALID\s*=\s*'([^']+)'|HOLDOUT_START_UTC\s*=\s*'([^']+)'|from '..\/..\/dwie\/periods.js'|PERIODS/);
    assert.ok(m, `${f} declares no development cut-off`);
    if (m[1]) assert.ok(Date.parse(m[1]) <= Date.parse(PERIODS.DEV_END_UTC), `${f} cut-off ${m[1]} is after development`);
    // Phase 3's sensitivity script stopped at the hold-out, so it included 11 Dec (model inputs only, no observations).
    // It is kept as recorded; Phase 4 analyses must use periods.js.
    if (m[2]) assert.ok(f === 'sensitivity.mjs' && Date.parse(m[2]) <= Date.parse(PERIODS.HOLDOUT_START_UTC), `${f} uses the hold-out start as its cut-off`);
  }
});

// ---------------- ledger: Phase 4 extensions
const fresh = (fill = 0) => { const d = emptyDoc(); if (fill) d.api.days['2026-12-15'] = { used_weighted: fill, runs: ['earlier'], observations: [], cooldown_until: null }; return new MemoryStore(d); };
test('ledger: the 300/hour limit holds across runs, with an exact 60-minute boundary', async () => {
  let t = T0; const L = new Ledger(fresh(), { now: () => t });
  await L.reserve({ run_id: 'run-h-0001', kind: 'api', amount: 200, env: 'x' });
  await L.settle({ run_id: 'run-h-0001', actual: 190 });
  t += 30 * 60e3;
  await assert.rejects(L.reserve({ run_id: 'run-h-0002', kind: 'api', amount: 120, env: 'x' }), /hourly limit: 190 .* next headroom 2026-12-15T03:00:01/);
  await L.reserve({ run_id: 'run-h-0003', kind: 'api', amount: 110, env: 'x' });   // 190 + 110 = 300 exactly: allowed
  t = T0 + 60 * 60e3;   // exactly one hour after the first: it has left the window
  await assert.rejects(L.reserve({ run_id: 'run-h-0004', kind: 'api', amount: 200, env: 'x' }), /hourly limit: 110/);
  await L.reserve({ run_id: 'run-h-0005', kind: 'api', amount: 190, env: 'x' });
  await assert.rejects(L.reserve({ run_id: 'run-h-0006', kind: 'api', amount: 301, env: 'x' }), /never/);
});
test('ledger: simultaneous reservations from three overlapping runs never exceed the limits', async () => {
  const store = fresh(1100); const mk = () => new Ledger(store, { now: () => T0 });
  const results = await Promise.allSettled([1, 2, 3].map(i => mk().reserve({ run_id: `run-par-000${i}`, kind: 'api', amount: 150, env: 'x' })));
  const ok = results.filter(r => r.status === 'fulfilled').length;
  assert.equal(ok, 2, '1100 + 150 + 150 = 1400 ≤ 1500 (and 300/hour); a third would exceed both');
  const d = await mk().snapshot();
  assert.ok(Ledger.apiUse(d, '2026-12-15') <= LIMITS.API_DAILY_WEIGHTED && Ledger.hourUse(d, T0) <= LIMITS.API_HOURLY_WEIGHTED);
});
test('ledger: a stale checkout that keeps conflicting fails closed after bounded retries', async () => {
  const store = fresh(); store.write = async () => ({ ok: false, conflict: true });
  const L = new Ledger(store, { now: () => T0, maxRetries: 3 });
  await assert.rejects(L.reserve({ run_id: 'run-stale-1', kind: 'api', amount: 10, env: 'x' }), (e) => e instanceof AccountingError && /kept changing .* failing closed/.test(e.message));
});
test('ledger: interrupted download stays counted in full; archive ceiling enforced', async () => {
  let t = T0; const d = emptyDoc(); d.archive.used_bytes = 9.52e9; const L = new Ledger(new MemoryStore(d), { now: () => t });
  await assert.rejects(L.reserve({ run_id: 'arch-too-big', kind: 'archive', amount: 10.49e9, env: 'x' }), /archive allowance/);
  await L.reserve({ run_id: 'arch-interrupted', kind: 'archive', amount: 9.5e9, env: 'x' });
  t += RESERVATION_TTL_MS + 1;
  const s = await L.snapshot(); assert.equal(s.reservations['arch-interrupted'].status, 'abandoned'); assert.equal(Ledger.archiveUse(s), 19.02e9);
  await assert.rejects(L.reserve({ run_id: 'arch-next', kind: 'archive', amount: 1e9, env: 'x' }), /archive allowance/);
});
test('ledger: provider failures settle what was actually sent; an overrun halts further spending until a person clears it', async () => {
  const L = new Ledger(fresh(), { now: () => T0 });
  await L.reserve({ run_id: 'run-prov-1', kind: 'api', amount: 50, env: 'x' });
  await L.settle({ run_id: 'run-prov-1', actual: 12, requests: [{ id: 'q1', weighted: 12, status: 200 }, { id: 'q2', weighted: 0, status: 'network error' }] });
  await L.reserve({ run_id: 'run-over-1', kind: 'api', amount: 20, env: 'x' });
  const s = await L.settle({ run_id: 'run-over-1', actual: 26 });
  assert.equal(s.overrun, 6);
  await assert.rejects(L.reserve({ run_id: 'run-after-1', kind: 'api', amount: 1, env: 'x' }), /spending halted/);
  await assert.rejects(L.clearHalt({ by: 'owner' }), /evidence/);
  await L.clearHalt({ by: 'owner', evidence: 'response weights differed from the estimate; estimate corrected' });
  await L.reserve({ run_id: 'run-after-1', kind: 'api', amount: 1, env: 'x' });
  const d = await L.snapshot(); assert.equal(d.halt_history.length, 1); assert.equal(d.api.days['2026-12-15'].used_weighted, 38);
  await assert.rejects(L.settle({ run_id: 'run-after-1', actual: NaN }), /≥ 0/);
});
test('ledger: gridded pool is zero until approved, and counts toward the hourly limit', async () => {
  const L = new Ledger(fresh(), { now: () => T0 });
  await assert.rejects(L.reserve({ run_id: 'grid-run-1', kind: 'api', amount: 104.4, env: 'x', pool: 'gridded' }), /zero until the pilot is approved/);
  const approved = { ...LIMITS, GRIDDED_DAILY_WEIGHTED: 900 };
  await L.reserve({ run_id: 'grid-run-2', kind: 'api', amount: 208.8, env: 'x', pool: 'gridded', limits: approved });
  await assert.rejects(L.reserve({ run_id: 'std-run-1', kind: 'api', amount: 100, env: 'x' }), /hourly limit: 208.8/);
  await L.settle({ run_id: 'grid-run-2', actual: 208.8 });
  const d = await L.snapshot(); assert.equal(d.api.days['2026-12-15'].gridded_weighted, 208.8); assert.equal(Ledger.apiUse(d, '2026-12-15'), 0, 'standard pool untouched');
});

import { APPROVALS, requireApproval } from '../dwie/approvals.js';
test('approvals: every approval-dependent operation is switched off', () => {
  for (const [k, v] of Object.entries(APPROVALS)) assert.equal(v.enabled, false, `${k} must stay disabled`);
  assert.throws(() => requireApproval('gridded_pilot'), /disabled: awaiting approval/);
  assert.throws(() => requireApproval('holdout_opening'), /prohibited until Phase 7/);
  assert.throws(() => requireApproval('nope'), /unknown/);
  const idx = readFileSync(join(ROOT, 'index.js'), 'utf8');
  assert.ok(!/DwieEvidence|dwie-worker/.test(idx), 'the production RPC patch stays unapplied');
});

import { BudgetGuard, emptyLedger } from '../dwie/budget.js';
test('budget guard: unknown production usage defers the run instead of assuming zero', async () => {
  for (const pu of [async () => { throw new Error('usage endpoint 503'); }, async () => null, async () => ({ weighted: NaN, http_429: 0 })]) {
    const g = new BudgetGuard({ productionUsage: pu, ledger: emptyLedger('2026-12-15'), env: 'test', now: () => T0, sleep: async () => {} });
    const s = await g.start();
    assert.equal(s.ok, false); assert.match(s.reason, /combined usage unknown/);
  }
});

import { GRID, GRID_POINTS, VARIABLES, SUPPORT, gridCosts, parseGrid } from '../dwie/grid.js';
import { newInvestigation, planStage, recordFetch } from '../dwie/gridplan.js';
test('grid: 36 points, 29 variables, 417.6 weighted for four models; AI models keep unsupported fields missing', () => {
  assert.equal(GRID_POINTS.length, 36); assert.equal(VARIABLES.length, 29);
  assert.equal(new Set(VARIABLES.map(v => v.name)).size, 29);
  const c = gridCosts(); assert.equal(c.total, 417.6); assert.equal(c.requests, 4); assert.ok(c.items.every(x => x.weighted === 104.4));
  assert.equal(SUPPORT.ncep_aigfs025.dew_point_2m, 'missing (verified null)'); assert.equal(SUPPORT.ecmwf_aifs025_single.cape, 'missing (verified null)');
  assert.match(GRID.resolution_note, /does not resolve sea-breeze/i);
  // parse: AIGFS response with Td all null → listed missing, not filled
  const time = ['2026-12-16T00:00', '2026-12-16T03:00'];
  const resp = GRID_POINTS.map(p => ({ elevation: 100, hourly: { time, ...Object.fromEntries(VARIABLES.map(v => [v.name, v.name === 'dew_point_2m' ? [null, null] : [p.lat, p.lon]])) } }));
  const g = parseGrid(resp, 'ncep_aigfs025');
  assert.ok(g.missing.includes('dew_point_2m') && !g.fields.dew_point_2m);
  assert.equal(g.fields.pressure_msl[0][2][3], GRID.lats[2]); assert.equal(g.fields.temperature_2m[1][5][0], GRID.lons[0]);
});
test('gridded planner: stages across hourly windows, counts open and abandoned reservations, no duplicates, cycle mismatch flagged', () => {
  const approved = { ...LIMITS, GRIDDED_DAILY_WEIGHTED: 900 };
  let st = newInvestigation({ id: 'grid-2026-12-16-test', nominal_cycle_utc: '2026-12-16T00:00Z', now: T0 });
  const doc = emptyDoc();
  assert.deepEqual(planStage(st, doc, { now: T0 }).fetch, [], 'zero allowance: nothing fetched');
  assert.match(Object.values(planStage(st, doc, { now: T0 }).defer)[0], /zero until the pilot is approved/);
  let p = planStage(st, doc, { now: T0, limits: approved });
  assert.deepEqual(p.fetch, ['ecmwf_ifs025', 'gfs_seamless']); assert.equal(p.reserve, 208.8); assert.equal(p.complete_after, false);
  // another run's abandoned reservation in the same hour shrinks headroom
  doc.reservations['other-run-x'] = { kind: 'api', pool: 'standard', amount: 120, status: 'abandoned', created_utc: new Date(T0 - 10 * 60e3).toISOString(), day_aest: '2026-12-15' };
  p = planStage(st, doc, { now: T0, limits: approved });
  assert.deepEqual(p.fetch, ['ecmwf_ifs025']); assert.equal(p.next_headroom_utc, '2026-12-15T02:50:01.000Z');
  st = recordFetch(st, 'ecmwf_ifs025', { init_utc: '2026-12-16T00:00Z', weighted: 104.4, request_fp: st.models.ecmwf_ifs025.request_fp, run_id: 'r1', now: T0 });
  assert.equal(st.status, 'partial');
  assert.throws(() => recordFetch(st, 'ecmwf_ifs025', { init_utc: '2026-12-16T00:00Z', weighted: 104.4 }), /duplicate retrieval refused/);
  for (const m of ['gfs_seamless', 'ecmwf_aifs025_single']) st = recordFetch(st, m, { init_utc: '2026-12-16T00:00Z', weighted: 104.4 });
  st = recordFetch(st, 'ncep_aigfs025', { init_utc: '2026-12-16T06:00Z', weighted: 104.4 });
  assert.equal(st.status, 'complete_mixed_cycles'); assert.match(st.models.ncep_aigfs025.cycle_note, /served 2026-12-16T06:00Z, intended 2026-12-16T00:00Z/);
});

import { windToUV, specificHumidity, spacing, gradient, divergence, moistureFlux, troughAxis, southerlyReach, lowLevelJet, ingredientOverlap, pressureGradient, upslope, verticalMotion, R_EARTH } from '../dwie/spatial.js';
const zeros = () => GRID.lats.map(() => GRID.lons.map(() => 0));
test('spatial: unit conversions and latitude-adjusted spacing', () => {
  const [u, v] = windToUV(36, 0); assert.ok(Math.abs(u) < 1e-9 && Math.abs(v + 10) < 1e-9, 'northerly 36 km/h = v −10 m/s');
  const [u2, v2] = windToUV(36, 270); assert.ok(Math.abs(u2 - 10) < 1e-9 && Math.abs(v2) < 1e-9, 'westerly blows east');
  const q = specificHumidity(15, 100, 850); assert.ok(q > 0.0118 && q < 0.0128, `q ${q}`);
  const { dx, dy } = spacing(); assert.ok(Math.abs(dy - 55597) < 5); assert.ok(Math.abs(dx[0] - R_EARTH * Math.cos(26 * Math.PI / 180) * 0.5 * Math.PI / 180) < 1e-6);
  assert.ok(dx[5] < dx[0], 'meridians converge poleward');
});
test('spatial: divergence matches analytic fields, including the spherical metric term', () => {
  const { dx, dy } = spacing(); const a = 2e-5, b = -3e-5;
  const u = GRID.lats.map((_, i) => GRID.lons.map((_, j) => a * dx[i] * j));          // ∂u/∂x = a on every row
  const d1 = divergence(u, zeros()); for (const r of d1.div) for (const x of r) assert.ok(Math.abs(x - a) < 1e-12);
  const v = GRID.lats.map((_, i) => GRID.lons.map(() => b * dy * (GRID.lats.length - 1 - i)));   // y grows northward
  const d2 = divergence(zeros(), v);
  d2.div.forEach((r, i) => r.forEach(x => assert.ok(Math.abs(x - (b - v[i][0] * Math.tan(GRID.lats[i] * Math.PI / 180) / R_EARTH)) < 1e-12)));
  assert.equal(d2.method[0][0], 'one-sided'); assert.equal(d2.method[2][2], 'centred');
  assert.ok(d1.resolution_limited);
  // missing neighbours: one-sided where possible, null when isolated
  const holes = u.map(r => r.slice()); holes[2][1] = null; holes[2][3] = null;
  const g = gradient(holes); assert.equal(g.method[2][2], 'missing'); assert.equal(g.gx[2][2], null); assert.equal(g.method[2][4], 'one-sided'); assert.equal(g.method[2][0], 'missing');
});
test('spatial: moisture-flux convergence uses specific humidity; trough, southerly change, jet and overlap', () => {
  const { dx } = spacing(); const a = -1e-5;
  const u = GRID.lats.map((_, i) => GRID.lons.map((_, j) => a * dx[i] * j));
  const q = GRID.lats.map(() => GRID.lons.map(() => 0.012));
  const mf = moistureFlux(q, u, zeros());
  assert.ok(Math.abs(mf.mfc[3][3] - 0.012 * 1e-5) < 1e-14, 'uniform q: MFC = −q·div');
  const msl = GRID.lats.map(() => GRID.lons.map((_, j) => 1012 + Math.abs(j - 3)));   // minimum along 152.5
  const tr = troughAxis(msl); assert.equal(tr.detected, true); assert.deepEqual(tr.rows[0].lons, [152.5]);
  assert.ok(pressureGradient(msl).strongest.value > 1.5);
  const dir = GRID.lats.map((_, i) => GRID.lons.map(() => (i >= 3 ? 180 : 45))), spd = GRID.lats.map(() => GRID.lons.map(() => 25));
  assert.equal(southerlyReach(dir, spd).cols[0].northernmost_lat, -27.5);
  const sp = zeros(); sp[1][4] = 60; assert.equal(lowLevelJet(sp, dir).present, true); assert.equal(lowLevelJet(sp, dir).lat, -26.5);
  const ov = ingredientOverlap({ cape: GRID.lats.map(() => GRID.lons.map(() => 800)), q925: q, mfc: null, shear: null });
  assert.deepEqual(ov.cells[0][0].unknown, ['lift', 'shear'], 'missing ingredients are unknown, never absent');
  assert.match(ov.caution, /not a prediction/);
  assert.equal(verticalMotion(sp, { units: 'm/s' }).status, 'unavailable');
  const el = GRID.lats.map(() => GRID.lons.map((_, j) => 800 - 150 * j));   // terrain falls to the east
  const up = upslope(GRID.lats.map(() => GRID.lons.map(() => -5)), zeros(), el);   // easterly wind blows uphill
  assert.ok(up.w_terrain[2][2] > 0); assert.match(up.terrain, /not the real escarpment/);
});
test('periods: the Python archive extractor uses the same development boundaries and reads nothing later', () => {
  const py = readFileSync(join(ROOT, 'tools/dwie/archive_grid.py'), 'utf8');
  assert.match(py, new RegExp(`DEV_START_UTC = '${PERIODS.DEV_START_UTC}'`)); assert.match(py, new RegExp(`DEV_END_UTC = '${PERIODS.DEV_END_UTC}'`));
  assert.match(py, /if P\(v\) >= P\(DEV_END_UTC\): skipped\['excluded_or_holdout'\] \+= 1; continue/);
  const js = readFileSync(join(ROOT, 'tools/dwie/grid_archive_study.mjs'), 'utf8'); assert.match(js, /guardRecords\(d\.rows, \{ purpose: 'development' \}\)/);
});

import { FROZEN as BLML, diagnoseBoundaryLayer, modelBoundaryLayer, mixedLayerParcel, sbEnvelope, parcelDiagnostics } from '../dwie/parcelx.js';
import { buildProfileV2, parcelsV2 } from '../candidate/v2/profile.js';
// Synthetic afternoon profile (clearly synthetic): well-mixed 150 hPa boundary layer, conditionally unstable aloft.
function synth({ td2 = 18, t2 = 31 } = {}) {
  const lv = { 1000: [30, 18, 110], 925: [24, 16, 800], 850: [18, 14, 1520], 700: [7, 0, 3150], 600: [-1, -12, 4400], 500: [-9, -25, 5850], 400: [-20, -38, 7550], 300: [-34, -50, 9650], 250: [-43, -58, 10900], 200: [-53, -66, 12350] };
  const h = { temperature_2m: [t2], dew_point_2m: [td2], surface_pressure: [985], pressure_msl: [1012], wind_speed_10m: [15], wind_direction_10m: [90] };
  for (const [p, [t, td, z]] of Object.entries(lv)) { h[`temperature_${p}hPa`] = [t]; h[`dew_point_${p}hPa`] = [td]; h[`geopotential_height_${p}hPa`] = [z]; h[`wind_speed_${p}hPa`] = [20]; h[`wind_direction_${p}hPa`] = [270]; h[`relative_humidity_${p}hPa`] = [50]; }
  return h;
}
test('parcelx: the fixed 100 hPa wrapper reproduces the library mixed layer exactly; the library is unchanged', () => {
  const h = synth(), prof = buildProfileV2(h, 0, 230), lib = parcelsV2(prof).parcels.ml;
  const mine = mixedLayerParcel(prof, 100, 'test');
  assert.equal(mine.cape_jkg, lib.cape_jkg); assert.equal(mine.cin_jkg, lib.cin_jkg); assert.equal(mine.lcl_hpa, lib.lcl_hpa);
  assert.equal(BLML.id, 'blml-1'); assert.equal(BLML.theta_v_excess_k, 0.5);
});
test('parcelx: boundary-layer depth is diagnosed, converted from model height without extrapolation, and refused when unreliable', () => {
  const prof = buildProfileV2(synth(), 0, 230);
  const bl = diagnoseBoundaryLayer(prof); assert.equal(bl.status, 'ok'); assert.ok(bl.depth_hpa >= 25 && bl.depth_hpa <= 300, JSON.stringify(bl));
  assert.equal(modelBoundaryLayer(prof, 1500).status, 'ok');
  assert.match(modelBoundaryLayer(prof, 50).reason, /shallow/);
  assert.match(modelBoundaryLayer(prof, 40000).reason, /beyond profile coverage/);
  assert.equal(modelBoundaryLayer(prof, null).status, 'unavailable');
  assert.equal(diagnoseBoundaryLayer({ ok: false }).status, 'unavailable');
});
test('parcelx: SB dew-point envelope keeps nominal and both perturbations, clips at saturation and flags it', () => {
  const e = sbEnvelope(synth(), 0, 230);
  assert.equal(e.nominal.delta_c, 0); assert.deepEqual(e.perturbations.map(p => p.delta_c), [-1, 1]);
  assert.ok(e.perturbations[0].sb_cape <= e.nominal.sb_cape && e.nominal.sb_cape <= e.perturbations[1].sb_cape);
  assert.match(e.kind, /not a probability/);
  const sat = sbEnvelope(synth({ td2: 30.5, t2: 31 }), 0, 230); assert.match(sat.perturbations[1].flag, /clipped at saturation/); assert.equal(sat.perturbations[1].td_used_c, 31);
  const d = parcelDiagnostics(synth(), 0, 230);
  assert.equal(d.lead.parcel, 'ml (100 hPa, library)'); assert.ok(d.parcels.blml.status === 'ok' && d.parcels.blml.label.includes('diagnosed'));
  assert.match(d.caution, /not evidence that storms will form/); assert.ok(d.lapse_rates_c_per_km['700-500'] > 5);
  assert.equal(parcelDiagnostics({ ...synth(), temperature_2m: [null] }, 0, 230).status, 'unavailable');
});

import { parseMetar, fromAwcJson, METAR_STATIONS } from '../dwie/metar.js';
import { qcSeries } from '../dwie/obsqc.js';
import { adjustedProfileRecord, OBSADJ_METHOD } from '../dwie/obsadjust.js';
test('METAR: parses wind, gusts, visibility, weather, cloud, temperature, QNH and rain, keeping unparsed groups', () => {
  // FIXTURES (synthetic but format-faithful)
  const a = parseMetar('METAR YBWW 150530Z AUTO 09012G25KT 060V120 9999 // SCT045 BKN080 27/16 Q1012 RMK RF00.0/000.4', { refUtc: '2026-12-15T06:00Z' });
  assert.equal(a.station, 'YBWW'); assert.equal(a.time_utc, '2026-12-15T05:30Z'); assert.equal(a.auto, true);
  assert.deepEqual([a.wind.from_deg, a.wind.speed_kmh, a.wind.gust_kmh], [90, 22, 46]); assert.deepEqual(a.wind.varying, [60, 120]);
  assert.equal(a.visibility_m, 10000); assert.equal(a.clouds[1].base_ft, 8000); assert.equal(a.temperature_c, 27); assert.equal(a.qnh_hpa, 1012); assert.equal(a.rain_since_9am_mm, 0.4);
  const b = parseMetar('SPECI YBBN 150612Z 34018G30KT 3000 +TSRA FEW020CB BKN030 M01/M03 Q0998 XYZ', { refUtc: '2026-12-15T07:00Z' });
  assert.equal(b.type, 'SPECI'); assert.equal(b.weather[0].descriptor, 'TS'); assert.equal(b.clouds[0].type, 'CB'); assert.equal(b.temperature_c, -1); assert.deepEqual(b.unparsed, ['XYZ']);
  const c = parseMetar('YBSU 010000Z 00000KT CAVOK 22/19 Q1015', { refUtc: '2026-12-31T23:00Z' }); assert.equal(c.wind.calm, true); assert.equal(c.cavok, true);
  const prev = parseMetar('YBSU 302300Z 00000KT CAVOK 22/19 Q1015', { refUtc: '2026-12-01T00:30Z' }); assert.equal(prev.time_utc, '2026-11-30T23:00Z');
  assert.equal(fromAwcJson({ rawOb: 'YBBN 150600Z 09010KT 9999 FEW030 28/18 Q1011', reportTime: '2026-12-15T06:00:00Z' }).source, 'awc-metar');
  assert.match(METAR_STATIONS.YTWB.verification, /no METAR/); assert.match(METAR_STATIONS.YBBN.note, /Higgins/);
});
test('observation QC: stale, gaps, duplicates, impossible Td, frozen sensor, jumps, pressure reference, neighbours — originals kept', () => {
  const mk = (t, T, Td, extra = {}) => ({ time_utc: t, temperature_c: T, dew_point_c: Td, ...extra });
  const rs = [mk('2026-12-15T00:00Z', 25, 15), mk('2026-12-15T00:30Z', 25, 15), mk('2026-12-15T01:00Z', 25, 15), mk('2026-12-15T01:30Z', 25, 15), mk('2026-12-15T02:00Z', 25, 15), mk('2026-12-15T02:30Z', 25, 15), mk('2026-12-15T03:00Z', 34, 15),
    mk('2026-12-15T04:30Z', 35, 37, { qnh_hpa: 1010, pressure_msl_hpa: 1016 }), mk('2026-12-15T04:30Z', 34, 16)];
  const q = qcSeries(rs, { retrievedUtc: '2026-12-15T08:00Z', cadenceMin: 30, station: { elev_m: 460, note: 'plateau airport' }, modelElevationM: 640,
    neighbours: [{ time_utc: '2026-12-15T04:30Z', temperature_c: 20, elev_m: 100 }] });
  const flags = q.reports.flatMap(r => r.flags);
  for (const f of ['frozen:temperature_and_dew_point_unchanged_2h', 'missing:gap_90_min', 'physical:dew_point_above_temperature', 'jump:temperature', 'pressure:qnh_and_msl_differ_by_more_than_3_hpa', 'duplicate:conflicting_values_same_time'])
    assert.ok(flags.includes(f), `missing flag ${f}`);
  assert.ok(q.series_flags.some(f => f.startsWith('stale:'))); assert.ok(q.series_flags.some(f => f.startsWith('elevation:'))); assert.ok(q.series_flags.some(f => f.startsWith('neighbours:')));
  assert.equal(q.reports[7].original.dew_point_c, 37, 'original value kept, not rewritten');
  assert.ok(!q.usable.some(r => r.dew_point_c === 37));
});
test('observation-adjusted profile records keep six separate parts and never become soundings', () => {
  const h = synth();
  const rec = adjustedProfileRecord({ h, i: 0, elevation: 230, source: 'synthetic', init_utc: '2026-12-15T00:00Z', valid_utc: '2026-12-15T04:00Z',
    obs: { time_utc: '2026-12-15T03:30Z', temperature_c: 32, dew_point_c: 20 }, qc: [], cutoffUtc: '2026-12-15T03:45Z', distanceKm: 8 });
  assert.equal(rec.status, 'adjusted');
  for (const k of ['original', 'evidence', 'method', 'adjusted', 'diagnostic_changes', 'limitations']) assert.ok(rec[k], k);
  assert.equal(rec.adjusted.classification, 'observation-adjusted model profile (never an observed sounding)'); assert.equal(OBSADJ_METHOD.column, 'unchanged');
  assert.ok(rec.diagnostic_changes.sb_cape > 0, 'moister, warmer surface raises SB CAPE');
  assert.equal(h.dew_point_2m[0], 18, 'original model data untouched');
  const late = adjustedProfileRecord({ h, i: 0, elevation: 230, source: 'synthetic', init_utc: 'x', valid_utc: '2026-12-15T04:00Z', obs: { time_utc: '2026-12-15T05:00Z', temperature_c: 32, dew_point_c: 20 }, cutoffUtc: '2026-12-15T03:45Z', distanceKm: 8 });
  assert.equal(late.status, 'not_adjusted'); assert.match(late.reason, /after the cut-off/);
});

import { interpretRegion } from '../dwie/obsinterp.js';
test('observational interpretation separates observed changes from inferred processes', () => {
  const s = (pts) => pts.map(([t, T, Td, p, d]) => ({ time_utc: t, temperature_c: T, dew_point_c: Td, pressure_msl_hpa: p, wind_dir_deg: d }));
  const r = interpretRegion({
    toowoomba: { kind: 'plateau', series: s([['2026-12-15T15:00Z', 20, 15, 1010, 270], ['2026-12-15T18:00Z', 17, 11, 1012.5, 280]]) },
    gatton: { kind: 'valley', series: s([['2026-12-15T15:00Z', 21, 17, 1010, 200], ['2026-12-15T18:00Z', 18, 16, 1012, 200]]) },
    brisbane: { kind: 'coastal', series: s([['2026-12-15T15:00Z', 24, 20, 1010, 300], ['2026-12-15T18:00Z', 23, 21, 1011, 100]]) },
  }, { forecast: { toowoomba: { valid_utc: '2026-12-15T18:00Z', dew_point_c: 14 } } });
  const txt = r.findings.map(f => `${f.kind}|${f.station}|${f.text}`);
  assert.ok(txt.some(t => /^observed\|brisbane\|wind turned onshore/.test(t)));
  assert.ok(txt.some(t => /^inferred\|toowoomba\|inland drying/.test(t)));
  assert.ok(txt.some(t => /^inferred\|toowoomba\|moisture running below forecast/.test(t)));
  assert.ok(txt.some(t => /^inferred\|escarpment\|Lockyer Valley cold pooling/.test(t)));
  assert.ok(r.findings.filter(f => f.kind === 'inferred').every(f => /hypothesis|signal|may be/.test(f.text)));
});

import { parseIgra2, soundingToHourly, matchSounding, compareProfiles, IGRA2 } from '../dwie/igra2.js';
import { labelProfileV2 } from '../dwie/soundings.js';
// SYNTHETIC IGRA2-format fixture (not real data), written with the format's fixed column positions.
const R = (v, w) => String(v).padStart(w);
const igraHead = (id, y, mo, d, hh, rel, n, lat, lon) => `#${id.padEnd(11)} ${y} ${mo} ${d} ${hh} ${rel} ${R(n, 4)} ${'ncdc-gts'.padEnd(8)} ${'ncdc-gts'.padEnd(8)} ${R(lat, 7)} ${R(lon, 8)}`;
const fmtLvl = (t, p, z, T, rh, dpd, wd, ws) => (t + ' ' + R(-9999, 5) + ' ' + R(p, 6) + ' ' + R(z, 5) + ' ' + R(T, 5) + ' ' + R(rh, 5) + ' ' + R(dpd, 5) + ' ' + R(wd, 5) + ' ' + R(ws, 5));
const IGRA_FIX = [igraHead('ASM00094578', 2026, '12', '09', '23', '2315', 12, -273833, 1531667),
  ...[['21', 100600, 5, 257, 750, 35, 90, 50], ['10', 100000, 55, 250, 800, 35, 90, 60], ['10', 92500, 760, 205, 780, 40, 100, 80], ['10', 85000, 1500, 170, 680, 60, 120, 100],
      ['20', 80000, 2020, 185, 380, 150, 150, 100], ['10', 70000, 3150, 80, 300, 200, 250, 120], ['10', 50000, 5850, -90, 120, 300, 270, 180], ['10', 40000, 7560, -210, -9999, -9999, 270, 220],
      ['10', 30000, 9680, -360, -9999, -9999, 270, 300], ['10', 25000, 10940, -440, -9999, -9999, 270, 320], ['10', 20000, 12400, -540, -9999, -9999, 270, 300], ['10', 10000, 16600, -760, -9999, -9999, -9999, -9999]]
    .map(a => fmtLvl(...a))].join('\n');
test('IGRA2: parses header and levels, keeps release time and missing values, and interpolates without extrapolation', () => {
  const s = parseIgra2(IGRA_FIX, { retrievedUtc: '2026-12-16T00:00Z', checksum: 'sha256:fixture' })[0];
  assert.equal(s.station_id, 'ASM00094578'); assert.equal(s.release_utc, '2026-12-09T23:15Z'); assert.equal(s.lat, -27.3833);
  assert.equal(s.levels[1].p_hpa, 1000); assert.equal(s.levels[1].t_c, 25); assert.equal(s.levels[1].td_c, 21.5);
  assert.equal(s.levels[7].td_c, null, 'missing dew-point depression stays missing');
  assert.equal(s.levels[4].t_c, 18.5); assert.equal(soundingToHourly(s, {}).h.temperature_800hPa, undefined);
  const { h, missing_levels } = soundingToHourly(s, {}); assert.deepEqual(missing_levels, []); assert.ok(Math.abs(h.temperature_850hPa[0] - 17) < 1e-9);
  const m = matchSounding(s, '2026-12-10T04:00Z'); assert.equal(m.matched, false); assert.match(m.note, /early-morning|pre-convective/);
  const night = matchSounding({ release_utc: '2026-12-10T11:00Z' }, '2026-12-10T11:30Z'); assert.equal(night.matched, true); assert.equal(night.afternoon_applicable, false); assert.match(night.note, /does not verify the afternoon/);
  const model = JSON.parse(JSON.stringify(h)); model.dew_point_850hPa[0] -= 3; model.temperature_700hPa[0] = 9;
  const c = compareProfiles(h, model); assert.equal(c.rows.find(r => r.p === 850).dTd, -3); assert.deepEqual(c.inversions.observed, []); assert.ok(c.inversions.model.length >= 0);
  assert.match(IGRA2.url, /ASM00094578/);
});
test('sounding provenance V2: five separate categories, strict radiosonde requirements, no relabelling', () => {
  const ok = { kind: 'observed_radiosonde', station: 'Brisbane Airport', wmo: '94578', release_utc: '2026-12-09T23:15Z', archive: 'IGRA2', retrieval_utc: '2026-12-16T00:00Z', checksum: 'sha256:abc' };
  assert.equal(labelProfileV2(ok).kind, 'observed_radiosonde');
  assert.throws(() => labelProfileV2({ ...ok, checksum: undefined }), /missing checksum/);
  assert.throws(() => labelProfileV2({ ...ok, reanalysis: 'ERA5' }), /names a model or reanalysis/);
  assert.throws(() => labelProfileV2({ kind: 'reanalysis_profile' }), /name its reanalysis/);
  assert.match(labelProfileV2({ kind: 'synthetic_profile' }).label, /not data/);
  assert.throws(() => labelProfileV2({ kind: 'sounding' }), /must be one of/);
  assert.match(labelProfileV2({ kind: 'observation_adjusted_model_sounding', model: 'ecmwf_ifs025' }).label, /observation-adjusted model sounding/);
});
test('IGRA2 workflow: dispatch-only, approval gate before any network, reserve before download, settle after, no suppressed failures', () => {
  const y = readFileSync(join(ROOT, '.github/workflows/dwie-igra2.yml'), 'utf8');
  assert.match(y, /workflow_dispatch:/); assert.ok(!/^\s*(push|schedule|pull_request):/m.test(y));
  const gate = y.indexOf("requireApproval('igra2_fetch')"), res = y.indexOf('reserve-archive'), dl = y.indexOf('curl '), settle = y.indexOf('settle-archive');
  assert.ok(gate > 0 && gate < res && res < dl && dl < settle, 'order: approval → reserve → download → settle');
  assert.ok(!/\|\|\s*true/.test(y)); assert.match(y, /--max-filesize 20000000/);
});

import { spawnSync } from 'node:child_process';
test('production isolation: no new schedules; production files identical to main (when main is available)', () => {
  const wfDir = join(ROOT, '.github/workflows');
  const scheduled = readdirSync(wfDir).filter(f => /^\s*schedule:/m.test(readFileSync(join(wfDir, f), 'utf8')));
  assert.deepEqual(scheduled, ['backtest-runs.yml'], 'only the pre-existing scheduled workflow');
  const hasMain = spawnSync('git', ['rev-parse', '--verify', '--quiet', 'main'], { cwd: ROOT }).status === 0;
  if (!hasMain) return;
  // Compare with the point where this branch left main (plus uncommitted changes), not with main's tip: production
  // merges made on main after the branch point are main's own changes, not changes made by DWIE. (Comparing with the tip
  // failed from the moment main moved on, although this branch changed no production file.)
  const base = spawnSync('git', ['merge-base', 'main', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
  assert.match(base, /^[0-9a-f]{40}$/, 'merge base with main');
  const changed = spawnSync('git', ['diff', '--name-only', base, '--'], { cwd: ROOT, encoding: 'utf8' }).stdout.split('\n').filter(Boolean);
  const untracked = spawnSync('git', ['ls-files', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' }).stdout.split('\n').filter(Boolean);
  changed.push(...untracked);
  const outside = changed.filter(f => !/^(dwie\/|dwie-worker\/|docs\/dwie\/|tools\/dwie\/|tools\/synoptic\/|test\/dwie|\.github\/workflows\/dwie-)/.test(f));
  assert.deepEqual(outside, [], `changes outside DWIE paths: ${outside.join(', ')}`);
});

import { REMOTE_SOURCES, satelliteRecord, fullDiskPosition, segmentsFor, cloudTopCooling, interpretReflectivity, lightningEvidence } from '../dwie/remote.js';
test('satellite and radar safeguards: named satellite, segment cropping, cautious interpretation, gated downloads', () => {
  const base = { sensor: 'AHI', channel: 'B13 10.4 µm', obs_utc: '2026-12-09T05:00Z', retrieval_utc: 'x', resolution_km: 2, coverage: 'SEQ crop', licence: 'JMA/NOAA open', processing: 'fixture' };
  assert.match(satelliteRecord(base).reason, /missing: satellite/);
  assert.match(satelliteRecord({ ...base, satellite: 'GOES-18' }).reason, /unrecognised/);
  assert.equal(satelliteRecord({ ...base, satellite: 'Himawari-8' }).ok, true);
  const eq = fullDiskPosition(0, 140.7); assert.ok(Math.abs(eq.line - 2750) <= 1 && Math.abs(eq.col - 2750) <= 1);
  const seq = segmentsFor({ n: -26, s: -28.5, w: 151, e: 153.5 }); assert.ok(seq.length >= 1 && seq.length <= 2 && seq.every(s => s >= 6 && s <= 8), JSON.stringify(seq));
  assert.equal(fullDiskPosition(0, -40).visible, false);
  const c = cloudTopCooling([{ obs_utc: '2026-12-09T04:00Z', tb_min_k: 260 }, { obs_utc: '2026-12-09T04:30Z', tb_min_k: 245 }]);
  assert.equal(c.cooling_k_per_15min, -7.5); assert.match(c.caution, /not proof of severe weather/);
  const r = interpretReflectivity({ max_dbz: 60, echo_top_km: 14 }); assert.match(r.class, /not a confirmed observation/); assert.ok(r.not_inferred.includes('hail size'));
  assert.equal(lightningEvidence({ proxy: '≥ 40 dBZ above −10 °C' }).class, 'radar proxy (not lightning detection)');
  assert.equal(lightningEvidence({ detections: [{}] }).ok, false);
  assert.equal(REMOTE_SOURCES.nci_radar_l1b.approval, 'nci_radar_download');
});

import { findLows, classifyTropical, screenLow, trackScenarios, monsoonShearLine, vorticity, TROPICAL_SCENARIOS } from '../dwie/tropical.js';
import { mjoContext, classifyDriverEvidence, DRIVERS } from '../dwie/drivers.js';
test('tropical: a synthetic vortex is found, screened by environment, and never called a cyclone; tracks are not averaged', () => {
  const lats = [...Array(16)].map((_, i) => -10 - i), lons = [...Array(26)].map((_, j) => 140 + j);
  const ci = 7, cj = 15, msl = lats.map((_, i) => lons.map((_, j) => 1010 - 6 * Math.exp(-((i - ci) ** 2 + (j - cj) ** 2) / 8)));
  // cyclonic (clockwise in the southern hemisphere) circulation around the centre
  const u850 = lats.map((_, i) => lons.map((_, j) => -3 * (i - ci) * Math.exp(-((i - ci) ** 2 + (j - cj) ** 2) / 8)));
  const v850 = lats.map((_, i) => lons.map((_, j) => -3 * (j - cj) * Math.exp(-((i - ci) ** 2 + (j - cj) ** 2) / 8)));
  const zero = lats.map(() => lons.map(() => 0)), rh = lats.map(() => lons.map(() => 75)), sea = lats.map(() => lons.map(() => 0));
  const lows = findLows({ msl, u850, v850, u200: u850, v200: v850, rh700: rh, lsm: sea }, lats, lons);
  assert.equal(lows[0].lat, -17); assert.equal(lows[0].lon, 155); assert.equal(lows[0].cyclonic, true, 'SH cyclonic = negative vorticity');
  const c = classifyTropical(lows, {}); assert.equal(c.scenario, 'developing tropical low'); assert.match(c.caution, /not tropical cyclone development/);
  const land = classifyTropical(findLows({ msl, u850, v850, u200: zero, v200: zero, rh700: rh, lsm: lats.map(() => lons.map(() => 1)) }, lats, lons), {});
  assert.notEqual(land.scenario, 'developing tropical low'); assert.match(land.unfavourable[0], /over land/);
  assert.match(screenLow({ over: 'sea', shear_200_850_ms: 30, rh700: 70, cyclonic: true }).reasons[0], /shear/);
  const t = trackScenarios([{ id: 'm1', points: [{ lat: -18, lon: 158 }, { lat: -22, lon: 160 }] }, { id: 'm2', points: [{ lat: -18, lon: 156 }, { lat: -26, lon: 153.5 }] }]);
  assert.equal(t.groups.length, 2); assert.deepEqual(t.groups.map(g => g.kind).sort(), ['coastal approach', 'offshore movement']); assert.match(t.note, /no average track/);
  assert.ok(TROPICAL_SCENARIOS.includes('moisture transport without cyclone development'));
  const sl = monsoonShearLine(lats.map((la) => lons.map(() => (la > -14 ? 5 : -5))), lats, lons); assert.ok(sl[0].lat < -13 && sl[0].lat > -14);
});
test('climate drivers: context only, forecasts kept for the comparison layer, no local rainfall claims', () => {
  const m = mjoContext({ phase: 5, amplitude: 1.6, source: 'BOM RMM', evidence: 'observational index' });
  assert.equal(m.layer, 'climatological context'); assert.match(m.limit, /does not predict rainfall/);
  assert.equal(mjoContext({ phase: 5, amplitude: 1.6, evidence: 'CPC forecast' }).status, 'comparison_layer_only');
  assert.equal(classifyDriverEvidence({ evidence: 'official outlook' }), 'official product (comparison layer)');
  assert.ok(DRIVERS.soi && DRIVERS.enso_oni && DRIVERS.iod_dmi && DRIVERS.mjo_rmm);
});

import { CAPABILITIES, independentOpinions, capability, FUTURE_CANDIDATES } from '../dwie/capabilities.js';
import { SOURCES } from '../dwie/registry.js';
test('capabilities: every fetchable source has a record with provenance; relatives never count as independent opinions', () => {
  for (const s of SOURCES.filter(x => ['core', 'unvalidated'].includes(x.status))) assert.ok(CAPABILITIES[s.id], `${s.id} lacks a capability record`);
  for (const c of Object.values(CAPABILITIES)) for (const k of ['resolution', 'step_h', 'horizon_d', 'licence', 'missing']) assert.ok(['live', 'docs (to confirm)'].includes(c[k].from));
  const o = independentOpinions(['ecmwf_ifs025', 'ecmwf_aifs025_single', 'gfs_seamless', 'ncep_aigfs025', 'cmc_gem_gdps']);
  assert.equal(o.independent_count, 3);
  assert.equal(capability('google_weathernext2_ensemble').operational, false); assert.equal(capability('google_weathernext2_ensemble').status, 'research');
  assert.ok(FUTURE_CANDIDATES.aurora && FUTURE_CANDIDATES.pangu_weather && FUTURE_CANDIDATES.fourcastnet && /source-classification approval/.test(FUTURE_CANDIDATES.bom_access));
});

import { sqliteD1, loadResults } from '../tools/dwie/store-ensembles.mjs';
test('ensemble storage 0004: additive columns, missing members recorded, scenario class from available members', async () => {
  const d1 = sqliteD1(':memory:');
  const n = await loadResults(d1, [join(ROOT, 'docs/dwie/live/christmas_ens1-202612141009.json'), join(ROOT, 'docs/dwie/live/christmas_ens2-202612141110.json')]);
  assert.equal(n, 6 * 2 * 9);
  const rows = d1.raw.prepare("SELECT source_id, members_available, members_missing, scenario_class, source_meta_json FROM dwie_ensemble_windows WHERE window_label LIKE '2026-12-25 midnight%' AND place = 'mooloolah_valley'").all();
  assert.equal(rows.length, 6); assert.ok(rows.every(r => r.members_missing === 0 && ['dry', 'light', 'wet', 'heavy'].includes(r.scenario_class)));
  assert.ok(JSON.parse(rows[0].source_meta_json).resolution);
  const cols = d1.raw.prepare("PRAGMA table_info(dwie_ensemble_windows)").all().map(c => c.name);
  for (const c of ['members_expected', 'members_available', 'probability_type', 'members_missing', 'scenario_class']) assert.ok(cols.includes(c), c);
});

import { leadBand, allowClaim } from '../dwie/leadtime.js';
import { assessDimension, confidenceSet, DIMENSIONS } from '../dwie/confidence.js';
import { convectionAssessment } from '../dwie/convection.js';
test('lead time: specificity falls with lead; storm timing and exact amounts refused at range', () => {
  assert.equal(leadBand(3).band, '0–6 hours'); assert.equal(leadBand(260).band, '8–15 days'); assert.equal(leadBand(1000).band, 'beyond 30 days');
  assert.equal(allowClaim(260, { kind: 'storm_timing', resolution: 'part of day' }).allowed, false);
  assert.equal(allowClaim(12, { kind: 'storm_timing', resolution: 'hour' }).allowed, false);
  assert.equal(allowClaim(4, { kind: 'storm_timing', resolution: 'hour' }).allowed, true);
  assert.equal(allowClaim(400, { kind: 'rain_amount', form: 'exact' }).allowed, false);
  assert.equal(allowClaim(12, { kind: 'storm_location', resolution: 'suburb' }).allowed, false);
});
test('confidence: qualitative only, separate dimensions, broad pattern can be high while initiation is low', () => {
  const ev = { independentFamilies: 4, agreeingFamilies: 4, spread: 'small' };
  const syn = assessDimension('synoptic pattern', { leadH: 36, ...ev }), init = assessDimension('initiation', { leadH: 36, ...ev });
  assert.equal(syn.level, 'high'); assert.equal(init.level, 'low'); assert.match(init.reason, /lead time/);
  assert.equal(assessDimension('storm timing', { leadH: 260, ...ev }).level, 'very low');
  assert.equal(assessDimension('established scientific performance', { leadH: 6, ...ev }).level, 'insufficient evidence');
  const all = confidenceSet({ default: ev }, 260); assert.equal(all.length, DIMENSIONS.length);
  assert.ok(all.every(a => typeof a.level === 'string' && !/%/.test(a.level)));
  assert.equal(assessDimension('temperature', { leadH: 36, independentFamilies: 4, agreeingFamilies: 1, spread: 'large' }).level, 'low');
});
test('convection: supporting and limiting factors both reported; high CAPE with a cap is not a storm forecast', () => {
  const parcel = parcelDiagnostics(synth(), 0, 230), prof = buildProfileV2(synth(), 0, 230);
  const capped = convectionAssessment({ parcel: { ...parcel, parcels: { ...parcel.parcels, ml100: { ...parcel.parcels.ml100, cape_jkg: 2500, cin_jkg: -150 } } }, cell: { mfc925_g_kg_day: -20, shear_ms: 6 } });
  assert.equal(capped.assessments.initiation, 'limited'); assert.ok(capped.limiting.some(x => /capping/.test(x)) && capped.limiting.some(x => /triggering/.test(x)));
  assert.match(capped.caution, /not a prediction/);
  const ok = convectionAssessment({ parcel: { ...parcel, parcels: { ...parcel.parcels, ml100: { ...parcel.parcels.ml100, cape_jkg: 1800, cin_jkg: -10 } } }, prof, cell: { mfc925_g_kg_day: 40, shear_ms: 20 } });
  assert.ok(ok.supporting.some(x => /moisture depth \d+ m/.test(x)));
  assert.ok(convectionAssessment({ parcel }).unknown.includes('moisture depth'));
  assert.equal(ok.assessments.initiation, 'supported'); assert.equal(ok.assessments.organisation, 'organised storms possible');
  assert.match(ok.assessments.heavy_rain, /insufficient evidence/);
});

import { createHash } from 'node:crypto';
test('freeze integrity: frozen methods are byte-identical to their recorded checksums', () => {
  const h = (f) => createHash('sha256').update(readFileSync(join(ROOT, f))).digest('hex');
  assert.equal(h('dwie/terrain.js'), '55c64aa3bf2e6bf030df5ddded35165af1c39637dfaba969244126f0e783ea5f', 'terrain-day-1');
  const doc = readFileSync(join(ROOT, 'docs/dwie/phase4/parcel-research.md'), 'utf8').match(/SHA-256 `([0-9a-f]{64})`/)[1];
  assert.equal(h('dwie/parcelx.js'), doc, 'blml-1');
  const fz = JSON.parse(readFileSync(join(ROOT, 'docs/dwie/christmas/FROZEN.json'), 'utf8'));
  for (const v of fz.versions) {
    assert.equal(h(`docs/dwie/christmas/investigation-${v.version}.json`), v.json_sha256, `Christmas ${v.version} json`);
    assert.equal(h(`docs/dwie/christmas/investigation-${v.version}.md`), v.md_sha256, `Christmas ${v.version} md`);
    assert.equal(v.bom_retrieved_before_freeze, false);
  }
});

import { intakeEvidence, EVIDENCE_CLASSES, MISSING_INPUTS } from '../dwie/intake2.js';
test('intake 2: evidence classes, OCR caution, forbidden inferences, comparison-layer forecasts, missing inputs kept', () => {
  assert.equal(Object.keys(EVIDENCE_CLASSES).length, 9);
  const fx = intakeEvidence({ evidence_class: 'external_forecast_screenshot', evidence_ref: 'SYNTHETIC-1', source_identity: 'some forecast app (synthetic)', user_context: 'test', observed_or_published_utc: '2026-12-15T00:00Z', extracted_values: [{ variable: 'max_c', value: 30, extraction_confidence: 'medium' }] });
  assert.equal(fx.record.independent_forecast_use, 'never (comparison layer only)'); assert.match(fx.record.extracted_values[0].reading, /may contain errors/);
  assert.match(intakeEvidence({ evidence_class: 'radar_screenshot', evidence_ref: 'S2', source_identity: 'x', extracted_values: [{ variable: 'hail_size_cm', value: 3, extraction_confidence: 'low' }] }).problems[0], /not inferable/);
  assert.match(intakeEvidence({ evidence_class: 'user_report', evidence_ref: 'S3', source_identity: 'x', extracted_values: [{ variable: 'storm_track_deg', value: 90, extraction_confidence: 'low' }] }).problems[0], /not inferable/);
  assert.match(intakeEvidence({ evidence_class: 'satellite_screenshot', evidence_ref: 'S4', source_identity: 'x' }).problems[0], /satellite identity/);
  const st = intakeEvidence({ evidence_class: 'usq_agplot_screenshot', evidence_ref: 'SYNTHETIC-USQ', source_identity: 'USQ Ag Plot (SYNTHETIC)', user_context: 'synthetic', observed_or_published_utc: '2026-12-10T04:00Z', retrieval_utc: '2026-12-10T04:10Z', place: 'USQ', latitude: -27.6, longitude: 151.93, content_sha256: 'b'.repeat(64),
    extracted_values: [{ variable: 'temperature_c', value: 29, extraction_confidence: 'high' }] }, { now: Date.parse('2026-12-15T00:00Z') });
  assert.equal(st.problems.length, 0); assert.match(st.record.validation_use, /excluded/);
  assert.ok(MISSING_INPUTS.every(m => m.status === 'not supplied'));
});

import { investigationView, chartSpecOk, SECTIONS } from '../dwie/interface.js';
test('interface: read-only view from a frozen record, warnings separate, BOM pending, charts must be fully labelled', () => {
  const inv = JSON.parse(readFileSync(join(ROOT, 'docs/dwie/christmas/investigation-v2.json'), 'utf8'));
  const v = investigationView(inv, { place: 'mooloolah_valley' });
  assert.equal(v.experimental, true); assert.equal(v.official_warnings.displayed_separately, true);
  assert.equal(v.sections.independent_vs_bom.status, 'pending'); assert.equal(Object.keys(v.sections).length, SECTIONS.length);
  assert.match(v.copy_summary, /^Mooloolah Valley, 2026-12-25 \(experimental, low confidence\)/);
  assert.equal(v.sections.scientific_accuracy.status, 'not available');
  assert.deepEqual(chartSpecOk({ model: 'ecmwf_ifs025', valid_utc: 'x', init_utc: 'y', resolution: '0.25°', units: 'mm' }).missing, ['limitations']);
  const before = JSON.stringify(inv); investigationView(inv, { place: 'toowoomba' }); assert.equal(JSON.stringify(inv), before, 'read-only');
});

import { checkWorkflow } from '../tools/dwie/check_workflow_safeguards.mjs';
test('workflow safeguards: DWIE workflows pass; the checker catches the PR #33 issue types', () => {
  for (const wf of ['dwie-archive.yml', 'dwie-igra2.yml', 'dwie-probe.yml']) { const r = checkWorkflow(readFileSync(join(ROOT, '.github/workflows', wf), 'utf8'), wf); assert.ok(r.ok, `${wf}: ${r.findings.join('; ')}`); }
  const bad = "on:\n  workflow_dispatch:\njobs:\n  x:\n    steps:\n      - run: python -u tools/synoptic/preserve.py\n      - run: node tools/dwie/ledger-cli.mjs reserve-archive a 1 b\n      - run: echo '{}' > data/synoptic/preserve-report.json\n      - run: node tools/dwie/ledger-cli.mjs settle-archive a r.json\n      - run: git push || true\n";
  const r = checkWorkflow(bad);
  for (const re of [/not preceded by a ledger reservation/, /settle step does not run on failure/, /branch-head sync/, /\|\| true/, /empty report/]) assert.ok(r.findings.some(f => re.test(f)), re);
});
