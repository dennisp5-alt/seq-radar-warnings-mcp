// Phase 3: disagreement beyond single points. Compares whole-pattern features across models: where and when the
// rain falls, how deep and where offshore lows are, and whether the pattern persists between cycles. Separates
// numerical differences (same pattern, different amounts) from scenario differences (different weather).
// High-impact alternatives are listed, never averaged away.

const DRY_MM = 1, WET_MM = 5, HEAVY_MM = 25;
const rainClass = mm => !Number.isFinite(mm) ? null : mm < DRY_MM ? 'dry' : mm < WET_MM ? 'light' : mm < HEAVY_MM ? 'wet' : 'heavy';

/**
 * @param {Array<{source, family, rain:{[place]:{[day]:mm}}, msl_min:{[point]:hPa}}>} models
 * @param {{places:string[], days:string[], offshore?:string[], tropicalHpa?:number}} o
 */
export function compareScenarios(models, { places, days, offshore = [], tropicalHpa = 1000 }) {
  const out = { rain: {}, displacement: [], pressure: {}, alternatives: [], kind: {} };
  for (const pl of places) for (const d of days) {
    const vals = models.map(m => ({ source: m.source, family: m.family, mm: m.rain?.[pl]?.[d] ?? null })).filter(v => Number.isFinite(v.mm));
    if (!vals.length) continue;
    const classes = [...new Set(vals.map(v => rainClass(v.mm)))];
    const kind = classes.length === 1 ? 'agree' : (classes.includes('dry') && classes.some(c => c === 'wet' || c === 'heavy')) ? 'scenario' : 'numerical';
    out.rain[`${pl}|${d}`] = { kind, values: vals.map(v => ({ source: v.source, mm: Math.round(v.mm * 10) / 10, class: rainClass(v.mm) })) };
    for (const v of vals) if (v.mm >= HEAVY_MM) out.alternatives.push({ type: 'heavy rain', place: pl, day: d, source: v.source, mm: Math.round(v.mm) });
  }
  // Displacement: each model's wettest place-day; different places or days with similar totals = displacement/timing.
  const peak = models.map(m => { let best = null; for (const pl of places) for (const d of days) { const mm = m.rain?.[pl]?.[d]; if (Number.isFinite(mm) && (!best || mm > best.mm)) best = { source: m.source, place: pl, day: d, mm }; } return best; }).filter(b => b && b.mm >= WET_MM);
  for (let i = 0; i < peak.length; i++) for (let j = i + 1; j < peak.length; j++) {
    const a = peak[i], b = peak[j];
    if (a.place !== b.place || a.day !== b.day) out.displacement.push({ a: `${a.source}: ${a.place} ${a.day} ${Math.round(a.mm)} mm`, b: `${b.source}: ${b.place} ${b.day} ${Math.round(b.mm)} mm`,
      type: a.place !== b.place && a.day !== b.day ? 'place and timing' : a.place !== b.place ? 'place' : 'timing' });
  }
  for (const pt of offshore) {
    const v = models.map(m => ({ source: m.source, hpa: m.msl_min?.[pt] ?? null })).filter(x => Number.isFinite(x.hpa));
    if (!v.length) continue;
    const lo = Math.min(...v.map(x => x.hpa)), hi = Math.max(...v.map(x => x.hpa));
    out.pressure[pt] = { min_hpa: lo, max_hpa: hi, spread_hpa: Math.round((hi - lo) * 10) / 10, kind: hi - lo >= 6 ? 'scenario' : hi - lo >= 3 ? 'numerical' : 'agree', values: v };
    for (const x of v) if (x.hpa < tropicalHpa) out.alternatives.push({ type: 'low below ' + tropicalHpa + ' hPa (possible tropical development)', point: pt, source: x.source, hpa: x.hpa });
  }
  const kinds = [...Object.values(out.rain).map(r => r.kind), ...Object.values(out.pressure).map(p => p.kind)];
  out.kind = { scenario: kinds.filter(k => k === 'scenario').length, numerical: kinds.filter(k => k === 'numerical').length, agree: kinds.filter(k => k === 'agree').length };
  out.note = 'Scenario = models disagree on the weather (dry vs wet, or offshore lows ≥ 6 hPa apart); numerical = same pattern, different amounts. Alternatives are kept, not averaged.';
  return out;
}

/** Persistence of a scenario between cycles: share of place-days whose rain class is unchanged for each model. */
export function persistence(prev, next, { places, days }) {
  const res = {};
  for (const m of next) {
    const p = prev.find(x => x.source === m.source); if (!p) continue;
    let same = 0, n = 0; const changed = [];
    for (const pl of places) for (const d of days) {
      const a = rainClass(p.rain?.[pl]?.[d]), b = rainClass(m.rain?.[pl]?.[d]); if (!a || !b) continue; n++;
      if (a === b) same++; else changed.push(`${pl} ${d}: ${a} → ${b}`);
    }
    res[m.source] = { from_init: p.init_utc ?? null, to_init: m.init_utc ?? null, unchanged_share: n ? Math.round(same / n * 100) / 100 : null, changed };
  }
  return res;
}
