// Phase 4H: model capability records. Each field says where it came from: 'live' = observed in a DWIE live check
// (cited), 'docs' = provider/Open-Meteo documentation, still to confirm in a live check. Being listed here never means
// operational: status comes from dwie/registry.js, and research-only sources stay research-only.
import { SOURCES, source } from './registry.js';

const L = (v) => ({ value: v, from: 'live' }), D = (v) => ({ value: v, from: 'docs (to confirm)' });
export const CAPABILITIES = Object.freeze({
  ecmwf_ifs025: { parent: null, resolution: D('0.25°'), step_h: L('3 near term (6 beyond about 6 days)'), horizon_d: D(15), licence: D('ECMWF open data, CC BY 4.0'), missing: L(['convective_inhibition', 'lifted_index', 'boundary_layer_height']), limitations: ['open-data subset of IFS (no BLH, CIN, LI)'] },
  gfs_seamless: { parent: null, resolution: D('0.25°'), step_h: L('1 near term (3 later)'), horizon_d: D(16), licence: D('NOAA, public domain'), missing: L([]), limitations: ['daytime 2 m dew point about 2 °C too dry on the Downs in the development period (exploratory)'] },
  icon_global: { parent: null, resolution: D('about 13 km'), step_h: D('1 then 3'), horizon_d: D(7.5), licence: D('DWD open data'), missing: D([]), limitations: [] },
  ukmo_global_10km: { parent: null, resolution: D('10 km'), step_h: D('1'), horizon_d: D(7), licence: D('Met Office via Open-Meteo (terms to confirm)'), missing: D([]), limitations: [] },
  cmc_gem_gdps: { parent: null, resolution: D('15 km'), step_h: D('3'), horizon_d: L(10), licence: D('ECCC open data'), missing: D([]), limitations: ['does not reach day 11'] },
  meteofrance_arpege_world: { parent: null, resolution: D('0.25°'), step_h: D('1–3'), horizon_d: D(4), licence: D('Météo-France open data'), missing: D([]), limitations: ['short horizon'] },
  ecmwf_aifs025_single: { parent: 'ecmwf_ifs025 (trained on ECMWF analyses; same initial conditions)', resolution: D('0.25°'), step_h: L(6), horizon_d: D(15), licence: D('ECMWF open data, CC BY 4.0'), missing: L(['cape', 'convective_inhibition', 'lifted_index', 'boundary_layer_height', 'total_column_integrated_water_vapour']), limitations: ['AI model: no CAPE; humidity and instability never substituted from IFS'] },
  ncep_aigfs025: { parent: 'gfs_seamless (GDAS initial conditions)', resolution: D('0.25°'), step_h: L(6), horizon_d: D(16), licence: D('NOAA, public domain'), missing: L(['cape', 'convective_inhibition', 'lifted_index', 'boundary_layer_height', 'total_column_integrated_water_vapour', 'dew_point_2m', 'relative_humidity_2m']), limitations: ['AI model: no 2 m humidity, no CAPE'] },
  google_weathernext2_ensemble: { parent: 'ECMWF analyses (initial conditions)', resolution: D('0.25°'), step_h: L(6), horizon_d: D(15), licence: D('research use via Open-Meteo'), missing: L(['relative_humidity_2m (ensemble output)']), limitations: ['research-only; 00 and 12 UTC runs only'] },
  jma_gsm: { parent: null, resolution: D('0.5° (Open-Meteo product)'), step_h: D('3–6'), horizon_d: D(11), licence: D('JMA via Open-Meteo'), missing: D([]), limitations: ['planned: adapter not enabled'] },
  cma_grapes_global: { parent: null, resolution: D('0.125°'), step_h: D('3'), horizon_d: D(10), licence: D('to confirm'), missing: D([]), limitations: ['held'] },
  ecmwf_ifs025_ensemble: { parent: 'ecmwf_ifs025', members: 51, resolution: D('0.25°'), step_h: L(3), horizon_d: D(15), licence: D('CC BY 4.0'), missing: D([]), limitations: [] },
  ncep_gefs025: { parent: 'gfs_seamless', members: 31, resolution: D('0.25°'), step_h: D('3'), horizon_d: L(10), licence: D('public domain'), missing: D([]), limitations: ['10-day horizon'] },
  ncep_gefs05: { parent: 'gfs_seamless', members: 31, resolution: D('0.5°'), step_h: L(3), horizon_d: D(35), licence: D('public domain'), missing: D([]), limitations: [] },
  dwd_icon_global_eps: { parent: 'icon_global', members: 40, resolution: D('about 26 km'), step_h: D('1–3'), horizon_d: L(7.5), licence: D('DWD open data'), missing: D([]), limitations: ['7.5-day horizon'] },
  ukmo_global_ensemble_20km: { parent: 'ukmo_global_10km', members: 18, resolution: D('20 km'), step_h: D('1–3'), horizon_d: L(8), licence: D('to confirm'), missing: D([]), limitations: ['8-day horizon'] },
  ecmwf_aifs025_ensemble: { parent: 'ecmwf_aifs025_single', members: 51, resolution: D('0.25°'), step_h: L(6), horizon_d: D(15), licence: D('CC BY 4.0'), missing: L(['relative_humidity_2m (ensemble output)']), limitations: [] },
  ncep_aigefs025: { parent: 'ncep_aigfs025', members: 31, resolution: D('0.25°'), step_h: L(6), horizon_d: D(16), licence: D('public domain'), missing: L(['relative_humidity_2m (ensemble output)']), limitations: [] },
  cmc_gem_global_ensemble: { parent: 'cmc_gem_gdps', members: 21, resolution: D('0.25°'), step_h: L(3), horizon_d: D(16), licence: D('ECCC open data'), missing: D([]), limitations: [] },
});
// Retained future or blocked candidates (not in the registry's fetchable set).
export const FUTURE_CANDIDATES = Object.freeze({
  bom_access: 'separate (owner decision): never in the frozen independent forecast without source-classification approval',
  kma_gdps: 'stale upstream', gfs_graphcast025: 'stale upstream', aurora: 'research candidate (access and licence to confirm)',
  pangu_weather: 'research candidate (access and licence to confirm)', fourcastnet: 'research candidate (access and licence to confirm)',
});

/** Group sources into independent initial-condition families, so relatives never count as separate opinions. */
export function independentOpinions(ids) {
  const fam = {};
  for (const id of ids) { const s = source(id); (fam[s.ic || s.id] ??= []).push(id); }
  return { independent_count: Object.keys(fam).length, families: fam, rule: 'models sharing initial conditions (e.g. AIFS with IFS, AIGFS with GFS) count as one family' };
}
export function capability(id) {
  const s = source(id), c = CAPABILITIES[id];
  return { id, name: s.name, kind: s.kind, family: s.family, status: s.status, operational: s.status === 'core', ...(c || { note: 'no capability record yet' }) };
}
