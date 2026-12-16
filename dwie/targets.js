// Phase 5A: saved target-date investigations. Saving a target is pure: it never calls an API and never schedules
// anything. A fetch happens only when a person dispatches the target tasks, through the ledger like every request.
import { PLACES as KNOWN } from './adapters.js';
import { weightOfUrl } from './adapters.js';
import { source } from './registry.js';

export const HAZARDS = Object.freeze(['general', 'heat', 'heavy_rain', 'thunderstorms', 'severe_storms', 'southerly_change', 'tropical', 'wind', 'fire_weather']);
export const DET_MODELS = Object.freeze(['ecmwf_ifs025', 'gfs_seamless', 'ecmwf_aifs025_single', 'ncep_aigfs025']);
const DET_PARAM = { gfs_seamless: 'gfs_global' };   // the request parameter used by the live Christmas fetches
export const ENS_SETS = Object.freeze({ ens1: ['ecmwf_ifs025_ensemble', 'ncep_gefs05', 'cmc_gem_global_ensemble'], ens2: ['ecmwf_aifs025_ensemble', 'ncep_aigefs025', 'google_weathernext2_ensemble'] });
export const OFFSHORE_POINTS = Object.freeze({ coral_sea_north: [-16.0, 152.0], coral_sea_central: [-20.0, 156.0], tasman_north: [-26.0, 158.0] });
export const DET_VARS = Object.freeze(['temperature_2m', 'dew_point_2m', 'relative_humidity_2m', 'precipitation', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'pressure_msl', 'cape',
  'wind_speed_850hPa', 'wind_direction_850hPa', 'relative_humidity_850hPa', 'relative_humidity_500hPa', 'temperature_500hPa', 'geopotential_height_500hPa']);
export const ENS_VARS = Object.freeze(['temperature_2m', 'precipitation', 'relative_humidity_2m', 'wind_speed_10m', 'wind_direction_10m', 'pressure_msl']);

const slug = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
const fnv = (s) => { let h = 0x811c9dc5; for (const c of new TextEncoder().encode(s)) { h ^= c; h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); };
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

/**
 * @param {{name:string, places:Array<string|{id,name,lat,lon}>, days_aest?:string[], focus_day?:string,
 *   window?:{start_utc,end_utc,label}, hazards?:string[], offshore?:boolean, region?:{name,bbox}, created_utc?:string}} spec
 */
export function defineTarget(spec) {
  const problems = [];
  if (!spec?.name) problems.push('name required');
  const places = (spec?.places || []).map(p => typeof p === 'string' ? (KNOWN[p] ? { id: p, name: p.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()), lat: KNOWN[p][0], lon: KNOWN[p][1], coords_from: 'registry' } : { id: p, missing: true }) : { coords_from: 'supplied', ...p });
  for (const p of places) if (p.missing || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) problems.push(`${p.id}: coordinates required (not guessed)`);
  else if (p.lat > -9 || p.lat < -45 || p.lon < 110 || p.lon > 160) problems.push(`${p.id}: outside the supported Australian domain`);
  if (!places.length && !spec?.region) problems.push('at least one place or a region required');
  let days = spec?.days_aest ?? [];
  if (spec?.window) {
    const s = Date.parse(spec.window.start_utc), e = Date.parse(spec.window.end_utc);
    if (!(e > s)) problems.push('window end must be after start');
    else { days = []; for (let t = s; t < e; t += 864e5) days.push(new Date(t + 10 * 3600e3).toISOString().slice(0, 10)); const last = new Date(e - 1 + 10 * 3600e3).toISOString().slice(0, 10); if (!days.includes(last)) days.push(last); }
  }
  if (!days.length) problems.push('days_aest or a window required');
  if (days.some(d => !/^\d{4}-\d{2}-\d{2}$/.test(d))) problems.push('days must be YYYY-MM-DD (AEST)');
  if (days.length > 7) problems.push('at most 7 days per target (split longer periods)');
  const hazards = spec?.hazards ?? ['general'];
  for (const h of hazards) if (!HAZARDS.includes(h)) problems.push(`unknown hazard ${h}`);
  if (problems.length) return { target: null, problems };
  const sorted = [...new Set(days)].sort();
  const created = spec.created_utc ?? new Date().toISOString().slice(0, 19) + 'Z';
  const id = `tgt-${slug(spec.name)}-${fnv(JSON.stringify({ n: spec.name, p: places.map(p => [p.id, p.lat, p.lon]), d: sorted, w: spec.window ?? null, h: hazards }))}`;
  return { problems: [], target: Object.freeze({ id, name: spec.name, places, region: spec.region ?? null, days_aest: sorted, focus_day: spec.focus_day ?? sorted[0],
    window: spec.window ?? null, hazards, offshore: !!spec.offshore, created_utc: created, fetch: { start_date: addDays(sorted[0], -1), end_date: sorted.at(-1) },
    status: 'saved', api_calls_on_save: 0 }) };
}

const q = (o) => new URLSearchParams(o).toString();
export function targetUrls(t, task) {
  const lats = t.places.map(p => p.lat).join(','), lons = t.places.map(p => p.lon).join(',');
  const base = { start_date: t.fetch.start_date, end_date: t.fetch.end_date, timezone: 'GMT', temporal_resolution: 'native' };
  if (task === 'det') return DET_MODELS.flatMap(m => [
    { model: m, part: 'main', url: `https://api.open-meteo.com/v1/forecast?${q({ latitude: lats, longitude: lons, hourly: DET_VARS.join(','), models: DET_PARAM[m] ?? m, ...base })}`, members: 1 },
    ...(t.offshore ? [{ model: m, part: 'offshore', url: `https://api.open-meteo.com/v1/forecast?${q({ latitude: Object.values(OFFSHORE_POINTS).map(x => x[0]).join(','), longitude: Object.values(OFFSHORE_POINTS).map(x => x[1]).join(','), hourly: 'pressure_msl,wind_speed_10m,wind_direction_10m,precipitation', models: DET_PARAM[m] ?? m, ...base })}`, members: 1 }] : [])]);
  const set = ENS_SETS[task]; if (!set) throw new Error(`unknown target task ${task}`);
  return set.map(id => ({ model: id, part: 'ensemble', url: `https://ensemble-api.open-meteo.com/v1/ensemble?${q({ latitude: lats, longitude: lons, hourly: ENS_VARS.join(','), models: source(id).model, ...base })}`, members: source(id).members }));
}
/** Weighted cost from the exact URLs (weight × members). The weights are computed, not estimated, so the reservation adds
 * 1 % + 1 (206 → 210, 292 → 296; Phase 4 reserved 210 and 295 by hand); a 5 % margin would push ens2 over the 300/hour limit. */
export function targetCost(t, task) {
  const items = targetUrls(t, task).map(u => ({ ...u, weighted: Math.round(weightOfUrl(u.url) * u.members * 100) / 100 }));
  const total = items.reduce((a, x) => a + x.weighted, 0);
  return { items, total: Math.round(total * 100) / 100, reserve: Math.ceil(total * 1.01) + 1, fits_one_hour: Math.ceil(total * 1.01) + 1 <= 300 };
}

// Hold-out enforcement for every Phase 5 pathway that could touch outcomes (target verification, claim verification,
// evolution scoring, external-forecast performance). Scoring a target is development-period only before Phase 7.
import { guardRecords, periodOf } from './periods.js';
export function targetVerification(t, observations = [], { purpose = 'development', phase = 5 } = {}) {
  const days = t.days_aest.map(d => ({ day: d, valid: `${d}T02:00:00Z`, period: periodOf(`${d}T02:00:00Z`) }));
  if (days.some(d => d.period !== 'development')) return { status: 'reserved for Phase 7', days, scored: false, note: 'target dates in the excluded day or the sealed hold-out are not verified, scored or used for any selection' };
  guardRecords(observations, { purpose, phase });
  return { status: 'development verification permitted', days, scored: false };
}

// Phase 6.1: lead time is not the window length. A target can be saved for any future date (the 7-day limit applies
// only to the window's duration); fetching is allowed only once the window is inside the models' horizons.
import { CAPABILITIES } from './capabilities.js';
export function targetTiming(t, nowUtc = new Date().toISOString()) {
  const start = Date.parse(`${t.days_aest[0]}T00:00:00+10:00`), end = Date.parse(`${t.days_aest.at(-1)}T00:00:00+10:00`) + 864e5;
  const now = Date.parse(nowUtc), lead_days_to_start = Math.round((start - now) / 864e5 * 10) / 10, lead_days_to_end = Math.round((end - now) / 864e5 * 10) / 10;
  const horizon = (ids) => Math.min(...ids.map(id => CAPABILITIES[id]?.horizon_d?.value).filter(Number.isFinite));
  const reach = { det: horizon(DET_MODELS), ens1: horizon(ENS_SETS.ens1), ens2: horizon(ENS_SETS.ens2) };
  const fetchable = Object.fromEntries(Object.entries(reach).map(([k, h]) => [k, lead_days_to_end > 0 && lead_days_to_end <= h]));
  return { window_days: t.days_aest.length, lead_days_to_start, lead_days_to_end, past: lead_days_to_end <= 0, horizons_days: reach, fetchable,
    note: lead_days_to_end <= 0 ? 'target period has ended' : Object.values(fetchable).some(Boolean) ? 'inside at least one model set horizon' : `saved; no model set reaches it yet (earliest fetch when the window end is within ${Math.max(...Object.values(reach))} days)` };
}
export function assertFetchable(t, task, nowUtc) {
  const k = task.replace(/^target_/, ''), tm = targetTiming(t, nowUtc);
  if (!tm.fetchable[k]) throw new Error(`target ${t.id}: ${k} not fetchable now (${tm.note}; lead to window end ${tm.lead_days_to_end} d, horizon ${tm.horizons_days[k]} d)`);
  return tm;
}
