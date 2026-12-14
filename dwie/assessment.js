// DWIE assessments (Phase 2B): replaces the Phase 1 evidence tally as the summary of an investigation. The tally is
// kept, labelled exploratory. Owner requirement (14 Dec 2026): counting supporting findings is not a probability or a
// verdict; correlated findings must not be counted as independent; a decisive contradiction in a necessary
// ingredient is not outweighed by many supports elsewhere; initiation, organisation, severity, displacement and
// suppression are assessed separately.
//
// Method (exploratory, unvalidated): evidence items are grouped into ingredients; items in one correlation group
// (e.g. SB, ML, MU and entraining CAPE are one instability group) give ONE group judgement. Initiation needs every
// necessary ingredient (moisture, instability, lift) and no decisive suppression. Each item's contribution is
// recorded for later feature ablation.

const GROUPS = [
  { test: /instability|entrainment|hail growth/, ingredient: 'instability', group: 'parcel_buoyancy' },
  { test: /inhibition/, ingredient: 'inhibition', group: 'inhibition' },
  { test: /mid-level dry air|moisture at 700/, ingredient: 'moisture', group: 'mid_level_moisture' },
  { test: /surface dew point/, ingredient: 'moisture', group: 'surface_moisture' },
  { test: /regional convergence|moisture-flux convergence|ascent at 700|lift fields/, ingredient: 'lift', group: 'regional_lift' },
  { test: /shear/, ingredient: 'organisation', group: 'shear' },
  { test: /focus elsewhere/, ingredient: 'displacement', group: 'displacement' },
  { test: /model disagreement|source not available|profile|station observations|radiosonde|radar|supplementary/, ingredient: 'uncertainty', group: 'uncertainty' },
];
export const NECESSARY = Object.freeze(['moisture', 'instability', 'lift']);

export function groupOf(e) {
  const g = GROUPS.find(x => x.test.test(e.factor));
  return g ? { ingredient: g.ingredient, group: g.group } : { ingredient: 'other', group: 'other' };
}

function judge(items) {
  const s = items.filter(e => e.stance === 'supports').length, c = items.filter(e => e.stance === 'contradicts').length;
  if (!items.length || items.every(e => e.stance === 'missing')) return 'unknown';
  if (c && !s) return 'contradicts';
  if (s && !c) return 'supports';
  if (s && c) return 'mixed';
  return 'neutral';
}

/**
 * @param {object} inv the output of investigate() (Phase 1), whose evidence items carry factor and stance.
 * @param {object} [extra] {severity: [{factor, stance, value, unit}], night: {...}} optional Phase 2 inputs
 */
export function assess(inv, extra = {}) {
  const contributions = [];
  const groups = {};
  for (const e of inv.evidence) {
    const g = groupOf(e);
    (groups[g.group] ??= { ingredient: g.ingredient, items: [] }).items.push(e);
  }
  const groupJudgement = Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, { ingredient: v.ingredient, items: v.items.length, judgement: judge(v.items),
    models: [...new Set(v.items.flatMap(e => e.source_ids))].length }]));
  const ing = (name) => Object.values(groupJudgement).filter(g => g.ingredient === name);
  const ingredientState = (name) => {
    const gs = ing(name); if (!gs.length || gs.every(g => g.judgement === 'unknown')) return 'unknown';
    if (gs.some(g => g.judgement === 'contradicts')) return 'limiting';
    if (gs.some(g => g.judgement === 'mixed')) return 'mixed';
    if (gs.every(g => g.judgement === 'supports')) return 'favourable';
    return gs.some(g => g.judgement === 'supports') ? 'partly favourable' : 'neutral';
  };
  const necessary = Object.fromEntries(NECESSARY.map(n => [n, ingredientState(n)]));
  const limiting = NECESSARY.filter(n => necessary[n] === 'limiting');
  const inhibition = ingredientState('inhibition');
  const initiation = limiting.length ? { status: 'limited', limiting_factors: limiting }
    : NECESSARY.every(n => ['favourable', 'partly favourable'].includes(necessary[n])) ? { status: inhibition === 'limiting' ? 'limited' : 'favourable', limiting_factors: inhibition === 'limiting' ? ['inhibition'] : [] }
    : { status: 'mixed', limiting_factors: NECESSARY.filter(n => ['mixed', 'unknown', 'neutral'].includes(necessary[n])) };
  const organisation = { status: ({ supports: 'favourable', contradicts: 'limited', mixed: 'mixed' })[groupJudgement.shear?.judgement] || 'unknown', note: 'conditional on initiation' };
  const sev = extra.severity || [];
  const severity = { status: sev.length ? (sev.some(x => x.stance === 'supports') ? 'possible' : 'not indicated') : 'unknown', signals: sev, note: 'conditional on initiation; hail size is not validated' };
  const displacement = { status: groupJudgement.displacement?.judgement === 'supports' ? 'signalled' : 'not signalled', note: 'another area out-ranking the target on instability and convergence' };
  const suppression = { status: limiting.length || inhibition === 'limiting' ? 'signalled' : 'not signalled', mechanisms: [...limiting, ...(inhibition === 'limiting' ? ['inhibition'] : [])] };
  for (const e of inv.evidence) {
    const g = groupOf(e);
    const assessment = g.ingredient === 'organisation' ? 'organisation' : g.ingredient === 'displacement' ? 'displacement' : g.ingredient === 'inhibition' ? 'suppression' : 'initiation';
    contributions.push({ evidence_id: e.evidence_id, assessment, ingredient: g.ingredient, correlation_group: g.group, stance: e.stance, rule_status: e.rule_status });
  }
  const tally = inv.scenarios;
  return { method: 'ingredients with correlation groups (exploratory; not a probability)', necessary_ingredients: necessary, groups: groupJudgement,
    initiation, organisation, severity, displacement, suppression, contributions,
    exploratory_tally: tally, tally_warning: 'The Phase 1 tally counts correlated findings separately and is kept only for comparison: it favoured development on 10 Dec, when local initiation failed.' };
}
