// Phase 7B: report15-3, presentation refinements on top of report15-2 (accepted as the improved reporting baseline on
// 17 Dec 2026). report15-2 (dwie/report15v2.js) and report15-1 (dwie/report15.js) are kept unchanged. This renderer
// changes wording, grouping and display rounding only: no number, aggregation rule, threshold or classification of the
// frozen record is changed, and narrative thresholds stay narr-1 (narr-2 is a separate proposal, not used here).
import { buildReport2, summaryStats, CORRECTIONS as CORRECTIONS_2 } from './report15v2.js';
import { fmt } from './contracts.js';

export const REPORT_VERSION = 'report15-3';
export const REFINEMENTS = Object.freeze([
  'R1 Disagreement within a model family (an AI model and its parent, or two ensembles of one centre) is reported separately from agreement across independent families; only the latter counts as independent support.',
  'R2 Each scenario that appears or disappears between versions is attributed to new forecast information, to a change in source composition, to a threshold crossing (a change below the evo-1 materiality level that crossed the narr-1 listing level), or to relative classification (other sources moved while this one did not).',
  'R3 Display rounding: no exported value carries floating-point artefacts (for example 6.199999999999999 is shown as 6.2). Stored values are unchanged.',
  'R4 Narrative agreement thresholds are those of narr-1 and are named where used; a revised threshold set (narr-2) is a separate methodology proposal.',
  'R5 No forecast-skill claim: DWIE accuracy is awaiting Phase 7 validation; lead-time statements are general expectations, not DWIE measurements.',
  'R6 Rainfall thresholds are daily (calendar-day) accumulations and are distinguished from rainfall intensity; sub-daily intensity is not assessed.',
  'R7 Offshore pressure changes are not attributed to inland rainfall without physical linkage evidence (onshore moisture transport, deep moisture, inland lift); this record has none, so no such attribution is made.',
]);
export const UNSUPPORTED_SKILL = /\b(accurate|more accurate|reliable|reliably|outperform\w*|better than (?:the )?(?:BOM|official|models?)|proven|verified (?:forecast|skill)|high skill|skilful)\b/i;
/** Lines that make an unsupported skill claim (negations such as "not validated" and "awaiting validation" are allowed). */
export function skillClaims(text) {
  return text.split('\n').filter(l => UNSUPPORTED_SKILL.test(l) && !/\b(not|no|never|awaiting|unvalidated|cannot)\b[^.]*\b(accurate|reliable|validated|skil)/i.test(l));
}

/** Display rounding for strings that embed floating-point artefacts: 6.199999999999999 → 6.2 (two decimals at most). */
export const tidyNumbers = (s) => s.replace(/-?\d+\.\d{4,}/g, (m) => String(Number(Number(m).toFixed(2))));

/** Physical evidence required before an offshore pressure change may be linked to inland rainfall (R7). */
export const LINKAGE_EVIDENCE = Object.freeze(['onshore low-level moisture transport (850 hPa moisture flux toward the coast)', 'deep moisture over the target (precipitable water / column water vapour)', 'an inland lifting mechanism (convergence, trough or front)', 'a consistent low-level trajectory from the offshore system to the target']);
export function offshoreAttribution(evidence = {}) {
  const missing = LINKAGE_EVIDENCE.filter((_, k) => !evidence[['moisture_transport', 'deep_moisture', 'inland_lift', 'trajectory'][k]]);
  return missing.length ? { allowed: false, missing } : { allowed: true, missing: [] };
}

const MODEL_RE = /\b(ecmwf_[a-z0-9_]+|ncep_[a-z0-9_]+|gfs_[a-z0-9_]+|cmc_[a-z0-9_]+|google_[a-z0-9_]+|dwd_[a-z0-9_]+|ukmo_[a-z0-9_]+|bom_[a-z0-9_]+)\b/;
const VARS_FOR = (scenario) => /heavy rain|≥ 25 mm/.test(scenario) ? ['rain_ge25_pct', 'rain_mm'] : /pressure below|hPa at/.test(scenario) ? ['msl_min_median_hpa', 'msl_min_hpa'] : /warmer|cooler|hotter|colder/.test(scenario) ? ['tmax_median_c', 'tmax_c'] : /drier|wetter/.test(scenario) ? ['rain_mm', 'rain_ge5_pct'] : null;
const valueOf = (inv, src, scenario, place, day) => {
  const e = inv?.ensembles?.[src]?.places?.[place]?.days?.[day], d = inv?.deterministic?.[src]?.places?.[place]?.[day];
  if (/heavy rain|≥ 25 mm/.test(scenario)) return e?.rain_calendar?.raw_exceedance_percent?.ge_25mm ?? d?.rain_mm ?? null;
  if (/warmer|cooler|hotter|colder/.test(scenario)) return e?.tmax?.[1] ?? d?.tmax ?? null;
  return null;
};
/**
 * R2: why a scenario appeared or disappeared between two frozen versions. Uses the evo-1 change rows and, where evo-1
 * recorded no row (a change below its materiality threshold), the frozen values themselves; nothing is recomputed.
 */
export function scenarioChangeCause(change, scenario, { history = [], place, day } = {}) {
  const src = scenario.match(MODEL_RE)?.[1] ?? null, vars = VARS_FOR(scenario);
  const comp = [...(change.newly_available || []), ...(change.missing || [])];
  if (!src) return { cause: 'unattributed', detail: 'no source named in the scenario' };
  if (comp.includes(src)) return { cause: 'source composition', detail: `${src} was ${change.newly_available?.includes(src) ? 'added in' : 'absent from'} ${change.to}` };
  if (!vars) return { cause: 'not determined', detail: 'scenario type not mapped to a recorded variable' };
  const rows = (change.rows || []).filter(r => r.source === src && (!vars || vars.includes(r.variable)));
  const genuine = rows.filter(r => /^(genuine|forecast change)/.test(r.classification));
  const family = /family/.test(scenario) ? ' (the comparison with other families also moved)' : '';
  if (genuine.length) return { cause: 'new forecast information', detail: genuine.map(r => `${r.variable.replace(/_/g, ' ')} ${r.from} → ${r.to}`).join('; ') + family };
  const unchangedCycle = rows.some(r => /same model cycle/.test(r.classification));
  if (unchangedCycle && comp.length) return { cause: 'source composition', detail: `${src} itself did not change (same model cycle); the comparison set changed: ${[change.newly_available?.length ? `added ${change.newly_available.join(', ')}` : '', change.missing?.length ? `removed ${change.missing.join(', ')}` : ''].filter(Boolean).join('; ')}` };
  const prev = history.find(h => h.version === change.from), next = history.find(h => h.version === change.to);
  const a = valueOf(prev, src, scenario, place, day), b = valueOf(next, src, scenario, place, day);
  if (!unchangedCycle && Number.isFinite(a) && Number.isFinite(b) && a !== b)
    return { cause: 'threshold crossing', detail: `${src} changed by less than the evo-1 materiality threshold (${a} → ${b}), which moved it across the narr-1 listing level${family}` };
  if (Number.isFinite(a) && Number.isFinite(b) && a === b && !unchangedCycle) return { cause: 'relative classification', detail: `${src} value unchanged (${a}); other sources moved, so its position relative to them changed` };
  if (unchangedCycle) return { cause: 'relative classification', detail: `${src} itself did not change (same model cycle); other sources moved` };
  return { cause: 'not determined', detail: `no evo-1 row and no comparable frozen value for this scenario (${src})` };
}

export function buildReport3(inv, opts = {}) {
  const r = buildReport2(inv, opts), { place } = opts, day = inv.target, st = summaryStats(inv, { place, day });
  const parts = r.parts.map(p => ({ ...p, lines: [...p.lines] }));
  const P = (n) => parts[n - 1].lines;

  // R6: daily accumulation wording in part 1 and part 13
  const daily = (l) => l.replace(/Raw chance of 5 mm or more/g, 'Raw chance of a daily total of 5 mm or more');
  parts.forEach(p => { p.lines = p.lines.map(daily); });
  // R1: within-family disagreement vs cross-family agreement (part 1 and part 8)
  const ensMain = Object.entries(inv.ensembles || {}).filter(([, e]) => !e.research_only).map(([id, e]) => ({ id, family: e.family, p5: e.places?.[place]?.days?.[day]?.rain_calendar?.raw_exceedance_percent?.ge_5mm, tmax: e.places?.[place]?.days?.[day]?.tmax?.[1] }));
  const within = st.families.filter(f => f.ensembles.length > 1).map(f => { const m = ensMain.filter(e => e.family === f.family);
    return `${f.family}: ${m.map(e => `${e.id} ${fmt(e.p5, '%')}`).join(' vs ')} (spread ${fmt(Math.max(...m.map(e => e.p5)) - Math.min(...m.map(e => e.p5)), 'points')}); max-temperature medians ${m.map(e => fmt(e.tmax, '°C')).join(' vs ')}`; });
  const famP = st.families.map(f => f.ge5_pct).filter(Number.isFinite), famT = st.families.map(f => f.tmax_median_c).filter(Number.isFinite);
  const cross = `Across ${st.families.length} independent families (one value per family): daily ≥ 5 mm summaries ${st.families.map(f => `${f.family} ${fmt(f.ge5_pct, '%')}`).join(', ')}, a spread of ${fmt(Math.max(...famP) - Math.min(...famP), 'points')}; max-temperature family medians spread ${fmt(Math.max(...famT) - Math.min(...famT), '°C')}. The frozen narr-1 wording calls family probabilities "similar" when they lie within 20 percentage points; that threshold is under review as a separate proposal (narr-2).`;
  const i1 = P(1).findIndex(l => /model-family summaries/.test(l));
  P(1).splice(i1 + 1, 0, within.length ? `Within-family disagreement (members of one family are not independent evidence): ${within.join('; ')}.` : 'Within-family disagreement: one ensemble per family in this version, so none to report.', cross);
  P(1).splice(P(1).findIndex(l => /^Lead /.test(l)) + 1, 0, 'No forecast-skill claim is made: DWIE accuracy is awaiting Phase 7 validation, and probabilities are raw member fractions. Statements about lead time (for example "little day-to-day skill") are general expectations from published verification, not DWIE measurements.');
  const i8 = P(8).findIndex(l => /^Independent families:/.test(l));
  P(8).splice(i8, 0, 'Same-family comparisons above describe disagreement inside a family and are never counted as agreement or as independent support; independent agreement is assessed across families only (part 1).');
  // R7: no offshore → inland attribution without linkage evidence (parts 11 and 13)
  const att = offshoreAttribution({});
  P(11).push(`Offshore pressure minima are not linked to inland rainfall here: that would need ${att.missing.join('; ')}. None of these is in this record (pressure-level profiles and gridded fields were not retrieved for it).`);
  const i13 = P(13).findIndex(l => /Heavy rain \(≥ 25 mm\)/.test(l));
  if (i13 >= 0) P(13)[i13] = P(13)[i13].replace('Heavy rain (≥ 25 mm)', 'Daily rainfall of 25 mm or more (calendar-day accumulation)')
    .replace(', and lower offshore minima where models currently disagree at scenario level;', ', and by deep moisture and inland lift once profiles are available;');
  P(13).splice(P(13).findIndex(l => /^Competing scenarios/.test(l)) + 1, 0,
    '   (All rainfall thresholds here are daily accumulations, not rainfall intensity: 25 mm in a day says nothing about intense short-duration rain, flash flooding or the heavy-rainfall criteria used in warnings. Sub-daily intensity is not assessed.)',
    '   (Offshore pressure changes are not used as evidence for any inland rainfall scenario without physical linkage evidence; see part 11.)');
  P(13).forEach((l, k) => { P(13)[k] = l.replace(/^   heavy rain \(≥ 25 mm\)/, '   heavy rain (≥ 25 mm daily accumulation)'); });

  // R2: appendix A with change causes; R3 rounding
  const appendices = r.appendices.map(a => ({ ...a, lines: [...a.lines] }));
  const A = appendices.find(a => a.id === 'A');
  if (A && opts.evolution) {
    const causes = opts.evolution.changes.flatMap(c => [...(c.dropped_scenarios || []).map(d => ({ c, s: d.alternative, kind: 'no longer supported' })), ...(c.emerging_scenarios || []).map(s => ({ c, s, kind: 'new' }))])
      
      .map(({ c, s, kind }) => { const k = scenarioChangeCause(c, s, { history: opts.history || [], place, day }); return `${c.from} → ${c.to}, ${kind}: ${s} — cause: ${k.cause} (${k.detail})`; });
    A.lines = A.lines.map(l => l.replace(/^   No longer supported: (.*?) — /, '   No longer supported: $1 — concurrent changes (context, not causes): '));
    A.lines.push('Scenario changes by cause (new forecast information / source composition / threshold crossing / relative classification):', ...causes.map(x => `   ${x}`));
  }
  const B = appendices.find(a => a.id === 'B');
  appendices.push({ id: 'C', title: 'Presentation refinements in report15-3', lines: [...REFINEMENTS, 'Numbers, aggregation rules, thresholds and classifications are those of the frozen record (unchanged).'] });
  if (B) B.lines = [...CORRECTIONS_2, ...B.lines.filter(l => !CORRECTIONS_2.includes(l))];

  const tidy = (l) => tidyNumbers(l);
  for (const p of parts) p.lines = p.lines.map(tidy);
  for (const a of appendices) a.lines = a.lines.map(tidy);
  const header = { ...r.header, methodology: { ...r.header.methodology, report: REPORT_VERSION } };
  const text = tidy(['EXPERIMENTAL — independent investigation, not an official forecast', `${header.place} · ${day} · ${header.investigation_id} · issued ${header.issue_utc}`, `Methods: ${Object.values(header.methodology).filter(Boolean).join(', ')} (presentation refinements only; no skill claim)`, '',
    ...parts.flatMap(p => [`${p.n}. ${p.title}`, ...p.lines.map(l => `   ${l}`), '']),
    ...appendices.flatMap(a => [`Appendix ${a.id}. ${a.title}`, ...a.lines.map(l => `   ${l}`), '']),
    ...(r.after_freeze.length ? ['After the freeze (not part of the frozen forecast):', ...r.after_freeze.map(a => `   ${a.utc} ${a.kind}: ${a.text}`), ''] : []),
    r.text.split('\n').find(l => l.startsWith('Source manifest:')), r.text.split('\n').find(l => l.startsWith('Annotations:'))].join('\n'));
  return { ...r, version: REPORT_VERSION, header, parts, appendices, text };
}
