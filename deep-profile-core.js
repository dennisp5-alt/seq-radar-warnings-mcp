// Deep atmospheric profile (contract deep-profile-1): pure calculations for ONE model, ONE run, ONE place.
// Self-contained on purpose: production code never imports the DWIE research tree. The methods are the DWIE research
// methods (dwie/atmos.js dwie-atmos-2, dwie/diagnostics.js), which were checked against MetPy 1.7.1; test/deep-profile
// .test.js checks this port against values those research modules produced on the same captured model data.
//
// Environmental evidence only. Nothing here is a forecast of storms, rotation, hail size, wind speed, tracks or arrival
// times, and nothing here feeds the severe engine, its classes, thresholds or warnings.
export const DEEP_CONTRACT = 'deep-profile-1';
export const DEEP_LEVELS = [1000, 925, 850, 700, 600, 500, 400, 300, 250, 200];
export const DEEP_LEVEL_VARS = ['temperature', 'dew_point', 'relative_humidity', 'geopotential_height', 'wind_speed', 'wind_direction', 'vertical_velocity'];
export const DEEP_SURFACE = ['temperature_2m', 'dew_point_2m', 'relative_humidity_2m', 'surface_pressure', 'pressure_msl', 'wind_speed_10m', 'wind_direction_10m',
  'precipitation', 'cape', 'boundary_layer_height', 'convective_inhibition', 'lifted_index', 'freezing_level_height', 'total_column_integrated_water_vapour'];
export const DEEP_FIELDS = [...DEEP_SURFACE, ...DEEP_LEVELS.flatMap(p => DEEP_LEVEL_VARS.map(v => `${v}_${p}hPa`))];

export const NOTES = Object.freeze({
  general: 'Environmental evidence from one model run at one place. Not a forecast that storms will form, and not used by the app\'s severe assessment or warnings.',
  srh: 'Storm-relative helicity for a stated storm motion. Not a forecast that storms will form or rotate; it changes with the assumed motion.',
  dcape: 'Downdraft potential of the model profile. Not a forecast of damaging wind or of any wind speed.',
  motion: 'Storm motions are ASSUMED (a method applied to the model winds) unless marked observed. None is a forecast storm motion.',
  not_included: ['hail size', 'storm arrival times', 'storm tracks', 'wind speeds from DCAPE', 'rotation or tornado forecasts'],
});

// Units, methods and labels, once per response (the per-step values carry only status, value and what varies).
export const DEFINITIONS = Object.freeze({
  cape_model: { unit: 'J/kg', kind: 'direct', field: 'cape' }, cin_model: { unit: 'J/kg', kind: 'direct', field: 'convective_inhibition' },
  boundary_layer_height: { unit: 'm above ground', kind: 'direct', field: 'boundary_layer_height' }, freezing_level_model: { unit: 'm above sea level', kind: 'direct', field: 'freezing_level_height' },
  column_water_vapour: { unit: 'kg/m2', kind: 'direct', field: 'total_column_integrated_water_vapour' },
  vertical_velocity_700: { unit: 'Pa/s (negative = ascent)', kind: 'direct', field: 'vertical_velocity_700hPa' }, vertical_velocity_500: { unit: 'Pa/s (negative = ascent)', kind: 'direct', field: 'vertical_velocity_500hPa' },
  lapse_850_500: { unit: '°C/km', kind: 'calculated', method: 'temperature difference over geopotential height difference' }, lapse_700_500: { unit: '°C/km', kind: 'calculated', method: 'temperature difference over geopotential height difference' },
  freezing_level: { unit: 'm above ground', kind: 'calculated', method: '0 °C crossing, linear in height between the named levels' },
  wet_bulb_zero: { unit: 'm above ground', kind: 'calculated', method: 'psychrometric wet bulb at each level; 0 °C crossing, linear in height' },
  bulk_shear_0_1km: { unit: 'km/h', kind: 'calculated', method: 'vector difference, 10 m wind to the wind at 1,000 m above ground (linear in height)' },
  bulk_shear_0_3km: { unit: 'km/h', kind: 'calculated', method: 'vector difference, 10 m wind to the wind at 3,000 m above ground (linear in height)' },
  bulk_shear_0_6km: { unit: 'km/h', kind: 'calculated', method: 'vector difference, 10 m wind to the wind at 6,000 m above ground (linear in height)' },
  storm_motion: { unit: 'km/h, direction moving from (°)', kind: 'assumed', labels: { bunkers_left: 'Assumed left-moving supercell (Bunkers)', bunkers_right: 'Assumed right-moving supercell (Bunkers)', mean_wind_0_6km: 'Assumed motion with the 0–6 km mean wind' },
    methods: { bunkers_left: 'Bunkers et al. (2000) internal dynamics method', bunkers_right: 'Bunkers et al. (2000) internal dynamics method', mean_wind_0_6km: '0–6 km mean wind (linear in height)' }, note: 'Assumptions applied to the model winds; none is an observed or forecast storm motion.' },
  srh_0_1km: { unit: 'm2/s2 (negative = cyclonic in the Southern Hemisphere)', kind: 'calculated', method: 'MetPy storm_relative_helicity, 10 m to 1,000 m above ground, for each assumed storm motion; needs at least 3 winds inside the layer', note: 'Not a forecast that storms will form or rotate.' },
  srh_0_3km: { unit: 'm2/s2 (negative = cyclonic in the Southern Hemisphere)', kind: 'calculated', method: 'MetPy storm_relative_helicity, 10 m to 3,000 m above ground, for each assumed storm motion; needs at least 3 winds inside the layer', note: 'Not a forecast that storms will form or rotate.' },
  dcape: { unit: 'J/kg', kind: 'calculated', method: 'MetPy downdraft_cape: minimum θe in the lowest 400 hPa, Normand wet bulb, moist descent on the profile levels', note: 'Not a forecast of damaging wind or of any wind speed.' },
  lcl_height: { unit: 'm above ground', kind: 'calculated', method: 'LCL by MetPy iteration from the 2 m temperature and dew point; height linear in ln p' },
  surface_dewpoint_depression: { unit: '°C', kind: 'calculated', method: '2 m temperature minus 2 m dew point' },
  upper_wind_max: { unit: 'km/h', kind: 'direct', method: 'strongest of the 400, 300, 250 and 200 hPa winds' },
  height_change_500_12h: { unit: 'm', kind: 'calculated', method: '500 hPa height minus the value 12 h earlier in the same run, native steps only' },
});

const Rd = 287.04749097718457, Cpd = 1004.6662184237, Lv = 2.50084e6, EPS = 0.6219569100577033, KAPPA = Rd / Cpd, T0 = 273.15;
const U = (reason) => ({ status: 'unavailable', reason });
const r1 = (x) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 10) / 10);
const r0 = (x) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x) + 0);
const es = (tc) => 6.112 * Math.exp(17.67 * tc / (tc + 243.5));
const mixr = (e, p) => EPS * e / (p - e);
const dewFromE = (e) => { const a = Math.log(e / 6.112); return 243.5 * a / (17.67 - a); };
const virtK = (tc, w) => (tc + T0) * (w + EPS) / (EPS * (1 + w));
function thetaE(p, tc, tdc) {
  const t = tc + T0, td = tdc + T0, e = es(tdc), r = mixr(e, p);
  const tl = 56 + 1 / (1 / (td - 56) + Math.log(t / td) / 800);
  return t * Math.pow(1000 / (p - e), KAPPA) * Math.pow(t / tl, 0.28 * r) * Math.exp((3036 / tl - 1.78) * r * (1 + 0.448 * r));
}
function moistLapse(p0, t0, p1, steps = 200) {
  const f = (p, t) => { const rs = mixr(es(t - T0), p); return (Rd * t + Lv * rs) / (Cpd + Lv * Lv * rs * EPS / (Rd * t * t)); };
  let t = t0 + T0, x = Math.log(p0); const h = (Math.log(p1) - x) / steps;
  for (let k = 0; k < steps; k++) { const p = Math.exp(x), k1 = f(p, t), k2 = f(Math.exp(x + h / 2), t + h / 2 * k1), k3 = f(Math.exp(x + h / 2), t + h / 2 * k2), k4 = f(Math.exp(x + h), t + h * k3); t += h / 6 * (k1 + 2 * k2 + 2 * k3 + k4); x += h; }
  return t - T0;
}
function lcl(p, tc, tdc) {
  const w = mixr(es(tdc), p); let pl = p;
  for (let k = 0; k < 50; k++) { const e = w * pl / (EPS + w), tl = dewFromE(e), n = p * Math.pow((tl + T0) / (tc + T0), 1 / KAPPA); if (Math.abs(n - pl) < 1e-5) { pl = n; break; } pl = n; }
  return { p: pl, t: dewFromE(w * pl / (EPS + w)) };
}
const wetBulbNormand = (p, tc, tdc) => { const l = lcl(p, tc, tdc); return moistLapse(l.p, l.t, p); };
function wetBulbPsy(p, t, td) {                       // psychrometric (as dwie/diagnostics.js), for wet-bulb zero
  const e = es(Math.min(td, t)); let lo = Math.min(td, t) - 1, hi = t;
  for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2, f = es(m) - 0.00066 * (1 + 0.00115 * m) * p * (t - m) - e; if (f > 0) hi = m; else lo = m; }
  return (lo + hi) / 2;
}
const vec = (ws, wd) => { const r = wd * Math.PI / 180; return { u: -ws * Math.sin(r), v: -ws * Math.cos(r) }; };
const speedDir = ({ u, v }) => ({ kmh: r1(Math.hypot(u, v)), from_deg: Math.round((Math.atan2(-u, -v) * 180 / Math.PI + 360) % 360) });

/** What one time step supplies. Levels at or below the ground (pressure >= surface pressure, or height <= elevation) are masked. */
export function inventory(h, i, elevation) {
  const g = (k) => { const v = h[k]?.[i]; return v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v); };
  const lv = DEEP_LEVELS.map(p => ({ p, t: g(`temperature_${p}hPa`), td: g(`dew_point_${p}hPa`), rh: g(`relative_humidity_${p}hPa`), z: g(`geopotential_height_${p}hPa`),
    ws: g(`wind_speed_${p}hPa`), wd: g(`wind_direction_${p}hPa`), w: g(`vertical_velocity_${p}hPa`) }));
  const supplied = lv.filter(l => l.t !== null), ps = g('surface_pressure');
  const below = supplied.filter(l => (ps !== null && l.p >= ps) || (l.z !== null && l.z <= elevation)).map(l => l.p);
  const above = supplied.filter(l => !below.includes(l.p));
  for (const l of above) if (l.td === null && l.rh !== null && l.rh > 0) { const a = Math.log(l.rh / 100) + 17.67 * l.t / (l.t + 243.5); l.td = 243.5 * a / (17.67 - a); l.td_src = 'calculated from level temperature and RH'; }
  return { g, t2: g('temperature_2m'), td2: g('dew_point_2m'), ps, ws10: g('wind_speed_10m'), wd10: g('wind_direction_10m'), supplied: supplied.map(l => l.p), below_ground: below, above };
}
function points(inv, elevation) {
  const pts = [], wpts = [];
  if (inv.t2 !== null && inv.ps !== null) pts.push({ p: inv.ps, z: elevation + 2, t: inv.t2, td: inv.td2, src: '2 m' });
  for (const l of inv.above) if (l.z !== null) pts.push({ p: l.p, z: l.z, t: l.t, td: l.td, src: `${l.p} hPa`, td_src: l.td_src });
  pts.sort((a, b) => b.p - a.p);
  if (inv.ws10 !== null && inv.wd10 !== null) wpts.push({ z: elevation + 10, ...vec(inv.ws10, inv.wd10), src: '10 m' });
  for (const l of inv.above) if (l.z !== null && l.ws !== null && l.wd !== null) wpts.push({ z: l.z, p: l.p, ...vec(l.ws, l.wd), src: `${l.p} hPa` });
  wpts.sort((a, b) => a.z - b.z);
  return { pts, wpts };
}
function windAt(wpts, z) {
  for (let k = 0; k < wpts.length - 1; k++) { const a = wpts[k], b = wpts[k + 1]; if (z >= a.z && z <= b.z) { const f = (z - a.z) / (b.z - a.z || 1); return { u: a.u + f * (b.u - a.u), v: a.v + f * (b.v - a.v), between: f === 0 ? [a.src] : [a.src, b.src] }; } }
  return null;
}
function meanWind(wpts, z0, z1, n = 12) {
  let su = 0, sv = 0;
  for (let k = 0; k <= n; k++) { const w = windAt(wpts, z0 + (z1 - z0) * k / n); if (!w) return null; su += w.u; sv += w.v; }
  return { u: su / (n + 1), v: sv / (n + 1) };
}
function isotherm(pts, key, target) {
  for (let k = 0; k < pts.length - 1; k++) { const a = pts[k], b = pts[k + 1]; if (a[key] === null || b[key] === null || a[key] === undefined || b[key] === undefined) continue;
    if ((a[key] - target) * (b[key] - target) <= 0 && a[key] !== b[key]) return { z: a.z + (b.z - a.z) * (a[key] - target) / (a[key] - b[key]), between: [a.src, b.src] }; }
  return null;
}
const calc = (value, _unit, extra = {}) => ({ status: 'calculated', value, ...extra });
const direct = (value, _unit, field) => (value === null ? U(`${field} not supplied by this model`) : { status: 'direct', value });

/** Storm motions: assumed left mover, assumed right mover, assumed 0–6 km mean wind. Observed is never invented here. */
export function stormMotions(wpts, elevation) {
  const b = elevation + 10, mean = meanWind(wpts, b, elevation + 6000), lo = meanWind(wpts, b, elevation + 500), hi = meanWind(wpts, elevation + 5500, elevation + 6000);
  const label = { bunkers_left: 'Assumed left-moving supercell (Bunkers)', bunkers_right: 'Assumed right-moving supercell (Bunkers)', mean_wind_0_6km: 'Assumed motion with the 0–6 km mean wind' };
  if (!mean || !lo || !hi) return Object.fromEntries(Object.keys(label).map(k => [k, { ...U('winds do not cover 0–6 km above ground'), kind: 'assumed', label: label[k] }]));
  const sh = { u: hi.u - lo.u, v: hi.v - lo.v }, mag = Math.hypot(sh.u, sh.v), D = 7.5 * 3.6;
  const mk = (k, w) => ({ status: 'calculated', kind: 'assumed', label: label[k], ...speedDir(w), u: w.u, v: w.v, method: k === 'mean_wind_0_6km' ? '0–6 km mean wind (linear in height)' : 'Bunkers et al. (2000) internal dynamics method' });
  if (mag < 1e-6) return { bunkers_left: { ...U('no 0–6 km shear'), kind: 'assumed', label: label.bunkers_left }, bunkers_right: { ...U('no 0–6 km shear'), kind: 'assumed', label: label.bunkers_right }, mean_wind_0_6km: mk('mean_wind_0_6km', mean) };
  return { bunkers_left: mk('bunkers_left', { u: mean.u - D * sh.v / mag, v: mean.v + D * sh.u / mag }), bunkers_right: mk('bunkers_right', { u: mean.u + D * sh.v / mag, v: mean.v - D * sh.u / mag }), mean_wind_0_6km: mk('mean_wind_0_6km', mean) };
}
/** SRH 10 m..depth m above ground (m²/s²); needs at least 3 winds inside the layer (so 0–1 km is normally unavailable from pressure levels). */
export function srh(wpts, elevation, depth, m, minInside = 3) {
  if (m?.status !== 'calculated') return U(`storm motion unavailable (${m?.reason || 'none'})`);
  const bot = elevation + 10, top = elevation + depth;
  if (!wpts.length || wpts[wpts.length - 1].z < top) return U(`winds do not reach ${depth} m above ground`);
  const inside = wpts.filter(w => w.z > bot && w.z < top);
  if (inside.length < minInside) return U(`only ${inside.length} wind level(s) between 10 m and ${depth} m above ground: too coarse for helicity (needs ${minInside})`);
  const wb = windAt(wpts, bot), wt = windAt(wpts, top);
  if (!wb || !wt) return U('layer ends not covered');
  const ms = (x) => x / 3.6, lay = [wb, ...inside, wt].map(w => ({ u: ms(w.u - m.u), v: ms(w.v - m.v) }));
  let s = 0; for (let k = 0; k < lay.length - 1; k++) s += lay[k + 1].u * lay[k].v - lay[k].u * lay[k + 1].v;
  return calc(r0(s), 'm2/s2', { interpolated: [wt.between], levels_inside: inside.length });
}
export function dcape(pts) {
  const w = pts.filter(x => x.td !== null && x.td !== undefined);
  if (w.length < 3 || w[0].src !== '2 m') return U('needs surface temperature, dew point and pressure and at least two humidity levels above');
  const layer = w.filter(x => x.p >= w[0].p - 400);
  let start = layer[0], te = Infinity; for (const x of layer) { const v = thetaE(x.p, x.t, x.td); if (v < te) { te = v; start = x; } }
  if (start === w[0]) return calc(0, 'J/kg', { start_hpa: r0(start.p), note: 'minimum θe at the surface: no descent' });
  const tw = wetBulbNormand(start.p, start.t, start.td);
  const rows = w.filter(x => x.p >= start.p).map(x => { const tp = moistLapse(start.p, tw, x.p); return { p: x.p, d: virtK(x.t, mixr(es(x.td), x.p)) - virtK(tp, mixr(es(tp), x.p)) }; }).sort((a, b) => b.p - a.p);
  let s = 0; for (let k = 0; k < rows.length - 1; k++) s += (rows[k].d + rows[k + 1].d) / 2 * (Math.log(rows[k + 1].p) - Math.log(rows[k].p));
  return calc(r0(-Rd * s), 'J/kg', { start_hpa: r0(start.p), levels_used: rows.length });
}

/** All values for one native time step. Each value: {status: direct|calculated|unavailable, value, unit, reason?}. */
export function stepValues(h, i, elevation, { times = null, native = null } = {}) {
  const inv = inventory(h, i, elevation), { pts, wpts } = points(inv, elevation), g = inv.g, at = (p) => inv.above.find(l => l.p === p && l.z !== null);
  const v = {};
  v.cape_model = direct(g('cape'), 'J/kg', 'cape');
  v.cin_model = direct(g('convective_inhibition'), 'J/kg', 'convective_inhibition');
  v.boundary_layer_height = direct(g('boundary_layer_height'), 'm', 'boundary_layer_height');
  v.freezing_level_model = direct(g('freezing_level_height'), 'm ASL', 'freezing_level_height');
  v.column_water_vapour = direct(g('total_column_integrated_water_vapour'), 'kg/m2', 'total_column_integrated_water_vapour');
  for (const p of [700, 500]) { const l = at(p); v[`vertical_velocity_${p}`] = l ? direct(l.w, 'Pa/s', `vertical_velocity_${p}hPa`) : U(`${p} hPa below ground or not supplied`); }
  const lapse = (a, b) => -(b.t - a.t) / ((b.z - a.z) / 1000);
  v.lapse_850_500 = at(850) && at(500) ? calc(r1(lapse(at(850), at(500))), '°C/km') : U('850 or 500 hPa missing or below ground');
  v.lapse_700_500 = at(700) && at(500) ? calc(r1(lapse(at(700), at(500))), '°C/km') : U('700 or 500 hPa missing');
  const fz = isotherm(pts, 't', 0);
  v.freezing_level = fz ? calc(Math.round(fz.z - elevation), 'm AGL', { interpolated: [fz.between] }) : U('0 °C not crossed within the levels');
  const twp = pts.filter(x => x.td !== null && x.td !== undefined && x.p !== null).map(x => ({ ...x, tw: wetBulbPsy(x.p, x.t, x.td) }));
  const w0 = isotherm(twp, 'tw', 0);
  v.wet_bulb_zero = w0 ? calc(Math.round(w0.z - elevation), 'm AGL', { interpolated: [w0.between] }) : U(twp.length ? 'wet-bulb 0 °C not crossed' : 'no humidity');
  for (const z of [1000, 3000, 6000]) {
    const a = windAt(wpts, elevation + 10), b = windAt(wpts, elevation + z);
    v[`bulk_shear_0_${z / 1000}km`] = a && b ? calc(r1(Math.hypot(b.u - a.u, b.v - a.v)), 'km/h', { layer: `10 m to ${z} m above ground`, interpolated: [b.between] }) : U(`winds do not cover 0–${z / 1000} km above ground`);
  }
  const motions = stormMotions(wpts, elevation);
  v.storm_motion = Object.fromEntries(Object.entries(motions).map(([k, m]) => [k, m.status === 'calculated' ? { status: 'assumed', kmh: m.kmh, from_deg: m.from_deg } : { status: 'unavailable', reason: m.reason }]));
  for (const d of [1000, 3000]) v[`srh_0_${d / 1000}km`] = Object.fromEntries(Object.entries(motions).map(([k, m]) => [k, srh(wpts, elevation, d, m)]));
  v.dcape = dcape(pts);
  const s = pts[0];
  if (s && s.src === '2 m' && s.td !== null) {
    const l = lcl(s.p, s.t, s.td); let zl = null, between = null;
    for (let k = 0; k < pts.length - 1; k++) { const a = pts[k], b = pts[k + 1]; if (l.p <= a.p && l.p >= b.p) { zl = a.z + Math.log(a.p / l.p) / Math.log(a.p / b.p) * (b.z - a.z); between = [a.src, b.src]; break; } }
    v.lcl_height = zl === null ? U('LCL above the supplied levels') : calc(Math.round(zl - elevation), 'm AGL', { interpolated: [between] });
    v.surface_dewpoint_depression = calc(r1(s.t - s.td), '°C');
  } else { v.lcl_height = U('no surface temperature, dew point and pressure'); v.surface_dewpoint_depression = U('no surface temperature and dew point'); }
  const up = inv.above.filter(l => [400, 300, 250, 200].includes(l.p) && l.ws !== null);
  v.upper_wind_max = up.length ? (() => { const m = up.reduce((a, b) => (b.ws > a.ws ? b : a)); return { status: 'direct', value: r0(m.ws), level_hpa: m.p, from_deg: r0(m.wd) }; })() : U('no 400–200 hPa winds supplied');
  const z5 = h.geopotential_height_500hPa;
  if (times && z5 && z5[i] !== null && z5[i] !== undefined) {
    const j = times.findIndex(t => Date.parse(t) === Date.parse(times[i]) - 12 * 3600e3);
    v.height_change_500_12h = j < 0 || z5[j] === null ? U('no value 12 h earlier in this run') : native && (!native[i] || !native[j]) ? U('one end is an interpolated step') : calc(r0(z5[i] - z5[j]), 'm');
  } else v.height_change_500_12h = U('500 hPa height not supplied');
  return { levels_above_ground: inv.above.map(l => l.p), levels_below_ground: inv.below_ground, values: v };
}

/** One model's result from its Open-Meteo block. Steps: native steps every `everyH` hours within `hours` of nowMs. */
export function modelProfile(block, { nativeStepH, nowMs, hours = 48, everyH = 3 }) {
  const h = block.hourly, times = (h?.time || []).map(t => (t.endsWith('Z') ? t : t + 'Z'));
  const has = (k) => Array.isArray(h?.[k]) && h[k].some(x => x !== null && x !== undefined);
  const native = times.map(t => Math.round(Date.parse(t) / 3600e3) % (nativeStepH || 1) === 0);
  const elevation = Number(block.elevation);
  const idx = times.map((t, i) => i).filter(i => { const dt = Date.parse(times[i]) - nowMs; return dt >= -3600e3 && dt <= hours * 3600e3 && native[i] && Math.round(Date.parse(times[i]) / 3600e3) % everyH === 0; });
  return {
    grid: { latitude: r1(block.latitude * 10) / 10, longitude: r1(block.longitude * 10) / 10, elevation_m: Number.isFinite(elevation) ? elevation : null },
    fields: { surface_supplied: DEEP_SURFACE.filter(has), surface_missing: DEEP_SURFACE.filter(k => !has(k)),
      levels_supplied: Object.fromEntries(DEEP_LEVEL_VARS.map(vn => [vn, DEEP_LEVELS.filter(p => has(`${vn}_${p}hPa`))])) },
    steps: Number.isFinite(elevation) ? idx.map(i => ({ valid_utc: times[i].slice(0, 16) + 'Z', ...stepValues(h, i, elevation, { times, native }) })) : [],
  };
}
