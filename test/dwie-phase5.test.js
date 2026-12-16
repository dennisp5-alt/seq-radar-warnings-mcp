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
