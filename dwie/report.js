// DWIE deterministic report (Phase 1): renders an investigation as Markdown. No AI text, no verdict, no probability.
const aest = (utc) => (utc ? new Date(Date.parse(utc) + 10 * 3600e3).toISOString().slice(0, 16).replace('T', ' ') + ' AEST' : '');
const num = (v, unit) => (Number.isFinite(v) ? `${Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10}${unit ? ' ' + unit : ''}` : '');

export function renderReport(r, { title } = {}) {
  const L = [];
  L.push(`# ${title || `DWIE investigation: ${r.area}, ${r.target_day_aest}`}`, '');
  L.push(`Engine ${r.engine_version}. Data cut-off ${aest(r.cutoff_utc)}: nothing published after it was used.`, '');
  L.push(`Runs used: ${r.runs.map(x => `${x.model} ${x.init_utc} (${x.issuance})`).join('; ')}. ${r.independence}.`, '');
  L.push('Every rule below is **exploratory**: a standard ingredient or a Phase 0 hypothesis, not validated forecast skill. This report lists evidence; it does not forecast.', '');

  L.push('## Scenarios', '', '| Scenario | Evidence for | Evidence against | Missing |', '| --- | --- | --- | --- |');
  for (const s of r.scenarios) L.push(`| ${s.summary} | ${s.supports} | ${s.contradicts} | ${s.missing} |`);
  L.push('');

  const section = (head, stance) => {
    const rows = r.evidence.filter(e => e.stance === stance);
    L.push(`## ${head}`, '');
    if (!rows.length) { L.push('None.', ''); return; }
    L.push('| Factor | Scenario | Value | Source | Valid | Rule | Detail |', '| --- | --- | --- | --- | --- | --- | --- |');
    for (const e of rows) L.push(`| ${e.factor} | ${e.scenario} | ${num(e.value, e.unit)} | ${e.source_ids.join(', ')} | ${aest(e.valid_utc)} | ${e.rule} | ${e.detail || ''} |`);
    L.push('');
  };
  section('Supporting evidence', 'supports');
  section('Contradictory evidence', 'contradicts');
  section('Missing evidence', 'missing');
  section('Context', 'context');

  L.push('## Model disagreement', '');
  if (!r.disagreement.length) L.push('Only one model available.', '');
  else {
    L.push('| Variable | Values | Spread | Flagged | Families |', '| --- | --- | --- | --- | --- |');
    for (const d of r.disagreement) L.push(`| ${d.variable} | ${Object.entries(d.values).map(([m, v]) => `${m} ${num(v)}`).join(', ')} | ${num(d.spread, d.unit)} | ${d.large ? 'yes' : 'no'} | ${d.independent_families ? 'different' : 'same'} |`);
    L.push('');
  }
  L.push('## Changes between forecast cycles', '');
  if (!r.cycle_changes.length) L.push('No earlier run of the same model was available.', '');
  else {
    L.push('| Model | Variable | Place | Valid | From run | To run | Change |', '| --- | --- | --- | --- | --- | --- | --- |');
    for (const c of r.cycle_changes) L.push(`| ${c.source_id} | ${c.variable} | ${c.place} | ${aest(c.valid_utc)} | ${c.from_init_utc} | ${c.to_init_utc} | ${num(c.from_value)} -> ${num(c.to_value)} (${c.change > 0 ? '+' : ''}${c.change}) |`);
    L.push('');
  }
  return L.join('\n');
}
