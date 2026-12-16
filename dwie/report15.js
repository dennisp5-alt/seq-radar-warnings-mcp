// Phase 6.7: the full 15-part investigation report, generated deterministically from structured records (no AI text
// service). The original approved part list could not be found in the repository or the reachable conversation
// history; the 15 parts below are those listed in the Phase 6 brief (section 18), in that order, pending owner
// confirmation. The ten-part narrative (narr-1) is kept and mapped into these parts, not replaced.
import { fmt, val } from './contracts.js';
import { synopticScreen, modelsScreen, ensembleScreen, triggersScreen, confidenceScreen, officialLayer } from './screens.js';
import { tropicalScreen, bomScreen } from './evidence-ui.js';

export const REPORT_VERSION = 'report15-1';
export const PARTS = Object.freeze(['Forecast summary', 'Synoptic analysis', 'Atmospheric moisture', 'Instability', 'Capping', 'Regional triggers', 'Wind shear', 'Model comparison', 'AI guidance',
  'Ensembles', 'Tropical influences', 'Observations', 'Alternative scenarios', 'Confidence and limitations', 'Independent conclusion and separate official comparison']);
export const SPEC_NOTE = 'Part list adopted from the Phase 6 brief (section 18), accepted by the owner on 17 Dec 2026 subject to confirmation. The detailed part list of the original approved plan could not be recovered, so this is not a verbatim reproduction of it.';
export const NARRATIVE_MAP = Object.freeze({ 'most likely broad scenario': 1, 'supporting evidence': 1, 'limiting evidence': 14, 'competing scenarios': 13, 'model disagreement': 8,
  'source limitations': 14, 'observation limitations': 12, 'confidence by dimension': 14, 'what has changed': 1, 'what would change the assessment': 14 });

export function buildReport(inv, { target = null, place, observations = null, updates = [], officialWarnings = null, bom = null } = {}) {
  const day = inv.target, s = inv.synthesis?.[place]; if (!s) throw new Error(`no synthesis for ${place}`);
  const syn = synopticScreen(inv, { place, day }), mod = modelsScreen(inv, { place, day }), ens = ensembleScreen(inv, { place, day }), trg = triggersScreen(inv, { place, day }), conf = confidenceScreen(inv);
  const tro = tropicalScreen({ inv }), cmp = bomScreen(inv, bom), off = officialLayer(officialWarnings);
  const ingr = (name) => trg.ingredients.find(i => i.ingredient.startsWith(name));
  const ingLine = (i) => `${i.ingredient}: ${i.value === null ? 'not available' : fmt(i.value, i.unit, 0)} (${i.stance}; ${i.basis})`;
  const body = [
    [`${s.lead_statement ?? s.leading}`, `Detail: ${s.leading}`, `Lead ${fmt(s.lead_days, 'days')}; confidence ${s.confidence ?? 'not assessed'}.`, ...(s.supporting || []).map(x => `Supporting: ${x}`)],
    [`Mean sea-level pressure (point samples): ${syn.mean_sea_level_pressure.map(m => `${m.model} ${fmt(m.place_min, 'hPa')}`).join('; ')}.`, ...syn.evolution.map(e => `Offshore ${e.point}: ${e.kind}, spread ${fmt(e.spread_hpa, 'hPa')}.`),
      `Fronts, troughs, jets, moisture transport: ${syn.fronts.reason}.`, syn.rule],
    [ingLine(ingr('Surface moisture')), ingLine(ingr('Moisture depth'))],
    [ingLine(ingr('Instability')), ingLine(ingr('Elevated instability'))],
    [ingLine(ingr('Capping'))],
    [trg.resolution_note, ...trg.ingredients.filter(i => /Convergence|Moisture-flux|Frontal|Terrain/.test(i.ingredient)).map(ingLine)],
    [ingLine(ingr('Wind shear'))],
    [...mod.conventional.filter(m => m.in_this_investigation).map(m => `${m.name} (${m.init_utc}): max ${fmt(m.values?.tmax_c, '°C')}, rain ${fmt(m.values?.rain_mm, 'mm')}${m.missing_variables.length ? `; missing ${m.missing_variables.join(', ')}` : ''}.`),
      `Not in this investigation: ${mod.conventional.filter(m => !m.in_this_investigation).map(m => `${m.name} (${m.registry_status})`).join('; ')}.`, `Independent families: ${mod.independence.independent_count}.`],
    [...mod.ai.filter(m => m.in_this_investigation).map(m => `${m.name}: parent analysis ${m.parent_analysis}; ${m.independence}.`), mod.rule],
    [`Probabilities are ${ens.probability_label}.`, ...ens.families.map(f => `${f.id}${f.research_only ? ' (research)' : ''} ${f.init_utc}: max ${fmt(f.tmax_c?.median, '°C')} (${fmt(f.tmax_c?.p10)}–${fmt(f.tmax_c?.p90)}), rain median ${fmt(f.rain_mm?.median, 'mm')}, P(≥5 mm) ${fmt(f.exceedance?.ge_5mm?.percent, '%')}, members ${fmt(f.members_returned, '', 0)}/${fmt(f.members_expected, '', 0)}.`)],
    [...tro.scenarios.map(x => `${x.point}: ${x.note} (${x.per_model.map(m => `${m.source} ${fmt(m.msl_min_hpa, 'hPa')}`).join('; ')}).`), tro.caution],
    [observations ? `${observations.stations.length} stations summarised.` : 'No observations are used in this frozen forecast (prospective investigation).'],
    [...(s.alternatives?.length ? s.alternatives : ['none above the listing thresholds'])],
    [...conf.dimensions.map(d => `${d.dimension}: ${d.level ?? 'not assessed'}`), ...(inv.warnings || []).map(w => `Limitation: ${w}`), conf.rule],
    [`Independent conclusion: ${s.leading}`, `Official warnings: ${off.status}. ${off.note}`, `Official forecast comparison: ${cmp.comparison.status}${cmp.comparison.reason ? ` — ${cmp.comparison.reason}` : ''}.`, 'Scientific accuracy: Awaiting Phase 7 validation.'],
  ];
  const header = { investigation_id: `${target?.id ?? 'investigation'}:${inv.version}`, issue_utc: inv.created_utc ?? null, valid_period: inv.days ?? [day], focus_day: day, place: inv.places?.[place] ?? place,
    methodology: { numeric: inv.numeric_methods?.id ?? 'acc-align-1+ens-stats-1', evolution: inv.evolution_method ?? null, narrative: inv.narrative_method ?? null, report: REPORT_VERSION },
    source_manifest: inv.source_manifest ?? 'not recorded in this version (built before Phase 5 manifests)', frozen: true };
  const parts = PARTS.map((title, i) => ({ n: i + 1, title, lines: body[i] }));
  const after = updates.map(u => ({ utc: u.utc, kind: u.kind, text: u.text, note: 'added after the freeze; the frozen forecast above is unchanged' }));
  const text = [`EXPERIMENTAL — independent investigation, not an official forecast`, `${header.place} · ${day} · ${header.investigation_id} · issued ${header.issue_utc}`, `Methods: ${Object.values(header.methodology).filter(Boolean).join(', ')}`, '',
    ...parts.flatMap(p => [`${p.n}. ${p.title}`, ...p.lines.map(l => `   ${l}`), '']),
    ...(after.length ? ['After the freeze (not part of the frozen forecast):', ...after.map(a => `   ${a.utc} ${a.kind}: ${a.text}`), ''] : []),
    `Source manifest: ${Array.isArray(header.source_manifest) ? header.source_manifest.map(m => `${m.file} ${m.sha256.slice(0, 12)}`).join('; ') : header.source_manifest}`].join('\n');
  return { version: REPORT_VERSION, spec_note: SPEC_NOTE, header, parts, after_freeze: after, narrative_map: NARRATIVE_MAP, text };
}

/** Copy variants keep the experimental label, uncertainty, limits and the official-warning distinction. */
export function copyText(kind, { overview, report, evolution, claims } = {}) {
  const head = 'EXPERIMENTAL — independent investigation, not an official forecast. Official BOM warnings are authoritative.';
  if (kind === 'summary') return [head, `${overview.location.name}, ${overview.target.focus_day} (${overview.version.selected}, issued ${overview.issue_utc}):`, overview.summary.statement,
    `Confidence: ${overview.summary.confidence ?? 'not assessed'}. Alternatives: ${overview.alternatives.slice(0, 2).join('; ') || 'none listed'}.`, 'Probabilities are raw ensemble fractions (uncalibrated). Accuracy: awaiting Phase 7 validation.'].join('\n');
  if (kind === 'full') return report.text;
  if (kind === 'evidence') return [head, ...report.parts.slice(1, 12).flatMap(p => [`${p.n}. ${p.title}`, ...p.lines.map(l => `   ${l}`)])].join('\n');
  if (kind === 'evolution') return [head, `${evolution.target.name} — ${evolution.place}`, ...evolution.versions.map(v => `${v.version} (${v.created_utc}): ${v.statement}`),
    ...evolution.changes.flatMap(c => [`${c.from} → ${c.to}:`, ...c.explained.lines.map(l => `   ${l}`), ...c.dropped_scenarios.map(d => `   No longer supported: ${d.alternative} — ${d.why}`)]), evolution.method, evolution.persistence.caution].join('\n');
  if (kind === 'claims') return [head, ...claims.claims.map(c => `${c.source} (${c.status}${c.published_utc ? `, published ${c.published_utc}` : ', publication time missing'}): ${c.summary}`),
    ...claims.comparisons.flatMap(c => (c.results || []).map(r => `   ${r.variable}: ${r.support}`)), claims.rule].join('\n');
  throw new Error(`unknown copy kind ${kind}`);
}
export const exportName = (inv, place) => `dwie-${place}-${inv.target}-${inv.version}.txt`;
void val;
