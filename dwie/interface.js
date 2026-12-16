// Phase 4O: read-only response structures for the future Investigation interface (Phase 6). Nothing here touches the
// production Android or web apps. The narrative is deterministic (no AI text service, no API keys). The planned
// 15-part report architecture is kept for Phase 6; its part list is not in the repository, so it is not redefined here.
export const SECTIONS = Object.freeze(['overview', 'synoptic', 'profiles_and_soundings', 'conventional_models', 'ai_models', 'ensembles', 'regional_triggers', 'severe_weather_evidence',
  'observations', 'satellite_and_radar', 'tropical', 'extended_evolution', 'independent_vs_bom', 'external_forecast_investigation', 'scientific_accuracy', 'source_health', 'resource_consumption', 'full_report']);
export const CONTROLS = Object.freeze(['location', 'date', 'model_cycle']);

/** Every scientific chart must carry model, valid, init, resolution, units and limitations. */
export function chartSpecOk(c) {
  const missing = ['model', 'valid_utc', 'init_utc', 'resolution', 'units', 'limitations'].filter(k => c?.[k] === undefined || c?.[k] === null || c?.[k] === '');
  return { ok: missing.length === 0, missing };
}

const notYet = (why) => ({ status: 'not available', reason: why });
/** Build the read-only view from a frozen Christmas-style investigation record. */
export function investigationView(inv, { place, officialWarnings = null, ledger = null, bomComparison = null } = {}) {
  const s = inv.synthesis?.[place]; if (!s) throw new Error(`no synthesis for ${place}`);
  const cycles = inv.model_cycles || {};
  const view = {
    experimental: true, label: 'EXPERIMENTAL — independent investigation, not an official forecast',
    controls: { location: { value: place, options: Object.keys(inv.places || {}) }, date: { value: inv.target }, model_cycle: { value: cycles, note: 'per-model initialisation times' } },
    freshness: { created_utc: inv.created_utc, inputs_cutoff_utc: inv.inputs_cutoff_utc, frozen: true },
    conclusion: s.leading, confidence_overall: s.confidence,
    supporting: [s.leading], limiting: inv.warnings || [], alternatives: s.alternatives || [],
    model_disagreement: inv.scenario_comparison ? { kinds: inv.scenario_comparison.kind, displacement: inv.scenario_comparison.displacement } : notYet('no scenario comparison'),
    confidence_by_dimension: inv.confidence ?? notYet('built before Phase 4 confidence module'),
    regional_maps: notYet('gridded pilot not approved'),
    official_warnings: { source: 'Bureau of Meteorology', authoritative: true, displayed_separately: true, items: officialWarnings ?? [], note: 'Official warnings are shown apart from experimental conclusions.' },
    sections: Object.fromEntries(SECTIONS.map(k => [k, notYet('populated in Phase 6')])),
  };
  view.sections.overview = { status: 'ok', conclusion: view.conclusion, lead_days: s.lead_days };
  view.sections.ensembles = { status: 'ok', families_ge5mm_percent: s.families_ge5mm_percent, probability_type: 'raw member fractions (uncalibrated)' };
  view.sections.tropical = { status: 'ok', pressure: inv.scenario_comparison?.pressure ?? null };
  view.sections.independent_vs_bom = bomComparison ?? { status: 'pending', reason: 'BOM forecast not yet retrieved (only after the freeze)' };
  view.sections.scientific_accuracy = { status: 'not available', reason: 'no validated accuracy before Phase 7' };
  view.sections.resource_consumption = ledger ? { status: 'ok', ...ledger } : notYet('ledger snapshot not attached');
  view.copy_summary = `${inv.places[place]}, ${inv.target} (experimental, ${s.confidence} confidence): ${s.leading}${s.alternatives?.length ? ` Alternatives: ${s.alternatives.slice(0, 2).join('; ')}.` : ''}`;
  view.copy_full = [view.label, view.copy_summary, ...(inv.warnings || []).map(w => `- ${w}`)].join('\n');
  return view;
}

// Phase 5: read-only view of a saved target across its frozen versions (evolution charts, persistence, claims layer).
export function targetView(target, versions, { place, evolutionRows = [], persistence = null, claimComparisons = [] } = {}) {
  const latest = versions.at(-1), s = latest?.synthesis?.[place];
  if (!s) throw new Error(`no synthesis for ${place}`);
  const series = (variable, unit) => ({ model: 'ensemble families (per source)', valid_utc: target.focus_day, init_utc: versions.map(v => `${v.version}: ${[...new Set(Object.values(v.model_cycles || {}))].join(', ')}`).join(' | '),
    resolution: 'native model grids, point sampled', units: unit, limitations: 'raw member fractions or medians; uncalibrated; small sample of versions', variable });
  return { experimental: true, label: 'EXPERIMENTAL — saved target investigation, not an official forecast', target: { id: target.id, name: target.name, days: target.days_aest, focus_day: target.focus_day, hazards: target.hazards },
    versions: versions.map(v => ({ version: v.version, created_utc: v.created_utc, cycles: v.model_cycles })), latest: { statement: s.lead_statement ?? s.leading, alternatives: s.alternatives, confidence: s.confidence },
    charts: [series('tmax_median_c', '°C'), series('rain_ge5_pct', '% (raw)')],
    what_changed: evolutionRows.filter(r => r.place === place && r.classification !== 'no material change').map(r => ({ from: r.from_version, to: r.to_version, source: r.source_id, variable: r.variable, from_value: r.from_value, to_value: r.to_value, classification: r.classification })),
    persistence: persistence ?? notYet('fewer than two versions'),
    external_claims: { layer: 'comparison only — never an input to this investigation', items: claimComparisons },
    official: { status: 'shown separately', note: 'Official forecasts and warnings are authoritative and are compared only after a version is frozen.' },
    accuracy: { status: 'not available', reason: 'no validated accuracy before Phase 7' } };
}
