// Phase 5 tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { rollingHourAudit } from '../dwie/ledgeraudit.js';
const ROOT = new URL('..', import.meta.url).pathname;

test('ledger audit: rolling-hour peaks reconstructed from the recorded 15 Dec reservations', () => {
  // Copied from the dwie-ledger branch (commit 4bb7011) reservations created on 15 Dec 2026.
  const R = {
    'actions:49521718505:grid_audit:1': { kind: 'api', created_utc: '2026-12-15T10:44:23.008Z', amount: 12, actual: 11.6, status: 'settled' },
    'actions:49525752504:christmas:1': { kind: 'api', created_utc: '2026-12-15T11:07:08.190Z', amount: 40, actual: 24, status: 'settled' },
    'actions:49525893922:christmas_ens1:1': { kind: 'api', created_utc: '2026-12-15T11:07:50.464Z', amount: 210, actual: 206, status: 'settled' },
    'actions:49536933510:christmas_ens2:1': { kind: 'api', created_utc: '2026-12-15T12:11:13.990Z', amount: 295, actual: 292, status: 'settled' },
  };
  const a = rollingHourAudit(R);
  assert.equal(a.peak_at_reservation.at_reservation, 295); assert.equal(a.peak_at_reservation.run_id, 'actions:49536933510:christmas_ens2:1');
  assert.equal(a.peak_actual.actual, 292);
  assert.equal(a.rows[2].at_reservation, 245.6); assert.equal(a.rows[2].actual, 241.6, 'the Phase 4 report figure is the 11:07 window, not the peak');
  assert.deepEqual(a.rows[3].runs_in_window, ['actions:49536933510:christmas_ens2:1']);
  assert.equal(a.within_limit, true);
});

import { defineTarget, targetCost, targetUrls } from '../dwie/targets.js';
test('saved targets: any place and window, no API on save, coordinates never guessed, costs known before fetching', () => {
  const xmas = defineTarget({ name: 'Christmas Day 2026', places: ['mooloolah_valley', 'toowoomba'], days_aest: ['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'], focus_day: '2026-12-25', offshore: true, created_utc: '2026-12-16T00:00:00Z' }).target;
  assert.equal(xmas.api_calls_on_save, 0); assert.equal(xmas.fetch.start_date, '2026-12-23'); assert.match(xmas.id, /^tgt-christmas-day-2026-[0-9a-f]{8}$/);
  assert.equal(defineTarget({ name: 'Christmas Day 2026', places: ['mooloolah_valley', 'toowoomba'], days_aest: ['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'], focus_day: '2026-12-25', offshore: true }).target.id, xmas.id, 'stable id');
  assert.deepEqual(targetCost(xmas, 'det').total, 24); assert.equal(targetCost(xmas, 'ens1').total, 206); assert.equal(targetCost(xmas, 'ens2').total, 292, 'matches the recorded Christmas runs');
  assert.match(defineTarget({ name: 'Higgins change', places: ['higgins'], days_aest: ['2026-12-20'] }).problems[0], /coordinates required/);
  const tw = defineTarget({ name: 'Toowoomba tomorrow afternoon', places: ['toowoomba'], window: { start_utc: '2026-12-17T02:00:00Z', end_utc: '2026-12-17T08:00:00Z', label: 'afternoon' }, hazards: ['thunderstorms'] }).target;
  assert.deepEqual(tw.days_aest, ['2026-12-17']); assert.equal(targetCost(tw, 'det').items.length, 4, 'no offshore requests unless asked');
  assert.match(defineTarget({ name: 'x', places: ['toowoomba'], days_aest: ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08'] }).problems[0], /at most 7 days/);
  assert.match(defineTarget({ name: 'x', places: [{ id: 'london', lat: 51.5, lon: 0 }], days_aest: ['2026-12-20'] }).problems[0], /outside/);
  assert.match(defineTarget({ name: 'x', places: ['toowoomba'], days_aest: ['2026-12-20'], hazards: ['meteor'] }).problems[0], /unknown hazard/);
  assert.ok(targetUrls(xmas, 'ens1').every(u => u.url.includes('temporal_resolution=native')));
});

import { compareVersions, explainChanges, evolutionSeries, persistenceChain } from '../dwie/evolution.js';
const V = (n) => JSON.parse(readFileSync(join(ROOT, `docs/dwie/christmas/investigation-v${n}.json`), 'utf8'));
test('evolution: like-for-like changes only; missing/new models, older cycles and window shifts are never atmospheric changes', () => {
  const v1 = V(1), v2 = V(2), v3 = V(3);
  const r12 = compareVersions(v1, v2, { place: 'mooloolah_valley', day: '2026-12-25' });
  assert.ok(r12.filter(r => r.source === 'ecmwf_aifs025_ensemble').every(r => /model newly available/.test(r.classification)), 'AI ensembles appeared in v2: availability, not weather');
  const r23 = compareVersions(v2, v3, { place: 'mooloolah_valley', day: '2026-12-25' });
  const gefs = r23.find(r => r.source === 'ncep_gefs05' && r.variable === 'rain_ge5_pct');
  assert.equal(gefs.classification, 'genuine forecast change'); assert.equal(gefs.delta, 38.7); assert.equal(gefs.probability_type, 'raw member fraction (uncalibrated)');
  const gfs = r23.find(r => r.source === 'gfs_seamless' && r.variable === 'tmax_c'); assert.equal(gfs.delta, -4.3);
  assert.ok(r23.every(r => !/methodology/.test(r.classification)), 'v2→v3 builders differ only in narrative, not numerics');
  assert.match(compareVersions(v2, { ...v3, numeric_methods: { id: 'other-2' } }, { place: 'toowoomba', day: '2026-12-25' })[0].classification, /methodology changed/);
  const ex = explainChanges(r23, { place: 'mooloolah_valley' }); assert.ok(ex.lines.some(l => /rain ge5 pct rose in \d of \d independent families/.test(l)));
  // synthetic: same cycle and a shifted window are refused as forecast changes
  const a = { builder: 'b', model_cycles: { x: '2026-12-15T00:00Z' }, ensembles: { ecmwf_ifs025_ensemble: { places: { p: { days: { d: { tmax: [20, 25, 30], rain_calendar: { median_mm: 1, members: 51, actual: { start_aest: '2026-12-25 01:00', end_aest: '2026-12-26 01:00' }, raw_exceedance_percent: { ge_5mm: 10 } } } } } } } } };
  const b = JSON.parse(JSON.stringify(a)); b.ensembles.ecmwf_ifs025_ensemble.places.p.days.d.tmax[1] = 28; b.ensembles.ecmwf_ifs025_ensemble.places.p.days.d.rain_calendar.actual.start_aest = '2026-12-24 22:00';
  a.model_cycles = { ecmwf_ifs025_ensemble: '2026-12-15T00:00Z' }; b.model_cycles = { ecmwf_ifs025_ensemble: '2026-12-15T12:00Z' };
  const r = compareVersions(a, b, { place: 'p', day: 'd' }).find(x => x.variable === 'tmax_median_c'); assert.match(r.classification, /accumulation window changed/);
  b.model_cycles.ecmwf_ifs025_ensemble = '2026-12-15T00:00Z'; b.ensembles.ecmwf_ifs025_ensemble.places.p.days.d.rain_calendar.actual.start_aest = '2026-12-25 01:00';
  assert.match(compareVersions(a, b, { place: 'p', day: 'd' }).find(x => x.variable === 'tmax_median_c').classification, /same model cycle/);
  b.model_cycles.ecmwf_ifs025_ensemble = '2026-12-15T12:00Z'; b.ensembles.ecmwf_ifs025_ensemble.places.p.days.d.rain_calendar.members = 50;
  assert.match(compareVersions(a, b, { place: 'p', day: 'd' }).find(x => x.variable === 'tmax_median_c').classification, /membership also changed/);
});
test('persistence: per-source class sequences, family support with ancestry, conventional vs AI, real sample size', () => {
  const p = persistenceChain([V(1), V(2), V(3)], { place: 'mooloolah_valley', day: '2026-12-25' });
  assert.equal(p.sample.versions, 3); assert.equal(p.sample.independent_families, 3);
  const gefs = p.per_source.find(x => x.source === 'ncep_gefs05'); assert.deepEqual(gefs.classes, ['dry', 'dry', 'light']); assert.match(gefs.flips[0], /v2→v3: dry → light \(wetter\)/);
  const aifs = p.per_source.find(x => x.source === 'ecmwf_aifs025_ensemble'); assert.equal(aifs.classes[0], 'missing'); assert.equal(aifs.family, 'ecmwf');
  assert.match(p.caution, /far too small/);
  const s = evolutionSeries([V(1), V(2), V(3)], { place: 'toowoomba', day: '2026-12-25', variable: 'tmax_median_c' });
  assert.ok(s.every(x => x.points.length === 3 && x.unit === '°C'));
});

import { guidanceAt, leadStatement } from '../dwie/extended.js';
test('extended range: narratives become less specific with lead; missing extended guidance is stated, not invented', () => {
  const ids = ['ecmwf_ifs025_ensemble', 'ncep_gefs05', 'ncep_gefs025', 'dwd_icon_global_eps'];
  const facts = { tmax_median: 27.4, tmax_p10: 24.2, tmax_p90: 30.6, rain_ge5_pct_range: [20, 45], tmax_anomaly_c: 1.8, wet_tendency: 'wetter than usual', storm_window: 'afternoon' };
  const leads = [3, 18, 48, 120, 260, 500, 1000];
  const st = leads.map(h => leadStatement(h, { ...facts, guidance: guidanceAt(h / 24, ids) }));
  for (let k = 1; k < st.length; k++) assert.ok(st[k].specificity <= st[k - 1].specificity, `${leads[k]} h is not less specific than ${leads[k - 1]} h`);
  const digits = st.map(s => (s.text.match(/\d+(\.\d+)?/g) || []).length); assert.ok(digits.at(-1) === 0 && digits[0] >= 1);
  assert.ok(!/afternoon|storm/.test(st[4].text), 'no storm timing at 8–15 days');
  assert.match(leadStatement(500, { ...facts, guidance: guidanceAt(500 / 24, ['ecmwf_ifs025_ensemble']) }).text, /No suitable model guidance|No extended ensemble/);
  assert.deepEqual(guidanceAt(20, ids).available, ['ncep_gefs05'], 'only GEFS 0.5 (35 days) reaches day 20');
  assert.match(leadStatement(2000, facts).text, /Seasonal context only/);
});

import { recordClaim, compareClaim, SUPPORT } from '../dwie/claims.js';
const CLAIM = { source: 'SYNTHETIC forecaster (test)', source_class: 'independent forecaster', published_utc: '2026-12-15T22:00:00Z', target: { start_utc: '2026-12-24T14:00:00Z', end_utc: '2026-12-25T14:00:00Z' },
  geography: 'Mooloolah Valley', claim_type: 'deterministic forecast', claimed_outcome: 'hot and stormy Christmas', excerpt: 'Christmas looks hot with storms', extraction_confidence: 'high', evidence_ref: 'SYNTH-CLAIM-001',
  numeric_claims: [{ variable: 'tmax_c', value: 34, precision: 'as stated' }, { variable: 'rain_ge_5mm', value: 1, precision: 'as stated', claim_is_possibility: true }, { variable: 'hail_cm', value: 2, precision: 'approximate' }] };
test('external claims: provenance, short excerpts only, explicit precision, official warnings separate', () => {
  assert.equal(recordClaim(CLAIM).problems.length, 0);
  assert.match(recordClaim({ ...CLAIM, excerpt: Array(30).fill('word').join(' ') }).problems[0], /summarise/);
  assert.match(recordClaim({ ...CLAIM, numeric_claims: [{ variable: 'tmax_c', value: 34 }] }).problems[0], /precision/);
  assert.match(recordClaim({ ...CLAIM, claim_type: 'official warning' }).claim.layer, /authoritative, shown separately/);
  assert.match(recordClaim({ ...CLAIM, claim_type: 'prophecy' }).problems[0], /claim_type/);
});
test('external claims: compared only with a frozen investigation; supported/unsupported is not "false"; verification gated', () => {
  const inv = V(3), c = recordClaim(CLAIM).claim;
  const r = compareClaim(c, inv, { place: 'mooloolah_valley', day: '2026-12-25', nowUtc: '2026-12-16T00:00:00Z' });
  assert.equal(r.results[0].support, 'not supported by currently available evidence', '34 °C sits above every family range at ~10 days, which is not contradiction');
  assert.match(r.results[0].reasons.at(-1), /not treated as contradiction/);
  assert.equal(r.results[1].support, 'conditional on a particular scenario');
  assert.equal(r.results[2].support, 'insufficient evidence to assess');
  assert.match(r.verification, /not yet verifiable/); assert.match(r.blind, /not a blind human assessment/); assert.match(r.note, /not a judgement/);
  assert.match(compareClaim(c, inv, { place: 'mooloolah_valley', day: '2026-12-25', nowUtc: '2026-12-27T00:00:00Z' }).verification, /reserved for Phase 7/);
  assert.throws(() => compareClaim(c, { ...inv, note: 'SYNTH-CLAIM-001' }, { place: 'mooloolah_valley', day: '2026-12-25' }), /independence breach/);
  assert.ok(r.results.every(x => SUPPORT.includes(x.support)));
});
test('independence: no investigation or fetch module imports the external-claim module', () => {
  const files = ['dwie/targets.js', 'dwie/evolution.js', 'dwie/extended.js', 'tools/dwie/live.mjs', 'tools/dwie/christmas.mjs', ...readdirSync(join(ROOT, 'tools/dwie')).filter(f => /target|investigat/.test(f)).map(f => `tools/dwie/${f}`)];
  for (const f of files) assert.ok(!/claims\.js/.test(readFileSync(join(ROOT, f), 'utf8')), `${f} must not import claims.js`);
});

import { buildNarrative, droppedAlternatives, PARTS } from '../dwie/narrative.js';
test('narrative: ten deterministic parts, labelled probabilities, and an explanation when an alternative disappears', () => {
  const v1 = V(1), v3 = V(3);   // the hot, dry GFS alternative was listed in v1 (v2's listing rule no longer reached it)
  const rows = compareVersions(v1, v3, { place: 'toowoomba', day: '2026-12-25' });
  const gone = droppedAlternatives(v1.synthesis.toowoomba.alternatives, v3.synthesis.toowoomba.alternatives, rows);
  const hot = gone.find(g => /gfs_seamless/.test(g.alternative)); assert.ok(hot, 'the hot, dry GFS scenario is reported as no longer supported');
  assert.match(hot.why, /tmax c 30\.6 → 26\.2 \(genuine forecast change\)/);
  const n = buildNarrative({ place: 'toowoomba', placeName: 'Toowoomba', synthesis: v3.synthesis.toowoomba, warnings: v3.warnings, scenario: v3.scenario_comparison, confidence: v3.confidence, evolution: explainChanges(rows, { place: 'toowoomba' }), dropped: gone });
  assert.deepEqual(Object.keys(n.parts), [...PARTS]); assert.match(n.labels.probabilities, /uncalibrated/); assert.match(n.labels.agreement, /not demonstrated accuracy/);
  assert.match(n.text, /No longer supported: hotter, drier scenario: gfs_seamless/);
  assert.equal(buildNarrative({ place: 'p', placeName: 'P', synthesis: { leading: 'x' } }).text, buildNarrative({ place: 'p', placeName: 'P', synthesis: { leading: 'x' } }).text, 'deterministic');
});

import { execFileSync } from 'node:child_process';
import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
test('generic target builder: reproduces frozen Christmas v3 numbers from the same inputs, freezes append-only, records a source manifest', () => {
  const L = 'docs/dwie/live', out = mkdtempSync(join(tmpdir(), 'tgt-')), T = 'docs/dwie/targets/tgt-christmas-day-2026-5d7403fc.json';
  const argv = ['tools/dwie/target-investigate.mjs', '--target', T, '--version', 'v3', '--det', `${L}/christmas-raw-202612151107.json.gz:${L}/christmas-202612151107.json`,
    '--ens', `${L}/christmas-ens-raw-202612151107.json.gz:${L}/christmas_ens1-202612151107.json`, '--ens', `${L}/christmas-ens-raw-202612151211.json.gz:${L}/christmas_ens2-202612151211.json`, '--previous', 'docs/dwie/christmas/investigation-v2.json'];
  execFileSync('node', argv, { cwd: ROOT, env: { ...process.env, DWIE_OUT: out }, stdio: 'pipe' });
  const a = V(3), b = JSON.parse(readFileSync(join(out, 'investigation-v3.json'), 'utf8'));
  const strip = (e) => JSON.parse(JSON.stringify(e, (k, v) => k === 'label' ? undefined : v));
  assert.deepEqual(strip(b.ensembles), strip(a.ensembles)); assert.deepEqual(b.deterministic, a.deterministic);
  for (const pl of Object.keys(a.synthesis)) { assert.equal(b.synthesis[pl].leading, a.synthesis[pl].leading); assert.deepEqual(b.synthesis[pl].alternatives, a.synthesis[pl].alternatives); }
  assert.equal(b.source_manifest.length, 8); assert.ok(b.source_manifest.every(m => /^[0-9a-f]{64}$/.test(m.sha256)));
  assert.equal(b.numeric_methods.id, 'acc-align-1+ens-stats-1'); assert.equal(b.evolution.previous_version, 'v2');
  assert.match(b.independence, /no external claim/);
  const frozen = JSON.parse(readFileSync(join(out, 'FROZEN.json'), 'utf8')); assert.equal(frozen.versions.length, 1); assert.equal(frozen.versions[0].external_claims_read_before_freeze, false);
  assert.throws(() => execFileSync('node', argv, { cwd: ROOT, env: { ...process.env, DWIE_OUT: out }, stdio: 'pipe' }), /already frozen/);
  assert.throws(() => execFileSync('node', ['tools/dwie/target-investigate.mjs', '--target', '/tmp/x.json', '--version', 'v1', '--det', 'a:b'], { cwd: ROOT, stdio: 'pipe' }), /saved target/);
  assert.ok(existsSync(join(ROOT, T)));
  const t = JSON.parse(readFileSync(join(ROOT, T), 'utf8')); assert.equal(t.api_calls_on_save, 0); assert.deepEqual(['det', 'ens1', 'ens2'].map(k => targetCost(t, k).total), [24, 206, 292]);
  assert.deepEqual(['det', 'ens1', 'ens2'].map(k => targetCost(t, k).reserve), [26, 210, 296]); assert.ok(['det', 'ens1', 'ens2'].every(k => targetCost(t, k).fits_one_hour));
});

import { surfacePressure, maskLevel, smokeTestPlan, runSmokeTest, interpretVerticalVelocity } from '../dwie/gridmask.js';
import { divergence } from '../dwie/spatial.js';
test('gridded: 925 hPa terrain masking, derived fields go missing over masked cells, smoke test planned but gated', () => {
  assert.ok(Math.abs(surfacePressure(0, 1013, 25) - 1013) < 1e-9);
  const ps700 = surfacePressure(700, 1013, 22); assert.ok(ps700 > 930 && ps700 < 940, `${ps700}`);
  const elev = Array.from({ length: 6 }, (_, i) => Array.from({ length: 6 }, (_, j) => j === 0 ? 900 : j === 1 ? 650 : 20));   // western column high (escarpment/Downs)
  const u = elev.map(r => r.map(() => 5)), v = elev.map(r => r.map((_, j) => j));
  const m = maskLevel(925, { u, v }, elev, { msl: elev.map(r => r.map(() => 1013)), t2m: elev.map(r => r.map(() => 25)) });
  assert.equal(m.status[0][0], 'below ground'); assert.equal(m.status[0][1], 'near-surface'); assert.equal(m.status[0][3], 'ok');
  assert.equal(m.counts['below ground'], 6); assert.equal(m.fields.u[2][0], null); assert.equal(m.fields.u[2][1], 5);
  const d = divergence(m.fields.u, m.fields.v); assert.equal(d.div[2][0], null); assert.equal(d.method[2][0], 'missing'); assert.equal(d.method[2][1], 'one-sided');
  const p = smokeTestPlan(); assert.equal(p.points, 36); assert.equal(p.enabled, false); assert.ok(p.weighted > 0 && p.reserve <= 300);
  assert.throws(() => runSmokeTest(), /gridded_pilot/); assert.throws(() => interpretVerticalVelocity(0.1), /unverified/);
});

import { tropicalEvolution } from '../dwie/tropical.js';
test('tropical: multi-cycle evolution reports persistence by family, movement between cycles, and missing cycles as missing', () => {
  const low = (lat, lon, p) => ({ lat, lon, msl_hpa: p, depth_hpa: 3, cyclonic: true, screen: { favourable: true, reasons: [] } });
  const cls = (sc, l) => ({ scenario: sc, closed_lows: l ? [l] : [], unfavourable: [] });
  const V0 = '2026-12-24T00:00:00Z', c = (d) => `2026-12-${d}T00:00:00Z`;
  const runs = [
    ...[16, 17, 18].map((d, k) => ({ model: 'ecmwf_ifs025', family: 'ecmwf', cycle_utc: c(d), valid_utc: V0, classification: cls('developing tropical low', low(-16 - k, 155 - k, 1002 - k)) })),
    { model: 'gfs_seamless', family: 'noaa', cycle_utc: c(16), valid_utc: V0, classification: cls('developing tropical low', low(-17, 156, 1001)) },
    { model: 'gfs_seamless', family: 'noaa', cycle_utc: c(17), valid_utc: V0, missing: 'not fetched' },
    { model: 'gfs_seamless', family: 'noaa', cycle_utc: c(18), valid_utc: V0, classification: cls('no tropical development', null) },
  ];
  const e = tropicalEvolution(runs)[V0];
  assert.equal(e.models.ecmwf_ifs025.consecutive_development_cycles, 3); assert.equal(e.persistent_development_signal, false, 'one family only');
  assert.equal(e.models.ecmwf_ifs025.steps[1].low_moved_km, 154); assert.equal(e.models.ecmwf_ifs025.steps[2].low_deepened_hpa, 1);
  assert.equal(e.models.gfs_seamless.steps[1].status, 'missing');
  assert.match(e.models.gfs_seamless.steps[2].change, /previous cycle missing/);
  assert.equal(e.models.ecmwf_ifs025.steps[0].lead_h, 192); assert.match(e.caution, /not a validated cyclone detection system/);
  const both = tropicalEvolution([...runs.filter(r => r.model === 'ecmwf_ifs025'), ...[16, 17, 18].map(d => ({ model: 'gfs_seamless', family: 'noaa', cycle_utc: c(d), valid_utc: V0, classification: cls('developing tropical low', low(-17, 156, 1000)) }))])[V0];
  assert.equal(both.persistent_development_signal, true); assert.deepEqual(both.families_with_persistent_signal.sort(), ['ecmwf', 'noaa']);
});

import { DatabaseSync } from 'node:sqlite';
import { splitSql } from '../dwie/store.js';
import { loadTargets } from '../tools/dwie/store-targets.mjs';
import { targetView, chartSpecOk } from '../dwie/interface.js';
test('schema 0005: additive, frozen versions append-only, claim types and support classes enforced; Christmas v1–v3 load with hash checks', () => {
  const db = new DatabaseSync(':memory:');
  for (const f of ['0001_dwie_shadow.sql', '0002_phase2.sql', '0003_phase3.sql', '0004_phase4.sql', '0005_phase5.sql']) for (const s of splitSql(readFileSync(join(ROOT, 'dwie/migrations', f), 'utf8'))) db.exec(s);
  assert.equal(db.prepare('SELECT MAX(version) v FROM dwie_migrations').get().v, 5);
  const target = JSON.parse(readFileSync(join(ROOT, 'docs/dwie/targets/tgt-christmas-day-2026-5d7403fc.json'), 'utf8'));
  const r = loadTargets(db, [{ target, dir: join(ROOT, 'docs/dwie/christmas') }]);
  assert.equal(r.versions, JSON.parse(readFileSync(join(ROOT, 'docs/dwie/christmas/FROZEN.json'), 'utf8')).versions.length); assert.ok(r.versions >= 3 && r.evolution_rows > 20);
  assert.throws(() => db.exec("UPDATE dwie_target_versions SET json_sha256 = 'x'"), /append-only/);
  assert.throws(() => db.exec("DELETE FROM dwie_target_versions"), /append-only/);
  assert.throws(() => db.exec("INSERT INTO dwie_targets VALUES ('t','n','{}','2026','saved',1)"), /CHECK/);
  assert.throws(() => db.exec("INSERT INTO dwie_external_claims VALUES ('c','s','x','p','r','a','b','g','prophecy','o',NULL,'[]','high','e',NULL)"), /CHECK/);
  const g = db.prepare("SELECT classification FROM dwie_evolution WHERE to_version='v3' AND source_id='ncep_gefs05' AND place='mooloolah_valley' AND variable='rain_ge5_pct'").get();
  assert.equal(g.classification, 'genuine forecast change');
  const p = db.prepare("SELECT classes_json FROM dwie_target_persistence WHERE source_id='ncep_gefs05' AND place='mooloolah_valley'").get(); assert.deepEqual(JSON.parse(p.classes_json).slice(0, 3), ['dry', 'dry', 'light'], 'v1–v3 unchanged');
  const rows = db.prepare('SELECT * FROM dwie_evolution').all();
  const view = targetView(target, [V(1), V(2), V(3)], { place: 'mooloolah_valley', evolutionRows: rows, persistence: persistenceChain([V(1), V(2), V(3)], { place: 'mooloolah_valley', day: '2026-12-25' }) });
  assert.ok(view.charts.every(c => chartSpecOk(c).ok)); assert.match(view.external_claims.layer, /never an input/); assert.equal(view.accuracy.status, 'not available');
  assert.ok(view.what_changed.length > 0);
});

import { targetVerification } from '../dwie/targets.js';
import { guardRecords } from '../dwie/periods.js';
test('hold-out: every Phase 5 outcome pathway refuses hold-out dates before Phase 7', () => {
  const xmas = JSON.parse(readFileSync(join(ROOT, 'docs/dwie/targets/tgt-christmas-day-2026-5d7403fc.json'), 'utf8'));
  assert.equal(targetVerification(xmas).status, 'reserved for Phase 7'); assert.equal(targetVerification(xmas).scored, false);
  const dev = defineTarget({ name: 'dev case', places: ['toowoomba'], days_aest: ['2026-12-07'] }).target;
  assert.equal(targetVerification(dev, [{ valid: '2026-12-07T04:00:00Z' }]).status, 'development verification permitted');
  assert.throws(() => targetVerification(dev, [{ valid: '2026-12-13T04:00:00Z' }]), /holdout/);
  assert.throws(() => targetVerification(dev, [], { purpose: 'evaluation' }), /Phase 7/);
  assert.throws(() => guardRecords([{ valid: '2026-12-25T02:00:00Z' }], { purpose: 'tuning', phase: 5 }), /holdout/);
  const r = compareClaim(recordClaim(CLAIM).claim, V(3), { place: 'mooloolah_valley', day: '2026-12-25', nowUtc: '2026-12-30T00:00:00Z' });
  assert.match(r.verification, /Phase 7/); assert.ok(r.results.every(x => !('error' in x) && !('observed' in x)), 'no errors computed');
  const src = ['dwie/evolution.js', 'dwie/claims.js', 'dwie/narrative.js', 'dwie/extended.js', 'tools/dwie/target-investigate.mjs'].map(f => readFileSync(join(ROOT, f), 'utf8')).join('\n');
  assert.ok(!/obs3h|observations\.json|dwie_observations/.test(src), 'no Phase 5 forecast pathway reads private or verification observations');
});
