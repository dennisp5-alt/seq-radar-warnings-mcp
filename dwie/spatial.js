// Phase 4A: spatial diagnostics on the regional grid (fields as [row][col], rows north → south, cols west → east).
// Spherical geometry: Δx = R cosφ Δλ (latitude-adjusted), Δy = R Δφ; divergence includes the metric term −(v/R) tanφ.
// Centred differences inside, one-sided at edges or beside a missing value, null when no neighbour exists; the
// method used is returned per cell. Every product is resolution-limited (0.5° global-model sampling).
import { GRID } from './grid.js';

export const R_EARTH = 6.371e6;
const rad = Math.PI / 180;
export const RESOLUTION_LIMITED = Object.freeze({ resolution_limited: true, note: GRID.resolution_note });

/** Meteorological wind (direction FROM, km/h) → u (east), v (north) in m/s. */
export function windToUV(speedKmh, dirDeg) {
  if (!Number.isFinite(speedKmh) || !Number.isFinite(dirDeg)) return [null, null];
  const s = speedKmh / 3.6, d = dirDeg * rad;
  return [-s * Math.sin(d), -s * Math.cos(d)];
}
/** Specific humidity (kg/kg) from temperature (°C), relative humidity (%) and pressure (hPa) — Bolton (1980) e_s. */
export function specificHumidity(tC, rh, pHpa) {
  if (![tC, rh, pHpa].every(Number.isFinite)) return null;
  const es = 6.112 * Math.exp(17.67 * tC / (tC + 243.5)), e = Math.min(Math.max(rh, 0), 100) / 100 * es;
  return 0.622 * e / (pHpa - 0.378 * e);
}
/** Specific humidity from dew point (°C) and pressure (hPa). */
export function specificHumidityTd(tdC, pHpa) {
  if (![tdC, pHpa].every(Number.isFinite)) return null;
  const e = 6.112 * Math.exp(17.67 * tdC / (tdC + 243.5));
  return 0.622 * e / (pHpa - 0.378 * e);
}

export function spacing(lats = GRID.lats, dLatDeg = Math.abs(lats[1] - lats[0]), dLonDeg = GRID.spacing_deg) {
  return { dy: R_EARTH * dLatDeg * rad, dx: lats.map(l => R_EARTH * Math.cos(l * rad) * dLonDeg * rad) };
}
const ok = Number.isFinite;

/** ∂f/∂x (east) and ∂f/∂y (north) with per-cell method. */
export function gradient(f, lats = GRID.lats, dLatDeg, dLonDeg) {
  const { dx, dy } = spacing(lats, dLatDeg, dLonDeg), n = f.length, m = f[0].length;
  const gx = [], gy = [], method = [];
  for (let i = 0; i < n; i++) {
    gx.push([]); gy.push([]); method.push([]);
    for (let j = 0; j < m; j++) {
      let mx = 'centred', my = 'centred', x = null, y = null;
      if (!ok(f[i][j])) { gx[i].push(null); gy[i].push(null); method[i].push('missing'); continue; }
      const W = j > 0 && ok(f[i][j - 1]), E = j < m - 1 && ok(f[i][j + 1]);
      if (W && E) x = (f[i][j + 1] - f[i][j - 1]) / (2 * dx[i]);
      else if (E) { x = (f[i][j + 1] - f[i][j]) / dx[i]; mx = 'one-sided'; } else if (W) { x = (f[i][j] - f[i][j - 1]) / dx[i]; mx = 'one-sided'; } else mx = 'missing';
      const N = i > 0 && ok(f[i - 1][j]), S = i < n - 1 && ok(f[i + 1][j]);   // row i-1 is north
      if (N && S) y = (f[i - 1][j] - f[i + 1][j]) / (2 * dy);
      else if (N) { y = (f[i - 1][j] - f[i][j]) / dy; my = 'one-sided'; } else if (S) { y = (f[i][j] - f[i + 1][j]) / dy; my = 'one-sided'; } else my = 'missing';
      gx[i].push(x); gy[i].push(y); method[i].push(mx === 'centred' && my === 'centred' ? 'centred' : mx === 'missing' || my === 'missing' ? 'missing' : 'one-sided');
    }
  }
  return { gx, gy, method };
}
/** Horizontal divergence (s⁻¹) of (u, v) in m/s, spherical; convergence = −divergence. */
export function divergence(u, v, lats = GRID.lats) {
  const a = gradient(u, lats), b = gradient(v, lats);
  const div = u.map((row, i) => row.map((_, j) => ok(a.gx[i][j]) && ok(b.gy[i][j]) && ok(v[i][j]) ? a.gx[i][j] + b.gy[i][j] - v[i][j] * Math.tan(lats[i] * rad) / R_EARTH : null));
  const method = u.map((row, i) => row.map((_, j) => [a.method[i][j], b.method[i][j]].includes('missing') ? 'missing' : [a.method[i][j], b.method[i][j]].includes('one-sided') ? 'one-sided' : 'centred'));
  return { div, conv: div.map(r => r.map(x => x === null ? null : -x)), method, units: 's⁻¹', ...RESOLUTION_LIMITED };
}
const mul = (a, b) => a.map((r, i) => r.map((x, j) => ok(x) && ok(b[i][j]) ? x * b[i][j] : null));
/** Moisture flux (q·V, kg/kg·m/s) and moisture-flux convergence (s⁻¹, and g/kg per day). q from moisture variables, never RH alone. */
export function moistureFlux(q, u, v, lats = GRID.lats) {
  const qu = mul(q, u), qv = mul(q, v), d = divergence(qu, qv, lats);
  return { qu, qv, mfc: d.conv, mfc_g_per_kg_day: d.conv.map(r => r.map(x => x === null ? null : x * 1000 * 86400)), method: d.method, ...RESOLUTION_LIMITED };
}

const cells = (f) => f.flatMap((r, i) => r.map((x, j) => ({ i, j, x }))).filter(c => ok(c.x));
const at = (i, j) => ({ lat: GRID.lats[i], lon: GRID.lons[j] });

/** Pressure gradient magnitude (hPa per 100 km) and the strongest-gradient location. */
export function pressureGradient(msl, lats = GRID.lats) {
  const g = gradient(msl, lats), mag = msl.map((r, i) => r.map((_, j) => ok(g.gx[i][j]) && ok(g.gy[i][j]) ? Math.hypot(g.gx[i][j], g.gy[i][j]) * 1e5 : null));
  const top = cells(mag).sort((a, b) => b.x - a.x)[0];
  return { hpa_per_100km: mag, strongest: top ? { ...at(top.i, top.j), value: Math.round(top.x * 100) / 100 } : null, ...RESOLUTION_LIMITED };
}
/** Trough axis: per latitude row, longitudes where MSL is a local minimum along the row (interior cells only). */
export function troughAxis(msl) {
  const rows = msl.map((r, i) => ({ lat: GRID.lats[i], lons: r.map((x, j) => j > 0 && j < r.length - 1 && ok(x) && ok(r[j - 1]) && ok(r[j + 1]) && x < r[j - 1] && x < r[j + 1] ? GRID.lons[j] : null).filter(x => x !== null) }));
  const found = rows.filter(r => r.lons.length);
  return { rows, detected: found.length >= 2, note: found.length >= 2 ? `zonal MSL minima in ${found.length} rows` : 'no coherent trough axis on the grid', ...RESOLUTION_LIMITED };
}
/** Southerly change: per column, the northernmost latitude reached by contiguous southerly-sector flow (135–225°) from the southern edge. */
export function southerlyReach(dir10, speed10, { minKmh = 10 } = {}) {
  const n = dir10.length;
  const cols = dir10[0].map((_, j) => {
    let reach = null;
    for (let i = n - 1; i >= 0; i--) { const d = dir10[i][j], s = speed10[i][j]; if (ok(d) && ok(s) && s >= minKmh && d >= 135 && d <= 225) reach = GRID.lats[i]; else break; }
    return { lon: GRID.lons[j], northernmost_lat: reach };
  });
  return { cols, ...RESOLUTION_LIMITED };
}
/** Broad frontal zone: maximum 850 hPa temperature gradient (K per 100 km). */
export function frontalZone(t850, lats = GRID.lats) {
  const g = gradient(t850, lats), mag = t850.map((r, i) => r.map((_, j) => ok(g.gx[i][j]) && ok(g.gy[i][j]) ? Math.hypot(g.gx[i][j], g.gy[i][j]) * 1e5 : null));
  const top = cells(mag).sort((a, b) => b.x - a.x)[0];
  return { k_per_100km: mag, strongest: top ? { ...at(top.i, top.j), value: Math.round(top.x * 100) / 100 } : null, ...RESOLUTION_LIMITED };
}
/** Low-level jet: strongest 925/850 hPa wind; flagged at ≥ 45 km/h (12.5 m/s, exploratory threshold). */
export function lowLevelJet(speed, dir, { thresholdKmh = 45 } = {}) {
  const top = cells(speed).sort((a, b) => b.x - a.x)[0];
  if (!top) return { present: null, note: 'no wind data' };
  return { present: top.x >= thresholdKmh, max_kmh: Math.round(top.x), from_deg: dir[top.i][top.j], ...at(top.i, top.j), threshold_kmh: thresholdKmh, threshold_status: 'exploratory', ...RESOLUTION_LIMITED };
}
/** Mid-level dry air: share of cells with RH700 < 30 % or RH500 < 20 %. */
export function dryIntrusion(rh700, rh500) {
  const c = rh700.flatMap((r, i) => r.map((x, j) => [x, rh500[i][j]])).filter(([a, b]) => ok(a) || ok(b));
  const dry = c.filter(([a, b]) => (ok(a) && a < 30) || (ok(b) && b < 20)).length;
  return { share: c.length ? Math.round(dry / c.length * 100) / 100 : null, cells: c.length, ...RESOLUTION_LIMITED };
}
/** Broad upslope component of the wind over model terrain: V·∇h (m/s, positive = upslope). */
export function upslope(u, v, elev, lats = GRID.lats) {
  const g = gradient(elev, lats);
  return { w_terrain: u.map((r, i) => r.map((x, j) => ok(x) && ok(v[i][j]) && ok(g.gx[i][j]) && ok(g.gy[i][j]) ? x * g.gx[i][j] + v[i][j] * g.gy[i][j] : null)), units: 'm/s', terrain: 'model orography (smoothed), not the real escarpment', ...RESOLUTION_LIMITED };
}
/** Ascent/subsidence from vertical velocity; units and sign depend on the source and are carried through, not assumed. */
export function verticalMotion(w, { units, upwardPositive }) {
  if (typeof upwardPositive !== 'boolean') return { status: 'unavailable', reason: 'sign convention of the source not verified' };
  const c = cells(w); if (!c.length) return { status: 'unavailable', reason: 'no data' };
  const up = c.filter(x => (upwardPositive ? x.x > 0 : x.x < 0)).length;
  return { status: 'ok', ascent_share: Math.round(up / c.length * 100) / 100, units, ...RESOLUTION_LIMITED };
}
/**
 * Ingredient overlap per cell. Each ingredient is true / false / null (unknown: missing data is never "absent").
 * Thresholds are exploratory and only for describing overlap, not for forecasting storms.
 */
export function ingredientOverlap({ cape, q925, mfc, shear }, t = { cape: 500, q925_gkg: 12, mfc: 0, shear_ms: 12.5 }) {
  const test = (f, fn) => f ? f.map(r => r.map(x => ok(x) ? fn(x) : null)) : null;
  const I = { instability: test(cape, x => x >= t.cape), moisture: test(q925, x => x * 1000 >= t.q925_gkg), lift: test(mfc, x => x > t.mfc), shear: test(shear, x => x >= t.shear_ms) };
  const ref = cape || q925 || mfc || shear;
  const out = ref.map((r, i) => r.map((_, j) => {
    const v = Object.fromEntries(Object.entries(I).map(([k, f]) => [k, f ? f[i][j] : null]));
    return { ...at(i, j), present: Object.keys(v).filter(k => v[k] === true), absent: Object.keys(v).filter(k => v[k] === false), unknown: Object.keys(v).filter(k => v[k] === null) };
  }));
  return { cells: out, thresholds: t, threshold_status: 'exploratory', caution: 'Overlap describes the environment; it is not a prediction that storms will form.', ...RESOLUTION_LIMITED };
}
