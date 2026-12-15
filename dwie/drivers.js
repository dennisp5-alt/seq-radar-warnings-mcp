// Phase 4G: large-scale climate drivers as CONTEXT only. Sources are classified by evidence type; official forecast
// products stay in the separate comparison layer. A driver's phase is never turned into a local rainfall forecast.
// Live retrieval is gated (approvals.climate_driver_live).
export const DRIVERS = Object.freeze({
  mjo_rmm: { name: 'Madden–Julian Oscillation (RMM phase and amplitude)', sources: [{ who: 'BOM', evidence: 'observational index (analysis)', url: 'http://www.bom.gov.au/climate/mjo/graphics/rmm.74toRealtime.txt' }, { who: 'NOAA CPC', evidence: 'observational index and forecast products (forecasts go to the comparison layer)' }], cadence: 'daily' },
  enso_oni: { name: 'ENSO (Oceanic Niño Index, Niño 3.4)', sources: [{ who: 'NOAA CPC', evidence: 'observational index (3-month SST anomaly)' }, { who: 'NOAA OISST', evidence: 'observational SST analysis' }], cadence: 'monthly' },
  soi: { name: 'Southern Oscillation Index', sources: [{ who: 'BOM', evidence: 'observational index (Tahiti–Darwin pressure)' }], cadence: 'daily/30-day' },
  iod_dmi: { name: 'Indian Ocean Dipole (DMI)', sources: [{ who: 'BOM', evidence: 'observational index (weekly SST)' }, { who: 'BOM', evidence: 'official outlook (comparison layer only)' }], cadence: 'weekly' },
  ibtracs: { name: 'Historical tropical cyclone tracks (IBTrACS)', sources: [{ who: 'NOAA NCEI', evidence: 'historical best-track archive (climatology, not forecast evidence)' }], cadence: 'archive' },
});
export const EVIDENCE_LAYERS = Object.freeze(['short-range forecast evidence', 'climatological context', 'official product (comparison layer)']);

/** Context statement for an MJO state; never a local rainfall prediction. */
export function mjoContext({ phase, amplitude, source, evidence }) {
  if (!Number.isInteger(phase) || phase < 1 || phase > 8 || !Number.isFinite(amplitude)) return { status: 'unavailable', reason: 'phase 1–8 and amplitude required' };
  if (/forecast|outlook/i.test(evidence || '')) return { status: 'comparison_layer_only', reason: 'forecast products are not independent evidence' };
  const active = amplitude >= 1;
  const region = { 1: 'western Indian Ocean', 2: 'Indian Ocean', 3: 'eastern Indian Ocean', 4: 'Maritime Continent', 5: 'Maritime Continent / northern Australia', 6: 'western Pacific / northern Australia', 7: 'western Pacific', 8: 'western Hemisphere / Africa' }[phase];
  return { status: 'ok', layer: 'climatological context', text: `MJO phase ${phase} (${region}), amplitude ${amplitude.toFixed(1)}${active ? '' : ' — weak/inactive'}. ${phase >= 4 && phase <= 7 && active ? 'Enhanced convection is favoured over northern Australia and nearby seas in this phase, as context for the monsoon and tropical lows.' : 'No enhanced-convection signal over northern Australia from this phase.'}`,
    limit: 'Context only: this does not predict rainfall at any SEQ location without supporting atmospheric evidence.', source };
}
export function classifyDriverEvidence(item) {
  const e = (item.evidence || '').toLowerCase();
  return /forecast|outlook/.test(e) ? 'official product (comparison layer)' : /climatolog|historical|archive/.test(e) ? 'climatological context' : /index|analysis|observ/.test(e) ? 'climatological context' : 'unclassified (not used)';
}
