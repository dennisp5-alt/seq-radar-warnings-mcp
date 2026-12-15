// Phase 4M: lead-dependent investigation emphasis and specificity. Specificity falls as lead time grows; claims more
// specific than the band allows are refused, not softened silently.
export const LEAD_BANDS = Object.freeze([
  { max_h: 6, band: '0–6 hours', emphasis: 'observations, radar and short-range evolution', space: 'local', time: 'hour', numbers: 'values' },
  { max_h: 24, band: '6–24 hours', emphasis: 'detailed atmospheric and regional investigation', space: 'regional', time: 'part of day', numbers: 'values with ranges' },
  { max_h: 72, band: '1–3 days', emphasis: 'synoptic, regional and ensemble analysis', space: 'regional', time: 'part of day', numbers: 'ranges' },
  { max_h: 168, band: '4–7 days', emphasis: 'developing patterns and scenarios', space: 'broad (SEQ sub-region)', time: 'day', numbers: 'ranges and scenarios' },
  { max_h: 360, band: '8–15 days', emphasis: 'ensemble scenarios and broad tendencies', space: 'broad (SEQ)', time: 'day or days', numbers: 'tendencies and raw ensemble ranges' },
  { max_h: 720, band: '16–30 days', emphasis: 'large-scale tendencies', space: 'Queensland-scale', time: 'week', numbers: 'tendencies only' },
  { max_h: Infinity, band: 'beyond 30 days', emphasis: 'seasonal context', space: 'regional climate', time: 'month or season', numbers: 'none' },
]);
export function leadBand(leadH) { return LEAD_BANDS.find(b => leadH <= b.max_h); }

/** Check a proposed claim against the lead band. Returns {allowed, reason}. */
export function allowClaim(leadH, claim) {
  const b = leadBand(leadH);
  if (claim.kind === 'storm_timing') {
    if (leadH > 24) return { allowed: false, reason: `${b.band}: no thunderstorm timing beyond 24 h (at most "afternoon/evening" for 1–3 days as a tendency)` };
    if (leadH > 6 && claim.resolution === 'hour') return { allowed: false, reason: `${b.band}: storm timing to the part of day only` };
  }
  if (claim.kind === 'rain_amount' && claim.form === 'exact' && leadH > 72) return { allowed: false, reason: `${b.band}: no exact rainfall amounts; use ranges or tendencies` };
  if (claim.kind === 'storm_location' && claim.resolution === 'suburb' && leadH > 6) return { allowed: false, reason: `${b.band}: no suburb-level storm location` };
  if (claim.kind === 'temperature' && claim.form === 'exact' && leadH > 168) return { allowed: false, reason: `${b.band}: temperatures as ranges only` };
  if (leadH > 720 && claim.kind !== 'context') return { allowed: false, reason: `${b.band}: seasonal context only` };
  return { allowed: true, band: b.band };
}
