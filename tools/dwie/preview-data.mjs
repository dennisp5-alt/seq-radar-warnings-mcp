// Phase 6: shared setup for the local preview — one read-only API over the stored frozen records plus labelled
// synthetic fixtures. Used by build-preview.mjs (static bundle + Android assets) and preview-server.mjs (local API).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createApi } from '../../dwie/api.js';
import { fileRepo } from './repo.mjs';
import { recordClaimDraft, screenshotRecord, correctExtraction, correctClaimProvenance } from '../../dwie/evidence-ui.js';
import { locationOptions } from '../../dwie/catalog.js';
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { SOURCES } from '../../dwie/registry.js';
import { OFFSHORE_POINTS } from '../../dwie/targets.js';

export const ROOT = new URL('../..', import.meta.url).pathname;
const FX = (f) => JSON.parse(readFileSync(join(ROOT, 'docs/dwie/phase6/fixtures', f), 'utf8'));
export const TARGET = 'tgt-christmas-day-2026-5d7403fc';
export function previewApi({ nowUtc = () => new Date().toISOString() } = {}) {
  const obs = FX('synthetic-observations.json'), prof = FX('synthetic-profile.json').profile, cl = FX('external-claims.json');
  const cor = FX('claim-corrections.json').corrections;
  const apply = (d) => cor.filter(c => c.evidence_ref === d.claim.evidence_ref).reduce((x, c) => correctClaimProvenance(x, c), d);
  const claims = Object.fromEntries(Object.entries(cl).filter(([k]) => k.startsWith('tgt-')).map(([k, v]) => [k, v.map(recordClaimDraft).map(apply)]));
  return createApi(fileRepo(ROOT, { observations: obs.stations, profiles: [prof], claims, ledgerFile: join(ROOT, 'docs/dwie/phase6/fixtures/ledger-snapshot-20261216.json'),
    bom: { [`${TARGET}:v4`]: JSON.parse(readFileSync(join(ROOT, 'docs/dwie/christmas/bom-comparison-v4.json'), 'utf8')) } }), { nowUtc });
}
export function intakeDemo() {
  const S = FX('synthetic-observations.json').screenshot;
  const r = screenshotRecord(S.input, { readings: S.readings, stationElevationM: S.station_elevation_m }).record;
  return { synthetic: true, label: 'SYNTHETIC screenshot intake demonstration', before: r, after: correctExtraction(r, { time: '17:40', variable: 'temperature_c', value: 22.8, reason: 'digit misread in the synthetic screenshot', by: 'owner (demo)', utc: '2026-11-20T09:00:00Z' }) };
}
// Higgins removed (Phase 7 brief: it refers to Higgins Storm Chasing, kept in the external-forecast system).
export const LOCATIONS = () => locationOptions(['Toowoomba', 'Darling Downs', 'Warwick', 'Stanthorpe', 'Lockyer Valley', 'Ipswich', 'Brisbane', 'Sunshine Coast', 'Mooloolah Valley', 'Kingaroy',
  'Northern Southeast Queensland', 'Northern New South Wales', 'Northern Queensland', 'Gulf of Carpentaria', 'Cape York', 'Coral Sea']);

/** The single stored-record bundle shared by the web preview, the Android app (bundled or via the local server) and tests. */
export function buildBundle({ nowUtc }) {
  const api = previewApi({ nowUtc: () => nowUtc }), places = ['mooloolah_valley', 'toowoomba'];
  const versions = api.list_investigations({}).data.items.find(i => i.id === TARGET).versions, perVersion = (fn) => Object.fromEntries(versions.map(v => [v, fn(v)]));
  const bundle = { built_for: nowUtc, target: TARGET, locations: LOCATIONS(), intake_demo: intakeDemo(), list: api.list_investigations({}), places: {}, versions,
    build: { commit: process.env.GITHUB_SHA || execSync('git rev-parse HEAD', { cwd: ROOT }).toString().trim(), built_for: nowUtc } };
  for (const place of places) bundle.places[place] = {
    overview: perVersion(v => api.get_overview({ target: TARGET, version: v, place })), evolution: api.get_evolution({ target: TARGET, place }),
    diagnostics: perVersion(v => api.get_diagnostics({ target: TARGET, version: v, place })), claims: perVersion(v => api.get_claims({ target: TARGET, version: v, place })),
    report: perVersion(v => api.get_report({ target: TARGET, version: v, place })) };
  return Object.assign(bundle, { soundings: api.get_soundings(), maps: api.get_maps({ target: TARGET }), observations: api.get_observations(), tropical: api.get_tropical({ target: TARGET }),
    bom: api.get_bom_comparison({ target: TARGET }), sources: api.get_source_status({ target: TARGET }), resources: api.get_resource_status(), accuracy: api.get_accuracy(),
    // Phase 7B (0.3.0): tropical screen per frozen version (evolution of offshore scenarios), readable names and recorded time windows
    tropical_by_version: perVersion(v => api.get_tropical({ target: TARGET, version: v })), names: displayNames(), windows: perVersion(v => windowsFor(v)) });
}

/** Readable names for internal identifiers (models from the registry; offshore points with coordinates). */
export function displayNames() {
  const OFF = { coral_sea_north: 'Northern Coral Sea', coral_sea_central: 'Central Coral Sea', tasman_north: 'Northern Tasman Sea' };
  const deg = ([la, lo]) => `${Math.abs(la)}°S ${lo}°E`;
  return { offshore: Object.fromEntries(Object.entries(OFFSHORE_POINTS).map(([k, c]) => [k, `${OFF[k] ?? k} (${deg(c)})`])),
    models: Object.fromEntries(SOURCES.map(s => [s.id, s.name])), places: { mooloolah_valley: 'Mooloolah Valley', toowoomba: 'Toowoomba' } };
}
/** Recorded time windows per version: offshore minima window from verified annotations when available. */
function windowsFor(v) {
  const p = join(ROOT, 'docs/dwie/phase7b/annotations', `${TARGET}-${v}.json`);
  const a = existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null, w = a ? Object.entries(a.deterministic).map(([id, d]) => ({ id, ...d.offshore_window })).filter(x => x.first_step_aest) : [];
  return { offshore_minima: w.length ? { per_model: w, note: 'minimum over the whole fetched period, not only the focus day' } : { per_model: [], note: 'window not recorded in this version; minimum over the whole fetched period' },
    place_minima: 'lowest value among each model\'s native steps on the focus day (AEST)' };
}
