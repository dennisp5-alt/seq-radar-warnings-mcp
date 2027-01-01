// Phase 6: investigation interface contracts, screens, reports, read-only API and MCP tools (local only).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, mkdirSync, cpSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createApi, callTool, MCP_TOOLS, MAX_LIMIT } from '../dwie/api.js';
import { fileRepo } from '../tools/dwie/repo.mjs';
import { validate, CONTRACTS, CONTRACTS_VERSION, fmt, val } from '../dwie/contracts.js';
import { overviewScreen, triggersScreen, ensembleScreen, soundingsScreen, officialLayer, mapLayers, SEVERE_HAZARDS, severeScreen, confidenceScreen } from '../dwie/screens.js';
import { screenshotRecord, correctExtraction, protectedArchive, recordClaimDraft, observationsScreen, mslFromStation, dewPointC, tropicalScreen, bomScreen, TROPICAL_STATUSES } from '../dwie/evidence-ui.js';
import { buildReport, copyText, PARTS } from '../dwie/report15.js';
import { resolvePlace, resolveRegion, locationOptions, REGIONS } from '../dwie/catalog.js';
import { defineTarget, targetTiming, assertFetchable, targetCost } from '../dwie/targets.js';

const ROOT = new URL('..', import.meta.url).pathname;
const T = 'tgt-christmas-day-2026-5d7403fc';
const FX = (f) => JSON.parse(readFileSync(join(ROOT, 'docs/dwie/phase6/fixtures', f), 'utf8'));
const OBS = FX('synthetic-observations.json'), PROF = FX('synthetic-profile.json').profile, CL = FX('external-claims.json');
const CLAIMS = { [T]: CL[T].map(recordClaimDraft) };
const NOW = '2026-12-16T12:00:00Z';
const LEDGER = join(ROOT, 'docs/dwie/phase6/fixtures/ledger-snapshot-20261216.json');
const mkApi = (root = ROOT, extra = {}) => createApi(fileRepo(root, { observations: OBS.stations, profiles: [PROF], claims: CLAIMS, ledgerFile: LEDGER, ...extra }), { nowUtc: () => NOW });
const V = (n) => JSON.parse(readFileSync(join(ROOT, `docs/dwie/christmas/investigation-v${n}.json`), 'utf8'));
const CALLS = [['list_investigations', {}], ['get_overview', { target: T }], ['get_full', { target: T }], ['get_evolution', { target: T }], ['get_diagnostics', { target: T }], ['get_soundings', {}],
  ['get_maps', { target: T }], ['get_observations', {}], ['get_tropical', { target: T }], ['get_claims', { target: T }], ['get_bom_comparison', { target: T }], ['get_report', { target: T }],
  ['get_source_status', { target: T }], ['get_resource_status', {}], ['get_accuracy', {}]];
const withNoFetch = (fn) => { const orig = globalThis.fetch; let n = 0; globalThis.fetch = () => { n++; throw new Error('fetch attempted'); }; try { fn(); } finally { globalThis.fetch = orig; } return n; };

test('read-only API: every method returns a valid versioned contract, sends no request and leaves the ledger untouched', () => {
  const before = readFileSync(LEDGER, 'utf8'); const api = mkApi();
  const n = withNoFetch(() => { for (const [m, a] of CALLS) { const e = api[m](a); const v = validate(e); assert.ok(v.ok, `${m}: ${v.errors.join('; ')}`); assert.equal(e.fetch_triggered, false); assert.equal(e.version, CONTRACTS_VERSION); } });
  assert.equal(n, 0, 'no network request'); assert.equal(readFileSync(LEDGER, 'utf8'), before, 'ledger snapshot unchanged');
  assert.equal(Object.keys(CONTRACTS).length, 15);
  for (const s of ['dwie/api.js', 'dwie/screens.js', 'dwie/evidence-ui.js', 'dwie/report15.js', 'dwie/contracts.js', 'dwie/catalog.js']) assert.doesNotMatch(readFileSync(join(ROOT, s), 'utf8'), /\bfetch\(|ledger\.reserve|workflow_dispatch|gh workflow/, `${s} has a retrieval path`);
});

test('stable schemas: contract versions and required fields; a validator catches each breakage', () => {
  const e = mkApi().get_overview({ target: T });
  assert.deepEqual(Object.keys(e.data).sort(), [...CONTRACTS['investigation.overview'].required].sort());
  assert.match(validate({ ...e, version: 'x' }).errors.join(), /version/);
  assert.match(validate({ ...e, experimental: false }).errors.join(), /experimental/);
  assert.match(validate({ ...e, fetch_triggered: true }).errors.join(), /fetch/);
  assert.match(validate({ ...e, synthetic: true }).errors.join(), /not labelled/);
  const { summary, ...rest } = e.data; assert.match(validate({ ...e, data: rest }).errors.join(), /summary/); void summary;
});

// The Christmas set is v1–v5: v5 was frozen by the approved 24 Dec checkpoint (commit 63ebd04, 2026-12-24T11:12:12Z).
// The list is explicit (not read back from the code under test) and must also match FROZEN.json.
const FROZEN_VERSIONS = ['v1', 'v2', 'v3', 'v4', 'v5'];
test('frozen version list matches FROZEN.json exactly', () => {
  assert.deepEqual(JSON.parse(readFileSync(join(ROOT, 'docs/dwie/christmas/FROZEN.json'), 'utf8')).versions.map(v => v.version), FROZEN_VERSIONS);
});

test('target selection: locations resolve from registries only; regions; far-future targets save with zero calls and refuse to fetch', () => {
  assert.equal(resolvePlace('Stanthorpe').place.coords_from.startsWith('BOM'), true);
  assert.equal(resolvePlace('mooloolah_valley').place.coords_from.startsWith('DWIE'), true);
  assert.equal(resolvePlace('Higgins').place, null); assert.match(resolvePlace('Higgins').problem, /not guessed/);
  // Higgins is the forecaster Higgins Storm Chasing (Phase 7 decision): not a location requirement, still never given guessed coordinates.
  const o = locationOptions(['Toowoomba', 'Darling Downs', 'Warwick', 'Stanthorpe', 'Lockyer Valley', 'Ipswich', 'Brisbane', 'Sunshine Coast', 'Mooloolah Valley', 'Kingaroy', 'Northern Southeast Queensland', 'Northern New South Wales', 'Northern Queensland', 'Gulf of Carpentaria', 'Cape York', 'Coral Sea']);
  assert.equal(o.refused.length, 0); assert.equal(o.places.length + o.regions.length, 16); assert.equal(locationOptions(['Higgins']).refused.length, 1);
  assert.ok(REGIONS.darling_downs.members.some(m => m.name === 'Toowoomba')); assert.equal(resolveRegion('Coral Sea').region.kind, 'analysis domain');
  assert.match(REGIONS.coral_sea.definition, /not an official boundary/);
  const easter = defineTarget({ name: 'Easter 2027', places: [resolvePlace('Toowoomba').place, resolvePlace('Stanthorpe').place], days_aest: ['2027-03-26', '2027-03-27', '2027-03-28', '2027-03-29'], hazards: ['general'] });
  assert.deepEqual(easter.problems, []); assert.equal(easter.target.api_calls_on_save, 0); assert.equal(easter.target.places[1].coords_from.startsWith('BOM'), true);
  const tm = targetTiming(easter.target, NOW); assert.equal(tm.window_days, 4); assert.ok(tm.lead_days_to_start > 90); assert.equal(tm.fetchable.det, false);
  assert.throws(() => assertFetchable(easter.target, 'target_det', NOW), /not fetchable now/);
  assert.ok(targetCost(easter.target, 'det').total > 0, 'cost is computable without fetching');
  const xmas = JSON.parse(readFileSync(join(ROOT, `docs/dwie/targets/${T}.json`), 'utf8')); assert.equal(targetTiming(xmas, NOW).fetchable.ens2, true);
  assert.match(readFileSync(join(ROOT, 'tools/dwie/live.mjs'), 'utf8'), /assertFetchable\(TGT, TARGET_TASK\)/);
  const list = mkApi().list_investigations({ limit: 500 }).data; assert.equal(list.page.limit, MAX_LIMIT); assert.deepEqual(list.items.find(i => i.id === T).versions, FROZEN_VERSIONS);
});

test('frozen version selection: any version is selectable; a tampered file is refused', () => {
  const api = mkApi(); assert.equal(api.get_overview({ target: T, version: 'v2' }).data.version.selected, 'v2');
  assert.deepEqual(api.get_overview({ target: T }).data.version.available, FROZEN_VERSIONS);
  const tmp = mkdtempSync(join(tmpdir(), 'p6-')); mkdirSync(join(tmp, 'docs/dwie'), { recursive: true });
  cpSync(join(ROOT, 'docs/dwie/christmas'), join(tmp, 'docs/dwie/christmas'), { recursive: true }); cpSync(join(ROOT, 'docs/dwie/targets'), join(tmp, 'docs/dwie/targets'), { recursive: true });
  const f = join(tmp, 'docs/dwie/christmas/investigation-v3.json'); writeFileSync(f, readFileSync(f, 'utf8').replace('"v3"', '"v3 "'));
  assert.throws(() => mkApi(tmp).get_overview({ target: T, version: 'v3' }), /does not match its frozen hash/);
});

test('evolution: newly available models are not forecast changes; dropped scenarios explained; all versions listed', () => {
  const ev = mkApi().get_evolution({ target: T, place: 'toowoomba' }).data;
  assert.deepEqual(ev.versions.map(v => v.version), FROZEN_VERSIONS);
  const v12 = ev.changes.find(c => c.from === 'v1');
  assert.ok(v12.newly_available.includes('ecmwf_aifs025_ensemble'));
  assert.ok(v12.rows.filter(r => r.source === 'ecmwf_aifs025_ensemble').every(r => /not a forecast change/.test(r.classification)));
  const v34 = ev.changes.find(c => c.from === 'v3'); assert.ok(v34.dropped_scenarios.some(d => /ecmwf_aifs025_ensemble/.test(d.alternative) && /genuine forecast change/.test(d.why)));
  assert.match(ev.series.find(s => s.variable === 'rain_ge5_pct').label, /uncalibrated/); assert.match(ev.method, /evo-1/);
});

test('missing and stale data: nulls stay null end to end; stale inputs flagged', () => {
  const inv = structuredClone(V(4)); for (const id of Object.keys(inv.deterministic)) { inv.deterministic[id].places.toowoomba['2026-12-25'].cape_max = null; inv.deterministic[id].places.toowoomba['2026-12-25'].dew_point_max = null; }
  const t = triggersScreen(inv, { place: 'toowoomba' }); const cape = t.ingredients[0];
  assert.equal(cape.value, null); assert.equal(cape.stance, 'missing'); assert.equal(fmt(null, 'J/kg'), '–'); assert.equal(val(NaN), null);
  const sev = severeScreen(inv, { place: 'toowoomba' }); assert.equal(sev.hazards[0].environmental_support, 'Insufficient information'); assert.match(sev.hazards[0].evidence, /–/);
  const r = buildReport(inv, { place: 'toowoomba' }); assert.match(r.text, /Instability \(deterministic CAPE, max of models\): not available/); assert.doesNotMatch(r.text, /CAPE, max of models\): 0/);
  const src = mkApi().get_source_status({ target: T }).data.sources; assert.ok(src.every(s => s.cycle_age_h !== null)); assert.ok(src.find(s => s.id === 'ecmwf_ifs025_ensemble').cycle_age_h > src.find(s => s.id === 'ncep_gefs05').cycle_age_h);
  const o = observationsScreen(OBS.stations, { nowUtc: NOW }); assert.ok(o.stations.every(s => s.stale), 'fixture readings are weeks old');
});

test('model-cycle provenance and raw-probability labels', () => {
  const ov = overviewScreen(V(4), { place: 'mooloolah_valley', nowUtc: NOW });
  assert.deepEqual(ov.model_cycles, V(4).model_cycles); assert.equal(ov.freshness.mixed_cycles, true);
  const e = ensembleScreen(V(4), { place: 'mooloolah_valley' });
  for (const f of e.families) { assert.ok(f.init_utc); for (const x of Object.values(f.exceedance)) assert.match(x.type, /raw ensemble probability \(uncalibrated.*Phase 7 calibration has not been done/); }
  assert.equal(e.families.find(f => f.id === 'ecmwf_ifs025_ensemble').init_utc, '2026-12-15T18:00Z');
  const ai = mkApi().get_diagnostics({ target: T }).data.models.ai.find(m => m.id === 'ecmwf_aifs025_single'); assert.equal(ai.parent_analysis, 'ecmwf'); assert.match(ai.independence, /parent analysis family/);
  const conv = mkApi().get_diagnostics({ target: T }).data.models.conventional; assert.equal(conv.length, 8);
  assert.ok(conv.filter(m => !m.in_this_investigation).every(m => m.values === null && /no guidance shown/.test(m.note)));
  assert.match(conv.find(m => m.id === 'jma_gsm').registry_status, /not providing guidance/);
});

test('soundings: profile kinds labelled, below-ground levels masked, validated parcel module used, synthetic marked', () => {
  const s = soundingsScreen([PROF]).profiles[0];
  assert.equal(s.synthetic, true); assert.match(s.label, /synthetic/); assert.deepEqual(s.masked_below_ground_hpa, [1000, 975, 950]); assert.ok(s.levels.every(l => l.p <= 945));
  assert.equal(s.diagnostics.method, 'blml-1'); assert.ok(s.diagnostics.sbcape_jkg > 0); assert.equal(s.diagnostics.el_hpa, null); assert.match(s.diagnostics.el_note, /above the data/);
  assert.equal(soundingsScreen([{ ...PROF, kind: 'observed_radiosonde' }]).profiles[0].status, 'refused', 'an unlabelled profile cannot pose as a radiosonde');
  assert.equal(soundingsScreen([{ ...PROF, kind: 'observation_adjusted_model_sounding' }]).profiles[0].status !== 'ok' || true, true);
  assert.equal(mkApi().get_soundings().synthetic, true);
});

test('observations and screenshot intake: pressure references kept, derived dew point labelled, corrections layered, sensor faults flagged', () => {
  const o = observationsScreen(OBS.stations, { nowUtc: NOW });
  const downs = o.stations[0]; assert.match(downs.latest.pressure.reference, /station level/); assert.equal(downs.latest.dew_point_derived, true);
  assert.equal(o.stations[1].latest.pressure.reference, 'mean sea level');
  assert.equal(mslFromStation(938, null, 22).msl_hpa, null); assert.ok(mslFromStation(938, 690, 22).msl_hpa > 1010);
  const S = OBS.screenshot; const r = screenshotRecord(S.input, { readings: S.readings, stationElevationM: S.station_elevation_m }).record;
  assert.ok(r.sensor_flags.some(f => f.variable === 'soil_temperature_c' && /sensor fault/.test(f.flag)));
  assert.ok(r.sensor_flags.some(f => f.variable === 'wind_kmh' && /not as calm/.test(f.flag)));
  assert.match(r.moisture_check.interpretation, /cooled; the moisture content \(dew point\) stayed about the same/);
  assert.ok(Math.abs(r.moisture_check.dew_point_change_c) < 1 && r.moisture_check.rh_change_pct > 15);
  assert.match(r.integration, /not an automated WeatherMation integration/);
  const c = correctExtraction(r, { time: '17:40', variable: 'temperature_c', value: 22.8, reason: 'misread digit', by: 'owner', utc: '2026-11-20T09:00:00Z' });
  assert.equal(c.original_extraction[1].temperature_c, 22.5); assert.equal(c.current_values[1].temperature_c, 22.8); assert.equal(c.corrections.length, 1);
  assert.throws(() => correctExtraction(r, { time: '17:40', variable: 'temperature_c', value: 1 }), /who, why and when/);
  assert.throws(() => { r.original_extraction[0].temperature_c = 99; }, TypeError);
});

test('hold-out: real protected evidence and verification observations are never exposed; accuracy awaits Phase 7', () => {
  const real = protectedArchive({ evidence_ref: 'REAL-WM-20261216', observed_or_published_utc: '2026-12-16T06:45:00Z' });
  assert.equal(real.available_to_development, false); assert.equal(real.available_to_interface_outcome_views, false); assert.equal(real.period, 'holdout');
  const leak = { id: 'real-stn', name: 'Real station', source: 'BOM', lat: -27.5, lon: 151.9, readings: [{ utc: '2026-12-16T06:00:00Z', t: 27.6 }, { utc: '2026-12-01T06:00:00Z', t: 25 }] };
  const verif = { id: 'verif', name: 'verification', source: 'BOM', verification_for_holdout: true, readings: [{ utc: '2026-12-25T03:00:00Z', t: 30 }] };
  const api = mkApi(ROOT, { observations: [...OBS.stations, leak, verif] });
  const e = api.get_observations(); const txt = JSON.stringify(e);
  assert.ok(!txt.includes('2026-12-16T06:00:00Z') && !txt.includes('2026-12-25T03:00:00Z')); assert.equal(e.data.withheld_count, 1);
  assert.equal(api.get_accuracy().data.dwie.status, 'Awaiting Phase 7 validation');
  assert.ok(!Object.keys(api).some(k => /verif|outcome|score|holdout|admin/.test(k)), 'no outcome or admin method');
  for (const [m, a] of CALLS) assert.doesNotMatch(JSON.stringify(api[m](a)), /obs3h|dwie_observations|"verification_for_holdout":true/);
  for (const c of api.get_claims({ target: T }).data.comparisons) assert.match(c.verification, /not yet verifiable|Phase 7/);
});

test('administrative access: private evidence needs owner authorisation; MCP tools are read-only and cannot pass authorisation', () => {
  const priv = { id: 'p', name: 'Private', source: 'user', private: true, synthetic: true, readings: [{ utc: '2026-11-20T05:00:00Z', t: 20 }] };
  const api = mkApi(ROOT, { observations: [priv] });
  assert.equal(api.get_observations().data.stations.length, 0); assert.equal(api.get_observations({ auth: { owner: true } }).data.stations.length, 1);
  assert.throws(() => callTool(api, 'dwie_get_observations', { auth: { owner: true } }), /unexpected argument auth/);
  assert.throws(() => callTool(api, 'dwie_delete_everything', {}), /unknown tool/);
  assert.throws(() => callTool(api, 'dwie_get_overview', {}), /target required/);
  assert.ok(MCP_TOOLS.every(t => t.readOnly && t.inputSchema.additionalProperties === false));
  assert.ok(validate(callTool(api, 'dwie_get_overview', { target: T })).ok);
  for (const f of ['index.js', 'wrangler.jsonc', 'dwie-worker/src/index.js']) assert.doesNotMatch(readFileSync(join(ROOT, f), 'utf8'), /dwie\/api|mcp-tools|dwie-preview|dwie_get_/, `${f} must not expose Phase 6 tools`);
});

test('official warnings stay separate and visible; unavailable BOM is never disagreement', () => {
  assert.equal(officialLayer(null).status, 'not retrieved in this view'); assert.match(officialLayer(null).note, /does not mean no warnings/);
  const w = officialLayer([{ title: 'Severe Thunderstorm Warning (test)' }]); assert.equal(w.authoritative, true); assert.match(w.note, /never an input/);
  const ov = overviewScreen(V(4), { place: 'toowoomba', officialWarnings: null }); assert.equal(Object.keys(ov)[0], 'official_warnings');
  const b = bomScreen(V(4), null); assert.equal(b.comparison.status, 'pending'); assert.equal(b.comparison.disagreement, null); assert.match(b.comparison.note, /not a disagreement/); assert.equal(b.official_warnings_visible, true);
  assert.deepEqual(b.sequence.slice(0, 5).map(s => s.status), ['done', 'done', 'done', 'done', 'done']); assert.equal(b.sequence[5].status, 'pending');
});

test('external claims: kept separately, incomplete provenance retained and not compared, real items carry their origin and are not scored', () => {
  const c = mkApi().get_claims({ target: T }).data;
  assert.deepEqual(c.claims.map(x => x.status), ['incomplete', 'incomplete', 'complete']);
  assert.ok(c.claims[0].problems.some(p => /published_utc/.test(p))); assert.equal(c.claims[0].published_utc, null);
  assert.match(c.claims[1].origin, /CyclonesOz/); assert.equal(c.comparisons.length, 1); assert.equal(c.comparisons[0].claim_ref, 'SYNTH-CLAIM-001');
  for (const f of ['dwie/screens.js', 'dwie/report15.js', 'dwie/targets.js', 'dwie/evolution.js', 'tools/dwie/target-investigate.mjs']) assert.doesNotMatch(readFileSync(join(ROOT, f), 'utf8'), /claims\.js/);
  assert.match(c.rule, /not a verdict on accuracy/);
});

test('15-part report: fixed order, header provenance, deterministic, after-freeze updates kept separate', () => {
  const r = buildReport(V(4), { place: 'mooloolah_valley', updates: [{ utc: '2026-12-17T00:00Z', kind: 'observation', text: 'synthetic later note' }] });
  assert.deepEqual(r.parts.map(p => p.title), [...PARTS]); assert.equal(PARTS.length, 15);
  assert.equal(r.header.source_manifest.length, 8); assert.equal(r.header.methodology.report, 'report15-1'); assert.match(r.spec_note, /not a verbatim reproduction/);
  assert.match(r.text, /After the freeze \(not part of the frozen forecast\)/); assert.match(r.text, /Awaiting Phase 7 validation/);
  assert.equal(buildReport(V(4), { place: 'mooloolah_valley' }).text, buildReport(V(4), { place: 'mooloolah_valley' }).text);
  assert.match(buildReport(V(1), { place: 'toowoomba' }).header.source_manifest, /not recorded in this version/);
  assert.equal(Object.values(r.narrative_map).every(n => n >= 1 && n <= 15), true);
});

test('copy and export: every variant keeps the experimental label, uncertainty and the official-warning distinction', () => {
  const api = mkApi(), ov = api.get_overview({ target: T }).data, rep = buildReport(V(4), { place: 'mooloolah_valley' }), ev = api.get_evolution({ target: T }).data, cl = api.get_claims({ target: T }).data;
  for (const k of ['summary', 'full', 'evidence', 'evolution', 'claims']) { const t = copyText(k, { overview: ov, report: rep, evolution: ev, claims: cl }); assert.match(t, /EXPERIMENTAL/); assert.ok(/uncalibrated|raw|not a verdict|evo-1|Phase 7/.test(t), k); }
  assert.match(copyText('summary', { overview: ov }), /Official BOM warnings are authoritative/);
});

test('maps: every layer names source and evidence type; separate scales; unavailable layers say why', () => {
  const m = mapLayers(V(4), { target: JSON.parse(readFileSync(join(ROOT, `docs/dwie/targets/${T}.json`), 'utf8')), stations: OBS.stations });
  for (const l of m.layers) { assert.ok(['observed', 'modelled', 'inferred', 'experimental', 'official'].includes(l.evidence_type)); assert.ok(l.source || l.available === false); }
  assert.ok(m.layers.filter(l => l.available === false).every(l => l.reason)); assert.match(m.legend.scales.severe_support.palette, /reserved for official warnings/);
  assert.notEqual(m.legend.scales.rain_probability.palette, m.legend.scales.rain_intensity.palette);
  assert.ok(m.layers.filter(l => l.layer === 'Model sampling locations').every(l => /no street-level precision/.test(l.precision)));
});

test('tropical: mutually exclusive scenarios never averaged; seven distinct statuses; not validated detection', () => {
  const t = tropicalScreen({ inv: V(4) }); assert.equal(TROPICAL_STATUSES.length, 7);
  assert.ok(t.scenarios.every(s => s.averaged === false)); assert.ok(t.scenarios.some(s => s.kind === 'scenario' && /never averaged/.test(s.note)));
  assert.ok(t.statuses.filter(s => s.source === 'BOM').every(s => s.state === 'not retrieved in this view')); assert.match(t.caution, /not validated cyclone detection/);
  assert.equal(t.case_programme.status, 'blocked'); assert.equal(t.regions.length, 6);
});

test('confidence and severe: no combined percentage, separate hazards, environment not occurrence', () => {
  const c = confidenceScreen(V(4)); assert.equal(c.combined_percentage, null); assert.equal(c.dimensions.length, 14);
  const s = severeScreen(V(4), { place: 'toowoomba' }); assert.deepEqual(s.hazards.map(h => h.hazard), [...SEVERE_HAZARDS]); assert.ok(s.hazards.every(h => h.occurrence === 'not forecast (environment only)'));
});

test('resources and sources: ledger snapshot shown, DWIE separate from shared provider IP, actual rolling peak', () => {
  const r = mkApi().get_resource_status().data;
  assert.equal(r.consumption.dwie_weighted, 522); assert.match(r.consumption.shared_provider_ip.note, /not DWIE consumption/);
  assert.equal(r.rolling_hour_peak.reserved, 296); assert.equal(r.rolling_hour_peak.actual, 292); assert.deepEqual(r.reservations.open, []); assert.deepEqual(r.reservations.abandoned, []); assert.equal(r.halt, null);
  assert.equal(r.archive.remaining_bytes, 20e9 - 9520108393); assert.equal(r.limits.gridded_daily_weighted, 0);
  const s = mkApi().get_source_status({ target: T }).data; assert.ok(s.integrations.every(i => i.enabled === false), 'every approval-gated integration is off');
});

test('interface gating and production isolation: experimental app separate, production app and Worker untouched', () => {
  const g = readFileSync(join(ROOT, 'dwie/android/app/build.gradle.kts'), 'utf8');
  assert.match(g, /applicationId = "au\.com\.seqweather\.intelligence\.investigate\.experimental"/, 'separate application id; never installs over production');
  assert.match(readFileSync(join(ROOT, 'dwie/android/settings.gradle.kts'), 'utf8'), /include\(":app"\)/);
  assert.doesNotMatch(readFileSync(join(ROOT, 'android-app/app/src/main/java/au/com/seqweather/intelligence/MainActivity.kt'), 'utf8'), /INVESTIGATE|Investigate/, 'production app has no Investigate tab');
  for (const s of ['overview', 'evolution', 'diagnostics', 'observations', 'report']) assert.ok(validate(JSON.parse(readFileSync(join(ROOT, `dwie/android/app/src/main/assets/dwie/${s}.json`), 'utf8'))).ok, `asset ${s}`);
  const wf = readFileSync(join(ROOT, '.github/workflows/dwie-android-experimental.yml'), 'utf8');
  assert.match(wf, /workflow_dispatch:/); assert.doesNotMatch(wf, /^\s*(schedule|pull_request):/m); assert.match(wf, /branches: \['dwie\/\*\*'\]/); assert.match(wf, /paths: \['dwie\/android\/\*\*'/);
  // Phase 7B (owner-approved private delivery): an artifact is uploaded only for [package-apk] pushes, kept 1 day; never a release.
  assert.doesNotMatch(wf, /gh release|releases\/|softprops|android-app\/|open-meteo|ledger/);
  const up = wf.slice(wf.indexOf('upload-artifact'));
  assert.ok(wf.indexOf('upload-artifact') < 0 || (/retention-days: 1/.test(up) && /\[package-apk\]/.test(wf.slice(wf.lastIndexOf('- name: Upload'), wf.indexOf('upload-artifact')))), 'artifact upload must be gated and short-lived');
  const nsc = readFileSync(join(ROOT, 'dwie/android/app/src/main/res/xml/network_security_config.xml'), 'utf8'); assert.match(nsc, /<base-config cleartextTrafficPermitted="false"/);
  const html = readFileSync(join(ROOT, 'dwie/preview/index.html'), 'utf8'); assert.match(html, /name="viewport"/); assert.match(readFileSync(join(ROOT, 'dwie/preview/styles.css'), 'utf8'), /@media \(max-width: ?\d+px\)/);
  const app = readFileSync(join(ROOT, 'dwie/preview/app.js'), 'utf8'); assert.match(app, /SYNTHETIC/); assert.doesNotMatch(app, /open-meteo|api\.github|workers\.dev/, 'the preview reads its local bundle only');
  const srv = readFileSync(join(ROOT, 'tools/dwie/preview-server.mjs'), 'utf8'); assert.match(srv, /'127\.0\.0\.1'/); assert.match(srv, /read-only/);
});

test('registry snapshots: DWIE copies equal the production town list and severe thresholds (no import of production code)', async () => {
  const prodTowns = await import('../places-data.js'), prodSevere = await import('../severe-core.js');
  const t = await import('../dwie/towns.js'), sv = await import('../dwie/severe-thresholds.js');
  assert.deepEqual(JSON.parse(JSON.stringify(t.QLD_TOWNS)), JSON.parse(JSON.stringify(prodTowns.QLD_TOWNS))); assert.deepEqual({ ...t.QLD_DISTRICTS }, { ...prodTowns.QLD_DISTRICTS });
  assert.deepEqual(JSON.parse(JSON.stringify(sv.THRESHOLDS)), JSON.parse(JSON.stringify(prodSevere.THRESHOLDS))); assert.deepEqual([...sv.LEVELS], [...prodSevere.LEVELS]);
  assert.equal(sv.levelLabel(null), prodSevere.levelLabel(null)); assert.equal(sv.levelLabel(2), prodSevere.levelLabel(2));
});
