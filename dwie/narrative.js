// Phase 5M: deterministic investigation narrative (no AI text service, no API key). Ten fixed parts; every part is
// filled from recorded evidence or says what is missing. Raw ensemble numbers are labelled uncalibrated; model agreement
// is never presented as demonstrated accuracy; alternatives are all listed.
export const NARRATIVE_VERSION = 'narr-1';
export const PARTS = Object.freeze(['most likely broad scenario', 'supporting evidence', 'limiting evidence', 'competing scenarios', 'model disagreement', 'source limitations',
  'observation limitations', 'confidence by dimension', 'what has changed', 'what would change the assessment']);

/** Alternatives present in the previous version but gone now: explained, never silently dropped. */
export function droppedAlternatives(prevAlts = [], nowAlts = [], evolutionRows = []) {
  const key = (a) => a.replace(/[\d.]+\s*(°C|%|mm)/g, '#').replace(/\s+/g, ' ').trim();
  const now = new Set(nowAlts.map(key));
  return prevAlts.filter(a => !now.has(key(a))).map(a => {
    const src = (a.match(/(ecmwf_\w+|gfs_\w+|ncep_\w+|cmc_\w+|google_\w+)/) || [])[1];
    const rows = src ? evolutionRows.filter(r => r.source === src && r.classification !== 'no material change') : [];
    return { alternative: a, status: 'no longer supported in this version',
      why: rows.length ? rows.map(r => `${r.variable.replace(/_/g, ' ')} ${r.from} → ${r.to} (${r.classification})`).join('; ') : 'the supporting model output changed or no longer meets the listing threshold (see the evolution record)' };
  });
}

export function buildNarrative({ place, placeName, synthesis, warnings = [], missing = [], scenario = null, confidence = [], evolution = null, dropped = [], leadText = null, observations = 'none at this lead' }) {
  const s = synthesis;
  const conf = confidence.filter(c => c.level).map(c => `${c.dimension}: ${c.level}`);
  const parts = {
    'most likely broad scenario': leadText ?? s.leading,
    'supporting evidence': s.supporting?.length ? s.supporting : [s.leading],
    'limiting evidence': s.limiting?.length ? s.limiting : warnings.filter(w => /lead|cycle|missing|not reach/i.test(w)),
    'competing scenarios': s.alternatives?.length ? s.alternatives : ['none above the listing thresholds'],
    'model disagreement': scenario ? [`${scenario.kind.scenario} scenario-level and ${scenario.kind.numerical} numerical differences between deterministic models`, ...scenario.displacement.slice(0, 3).map(d => `${d.a} vs ${d.b} (${d.type})`)] : ['not assessed'],
    'source limitations': [...warnings, ...missing].length ? [...new Set([...warnings, ...missing])] : ['none recorded'],
    'observation limitations': [observations],
    'confidence by dimension': conf.length ? conf : ['not assessed'],
    'what has changed': evolution ? [...evolution.lines, ...dropped.map(d => `No longer supported: ${d.alternative} — ${d.why}`), ...(evolution.not_forecast_changes.length ? [`Not forecast changes: ${evolution.not_forecast_changes.join('; ')}`] : [])] : ['first version: no earlier comparison'],
    'what would change the assessment': ['a later model cycle shifting the family medians or the share of wet members', 'observations closer to the date (moisture, onshore flow, pressure trends)', 'gridded convergence and moisture-flux fields (pilot not approved)', 'an observed sounding (blocked by access)'],
  };
  const text = [`${placeName} — ${parts['most likely broad scenario']}`, ...PARTS.slice(1).map(p => `${p[0].toUpperCase() + p.slice(1)}: ${(Array.isArray(parts[p]) ? parts[p] : [parts[p]]).join(' · ')}`)].join('\n');
  return { version: NARRATIVE_VERSION, place, parts, text, labels: { probabilities: 'raw ensemble member fractions (uncalibrated)', agreement: 'model agreement is not demonstrated accuracy' } };
}
