// Phase 5D: extended-range guidance and lead-dependent narrative specificity. Builds on dwie/leadtime.js (unchanged).
// Specificity falls with lead: values → ranges → tendencies → context. Where no suitable extended product exists, it
// says so instead of inventing daily local detail.
import { leadBand } from './leadtime.js';
import { CAPABILITIES } from './capabilities.js';

/** Which sources reach a lead (days), from capability horizons; research-only sources are labelled. */
export function guidanceAt(leadDays, sourceIds) {
  const reach = sourceIds.map(id => ({ id, horizon_d: CAPABILITIES[id]?.horizon_d?.value ?? null })).map(x => ({ ...x, reaches: Number.isFinite(x.horizon_d) && x.horizon_d >= leadDays }));
  const ok = reach.filter(x => x.reaches).map(x => x.id);
  return { lead_days: leadDays, available: ok, unavailable: reach.filter(x => !x.reaches).map(x => `${x.id} (${x.horizon_d ?? '?'} d)`),
    extended_ensemble: ok.some(id => CAPABILITIES[id]?.members), note: ok.length ? null : 'no suitable model guidance at this lead: seasonal or climatological context only' };
}

const fmtRange = (lo, hi, unit) => `${Math.round(lo)}–${Math.round(hi)} ${unit}`;
const tend = (x, warm, cool, near) => !Number.isFinite(x) ? 'no signal' : x >= 1.5 ? warm : x <= -1.5 ? cool : near;
/**
 * One-sentence statement for a lead. facts: {tmax_median, tmax_p10, tmax_p90, rain_ge5_pct_range:[lo,hi], tmax_anomaly_c, wet_tendency:'wetter'|'drier'|'near normal'|null, storm_window, guidance}
 */
export function leadStatement(leadH, f) {
  const b = leadBand(leadH), g = f.guidance;
  if (leadH > 720) return { band: b.band, text: 'Seasonal context only: no daily temperature, rainfall or storm timing is forecast at this range.', specificity: 0 };
  if (g && !g.available.length) return { band: b.band, text: 'No suitable model guidance reaches this lead; only climatological context is available.', specificity: 0 };
  if (leadH > 360) {
    if (g && !g.extended_ensemble) return { band: b.band, text: 'No extended ensemble guidance is available at this lead, so no local daily forecast is made.', specificity: 0 };
    return { band: b.band, text: `Large-scale tendency only: ${tend(f.tmax_anomaly_c, 'warmer than usual', 'cooler than usual', 'near-normal temperatures')}${f.wet_tendency ? `, ${f.wet_tendency}` : ''} (extended ensemble, raw).`, specificity: 1 };
  }
  if (leadH > 168) return { band: b.band, text: `Broad tendency: maximum temperatures mostly ${fmtRange(f.tmax_p10, f.tmax_p90, '°C')} across ensemble members; ${f.rain_ge5_pct_range ? `raw chance of 5 mm or more ${f.rain_ge5_pct_range[0]}–${f.rain_ge5_pct_range[1]} % by model family (uncalibrated)` : 'rain signal unclear'}. No timing or local detail at this range.`, specificity: 2 };
  if (leadH > 72) return { band: b.band, text: `Maximum ${fmtRange(f.tmax_p10, f.tmax_p90, '°C')} (most likely near ${Math.round(f.tmax_median)} °C); ${f.rain_ge5_pct_range ? `raw chance of 5 mm or more ${f.rain_ge5_pct_range[0]}–${f.rain_ge5_pct_range[1]} %` : 'rain uncertain'}; timing to the day only.`, specificity: 3 };
  if (leadH > 24) return { band: b.band, text: `Maximum near ${Math.round(f.tmax_median)} °C (range ${fmtRange(f.tmax_p10, f.tmax_p90, '°C')}); ${f.storm_window ? `storms possible in the ${f.storm_window}` : 'no storm timing given'}.`, specificity: 4 };
  return { band: b.band, text: `Maximum ${Math.round(f.tmax_median * 10) / 10} °C expected${f.storm_window ? `; storms most likely ${f.storm_window}` : ''}.`, specificity: 5 };
}
