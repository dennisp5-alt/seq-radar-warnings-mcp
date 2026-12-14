// DWIE profile diagnostics (Phase 2A). Uses the existing MetPy-validated parcel code UNCHANGED (candidate/parcel.js,
// candidate/v2/profile.js, candidate/v3/initiation.js: pure functions, no I/O, no production state) and adds
// availability bookkeeping around it.
//
// Rules (owner, 14 Dec 2026):
// - A diagnostic is computed only when the variables and vertical coverage it needs are present; otherwise it is
//   reported 'unavailable' with the reason. Nothing is invented.
// - No surface dew point is ever replaced by a pressure-level humidity. Without 2 m temperature AND 2 m dew point,
//   every surface-based diagnostic (SB and ML parcels, their CIN, LCL, LFC, EL, 0-3 km lapse rate, surface moisture
//   depth, surface-to-top precipitable water) is unavailable; only level-based diagnostics are offered, labelled.
// - Pressure levels at or below the ground (by pressure or geopotential height) are excluded; heights are reported
//   both above ground level (AGL) and above mean sea level (MSL).
// - Profile categories are kept apart: 'model' (original model profile), 'observed' (a genuine sounding) and
//   'obs_adjusted' (experimental: a model profile with station surface values; never mixed with the original).
import { buildProfileV2, parcelsV2, hailGrowthZone, precipitableWaterV2, effectiveShear } from '../candidate/v2/profile.js';
import { mixedLayerMetpy, stableLayers, entrainingCape } from '../candidate/v3/initiation.js';
import { mixingRatio } from '../candidate/parcel.js';

export const DIAG_VERSION = 'dwie-diag-1';
export const CATEGORIES = Object.freeze(['model', 'observed', 'obs_adjusted']);
const r1 = (x) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 10) / 10);
const U = (reason) => ({ available: false, reason });

/** Which time steps are genuine model output: with native steps of `stepH` hours, only multiples are. */
export function nativeFlags(times, stepH) {
  return times.map(t => { const h = new Date(t.length === 16 ? t + 'Z' : t).getUTCHours(); return stepH <= 1 || h % stepH === 0; });
}

// Wet-bulb temperature (°C) by the psychrometric equation, solved by bisection (Normand's construction equivalent).
export function wetBulb(p, t, td) {
  if (![p, t, td].every(Number.isFinite)) return null;
  const es = (x) => 6.112 * Math.exp(17.67 * x / (x + 243.5));
  const e = es(Math.min(td, t));
  let lo = Math.min(td, t) - 1, hi = t;
  for (let k = 0; k < 60; k++) {
    const m = (lo + hi) / 2, f = es(m) - 0.00066 * (1 + 0.00115 * m) * p * (t - m) - e;
    if (f > 0) hi = m; else lo = m;
  }
  return (lo + hi) / 2;
}

const rh = (t, td) => (Number.isFinite(t) && Number.isFinite(td) ? 100 * Math.exp(17.67 * td / (td + 243.5) - 17.67 * t / (t + 243.5)) : null);
const vec = (ws, wd) => { const r = wd * Math.PI / 180; return { u: -ws * Math.sin(r), v: -ws * Math.cos(r) }; };
const speedDir = ({ u, v }) => ({ kmh: r1(Math.hypot(u, v)), from_deg: Math.round((Math.atan2(-u, -v) * 180 / Math.PI + 360) % 360) });

/** Collect what one time step supplies: surface values and the above-ground pressure levels. */
export function inventory(h, i, { elevation, levels }) {
  const g = (k) => { const v = h[k]?.[i]; return v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v); };
  const lv = levels.map(p => ({ p, t: g(`temperature_${p}hPa`), td: g(`dew_point_${p}hPa`), rh: g(`relative_humidity_${p}hPa`), z: g(`geopotential_height_${p}hPa`), ws: g(`wind_speed_${p}hPa`), wd: g(`wind_direction_${p}hPa`) }));
  const supplied = lv.filter(l => l.t !== null);
  const ps = g('surface_pressure');
  const below = supplied.filter(l => (ps !== null && l.p >= ps) || (l.z !== null && l.z <= elevation)).map(l => l.p);
  const above = supplied.filter(l => !below.includes(l.p));
  // A level dew point is derived (as Open-Meteo does) from the level's own temperature and humidity: legitimate.
  for (const l of above) if (l.td === null && l.rh !== null && l.rh > 0) { const a = Math.log(l.rh / 100) + 17.67 * l.t / (l.t + 243.5); l.td = 243.5 * a / (17.67 - a); l.td_src = 'from level RH'; }
  return { t2: g('temperature_2m'), td2: g('dew_point_2m'), ps, ws10: g('wind_speed_10m'), wd10: g('wind_direction_10m'), elevation, supplied: supplied.map(l => l.p), below_ground: below, above };
}

function heightOfIsotherm(points, key, target) {
  for (let k = 0; k < points.length - 1; k++) {
    const a = points[k], b = points[k + 1];
    if (a[key] === null || b[key] === null) continue;
    if ((a[key] - target) * (b[key] - target) <= 0 && a[key] !== b[key]) return a.z + (b.z - a.z) * (a[key] - target) / (a[key] - b[key]);
  }
  return null;
}

function windAt(points, z) {
  const L = points.filter(p => p.u !== undefined && p.u !== null);
  for (let k = 0; k < L.length - 1; k++) { const a = L[k], b = L[k + 1]; if (z >= a.z && z <= b.z) { const f = (z - a.z) / (b.z - a.z || 1); return { u: a.u + (b.u - a.u) * f, v: a.v + (b.v - a.v) * f }; } }
  return null;
}
function meanWind(points, z0, z1, n = 12) {
  let su = 0, sv = 0, c = 0;
  for (let k = 0; k <= n; k++) { const w = windAt(points, z0 + (z1 - z0) * k / n); if (!w) return null; su += w.u; sv += w.v; c++; }
  return { u: su / c, v: sv / c };
}

/**
 * Bunkers storm motion, Southern Hemisphere convention: the LEFT mover (deviation to the left of the 0-6 km shear)
 * is the cyclonic, usually favoured supercell south of the equator; both are reported, left first.
 */
export function bunkers(points, elev) {
  const b = elev + 10;   // the lowest wind is at 10 m
  const mean = meanWind(points, b, elev + 6000), lo = meanWind(points, b, elev + 500), hi = meanWind(points, elev + 5500, elev + 6000);
  if (!mean || !lo || !hi) return U('winds do not cover 0-6 km above ground');
  const sh = { u: hi.u - lo.u, v: hi.v - lo.v }, mag = Math.hypot(sh.u, sh.v);
  if (mag < 1e-6) return U('no shear');
  const D = 7.5 * 3.6; // 7.5 m/s in km/h
  const right = { u: mean.u + D * sh.v / mag, v: mean.v - D * sh.u / mag };
  const left = { u: mean.u - D * sh.v / mag, v: mean.v + D * sh.u / mag };
  return { available: true, hemisphere: 'south', favoured: 'left', left_mover: speedDir(left), right_mover: speedDir(right), mean_wind_0_6km: speedDir(mean), method: 'Bunkers et al. (2000) ID method; SH: left mover cyclonic' };
}

/** Corfidi vectors: upwind = cloud-layer mean wind (850-300 hPa) minus the low-level jet (850 hPa); downwind = mean + upwind. */
export function corfidi(levelWinds) {
  const at = (p) => levelWinds.find(l => l.p === p);
  const cl = [850, 700, 500, 300].map(at);
  if (cl.some(x => !x)) return U('needs winds at 850, 700, 500 and 300 hPa above ground');
  const mean = { u: cl.reduce((s, x) => s + x.u, 0) / 4, v: cl.reduce((s, x) => s + x.v, 0) / 4 }, llj = at(850);
  const up = { u: mean.u - llj.u, v: mean.v - llj.v }, down = { u: mean.u + up.u, v: mean.v + up.v };
  return { available: true, upwind: speedDir(up), downwind: speedDir(down), cloud_layer_mean: speedDir(mean), llj_850: speedDir(llj), method: 'Corfidi (2003), 850-300 hPa mean, 850 hPa as low-level jet proxy' };
}

/**
 * All diagnostics for one time step. Returns {category, availability, diagnostics} with every item either a value
 * or {available:false, reason}.
 */
export function profileDiagnostics(h, i, { elevation, levels, category = 'model', source, valid_utc, native = true }) {
  if (!CATEGORIES.includes(category)) throw new Error(`unknown profile category ${category}`);
  const inv = inventory(h, i, { elevation, levels });
  const surface = inv.t2 !== null && inv.td2 !== null;
  const out = { version: DIAG_VERSION, category, source, valid_utc, native_step: native, elevation_m: elevation,
    inputs: { t2: inv.t2 !== null, td2: inv.td2 !== null, surface_pressure: inv.ps !== null, wind_10m: inv.ws10 !== null,
      levels_supplied: inv.supplied, levels_below_ground: inv.below_ground, levels_above_ground: inv.above.map(l => l.p),
      levels_with_humidity: inv.above.filter(l => l.td !== null).map(l => l.p) }, d: {} };
  const d = out.d;
  if (!native) out.warning = 'interpolated time step: not genuine model output';

  // Points from the ground up (heights MSL), for lapse rates, freezing levels, wet-bulb zero and winds.
  const pts = [];
  if (inv.t2 !== null) pts.push({ p: inv.ps, z: elevation + 2, t: inv.t2, td: inv.td2, tw: inv.ps !== null && inv.td2 !== null ? wetBulb(inv.ps, inv.t2, inv.td2) : null, src: '2 m' });
  for (const l of inv.above) if (l.z !== null) pts.push({ p: l.p, z: l.z, t: l.t, td: l.td, tw: l.td !== null ? wetBulb(l.p, l.t, l.td) : null, src: `${l.p} hPa` });
  const wpts = [];
  if (inv.ws10 !== null && inv.wd10 !== null) wpts.push({ z: elevation + 10, ...vec(inv.ws10, inv.wd10) });
  for (const l of inv.above) if (l.z !== null && l.ws !== null && l.wd !== null) wpts.push({ z: l.z, p: l.p, ...vec(l.ws, l.wd) });

  // --- Parcels.
  if (surface) {
    const prof = buildProfileV2(h, i, elevation, { levels });
    if (!prof.ok) { for (const k of ['sb', 'ml', 'mu']) d[k] = U(prof.reason); }
    else {
      const pc = parcelsV2(prof);
      const P = pc.parcels;
      const pick = (x, label) => x ? { available: true, label, cape: r1(x.cape_jkg), cin: r1(x.cin_jkg), lcl_hpa: r1(x.lcl_hpa), lfc_hpa: r1(x.lfc_hpa), el_hpa: r1(x.el_hpa),
        lfc_agl_m: x.lfc_agl_m, el_agl_m: x.el_agl_m, start_hpa: x.start_hpa, truncated: x.truncated } : U('parcel could not be lifted');
      d.sb = pick(P.sb, 'surface-based (2 m)');
      const ml = mixedLayerMetpy(prof);
      d.ml = ml ? { available: true, label: '100 hPa mixed layer (MetPy method)', cape: r1(ml.cape_jkg), cin: r1(ml.cin_jkg), lcl_hpa: r1(ml.lcl_hpa), lfc_hpa: r1(ml.lfc_hpa), el_hpa: r1(ml.el_hpa), truncated: ml.truncated } : U('profile does not span 100 hPa above the surface');
      d.mu = pick(P.mu, 'most unstable (lowest 300 hPa)');
      let ent = null; try { ent = entrainingCape(prof, 0); } catch { ent = null; }
      d.entraining_cape = ent ? { available: true, value: r1(ent.entraining_jkg ?? ent.cape_jkg ?? null), detail: ent } : U('entrainment calculation failed');
      const pw = precipitableWaterV2(prof);
      d.precipitable_water = pw ? { available: true, mm: pw.mm, to_300_mm: pw.to_300_mm, top_hpa: pw.top_hpa, complete_column: pw.complete_column, from: '2 m' } : U('fewer than three levels with humidity');
      d.hail_growth_zone = hailGrowthZone(pc);
      d.effective_shear = effectiveShear(prof, pc);
      let st = []; try { st = stableLayers(prof); } catch { st = []; }
      const surfaceStable = st.some(s => s.base_agl_m < 300);
      const elevatedStart = P.mu && P.mu.start_hpa < prof.p_sfc_hpa - 50;
      d.elevated_instability = { available: true, elevated: Boolean(elevatedStart && (surfaceStable || (P.sb && P.sb.cin_jkg <= -50))),
        mu_start_hpa: P.mu?.start_hpa ?? null, surface_stable_layer: surfaceStable, sb_cin: r1(P.sb?.cin_jkg), mu_cape: r1(P.mu?.cape_jkg), mu_cin: r1(P.mu?.cin_jkg) };
      out.p_surface = { hpa: r1(prof.p_sfc_hpa), method: prof.p_sfc_method };
    }
  } else {
    const why = inv.t2 === null ? 'no 2 m temperature' : 'no 2 m dew point (not replaced by any level humidity)';
    for (const k of ['sb', 'ml']) d[k] = U(why);
    d.entraining_cape = U(why);
    d.elevated_instability = U(`${why}: surface stability unknown`);
    d.hail_growth_zone = U(why);
    d.effective_shear = U(why);
    // Most-unstable parcel among ABOVE-GROUND pressure levels only, clearly labelled.
    const L = inv.above.filter(l => l.td !== null && l.z !== null);
    if (L.length >= 3) {
      const t2 = L[0].t, td2 = L[0].td;
      const hh = { temperature_2m: [t2], dew_point_2m: [td2], surface_pressure: [L[0].p + 0.01] };
      for (const l of inv.above) { hh[`temperature_${l.p}hPa`] = [l.t]; hh[`dew_point_${l.p}hPa`] = [l.td]; hh[`geopotential_height_${l.p}hPa`] = [l.z]; }
      const prof = buildProfileV2(hh, 0, L[0].z, { levels: inv.above.map(l => l.p) });
      if (prof.ok) {
        const pc = parcelsV2(prof);
        const mu = pc.parcels?.mu;
        d.mu = mu ? { available: true, label: `most unstable among pressure levels from ${L[0].p} hPa (no surface data)`, levels_only: true, cape: r1(mu.cape_jkg), cin: r1(mu.cin_jkg),
          lcl_hpa: r1(mu.lcl_hpa), lfc_hpa: r1(mu.lfc_hpa), el_hpa: r1(mu.el_hpa), start_hpa: mu.start_hpa, truncated: mu.truncated } : U('parcel could not be lifted');
      } else d.mu = U(prof.reason);
      // Column water above the lowest level only: the layer below it is missing, so it is a lower bound.
      const pw = prof.ok ? precipitableWaterV2(prof) : null;
      d.precipitable_water = pw ? { available: true, mm: pw.mm, lower_bound: true, from: `${L[0].p} hPa`, top_hpa: pw.top_hpa, note: 'excludes the layer between the ground and the lowest level' } : U(why);
    } else { d.mu = U('fewer than three above-ground levels with humidity'); d.precipitable_water = U(why); }
  }

  // --- Lapse rates (°C/km), each only where both ends exist.
  const at = (p) => inv.above.find(l => l.p === p && l.z !== null);
  const lapse = (a, b) => (a && b ? r1(-(b.t - a.t) / ((b.z - a.z) / 1000)) : null);
  d.lapse_850_500 = at(850) && at(500) ? { available: true, c_per_km: lapse(at(850), at(500)) } : U('850 or 500 hPa missing or below ground');
  d.lapse_700_500 = at(700) && at(500) ? { available: true, c_per_km: lapse(at(700), at(500)) } : U('700 or 500 hPa missing');
  if (inv.t2 !== null && pts.length >= 2) {
    const t3 = (() => { for (let k = 0; k < pts.length - 1; k++) { const a = pts[k], b = pts[k + 1], z = elevation + 3000; if (z >= a.z && z <= b.z) return a.t + (b.t - a.t) * (z - a.z) / (b.z - a.z); } return null; })();
    d.lapse_0_3km = t3 !== null ? { available: true, c_per_km: r1((inv.t2 - t3) / 3) } : U('profile does not reach 3 km above ground');
  } else d.lapse_0_3km = U('no 2 m temperature');

  // --- Moisture depth: from the bottom of the profile, the contiguous layer with RH >= 70%.
  const mpts = pts.filter(p => p.td !== null);
  if (mpts.length >= 2 && (surface || inv.td2 === null)) {
    let top = null;
    for (const p of mpts) { if (rh(p.t, p.td) >= 70) top = p.z; else break; }
    d.moisture_depth = { available: true, from: surface ? 'ground (2 m)' : `${mpts[0].src} (no surface humidity)`, depth_m: top === null ? 0 : Math.round(top - mpts[0].z), top_msl_m: top === null ? null : Math.round(top), threshold: 'RH >= 70%' };
  } else d.moisture_depth = U('fewer than two levels with humidity');

  // --- Freezing level and wet-bulb zero (MSL and AGL).
  const fz = heightOfIsotherm(pts, 't', 0);
  d.freezing_level = fz !== null ? { available: true, msl_m: Math.round(fz), agl_m: Math.round(fz - elevation) } : U('0 °C not crossed within the levels');
  const tw0 = heightOfIsotherm(pts.filter(p => p.tw !== null), 'tw', 0);
  d.wet_bulb_zero = tw0 !== null ? { available: true, msl_m: Math.round(tw0), agl_m: Math.round(tw0 - elevation) } : U(pts.some(p => p.tw !== null) ? 'wet-bulb 0 °C not crossed' : 'no humidity');

  // --- Shear and storm motion.
  const shear = (z) => { const a = windAt(wpts, elevation + 10), b = windAt(wpts, elevation + z); return a && b ? { available: true, kmh: r1(Math.hypot(b.u - a.u, b.v - a.v)) } : U(`winds do not cover 0-${z / 1000} km above ground`); };
  d.shear_0_1km = shear(1000); d.shear_0_3km = shear(3000); d.shear_0_6km = shear(6000);
  d.bunkers = bunkers(wpts, elevation);
  d.corfidi = corfidi(wpts.filter(w => w.p).map(w => ({ p: w.p, u: w.u, v: w.v })));
  d.llj_850 = at(850) && at(850).ws !== null ? { available: true, ...speedDir(vec(at(850).ws, at(850).wd)) } : U('850 hPa wind missing or below ground');
  return out;
}

/**
 * Experimental observation-adjusted profile: the model's step with the station's 2 m temperature, dew point and
 * pressure substituted. Allowed only when the observation is at or before the issuance cut-off, within maxDistanceKm,
 * and the forecast step is within maxLeadH of the observation (present observations are not pushed onto distant hours).
 * Returns a NEW hourly object; the original is untouched.
 */
export function adjustWithObservation(h, i, obs, { cutoffUtc, validUtc, distanceKm, maxDistanceKm = 25, maxLeadH = 3 }) {
  const t = Date.parse(obs.time_utc), v = Date.parse(validUtc);
  if (!(t <= Date.parse(cutoffUtc))) return { ok: false, reason: 'observation after the cut-off' };
  if (!(distanceKm <= maxDistanceKm)) return { ok: false, reason: `station ${distanceKm} km away (limit ${maxDistanceKm})` };
  if (Math.abs(v - t) > maxLeadH * 3600e3) return { ok: false, reason: `forecast step ${Math.round((v - t) / 3600e3)} h from the observation (limit ${maxLeadH} h)` };
  if (![obs.temperature_c, obs.dew_point_c].every(Number.isFinite)) return { ok: false, reason: 'observation incomplete' };
  const copy = Object.fromEntries(Object.entries(h).map(([k, a]) => [k, Array.isArray(a) ? a.slice() : a]));
  copy.temperature_2m[i] = obs.temperature_c; copy.dew_point_2m ??= h.temperature_2m.map(() => null); copy.dew_point_2m[i] = obs.dew_point_c;
  if (Number.isFinite(obs.station_pressure_hpa)) { copy.surface_pressure ??= h.temperature_2m.map(() => null); copy.surface_pressure[i] = obs.station_pressure_hpa; }
  return { ok: true, h: copy, category: 'obs_adjusted', applied: { t2: obs.temperature_c, td2: obs.dew_point_c, p: obs.station_pressure_hpa ?? null, obs_time_utc: obs.time_utc, distance_km: distanceKm } };
}

export { mixingRatio };
