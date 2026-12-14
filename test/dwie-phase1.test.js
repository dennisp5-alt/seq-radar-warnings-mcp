// DWIE Phase 1 (owner-approved 14 Dec 2026): registry, shadow schema, read-only evidence interface (read AND write
// isolation, including bypass attempts), budget guard, adapters, supplementary evidence, 10 Dec benchmark.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync, statSync, mkdtempSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { SOURCES, ENABLED_FOR_FETCH, source, relatives, mayComputeProbabilities } from '../dwie/registry.js';
import { evidenceReader, QUERIES, ALLOWED_TABLES } from '../dwie/evidence.js';
import { dwieStore, splitSql } from '../dwie/store.js';
import { BudgetGuard, LIMITS } from '../dwie/budget.js';
import { buildUrl, parsePoints, emptyVariables, fetchSource, budgetWeight, weightOfUrl } from '../dwie/adapters.js';
import { normaliseSupplementary, independentItems } from '../dwie/supplementary.js';
import { investigate, inputsHash } from '../dwie/investigation.js';
import { renderReport } from '../dwie/report.js';
import { archiveInputs } from '../tools/dwie/archive-inputs.mjs';
import { weightOfUrl as productionWeight } from '../usage.js';

const ROOT = new URL('..', import.meta.url).pathname;
const SCHEMA = readFileSync(join(ROOT, 'dwie/migrations/0001_dwie_shadow.sql'), 'utf8');

// D1-compatible wrapper over node:sqlite, optionally read-only at the DATABASE level, with a log of every statement.
function d1(path = ':memory:', { readOnly = false, log = [] } = {}) {
  const db = new DatabaseSync(path, readOnly ? { readOnly: true } : {});
  const stmt = (sql, args = []) => ({ bind: (...a) => stmt(sql, a),
    run: async () => { log.push(sql); return { meta: { changes: db.prepare(sql).run(...args).changes } }; },
    all: async () => { log.push(sql); return { results: db.prepare(sql).all(...args) }; },
    first: async () => { log.push(sql); return db.prepare(sql).get(...args) ?? null; } });
  return { raw: db, log, prepare: (sql) => stmt(sql) };
}

// A small production database on disk, with the real production table shapes the evidence interface reads.
function productionFixture() {
  const dir = mkdtempSync(join(tmpdir(), 'dwie-prod-'));
  const path = join(dir, 'production.sqlite');
  const db = new DatabaseSync(path);
  db.exec(`CREATE TABLE obs_records (station TEXT NOT NULL, time_utc TEXT NOT NULL, temperature_c REAL, dew_point_c REAL, relative_humidity_percent REAL, wind_kmh REAL, gust_kmh REAL, rain_since_9am_mm REAL, pressure_msl_hpa REAL, source TEXT NOT NULL, fetched_utc TEXT NOT NULL, flags TEXT NOT NULL DEFAULT '[]', PRIMARY KEY(station,time_utc));
    CREATE TABLE forecast_points (station TEXT NOT NULL, model TEXT NOT NULL, target_day_aest TEXT NOT NULL, lead TEXT NOT NULL, valid_utc TEXT NOT NULL, issued_utc TEXT NOT NULL, run_init_utc TEXT, run_available_utc TEXT, lead_hours REAL, grid_lat REAL, grid_lon REAL, grid_elev REAL, temp_c REAL, gust_kmh REAL, rain_mm REAL, source_kind TEXT NOT NULL, PRIMARY KEY(station,model,target_day_aest,lead,valid_utc));
    CREATE TABLE verification_stations (area TEXT NOT NULL, station TEXT NOT NULL, wmo TEXT NOT NULL, label TEXT NOT NULL, latitude REAL NOT NULL, longitude REAL NOT NULL, distance_km REAL NOT NULL, role TEXT NOT NULL, note TEXT, units_json TEXT NOT NULL, added_utc TEXT NOT NULL, PRIMARY KEY(area,station));
    CREATE TABLE bom_forecasts (area TEXT NOT NULL, bom_town TEXT NOT NULL, bom_issue_utc TEXT NOT NULL, day_aest TEXT NOT NULL, min_c REAL, max_c REAL, chance_of_rain_percent REAL, rain_range_text TEXT, precis TEXT, storm_mentioned INTEGER, PRIMARY KEY(area,bom_issue_utc,day_aest));
    CREATE TABLE engine_runs (run_id TEXT PRIMARY KEY, area TEXT NOT NULL, issue_slot_aest TEXT NOT NULL, issue_utc TEXT NOT NULL, engine_version TEXT NOT NULL, mode TEXT NOT NULL, status TEXT NOT NULL, days_json TEXT NOT NULL);
    CREATE TABLE local_reports (id TEXT PRIMARY KEY, area TEXT NOT NULL, day_aest TEXT NOT NULL, kind TEXT NOT NULL, size_mm REAL, time_utc TEXT, time_precision TEXT NOT NULL, verification TEXT NOT NULL, confidence TEXT NOT NULL);
    CREATE TABLE api_usage (day_aest TEXT NOT NULL, host TEXT NOT NULL, tag TEXT NOT NULL, requests INTEGER NOT NULL DEFAULT 0, cache_hits INTEGER NOT NULL DEFAULT 0, weighted REAL NOT NULL DEFAULT 0, errors INTEGER NOT NULL DEFAULT 0, http_429 INTEGER NOT NULL DEFAULT 0, updated_utc TEXT NOT NULL, PRIMARY KEY(day_aest,host,tag));
    CREATE TABLE severe_assessments (area TEXT, day_aest TEXT, levels_json TEXT);
    INSERT INTO obs_records VALUES ('toowoomba','2026-12-10T03:00:00Z',27.1,17.5,54,12,30,0,1009.1,'bom','2026-12-10T03:30Z','[]');
    INSERT INTO obs_records VALUES ('toowoomba','2026-12-10T06:00:00Z',28.9,17.7,51,15,35,0,1007.9,'bom','2026-12-10T06:30Z','[]');
    INSERT INTO forecast_points VALUES ('toowoomba','ecmwf_ifs025','2026-12-10','d0','2026-12-10T06:00Z','2026-12-09T21:00Z','2026-12-09T12:00Z','2026-12-09T19:35Z',18,-27.5,152.0,470,28.1,40,0,'open_meteo');
    INSERT INTO forecast_points VALUES ('toowoomba','ecmwf_ifs025','2026-12-10','d0b','2026-12-10T06:00Z','2026-12-10T02:00Z','2026-12-09T18:00Z','2026-12-10T00:30Z',12,-27.5,152.0,470,27.5,38,0,'open_meteo');
    INSERT INTO verification_stations VALUES ('toowoomba','toowoomba','95551','Toowoomba',-27.54,151.91,0,'primary',NULL,'{}','2026-11-13');
    INSERT INTO bom_forecasts VALUES ('toowoomba','Toowoomba','2026-12-09T19:00Z','2026-12-10',17,29,60,'0 to 5 mm','Possible storm.',1);
    INSERT INTO engine_runs VALUES ('r1','toowoomba','2026-12-10 07:00','2026-12-09T21:00Z','v3','shadow','ok','{}');
    INSERT INTO local_reports VALUES ('lr1','toowoomba','2026-12-10','towering_cumulus',NULL,'2026-12-10T05:00Z','hour','eyewitness','medium');
    INSERT INTO api_usage VALUES ('2026-12-14','api.open-meteo.com','severe',100,0,4200,1,3,'2026-12-14T01:00Z');
    INSERT INTO severe_assessments VALUES ('toowoomba','2026-12-10','{}');`);
  db.close();
  return path;
}
const sha = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');

// ---------------------------------------------------------------- registry
test('registry: four core models unchanged, four Phase 1 adapters, everything else disabled', () => {
  assert.deepEqual(SOURCES.filter(s => s.status === 'core').map(s => s.id), ['ecmwf_ifs025', 'gfs_seamless', 'icon_global', 'ukmo_global_10km']);
  // Phase 2 enabled the seven ensemble adapters alongside the four Phase 1 deterministic adapters.
  assert.deepEqual([...ENABLED_FOR_FETCH].sort(), ['cmc_gem_gdps', 'cmc_gem_global_ensemble', 'dwd_icon_global_eps', 'ecmwf_aifs025_ensemble', 'ecmwf_aifs025_single', 'ecmwf_ifs025_ensemble',
    'meteofrance_arpege_world', 'ncep_aigefs025', 'ncep_aigfs025', 'ncep_gefs025', 'ncep_gefs05', 'ukmo_global_ensemble_20km']);
  assert.equal(source('jma_gsm').status, 'planned');
  assert.equal(source('cma_grapes_global').status, 'held');
  assert.equal(source('bom_access_global').status, 'separate');
  assert.equal(source('google_weathernext2_ensemble').status, 'research');
  for (const s of SOURCES) assert.ok(s.status === 'core' || s.status !== 'validated', 'no source starts validated');
  assert.ok(Object.isFrozen(SOURCES) && Object.isFrozen(SOURCES[0]));
});

test('registry: ancestry is preserved and mean-only products never give probabilities', () => {
  assert.ok(relatives('ecmwf_aifs025_single').includes('ecmwf_ifs025'));
  assert.ok(relatives('ncep_aigfs025').includes('gfs_seamless'));
  assert.ok(relatives('google_weathernext2_ensemble').includes('ecmwf_ifs025'), 'WeatherNext starts from ECMWF analyses');
  assert.equal(mayComputeProbabilities('ncep_hgefs025_ensemble_mean'), false);
  assert.equal(mayComputeProbabilities('ncep_aigefs025'), true);
  assert.equal(mayComputeProbabilities('cmc_gem_gdps'), false);
});

// ---------------------------------------------------------------- shadow schema and store (local SQLite only)
test('shadow schema: migrates locally, freezing is enforced by the database, comparisons only after freezing', async () => {
  const db = d1();
  const store = dwieStore(db);
  await store.migrate(SCHEMA);
  await store.openInvestigation({ investigation_id: 'i1', area: 'downs', target_day_aest: '2026-12-10', kind: 'benchmark', requested_utc: '2026-12-14T00:00Z', data_cutoff_utc: '2026-12-09T21:00Z', registry_version: 'r1', engine_version: 'e1' });
  await assert.rejects(store.attachComparison('i1', { comparison_id: 'c1', kind: 'official_forecast', attached_utc: 'x', summary: {} }), /after the independent result is frozen/);
  await store.addEvidence('i1', { evidence_id: 'e1', factor: 'f', stance: 'supports', scenario: 'development', source_kind: 'model', source_ids: ['a'], families: ['b'], rule: 'r', rule_status: 'exploratory' });
  await store.freeze('i1', { frozen_utc: '2026-12-14T00:01Z', inputs_hash: 'h', report_md: '# r' });
  await assert.rejects(store.addEvidence('i1', { evidence_id: 'e2', factor: 'f', stance: 'supports', scenario: 'development', source_kind: 'model', source_ids: [], families: [], rule: 'r', rule_status: 'exploratory' }), /frozen/);
  await assert.rejects(db.prepare("UPDATE dwie_investigations SET report_md = 'changed' WHERE investigation_id = 'i1'").run(), /frozen/);
  await store.attachComparison('i1', { comparison_id: 'c1', kind: 'official_forecast', attached_utc: '2026-12-14T00:02Z', summary: { bom: 'storms possible' } });
  // An interpretation can never be marked eligible for the independent calculation, even by direct SQL.
  await assert.rejects(db.prepare("INSERT INTO dwie_supplementary (item_id, supplied_by, supplied_utc, source_identity, source_kind, evidence_type, observed_or_published_utc, time_basis, reliability, quality_checks_json, content_ref, independent_eligible) VALUES ('s1','d','t','x','independent_forecaster','third_party_interpretation','t','publication','low','{}','ref',1)").run(), /CHECK/);
  assert.equal(splitSql(SCHEMA).filter(s => /CREATE TRIGGER/.test(s)).length, 3);
});

test('store: refuses the production database and writes only dwie_ tables', () => {
  assert.throws(() => dwieStore({ __production: true, prepare() {} }), /never production/);
  const src = readFileSync(join(ROOT, 'dwie/store.js'), 'utf8');
  const targets = [...src.matchAll(/(?:INSERT(?: OR IGNORE)? INTO|UPDATE)\s+([a-z_]+)/g)].map(m => m[1]);
  assert.ok(targets.length >= 9 && targets.every(t => t.startsWith('dwie_')), targets.join(','));
});

// ---------------------------------------------------------------- evidence interface: read isolation
test('evidence interface: predefined queries only, allowlisted fields, independent mode cannot see outcomes or conclusions', async () => {
  const path = productionFixture();
  const log = [];
  const prod = d1(path, { readOnly: true, log });
  const r = evidenceReader(prod, { mode: 'independent', cutoffUtc: '2026-12-09T21:00Z' });
  assert.deepEqual(r.list().sort(), ['cached_model_points', 'observations', 'stations']);
  // Observations after the cut-off cannot be read (no outcome leakage).
  await assert.rejects(r.query('observations', { stations: ['toowoomba'], from_utc: '2026-12-09T00:00Z', to_utc: '2026-12-10T06:00Z' }), /after the cut-off/);
  const obs = await r.query('observations', { stations: ['toowoomba'], from_utc: '2026-12-09T00:00Z', to_utc: '2026-12-09T21:00Z' });
  assert.equal(obs.length, 0);
  // Shared raw cache: only runs available before the cut-off are visible (the 18 UTC run was available at 00:30 UTC).
  const pts = await r.query('cached_model_points', { station: 'toowoomba', from_utc: '2026-12-10T00:00Z', to_utc: '2026-12-10T12:00Z' });
  assert.deepEqual(pts.map(p => p.run_init_utc), ['2026-12-09T12:00Z']);
  assert.deepEqual(Object.keys(pts[0]), QUERIES.cached_model_points.fields);
  // Conclusions, official products and outcomes are verification-only.
  for (const q of ['production_engine_runs', 'official_forecasts', 'local_reports']) await assert.rejects(r.query(q, { area: 'toowoomba', day_aest: '2026-12-10', from_utc: '2026-12-09T00:00Z', to_utc: '2026-12-10T00:00Z' }), /not available in independent mode/);
  const v = evidenceReader(prod, { mode: 'verification' });
  assert.equal((await v.query('official_forecasts', { area: 'toowoomba', day_aest: '2026-12-10' })).length, 1);
  assert.equal((await v.query('local_reports', { area: 'toowoomba', day_aest: '2026-12-10' })).length, 1);
  // Severe assessments are not reachable at all: no query names that table.
  assert.ok(!ALLOWED_TABLES.includes('severe_assessments'));
  assert.ok(log.every(s => /^SELECT /.test(s)));
  prod.raw.close();
});

// ---------------------------------------------------------------- evidence interface: write isolation and bypass attempts
test('evidence interface: bypass attempts fail and the production database is byte-for-byte unchanged', async () => {
  const path = productionFixture();
  const before = sha(path);
  const log = [];
  const prod = d1(path, { readOnly: true, log });
  const r = evidenceReader(prod, { mode: 'verification' });
  // 1. No SQL accepted, and no way to name something that is not a predefined query.
  for (const name of ['SELECT * FROM obs_records', 'DELETE FROM obs_records', '__proto__', 'constructor', 'toString', 'hasOwnProperty', undefined, null, 42])
    await assert.rejects(r.query(name, {}), /no such evidence query/);
  // 2. Injection through parameters: values are validated and bound, never spliced.
  await assert.rejects(r.query('stations', { area: "toowoomba'; DROP TABLE obs_records; --" }), /invalid area/);
  await assert.rejects(r.query('observations', { stations: ["x' OR '1'='1"], from_utc: '2026-12-01T00:00Z', to_utc: '2026-12-02T00:00Z' }), /invalid stations/);
  await assert.rejects(r.query('observations', { stations: Array(21).fill('a1'), from_utc: '2026-12-01T00:00Z', to_utc: '2026-12-02T00:00Z' }), /invalid stations/);
  await assert.rejects(r.query('stations', { area: 'toowoomba', sql: 'DELETE FROM obs_records' }), /unexpected parameter sql/);
  await assert.rejects(r.query('stations', Object.create({ area: 'toowoomba' })), /plain object/);
  await assert.rejects(r.query('stations', JSON.parse('{"__proto__": {"area": "x"}, "area": "toowoomba", "x": 1}')), /unexpected parameter/);
  // 3. The database handle is not reachable from the reader, and neither the reader nor the query table can be altered.
  assert.deepEqual(Object.keys(r).sort(), ['cutoffUtc', 'list', 'mode', 'query']);
  assert.ok(Object.isFrozen(r) && Object.isFrozen(QUERIES) && Object.isFrozen(QUERIES.stations));
  assert.throws(() => { 'use strict'; r.db = prod; }, TypeError);
  assert.throws(() => { 'use strict'; QUERIES.evil = { sql: 'DELETE FROM obs_records' }; }, TypeError);
  assert.throws(() => { 'use strict'; QUERIES.stations.tables.push('severe_assessments'); }, TypeError);
  // 4. Returned rows are frozen copies: mutating them cannot reach the database.
  const rows = await r.query('stations', { area: 'toowoomba' });
  assert.throws(() => { 'use strict'; rows[0].latitude = 0; }, TypeError);
  // 5. A mode cannot be invented, and independent mode needs a cut-off.
  assert.throws(() => evidenceReader(prod, { mode: 'admin' }), /mode required/);
  assert.throws(() => evidenceReader(prod, { mode: 'independent' }), /cut-off/);
  // 6. Even the raw handle cannot write: the local production database is opened read-only by SQLite itself.
  assert.throws(() => prod.raw.exec("DELETE FROM obs_records"), /readonly/);
  prod.raw.close();
  // Every statement that reached the database was a single SELECT on an allowlisted table.
  assert.ok(log.length > 0);
  for (const s of log) { assert.match(s, /^SELECT /); assert.ok(!s.includes(';')); }
  assert.equal(sha(path), before, 'production database unchanged');
});

test('evidence interface: DWIE source code reads production only through the interface', () => {
  const files = readdirSync(join(ROOT, 'dwie')).filter(f => f.endsWith('.js'));
  for (const f of files) {
    const src = readFileSync(join(ROOT, 'dwie', f), 'utf8');
    assert.ok(!/WEATHER_DB/.test(src), `${f} mentions the production binding`);
    if (!['evidence.js', 'store.js'].includes(f)) assert.ok(!/\.prepare\(/.test(src), `${f} prepares SQL directly`);
  }
});

// ---------------------------------------------------------------- budget guard
const usage = (o = {}) => { const s = { weighted: 4000, http_429: 3, errors: 1, ...o }; const f = async () => ({ ...s }); f.set = (k, v) => { s[k] = v; }; return f; };

test('budget: 1,500 a day is a ceiling, the combined stop is 8,000, and limits cannot be raised', async () => {
  const g = new BudgetGuard({ sleep: async () => {}, productionUsage: usage(), now: () => Date.parse('2026-12-14T02:00Z') });
  assert.ok((await g.start()).ok);
  assert.throws(() => new BudgetGuard({ sleep: async () => {}, productionUsage: usage(), limits: { DWIE_DAILY_WEIGHTED: 5000 } }), /cannot be raised/);
  const big = new BudgetGuard({ sleep: async () => {}, productionUsage: usage(), used: { points: 1495 }, now: () => Date.parse('2026-12-14T02:00Z') });
  await big.start();
  assert.match((await big.check(10)).reason, /1,500/);
  const busy = new BudgetGuard({ sleep: async () => {}, productionUsage: usage({ weighted: 6400 }), used: { points: 1500 - 1 }, limits: { DWIE_DAILY_WEIGHTED: 1500 }, now: () => Date.parse('2026-12-14T02:00Z') });
  await busy.start();
  assert.match((await busy.check(200)).reason, /8,000|1,500/);
  const hot = new BudgetGuard({ sleep: async () => {}, productionUsage: usage({ weighted: 6600 }), now: () => Date.parse('2026-12-14T02:00Z') });
  assert.match((await hot.start()).reason, /production use is high/);
});

test('budget: DWIE suspends when production 429s or failures rise, or on its own 429', async () => {
  const u = usage();
  const g = new BudgetGuard({ sleep: async () => {}, productionUsage: u, now: () => Date.parse('2026-12-14T02:00Z') });
  await g.start();
  assert.ok((await g.check(5)).ok);
  u.set('http_429', 4);
  assert.match((await g.check(5)).reason, /429 responses rose/);
  assert.match((await g.check(0)).reason, /429/, 'stays suspended');
  const g2 = new BudgetGuard({ sleep: async () => {}, productionUsage: usage(), now: () => Date.parse('2026-12-14T02:00Z') });
  await g2.start();
  assert.equal(g2.record({ weighted: 2, status: 429 }).ok, false);
  const g3 = new BudgetGuard({ sleep: async () => {}, productionUsage: usage(), now: () => Date.parse('2026-12-14T02:00Z') });
  await g3.start(); g3.record({ weighted: 1, status: 503 }); assert.equal(g3.record({ weighted: 1, status: 502 }).ok, false);
});

test('budget: trigger checks are separate and small, and gridded processing has no allowance', async () => {
  const g = new BudgetGuard({ sleep: async () => {}, productionUsage: usage(), now: () => Date.parse('2026-12-14T02:00Z') });
  await g.start();
  for (let i = 0; i < LIMITS.TRIGGER_CHECKS_PER_DAY; i++) { assert.ok((await g.check(5, 'trigger')).ok); g.record({ weighted: 5, allowance: 'trigger', triggerCheck: true }); }
  assert.match((await g.check(5, 'trigger')).reason, /used up/);
  assert.match((await g.check(50, 'trigger')).reason, /lightweight|used up/);
  assert.ok((await g.check(5, 'points')).ok, 'trigger use does not consume a gridded or point approval');
  assert.match((await g.check(0, 'gridded', 1)).reason, /no gridded allowance/);
});

// ---------------------------------------------------------------- adapters
test('adapters: same weight rule as production; ensembles budgeted conservatively', () => {
  const u = buildUrl('cmc_gem_gdps', ['toowoomba', 'dalby']);
  assert.equal(weightOfUrl(u), productionWeight(u));
  assert.match(u, /models=cmc_gem_gdps/);
  assert.ok(!/cape/.test(buildUrl('ncep_aigfs025', ['toowoomba'])), 'AIGFS has no CAPE: not requested');
  const wn = buildUrl('google_weathernext2_ensemble', ['toowoomba'], { variables: ['temperature_2m'] });
  assert.match(wn, /ensemble-api\.open-meteo\.com\/v1\/ensemble/);
  assert.equal(budgetWeight(wn, source('google_weathernext2_ensemble')), 64);
});

test('adapters: provenance on every value, run change during the fetch detected, members kept apart', () => {
  const s = source('ecmwf_aifs025_single');
  const json = [{ latitude: -27.5, longitude: 151.75, hourly: { time: ['2026-12-14T06:00', '2026-12-14T12:00'], temperature_2m: [28.1, null], relative_humidity_500hPa: [20, 25] } }];
  const meta = { last_run_initialisation_time: Date.parse('2026-12-14T00:00Z') / 1000, last_run_availability_time: Date.parse('2026-12-14T05:10Z') / 1000 };
  const p = parsePoints(json, { s, places: ['toowoomba'], metaBefore: meta, metaAfter: meta, retrievedUtc: '2026-12-14T05:30:00Z', fetchId: 'f1' });
  assert.equal(p.rows.length, 3);
  const r = p.rows.find(x => x.variable === 'relative_humidity' && x.valid_utc === '2026-12-14T12:00Z');
  assert.deepEqual([r.source_id, r.init_utc, r.available_utc, r.retrieved_utc, r.level, r.member, r.provenance], ['ecmwf_aifs025_single', '2026-12-14T00:00Z', '2026-12-14T05:10Z', '2026-12-14T05:30:00Z', '500hPa', -1, 'dwie_fetch']);
  const changed = parsePoints(json, { s, places: ['toowoomba'], metaBefore: meta, metaAfter: { last_run_initialisation_time: meta.last_run_initialisation_time + 21600 }, retrievedUtc: 'x', fetchId: 'f' });
  assert.equal(changed.runChanged, true);
  assert.ok(changed.rows.every(x => x.init_utc === null), 'an ambiguous run is never labelled with a guess');
  const ens = parsePoints({ latitude: 0, longitude: 0, hourly: { time: ['2026-12-14T06:00'], temperature_2m: [20], temperature_2m_member01: [21] } }, { s: source('google_weathernext2_ensemble'), places: ['toowoomba'], metaBefore: meta, metaAfter: meta, retrievedUtc: 'x', fetchId: 'f' });
  assert.deepEqual(ens.rows.map(x => x.member).sort(), [0, 1]);
  assert.deepEqual(emptyVariables(json, ['temperature_2m', 'cape']), ['cape']);
});

test('adapters: nothing is fetched for disabled sources or when the guard says no', async () => {
  let calls = 0; const fetchImpl = async () => { calls++; return { status: 200, json: async () => ({}) }; };
  const guard = new BudgetGuard({ sleep: async () => {}, productionUsage: usage({ weighted: 7000 }), now: () => Date.now() });
  await guard.start();
  assert.equal((await fetchSource('cmc_gem_gdps', { places: ['toowoomba'], guard, fetchImpl })).status, 'suspended');
  for (const id of ['ecmwf_ifs025', 'jma_gsm', 'cma_grapes_global', 'bom_access_global', 'google_weathernext2_ensemble'])
    assert.equal((await fetchSource(id, { places: ['toowoomba'], guard, fetchImpl })).status, 'not_enabled');
  assert.equal(calls, 0);
});

// ---------------------------------------------------------------- supplementary evidence
test('supplementary: provenance required, interpretations never independent, reliability capped by checks', () => {
  const base = { item_id: 's1', supplied_by: 'Dennis', source_identity: 'USQ WeatherMation', source_kind: 'usq_weathermation', observed_or_published_utc: '2026-12-10T05:00Z', place: 'Toowoomba', content_ref: 'screenshot-1.png' };
  const a = normaliseSupplementary({ ...base, reliability: 'high' }, { now: Date.parse('2026-12-14T00:00Z') });
  assert.equal(a.item.evidence_type, 'observation');
  assert.equal(a.item.reliability, 'unverified', 'no content hash: not verified');
  const b = normaliseSupplementary({ ...base, reliability: 'medium', content_sha256: 'abc' }, { now: Date.parse('2026-12-14T00:00Z') });
  assert.equal(b.item.reliability, 'medium');
  const c = normaliseSupplementary({ ...base, item_id: 's2', source_kind: 'independent_forecaster', evidence_type: 'observation' });
  assert.equal(c.item, null); assert.match(c.problems.join(), /cannot be entered as observation/);
  const d = normaliseSupplementary({ ...base, item_id: 's3', source_kind: 'independent_forecaster' }).item;
  assert.equal(d.independent_eligible, false);
  const e = normaliseSupplementary({ ...base, item_id: 's4', source_kind: 'official_warning_or_forecast' }).item;
  assert.equal(e.independent_eligible, false);
  assert.equal(normaliseSupplementary({ ...base, place: undefined }).item, null);
  assert.deepEqual(independentItems([b.item, d, e], '2026-12-10T06:00Z').map(x => x.item_id), ['s1']);
  assert.deepEqual(independentItems([b.item], '2026-12-10T04:00Z'), [], 'nothing after the cut-off');
});

// ---------------------------------------------------------------- 10 Dec mandatory benchmark
test('benchmark 10 Dec: the 7 am investigation uses only runs published by 7 am and records the known features', async () => {
  const inp = archiveInputs('2026-12-10', '2026-12-09T21:00Z');
  assert.ok(inp.runs.every(r => Date.parse(r.available_utc) <= Date.parse('2026-12-09T21:00Z')));
  assert.ok(!inp.runs.some(r => r.init_utc === '2026-12-09T18:00Z'), 'the noon run is not visible at 7 am');
  const r = investigate(inp);
  const ev = (f, m) => r.evidence.find(e => e.factor.startsWith(f) && e.source_ids[0] === m);
  assert.equal(ev('mid-level dry air', 'ecmwf_ifs025').stance, 'contradicts');
  assert.equal(ev('mid-level dry air', 'gfs_seamless').stance, 'contradicts');
  assert.equal(ev('deep-layer shear', 'ecmwf_ifs025').stance, 'contradicts');
  assert.equal(ev('instability', 'ecmwf_ifs025').stance, 'supports');
  assert.ok(r.evidence.filter(e => e.stance === 'missing' && e.factor === 'source not available').length === 4, 'four new models had no data then');
  assert.equal(r.independence, 'models from different initial-condition families');
  assert.ok(r.evidence.every(e => e.rule_status === 'exploratory'));
  assert.ok(!('probability' in r) && r.scenarios.every(s => !('probability' in s)));
  const md = renderReport(r);
  assert.match(md, /does not forecast/);
  assert.equal((await inputsHash(inp)).length, 64);
});

test('benchmark 10 Dec: at noon the ECMWF update dried Toowoomba by about 4 degC', () => {
  const r = investigate(archiveInputs('2026-12-10', '2026-12-10T02:00Z'));
  assert.ok(r.runs.some(x => x.model === 'ecmwf' && x.init_utc === '2026-12-09T18:00Z'));
  const c = r.cycle_changes.find(c => c.source_id === 'ecmwf_ifs025' && c.variable === 'td2' && c.from_init_utc === '2026-12-09T12:00Z' && c.valid_utc === '2026-12-10T06:00Z');
  assert.ok(c && c.change <= -3.5, JSON.stringify(c));
});

// ---------------------------------------------------------------- isolation in both directions
function jsFiles(dir, skip) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...jsFiles(p, skip)); else if (/\.(m?js)$/.test(name)) out.push(p);
  }
  return out;
}

test('isolation: production never imports DWIE, and DWIE imports nothing from production', () => {
  const prod = jsFiles(ROOT, new Set(['node_modules', '.git', 'tools', 'docs', 'test', 'stormdesk', 'android-app', 'backtest', 'backtest-candidate', 'backtest-runs', '.github', 'dwie', 'dwie-worker']));
  for (const f of prod) assert.ok(!/from\s+['"][^'"]*\/?dwie\//.test(readFileSync(f, 'utf8')), `${f} imports DWIE`);
  // Phase 2: DWIE may use the MetPy-validated parcel library (pure physics, no I/O, no production state) unchanged.
  const PURE = ['../candidate/parcel.js', '../candidate/v2/profile.js', '../candidate/v3/initiation.js'];
  for (const f of jsFiles(join(ROOT, 'dwie'), new Set())) {
    for (const m of readFileSync(f, 'utf8').matchAll(/from\s+['"]([^'"]+)['"]/g)) assert.ok(m[1].startsWith('./') || PURE.includes(m[1]), `${f} imports ${m[1]}`);
  }
  // Phase 3: the isolated DWIE Worker imports only DWIE modules; the production-side entrypoint (an unapplied
  // design) imports only the evidence interface and the runtime.
  for (const f of jsFiles(join(ROOT, 'dwie-worker/src'), new Set())) {
    for (const m of readFileSync(f, 'utf8').matchAll(/from\s+['"]([^'"]+)['"]/g)) assert.ok(/^\.\.\/\.\.\/dwie\/[a-z0-9-]+\.js$/.test(m[1]), `${f} imports ${m[1]}`);
    assert.ok(!/WEATHER_DB['"]?\s*[\].]|env\.WEATHER_DB/.test(readFileSync(f, 'utf8')), `${f} uses the production database`);
  }
  for (const f of jsFiles(join(ROOT, 'dwie-worker/production-side'), new Set()))
    for (const m of readFileSync(f, 'utf8').matchAll(/from\s+['"]([^'"]+)['"]/g)) assert.ok(['cloudflare:workers', '../../dwie/evidence.js'].includes(m[1]), `${f} imports ${m[1]}`);
  for (const lib of ['candidate/parcel.js', 'candidate/v2/profile.js', 'candidate/v3/initiation.js']) {
    const src = readFileSync(join(ROOT, lib), 'utf8');
    for (const m of src.matchAll(/^import[^;]*?from\s+['"]([^'"]+)['"]/gm)) assert.ok(['../parcel.js', './parcel.js'].includes(m[1]), `${lib} imports ${m[1]}: no longer a pure library`);
    assert.ok(!/fetch\(|\.prepare\(|env\./.test(src), `${lib} does I/O`);
  }
});

test('isolation: DWIE workflows are manual, never scheduled, never on main', () => {
  for (const wf of readdirSync(join(ROOT, '.github/workflows')).filter(f => f.startsWith('dwie-'))) {
    const y = readFileSync(join(ROOT, '.github/workflows', wf), 'utf8');
    if (['dwie-archive.yml', 'dwie-probe.yml'].includes(wf)) assert.ok(!/^\s*push:/m.test(y), `${wf} must be dispatch-only (Phase 2)`);
    assert.ok(!/^\s*schedule:/m.test(y), `${wf} has a schedule`);
    for (const m of y.matchAll(/branches:\s*\[([^\]]*)\]/g)) assert.ok(!/\bmain\b/.test(m[1]), `${wf} runs on main`);
    assert.ok(!/wrangler\s+(deploy|d1)/.test(y), `${wf} deploys or touches D1`);
  }
});
