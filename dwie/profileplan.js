// Phase 7B proposal (inactive): pressure-level profiles for target-date investigations (method proposal M6, prof-1).
// A separate task part ("prof") so the frozen deterministic manifest (DET_VARS) and the frozen investigation builder are
// unchanged. Costs are exact, from the project weight function over the URLs that would be sent. Nothing here sends a
// request; running it needs owner approval of an option, a registered amendment for any evaluative use, and the ledger.
import { weightOfUrl } from './adapters.js';
import { DET_MODELS } from './targets.js';

export const PROFILE_PLAN_VERSION = 'prof-1 (proposed)';
const DET_PARAM = { gfs_seamless: 'gfs_seamless' };
export const PROFILE_OPTIONS = Object.freeze({
  'PR-A minimal': { models: ['ecmwf_ifs025', 'gfs_seamless'], levels: [1000, 925, 850, 700, 500, 300], vars: ['temperature', 'relative_humidity', 'geopotential_height', 'wind_speed', 'wind_direction'],
    enables: 'moisture depth (mdepth-1), CIN and elevated instability from two conventional models, 0–6 km shear' },
  'PR-B standard': { models: [...DET_MODELS], levels: [1000, 925, 850, 700, 600, 500, 400, 300, 250, 200], vars: ['temperature', 'dew_point', 'relative_humidity', 'geopotential_height', 'wind_speed', 'wind_direction'],
    enables: 'full parcel diagnostics (blml-1, mdepth-1) for all four deterministic models, AI models shown beside their parents; same levels as the 14 Dec profile check' },
  'PR-C twice daily': { models: [...DET_MODELS], levels: [1000, 925, 850, 700, 600, 500, 400, 300, 250, 200], vars: ['temperature', 'dew_point', 'relative_humidity', 'geopotential_height', 'wind_speed', 'wind_direction'], runs_per_day: 2,
    enables: 'PR-B from the 00 and 12 UTC cycles, for change-between-cycles diagnostics' },
});
/** Surface fields needed with the profile for parcel diagnostics (the det part already carries the rest). */
export const PROFILE_SURFACE = Object.freeze(['surface_pressure', 'temperature_2m', 'dew_point_2m']);
export const PROFILE_SUPPORT_EVIDENCE = 'docs/dwie/live/profiles-202612140735.json: all four models returned every pressure-level variable at 10 levels; only surface CAPE/dew point gaps (AIFS no CAPE; AIGFS no 2 m dew point, RH or CAPE).';

export function profileUrls(target, option) {
  const o = PROFILE_OPTIONS[option]; if (!o) throw new Error(`unknown option ${option}`);
  const lats = target.places.map(p => p.lat).join(','), lons = target.places.map(p => p.lon).join(',');
  const hourly = [...PROFILE_SURFACE, ...o.levels.flatMap(p => o.vars.map(v => `${v}_${p}hPa`))].join(',');
  return o.models.map(m => ({ model: m, part: 'prof', url: `https://api.open-meteo.com/v1/forecast?${new URLSearchParams({ latitude: lats, longitude: lons, hourly, models: DET_PARAM[m] ?? m, start_date: target.fetch.start_date, end_date: target.fetch.end_date, timezone: 'GMT', temporal_resolution: 'native' })}` }));
}
export function profileCost(target, option) {
  const o = PROFILE_OPTIONS[option], items = profileUrls(target, option).map(u => ({ ...u, weighted: Math.round(weightOfUrl(u.url) * 100) / 100 }));
  const perRun = Math.round(items.reduce((a, x) => a + x.weighted, 0) * 100) / 100, runs = o.runs_per_day ?? 1;
  return { option, places: target.places.length, models: o.models.length, levels: o.levels.length, variables_per_request: PROFILE_SURFACE.length + o.levels.length * o.vars.length,
    per_run_weighted: perRun, per_day_weighted: Math.round(perRun * runs * 100) / 100, per_31_days_weighted: Math.round(perRun * runs * 31), reserve_per_run: Math.ceil(perRun * 1.01) + 1, fits_one_hour: Math.ceil(perRun * 1.01) + 1 <= 300, active: false, enables: o.enables, items };
}
