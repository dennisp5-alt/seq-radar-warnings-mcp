// DWIE Phase 3 (owner-approved 14 Dec 2026): durable accounting, isolated Worker, ensembles windows, intake, etc.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Ledger, MemoryStore, emptyDoc, AccountingError, RESERVATION_TTL_MS } from '../dwie/ledger.js';
import { GitHubStore } from '../tools/dwie/gh-store.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const T0 = Date.parse('2026-12-14T10:00Z');

test('ledger: reservations are atomic under overlapping runs (compare-and-swap retries)', async () => {
  // Phase 4: single reservations above the 300/hour limit are no longer possible, so the day starts with 1,200 already
  // settled (earlier runs) and the overlapping runs reserve 250 and 100; the CAS property tested is unchanged.
  const start = emptyDoc(); start.api.days['2026-12-14'] = { used_weighted: 1200, runs: ['earlier'], observations: [], cooldown_until: null };
  const store = new MemoryStore(start);
  // Interleave: A reads, B reads and writes, A's write must conflict and retry against B's state.
  const realWrite = store.write.bind(store); let first = true;
  const A = new Ledger(store, { now: () => T0 }), B = new Ledger(store, { now: () => T0 });
  store.write = async (doc, rev, l) => { if (first && l.includes('run-A')) { first = false; await B.reserve({ run_id: 'run-B-0001', kind: 'api', amount: 250, env: 'b' }); } return realWrite(doc, rev, l); };
  await assert.rejects(A.reserve({ run_id: 'run-A-0001', kind: 'api', amount: 100, env: 'a' }), /experimental API ceiling: 1450/);
  const doc = await A.snapshot();
  assert.deepEqual(Object.keys(doc.reservations), ['run-B-0001']);
});

test('ledger: idempotent reserve and settle; unique request ids; actual recorded even above the reservation', async () => {
  const L = new Ledger(new MemoryStore(), { now: () => T0 });
  const r1 = await L.reserve({ run_id: 'actions:1:profiles:1', kind: 'api', amount: 90, env: 'x' });
  const r2 = await L.reserve({ run_id: 'actions:1:profiles:1', kind: 'api', amount: 90, env: 'x' });
  assert.equal(r2.reused, true); assert.equal(r1.created_utc, r2.created_utc);
  await assert.rejects(L.settle({ run_id: 'actions:1:profiles:1', actual: 5, requests: [{ id: 'q1' }, { id: 'q1' }] }), /duplicate request id/);
  await L.settle({ run_id: 'actions:1:profiles:1', actual: 95.5, requests: [{ id: 'q1' }, { id: 'q2' }] });
  const again = await L.settle({ run_id: 'actions:1:profiles:1', actual: 95.5 });
  assert.equal(again.reused, true);
  const d = await L.snapshot();
  assert.equal(d.api.days['2026-12-14'].used_weighted, 95.5, 'settled once, never double-counted');
  await assert.rejects(L.reserve({ run_id: 'actions:1:profiles:1', kind: 'api', amount: 10, env: 'x' }), /already settled/);
});

test('ledger: open reservations count in full; abandoned ones stay counted until reconciled', async () => {
  // Phase 4: amounts kept under the 300/hour limit; the day starts with 1,000 settled. Same properties as Phase 3.
  const start = emptyDoc(); start.api.days['2026-12-14'] = { used_weighted: 1000, runs: ['earlier'], observations: [], cooldown_until: null };
  let t = T0; const store = new MemoryStore(start);
  const L = new Ledger(store, { now: () => t });
  await L.reserve({ run_id: 'crashed-run-1', kind: 'api', amount: 290, env: 'x' });
  t += 61 * 60e3;   // outside the hourly window, so only the daily ceiling can refuse
  await assert.rejects(L.reserve({ run_id: 'second-run-1', kind: 'api', amount: 250, env: 'x' }), /1290 used or reserved/);
  t += RESERVATION_TTL_MS;
  const d = await L.snapshot();
  assert.equal(d.reservations['crashed-run-1'].status, 'abandoned');
  assert.equal(Ledger.apiUse(d, '2026-12-14'), 1290, 'unknown usage is assumed spent');
  await L.reconcile({ run_id: 'crashed-run-1', actual: 120, evidence: 'run log shows 3 requests' });
  assert.equal(Ledger.apiUse(await L.snapshot(), '2026-12-14'), 1120);
});

test('ledger: fails closed when the ledger cannot be read or written', async () => {
  const store = new MemoryStore(); const L = new Ledger(store, { now: () => T0 });
  store.fail = 'read';
  await assert.rejects(L.reserve({ run_id: 'run-x-0001', kind: 'api', amount: 10, env: 'x' }), (e) => e instanceof AccountingError && /failing closed/.test(e.message));
  store.fail = null; await L.reserve({ run_id: 'run-y-0001', kind: 'api', amount: 10, env: 'x' });
  store.fail = 'write';
  await assert.rejects(L.settle({ run_id: 'run-y-0001', actual: 10 }), /failing closed/);
  store.fail = null;
  assert.equal((await L.snapshot()).reservations['run-y-0001'].status, 'open', 'an unwritten settle leaves the reservation open and counted');
  assert.throws(() => new GitHubStore({ token: '' }), /no GitHub token/);
});

test('ledger: archive bytes use the same reservation rules', async () => {
  const doc = emptyDoc(); doc.archive.used_bytes = 18.74e9;
  const L = new Ledger(new MemoryStore(doc), { now: () => T0 });
  await assert.rejects(L.reserve({ run_id: 'archive:9:final', kind: 'archive', amount: 1.3e9, env: 'x' }), /archive allowance/);
  await L.reserve({ run_id: 'archive:9:final', kind: 'archive', amount: 1.2e9, env: 'x' });
  await L.settle({ run_id: 'archive:9:final', actual: 1.1e9 });
  assert.equal((await L.snapshot()).archive.used_bytes, 18.74e9 + 1.1e9);
});

test('ledger: the GitHub store updates the ref fast-forward only, so a concurrent writer causes a conflict', async () => {
  const calls = [];
  const fake = async (url, o) => {
    calls.push([o.method, url.replace(/^.*\/repos\/[^/]+\/[^/]+/, '')]);
    const ok = (code, j) => ({ status: code, text: async () => JSON.stringify(j) });
    if (o.method === 'PATCH') { const b = JSON.parse(o.body); assert.equal(b.force, false); return ok(422, { message: 'Update is not a fast forward' }); }
    if (url.includes('/git/commits/')) return ok(200, { tree: { sha: 't' } });
    return ok(201, { sha: 's' });
  };
  const s = new GitHubStore({ token: 't', fetchImpl: fake });
  assert.deepEqual(await s.write({}, 'parent'), { ok: false, conflict: true });
  assert.ok(calls.some(([m, u]) => m === 'PATCH' && u === '/git/refs/heads/dwie-ledger'));
});

test('workflows: archive batches reserve in the ledger before downloading and settle after; live checks carry a token', () => {
  const y = readFileSync(join(ROOT, '.github/workflows/dwie-archive.yml'), 'utf8');
  assert.ok(y.indexOf('reserve-archive') < y.indexOf('python -u tools/synoptic/preserve.py') && y.indexOf('python -u tools/synoptic/preserve.py') < y.indexOf('settle-archive'));
  assert.ok(!/docs\/dwie\/archive\/ledger\.json/.test(y.split('Batch report')[0]), 'the working-branch ledger file no longer decides the allowance');
  const p = readFileSync(join(ROOT, '.github/workflows/dwie-probe.yml'), 'utf8');
  assert.match(p, /GH_TOKEN/); assert.ok(!/docs\/dwie\/budget/.test(p));
  const live = readFileSync(join(ROOT, 'tools/dwie/live.mjs'), 'utf8');
  assert.ok(live.indexOf('ledger.reserve(') < live.indexOf('await guard.start()'));
});

import { parseMembers, accumulate, calendarDayAest, bomDayEnding, extremes } from '../dwie/ensembles.js';
function ens3h(stepH) {
  const time = Array.from({ length: 48 / stepH + 1 }, (_, i) => new Date(Date.parse('2026-12-24T00:00Z') + i * stepH * 3600e3).toISOString().slice(0, 16));
  const hourly = { time, precipitation: time.map(() => 1), precipitation_member01: time.map(() => 2) };
  return parseMembers({ hourly }, 'ncep_gefs05');
}
test('ensembles: accumulation windows report the actual native window', () => {
  const c = accumulate(ens3h(3), calendarDayAest('2026-12-25'));
  assert.equal(c.exact, false); assert.equal(c.actual.start_aest, '2026-12-25 01:00'); assert.equal(c.actual.end_aest, '2026-12-26 01:00');
  assert.match(c.limitation, /24 h/); assert.equal(c.median_mm, 12, '8 steps x 1 mm and 8 x 2 mm: median of {8, 16}');
  const b = accumulate(ens3h(3), bomDayEnding('2026-12-25'));
  assert.equal(b.actual.end_aest, '2026-12-25 10:00');
  const h1 = accumulate(ens3h(1), calendarDayAest('2026-12-25'));
  assert.equal(h1.exact, true); assert.equal(h1.limitation, null);
  assert.equal(c.probability_type, 'raw member fraction (uncalibrated)');
  assert.equal(extremes([1, 2, 80]).members_ge_high, 1);
});

import { labelProfile } from '../dwie/soundings.js';
test('soundings: model profiles can never be labelled observed soundings', () => {
  assert.equal(labelProfile({ kind: 'model_profile', model: 'ecmwf_ifs025' }).kind, 'model_profile');
  assert.throws(() => labelProfile({ kind: 'observed_sounding', model: 'gfs_global', wmo: '94578', release_utc: 'x', archive: 'IGRA2' }), /names a model/);
  assert.throws(() => labelProfile({ kind: 'observed_sounding', wmo: '94578', release_utc: '2026-12-09T23:00Z', archive: 'open-meteo' }), /not a radiosonde archive/);
  assert.throws(() => labelProfile({ kind: 'observed_sounding', wmo: '94578' }), /missing release_utc, archive/);
  assert.throws(() => labelProfile({ kind: 'observed_sounding_please' }), /must name its model/);
  const ok = labelProfile({ kind: 'observed_sounding', wmo: '94578', release_utc: '2026-12-09T23:00Z', archive: 'COD' });
  assert.equal(ok.kind, 'observed_sounding'); assert.match(ok.caveats.join(), /third-party/);
});

import { terrainAdjustT2, TERRAIN_METHOD } from '../dwie/terrain.js';
test('terrain-day-1: daytime only, 6.5 K/km, no dew point, frozen constants', () => {
  assert.deepEqual({ ...TERRAIN_METHOD }, { id: 'terrain-day-1', lapse_k_per_km: 6.5, aest_hours: [10, 16], max_abs_dz_m: 600, frozen_utc: '2026-12-14T10:30Z' });
  const day = terrainAdjustT2({ t2: 30, modelHeightM: 473, stationHeightM: 641, validUtc: '2026-12-10T03:00Z' });   // 1 pm AEST
  assert.equal(day.adjusted, true); assert.equal(day.delta_c, -1.09); assert.equal(day.t2, 28.91);
  const night = terrainAdjustT2({ t2: 18, modelHeightM: 473, stationHeightM: 641, validUtc: '2026-12-10T18:00Z' }); // 4 am AEST
  assert.equal(night.adjusted, false); assert.equal(night.t2, 18); assert.match(night.reason, /night/);
  assert.equal(terrainAdjustT2({ t2: 20, modelHeightM: 100, stationHeightM: 900, validUtc: '2026-12-10T03:00Z' }).adjusted, false);
  assert.equal(terrainAdjustT2({ t2: 20, modelHeightM: 100, stationHeightM: 200, validUtc: '2026-12-10T07:00Z' }).adjusted, false, '5 pm is outside');
  assert.ok(!('td2' in day) && !/dew/.test(JSON.stringify(Object.keys(day))), 'no dew-point output');
});

import { compareScenarios, persistence } from '../dwie/scenarios.js';
test('scenarios: dry vs wet is a scenario difference; heavy rain and deep lows are kept as alternatives', () => {
  const m = [
    { source: 'ecmwf_ifs025', rain: { mv: { d25: 14.5 }, twb: { d25: 0 } }, msl_min: { cs: 1001.7 } },
    { source: 'gfs_seamless', rain: { mv: { d25: 0 }, twb: { d25: 0.3 } }, msl_min: { cs: 1005.9 } },
    { source: 'ncep_aigfs025', rain: { mv: { d25: 30 }, twb: { d25: 0.2 } }, msl_min: { cs: 998.5 } },
  ];
  const r = compareScenarios(m, { places: ['mv', 'twb'], days: ['d25'], offshore: ['cs'] });
  assert.equal(r.rain['mv|d25'].kind, 'scenario'); assert.equal(r.rain['twb|d25'].kind, 'agree');
  assert.ok(r.alternatives.some(a => a.type === 'heavy rain' && a.source === 'ncep_aigfs025'));
  assert.ok(r.alternatives.some(a => /tropical/.test(a.type) && a.hpa === 998.5));
  assert.equal(r.pressure.cs.kind, 'scenario');
  const p = persistence([{ source: 'ecmwf_ifs025', rain: { mv: { d25: 0.2 } } }], [m[0]], { places: ['mv'], days: ['d25'] });
  assert.equal(p.ecmwf_ifs025.unchanged_share, 0); assert.match(p.ecmwf_ifs025.changed[0], /dry → wet/);
});

import { sqliteD1, loadResults } from '../tools/dwie/store-ensembles.mjs';
test('ensemble windows: stored by family, cycle, place, lead and retrieval; raw probabilities only', async () => {
  const d1 = sqliteD1(':memory:');
  const n = await loadResults(d1, [join(ROOT, 'docs/dwie/live/christmas_ens1-202612141009.json')]);
  assert.equal(n, 3 * 2 * 9);
  const row = d1.raw.prepare("SELECT * FROM dwie_ensemble_windows WHERE source_id='ncep_gefs05' AND place='toowoomba' AND window_label LIKE '2026-12-25 midnight%'").get();
  assert.equal(row.family, 'noaa'); assert.ok(row.lead_h_start > 250 && row.lead_h_start < 270, String(row.lead_h_start)); assert.equal(row.exact, 0);
  assert.throws(() => d1.raw.prepare("UPDATE dwie_ensemble_windows SET probability_type='calibrated' WHERE source_id='ncep_gefs05'").run(), /CHECK/);
  assert.equal(await loadResults(d1, [join(ROOT, 'docs/dwie/live/christmas_ens1-202612141009.json')]), n, 'idempotent (INSERT OR IGNORE)');
  assert.equal(d1.raw.prepare('SELECT COUNT(*) c FROM dwie_ensemble_windows').get().c, n);
});

import { intakeScreenshot } from '../dwie/intake.js';
test('intake: screenshot provenance, QC and exclusions; photos cannot give storm tracks', () => {
  const base = { item_id: 'synthetic-1', supplied_by: 'test', source_identity: 'USQ WeatherMation (SYNTHETIC TEST)', source_kind: 'usq_weathermation',
    observed_or_published_utc: '2026-12-10T04:00Z', retrieval_utc: '2026-12-10T04:20Z', place: 'Toowoomba (USQ)', latitude: -27.6, longitude: 151.93,
    content_ref: 'synthetic', content_sha256: 'a'.repeat(64), user_context: 'synthetic test record',
    extracted_values: [{ variable: 'temperature_c', value: 29.1, unit: '°C', extraction_confidence: 'high' }, { variable: 'dew_point_c', value: 17.4, unit: '°C', extraction_confidence: 'medium' }] };
  const r = intakeScreenshot(base, { now: Date.parse('2026-12-14T00:00Z'), nearestStation: { name: 'Toowoomba AWS', distance_km: 2, valid_utc: '2026-12-10T04:00Z', values: { temperature_c: 28.5, dew_point_c: 21.2 } } });
  assert.deepEqual(r.problems, []);
  assert.equal(r.record.item.independent_eligible, false); assert.equal(r.record.item.reliability, 'unverified', 'a failed QC check caps reliability');
  assert.match(r.record.validation_use, /excluded/); assert.ok(r.record.qc_findings.some(c => !c.pass && /vs Toowoomba AWS/.test(c.check)));
  assert.match(intakeScreenshot({ ...base, extracted_values: [{ variable: 'temperature_c', value: 29, extraction_confidence: 'sure' }] }).problems.join(), /extraction confidence/);
  assert.match(intakeScreenshot({ ...base, retrieval_utc: '2026-12-10T03:00Z' }).problems.join(), /retrieved before/);
  const photo = intakeScreenshot({ ...base, source_kind: 'eyewitness', media: 'photo', extracted_values: [{ variable: 'storm_distance_km', value: 10, extraction_confidence: 'low' }] });
  assert.match(photo.problems.join(), /cannot be taken from a photograph/);
});
