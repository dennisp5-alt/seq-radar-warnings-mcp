// Phase 4: moisture depth, method mdepth-1. The top of the contiguous layer above the surface whose water-vapour
// mixing ratio stays at or above 70 % of the surface value. Afternoon mixed layers have large dew-point depressions at
// the surface, so a depression criterion understates moisture depth; mixing ratio follows the moisture itself.
// (blml-1's moisture_depth field, a ≤ 5 °C depression "saturated layer" criterion, is kept unchanged for the record.)
export const MDEPTH = Object.freeze({ id: 'mdepth-1', fraction: 0.7 });
const r = (p, td) => { const e = 6.112 * Math.exp(17.67 * td / (td + 243.5)); return e >= p ? null : 0.622 * e / (p - e); };
export function moistureDepth(prof) {
  if (!prof?.ok) return { status: 'unavailable', reason: 'no profile', method: MDEPTH.id };
  const L = prof.levels.filter(l => l.td !== null); if (L.length < 2) return { status: 'unavailable', reason: 'no humidity profile', method: MDEPTH.id };
  const r0 = r(L[0].p, L[0].td); let top = L[0];
  for (const l of L.slice(1)) { const x = r(l.p, l.td); if (x !== null && x >= MDEPTH.fraction * r0) top = l; else break; }
  const depthM = top.z !== null ? Math.round(top.z - prof.elevation_m) : null;
  return { status: 'ok', method: MDEPTH.id, top_hpa: Math.round(top.p), depth_m: depthM, surface_mixing_ratio_gkg: Math.round(r0 * 1e4) / 10, shallow: depthM !== null && depthM < 500 };
}
