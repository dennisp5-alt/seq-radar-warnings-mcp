// Phase 4B: experimental parcel diagnostics, built AROUND the validated library (candidate/parcel.js, v2/profile.js,
// v3/initiation.js), which is not modified. Method blml-1 (frozen before Phase 7; see FROZEN below):
//   - boundary-layer depth diagnosed from the profile by the parcel method: the first level above the surface where
//     virtual potential temperature exceeds the surface value + 0.5 K; or a model boundary-layer height (m) converted
//     to pressure on the same profile. Each is labelled; neither replaces the other.
//   - mixed-layer parcel over that depth: pressure-weighted mean θ and mixing ratio on the library's 5 hPa grid
//     (the same averaging as the library's 100 hPa mixed layer), lifted with the library's liftParcel.
//   - unavailable (never invented) when the layer is shallower than 25 hPa, deeper than 300 hPa, runs past the profile,
//     or the profile is missing.
//   - SB CAPE dew-point envelope: nominal, Td −1 °C, Td +1 °C (±2 °C development-only); Td never above T (clipped,
//     flagged). A sensitivity envelope, not a probability distribution or confidence interval.
import { liftParcel } from '../candidate/parcel.js';
import { buildProfileV2, parcelsV2, thetaE } from '../candidate/v2/profile.js';
import { entrainingCape } from '../candidate/v3/initiation.js';

const KAPPA = 0.2857, EPS = 0.622;
export const FROZEN = Object.freeze({ id: 'blml-1', theta_v_excess_k: 0.5, min_depth_hpa: 25, max_depth_hpa: 300, envelope_c: [-1, 1], dev_envelope_c: [-2, 2], frozen_utc: '2026-12-15T11:30Z' });

const tdFromR = (p, r) => { const e = r * p / (EPS + r); if (!(e > 0)) return null; const x = Math.log(e / 6.112); return 243.5 * x / (17.67 - x); };
function layerMean(G, pBottom, pTop, f) {   // identical to the library's private helper (trapezoid in pressure)
  let s = 0, w = 0;
  for (let j = 0; j < G.p.length - 1; j++) { const a = G.p[j], b = G.p[j + 1]; if (b >= pBottom || a <= pTop) continue;
    const hi = Math.min(a, pBottom), lo = Math.max(b, pTop); if (hi <= lo) continue; s += (f(j) + f(j + 1)) / 2 * (hi - lo); w += hi - lo; }
  return w ? s / w : null;
}
const zAt = (prof, p) => { const L = prof.levels; for (let k = 0; k < L.length - 1; k++) { const a = L[k], b = L[k + 1]; if (p <= a.p && p >= b.p && a.z !== null && b.z !== null) return a.z + (b.z - a.z) * Math.log(a.p / p) / Math.log(a.p / b.p); } return null; };
const pAtZ = (prof, z) => { const L = prof.levels; for (let k = 0; k < L.length - 1; k++) { const a = L[k], b = L[k + 1]; if (a.z !== null && b.z !== null && z >= a.z && z <= b.z) return a.p * Math.exp(-Math.log(a.p / b.p) * (z - a.z) / (b.z - a.z)); } return null; };

// The library builds its 5 hPa environment grid lazily inside liftParcel; build it the same way when absent.
const ensureGrid = (prof) => { if (prof?.ok && !prof._grid) { const s = prof.levels[0]; liftParcel(prof, s.p, s.t, s.td); } return prof?._grid; };

/** Boundary-layer top from the profile (parcel method on virtual potential temperature). */
export function diagnoseBoundaryLayer(prof) {
  if (!prof?.ok || !ensureGrid(prof)) return { status: 'unavailable', reason: 'no profile' };
  const G = prof._grid, thv = (j) => G.tv[j] * Math.pow(1000 / G.p[j], KAPPA);
  const t0 = thv(0) + FROZEN.theta_v_excess_k;
  for (let j = 1; j < G.p.length; j++) if (thv(j) > t0) return finish(prof, G.p[j], 'diagnosed: parcel method (θv excess 0.5 K)');
  return { status: 'unavailable', reason: 'no θv excess within the profile: boundary layer top not found', method: 'diagnosed' };
}
/** Model boundary-layer height (m above ground) expressed as a pressure depth on the same profile. */
export function modelBoundaryLayer(prof, blhM) {
  if (!Number.isFinite(blhM)) return { status: 'unavailable', reason: 'model boundary-layer height missing', method: 'model' };
  if (!ensureGrid(prof)) return { status: 'unavailable', reason: 'no profile', method: 'model' };
  const p = pAtZ(prof, prof.elevation_m + blhM);
  if (p === null) return { status: 'unavailable', reason: 'height beyond profile coverage (no extrapolation)', method: 'model' };
  return finish(prof, p, 'model boundary-layer height');
}
function finish(prof, pTop, method) {
  const depth = prof.p_sfc_hpa - pTop, z = zAt(prof, pTop);
  const base = { method, p_top_hpa: Math.round(pTop), depth_hpa: Math.round(depth), depth_m: z === null ? null : Math.round(z - prof.elevation_m) };
  if (depth < FROZEN.min_depth_hpa) return { ...base, status: 'unavailable', reason: `shallow or poorly resolved (${Math.round(depth)} hPa < ${FROZEN.min_depth_hpa})` };
  if (depth > FROZEN.max_depth_hpa) return { ...base, status: 'unavailable', reason: `implausibly deep (${Math.round(depth)} hPa)` };
  if (pTop < prof._grid.p.at(-1)) return { ...base, status: 'unavailable', reason: 'beyond profile coverage' };
  return { ...base, status: 'ok' };
}
/** Mixed-layer parcel over a given pressure depth (library lifting). */
export function mixedLayerParcel(prof, depthHpa, label) {
  const G = ensureGrid(prof), top = prof.p_sfc_hpa - depthHpa;
  if (!(G.p.at(-1) < top)) return { status: 'unavailable', reason: 'layer runs past the profile' };
  const th = layerMean(G, prof.p_sfc_hpa, top, j => (G.t[j] + 273.15) * Math.pow(1000 / G.p[j], KAPPA));
  const rm = layerMean(G, prof.p_sfc_hpa, top, j => G.r[j]);
  const sfc = prof.levels[0], T = th * Math.pow(sfc.p / 1000, KAPPA) - 273.15, td = tdFromR(sfc.p, rm);
  if (td === null) return { status: 'unavailable', reason: 'no moisture in the layer' };
  const { samples, ...r } = liftParcel(prof, sfc.p, T, Math.min(td, T));
  return { status: 'ok', label, depth_hpa: Math.round(depthHpa), start_t_c: Math.round(T * 10) / 10, start_td_c: Math.round(Math.min(td, T) * 10) / 10, ...r };
}

/** SB CAPE with a surface dew-point envelope, rebuilt through the library for each perturbation. */
export function sbEnvelope(h, i, elevation, { deltas = FROZEN.envelope_c, levels } = {}) {
  const run = (d) => {
    const h2 = { ...h, dew_point_2m: h.dew_point_2m.slice() }; let flag = null;
    const T = h.temperature_2m?.[i], td = h.dew_point_2m?.[i];
    if (!Number.isFinite(T) || !Number.isFinite(td)) return { delta_c: d, status: 'unavailable', reason: 'surface T or Td missing' };
    let v = td + d; if (v > T) { v = T; flag = `Td + ${d} would exceed T: clipped at saturation`; }
    h2.dew_point_2m[i] = v;
    const prof = buildProfileV2(h2, i, elevation, levels ? { levels } : undefined); if (!prof.ok) return { delta_c: d, status: 'unavailable', reason: prof.reason };
    const pc = parcelsV2(prof); return { delta_c: d, status: 'ok', sb_cape: pc.parcels.sb.cape_jkg, sb_cin: pc.parcels.sb.cin_jkg, td_used_c: Math.round(v * 10) / 10, ...(flag ? { flag } : {}) };
  };
  const nominal = run(0), alts = deltas.map(run);
  const vals = [nominal, ...alts].filter(x => x.status === 'ok').map(x => x.sb_cape);
  return { nominal, perturbations: alts, range_jkg: vals.length ? [Math.min(...vals), Math.max(...vals)] : null, kind: 'sensitivity envelope (not a probability or confidence interval)' };
}

const lapse = (prof, pLo, pHi) => { const a = prof.levels.find(l => l.p === pLo), b = prof.levels.find(l => l.p === pHi); return a && b && a.z !== null && b.z !== null ? Math.round((a.t - b.t) / ((b.z - a.z) / 1000) * 10) / 10 : null; };
/** Moisture depth: top of the contiguous layer from the surface with dew-point depression ≤ 5 °C (null when none). */
function moistDepth(prof) { let top = null; for (const l of prof.levels) { if (l.td === null) break; if (l.t - l.td <= 5) top = l; else break; } return top ? { top_hpa: Math.round(top.p), depth_m: top.z === null ? null : Math.round(top.z - prof.elevation_m), criterion: 'Td depression ≤ 5 °C from the surface' } : { top_hpa: null, criterion: 'Td depression ≤ 5 °C from the surface', note: 'surface layer not moist by this criterion' }; }

/** Full experimental diagnostic set for one profile. Leads with mixed-layer CAPE when valid; instability ≠ initiation. */
export function parcelDiagnostics(h, i, elevation, { modelBlhM = null, levels } = {}) {
  const prof = buildProfileV2(h, i, elevation, levels ? { levels } : undefined);
  if (!prof.ok) return { status: 'unavailable', reason: prof.reason };
  const pc = parcelsV2(prof), P = pc.parcels;
  const bl = diagnoseBoundaryLayer(prof), blm = modelBoundaryLayer(prof, modelBlhM);
  const blml = bl.status === 'ok' ? mixedLayerParcel(prof, bl.depth_hpa, `boundary-layer mixed layer (${bl.method})`) : { status: 'unavailable', reason: bl.reason };
  const blmlModel = blm.status === 'ok' ? mixedLayerParcel(prof, blm.depth_hpa, 'boundary-layer mixed layer (model BLH)') : { status: 'unavailable', reason: blm.reason };
  const ml50 = mixedLayerParcel(prof, 50, '50 hPa mixed layer');
  let ent = null; try { ent = entrainingCape(prof, 0); } catch { ent = null; }
  const env = sbEnvelope(h, i, elevation, { levels });
  const lead = P.ml ? { parcel: 'ml (100 hPa, library)', cape_jkg: P.ml.cape_jkg } : { parcel: 'sb', cape_jkg: P.sb.cape_jkg, note: 'mixed layer unavailable' };
  return { status: 'ok', method: FROZEN.id, lead,
    parcels: { sb: P.sb, ml100: P.ml ?? null, mu: P.mu, ml50, blml, blml_model: blmlModel },
    sb_envelope: env, boundary_layer: { diagnosed: bl, model: blm },
    lapse_rates_c_per_km: { '850-500': lapse(prof, 850, 500), '700-500': lapse(prof, 700, 500) },
    moisture_depth: moistDepth(prof), entraining_cape_jkg: ent?.entraining_jkg ?? null,
    uncertainty_split: { boundary_layer_height: blml.status === 'ok' && P.ml ? `BL-depth mixed layer ${blml.cape_jkg} vs fixed 100 hPa ${P.ml.cape_jkg} J/kg` : 'unavailable',
      surface_moisture: env.range_jkg ? `SB CAPE ${env.range_jkg[0]}–${env.range_jkg[1]} J/kg for Td ±1 °C` : 'unavailable' },
    caution: 'High CAPE alone is not evidence that storms will form: initiation needs lift that overcomes CIN, enough moisture depth and suitable timing.',
    below_ground: prof.below_ground };
}
