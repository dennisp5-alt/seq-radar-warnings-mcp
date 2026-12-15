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
