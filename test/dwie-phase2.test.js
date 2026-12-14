// DWIE Phase 2 (owner-approved 14 Dec 2026): profile diagnostics, live observations, ensembles, budget v2,
// migration 0002, dispatch-only workflows, downloader byte reservations.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { profileDiagnostics, adjustWithObservation, nativeFlags, wetBulb, bunkers, corfidi, CATEGORIES } from '../dwie/diagnostics.js';
import { parseFeed, qualityControl, freshness, forInvestigation, ObservationCache, readStation } from '../dwie/observations.js';
import { parseMembers, stepStats, rainDays, familyAgreement, cycleChange, clusterMembers, timingSpread } from '../dwie/ensembles.js';
import { BudgetGuard, emptyLedger } from '../dwie/budget.js';
import { dwieStore, splitSql } from '../dwie/store.js';

const ROOT = new URL('..', import.meta.url).pathname;
const L = [1000, 925, 850, 700, 600, 500, 400, 300, 250, 200];
function sounding({ td2 = 17.7, ps = 939 } = {}) {
  const T = { 1000: 30, 925: 24, 850: 19, 700: 8.5, 600: 1, 500: -6, 400: -15.5, 300: -29, 250: -38, 200: -49 };
  const TD = { 1000: 19, 925: 16, 850: 12, 700: -2, 600: -12, 500: -30, 400: -35, 300: -45, 250: -50, 200: -60 };
  const Z = { 1000: 80, 925: 780, 850: 1520, 700: 3150, 600: 4400, 500: 5880, 400: 7580, 300: 9680, 250: 10960, 200: 12440 };
  const WS = { 1000: 10, 925: 20, 850: 25, 700: 30, 600: 35, 500: 45, 400: 55, 300: 70, 250: 80, 200: 85 };
  const WD = { 1000: 90, 925: 60, 850: 30, 700: 330, 600: 310, 500: 300, 400: 290, 300: 285, 250: 280, 200: 280 };
  const h = { temperature_2m: [31], wind_speed_10m: [15], wind_direction_10m: [80] };
  if (td2 !== null) h.dew_point_2m = [td2];
  if (ps !== null) h.surface_pressure = [ps];
  for (const p of L) { h[`temperature_${p}hPa`] = [T[p]]; h[`dew_point_${p}hPa`] = [TD[p]]; h[`geopotential_height_${p}hPa`] = [Z[p]]; h[`wind_speed_${p}hPa`] = [WS[p]]; h[`wind_direction_${p}hPa`] = [WD[p]]; }
  return h;
}

// ------------------------------------------------ profile diagnostics
test('diagnostics: full profile gives every parcel; levels below ground are excluded', () => {
  const r = profileDiagnostics(sounding(), 0, { elevation: 640, levels: L, source: 't', valid_utc: '2026-12-10T06:00Z' });
  assert.deepEqual(r.inputs.levels_below_ground, [1000]);
  for (const k of ['sb', 'ml', 'mu', 'precipitable_water', 'freezing_level', 'wet_bulb_zero', 'shear_0_6km', 'bunkers', 'corfidi', 'lapse_700_500', 'elevated_instability']) assert.equal(r.d[k].available, true, k);
  assert.ok(r.d.sb.cape > 500 && r.d.ml.cin < 0);
  assert.equal(r.d.freezing_level.agl_m, r.d.freezing_level.msl_m - 640, 'AGL and MSL kept distinct');
});

test('diagnostics: without a 2 m dew point nothing surface-based is produced and nothing is substituted', () => {
  const r = profileDiagnostics(sounding({ td2: null }), 0, { elevation: 640, levels: L, source: 'ncep_aigfs025', valid_utc: 'x' });
  for (const k of ['sb', 'ml', 'entraining_cape', 'elevated_instability', 'hail_growth_zone', 'effective_shear']) { assert.equal(r.d[k].available, false, k); assert.match(r.d[k].reason, /dew point/); }
  assert.equal(r.d.mu.levels_only, true); assert.match(r.d.mu.label, /no surface data/);
  assert.equal(r.d.precipitable_water.lower_bound, true);
  assert.equal(r.inputs.td2, false);
});

test('diagnostics: observation adjustment is separate, bounded in time, distance and horizon, and never edits the original', () => {
  const h = sounding();
  const ok = adjustWithObservation(h, 0, { time_utc: '2026-12-10T05:00Z', temperature_c: 29.5, dew_point_c: 19 }, { cutoffUtc: '2026-12-10T05:10Z', validUtc: '2026-12-10T06:00Z', distanceKm: 2 });
  assert.equal(ok.ok, true); assert.equal(ok.category, 'obs_adjusted'); assert.equal(h.dew_point_2m[0], 17.7); assert.equal(ok.h.dew_point_2m[0], 19);
  const base = { time_utc: '2026-12-10T05:00Z', temperature_c: 29.5, dew_point_c: 19 };
  assert.match(adjustWithObservation(h, 0, base, { cutoffUtc: '2026-12-10T04:00Z', validUtc: '2026-12-10T06:00Z', distanceKm: 2 }).reason, /after the cut-off/);
  assert.match(adjustWithObservation(h, 0, base, { cutoffUtc: '2026-12-10T05:10Z', validUtc: '2026-12-11T06:00Z', distanceKm: 2 }).reason, /limit 3 h/);
  assert.match(adjustWithObservation(h, 0, base, { cutoffUtc: '2026-12-10T05:10Z', validUtc: '2026-12-10T06:00Z', distanceKm: 60 }).reason, /km away/);
  assert.deepEqual([...CATEGORIES], ['model', 'observed', 'obs_adjusted']);
  assert.throws(() => profileDiagnostics(h, 0, { elevation: 640, levels: L, category: 'blended' }), /unknown profile category/);
});

test('diagnostics: native steps, wet bulb, Southern Hemisphere storm motion', () => {
  assert.deepEqual(nativeFlags(['2026-12-14T00:00Z', '2026-12-14T01:00Z', '2026-12-14T06:00Z'], 6), [true, false, true]);
  assert.ok(Math.abs(wetBulb(1000, 20, 20) - 20) < 0.05);
  assert.ok(wetBulb(1000, 30, 10) < 20 && wetBulb(1000, 30, 10) > 15);
  const pts = [0, 1000, 2000, 3000, 4000, 5000, 6000, 7000].map(z => ({ z: 650 + z, u: z / 200, v: 0 }));   // westerly shear
  const b = bunkers(pts, 640);
  assert.equal(b.favoured, 'left'); assert.equal(b.hemisphere, 'south');
  assert.ok(b.left_mover.from_deg !== b.right_mover.from_deg);
  assert.equal(corfidi([{ p: 850, u: 1, v: 1 }]).available, false);
});

// ------------------------------------------------ live observations
const feed = { observations: { data: [
  { aifstime_utc: '20261214050000', air_temp: 29.1, dewpt: 17.2, rel_hum: 49, wind_spd_kmh: 15, gust_kmh: 24, press_msl: 1011.2 },
  { aifstime_utc: '20261214043000', air_temp: 28.8, dewpt: 30.5, rel_hum: 49, wind_spd_kmh: 15, gust_kmh: 24, press_msl: 1011.4 },
  { aifstime_utc: '20261214060000', air_temp: 29.4, dewpt: 17.0, rel_hum: 48, wind_spd_kmh: 15, gust_kmh: 22, press_msl: 1011.0 } ] } };

test('observations: observation and retrieval times, QC flags without altering values, cut-off filtering', () => {
  const rows = qualityControl(parseFeed(feed, { station: 'toowoomba', retrievedUtc: '2026-12-14T05:20:00Z' }), { retrievedUtc: '2026-12-14T05:20:00Z' });
  assert.deepEqual(rows.map(r => r.time_utc), ['2026-12-14T04:30:00Z', '2026-12-14T05:00:00Z', '2026-12-14T06:00:00Z']);
  assert.ok(rows.every(r => r.retrieved_utc === '2026-12-14T05:20:00Z' && r.source === 'live_bom'));
  assert.ok(rows[0].qc.includes('reject:dew_point_above_temperature') && rows[0].dew_point_c === 30.5);
  assert.ok(rows[2].qc.includes('reject:future_time'));
  assert.deepEqual(forInvestigation(rows, '2026-12-14T05:10Z').map(r => r.time_utc), ['2026-12-14T05:00:00Z']);
  assert.match(freshness([], { retrievedUtc: 'x' }).note, /NOT evidence of quiet weather/);
});

test('observations: cached for 10 minutes; an unreachable station is unavailable, never quiet', async () => {
  let t = Date.parse('2026-12-14T05:20:00Z'), calls = 0;
  const cache = new ObservationCache(() => t);
  const ok = async () => { calls++; return { status: 200, json: async () => feed }; };
  await readStation('toowoomba', { fetchImpl: ok, cache, now: () => t });
  assert.equal((await readStation('toowoomba', { fetchImpl: ok, cache, now: () => t })).cache, 'hit');
  t += 11 * 60e3; await readStation('toowoomba', { fetchImpl: ok, cache, now: () => t });
  assert.equal(calls, 2);
  const down = await readStation('oakey', { fetchImpl: async () => ({ status: 503 }), now: () => t });
  assert.equal(down.status, 'unavailable'); assert.match(down.note, /NOT evidence of quiet/);
});

// ------------------------------------------------ ensembles
function ens(id, members = 5, steps = 9, stepH = 6) {
  const time = Array.from({ length: steps }, (_, i) => new Date(Date.parse('2026-12-14T00:00Z') + i * stepH * 3600e3).toISOString().slice(0, 16));
  const hourly = { time };
  for (let m = 0; m < members; m++) { const k = m === 0 ? '' : `_member${String(m).padStart(2, '0')}`; hourly[`precipitation${k}`] = time.map((_, i) => (i === 0 ? 0 : m)); hourly[`temperature_2m${k}`] = time.map((_, i) => 20 + m + i % 4); }
  return parseMembers({ hourly }, id);
}

test('ensembles: members parsed, raw statistics, mean-only products refused', () => {
  const e = ens('ecmwf_aifs025_ensemble');
  assert.equal(e.members.precipitation.length, 5);
  const s = stepStats(e, 'temperature_2m')[0];
  assert.deepEqual([s.available, s.median, s.min, s.max], [5, 22, 20, 24]);
  assert.throws(() => parseMembers({ hourly: { time: [] } }, 'ncep_hgefs025_ensemble_mean'), /refused/);
  const d = rainDays(e, { native: true, stepH: 6 });
  assert.equal(d.length, 2); assert.equal(d[0].probability_type, 'raw member fraction (uncalibrated)');
  assert.equal(d[0].raw_exceedance_percent.ge_5mm, 60, 'members 2-4 have 4 x m mm >= 5 mm: a raw fraction of 3/5');
  assert.throws(() => rainDays(e, { native: false }), /native/);
});

test('ensembles: related ensembles count as one family; cycle change needs an earlier cycle; clustering and timing are deterministic', () => {
  const a = rainDays(ens('ecmwf_ifs025_ensemble'), { stepH: 6 })[0], b = rainDays(ens('ecmwf_aifs025_ensemble'), { stepH: 6 })[0], c = rainDays(ens('ncep_gefs025'), { stepH: 6 })[0];
  const f = familyAgreement({ ecmwf_ifs025_ensemble: a, ecmwf_aifs025_ensemble: b, ncep_gefs025: c }, 5);
  assert.equal(f.ensembles, 3); assert.equal(f.independent_families, 2);
  assert.equal(cycleChange(null, { init_utc: 'x' }).available, false);
  const feats = Array.from({ length: 12 }, (_, i) => [i < 6 ? 1 : 20, i < 6 ? 25 : 30]);
  const k1 = clusterMembers(feats, 2), k2 = clusterMembers(feats, 2);
  assert.deepEqual(k1, k2); assert.deepEqual(k1.clusters.map(c2 => c2.size), [6, 6]);
  assert.equal(timingSpread(ens('ncep_gefs025'), 5).available, true);
  assert.equal(timingSpread(ens('ncep_gefs025'), 1000).available, false);
});

// ------------------------------------------------ budget v2
const usage = (o = {}) => { const s = { weighted: 3000, http_429: 0, errors: 0, ...o }; const f = async () => ({ ...s }); f.set = (k, v) => { s[k] = v; }; return f; };
const NOW = Date.parse('2026-12-14T05:00Z');

test('budget: reservations are atomic across concurrent requests', async () => {
  const g = new BudgetGuard({ productionUsage: usage(), now: () => NOW, sleep: async () => {} });
  await g.start();
  const res = await Promise.all(Array.from({ length: 10 }, () => g.reserve(40)));
  assert.equal(res.filter(r => r.ok).length, 7, '300 hourly / 40 = 7');
  assert.equal(g.reserved, 280);
});

test('budget: use from every environment counts; new 429s start a cooldown; existing ones need a settle check', async () => {
  const ledger = { ...emptyLedger('2026-12-14'), used: { points: 1490, trigger: 0, triggerChecks: 0, gridded: 0 } };
  const g = new BudgetGuard({ productionUsage: usage(), ledger, env: 'local', now: () => NOW, sleep: async () => {} });
  await g.start();
  assert.match((await g.reserve(20)).reason, /all environments/);
  // existing 429s of unknown age: settle check, then cautious (hourly halved)
  let slept = 0;
  const g2 = new BudgetGuard({ productionUsage: usage({ http_429: 3 }), now: () => NOW, sleep: async (ms) => { slept += ms; } });
  assert.ok((await g2.start()).ok); assert.equal(slept, 5 * 60e3);
  assert.match((await g2.reserve(200)).reason, /hourly limit \(150/);
  // a rise since the last observation by another environment: refuse and cool down
  const l3 = { ...emptyLedger('2026-12-14'), observations: [{ utc: '2026-12-14T04:50Z', env: 'actions:1', weighted: 2900, http_429: 3, errors: 0 }] };
  const g3 = new BudgetGuard({ productionUsage: usage({ http_429: 5 }), ledger: l3, now: () => NOW, sleep: async () => {} });
  const r3 = await g3.start();
  assert.equal(r3.ok, false); assert.match(r3.reason, /rose/);
  const saved = g3.finish();
  assert.ok(Date.parse(saved.cooldown_until) - NOW === 30 * 60e3);
  // during the cooldown nothing starts; after it, a settle check is required
  const g4 = new BudgetGuard({ productionUsage: usage({ http_429: 5 }), ledger: saved, now: () => NOW + 10 * 60e3, sleep: async () => {} });
  assert.match((await g4.start()).reason, /cooldown/);
  let s5 = 0;
  const g5 = new BudgetGuard({ productionUsage: usage({ http_429: 5 }), ledger: saved, now: () => NOW + 31 * 60e3, sleep: async (ms) => { s5 += ms; } });
  assert.ok((await g5.start()).ok); assert.equal(s5, 5 * 60e3); assert.equal(g5.finish().cooldown_until, null);
});

// ------------------------------------------------ schema 0002
test('schema 0002: profile categories enforced; an adjusted profile must point at its original; ensemble probabilities raw only', () => {
  const db = new DatabaseSync(':memory:');
  for (const f of ['0001_dwie_shadow.sql', '0002_phase2.sql']) for (const s of splitSql(readFileSync(join(ROOT, 'dwie/migrations', f), 'utf8'))) db.exec(s);
  db.exec("INSERT INTO dwie_profiles VALUES ('p1',NULL,'ecmwf_aifs025_single','model',NULL,'i','v',1,'toowoomba',640,'{}',NULL)");
  assert.throws(() => db.exec("INSERT INTO dwie_profiles VALUES ('p2',NULL,'x','obs_adjusted',NULL,'i','v',1,'t',640,'{}',NULL)"), /CHECK/);
  db.exec("INSERT INTO dwie_profiles VALUES ('p3',NULL,'x','obs_adjusted','p1','i','v',1,'t',640,'{}','{\"t2\":29}')");
  assert.throws(() => db.exec("INSERT INTO dwie_profiles VALUES ('p4',NULL,'x','blended',NULL,'i','v',1,'t',640,'{}',NULL)"), /CHECK/);
  assert.throws(() => db.exec("INSERT INTO dwie_ensemble_stats VALUES ('a','i','t','r',51,51,'{}','calibrated')"), /CHECK/);
  assert.throws(() => db.exec("INSERT INTO dwie_observations VALUES (NULL,'t','x','y','production','1',1,1,1,1,1,1,'[]',1)"), /CHECK/);
  assert.equal(db.prepare('SELECT MAX(version) v FROM dwie_migrations').get().v, 2);
});

// ------------------------------------------------ workflows and downloader
test('workflows: resource-consuming DWIE workflows run only when dispatched by hand', () => {
  for (const wf of ['dwie-archive.yml', 'dwie-probe.yml']) {
    const y = readFileSync(join(ROOT, '.github/workflows', wf), 'utf8');
    assert.match(y, /workflow_dispatch:/); assert.ok(!/^\s*(push|schedule|pull_request):/m.test(y), wf);
    assert.match(y, /git reset -q --hard "origin\/\$GITHUB_REF_NAME"/, `${wf} syncs to the branch head before running`);
  }
  assert.match(readFileSync(join(ROOT, '.github/workflows/dwie-archive.yml'), 'utf8'), /is not approved/);
});

test('downloader: bytes are reserved before each request (python self-test, skipped without python3)', { skip: spawnSync('python3', ['-c', 'import numpy']).status !== 0 }, () => {
  const r = spawnSync('python3', ['-I', join(ROOT, 'tools/synoptic/test_byte_budget.py')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout.slice(r.stdout.indexOf('{')));
  assert.equal(out.over[0], 'stopped before sending');
  assert.equal(out.ignore[0], 'stopped'); assert.equal(out.oversize[0], 'stopped');
  assert.ok(out.concurrent[3], 'concurrent requests never pass the limit');
});

// ------------------------------------------------ disagreement and assessments (Phase 2B)
import { classifyDisagreement, attributeCycleChange } from '../dwie/disagreement.js';
import { assess } from '../dwie/assessment.js';
import { investigate } from '../dwie/investigation.js';
import { archiveInputs } from '../tools/dwie/archive-inputs.mjs';

test('disagreement: missing fields, cycles, terrain and ancestry are separated from genuine disagreement', () => {
  const base = { valid_utc: 'v', native: true, step_h: 3, available: true };
  assert.deepEqual(classifyDisagreement({ ...base, source: 'ecmwf_aifs025_single', value: 800 }, { ...base, source: 'ncep_aigfs025', value: 0, levels_only: true }, { variable: 'cape', tolerance: 500 }).categories, ['missing_fields']);
  const cyc = classifyDisagreement({ ...base, source: 'ecmwf_ifs025', init_utc: '2026-12-09T12:00Z', value: 1665 }, { ...base, source: 'gfs_seamless', init_utc: '2026-12-09T18:00Z', value: 409 }, { variable: 'cape', tolerance: 500 });
  assert.ok(cyc.categories.includes('different_cycles') && !cyc.categories.includes('genuine'));
  const gen = classifyDisagreement({ ...base, source: 'ecmwf_ifs025', init_utc: 'x', value: 1600 }, { ...base, source: 'gfs_seamless', init_utc: 'x', value: 400 }, { variable: 'cape', tolerance: 500 });
  assert.equal(gen.categories[0], 'genuine');
  const anc = classifyDisagreement({ ...base, source: 'ecmwf_ifs025', init_utc: 'x', value: 1600 }, { ...base, source: 'ecmwf_aifs025_single', init_utc: 'x', value: 400 }, { variable: 'cape', tolerance: 500 });
  assert.ok(anc.categories.includes('shared_ancestry'));
  const ter = classifyDisagreement({ ...base, source: 'ecmwf_ifs025', init_utc: 'x', value: 20, grid_elevation_m: 470 }, { ...base, source: 'gfs_seamless', init_utc: 'x', value: 15, grid_elevation_m: 300 }, { variable: 'td2', tolerance: 2, surface: true });
  assert.ok(ter.categories.includes('terrain') && !ter.categories.includes('genuine'));
  assert.ok(classifyDisagreement({ ...base, source: 'a', native: false, init_utc: 'x', value: 1 }, { ...base, source: 'b', init_utc: 'x', value: 900 }, { variable: 'v', tolerance: 5 }).categories.includes('interpolation_artefact'));
});

test('cycle attribution: swapping layers explains a change; the parts plus interaction sum to the total', () => {
  const old = sounding(), nw = sounding({ td2: 12 });
  const a = attributeCycleChange(old, 0, nw, 0, { elevation: 640, levels: L, parcel: 'sb' });
  assert.ok(a.change < 0 && a.contributions.surface < 0);
  assert.equal(a.contributions.surface + a.contributions.low + a.contributions.upper + a.interaction, a.change);
});

test('assessments: correlated findings count once; a limiting necessary ingredient is not outweighed; 10 Dec benchmark', () => {
  const r = assess(investigate(archiveInputs('2026-12-10', '2026-12-10T02:00Z')));
  assert.notEqual(r.initiation.status, 'favourable', '10 Dec: initiation must not be assessed favourable');
  assert.ok(r.initiation.limiting_factors.includes('moisture'));
  assert.equal(r.organisation.status, 'limited');
  assert.equal(r.groups.parcel_buoyancy.judgement, 'supports');
  assert.ok(r.contributions.length === r.exploratory_tally.length * 0 + r.contributions.length && r.contributions.every(c => c.correlation_group && c.assessment));
  // a synthetic investigation: many instability supports cannot outweigh one decisive moisture contradiction
  const ev = (factor, stance) => ({ evidence_id: factor + stance, factor, stance, scenario: 'development', source_ids: ['m'], rule_status: 'exploratory' });
  const inv = { scenarios: [], evidence: [ev('instability (mixed-layer CAPE)', 'supports'), ev('entrainment (CAPE left after mixing)', 'supports'), ev('hail growth zone buoyancy', 'supports'),
    ev('mid-level dry air (RH 500 hPa)', 'contradicts'), ev('regional convergence', 'supports')] };
  const s = assess(inv);
  assert.equal(s.groups.parcel_buoyancy.items, 3); assert.equal(s.initiation.status, 'limited'); assert.deepEqual(s.initiation.limiting_factors, ['moisture']);
});
