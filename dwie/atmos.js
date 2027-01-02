// DWIE atmospheric expansion (1 Jan 2027 directive, stages D–F): diagnostics the validated library does not yet
// provide. Built AROUND the existing code (candidate/*, dwie/diagnostics.js), which is not modified. EXPERIMENTAL
// evidence only: nothing here changes a production class, threshold, weight or hazard score.
//
// Methods follow MetPy (Unidata) so each can be checked against it independently (tools/dwie/atmos_reference.py):
//  - DCAPE: MetPy downdraft_cape. Parcel starts at the minimum θe level in the lowest 400 hPa, at that level's wet-bulb
//    temperature (Normand), descends moist-adiabatically to the surface on the profile's own levels.
//  - Storm-relative helicity: MetPy storm_relative_helicity (layer winds linearly interpolated in height above ground).
//    Storm motion is the Bunkers left mover (Southern Hemisphere), from dwie/diagnostics.js, stated with the value.
//  - Thermodynamics: Bolton (1980) saturation vapour pressure and θe; MetPy constants and moist-lapse equation.
// Every item is a value with its method, or {available:false, reason}. Coarse vertical sampling is reported, not hidden.
import { inventory, bunkers } from './diagnostics.js';

export const ATMOS_VERSION = 'dwie-atmos-2';
const Rd = 287.04749097718457, Cpd = 1004.6662184237, Lv = 2.50084e6, EPS = 0.6219569100577033, KAPPA = Rd / Cpd, T0 = 273.15;
const U = (reason) => ({ available: false, reason });
const r1 = (x) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 10) / 10);
const r0 = (x) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x) + 0);

// ---- Thermodynamics (°C / hPa in, K inside).
const es = (tc) => 6.112 * Math.exp(17.67 * tc / (tc + 243.5));
const mixr = (e, p) => EPS * e / (p - e);
const dewFromE = (e) => { const a = Math.log(e / 6.112); return 243.5 * a / (17.67 - a); };
const virtK = (tc, w) => (tc + T0) * (w + EPS) / (EPS * (1 + w));
export function thetaE(p, tc, tdc) {             // Bolton (1980) eq. 39, as MetPy equivalent_potential_temperature
  const t = tc + T0, td = tdc + T0, e = es(tdc), r = mixr(e, p);
  const tl = 56 + 1 / (1 / (td - 56) + Math.log(t / td) / 800);
  const thl = t * Math.pow(1000 / (p - e), KAPPA) * Math.pow(t / tl, 0.28 * r);
  return thl * Math.exp((3036 / tl - 1.78) * r * (1 + 0.448 * r));
}
/** Moist (pseudo-)adiabat from (p0, t0 °C) to p1, MetPy's equation, RK4 in ln p. */
export function moistLapse(p0, t0, p1, steps = 200) {
  const f = (p, t) => { const rs = mixr(es(t - T0), p); return (Rd * t + Lv * rs) / (Cpd + Lv * Lv * rs * EPS / (Rd * t * t)); }; // dT/dlnp
  let t = t0 + T0, x = Math.log(p0); const h = (Math.log(p1) - x) / steps;
  for (let k = 0; k < steps; k++) {
    const p = Math.exp(x), k1 = f(p, t), k2 = f(Math.exp(x + h / 2), t + h / 2 * k1), k3 = f(Math.exp(x + h / 2), t + h / 2 * k2), k4 = f(Math.exp(x + h), t + h * k3);
    t += h / 6 * (k1 + 2 * k2 + 2 * k3 + k4); x += h;
  }
  return t - T0;
}
/** LCL by MetPy's fixed-point iteration (constant mixing ratio, dry adiabat). */
export function lcl(p, tc, tdc) {
  const w = mixr(es(tdc), p); let pl = p;
  for (let k = 0; k < 50; k++) { const e = w * pl / (EPS + w), tl = dewFromE(e); const n = p * Math.pow((tl + T0) / (tc + T0), 1 / KAPPA); if (Math.abs(n - pl) < 1e-5) { pl = n; break; } pl = n; }
  return { p: pl, t: dewFromE(w * pl / (EPS + w)) };
}
/** Wet-bulb temperature by Normand's construction (as MetPy wet_bulb_temperature). */
export function wetBulbNormand(p, tc, tdc) { const l = lcl(p, tc, tdc); return moistLapse(l.p, l.t, p); }

// ---- Profile points (ground up) from one Open-Meteo time step, using the existing inventory (below-ground excluded).
const vec = (ws, wd) => { const r = wd * Math.PI / 180; return { u: -ws * Math.sin(r), v: -ws * Math.cos(r) }; };   // km/h
export function profilePoints(h, i, { elevation, levels }) {
  const inv = inventory(h, i, { elevation, levels });
  const pts = [];
  if (inv.t2 !== null && inv.td2 !== null && inv.ps !== null) pts.push({ p: inv.ps, z: elevation + 2, t: inv.t2, td: inv.td2, src: '2 m' });
  for (const l of inv.above) if (l.z !== null) pts.push({ p: l.p, z: l.z, t: l.t, td: l.td, src: `${l.p} hPa`, ws: l.ws, wd: l.wd, ...(l.td_src ? { td_src: l.td_src } : {}) });
  pts.sort((a, b) => b.p - a.p);
  const wpts = [];
  if (inv.ws10 !== null && inv.wd10 !== null) wpts.push({ z: elevation + 10, ...vec(inv.ws10, inv.wd10), src: '10 m' });
  for (const l of inv.above) if (l.z !== null && l.ws !== null && l.wd !== null) wpts.push({ z: l.z, p: l.p, ...vec(l.ws, l.wd), src: `${l.p} hPa` });
  wpts.sort((a, b) => a.z - b.z);
  return { inv, pts, wpts };
}

// ---- Provenance: every calculated value names its direct inputs, provider-derived inputs and interpolations.
function provenance(points, { interpolated = [], fields = 'T, Td' } = {}) {
  return { direct: points.map(x => `${x.src} ${fields}`), provider_derived: [...new Set(points.filter(x => x.td !== undefined && x.src !== '2 m' && !x.td_src).map(() => 'level dew point derived by Open-Meteo from relative humidity'))],
    dwie_derived: [...new Set(points.filter(x => x.td_src).map(x => `${x.src} dew point from temperature and relative humidity`))], interpolated, calculated_by: ATMOS_VERSION };
}

// ---- Stage E: downdraft CAPE (J/kg), MetPy method on the profile's own levels. Environmental evidence only.
export const DCAPE_NOTE = 'Environmental downdraft potential of this model profile. Not a forecast of damaging wind or of any wind speed; it says nothing about whether storms form.';
export function dcape(pts) {
  const withTd = pts.filter(x => x.td !== null && x.td !== undefined);
  if (withTd.length < 3) return U('needs temperature and humidity at the surface and at least two levels above it');
  const ps = withTd[0].p, top = ps - 400;
  const layer = withTd.filter(x => x.p >= top);
  if (layer.length < 2) return U('no humidity level within 400 hPa of the surface');
  let start = layer[0], te = Infinity;
  for (const x of layer) { const v = thetaE(x.p, x.t, x.td); if (v < te) { te = v; start = x; } }
  const down = withTd.filter(x => x.p >= start.p);            // start level down to the surface, sounding levels only
  if (down.length < 2 || start === withTd[0]) return { available: true, j_per_kg: 0, start_hpa: r0(start.p), note: 'minimum θe at the surface: no descent', method: 'MetPy downdraft_cape', interpretation: DCAPE_NOTE, provenance: provenance(down) };
  const tw = wetBulbNormand(start.p, start.t, start.td);
  const rows = down.map(x => { const tp = moistLapse(start.p, tw, x.p); return { p: x.p, tvEnv: virtK(x.t, mixr(es(x.td), x.p)), tvPar: virtK(tp, mixr(es(tp), x.p)) }; });
  rows.sort((a, b) => b.p - a.p);                              // surface first, pressure decreasing (as MetPy integrates)
  let s = 0;
  for (let k = 0; k < rows.length - 1; k++) {
    const a = rows[k], b = rows[k + 1];
    s += ((a.tvEnv - a.tvPar) + (b.tvEnv - b.tvPar)) / 2 * (Math.log(b.p) - Math.log(a.p));
  }
  return { available: true, j_per_kg: r0(-Rd * s), start_hpa: r0(start.p), start_wet_bulb_c: r1(tw), levels_used: rows.length,
    method: 'MetPy downdraft_cape: min θe in lowest 400 hPa, Normand wet bulb, moist descent on the profile levels', coarse: rows.length < 4,
    interpretation: DCAPE_NOTE, provenance: provenance(down) };
}

// ---- Stage D: hodograph, storm-motion assumptions, storm-relative helicity (Southern Hemisphere convention stated).
const ms = (kmh) => kmh / 3.6;
function windAtZ(wpts, z) {
  for (let k = 0; k < wpts.length - 1; k++) { const a = wpts[k], b = wpts[k + 1]; if (z >= a.z && z <= b.z) { const f = (z - a.z) / (b.z - a.z || 1); return { u: a.u + f * (b.u - a.u), v: a.v + f * (b.v - a.v), between: [a.src, b.src] }; } }
  return null;
}
export function hodograph(wpts, elevation, maxAgl = 10000) {
  if (wpts.length < 2) return U('fewer than two wind levels above ground');
  return { available: true, units: 'm/s, height above ground (m)', points: wpts.filter(w => w.z - elevation <= maxAgl).map(w => ({ z_agl_m: r0(w.z - elevation), u: r1(ms(w.u)), v: r1(ms(w.v)), src: w.src })),
    provenance: { direct: wpts.map(w => `${w.src} wind`), interpolated: [], calculated_by: ATMOS_VERSION } };
}
/** Storm-motion options. Each is either ASSUMED (a method applied to the model winds) or OBSERVED (supplied from outside,
 *  e.g. a radar track, with its source). None of them is a forecast storm motion. */
export const MOTION_KINDS = {
  bunkers_left: { kind: 'assumed', label: 'Assumed left-moving supercell (Bunkers)', note: 'Left movers rotate cyclonically in the Southern Hemisphere; this is the conventional assumption here, not a prediction that supercells will occur.' },
  bunkers_right: { kind: 'assumed', label: 'Assumed right-moving supercell (Bunkers)', note: 'Right movers rotate anticyclonically in the Southern Hemisphere.' },
  mean_wind_0_6km: { kind: 'assumed', label: 'Assumed motion with the 0–6 km mean wind (non-supercell)', note: 'Ordinary cells roughly follow the mean wind; an assumption, not an observation.' },
  observed: { kind: 'observed', label: 'Observed storm motion', note: 'Only when an observed motion is supplied with its source and time.' },
  other: { kind: 'assumed', label: 'Other stated motion', note: 'A motion supplied with its own stated basis.' },
};
const vecFrom = (kmh, fromDeg) => { const d = fromDeg * Math.PI / 180; return { u: -kmh * Math.sin(d), v: -kmh * Math.cos(d) }; };
export function stormMotions(wpts, elevation, { observed = null, other = null } = {}) {
  const b = bunkers(wpts, elevation), out = {};
  const mk = (key, sd, extra = {}) => ({ available: true, assumption: key, ...MOTION_KINDS[key], kmh: r1(sd.kmh), from_deg: r0(sd.from_deg), ...vecFrom(sd.kmh, sd.from_deg), ...extra });
  if (b.available) {
    out.bunkers_left = mk('bunkers_left', b.left_mover, { method: b.method });
    out.bunkers_right = mk('bunkers_right', b.right_mover, { method: b.method });
    out.mean_wind_0_6km = mk('mean_wind_0_6km', b.mean_wind_0_6km, { method: '0–6 km mean wind (linear in height)' });
  } else for (const k of ['bunkers_left', 'bunkers_right', 'mean_wind_0_6km']) out[k] = { ...U(b.reason), assumption: k, ...MOTION_KINDS[k] };
  out.observed = observed && Number.isFinite(observed.kmh) && Number.isFinite(observed.from_deg) && observed.source && observed.observed_utc
    ? mk('observed', observed, { source: observed.source, observed_utc: observed.observed_utc }) : { ...U('no observed storm motion supplied (needs source and time)'), assumption: 'observed', ...MOTION_KINDS.observed };
  if (other && Number.isFinite(other.kmh) && Number.isFinite(other.from_deg) && other.basis) out.other = mk('other', other, { basis: other.basis });
  return out;
}
export const SRH_NOTE = 'Environmental storm-relative helicity for the stated storm motion. It is not a forecast that storms will form or rotate, and it changes with the assumed motion.';
/** SRH over 10 m..depth m AGL (m²/s²), MetPy formula; negative = cyclonic in the Southern Hemisphere. Needs >= minInside winds inside the layer. */
export function srh(wpts, elevation, depth, motion, { minInside = 3 } = {}) {
  if (!motion?.available) return U(`storm motion unavailable (${motion?.reason || 'no motion'})`);
  const bot = elevation + 10, topZ = elevation + depth;
  if (!wpts.length || wpts[wpts.length - 1].z < topZ) return U(`winds do not reach ${depth} m above ground`);
  const inside = wpts.filter(w => w.z > bot && w.z < topZ);
  if (inside.length < 1) return U(`no wind level between 10 m and ${depth} m above ground`);
  if (inside.length < minInside) return U(`only ${inside.length} wind level(s) between 10 m and ${depth} m above ground: too coarse for helicity (needs ${minInside})`);
  const wb = windAtZ(wpts, bot), wt = windAtZ(wpts, topZ);
  const lay = [{ z: bot, ...wb }, ...inside, { z: topZ, ...wt }].map(w => ({ u: ms(w.u - motion.u), v: ms(w.v - motion.v) }));
  let pos = 0, neg = 0;
  for (let k = 0; k < lay.length - 1; k++) { const x = lay[k + 1].u * lay[k].v - lay[k].u * lay[k + 1].v; if (x > 0) pos += x; else neg += x; }
  const interp = [];
  if (!(wpts[0].src === '10 m' && wpts[0].z === bot)) interp.push({ at_agl_m: 10, between: wb.between, method: 'linear in height' });
  interp.push({ at_agl_m: depth, between: wt.between, method: 'linear in height' });
  return { available: true, m2_s2: r0(pos + neg), positive: r0(pos), negative: r0(neg), depth_m: depth, levels_inside: inside.length,
    storm_motion: { assumption: motion.assumption, kind: motion.kind, label: motion.label, from_deg: motion.from_deg, kmh: motion.kmh, ...(motion.source ? { source: motion.source } : {}) },
    method: 'MetPy storm_relative_helicity (linear in height); negative values are cyclonic in the Southern Hemisphere', interpretation: SRH_NOTE,
    provenance: { direct: ['10 m wind', ...inside.map(w => `${w.src} wind`)], interpolated: interp, calculated_by: ATMOS_VERSION } };
}
function srhByMotion(wpts, elevation, depth, motions) {
  const by = {}; for (const [k, m] of Object.entries(motions)) by[k] = srh(wpts, elevation, depth, m);
  return { depth_m: depth, by_motion: by, interpretation: SRH_NOTE };
}

// ---- Stage E: subcloud dryness (below the LCL), descriptive only.
export function subcloudDryness(pts) {
  const s = pts[0];
  if (!s || s.src !== '2 m' || s.td === null) return U('no surface temperature, dew point and pressure');
  const l = lcl(s.p, s.t, s.td);
  const below = pts.filter(x => x.p >= l.p && x.td !== null && x.td !== undefined);
  let between = null;
  const zl = (() => { for (let k = 0; k < pts.length - 1; k++) { const a = pts[k], b = pts[k + 1]; if (l.p <= a.p && l.p >= b.p) { between = [a.src, b.src]; const f = Math.log(a.p / l.p) / Math.log(a.p / b.p); return a.z + f * (b.z - a.z); } } return null; })();
  const dd = below.map(x => x.t - x.td);
  return { available: true, lcl_hpa: r0(l.p), lcl_agl_m: zl === null ? null : r0(zl - (s.z - 2)), surface_depression_c: r1(s.t - s.td),
    mean_depression_below_lcl_c: r1(dd.reduce((a, b) => a + b, 0) / dd.length), levels_below_lcl: below.length,
    surface_wet_bulb_depression_c: r1(s.t - wetBulbNormand(s.p, s.t, s.td)),
    method: 'LCL by MetPy iteration; dew-point depression at the surface and levels below the LCL; no threshold applied',
    provenance: provenance(below, { interpolated: between ? [{ quantity: 'LCL height', between, method: 'linear in ln p' }] : [] }) };
}

// ---- Stage F: height tendency within one model run, and upper-level wind maxima.
export function heightTendency(h, times, i, { level = 500, hours = [12, 24], native = null } = {}) {
  const key = `geopotential_height_${level}hPa`, z = h[key];
  if (!z || z[i] === null || z[i] === undefined) return U(`${level} hPa height not supplied`);
  const t0 = Date.parse(times[i].length === 16 ? times[i] + 'Z' : times[i]);
  const out = { available: true, level_hpa: level, z_m: r0(z[i]), method: 'difference within the same run at native steps only', changes: {},
    provenance: { direct: [`${level} hPa geopotential height`], interpolated: [], calculated_by: ATMOS_VERSION } };
  for (const hr of hours) {
    const j = times.findIndex(t => Date.parse(t.length === 16 ? t + 'Z' : t) === t0 - hr * 3600e3);
    if (j < 0 || z[j] === null) { out.changes[`${hr}h`] = U(`no value ${hr} h earlier in this run`); continue; }
    if (native && (!native[i] || !native[j])) { out.changes[`${hr}h`] = U('one end is an interpolated step'); continue; }
    out.changes[`${hr}h`] = { m: r0(z[i] - z[j]) };
  }
  return out;
}
export function upperWinds(inv) {
  const up = inv.above.filter(l => [400, 300, 250, 200].includes(l.p) && l.ws !== null);
  if (!up.length) return U('no 400–200 hPa winds supplied');
  const max = up.reduce((a, b) => (b.ws > a.ws ? b : a));
  return { available: true, max: { level_hpa: max.p, kmh: r0(max.ws), from_deg: r0(max.wd) }, levels: up.map(l => ({ level_hpa: l.p, kmh: r0(l.ws), from_deg: r0(l.wd) })),
    note: 'upper-level wind maxima only; divergence needs gridded fields (dwie/spatial.js) and is not derived at a point',
    provenance: { direct: up.map(l => `${l.p} hPa wind`), interpolated: [], calculated_by: ATMOS_VERSION } };
}

/** All stage D–F additions for one time step; existing diagnostics (shear, lapse rates, freezing level, wet-bulb zero,
 *  hail growth zone, parcels) stay in dwie/diagnostics.js and are not recomputed here. No hail sizes, wind speeds,
 *  tracks or arrival times are produced. */
export function atmosDiagnostics(h, i, { elevation, levels, times = null, native = null, observedMotion = null }) {
  const { inv, pts, wpts } = profilePoints(h, i, { elevation, levels });
  const motions = stormMotions(wpts, elevation, { observed: observedMotion });
  return { version: ATMOS_VERSION, experimental: true, elevation_m: elevation,
    levels_above_ground: inv.above.map(l => l.p), levels_below_ground: inv.below_ground,
    dcape: dcape(pts), subcloud: subcloudDryness(pts), hodograph: hodograph(wpts, elevation), storm_motion: motions,
    srh_0_1km: srhByMotion(wpts, elevation, 1000, motions), srh_0_3km: srhByMotion(wpts, elevation, 3000, motions),
    height_tendency_500: times ? heightTendency(h, times, i, { native }) : U('times not supplied'), upper_winds: upperWinds(inv) };
}

// ---- Stage C (observations): coast–hinterland contrast. Descriptive; never a boundary position.
/** stations: [{name, setting:'coastal'|'hinterland'|…, distance_km, wind_from_deg, wind_kmh, t, td, observed_utc}] */
export function coastHinterland(stations, { onshore = [30, 150], maxAgeMin = 90, nowMs = Date.now() } = {}) {
  const fresh = stations.filter(s => s.observed_utc && (nowMs - Date.parse(s.observed_utc)) / 60000 <= maxAgeMin && Number.isFinite(s.t));
  const coast = fresh.filter(s => s.setting === 'coastal'), inland = fresh.filter(s => s.setting === 'hinterland' || s.setting === 'inland');
  if (!coast.length || !inland.length) return U('needs at least one current coastal and one current hinterland station');
  const on = (s) => Number.isFinite(s.wind_from_deg) && s.wind_kmh >= 5 && s.wind_from_deg >= onshore[0] && s.wind_from_deg <= onshore[1];
  const mean = (a, k) => { const v = a.map(s => s[k]).filter(Number.isFinite); return v.length ? v.reduce((x, y) => x + y, 0) / v.length : null; };
  const dT = mean(inland, 't') - mean(coast, 't'), dTd = mean(coast, 'td') !== null && mean(inland, 'td') !== null ? mean(coast, 'td') - mean(inland, 'td') : null;
  const consistent = coast.some(on) && !inland.some(on) && dT > 0;
  return { available: true, coastal: coast.map(s => ({ name: s.name, onshore: on(s), wind_from_deg: s.wind_from_deg, wind_kmh: s.wind_kmh, t: s.t, td: s.td })),
    hinterland: inland.map(s => ({ name: s.name, onshore: on(s), wind_from_deg: s.wind_from_deg, wind_kmh: s.wind_kmh, t: s.t, td: s.td })),
    inland_minus_coast_t_c: r1(dT), coast_minus_inland_td_c: r1(dTd),
    statement: consistent ? 'Onshore wind at the coast but not inland, with a warmer interior: consistent with a sea-breeze boundary somewhere between these stations. Its position is not determined from these observations.'
      : 'No coast–hinterland pattern consistent with a sea-breeze boundary in these observations.',
    rule: 'Descriptive evidence from sparse stations: never a boundary position, never storm initiation by itself.' };
}
