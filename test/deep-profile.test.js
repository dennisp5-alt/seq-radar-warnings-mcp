// /api/deep-profile (contract deep-profile-1): parity with the DWIE research modules on captured model data, explicit
// missing states, below-ground masking, per-run caching, the daily budget, the off switch and isolation from the app's
// normal endpoints. No network: upstream calls are replaced by fixtures.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { d1 } from './d1-sqlite.js';
import { modelProfile, stepValues, DEEP_FIELDS, NOTES, DEFINITIONS } from '../deep-profile-core.js';
import { deepProfile, deepUrl, deepConfig, _resetMemory, NATIVE_STEP_H } from '../deep-profile.js';
import { weightOfUrl } from '../usage.js';

const ROOT = new URL('..', import.meta.url).pathname;
const FX = JSON.parse(readFileSync(new URL('./fixtures/deep-profile-capture.json', import.meta.url)));
const NOW = Date.parse('2027-01-01T04:00:00Z');
const byModel = Object.fromEntries(FX.cases.map(c => [c.model, c]));
const near = (a, b, tol, what) => assert.ok(a !== null && b !== null && Math.abs(a - b) <= tol, `${what}: ${a} vs ${b}`);

test('the Worker port reproduces the DWIE research values on the same captured data', () => {
  for (const c of FX.cases) {
    const prof = modelProfile(c.block, { nativeStepH: c.native_step_hours, nowMs: Date.parse(c.expected[0].valid_utc) - 3600e3, hours: 72, everyH: 1 });
    for (const e of c.expected) {
      const s = prof.steps.find(x => x.valid_utc === e.valid_utc); assert.ok(s, `${c.model} ${e.valid_utc} present`);
      const v = s.values, id = `${c.model} ${e.valid_utc}`;
      assert.deepEqual(s.levels_below_ground, e.levels_below_ground, `${id} below-ground levels`);
      near(v.lapse_700_500.value, e.lapse_700_500, 0.05, `${id} lapse`);
      near(v.freezing_level.value, e.freezing_level_agl, 1, `${id} freezing level`);
      near(v.wet_bulb_zero.value, e.wet_bulb_zero_agl, 1, `${id} wet-bulb zero`);
      near(v.bulk_shear_0_6km.value, e.shear_0_6km, 0.05, `${id} 0-6 km shear`);
      near(v.bulk_shear_0_3km.value, e.shear_0_3km, 0.05, `${id} 0-3 km shear`);
      near(v.dcape.value, e.dcape, 1, `${id} DCAPE`);
      near(v.lcl_height.value, e.lcl_agl, 1, `${id} LCL`);
      for (const k of ['bunkers_left', 'bunkers_right', 'mean_wind_0_6km']) {
        near(v.srh_0_3km[k].value, e.srh_0_3km[k], 1, `${id} SRH 0-3 km ${k}`);
        near(v.storm_motion[k].kmh, e.motion[k].kmh, 0.05, `${id} motion ${k}`); assert.equal(v.storm_motion[k].from_deg, e.motion[k].from_deg);
      }
      assert.equal(Object.values(v.srh_0_1km).some(x => x.status !== 'unavailable'), e.srh_0_1km_available, `${id} 0-1 km helicity availability`);
    }
  }
});

test('storm motions are labelled as assumptions; helicity and DCAPE carry no forecast claims', () => {
  const c = byModel.ecmwf_ifs025, s = modelProfile(c.block, { nativeStepH: 3, nowMs: NOW }).steps[0].values;
  assert.equal(s.storm_motion.bunkers_left.status, 'assumed'); assert.equal(DEFINITIONS.storm_motion.kind, 'assumed');
  assert.match(DEFINITIONS.storm_motion.labels.bunkers_left, /left-moving/); assert.match(DEFINITIONS.storm_motion.labels.bunkers_right, /right-moving/);
  assert.ok(!('observed' in s.storm_motion), 'no observed motion is invented');
  assert.match(DEFINITIONS.srh_0_3km.note, /Not a forecast that storms will form or rotate/); assert.match(DEFINITIONS.dcape.note, /Not a forecast of damaging wind/);
  for (const k of Object.keys(s)) assert.ok(DEFINITIONS[k], `${k} is defined`);
  assert.match(NOTES.srh, /not a forecast that storms will form or rotate/i); assert.match(NOTES.dcape, /Not a forecast of damaging wind/);
  const text = JSON.stringify(s);
  assert.doesNotMatch(text, /hail_size|arrival|eta|gust_forecast|tornado/i);
});

test('missing fields are explicit per model; ICON vertical velocity and ECMWF CIN are unavailable, never zero', () => {
  const icon = modelProfile(byModel.dwd_icon_global.block, { nativeStepH: 1, nowMs: NOW });
  assert.deepEqual(icon.fields.levels_supplied.vertical_velocity, []);
  const v = icon.steps[0].values;
  assert.equal(v.vertical_velocity_700.status, 'unavailable'); assert.match(v.vertical_velocity_700.reason, /not supplied/);
  assert.equal(v.boundary_layer_height.status, 'unavailable');
  const ec = modelProfile(byModel.ecmwf_ifs025.block, { nativeStepH: 3, nowMs: NOW });
  assert.ok(ec.fields.surface_missing.includes('convective_inhibition'));
  assert.equal(ec.steps[0].values.cin_model.status, 'unavailable');
  const gfs = modelProfile(byModel.ncep_gfs_seamless.block, { nativeStepH: 1, nowMs: NOW });
  assert.equal(gfs.steps[0].values.boundary_layer_height.status, 'direct'); assert.equal(DEFINITIONS.boundary_layer_height.unit, 'm above ground');
  for (const p of [ec, icon, gfs]) for (const s of p.steps) for (const [k, x] of Object.entries(s.values)) if (x && x.status === 'unavailable') assert.ok(!('value' in x), `${k} carries no value`);
});

test('below-ground levels are masked (1000 hPa at Toowoomba) and only native 3-hourly steps in 48 h are returned', () => {
  const p = modelProfile(byModel.ukmo_global_deterministic_10km.block, { nativeStepH: 1, nowMs: NOW });
  assert.ok(p.steps.every(s => s.levels_below_ground.includes(1000)));
  assert.ok(p.steps.length >= 15 && p.steps.length <= 17, String(p.steps.length));
  assert.ok(p.steps.every(s => Number(s.valid_utc.slice(11, 13)) % 3 === 0));
  const ec = modelProfile(byModel.ecmwf_ifs025.block, { nativeStepH: 3, nowMs: NOW });
  assert.ok(ec.steps.every(s => s.levels_below_ground.length === 0));
  assert.equal(ec.grid.latitude, -26.75);
});

// ---- Endpoint with fixture upstream.
const fakeRun = (runs) => async (model) => (runs[model] === null ? { run_init_utc: null, run_error: 'meta unavailable' } : { run_init_utc: runs[model] ?? '2026-12-31T12:00Z', available_utc: '2026-12-31T18:00Z' });
function fakeFetch(calls) {
  return async (url) => {
    calls.push(url);
    const m = new URL(url).searchParams.get('models'), c = byModel[m];
    if (!c) throw new Error('Upstream HTTP 500');
    return { data: c.block };
  };
}
const ON = (extra = {}) => ({ DEEP_PROFILE: 'on', ...extra });

test('switched off by default: no request of any kind', async () => {
  _resetMemory(); const calls = [];
  const r = await deepProfile({}, { area: 'toowoomba', nowMs: NOW, fetchJson: fakeFetch(calls), run: async () => { calls.push('meta'); return {}; } });
  assert.equal(r.status, 'disabled'); assert.equal(calls.length, 0);
  assert.equal(deepConfig({}).enabled, false); assert.equal(deepConfig({ DEEP_PROFILE: 'true' }).enabled, false, 'only the exact value "on" enables it');
});

test('one request per model, each with its own run identity; a second request for the same runs is served from cache at no cost', async () => {
  _resetMemory(); const calls = [];
  const a = await deepProfile(ON(), { area: 'toowoomba', nowMs: NOW, fetchJson: fakeFetch(calls), run: fakeRun({ dwd_icon_global: '2026-12-31T18:00Z' }) });
  assert.equal(a.contract, 'deep-profile-1'); assert.equal(a.status, 'ok'); assert.equal(calls.length, 4);
  assert.ok(calls.every(u => new URL(u).searchParams.get('models').split(',').length === 1), 'one model per request');
  assert.equal(a.models.find(m => m.model === 'dwd_icon_global').run_init_utc, '2026-12-31T18:00Z');
  const w = Math.round(weightOfUrl(deepUrl('ecmwf_ifs025', { latitude: -27.56, longitude: 151.95 })) * 100) / 100;
  assert.equal(w, 8.4); assert.equal(a.budget.this_request_weighted, 33.6);
  const b = await deepProfile(ON(), { area: 'toowoomba', nowMs: NOW + 600e3, fetchJson: fakeFetch(calls), run: fakeRun({ dwd_icon_global: '2026-12-31T18:00Z' }) });
  assert.equal(calls.length, 4, 'no new upstream request'); assert.equal(b.budget.this_request_weighted, 0); assert.equal(b.budget.cache_hits, 4);
  assert.ok(b.models.every(m => m.source === 'cache' && m.weighted === 0));
  const c = await deepProfile(ON(), { area: 'toowoomba', nowMs: NOW + 700e3, fetchJson: fakeFetch(calls), run: fakeRun({ ecmwf_ifs025: '2027-01-01T00:00Z', dwd_icon_global: '2026-12-31T18:00Z' }) });
  assert.equal(calls.length, 5, 'a new run is fetched once'); assert.equal(c.models.find(m => m.model === 'ecmwf_ifs025').source, 'upstream');
});

test('the daily budget is reserved before each request and refusals are explicit; cached runs are still served', async () => {
  _resetMemory(); const calls = [];
  const r = await deepProfile(ON({ DEEP_PROFILE_DAILY_WEIGHTED: '20' }), { area: 'toowoomba', nowMs: NOW, fetchJson: fakeFetch(calls), run: fakeRun({}) });
  assert.equal(calls.length, 2, 'only two 8.4-weighted requests fit in 20');
  assert.equal(r.status, 'partial'); assert.equal(r.models.filter(m => m.status === 'budget_exhausted').length, 2);
  assert.match(r.models.find(m => m.status === 'budget_exhausted').reason, /budget/);
  assert.equal(r.budget.used_weighted, 16.8);
  const again = await deepProfile(ON({ DEEP_PROFILE_DAILY_WEIGHTED: '20' }), { area: 'toowoomba', nowMs: NOW, fetchJson: fakeFetch(calls), run: fakeRun({}) });
  assert.equal(calls.length, 2); assert.equal(again.models.filter(m => m.status === 'ok').length, 2);
});

test('unknown run, upstream failure, run change and production headroom are explicit states; failures are refunded', async () => {
  _resetMemory(); const calls = [];
  const r = await deepProfile(ON(), { area: 'toowoomba', nowMs: NOW, fetchJson: async (u) => { calls.push(u); if (new URL(u).searchParams.get('models') === 'ukmo_global_deterministic_10km') throw new Error('Upstream HTTP 502'); return { data: byModel[new URL(u).searchParams.get('models')].block }; }, run: fakeRun({ dwd_icon_global: null }) });
  assert.equal(r.models.find(m => m.model === 'dwd_icon_global').status, 'run_unknown');
  assert.equal(r.models.find(m => m.model === 'ukmo_global_deterministic_10km').status, 'unavailable');
  assert.equal(calls.length, 3, 'no request without a run identity'); assert.equal(r.budget.used_weighted, 16.8, 'the failed request was refunded');
  _resetMemory(); let n = 0;
  const ch = await deepProfile(ON(), { area: 'toowoomba', models: 'ecmwf_ifs025', nowMs: NOW, fetchJson: fakeFetch([]), run: async () => ({ run_init_utc: n++ ? '2027-01-01T00:00Z' : '2026-12-31T12:00Z' }) });
  assert.equal(ch.models[0].status, 'run_changed');
  const db = d1(); await db.prepare('CREATE TABLE api_usage (day_aest TEXT, host TEXT, tag TEXT, requests INTEGER, cache_hits INTEGER, weighted REAL, errors INTEGER, http_429 INTEGER, updated_utc TEXT)').run();
  await db.prepare("INSERT INTO api_usage VALUES ('2027-01-01','api.open-meteo.com','severe',1,0,6495,0,0,'x')").run();
  const h = await deepProfile(ON({ WEATHER_DB: db }), { area: 'toowoomba', nowMs: NOW, fetchJson: fakeFetch(calls), run: fakeRun({}) });
  assert.ok(h.models.every(m => m.status === 'refused')); assert.match(h.models[0].reason, /near its stop/);
});

test('D1 storage: per-run cache and budget persist in the database; older runs are pruned', async () => {
  const db = d1(), calls = [];
  const env = ON({ WEATHER_DB: db, DEEP_PROFILE_DAILY_WEIGHTED: '100' });
  await deepProfile(env, { area: 'mooloolah', models: 'ecmwf_ifs025', nowMs: NOW, fetchJson: fakeFetch(calls), run: fakeRun({}) });
  await deepProfile(env, { area: 'mooloolah', models: 'ecmwf_ifs025', nowMs: NOW, fetchJson: fakeFetch(calls), run: fakeRun({}) });
  assert.equal(calls.length, 1);
  assert.equal((await db.prepare('SELECT weighted FROM deep_profile_budget').first()).weighted, 8.4);
  await deepProfile(env, { area: 'mooloolah', models: 'ecmwf_ifs025', nowMs: NOW, fetchJson: fakeFetch(calls), run: fakeRun({ ecmwf_ifs025: '2027-01-01T00:00Z' }) });
  assert.deepEqual((await db.prepare('SELECT run_init_utc FROM deep_profile_cache').all()).results.map(r => r.run_init_utc), ['2027-01-01T00:00Z']);
});

test('curated areas only; place coordinates rounded to 0.01°; invalid requests make no upstream call', async () => {
  _resetMemory(); const calls = [];
  const bad = await deepProfile(ON(), { area: '-27.123,151.456', nowMs: NOW, fetchJson: fakeFetch(calls), run: fakeRun({}) });
  assert.equal(bad.status, 'invalid_area'); assert.equal(calls.length, 0);
  const none = await deepProfile(ON(), { area: 'toowoomba', models: 'made_up', nowMs: NOW, fetchJson: fakeFetch(calls), run: fakeRun({}) });
  assert.equal(none.status, 'invalid_models'); assert.equal(calls.length, 0);
  const ok = await deepProfile(ON(), { area: 'toowoomba', models: 'ecmwf_ifs025', nowMs: NOW, fetchJson: fakeFetch(calls), run: fakeRun({}) });
  assert.deepEqual(ok.place, { id: 'toowoomba', name: 'Toowoomba', latitude: -27.56, longitude: 151.95 });
  assert.equal(DEEP_FIELDS.length, 84); assert.deepEqual(Object.keys(NATIVE_STEP_H).sort(), ['dwd_icon_global', 'ecmwf_ifs025', 'ncep_gfs_seamless', 'ukmo_global_deterministic_10km']);
});

test('isolation: only the route uses the deep profile; no production module imports research code; not scheduled', () => {
  const prod = readdirSync(ROOT).filter(f => f.endsWith('.js'));
  const users = prod.filter(f => /from '\.\/deep-profile(-core)?\.js'/.test(readFileSync(join(ROOT, f), 'utf8')));
  assert.deepEqual(users.sort(), ['deep-profile.js', 'index.js']);
  for (const f of ['deep-profile.js', 'deep-profile-core.js']) assert.doesNotMatch(readFileSync(join(ROOT, f), 'utf8'), /from '[^']*dwie\//);
  const idx = readFileSync(join(ROOT, 'index.js'), 'utf8');
  assert.equal((idx.match(/deepProfile\(/g) || []).length, 1, 'called from exactly one place: the /api/deep-profile route');
  const sched = idx.slice(idx.indexOf('async scheduled'));
  assert.doesNotMatch(sched, /deepProfile/);
  assert.doesNotMatch(readFileSync(join(ROOT, 'wrangler.jsonc'), 'utf8'), /DEEP_PROFILE/, 'not switched on in the deployed configuration');
});

test('malformed upstream answers (error body, no hourly data) are unavailable and refunded; nothing is cached', async () => {
  _resetMemory();
  for (const bad of [{ error: true, reason: 'Cannot initialize run' }, {}, { hourly: null }]) {
    _resetMemory();
    const r = await deepProfile(ON(), { area: 'toowoomba', models: 'ecmwf_ifs025', nowMs: NOW, fetchJson: async () => ({ data: bad }), run: fakeRun({}) });
    assert.equal(r.models[0].status, 'unavailable'); assert.match(r.models[0].reason, /Open-Meteo/);
    assert.equal(r.budget.used_weighted, 0, 'refunded');
    const calls = [];
    const again = await deepProfile(ON(), { area: 'toowoomba', models: 'ecmwf_ifs025', nowMs: NOW, fetchJson: fakeFetch(calls), run: fakeRun({}) });
    assert.equal(calls.length, 1, 'the malformed answer was not cached'); assert.equal(again.models[0].status, 'ok');
  }
});
