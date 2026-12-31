// Local hourly evidence (Acceptance Review 2, stage D; draft, not deployed).
// Every model's values at the requested place (the area's centre point) for every valid hour of the assessment window,
// serialised column-wise. Built only from rows the severe assessment has already fetched and derived: no provider
// request is added. Valid times are explicit UTC; each value array lines up with them.
//
// Temporal resolution: Open-Meteo returns 1-hourly series for every model, interpolating where the provider's native
// output is coarser. Each hour is marked N (native provider output), I (interpolated by Open-Meteo) or U (unknown).
// Native steps by lead time, from Open-Meteo's model documentation (checked 27 Dec 2026):
//   ECMWF IFS 0.25° open data: 3-hourly, 6-hourly after 144 h (open-meteo.com/en/docs/ecmwf-api)
//   NOAA GFS: hourly, 3-hourly after 120 h (open-meteo.com/en/docs/gfs-api)
//   DWD ICON Global: hourly, 3-hourly after 78 h (open-meteo.com/en/docs/dwd-api)
//   UK Met Office Global 10 km: hourly, 3-hourly after 54 h, 6-hourly after 144 h (open-meteo.com/en/docs/ukmo-api)
// An ensemble-control fallback, or a run without a known initialisation time, is U for every hour.

export const SERIES_SCHEMA = 'local-series-3';

export const NATIVE_STEPS = Object.freeze({
 ecmwf_ifs025: { steps: [[0, 3], [144, 6]], source: 'https://open-meteo.com/en/docs/ecmwf-api', single_grid: true, grid: 'ECMWF IFS 0.25° open data' },
 ncep_gfs_seamless: { steps: [[0, 1], [120, 3]], source: 'https://open-meteo.com/en/docs/gfs-api', single_grid: false,
  grid: 'GFS seamless: surface fields from GFS 0.11°, pressure-level fields from GFS 0.25°; the response gives one grid-cell centre without saying which grid' },
 dwd_icon_global: { steps: [[0, 1], [78, 3]], source: 'https://open-meteo.com/en/docs/dwd-api', single_grid: true, grid: 'DWD ICON Global' },
 ukmo_global_deterministic_10km: { steps: [[0, 1], [54, 3], [144, 6]], source: 'https://open-meteo.com/en/docs/ukmo-api', single_grid: true, grid: 'UK Met Office Global 10 km' }
});

/** N, I or U for one value, from the model, its lead time in hours and how it was obtained. */
export function resolutionAt(model, leadH, sourceKind) {
 const t = NATIVE_STEPS[model];
 if (!t || sourceKind !== 'deterministic' || !Number.isFinite(leadH) || leadH < 0) return 'U';
 let step = t.steps[0][1];
 for (const [from, s] of t.steps) if (leadH >= from) step = s;
 return leadH % step === 0 ? 'N' : 'I';
}

// key, row field (or getter), unit, value type for a deterministic model, method, layer, height reference,
// levels used (surface | pressure | mixed | column), derivation, temporal meaning.
const D = 'direct';
const PF = 'provider field', DER = 'derived from provider fields at the same valid time', VI = 'vertical interpolation between provider pressure levels', EST = 'estimated by formula';
const INST = 'instantaneous at the valid time';
export const SERIES_PARAMS = Object.freeze([
 ['cape', r => r.cape_jkg, 'J/kg', D, null, 'convective available potential energy (provider parcel, not stated)', null, 'column', PF, INST],
 ['cin', r => r.cin_jkg, 'J/kg', D, 'signed as supplied by the provider; cap strength uses the magnitude', 'convective inhibition (provider parcel, not stated)', null, 'column', PF, INST],
 ['lifted_index', r => r.lifted_index_c, '°C', D, null, 'lifted index (provider)', null, 'column', PF, INST],
 ['temperature', r => r.temp_c, '°C', D, null, '2 m', 'above ground level (AGL)', 'surface', PF, INST],
 ['dew_point', r => r.dew_point_c, '°C', D, null, '2 m', 'above ground level (AGL)', 'surface', PF, INST],
 ['dew_point_850hpa', r => r.dew_point_850_c, '°C', D, null, '850 hPa', null, 'pressure', PF, INST],
 ['precipitable_water', r => r.pw_mm, 'mm', D, null, 'total column', null, 'column', PF, INST],
 ['lapse_rate_700_500', r => r.lapse_700_500, '°C/km', 'calculated', '(T700 − T500) ÷ (Z500 − Z700)', '700–500 hPa', null, 'pressure', DER, INST],
 ['bulk_shear_0_6km', r => r.shear_0_6km_kmh, 'km/h', 'calculated', '10 m wind vs wind interpolated to 6 km above ground between bracketing pressure levels (geopotential height); coarse vertical resolution', '10 m to 6 km', 'above ground level (AGL)', 'mixed', VI, INST],
 ['wind_difference_10m_500hpa', r => r.shear_10m_500hpa_kmh, 'km/h', 'approximation', '10 m to 500 hPa vector difference; NOT 0–6 km shear', '10 m to 500 hPa', null, 'mixed', DER, INST],
 ['low_level_shear', r => r.shear_low_kmh, 'km/h', 'approximation', '10 m to 850 hPa vector difference', '10 m to 850 hPa', null, 'mixed', DER, INST],
 ['low_level_shear_depth', r => r.shear_low_depth_km, 'km', 'calculated', 'height of 850 hPa above ground', '10 m to 850 hPa', 'above ground level (AGL)', 'mixed', DER, INST],
 ['freezing_level_agl', r => r.fzl_agl_m, 'm', null, null, 'height of 0 °C', 'above ground level (AGL)', 'mixed', 'provider freezing level minus ground height, or vertical interpolation between 850–500 hPa (see the model\'s types)', INST],
 ['freezing_level_asl', r => r.fzl_asl_m, 'm', null, 'the source height before the ground elevation is subtracted: the provider\'s freezing_level_height where supplied, otherwise interpolated between 850–500 hPa (see the model\'s types)', 'height of 0 °C', 'above mean sea level (ASL)', 'mixed', 'provider field, or vertical interpolation between 850–500 hPa (see the model\'s types)', INST],
 ['cloud_base_estimate', r => r.lcl_m, 'm', 'estimated', '≈125 m × (T − Td) (Espy)', 'cloud base', 'above ground level (AGL)', 'surface', EST, INST],
 ['mean_wind_850_300_speed', r => r.mean_wind?.speed_kmh ?? null, 'km/h', 'estimated', 'mean of 850, 700, 500, 300 hPa winds', '850–300 hPa', null, 'pressure', DER, INST],
 ['mean_wind_850_300_from', r => r.mean_wind?.from_deg ?? null, '°', 'estimated', 'direction the mean 850–300 hPa wind blows from', '850–300 hPa', null, 'pressure', DER, INST],
 ['wind_10m_speed', r => r.wind_10m?.speed_kmh ?? null, 'km/h', D, null, '10 m above ground', 'above ground level (AGL)', 'surface', PF, INST],
 ['wind_10m_from', r => r.wind_10m?.from_deg ?? null, '°', D, 'direction the wind blows from, degrees clockwise from north', '10 m above ground', 'above ground level (AGL)', 'surface', PF, INST],
 ['dew_point_700hpa', r => r.dew_point_700_c, '°C', D, null, '700 hPa', null, 'pressure', PF, INST],
 ['wind_850hpa', r => r.wind_850?.speed_kmh ?? null, 'km/h', D, null, '850 hPa', null, 'pressure', PF, INST],
 ['wind_850hpa_from', r => r.wind_850?.from_deg ?? null, '°', D, 'direction the wind blows from, degrees clockwise from north', '850 hPa', null, 'pressure', PF, INST],
 ['wind_700hpa', r => r.wind_700_kmh, 'km/h', D, null, '700 hPa', null, 'pressure', PF, INST],
 ['wind_700hpa_from', r => r.wind_700?.from_deg ?? null, '°', D, 'direction the wind blows from, degrees clockwise from north', '700 hPa', null, 'pressure', PF, INST],
 ['wind_500hpa', r => r.wind_500?.speed_kmh ?? null, 'km/h', D, null, '500 hPa', null, 'pressure', PF, INST],
 ['wind_500hpa_from', r => r.wind_500?.from_deg ?? null, '°', D, 'direction the wind blows from, degrees clockwise from north', '500 hPa', null, 'pressure', PF, INST],
 ['wind_300hpa', r => r.wind_300_kmh, 'km/h', D, null, '300 hPa', null, 'pressure', PF, INST],
 ['vertical_velocity_700hpa', r => r.vv700_ms, 'm/s', D, 'provider vertical velocity; positive = upward', '700 hPa', null, 'pressure', PF, INST],
 ['model_rain', r => r.precip_mm, 'mm', D, 'grid-cell rain, not a storm rain rate', 'surface', null, 'surface', PF,
  'sum over the preceding hour, as served by Open-Meteo; where the native step is longer (I hours), how the provider\'s longer accumulation is split into hours is not documented, so those hourly amounts are not native']
]);

const utcOf = aest => { const ms = Date.parse(aest + ':00+10:00'); return Number.isFinite(ms) ? new Date(ms).toISOString().replace('.000Z', 'Z') : null; };
const fin = x => (typeof x === 'number' && Number.isFinite(x) ? x : null);

/**
 * ok: analysed models (severeAssessment's `ok`), each with perPoint[0] = the centre point's rows.
 * centre: the area's centre point. Returns null without a centre.
 */
export function localSeries(ok, centre) {
 if (!centre) return null;
 const byModel = ok.map(m => new Map((m.perPoint?.[0]?.rows || []).map(r => [r.time_aest, r])));
 const times = [...new Set(byModel.flatMap(x => [...x.keys()]))].sort();
 const valid_utc = times.map(utcOf);
 const dictionary = Object.fromEntries(SERIES_PARAMS.map(([k, , unit, type, method, layer, height, levels, derivation, temporal]) =>
  [k, { unit, type: type ?? 'direct or calculated (see the model\'s types)', ...(method ? { method } : {}), layer, ...(height ? { height_reference: height } : {}),
   levels, derivation, temporal }]));
 const models = ok.map((m, i) => {
  const p = m.perPoint?.[0];
  const rows = times.map(t => byModel[i].get(t) || null);
  const init = m.run?.run_init_utc ? Date.parse(m.run.run_init_utc) : NaN;
  const lead = valid_utc.map(v => (v && Number.isFinite(init) ? Math.round((Date.parse(v) - init) / 3600000) : null));
  const resolution = lead.map((l, k) => (rows[k] ? resolutionAt(m.model, l, m.source_kind) : 'U')).join('');
  const values = {}, missing = {}, types = {};
  for (const [k, get] of SERIES_PARAMS) {
   const arr = rows.map(r => (r ? fin(get(r)) : null));
   values[k] = arr;
   if (arr.every(v => v === null)) missing[k] = rows.some(Boolean) ? 'not supplied by this model at this place' : 'no rows from this model';
  }
  // Freezing level: direct provider value minus ground height, or interpolated between pressure levels. Per hour.
  const fz = [...new Set(rows.filter(Boolean).map(r => r.fzl_type).filter(t => t && t !== 'unavailable'))];
  types.freezing_level_agl = fz.length === 1 ? (fz[0] === 'direct' ? 'derived (provider freezing level minus ground height)' : 'calculated (0 °C height interpolated between 850–500 hPa, minus ground height)')
   : fz.length ? 'mixed: ' + rows.map(r => (r?.fzl_type === 'direct' ? 'D' : r?.fzl_type === 'calculated' ? 'C' : '-')).join('') + ' (D derived from provider value, C calculated)' : 'unavailable';
  types.freezing_level_asl = fz.length === 1 ? (fz[0] === 'direct' ? 'direct (provider freezing_level_height, above mean sea level)' : 'calculated (0 °C height interpolated between 850–500 hPa)')
   : fz.length ? 'mixed: ' + rows.map(r => (r?.fzl_type === 'direct' ? 'D' : r?.fzl_type === 'calculated' ? 'C' : '-')).join('') + ' (D direct provider value, C calculated)' : 'unavailable';
  if (m.source_kind !== 'deterministic') types.all_direct_values = 'direct (ensemble control)';
  return {
   model: m.model, label: m.label, source_kind: m.source_kind,
   run_init_utc: m.run?.run_init_utc || null, run_stale: m.run?.stale ?? null,
   grid: p ? { latitude: p.grid?.latitude ?? null, longitude: p.grid?.longitude ?? null, elevation_m: p.elevation_m ?? null,
    elevation_source: 'Open-Meteo 90 m digital elevation model at the request (the statistical downscaling target), not the model\'s own terrain',
    description: NATIVE_STEPS[m.model]?.grid ?? null, single_grid: NATIVE_STEPS[m.model]?.single_grid ?? null } : null,
   lead_hours: lead, resolution, native_steps: NATIVE_STEPS[m.model] ? { steps_by_lead_h: NATIVE_STEPS[m.model].steps, source: NATIVE_STEPS[m.model].source } : null,
   types, values, missing
  };
 });
 return {
  schema: SERIES_SCHEMA, point: centre.name, id: centre.id,
  latitude: centre.latitude, longitude: centre.longitude,
  hours: times.length, valid_utc,
  resolution_legend: { N: 'a documented native sampling time of this model (does NOT mean the value is unmodified model output: see each parameter\'s derivation)',
   I: 'interpolated in time to hourly by Open-Meteo (not independent model output)', U: 'unknown temporal provenance (ensemble-control fallback, unknown model, or initialisation time unknown)' },
  run_provenance: 'not supplied per value: run_init_utc is the latest run Open-Meteo reported when fetched; a live forecast series may combine runs, so the originating run of each value is not verified',
  comparison_identity: 'grid identity can be verified on the device from the provider grid-cell centre (latitude, longitude) for single-grid models; never exported',
  note: 'Every model at the place itself, every valid hour of the window, from the rows the assessment already fetched (no extra provider request). ' +
   'Values line up with valid_utc; null = not available. Regional most-supportive evidence stays in evidence[].',
  dictionary, models
 };
}
