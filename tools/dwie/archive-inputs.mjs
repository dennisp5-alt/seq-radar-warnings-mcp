// Build DWIE investigation inputs for a past day from the preserved archive extracts (docs/synoptic/dwie0), using only
// runs that were published before the data cut-off. Model data only: no observations, outcomes, warnings or
// production output, so a benchmark replay cannot see what happened.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const ROOT = new URL('../../', import.meta.url).pathname;
const load = (f) => JSON.parse(gunzipSync(readFileSync(ROOT + 'docs/synoptic/dwie0/' + f)).toString());
// Measured publication delays (Phase 1 availability probe): ECMWF 00/12 UTC +7.6 h, 06/18 UTC +6.5 h; GFS +3.8 h.
const DELAY_H = { ecmwf: { 0: 7.6, 12: 7.6, 6: 6.5, 18: 6.5 }, gfs: { 0: 3.8, 6: 3.8, 12: 3.8, 18: 3.8 } };
const ISSUANCE = { '0': 'previous_day', '12': 'morning', '18': 'afternoon_update' };

const toIso = (s) => s.replace(/T(\d{2})Z$/, 'T$1:00Z');
const addH = (iso, h) => new Date(Date.parse(iso) + h * 3600e3).toISOString().slice(0, 16) + 'Z';

let cache = null;
function extracts() {
  if (!cache) cache = { points: load('points.json.gz'), profiles: load('profiles.json.gz'), areas: load('areas.json.gz') };
  return cache;
}

/**
 * @param {string} day AEST date, e.g. '2026-12-10'
 * @param {string} cutoffUtc e.g. '2026-12-09T21:00Z' (7 am AEST)
 */
export function archiveInputs(day, cutoffUtc, { area = 'downs', place = 'toowoomba' } = {}) {
  const { points, profiles, areas } = extracts();
  const D = Date.parse(day + 'T00:00Z');
  const window = [3, 6].map(h => new Date(D + h * 3600e3).toISOString().slice(0, 16) + 'Z');   // 13:00 and 16:00 AEST
  const inits = new Set();
  for (const p of profiles) inits.add(p.model + '|' + p.init);
  const runs = [];
  for (const k of inits) {
    const [model, init] = k.split('|'); const iso = toIso(init), hh = new Date(iso).getUTCHours();
    const avail = Date.parse(iso) + DELAY_H[model][hh] * 3600e3;
    const lead = (D + 3 * 3600e3 - Date.parse(iso)) / 3600e3;
    if (avail <= Date.parse(cutoffUtc) && lead > 0 && lead <= 48) runs.push({ model, init_utc: iso, issuance: ISSUANCE[String(hh)] || 'other', available_utc: new Date(avail).toISOString().slice(0, 16) + 'Z' });
  }
  const used = new Set(runs.map(r => r.model + '|' + r.init_utc));
  const keep = (x) => used.has(x.model + '|' + toIso(x.init));
  const prof = profiles.filter(keep).map(p => ({ ...p, init_utc: toIso(p.init), valid_utc: addH(toIso(p.init), p.lead) }));
  const ar = areas.filter(keep).map(a => ({ ...a, init_utc: toIso(a.init), valid_utc: a.valid }));
  const pts = points.filter(keep).map(p => ({ ...p, init_utc: toIso(p.init), valid_utc: p.valid }));
  // Climatology of regional lift: every archived Downs value at 13:00 and 16:00 AEST, all days and runs.
  const clim = {};
  for (const f of ['conv10_max', 'mfc_max', 'w700_min']) clim[f] = areas.filter(a => a.area === area && /T0[36]:00Z$/.test(a.valid) && Number.isFinite(a[f])).map(a => a[f]).sort((x, y) => x - y);
  return {
    target_day_aest: day, area, place, cutoff_utc: cutoffUtc, window_valid_utc: window,
    runs, profiles: prof, areas: ar, points: pts, climatology: clim,
    expected_sources: ['ecmwf_ifs025', 'gfs_seamless', 'cmc_gem_gdps', 'meteofrance_arpege_world', 'ecmwf_aifs025_single', 'ncep_aigfs025'],
    missing_kinds: ['station observations at the cut-off (not used in archive replays)', 'radiosonde (no Brisbane sounding in the archive)', 'radar and satellite'],
    supplementary: [],
  };
}
