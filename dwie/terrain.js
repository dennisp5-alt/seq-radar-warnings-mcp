// Terrain temperature adjustment, method terrain-day-1 (FROZEN 14 Dec 2026, before any hold-out use).
// Daytime only: between 10:00 and 16:59 AEST the boundary layer is usually well mixed, so the model's 2 m temperature
// is moved from the model's terrain height to the station's height at the standard-atmosphere lapse rate (6.5 K/km).
// - Not universal: no adjustment at night (valley inversions make it harmful; see the Phase 2 and Phase 3 findings).
// - No dew-point adjustment of any kind.
// - Height differences above 600 m are not adjusted (the model grid does not represent that terrain at all).
// - The constants are physical defaults chosen before the hold-out and must not be tuned on it.
export const TERRAIN_METHOD = Object.freeze({ id: 'terrain-day-1', lapse_k_per_km: 6.5, aest_hours: [10, 16], max_abs_dz_m: 600, frozen_utc: '2026-12-14T10:30Z' });

export function terrainAdjustT2({ t2, modelHeightM, stationHeightM, validUtc }) {
  const m = TERRAIN_METHOD;
  const none = (reason) => ({ t2, adjusted: false, delta_c: 0, method: m.id, reason });
  if (!Number.isFinite(t2) || !Number.isFinite(modelHeightM) || !Number.isFinite(stationHeightM)) return none('missing input');
  const h = (new Date(Date.parse(validUtc)).getUTCHours() + 10) % 24;
  if (!(h >= m.aest_hours[0] && h <= m.aest_hours[1])) return none('outside the daytime window: no terrain adjustment at night');
  const dz = stationHeightM - modelHeightM;
  if (Math.abs(dz) > m.max_abs_dz_m) return none(`height difference ${Math.round(dz)} m is outside the method's range`);
  const delta = -m.lapse_k_per_km * dz / 1000;
  return { t2: Math.round((t2 + delta) * 100) / 100, adjusted: true, delta_c: Math.round(delta * 100) / 100, method: m.id,
    reason: `daytime, station ${Math.round(dz)} m ${dz >= 0 ? 'above' : 'below'} the model terrain` };
}
