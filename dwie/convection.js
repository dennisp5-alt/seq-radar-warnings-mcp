// Phase 4J: regional convection ingredients — supporting AND limiting factors, and separate assessments. Not a CAPE
// predictor: instability without lift, moisture depth and timing does not mean storms. Production severe thresholds are
// untouched; the screening values here are exploratory and only order the evidence.
import { moistureDepth } from './moisture.js';
export function convectionAssessment({ parcel, prof = null, cell = {}, night = false, leadH = 24, obs = [] }) {
  const sup = [], lim = [], unknown = [];
  const P = parcel?.parcels || {}, ml = P.ml100?.cape_jkg, sb = P.sb?.cape_jkg, mu = P.mu?.cape_jkg, cin = (P.ml100 ?? P.sb)?.cin_jkg;
  const bl = parcel?.boundary_layer?.diagnosed, ent = parcel?.entraining_cape_jkg;
  if (Number.isFinite(ml)) (ml >= 500 ? sup : lim).push(`mixed-layer CAPE ${ml} J/kg${ml < 500 ? ' (weak environmental support)' : ''}`); else unknown.push('mixed-layer CAPE');
  if (parcel?.sb_envelope?.range_jkg) sup.push(`SB CAPE range ${parcel.sb_envelope.range_jkg.join('–')} J/kg for Td ±1 °C (sensitivity, not probability)`);
  if (Number.isFinite(cin)) { if (cin <= -100) lim.push(`persistent capping (CIN ${cin} J/kg)`); else if (cin > -25) sup.push(`little inhibition (CIN ${cin} J/kg)`); }
  if (bl?.status === 'ok' && bl.depth_m >= 2200) lim.push(`deep boundary-layer mixing (${bl.depth_m} m) can dry the surface layer`);
  const mdp = prof ? moistureDepth(prof) : null;
  if (mdp?.status === 'ok') { if (mdp.shallow) lim.push(`insufficient moisture depth (moist layer ${mdp.depth_m} m, mdepth-1)`); else sup.push(`moisture depth ${mdp.depth_m} m (mdepth-1)`); }
  else unknown.push('moisture depth');
  if (Number.isFinite(ent) && Number.isFinite(ml) && ml >= 500 && ent < ml * 0.4) lim.push(`mid-level dry air: entraining CAPE ${ent} vs ${ml} J/kg`);
  if (Number.isFinite(cell.mfc925_g_kg_day)) (cell.mfc925_g_kg_day > 0 ? sup : lim).push(cell.mfc925_g_kg_day > 0 ? `low-level moisture-flux convergence (${cell.mfc925_g_kg_day} g/kg/day, resolution-limited)` : 'no broad low-level convergence: lack of a triggering mechanism (resolution-limited)');
  else unknown.push('broad low-level lift');
  if (Number.isFinite(cell.shear_ms)) (cell.shear_ms >= 12.5 ? sup : lim).push(cell.shear_ms >= 12.5 ? `deep-layer shear ${cell.shear_ms} m/s supports organisation` : `weak deep-layer shear ${cell.shear_ms} m/s (pulse storms more likely than organised)`);
  for (const f of obs.filter(o => o.kind === 'inferred')) (/below forecast|drying|failing/.test(f.text) ? lim : sup).push(`observed: ${f.text}`);
  const has = (re, arr) => arr.some(x => re.test(x));
  const init = has(/capping|lack of a triggering|insufficient moisture depth|weak environmental/, lim) ? 'limited' : has(/convergence/, sup) && has(/mixed-layer CAPE/, sup) ? 'supported' : 'uncertain';
  const assess = {
    initiation: init,
    coverage: init === 'supported' && has(/convergence/, sup) ? 'scattered or more possible (broad lift present)' : 'isolated at most',
    organisation: Number.isFinite(cell.shear_ms) ? (cell.shear_ms >= 15 ? 'organised storms possible' : cell.shear_ms >= 10 ? 'some organisation possible' : 'disorganised/pulse') : 'insufficient evidence',
    heavy_rain: Number.isFinite(cell.tcwv) ? (cell.tcwv >= 45 && (cell.shear_ms ?? 99) < 10 ? 'slow-moving heavy rain possible' : 'no strong heavy-rain signal') : 'insufficient evidence (no precipitable water)',
    damaging_wind: has(/mid-level dry air|deep boundary-layer/, lim) && Number.isFinite(ml) && ml >= 1000 ? 'downburst environment possible (inferred)' : 'no strong signal',
    hail: Number.isFinite(ml) && ml >= 1500 && (cell.shear_ms ?? 0) >= 12.5 ? 'hail environment possible (inferred, size not inferred)' : 'no strong signal',
    movement: Number.isFinite(cell.shear_ms) ? 'see Bunkers/Corfidi in the profile diagnostics' : 'insufficient evidence',
    night: night ? (Number.isFinite(mu) && mu >= 250 && (P.mu?.start_hpa ?? 9999) < (P.sb?.start_hpa ?? 0) - 25 ? 'elevated storms possible (surface-based initiation not relevant at night)' : 'little elevated instability') : 'not a night step',
  };
  return { supporting: sup, limiting: lim, unknown, assessments: assess, lead_h: leadH,
    caution: 'A favourable environment is not a prediction that storms (or severe storms) will occur; production severe thresholds are unchanged.' };
}
