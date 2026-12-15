// Phase 4L: qualitative confidence by dimension, with reasons. No numerical confidence percentages. Confidence is kept
// separate from raw ensemble exceedance: a broad pattern can be high-confidence while local initiation is low.
import { leadBand, allowClaim } from './leadtime.js';
export const LEVELS = Object.freeze(['high', 'moderate', 'low', 'very low', 'insufficient evidence']);
export const DIMENSIONS = Object.freeze(['synoptic pattern', 'moisture availability', 'moisture depth', 'instability', 'initiation', 'storm location', 'storm timing', 'severity',
  'rainfall distribution', 'temperature', 'tropical development', 'model agreement', 'ensemble spread', 'observation quality', 'source completeness', 'established scientific performance']);
const worse = (a, b) => LEVELS[Math.max(LEVELS.indexOf(a), LEVELS.indexOf(b))];

/**
 * @param {string} dim
 * @param {{leadH:number, independentFamilies?:number, agreeingFamilies?:number, spread?:'small'|'moderate'|'large',
 *          supporting?:string[], limiting?:string[], disagreement?:string[], missing?:string[], wouldChange?:string[], observations?:'good'|'flagged'|'none'}} e
 */
export function assessDimension(dim, e) {
  if (!DIMENSIONS.includes(dim)) throw new Error(`unknown dimension ${dim}`);
  const base = { dimension: dim, supporting: e.supporting ?? [], limiting: e.limiting ?? [], disagreement: e.disagreement ?? [], missing: e.missing ?? [], would_change: e.wouldChange ?? [] };
  if (dim === 'established scientific performance') return { ...base, level: 'insufficient evidence', reason: 'no validated performance until Phase 7' };
  if (!e.independentFamilies && dim !== 'observation quality') return { ...base, level: 'insufficient evidence', reason: 'no model evidence' };
  let level = 'moderate';
  const agree = e.independentFamilies ? (e.agreeingFamilies ?? 0) / e.independentFamilies : 0;
  if (e.independentFamilies >= 3 && agree >= 0.75 && e.spread === 'small') level = 'high';
  else if (agree < 0.5 || e.spread === 'large') level = 'low';
  if (base.missing.length >= 2) level = worse(level, 'low');
  if (dim === 'observation quality') level = e.observations === 'good' ? 'high' : e.observations === 'flagged' ? 'low' : 'insufficient evidence';
  const band = leadBand(e.leadH);
  const caps = { 'storm timing': allowClaim(e.leadH, { kind: 'storm_timing', resolution: 'part of day' }).allowed ? null : 'very low',
    'storm location': e.leadH > 24 ? 'very low' : e.leadH > 6 ? 'low' : null, initiation: e.leadH > 72 ? 'very low' : e.leadH > 24 ? 'low' : null,
    severity: e.leadH > 72 ? 'very low' : null, 'rainfall distribution': e.leadH > 168 ? 'low' : null };
  if (caps[dim]) level = worse(level, caps[dim]);
  return { ...base, level, lead_band: band.band, reason: caps[dim] ? `capped by lead time (${band.band})` : 'from model agreement, spread and missing evidence' };
}
export function confidenceSet(evidenceByDim, leadH) { return DIMENSIONS.map(d => assessDimension(d, { leadH, ...(evidenceByDim[d] || evidenceByDim.default || {}) })); }
