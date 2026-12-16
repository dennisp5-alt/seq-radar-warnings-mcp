// Phase 6: shared setup for the local preview — one read-only API over the stored frozen records plus labelled
// synthetic fixtures. Used by build-preview.mjs (static bundle + Android assets) and preview-server.mjs (local API).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createApi } from '../../dwie/api.js';
import { fileRepo } from './repo.mjs';
import { recordClaimDraft, screenshotRecord, correctExtraction } from '../../dwie/evidence-ui.js';
import { locationOptions } from '../../dwie/catalog.js';

export const ROOT = new URL('../..', import.meta.url).pathname;
const FX = (f) => JSON.parse(readFileSync(join(ROOT, 'docs/dwie/phase6/fixtures', f), 'utf8'));
export const TARGET = 'tgt-christmas-day-2026-5d7403fc';
export function previewApi({ nowUtc = () => new Date().toISOString() } = {}) {
  const obs = FX('synthetic-observations.json'), prof = FX('synthetic-profile.json').profile, cl = FX('external-claims.json');
  const claims = Object.fromEntries(Object.entries(cl).filter(([k]) => k.startsWith('tgt-')).map(([k, v]) => [k, v.map(recordClaimDraft)]));
  return createApi(fileRepo(ROOT, { observations: obs.stations, profiles: [prof], claims, ledgerFile: join(ROOT, 'docs/dwie/phase6/fixtures/ledger-snapshot-20261216.json'),
    bom: { [`${TARGET}:v4`]: JSON.parse(readFileSync(join(ROOT, 'docs/dwie/christmas/bom-comparison-v4.json'), 'utf8')) } }), { nowUtc });
}
export function intakeDemo() {
  const S = FX('synthetic-observations.json').screenshot;
  const r = screenshotRecord(S.input, { readings: S.readings, stationElevationM: S.station_elevation_m }).record;
  return { synthetic: true, label: 'SYNTHETIC screenshot intake demonstration', before: r, after: correctExtraction(r, { time: '17:40', variable: 'temperature_c', value: 22.8, reason: 'digit misread in the synthetic screenshot', by: 'owner (demo)', utc: '2026-11-20T09:00:00Z' }) };
}
export const LOCATIONS = () => locationOptions(['Toowoomba', 'Darling Downs', 'Warwick', 'Stanthorpe', 'Lockyer Valley', 'Ipswich', 'Brisbane', 'Higgins', 'Sunshine Coast', 'Mooloolah Valley', 'Kingaroy',
  'Northern Southeast Queensland', 'Northern New South Wales', 'Northern Queensland', 'Gulf of Carpentaria', 'Cape York', 'Coral Sea']);
