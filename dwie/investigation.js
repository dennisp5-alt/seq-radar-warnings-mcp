// DWIE deterministic investigation (Phase 1). No AI text, no averaging into a single number, no probabilities.
// It lists the evidence for and against competing scenarios, what is missing, where models disagree and how the
// latest cycle changed things. Every rule is labelled 'exploratory' until Phase 7 validates it on independent events:
// the thresholds are standard ingredients or Phase 0 hypotheses, not tuned skill.
//
// Inputs are values that existed at the data cut-off only (the caller guarantees this; the archive loader and the
// evidence reader both enforce it). Nothing here reads a database or the network.
import { source, relatives } from './registry.js';

export const ENGINE_VERSION = 'dwie-0.1-phase1';

export const SCENARIOS = Object.freeze({
  development: 'Storms develop over the target area',
  organised: 'Storms that develop become organised or severe',
  displaced: 'Storms form elsewhere in the region instead',
  suppressed: 'No storms: something prevents development',
});

// Rule table: [factor, field getter, unit, scenario, supports(v), contradicts(v), rule text]
const RULES = [
  ['instability (mixed-layer CAPE)', p => p.ml?.cape, 'J/kg', 'development', v => v >= 1000, v => v < 250, 'MLCAPE >= 1000 supports; < 250 contradicts'],
  ['inhibition (mixed-layer CIN)', p => p.ml?.cin, 'J/kg', 'development', () => false, v => v <= -100, 'MLCIN <= -100 contradicts; weaker inhibition is context only (Phase 0: storm days had MORE inhibition)'],
  ['entrainment (CAPE left after mixing)', p => p.entraining_sb?.entraining_jkg, 'J/kg', 'development', v => v >= 300, v => v < 150, 'Entraining CAPE >= 300 supports; < 150 contradicts (Phase 0 hypothesis)'],
  ['mid-level dry air (RH 500 hPa)', p => p.rh500, '%', 'development', v => v >= 40, v => v < 20, 'RH500 >= 40% supports; < 20% contradicts (Phase 0 hypothesis)'],
  ['moisture at 700 hPa', p => p.rh700, '%', 'development', v => v >= 60, v => v < 40, 'RH700 >= 60% supports; < 40% contradicts'],
  ['deep-layer shear (0-6 km)', p => p.shear06, 'm/s', 'organised', v => v >= 10, v => v < 5, 'Shear >= 10 m/s supports organisation; < 5 m/s contradicts it'],
  ['hail growth zone buoyancy', p => p.hail_growth_zone?.value, 'J/kg', 'organised', v => v >= 10, () => false, 'Approximate diagnostic; context unless large (not validated against hail size)'],
];

function percentile(sorted, v) {
  if (!sorted?.length || !Number.isFinite(v)) return null;
  let n = 0; for (const x of sorted) if (x <= v) n++;
  return Math.round((100 * n) / sorted.length);
}

const fam = (model) => { try { return source(model === 'ecmwf' ? 'ecmwf_ifs025' : model === 'gfs' ? 'gfs_seamless' : model).family; } catch { return model; } };
const sid = (model) => (model === 'ecmwf' ? 'ecmwf_ifs025' : model === 'gfs' ? 'gfs_seamless' : model);

/**
 * @param {object} inp
 *   target_day_aest, area, place, cutoff_utc, window_valid_utc: ['…03:00Z','…06:00Z'] (peak heating valid times),
 *   runs: [{model, init_utc, issuance}] available at the cut-off (latest first per model),
 *   profiles: [{model, init_utc, valid_utc, station, ...parcel fields}], areas: [{model, init_utc, valid_utc, area, cape_max, conv10_max, mfc_max, w700_min}],
 *   points: [{model, init_utc, valid_utc, station, td2, t2}], climatology: {conv10_max:[], mfc_max:[], w700_min:[]} (sorted),
 *   expected_sources: [registry ids that would ideally be present], supplementary: [normalised independent-eligible items]
 */
export function investigate(inp) {
  const ev = []; let n = 0;
  const add = (e) => ev.push({ evidence_id: `e${String(++n).padStart(3, '0')}`, rule_status: 'exploratory', documented_model_use: false, source_kind: 'model', ...e });
  const latest = {};
  for (const r of inp.runs) if (!latest[r.model] || r.init_utc > latest[r.model].init_utc) latest[r.model] = r;

  // 1. Ingredients at the place, latest run of each model, over the peak window (the strongest value in the window).
  for (const [model, run] of Object.entries(latest)) {
    const ps = inp.profiles.filter(p => p.model === model && p.init_utc === run.init_utc && p.station === inp.place && inp.window_valid_utc.includes(p.valid_utc) && p.ok !== false);
    if (!ps.length) { add({ factor: 'profile', stance: 'missing', scenario: 'development', source_ids: [sid(model)], families: [fam(model)], init_utc: run.init_utc, rule: 'profile required', detail: `No ${model} profile at ${inp.place} in the window` }); continue; }
    for (const [factor, get, unit, scenario, sup, con, rule] of RULES) {
      const vals = ps.map(p => ({ v: get(p), t: p.valid_utc })).filter(x => Number.isFinite(x.v));
      if (!vals.length) { add({ factor, stance: 'missing', scenario, source_ids: [sid(model)], families: [fam(model)], init_utc: run.init_utc, rule, detail: 'not available' }); continue; }
      // For CIN the strongest inhibition is the most negative value; for everything else the largest value.
      const best = factor.startsWith('inhibition') ? vals.reduce((a, b) => (b.v < a.v ? b : a)) : vals.reduce((a, b) => (b.v > a.v ? b : a));
      const stance = sup(best.v) ? 'supports' : con(best.v) ? 'contradicts' : 'context';
      add({ factor, stance, scenario, source_ids: [sid(model)], families: [fam(model)], value: best.v, unit, valid_utc: best.t, init_utc: run.init_utc, rule,
        detail: `${model} ${run.issuance} run at ${inp.place}` });
    }
  }

  // 2. Regional lift over the target area, against the archive's own range at the same time of day (percentile).
  for (const [model, run] of Object.entries(latest)) {
    const as = inp.areas.filter(a => a.model === model && a.init_utc === run.init_utc && a.area === inp.area && inp.window_valid_utc.includes(a.valid_utc));
    for (const [field, label, sign] of [['conv10_max', 'regional convergence', 1], ['mfc_max', 'moisture-flux convergence', 1], ['w700_min', 'ascent at 700 hPa', -1]]) {
      const vals = as.map(a => a[field]).filter(Number.isFinite);
      if (!vals.length) { add({ factor: label, stance: 'missing', scenario: 'development', source_ids: [sid(model)], families: [fam(model)], init_utc: run.init_utc, rule: 'archive percentile', detail: 'not available' }); continue; }
      const v = sign > 0 ? Math.max(...vals) : Math.min(...vals);          // strongest lift (ascent is negative Pa/s)
      const clim = inp.climatology?.[field];
      let pct = percentile(clim, v); if (pct !== null && sign < 0) pct = 100 - pct;   // larger = stronger lift
      const stance = pct === null ? 'context' : pct >= 75 ? 'supports' : pct <= 25 ? 'contradicts' : 'context';
      add({ factor: label, stance, scenario: 'development', source_ids: [sid(model)], families: [fam(model)], value: v, unit: field === 'w700_min' ? 'Pa/s' : field === 'conv10_max' ? '1e-5/s' : '1e-7 kg/m2/s',
        init_utc: run.init_utc, rule: 'Strongest value in the window vs the 26-day archive at the same hours: >= 75th percentile supports, <= 25th contradicts',
        detail: pct === null ? 'no climatology' : `${pct}th percentile of the archive` });
    }
    // Displaced: another area with both more CAPE and stronger convergence than the target.
    const target = as.reduce((m, a) => ({ cape: Math.max(m.cape, a.cape_max ?? -1), conv: Math.max(m.conv, a.conv10_max ?? -1) }), { cape: -1, conv: -1 });
    const others = {};
    for (const a of inp.areas.filter(a => a.model === model && a.init_utc === run.init_utc && a.area !== inp.area && inp.window_valid_utc.includes(a.valid_utc))) {
      const o = (others[a.area] ??= { cape: -1, conv: -1 }); o.cape = Math.max(o.cape, a.cape_max ?? -1); o.conv = Math.max(o.conv, a.conv10_max ?? -1);
    }
    const better = Object.entries(others).filter(([, o]) => o.cape > target.cape && o.conv > target.conv).map(([k]) => k);
    add({ factor: 'focus elsewhere in the region', stance: better.length ? 'supports' : 'context', scenario: 'displaced', source_ids: [sid(model)], families: [fam(model)], init_utc: run.init_utc,
      rule: 'Another area has both more CAPE and stronger convergence than the target area', detail: better.length ? `stronger in: ${better.join(', ')}` : 'target area is not out-ranked' });
  }

  // 3. Model disagreement (same issuance), noting whether the models share initial conditions.
  const models = Object.keys(latest);
  const disagreement = [];
  if (models.length >= 2) {
    for (const [label, get, unit, tol] of [['MLCAPE', p => p.ml?.cape, 'J/kg', 500], ['RH 500 hPa', p => p.rh500, '%', 15], ['0-6 km shear', p => p.shear06, 'm/s', 5]]) {
      const per = models.map(m => {
        const ps = inp.profiles.filter(p => p.model === m && p.init_utc === latest[m].init_utc && p.station === inp.place && inp.window_valid_utc.includes(p.valid_utc));
        const vals = ps.map(get).filter(Number.isFinite); return [m, vals.length ? Math.max(...vals) : null];
      }).filter(([, v]) => v !== null);
      if (per.length < 2) continue;
      const spread = Math.max(...per.map(x => x[1])) - Math.min(...per.map(x => x[1]));
      const sameFamily = new Set(per.map(([m]) => fam(m))).size === 1;
      disagreement.push({ variable: label, unit, values: Object.fromEntries(per), spread, large: spread >= tol, independent_families: !sameFamily });
      if (spread >= tol) add({ factor: `model disagreement: ${label}`, stance: 'context', scenario: 'development', source_ids: per.map(([m]) => sid(m)), families: per.map(([m]) => fam(m)), value: spread, unit,
        rule: `Spread >= ${tol} ${unit} between models is flagged`, detail: per.map(([m, v]) => `${m} ${Math.round(v)}`).join(', ') + (sameFamily ? ' (same initial-condition family)' : ' (different families)') });
    }
  }

  // 4. Changes between forecast cycles at the place (each model's previous run vs its latest).
  const cycle = [];
  for (const m of models) {
    const runs = inp.runs.filter(r => r.model === m).sort((a, b) => a.init_utc.localeCompare(b.init_utc));
    for (let i = 1; i < runs.length; i++) {
      for (const t of inp.window_valid_utc) {
        const a = inp.points.find(p => p.model === m && p.init_utc === runs[i - 1].init_utc && p.station === inp.place && p.valid_utc === t);
        const b = inp.points.find(p => p.model === m && p.init_utc === runs[i].init_utc && p.station === inp.place && p.valid_utc === t);
        for (const v of ['td2', 't2']) if (Number.isFinite(a?.[v]) && Number.isFinite(b?.[v])) {
          cycle.push({ source_id: sid(m), variable: v, place: inp.place, valid_utc: t, from_init_utc: runs[i - 1].init_utc, to_init_utc: runs[i].init_utc,
            from_value: a[v], to_value: b[v], change: Math.round((b[v] - a[v]) * 10) / 10 });
        }
      }
    }
  }
  for (const c of cycle.filter(c => c.variable === 'td2' && Math.abs(c.change) >= 2)) {
    add({ factor: 'cycle-to-cycle change in surface dew point', stance: 'context', scenario: 'development', source_ids: [c.source_id], families: [source(c.source_id).family],
      value: c.change, unit: 'degC', valid_utc: c.valid_utc, init_utc: c.to_init_utc, rule: 'A change of 2 degC or more between consecutive runs is flagged (drift, not evidence for or against)',
      detail: `${c.from_value.toFixed(1)} -> ${c.to_value.toFixed(1)} degC` });
  }

  // 5. Missing evidence: expected sources absent at the cut-off, plus evidence types this replay cannot have.
  for (const s of inp.expected_sources || []) if (!models.map(sid).includes(s)) add({ factor: 'source not available', stance: 'missing', scenario: 'development', source_kind: 'model', source_ids: [s], families: [source(s).family], rule: 'registry', detail: `${source(s).name}: no data for this investigation` });
  for (const what of inp.missing_kinds || []) add({ factor: what, stance: 'missing', scenario: 'development', source_kind: 'observation', source_ids: [], families: [], rule: 'evidence inventory', detail: 'not available to this investigation' });
  for (const s of inp.supplementary || []) add({ factor: `supplementary: ${s.source_kind}`, stance: 'context', scenario: 'development', source_kind: 'supplementary', source_ids: [s.item_id], families: [], rule: 'labelled supplementary evidence', detail: `${s.source_identity}, ${s.evidence_type}, reliability ${s.reliability}` });

  // 6. Scenario tallies (counts only).
  const tally = (sc) => ({ supports: ev.filter(e => e.scenario === sc && e.stance === 'supports').length, contradicts: ev.filter(e => e.scenario === sc && e.stance === 'contradicts').length, missing: ev.filter(e => e.scenario === sc && e.stance === 'missing').length });
  const dev = tally('development');
  const scenarios = [
    { scenario: 'development', summary: SCENARIOS.development, ...dev },
    { scenario: 'organised', summary: SCENARIOS.organised, ...tally('organised') },
    { scenario: 'displaced', summary: SCENARIOS.displaced, ...tally('displaced') },
    // Suppression is argued by the evidence AGAINST development, and undermined by the evidence for it.
    { scenario: 'suppressed', summary: SCENARIOS.suppressed, supports: dev.contradicts, contradicts: dev.supports, missing: dev.missing },
  ];
  const independence = models.length >= 2 ? (new Set(models.map(fam)).size === models.length ? 'models from different initial-condition families' : `includes relatives (${models.map(m => relatives(sid(m)).length ? m : null).filter(Boolean).join(', ')})`) : 'single model';
  return { engine_version: ENGINE_VERSION, target_day_aest: inp.target_day_aest, area: inp.area, place: inp.place, cutoff_utc: inp.cutoff_utc,
    runs: Object.values(latest), evidence: ev, scenarios, disagreement, cycle_changes: cycle, independence };
}

/** SHA-256 of the exact inputs, stored when an investigation is frozen. */
export async function inputsHash(inp) {
  const buf = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(inp)));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
