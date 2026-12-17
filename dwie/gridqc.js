// Phase 7B post-smoke-test engineering (weaknesses W1–W6 of docs/dwie/phase7b/smoke/SMOKE-TEST-REPORT.md).
// New, separately versioned helpers for the gridded path (gridqc-1). They do not alter any frozen method: the profile
// diagnostics (blml-1, mdepth-1, …) and the smoke-test manifest are unchanged. Nothing here sends a request; the
// proposed manifests are inactive and would need a costed owner approval before any use.
import { GRID, VARIABLES } from './grid.js';
import { surfacePressure, MASK_RULES } from './gridmask.js';
import { weightOfUrl } from './adapters.js';

export const GRIDQC_VERSION = 'gridqc-1';

// W1: the provider can serve RH above 100 % (seen: 101 % at 500 hPa). Raw values are kept; derived use clamps.
export const clampRh = (rh) => (Number.isFinite(rh) ? Math.min(Math.max(rh, 0), 100) : null);
/** RH quality pass over a parsed grid: counts out-of-range values per field and returns clamped copies for derived use. */
export function rhQc(parsed) {
  const report = {}, clamped = {};
  for (const [k, f] of Object.entries(parsed.fields)) {
    if (!/relative_humidity/.test(k)) continue;
    const vals = f.flat(2).filter(Number.isFinite), over = vals.filter(x => x > 100).length, under = vals.filter(x => x < 0).length;
    report[k] = { above_100: over, below_0: under, max: vals.length ? Math.max(...vals) : null };
    clamped[k] = f.map(step => step.map(row => row.map(clampRh)));
  }
  return { report, clamped, rule: 'raw RH kept unchanged; clamped to 0–100 % before any derived quantity (specific humidity, dew point)' };
}

// W2: notice that travels with every raw gridded file.
export const RAW_GRID_NOTICE = Object.freeze({ mask_required: true, rh_clamp_required: true, version: GRIDQC_VERSION,
  text: 'Raw provider values. Pressure-level values may be served for cells below model terrain (extrapolated): apply maskLevels before use. Relative humidity may exceed 100 %: clamp before deriving moisture quantities. Vertical velocity is stored, not interpreted.' });

// W3 + W4: terrain masking at any pressure level, using the provider's surface pressure when it is available
// (proposed grid-v2 requests it) and the hypsometric estimate from MSL, elevation and 2 m temperature otherwise.
export function maskLevels(parsed, step, levels = [925, 850, 700]) {
  const sp = parsed.fields.surface_pressure?.[step] ?? null;
  const ps = parsed.elevation_m.map((row, i) => row.map((z, j) => Number.isFinite(sp?.[i]?.[j]) ? sp[i][j] : surfacePressure(z, parsed.fields.pressure_msl?.[step]?.[i]?.[j], parsed.fields.temperature_2m?.[step]?.[i]?.[j])));
  const source = sp ? 'provider surface_pressure' : 'hypsometric estimate from MSL, elevation and 2 m temperature';
  const out = {};
  for (const level of levels) {
    const status = ps.map(row => row.map(p => p === null ? 'unknown elevation' : p < level + MASK_RULES.below_ground_margin_hpa ? 'below ground' : p - level < MASK_RULES.near_surface_hpa ? 'near-surface' : 'ok'));
    const names = VARIABLES.map(v => v.name).filter(n => n.endsWith(`_${level}hPa`) && parsed.fields[n]);
    const fields = Object.fromEntries(names.map(n => [n, parsed.fields[n][step].map((row, i) => row.map((x, j) => ['below ground', 'unknown elevation'].includes(status[i][j]) ? null : x))]));
    const served = names.reduce((c, n) => c + parsed.fields[n][step].flat().filter((x, idx) => Number.isFinite(x) && status.flat()[idx] === 'below ground').length, 0);
    out[level] = { status, fields, counts: status.flat().reduce((o, s) => { o[s] = (o[s] || 0) + 1; return o; }, {}), below_ground_values_served_and_removed: served };
  }
  return { surface_pressure_source: source, levels: out, rule: MASK_RULES.note };
}

// W5: derivative confidence from the finite-difference method of each cell.
export function derivativeConfidence(method) {
  return method.map(row => row.map(m => m === 'centred' ? 'standard (centred, second-order)' : m === 'one-sided' ? 'lower (edge or beside a gap: one-sided, first-order)' : null));
}

// W3, W5, W6: proposed gridded manifests with exact costs by the project weight function. INACTIVE.
const box = (lat0, lat1, lon0, lon1, d) => { const lats = [], lons = []; for (let a = lat0; a >= lat1 - 1e-9; a -= d) lats.push(Math.round(a * 100) / 100); for (let o = lon0; o <= lon1 + 1e-9; o += d) lons.push(Math.round(o * 100) / 100); return { lats, lons }; };
export const PROPOSED_GRIDS = Object.freeze({
  'seq-0p5-v1 (current)': { ...box(-26.0, -28.5, 151.0, 153.5, 0.5), vars: VARIABLES.map(v => v.name), note: 'as used in the smoke test' },
  'seq-0p5-v2 (W3: + surface_pressure)': { ...box(-26.0, -28.5, 151.0, 153.5, 0.5), vars: [...VARIABLES.map(v => v.name), 'surface_pressure'], note: 'exact masking from provider surface pressure' },
  'seq-0p5-padded-v2 (W3 + W5: 8 × 8, centred 6 × 6 core)': { ...box(-25.5, -29.0, 150.5, 154.0, 0.5), vars: [...VARIABLES.map(v => v.name), 'surface_pressure'], note: 'one padding ring so the 6 × 6 core uses centred differences only' },
  'seq-0p25-native-v2 (W6: native IFS spacing)': { ...box(-26.0, -28.5, 151.0, 153.5, 0.25), vars: [...VARIABLES.map(v => v.name), 'surface_pressure'], note: 'every IFS grid point in the same box' },
});
export function proposedGridCost(name, { model = 'ecmwf_ifs025', days = 1 } = {}) {
  const g = PROPOSED_GRIDS[name]; if (!g) throw new Error(`unknown grid ${name}`);
  const pts = g.lats.flatMap(a => g.lons.map(o => [a, o]));
  const q = new URLSearchParams({ latitude: pts.map(p => p[0]).join(','), longitude: pts.map(p => p[1]).join(','), hourly: g.vars.join(','), models: model, forecast_days: String(days), timezone: 'UTC', temporal_resolution: 'native', cell_selection: 'nearest' });
  const url = `https://api.open-meteo.com/v1/forecast?${q}`, w = Math.round(weightOfUrl(url) * 100) / 100;
  return { grid: name, model, days, points: pts.length, variables: g.vars.length, weighted: w, reserve: Math.ceil(w * 1.05), within_hour: w <= 300, url_length: url.length, active: false };
}
