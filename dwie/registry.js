// DWIE source registry (Phase 1, owner-approved 14 Dec 2026). Data only: nothing here fetches anything.
//
// Every source carries its family and initial-condition ancestry, so agreement between relatives is never counted
// as independent confirmation. New sources start 'unvalidated': no confidence comes from a name, country or
// reputation, only from this app's own verification later. Disabled sources stay listed for future evaluation.
//
// status:  core        - the four existing production models (unchanged; DWIE reads production's cached raw copy)
//          unvalidated - enabled for manual DWIE point fetches within the budget; no skill assumed
//          planned     - in the staged plan; adapter not enabled yet
//          held        - reachable but held back (reason given)
//          stale       - upstream not updating; disabled
//          research    - research-only or restricted; disabled
//          separate    - kept apart from the frozen independent forecast by owner decision
// probabilities: 'members' (exceedance probabilities allowed), 'mean_only' (never), 'none' (deterministic).

export const FAMILIES = Object.freeze({
  ecmwf: 'ECMWF analyses (IFS 4D-Var)',
  noaa: 'NOAA GDAS/GFS analyses',
  dwd: 'DWD ICON analyses',
  ukmo: 'Met Office analyses',
  cmc: 'Environment Canada analyses',
  meteofrance: 'Meteo-France ARPEGE analyses',
  jma: 'JMA analyses',
  cma: 'CMA GRAPES analyses',
  bom: 'Bureau of Meteorology ACCESS analyses',
  kma: 'KMA analyses',
});

const S = (o) => Object.freeze({ probabilities: 'none', members: null, ...o });

export const SOURCES = Object.freeze([
  // Core conventional models: unchanged; production already fetches them, so DWIE reuses production's cached raw rows.
  S({ id: 'ecmwf_ifs025', name: 'ECMWF IFS 0.25°', kind: 'nwp', family: 'ecmwf', ic: 'ecmwf', status: 'core', route: 'production cache (Open-Meteo ecmwf_ifs025)' }),
  S({ id: 'gfs_seamless', name: 'NOAA GFS', kind: 'nwp', family: 'noaa', ic: 'noaa', status: 'core', route: 'production cache (Open-Meteo gfs_seamless)' }),
  S({ id: 'icon_global', name: 'DWD ICON Global', kind: 'nwp', family: 'dwd', ic: 'dwd', status: 'core', route: 'production cache (Open-Meteo icon_global)' }),
  S({ id: 'ukmo_global_10km', name: 'UKMO Global 10 km', kind: 'nwp', family: 'ukmo', ic: 'ukmo', status: 'core', route: 'production cache (Open-Meteo ukmo_global_deterministic_10km)' }),

  // Phase 1 adapters (manual, on demand, budget-guarded).
  S({ id: 'cmc_gem_gdps', name: 'Canadian GEM Global (GDPS)', kind: 'nwp', family: 'cmc', ic: 'cmc', status: 'unvalidated',
      route: 'Open-Meteo forecast API', api: 'forecast', model: 'cmc_gem_gdps', meta: 'cmc_gem_gdps_15km',
      grid: '0.15°', step_h: 3, horizon_d: 10, runs_utc: [0, 12], cape: true, cin: false, pressure_levels: true,
      checked: '2026-12-14 live check: every requested field present, including CAPE; run available 5.8 h after initialisation.' }),
  S({ id: 'meteofrance_arpege_world', name: 'Météo-France ARPEGE World', kind: 'nwp', family: 'meteofrance', ic: 'meteofrance', status: 'unvalidated',
      route: 'Open-Meteo forecast API', api: 'forecast', model: 'meteofrance_arpege_world', meta: 'meteofrance_arpege_world025',
      grid: '0.25°', step_h: 1, horizon_d: 4, runs_utc: [0, 6, 12, 18], cape: true, cin: false, pressure_levels: true,
      checked: '2026-12-14 live check: every requested field present, including CAPE; run available 5.1 h after initialisation.',
      note: 'Hourly to about 2 days, then 3-hourly; short range only.' }),
  S({ id: 'ecmwf_aifs025_single', name: 'ECMWF AIFS Single', kind: 'ai', family: 'ecmwf', ic: 'ecmwf', status: 'unvalidated',
      route: 'Open-Meteo forecast API', api: 'forecast', model: 'ecmwf_aifs025_single', meta: 'ecmwf_aifs025_single',
      grid: '0.25°', step_h: 6, horizon_d: 15, runs_utc: [0, 6, 12, 18], cape: false, cin: false, pressure_levels: true, no_surface_dew_point: false,
      checked: '2026-12-14 live check: CAPE requested but returned empty (the docs page suggested CAPE); 2 m dew point and 850/700/500 hPa fields present; run available 5.6 h after initialisation.',
      note: 'AI model sharing ECMWF initial conditions with IFS: a relative of IFS, not independent of it. 6-hourly misses afternoon timing.' }),
  S({ id: 'ncep_aigfs025', name: 'NOAA AIGFS', kind: 'ai', family: 'noaa', ic: 'noaa', status: 'unvalidated',
      route: 'Open-Meteo forecast API (points); NOMADS GRIB only for gridded science', api: 'forecast', model: 'ncep_aigfs025', meta: 'ncep_aigfs025',
      grid: '0.25°', step_h: 6, horizon_d: 16, runs_utc: [0, 6, 12, 18], cape: false, cin: false, pressure_levels: true, no_surface_dew_point: true,
      checked: '2026-12-14 live check: no 2 m dew point (empty) and no CAPE; pressure-level temperature and humidity present; run available 4.2 h after initialisation.',
      note: 'GraphCast-based, initialised from NOAA analyses: a relative of GFS. No CAPE; instability only from our own parcel code on its 6-hourly profiles. Supersedes GraphCast-on-GFS.' }),

  // Capability investigation only (owner-approved, limited): ensemble, members available through Open-Meteo.
  S({ id: 'google_weathernext2_ensemble', name: 'Google WeatherNext 2 ensemble', kind: 'ai_ensemble', family: 'ecmwf', ic: 'ecmwf', status: 'research',
      route: 'Open-Meteo ensemble API (capability check only)', api: 'ensemble', model: 'google_weathernext2_ensemble', meta: 'google_weathernext2_ensemble',
      grid: '0.25°', step_h: 6, horizon_d: 15, runs_utc: [0, 12], members: 64, probabilities: 'members',
      checked: '2026-12-14 capability check: 64 members returned; 2 m temperature, MSL pressure, precipitation, 10 m wind and 500 hPa temperature, humidity and height present; NO 2 m dew point, 2 m humidity or CAPE; 12 UTC run available 10.3 h after initialisation.',
      note: 'Initialised from ECMWF analyses: not independent of ECMWF. Open-Meteo processes 00 and 12 UTC runs only. Research-grade; registry only until the owner decides.' }),

  S({ id: 'google_weathernext3_ensemble_mean', name: 'Google WeatherNext 3 (ensemble mean)', kind: 'ensemble_mean', family: 'ecmwf', ic: 'ecmwf', status: 'research',
      route: 'Open-Meteo ensemble API (listed on its model-update page; not tested)', api: 'ensemble', model: 'google_weathernext3_ensemble_mean', probabilities: 'mean_only',
      note: 'Seen 14 Dec 2026 on Open-Meteo\'s model-update list. Mean only: never a probability source. Not tested or enabled.' }),

  // Staged plan (retained, not enabled in Phase 1).
  S({ id: 'jma_gsm', name: 'JMA GSM', kind: 'nwp', family: 'jma', ic: 'jma', status: 'planned', route: 'Open-Meteo forecast API',
      api: 'forecast', model: 'jma_gsm', grid: '0.5°', step_h: 6, horizon_d: 11, cape: false, cin: false, pressure_levels: false,
      note: 'Coarse; no instability diagnostics; pressure levels not clearly offered for GSM.' }),
  // Ensembles (Phase 2B adapters, experimental). The first four are the ensembles production already uses; production
  // keeps no member-level data, so DWIE fetches members itself (raw statistics only, never calibrated).
  S({ id: 'ecmwf_ifs025_ensemble', name: 'ECMWF IFS ENS', kind: 'ensemble', family: 'ecmwf', ic: 'ecmwf', status: 'unvalidated', route: 'Open-Meteo ensemble API',
      api: 'ensemble', model: 'ecmwf_ifs025_ensemble', meta: 'ecmwf_ifs025_ensemble', grid: '0.25°', step_h: 3, horizon_d: 15, members: 51, probabilities: 'members' }),
  S({ id: 'ncep_gefs025', name: 'NOAA GEFS', kind: 'ensemble', family: 'noaa', ic: 'noaa', status: 'unvalidated', route: 'Open-Meteo ensemble API',
      api: 'ensemble', model: 'ncep_gefs025', meta: 'ncep_gefs025', grid: '0.25°', step_h: 3, horizon_d: 10, members: 31, probabilities: 'members' }),
  S({ id: 'ncep_gefs05', name: 'NOAA GEFS 0.5° (extended range)', kind: 'ensemble', family: 'noaa', ic: 'noaa', status: 'unvalidated', route: 'Open-Meteo ensemble API',
      api: 'ensemble', model: 'ncep_gefs05', meta: 'ncep_gefs05', grid: '0.5°', step_h: 3, horizon_d: 35, members: 31, probabilities: 'members',
      note: 'Same system as GEFS 0.25° (10 days); the 0.5° product reaches 35 days, so it is the GEFS view for target dates beyond 10 days. Not counted separately from GEFS 0.25°.' }),
  S({ id: 'dwd_icon_global_eps', name: 'DWD ICON EPS', kind: 'ensemble', family: 'dwd', ic: 'dwd', status: 'unvalidated', route: 'Open-Meteo ensemble API',
      api: 'ensemble', model: 'dwd_icon_global_eps', meta: 'dwd_icon_global_eps_native', grid: '0.25° (regridded)', step_h: 1, horizon_d: 7.5, members: 40, probabilities: 'members' }),
  S({ id: 'ukmo_global_ensemble_20km', name: 'UKMO MOGREPS-G', kind: 'ensemble', family: 'ukmo', ic: 'ukmo', status: 'unvalidated', route: 'Open-Meteo ensemble API',
      api: 'ensemble', model: 'ukmo_global_ensemble_20km', meta: 'ukmo_global_ensemble_20km', grid: '20 km', step_h: 1, horizon_d: 8, members: 18, probabilities: 'members' }),
  S({ id: 'ecmwf_aifs025_ensemble', name: 'ECMWF AIFS ENS', kind: 'ai_ensemble', family: 'ecmwf', ic: 'ecmwf', status: 'unvalidated', route: 'Open-Meteo ensemble API',
      api: 'ensemble', model: 'ecmwf_aifs025_ensemble', meta: 'ecmwf_aifs025_ensemble', grid: '0.25°', step_h: 6, horizon_d: 15, members: 51, probabilities: 'members' }),
  S({ id: 'ncep_aigefs025', name: 'NOAA AIGEFS', kind: 'ai_ensemble', family: 'noaa', ic: 'noaa', status: 'unvalidated', route: 'Open-Meteo ensemble API (members)',
      api: 'ensemble', model: 'ncep_aigefs025', meta: 'ncep_aigefs025', grid: '0.25°', step_h: 6, horizon_d: 16, members: 31, probabilities: 'members',
      note: 'NOMADS publishes only ensemble mean and spread for AIGEFS: no probabilities may be derived from that route.' }),
  S({ id: 'cmc_gem_global_ensemble', name: 'Canadian GEPS (GEM ensemble)', kind: 'ensemble', family: 'cmc', ic: 'cmc', status: 'unvalidated', route: 'Open-Meteo ensemble API',
      api: 'ensemble', model: 'gem_global_ensemble', meta: 'cmc_gem_geps', grid: '0.25°', step_h: 3, horizon_d: 16, members: 21, probabilities: 'members' }),
  S({ id: 'ncep_hgefs025_ensemble_mean', name: 'NOAA HGEFS (ensemble mean)', kind: 'ensemble_mean', family: 'noaa', ic: 'noaa', status: 'planned',
      route: 'Open-Meteo forecast API', api: 'forecast', model: 'ncep_hgefs025_ensemble_mean', probabilities: 'mean_only',
      note: 'Mean only: never used for exceedance probabilities. Blends AIGEFS and GEFS, so not independent of either.' }),

  // Held, stale, restricted or separate: disabled, kept for future evaluation.
  S({ id: 'cma_grapes_global', name: 'CMA GRAPES Global', kind: 'nwp', family: 'cma', ic: 'cma', status: 'held', route: 'Open-Meteo forecast API',
      api: 'forecast', model: 'cma_grapes_global', grid: '0.125°', cape: true, cin: true, pressure_levels: true,
      note: 'Open-Meteo reports CMA open-data services heavily overloaded; hold until a two-week availability record exists.' }),
  S({ id: 'gfs_graphcast025', name: 'GraphCast on GFS', kind: 'ai', family: 'noaa', ic: 'noaa', status: 'stale', route: 'none current',
      note: 'Not on Open-Meteo\'s current model list; superseded operationally by NOAA AIGFS.' }),
  S({ id: 'bom_access_global', name: 'BOM ACCESS-G', kind: 'nwp', family: 'bom', ic: 'bom', status: 'separate', route: 'Open-Meteo (stale since 2025-06-26)',
      note: 'Owner decision: kept apart from the frozen independent forecast until a policy is agreed; also no updates since 2025-06-26.' }),
  S({ id: 'bom_access_global_ensemble', name: 'BOM ACCESS-GE', kind: 'ensemble', family: 'bom', ic: 'bom', status: 'separate', route: 'Open-Meteo (stale since 2025-06-26)', members: 18, probabilities: 'members' }),
  S({ id: 'kma_gdps', name: 'KMA GDPS', kind: 'nwp', family: 'kma', ic: 'kma', status: 'stale', route: 'Open-Meteo (stale since 2026-03-31)' }),
  S({ id: 'windborne', name: 'WindBorne', kind: 'ai', family: null, ic: 'unknown', status: 'research', route: 'none (partners only, API key)',
      note: 'Owner decision: stays outside the backend. Output the owner obtains may enter only as labelled supplementary evidence.' }),
  S({ id: 'usq_weathermation', name: 'USQ WeatherMation', kind: 'observation', family: null, ic: null, status: 'research', route: 'none (integration cancelled)',
      note: 'Owner decision: screenshots only, entered as labelled supplementary evidence.' }),
]);

export const ENABLED_FOR_FETCH = Object.freeze(SOURCES.filter(s => s.status === 'unvalidated').map(s => s.id));

export function source(id) {
  const s = SOURCES.find(x => x.id === id);
  if (!s) throw new Error(`unknown source ${id}`);
  return s;
}

/** Sources whose agreement must not be counted as independent: same initial-condition family. */
export function relatives(id) {
  const s = source(id);
  return SOURCES.filter(x => x.id !== id && x.ic && x.ic === s.ic).map(x => x.id);
}

/** Exceedance probabilities only from member-level products. */
export function mayComputeProbabilities(id) {
  return source(id).probabilities === 'members';
}
