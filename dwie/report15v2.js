// Phase 7B report audit: report15-2, a presentation-corrected renderer for the adopted 15-part report. It reads the
// same frozen records as report15-1 (kept unchanged in report15.js for reproduction) and changes LABELS and LAYOUT
// only. Every number is either taken from the frozen record or recomputed with the identical frozen rule (the same
// quantile function as tools/dwie/target-investigate.mjs, sha 1a4f3b15…), and tests check that the recomputed values
// equal the frozen wording. No aggregation method, threshold or weight is changed here; proposed method changes are
// listed in docs/dwie/phase7b/REPORT-AUDIT.md and await owner approval.
import { fmt, val } from './contracts.js';
import { synopticScreen, modelsScreen, ensembleScreen, triggersScreen, confidenceScreen, officialLayer } from './screens.js';
import { tropicalScreen, bomScreen } from './evidence-ui.js';
import { PARTS, SPEC_NOTE } from './report15.js';
import { SOURCES } from './registry.js';
import { summaryStats, q } from './summarystats.js';
export { summaryStats, q };

export const REPORT_VERSION = 'report15-2';
export const CORRECTIONS = Object.freeze([
  'P1 Probability ranges: individual-ensemble values and model-family summaries are reported separately; "by model family" no longer labels individual-ensemble ranges.',
  'P1 The headline maximum, minimum and rain median are labelled with their actual derivation (median of individual non-research ensemble medians, equal weight per ensemble), not "family medians".',
  'P1 The central range is labelled as the median of the ensembles\' P10 and P90 values, and P10–P90 is explained; it is not called a member range.',
  'P1/P10 The contribution of research-only guidance (WeatherNext 2) to every summary statistic is stated.',
  'P2/P11 Pressure values are labelled as minima with their time windows; offshore minima cover the whole fetched period, not only the focus day.',
  'P3/P4 Daily maxima of dew point and CAPE are shown with their model and time; the report states when they do not coincide.',
  'P8 Conventional and AI deterministic values are shown side by side, with family-dependence notes; no AI value is counted as an independent opinion.',
  'P8/P10 Each model\'s actual rainfall window and native time step are shown.',
  'P14 The frozen confidence dimension "ensemble spread" is shown as confidence in the ensemble information; spread magnitude is reported separately in physical units.',
  'P6/P14 Missing evidence is classified by cause: approval restriction, incomplete implementation, forecast horizon, source does not provide, unavailable source, or sequence rule.',
  'P13 Competing scenarios are listed with the frozen evidence for each and what would strengthen or weaken it (no new probabilities).',
  'Appendix A Forecast evolution and persistence (evo-1) are included in the exported report.',
]);
export const UNCHANGED_METHODS = Object.freeze(['acc-align-1', 'ens-stats-1', 'evo-1', 'narr-1', 'severe thresholds (unchanged)', 'family-independence rule', 'raw uncalibrated probabilities']);


/** Missing-evidence causes. */
export const CAUSES = Object.freeze({ approval: 'approval restriction', implementation: 'incomplete implementation', horizon: 'forecast horizon', variable: 'source does not provide the variable', unavailable: 'unavailable source', sequence: 'sequence rule' });
const INGREDIENT_CAUSE = {
  'Moisture depth': ['implementation', 'the target investigation does not request pressure-level profiles, which mdepth-1 needs; observed soundings are not retrieved (IGRA2 fetch awaiting approval and permitted access)'],
  'Surface heating': ['implementation', 'hourly cloud is not requested by the target investigation'],
  'Capping (CIN)': ['implementation', 'needs a model profile; the target investigation does not request pressure levels'],
  'Elevated instability': ['implementation', 'needs a model profile; the target investigation does not request pressure levels'],
  'Wind shear': ['implementation', 'needs a wind profile; the target investigation does not request pressure levels'],
  'Terrain-related lifting': ['implementation', 'terrain-day-1 covers daytime point diagnostics only; no lifting diagnostic is implemented for this record'],
  'Convergence': ['approval', 'needs gridded fields; the gridded pilot is not approved'],
  'Moisture-flux convergence': ['approval', 'needs gridded fields; the gridded pilot is not approved'],
  'Frontal lifting': ['approval', 'needs gridded fields; the gridded pilot is not approved'],
};
export const causeOf = (ingredient) => { const k = Object.keys(INGREDIENT_CAUSE).find(n => ingredient.startsWith(n)); return k ? { cause: CAUSES[INGREDIENT_CAUSE[k][0]], detail: INGREDIENT_CAUSE[k][1] } : null; };

const nameOf = (id) => SOURCES.find(s => s.id === id)?.name ?? id;
const isAI = (id) => /aifs|aigfs|aigefs|weathernext|graphcast|pangu/i.test(id);
const pct = (x) => fmt(x, '%');
const win = (w) => w ? `${w.start_aest}–${w.end_aest} AEST` : 'window not recorded';

export function buildReport2(inv, { target = null, place, observations = null, updates = [], officialWarnings = null, bom = null, evolution = null, annotations = null } = {}) {
  const day = inv.target, s = inv.synthesis?.[place]; if (!s) throw new Error(`no synthesis for ${place}`);
  const syn = synopticScreen(inv, { place, day }), mod = modelsScreen(inv, { place, day }), ensS = ensembleScreen(inv, { place, day }), trg = triggersScreen(inv, { place, day }), conf = confidenceScreen(inv);
  const tro = tropicalScreen({ inv }), cmp = bomScreen(inv, bom), off = officialLayer(officialWarnings), st = summaryStats(inv, { place, day });
  const placeName = inv.places?.[place] ?? target?.places?.find(p => p.id === place)?.name ?? place;
  const detIds = Object.keys(inv.deterministic || {}), det = (id) => inv.deterministic[id].places?.[place]?.[day];
  const ann = (id) => annotations?.deterministic?.[id]?.places?.[place]?.[day] ?? null;
  const ensDay = (id) => inv.ensembles[id]?.places?.[place]?.days?.[day];
  const stepTxt = (id, step) => { const a = ann(id); return `${step ? `${step}-hourly` : 'step not recorded'}${a?.first_step_aest ? `, instantaneous values at ${a.first_step_aest.slice(11)}–${a.last_step_aest.slice(11)} AEST` : ''}`; };
  const famCount = st.families.map(f => `${f.family} ${f.ensembles.length}`).join(', ');
  const researchNote = st.research_excluded.length ? `${st.research_excluded.map(nameOf).join(', ')} (research only): excluded from every summary statistic above and from the family summaries; shown separately in parts 10 and 13.` : 'No research-only guidance in this version.';
  const ingr = (name) => trg.ingredients.find(i => i.ingredient.startsWith(name));
  const missingLine = (i) => { const c = causeOf(i.ingredient); return `${i.ingredient.replace(/ \(.*\)$/, '')}: not available — ${c ? `${c.cause}: ${c.detail}` : i.basis}`; };

  // ---- part 1
  const T = st.tmax_c, coincide = st.one_ensemble_per_family ? ' With one ensemble per family this equals the median of family medians.' : ` This is not a median of family medians (ensembles per family: ${famCount}).`;
  const p1 = [
    `Statistics are from the frozen ${inv.version} record (${inv.numeric_methods?.id ?? 'acc-align-1+ens-stats-1'}). Renderer ${REPORT_VERSION} corrects labels only; the frozen wording is kept in part 15.`,
    `Maximum temperature ${fmt(T.value, '°C')}: ${T.derivation}.${coincide}`,
    `Central range ${fmt(T.central_lo)}–${fmt(T.central_hi, '°C')}: ${T.range_derivation}.`,
    'P10–P90: in one ensemble, 10 % of members lie below the P10 value and 10 % above the P90 value, so the interval holds the central 80 % of that ensemble\'s members. These are raw member statistics, not calibrated probabilities.',
    `Minimum temperature near ${fmt(st.tmin_c.value, '°C')}: ${st.tmin_c.derivation}.`,
    `Raw chance of 5 mm or more, individual ensembles: ${pct(st.ge5_individual.lo)} to ${pct(st.ge5_individual.hi)} (${st.ge5_individual.values.map(x => `${x.id} ${pct(x.v)}`).join(', ')}).`,
    `Raw chance of 5 mm or more, model-family summaries: ${pct(st.ge5_family.lo)} to ${pct(st.ge5_family.hi)} (${st.families.map(f => `${f.family} ${pct(f.ge5_pct)}`).join(', ')}); each is the ${st.ge5_family.derivation}.`,
    `Rain median ${fmt(st.rain_median_mm.value, 'mm')}: ${st.rain_median_mm.derivation}.`,
    researchNote,
    `Lead ${fmt(s.lead_days, 'days')}. Overall confidence ${s.confidence ?? 'not assessed'}: this rates the evidence, not the size of the ensemble spread (part 14).`,
    ...(s.supporting || []).map(x => `Supporting (frozen narrative${/similar raw chances/.test(x) ? '; rule: family summaries within 20 percentage points' : ''}): ${x}`),
    ...(s.limiting || []).map(x => `Limiting (frozen narrative): ${x}`),
    evolution ? 'Changes since earlier versions: Appendix A.' : inv.version === 'v1' ? 'First frozen version: no earlier versions to compare.' : 'Earlier versions: not supplied to this renderer.',
  ];

  // ---- part 2
  const offWin = (id) => annotations?.deterministic?.[id]?.offshore_window;
  const anyOff = detIds.map(offWin).find(Boolean);
  const fetchWin = anyOff ? `${anyOff.first_step_aest}–${anyOff.last_step_aest} AEST (last step varies by model)` : target?.fetch ? `fetch dates ${target.fetch.start_date} to ${target.fetch.end_date} (UTC)` : 'fetched period (window not recorded)';
  const p2 = [
    `Minimum mean sea-level pressure at ${placeName} during ${day} AEST (lowest value among each model's native steps in that day): ${detIds.map(id => `${id} ${fmt(det(id)?.msl_min, 'hPa')} (${stepTxt(id, det(id)?.step_h)})`).join('; ')}.`,
    `Offshore minimum pressure is the lowest value over the whole fetched period, ${fetchWin}, not only ${day}:`,
    ...syn.evolution.map(e => `   ${e.point}: ${e.kind}; minima ${e.values.map(v => `${v.source} ${fmt(v.hpa, 'hPa')}`).join(', ')}; spread of minima ${fmt(e.spread_hpa, 'hPa')}.`),
    `Fronts, troughs, jets, moisture transport: not available — ${CAUSES.approval}: ${syn.fronts.reason}.`, syn.rule,
  ];

  // ---- parts 3, 4 (no implied simultaneity)
  const dpMax = detIds.map(id => ({ id, v: val(det(id)?.dew_point_max), a: ann(id)?.dew_point_max })).filter(x => x.v !== null).sort((a, b) => b.v - a.v)[0] ?? null;
  const capeMax = detIds.map(id => ({ id, v: val(det(id)?.cape_max), a: ann(id)?.cape_max })).filter(x => x.v !== null).sort((a, b) => b.v - a.v)[0] ?? null;
  const tdI = ingr('Surface moisture'), cpI = ingr('Instability');
  const p3 = [dpMax ? `Highest daily maximum dew point: ${fmt(dpMax.v, '°C')} (${dpMax.id}${dpMax.a ? `, ${dpMax.a.aest} AEST` : ', time not recorded'}); ${tdI.stance} against the unchanged severe thresholds, judged on its own.` : `Surface moisture: not available — ${CAUSES.variable} in any deterministic model here.`,
    `Daily maximum dew point by model: ${detIds.map(id => `${id} ${fmt(det(id)?.dew_point_max, '°C')}${(det(id)?.missing || []).includes('dew_point_2m') ? ` (${CAUSES.variable})` : ''}`).join('; ')}.`,
    missingLine(ingr('Moisture depth'))];
  let timing = 'Timing of the maxima is not recorded for this version, so the report cannot say whether they coincide; separate daily maxima do not establish simultaneous favourable conditions.';
  if (dpMax?.a && capeMax?.a) timing = dpMax.id === capeMax.id && dpMax.a.aest === capeMax.a.aest
    ? `The CAPE and dew-point maxima coincide (${capeMax.id}, ${capeMax.a.aest} AEST). Coincidence at one point does not establish initiation.`
    : `The CAPE maximum (${capeMax.id}, ${capeMax.a.aest} AEST) and the dew-point maximum (${dpMax.id}, ${dpMax.a.aest} AEST) do not coincide${dpMax.id === capeMax.id ? '' : ' and come from different models'}. At the CAPE maximum the dew point was ${fmt(capeMax.a.dew_point_c_then, '°C')}. Separate daily maxima do not establish simultaneous favourable storm conditions.`;
  const p4 = [capeMax ? `Highest daily maximum deterministic CAPE: ${fmt(capeMax.v, 'J/kg', 0)} (${capeMax.id}${capeMax.a ? `, ${capeMax.a.aest} AEST` : ''}); ${cpI.stance} against the unchanged severe thresholds, judged on its own.` : `Instability (deterministic CAPE): not available — ${CAUSES.variable} in any deterministic model here.`,
    `Daily maximum CAPE by model: ${detIds.map(id => `${id} ${(det(id)?.missing || []).includes('cape') ? `– (${CAUSES.variable})` : fmt(det(id)?.cape_max, 'J/kg', 0)}`).join('; ')}.`,
    timing, missingLine(ingr('Elevated instability'))];

  // ---- part 8: deterministic side by side
  const fam = (id) => SOURCES.find(x => x.id === id)?.family ?? 'unknown';
  const detLine = (id) => { const d = det(id); if (!d) return `${nameOf(id)}: no values for ${day}.`;
    return `${nameOf(id)} [${isAI(id) ? 'AI' : 'conventional'}, ${fam(id)} family, ${inv.model_cycles?.[id] ?? inv.deterministic[id].init_utc}]: max ${fmt(d.tmax, '°C')}, min ${fmt(d.tmin, '°C')}, rain ${fmt(d.rain_mm, 'mm')} (${win(d.rain_window)}${d.rain_exact ? '' : ', shifted to native boundaries'}; ${stepTxt(id, d.step_h)}), max dew point ${fmt(d.dew_point_max, '°C')}, max CAPE ${fmt(d.cape_max, 'J/kg', 0)}, min MSLP ${fmt(d.msl_min, 'hPa')}${d.missing?.length ? `; not provided by the model: ${d.missing.join(', ')}` : ''}.`; };
  const byFam = [...new Set(detIds.map(fam))].map(f => ({ f, ids: detIds.filter(id => fam(id) === f) })).filter(x => x.ids.length > 1);
  const p8 = [...detIds.map(detLine),
    ...byFam.map(x => `Same-family comparison (${x.f}): ${x.ids.map(id => `${id} max ${fmt(det(id)?.tmax, '°C')}, rain ${fmt(det(id)?.rain_mm, 'mm')}`).join(' vs ')}. An AI model and its parent analysis are shown side by side but not counted as independent.`),
    `Not in this investigation: ${mod.conventional.filter(m => !m.in_this_investigation).map(m => `${m.name} (${m.registry_status})`).join('; ')}.`, `Independent families: ${mod.independence.independent_count} (AI models count with their parent analysis family).`];

  // ---- part 10
  const p10 = [`Probabilities are ${ensS.probability_label}.`, ...ensS.families.map(f => { const d = ensDay(f.id), rc = d?.rain_calendar;
    return `${f.id} [${f.family} family; ${f.research_only ? 'research only — excluded from all summary statistics' : 'contributes to the summary statistics'}] ${f.init_utc}, members ${fmt(f.members_returned, '', 0)}/${fmt(f.members_expected, '', 0)}: max median ${fmt(f.tmax_c?.median, '°C')} (P10 ${fmt(f.tmax_c?.p10)}, P90 ${fmt(f.tmax_c?.p90)}), min median ${fmt(f.tmin_c?.median, '°C')}, rain median ${fmt(rc?.median_mm, 'mm')} (P10 ${fmt(rc?.p10_mm)}, P90 ${fmt(rc?.p90_mm)}), raw P(≥5 mm) ${pct(f.exceedance?.ge_5mm?.percent)}, raw P(≥25 mm) ${pct(f.exceedance?.ge_25mm?.percent)}; rain window ${win(rc?.actual)}${rc?.exact ? '' : ' (calendar day shifted to native boundaries)'}, ${d?.step_h ? `${d.step_h}-hourly` : 'step not recorded'} native steps.`; }),
    `Ensemble spread magnitude (physical units, not a confidence level): max-temperature P10–P90 width ${ensS.families.filter(f => f.tmax_c).map(f => `${f.id} ${fmt(f.tmax_c.p90 - f.tmax_c.p10, '°C')}`).join(', ')}.`];

  // ---- part 13: competing scenarios from frozen numbers
  const ensAll = ensS.families.filter(f => f.tmax_c), lab = (f) => `${f.id}${f.research_only ? ' (research)' : ''}`;
  const dry = ensAll.filter(f => (f.exceedance?.ge_5mm?.percent ?? 100) < 20), wet = ensAll.filter(f => (f.exceedance?.ge_5mm?.percent ?? 0) >= 20), heavy = ensAll.filter(f => (f.exceedance?.ge_25mm?.percent ?? 0) > 0);
  const detRain = detIds.map(id => ({ id, v: val(det(id)?.rain_mm) })).filter(x => x.v !== null);
  const famT = st.families.filter(f => Number.isFinite(f.tmax_median_c)).sort((a, b) => a.tmax_median_c - b.tmax_median_c);
  const p13 = ['Frozen alternatives (narr-1 listing thresholds):', ...(s.alternatives?.length ? s.alternatives : ['none above the listing thresholds']).map(a => `   ${a}`),
    'Competing scenarios (frozen numbers only; no new probability is assigned):',
    '   (Grouping level 20 %: the frozen narrative calls a day "mostly dry" only when every ensemble is below 20 %; here 20 % only groups the evidence and classifies nothing.)',
    `   Mostly dry: ensembles below 20 % for ≥ 5 mm: ${dry.map(f => `${lab(f)} ${pct(f.exceedance.ge_5mm.percent)}`).join(', ') || 'none'}; deterministic runs under 1 mm: ${detRain.filter(x => x.v < 1).map(x => `${x.id} ${fmt(x.v, 'mm')}`).join(', ') || 'none'}. Strengthened by wet-member shares falling in later cycles across more than one family; weakened by shares rising.`,
    `   Showers (≥ 5 mm): ensembles at or above 20 %: ${wet.map(f => `${lab(f)} ${pct(f.exceedance.ge_5mm.percent)}`).join(', ') || 'none'}; deterministic runs of 5 mm or more: ${detRain.filter(x => x.v >= 5).map(x => `${x.id} ${fmt(x.v, 'mm')}`).join(', ') || 'none'}. Strengthened by more families above 20 % and by moisture depth once profiles are available; weakened by family summaries converging lower.`,
    `   Heavy rain (≥ 25 mm): ensembles with any members at 25 mm or more: ${heavy.map(f => `${lab(f)} ${pct(f.exceedance.ge_25mm.percent)}`).join(', ') || 'none'}; largest deterministic total ${detRain.length ? (() => { const m = detRain.slice().sort((a, b) => b.v - a.v)[0]; return `${m.id} ${fmt(m.v, 'mm')}`; })() : 'none'}. Strengthened by rising ≥ 25 mm shares in more than one family, deterministic runs converging on large totals, and lower offshore minima where models currently disagree at scenario level; weakened by those shares falling to zero.`,
    famT.length > 1 ? `   Temperature: cooler family ${famT[0].family} (median ${fmt(famT[0].tmax_median_c, '°C')}) versus warmer family ${famT.at(-1).family} (${fmt(famT.at(-1).tmax_median_c, '°C')}). Strengthened or weakened by later cycles moving the families together or apart.` : '   Temperature: one family only.',
    `   Thunderstorms: ${s.thunderstorms ?? 'not assessed'} Assessment would need model profiles (${CAUSES.implementation}), gridded convergence (${CAUSES.approval}) and a shorter lead (${CAUSES.horizon}).`];

  // ---- part 14: confidence, limitations, missing evidence by cause
  const missingByCause = [
    ...trg.ingredients.filter(i => i.value === null).map(i => { const c = causeOf(i.ingredient); return c ? `${c.cause}: ${i.ingredient.replace(/ \(.*\)$/, '')} — ${c.detail}` : null; }).filter(Boolean),
    ...detIds.filter(id => det(id)?.missing?.length).map(id => `${CAUSES.variable}: ${id} lacks ${det(id).missing.join(', ')} (shown as missing, never filled from another model)`),
    ...(inv.warnings || []).filter(w => /not reaching/.test(w)).map(w => `${CAUSES.horizon}: ${w.replace(/^Ensembles not reaching/, 'ensembles not reaching')}`),
    `${CAUSES.horizon}: observations at the target time do not exist yet (prospective investigation)`,
    `${CAUSES.approval}: observed soundings (IGRA2 fetch awaiting approval and permitted access); NCI radar (licence and resource approval)`,
    `${CAUSES.sequence}: the official BOM forecast is compared only after the freeze`];
  const p14 = [...conf.dimensions.map(d => d.dimension === 'ensemble spread' ? `confidence in the ensemble information (frozen dimension "ensemble spread"): ${d.level ?? 'not assessed'} — a confidence rating, not the spread size; spread magnitude is in part 10` : `${d.dimension}: ${d.level ?? 'not assessed'}`),
    ...(inv.warnings || []).map(w => `Limitation: ${w}`), 'Missing evidence by cause:', ...missingByCause.map(m => `   ${m}`), conf.rule];

  // ---- part 15
  const corrected = `Max ${fmt(T.value, '°C')} (median of ${st.ensembles.length} non-research ensemble medians; central range ${fmt(T.central_lo)}–${fmt(T.central_hi, '°C')} = median P10 to median P90), min near ${fmt(st.tmin_c.value, '°C')}; raw chance of ≥ 5 mm ${pct(st.ge5_individual.lo)}–${pct(st.ge5_individual.hi)} by individual ensemble and ${pct(st.ge5_family.lo)}–${pct(st.ge5_family.hi)} by family summary (uncalibrated); rain median ${fmt(st.rain_median_mm.value, 'mm')}.`;
  const p15 = [`Independent conclusion (labels corrected, values as frozen): ${corrected}`, `Frozen wording (report15-1, unchanged in the record): ${s.leading}`,
    `Official warnings: ${off.status}. ${off.note}`, `Official forecast comparison: ${cmp.comparison.status}${cmp.comparison.reason ? ` — ${cmp.comparison.reason}` : ''}.`, 'Scientific accuracy: Awaiting Phase 7 validation.'];

  const body = [p1, p2, p3, p4, [missingLine(ingr('Capping'))], [trg.resolution_note, ...trg.ingredients.filter(i => /Convergence|Moisture-flux|Frontal|Terrain/.test(i.ingredient)).map(missingLine)],
    [missingLine(ingr('Wind shear'))], p8, [...mod.ai.filter(m => m.in_this_investigation).map(m => `${m.name}: parent analysis ${m.parent_analysis}; ${m.independence}.`), 'Deterministic AI values are listed beside the conventional models in part 8.', mod.rule],
    p10, [`Offshore values are minimum pressures over the fetched period (${fetchWin}).`, ...tro.scenarios.map(x => `${x.point}: ${x.note} (minima: ${x.per_model.map(m => `${m.source} ${fmt(m.msl_min_hpa, 'hPa')}`).join('; ')}).`), tro.caution],
    [observations ? `${observations.stations.length} stations summarised.` : `No observations are used in this frozen forecast (${CAUSES.horizon}: prospective investigation).`], p13, p14, p15];

  // ---- appendices
  const appendices = [];
  if (evolution) {
    const pc = evolution.persistence || {};
    appendices.push({ id: 'A', title: 'Forecast evolution and persistence', lines: [
      `Method: ${evolution.method}. Statements below are the frozen wording of each version.`,
      ...evolution.versions.map(v => `${v.version} (${v.created_utc}): ${v.statement}`),
      ...evolution.changes.flatMap(c => [`${c.from} → ${c.to}: ${c.explained?.genuine_count ?? 0} genuine changes${c.newly_available?.length ? `; newly available (not a forecast change): ${c.newly_available.join(', ')}` : ''}`,
        ...(c.explained?.lines || []).map(l => `   ${l}`), ...(c.dropped_scenarios || []).map(d => `   No longer supported: ${d.alternative} — ${d.why}`), ...(c.emerging_scenarios || []).map(a => `   New scenario: ${a}`)]),
      ...(pc.per_source || []).map(p => `Persistence ${p.source}${p.ai ? ' (AI)' : ''}: ${p.classes.join(' → ')}${p.persistent ? ` (${p.persistent})` : ''}${p.flips?.length ? `; flips ${p.flips.join('; ')}` : ''}; max-temperature trend ${fmt(p.tmax_trend_c, '°C')}.`),
      pc.caution ?? 'Persistence caution not recorded.'] });
  }
  appendices.push({ id: 'B', title: `Presentation corrections in ${REPORT_VERSION}`, lines: [...CORRECTIONS, `Scientific methods unchanged: ${UNCHANGED_METHODS.join(', ')}.`] });

  const header = { investigation_id: `${target?.id ?? 'investigation'}:${inv.version}`, issue_utc: inv.created_utc ?? null, valid_period: inv.days ?? [day], focus_day: day, place: placeName,
    methodology: { numeric: inv.numeric_methods?.id ?? 'acc-align-1+ens-stats-1', evolution: inv.evolution_method ?? null, narrative: inv.narrative_method ?? null, report: REPORT_VERSION },
    source_manifest: inv.source_manifest ?? 'not recorded in this version (built before Phase 5 manifests)', annotations: annotations ? `derived from ${annotations.source} (checksum verified)` : 'none for this version', frozen: true };
  const parts = PARTS.map((title, i) => ({ n: i + 1, title, lines: body[i] }));
  const after = updates.map(u => ({ utc: u.utc, kind: u.kind, text: u.text, note: 'added after the freeze; the frozen forecast above is unchanged' }));
  const text = ['EXPERIMENTAL — independent investigation, not an official forecast', `${header.place} · ${day} · ${header.investigation_id} · issued ${header.issue_utc}`, `Methods: ${Object.values(header.methodology).filter(Boolean).join(', ')} (presentation corrections only)`, '',
    ...parts.flatMap(p => [`${p.n}. ${p.title}`, ...p.lines.map(l => `   ${l}`), '']),
    ...appendices.flatMap(a => [`Appendix ${a.id}. ${a.title}`, ...a.lines.map(l => `   ${l}`), '']),
    ...(after.length ? ['After the freeze (not part of the frozen forecast):', ...after.map(a => `   ${a.utc} ${a.kind}: ${a.text}`), ''] : []),
    `Source manifest: ${Array.isArray(header.source_manifest) ? header.source_manifest.map(m => `${m.file} ${m.sha256.slice(0, 12)}`).join('; ') : header.source_manifest}`, `Annotations: ${header.annotations}`].join('\n');
  return { version: REPORT_VERSION, spec_note: SPEC_NOTE, header, parts, appendices, after_freeze: after, text, summary_stats: st };
}
