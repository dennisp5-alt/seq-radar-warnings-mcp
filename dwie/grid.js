// Phase 4A: regional gridded investigation — grid specification, variable manifest and request costs.
// Live gridded consumption is approval-dependent (dwie/approvals.js: gridded_pilot) and stays OFF.
import { weightOfUrl } from './adapters.js';

export const GRID = Object.freeze({
  id: 'seq-0p5-v1', spacing_deg: 0.5,
  lats: [-26.0, -26.5, -27.0, -27.5, -28.0, -28.5],     // north → south (row order)
  lons: [151.0, 151.5, 152.0, 152.5, 153.0, 153.5],      // west → east (column order)
  regions: ['Toowoomba and the Darling Downs', 'Lockyer Valley and Ipswich', 'Brisbane', 'Sunshine Coast and hinterland'],
  resolution_note: 'Global-model sampling at 0.5°: broad environment only. Does not resolve sea-breeze boundaries, the Toowoomba escarpment, Lockyer Valley circulations or individual storm initiation points.',
});
export const GRID_POINTS = Object.freeze(GRID.lats.flatMap((lat, i) => GRID.lons.map((lon, j) => Object.freeze({ i, j, lat, lon }))));

// 29 variables. Winds are requested as speed and direction (Open-Meteo's native form) and converted to u/v locally.
const LV = [925, 850, 700, 500];
export const VARIABLES = Object.freeze([
  { name: 'pressure_msl', unit: 'hPa' }, { name: 'cape', unit: 'J/kg' }, { name: 'convective_inhibition', unit: 'J/kg' },
  { name: 'lifted_index', unit: 'K' }, { name: 'boundary_layer_height', unit: 'm' }, { name: 'total_column_integrated_water_vapour', unit: 'kg/m²' },
  { name: 'temperature_2m', unit: '°C' }, { name: 'dew_point_2m', unit: '°C' }, { name: 'wind_speed_10m', unit: 'km/h' }, { name: 'wind_direction_10m', unit: '°' },
  ...LV.flatMap(p => [{ name: `wind_speed_${p}hPa`, unit: 'km/h' }, { name: `wind_direction_${p}hPa`, unit: '°' }, { name: `relative_humidity_${p}hPa`, unit: '%' }, { name: `temperature_${p}hPa`, unit: '°C' }]),
  { name: 'vertical_velocity_850hPa', unit: 'm/s' }, { name: 'vertical_velocity_500hPa', unit: 'm/s' }, { name: 'geopotential_height_500hPa', unit: 'm' },
].map(Object.freeze));

export const GRID_MODELS = Object.freeze(['ecmwf_ifs025', 'gfs_seamless', 'ecmwf_aifs025_single', 'ncep_aigfs025']);

// Support audit. 'verified' = returned non-null in a live DWIE request (profiles-202612140735: pressure-level T/RH/wind,
// MSL, 2 m T/Td, 10 m wind for all four; CAPE null for AIFS and AIGFS; 2 m RH/Td null for AIGFS). 'unverified' =
// never requested by DWIE yet. Unsupported variables stay missing; nothing is substituted from another model.
const V = 'verified', U = 'unverified', X = 'missing (verified null)';
const base = Object.fromEntries(VARIABLES.map(v => [v.name, U]));
for (const v of VARIABLES) if (/^(pressure_msl|temperature_2m|dew_point_2m|wind_(speed|direction)_10m|wind_(speed|direction)_\d+hPa|relative_humidity_\d+hPa|temperature_\d+hPa)$/.test(v.name)) base[v.name] = V;
export const SUPPORT = Object.freeze({
  ecmwf_ifs025: { ...base, cape: V },
  gfs_seamless: { ...base, cape: V },
  ecmwf_aifs025_single: { ...base, cape: X },
  ncep_aigfs025: { ...base, cape: X, dew_point_2m: X },
});

export function gridUrl(model, { days = 3, base: host = 'https://api.open-meteo.com/v1/forecast' } = {}) {
  const q = new URLSearchParams({ latitude: GRID_POINTS.map(p => p.lat).join(','), longitude: GRID_POINTS.map(p => p.lon).join(','),
    hourly: VARIABLES.map(v => v.name).join(','), models: model, forecast_days: String(days), timezone: 'UTC', temporal_resolution: 'native', cell_selection: 'nearest' });
  return `${host}?${q}`;
}
/** Cost of every model request, by the project's weight function (never by request count). */
export function gridCosts({ days = 3, models = GRID_MODELS } = {}) {
  const items = models.map(m => ({ model: m, url: gridUrl(m, { days }), weighted: Math.round(weightOfUrl(gridUrl(m, { days })) * 100) / 100 }));
  return { items, total: Math.round(items.reduce((a, x) => a + x.weighted, 0) * 100) / 100, requests: items.length };
}

/** Parse one multi-location Open-Meteo response into fields[var][step] = 6×6 arrays (row = lat index, col = lon index). */
export function parseGrid(json, model) {
  const arr = Array.isArray(json) ? json : [json];
  if (arr.length !== GRID_POINTS.length) throw new Error(`expected ${GRID_POINTS.length} locations, got ${arr.length}`);
  const times = arr[0].hourly.time.map(t => (t.endsWith('Z') ? t : t + 'Z'));
  const fields = {}, missing = [];
  for (const v of VARIABLES) {
    const allNull = arr.every(b => !b.hourly[v.name] || b.hourly[v.name].every(x => x === null));
    if (allNull) { missing.push(v.name); continue; }
    fields[v.name] = times.map((_, k) => GRID.lats.map((_, i) => GRID.lons.map((_, j) => { const x = arr[i * GRID.lons.length + j].hourly[v.name]?.[k]; return Number.isFinite(x) ? x : null; })));
  }
  return { model, times, fields, missing, elevation_m: GRID.lats.map((_, i) => GRID.lons.map((_, j) => arr[i * GRID.lons.length + j].elevation ?? null)) };
}
