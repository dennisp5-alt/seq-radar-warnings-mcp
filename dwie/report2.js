// DWIE expanded deterministic report (Phase 2). No AI text, no verdict, no probability except raw ensemble member
// fractions, labelled as such. Sections: assessments (initiation, organisation, severity, displacement, suppression),
// ingredient groups, model disagreement with its likely causes, cycle attribution, ensembles, limitations.
import { renderReport } from './report.js';

const n = (v, u = '') => (v === null || v === undefined ? 'n/a' : `${Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10}${u ? ' ' + u : ''}`);

export function renderExpanded({ title, inv, assessment, disagreements = [], attribution = [], ensembles = null, profiles = [], limitations = [] }) {
  const L = [`# ${title}`, ''];
  L.push('Exploratory research output. Rules are unvalidated; nothing here is a forecast or a probability of storms.', '');
  L.push('## Assessments', '', '| Question | Status | Why |', '| --- | --- | --- |');
  const a = assessment;
  L.push(`| Initiation over the target area | ${a.initiation.status} | ${a.initiation.limiting_factors.length ? 'limited or uncertain: ' + a.initiation.limiting_factors.join(', ') : 'every necessary ingredient favourable'} |`);
  L.push(`| Organisation, if storms form | ${a.organisation.status} | deep-layer shear group |`);
  L.push(`| Severity, if storms form | ${a.severity.status} | ${a.severity.signals.map(s => `${s.factor} ${n(s.value, s.unit)}`).join('; ') || 'no severity diagnostics supplied'} |`);
  L.push(`| Displacement to another area | ${a.displacement.status} | ${a.displacement.note} |`);
  L.push(`| Suppression | ${a.suppression.status} | ${a.suppression.mechanisms.join(', ') || 'no decisive suppressing mechanism'} |`, '');
  L.push('### Necessary ingredients', '', '| Ingredient | State |', '| --- | --- |');
  for (const [k, v] of Object.entries(a.necessary_ingredients)) L.push(`| ${k} | ${v} |`);
  L.push('', '### Correlation groups (each counts once)', '', '| Group | Ingredient | Items | Judgement |', '| --- | --- | --- | --- |');
  for (const [k, v] of Object.entries(a.groups)) L.push(`| ${k} | ${v.ingredient} | ${v.items} | ${v.judgement} |`);
  L.push('', `_Exploratory tally (kept for comparison only): ${a.exploratory_tally.map(s => `${s.scenario} ${s.supports} for / ${s.contradicts} against`).join('; ')}. ${a.tally_warning}_`, '');
  if (profiles.length) {
    L.push('## Profile diagnostics by model', '', '| Model | Valid | Native step | SB CAPE / CIN | ML CAPE / CIN | MU CAPE | PW (mm) | Freezing level AGL | 0-6 km shear | Missing |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
    for (const p of profiles) {
      const d = p.d, f = (x) => (x?.available ? `${n(x.cape)} / ${n(x.cin)}` : 'unavailable');
      const miss = Object.entries(d).filter(([, v]) => v && v.available === false).map(([k]) => k);
      L.push(`| ${p.source} | ${p.valid_utc} | ${p.native_step ? 'yes' : 'interpolated'} | ${f(d.sb)} | ${f(d.ml)} | ${d.mu?.available ? n(d.mu.cape) + (d.mu.levels_only ? ' (levels only)' : '') : 'unavailable'} | ${d.precipitable_water?.available ? n(d.precipitable_water.mm) + (d.precipitable_water.lower_bound ? ' (lower bound)' : '') : 'n/a'} | ${d.freezing_level?.available ? d.freezing_level.agl_m + ' m' : 'n/a'} | ${d.shear_0_6km?.available ? n(d.shear_0_6km.kmh, 'km/h') : 'n/a'} | ${miss.join(', ') || 'none'} |`);
    }
    L.push('');
  }
  if (disagreements.length) {
    L.push('## Model disagreement and its likely causes', '', '| Variable | Models | Values | Difference | Classified as | Explanation |', '| --- | --- | --- | --- | --- | --- |');
    for (const d of disagreements) L.push(`| ${d.variable} | ${d.a ? `${d.a.source} vs ${d.b.source}` : ''} | ${d.a ? `${n(d.a.value)} vs ${n(d.b.value)}` : ''} | ${d.difference ?? ''} | ${d.categories.join(', ')} | ${d.explanation}${d.reasons?.length ? ' (' + d.reasons.map(r => r.detail).join('; ') + ')' : ''} |`);
    L.push('');
  }
  if (attribution.length) {
    L.push('## Why the newer cycle changed', '', '| Model, place, valid | Parcel | Older run | Newer run | Change | From surface | From 925-700 hPa | From 600 hPa up | Interaction |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
    for (const x of attribution) L.push(`| ${x.label} | ${x.parcel.toUpperCase()} | ${n(x.old_cape)} | ${n(x.new_cape)} | ${n(x.change)} | ${n(x.contributions.surface)} | ${n(x.contributions.low)} | ${n(x.contributions.upper)} | ${n(x.interaction)} |`);
    L.push('', '_CAPE in J/kg. Each contribution swaps one layer from the newer run into the older profile. A newer run is not assumed to be more accurate._', '');
  }
  if (ensembles) {
    L.push('## Ensembles (raw member statistics, uncalibrated)', '', '| Ensemble | Run | Members | Rain day | Median (mm) | P90 (mm) | Raw % ≥ 5 mm | Raw % ≥ 25 mm |', '| --- | --- | --- | --- | --- | --- | --- | --- |');
    for (const [id, e] of Object.entries(ensembles.items)) for (const d of e.rain_days.filter(x => x.window_end_utc.startsWith(ensembles.day))) L.push(`| ${id}${e.research_only ? ' (research)' : ''} | ${e.init_utc} | ${d.members}/${e.members_expected} | ${d.window} | ${n(d.median_mm)} | ${n(d.p90_mm)} | ${n(d.raw_exceedance_percent.ge_5mm)} | ${n(d.raw_exceedance_percent.ge_25mm)} |`);
    if (ensembles.family) L.push('', `Family agreement for that rain day (≥ 5 mm): ${ensembles.family.families.map(f => `${f.family} (${f.ensembles.join(' + ')}): ${f.raw_percent_ge}% of ${f.members} pooled members`).join('; ')}. Related ensembles count once.`);
    L.push('');
  }
  L.push('## Evidence detail (Phase 1 format)', '', renderReport(inv, { title: 'Evidence' }).split('\n').slice(2).join('\n'));
  if (limitations.length) { L.push('## Limitations', ''); for (const x of limitations) L.push(`- ${x}`); }
  return L.join('\n');
}
