// Phase 4C: observation-adjusted profile RECORDS. Six parts kept separate and never merged: original model profile,
// observational evidence (with QC), adjustment method, adjusted experimental profile, diagnostic changes, limitations.
// Method obsadj-sfc-1 (existing Phase 2 adjustWithObservation): surface T, Td and station pressure only. The surface
// dew point is NOT spread through the column; moisture-depth uncertainty is reported, not assumed away.
import { adjustWithObservation } from './diagnostics.js';
import { parcelDiagnostics } from './parcelx.js';

export const OBSADJ_METHOD = Object.freeze({ id: 'obsadj-sfc-1', changes: ['temperature_2m', 'dew_point_2m', 'surface_pressure (when reported)'], column: 'unchanged', classification: 'observation-adjusted model profile (never an observed sounding)' });

export function adjustedProfileRecord({ h, i, elevation, source, init_utc, valid_utc, obs, qc, cutoffUtc, distanceKm }) {
  const original = { source, init_utc, valid_utc, elevation_m: elevation, classification: 'model profile' };
  const adj = adjustWithObservation(h, i, obs, { cutoffUtc, validUtc: valid_utc, distanceKm });
  const evidence = { observation: obs, qc_flags: qc ?? [], distance_km: distanceKm, observed_before_cutoff: Date.parse(obs.time_utc) <= Date.parse(cutoffUtc) };
  if (!adj.ok) return { status: 'not_adjusted', reason: adj.reason, original, evidence, method: OBSADJ_METHOD };
  const before = parcelDiagnostics(h, i, elevation), after = parcelDiagnostics(adj.h, i, elevation);
  const d = (a, b) => (Number.isFinite(a) && Number.isFinite(b) ? b - a : null);
  return {
    status: 'adjusted', original, evidence, method: OBSADJ_METHOD,
    adjusted: { classification: OBSADJ_METHOD.classification, applied: adj.applied },
    diagnostic_changes: { sb_cape: d(before.parcels?.sb?.cape_jkg, after.parcels?.sb?.cape_jkg), ml100_cape: d(before.parcels?.ml100?.cape_jkg, after.parcels?.ml100?.cape_jkg),
      sb_cin: d(before.parcels?.sb?.cin_jkg, after.parcels?.sb?.cin_jkg), before_sb: before.parcels?.sb?.cape_jkg ?? null, after_sb: after.parcels?.sb?.cape_jkg ?? null },
    limitations: ['Only the surface level changes; the model boundary-layer moisture above it is kept, so the adjusted SB parcel may overstate instability if the observed moisture is shallow.',
      `Moisture-depth uncertainty: the model moist layer reaches ${after.moisture_depth?.top_hpa ?? 'no level'} hPa by the ≤ 5 °C depression criterion; the true depth is not observed.`,
      (qc ?? []).length ? `Observation QC flags: ${qc.join('; ')}` : 'No QC flags on the observation.', 'Experimental: not an observed radiosonde.'],
  };
}
