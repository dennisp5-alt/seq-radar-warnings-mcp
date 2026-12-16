// Phase 5B/5C: forecast evolution between independently frozen investigation versions, and scenario persistence
// across a chain of versions. Every difference is classified by cause first; only like-for-like comparisons (same
// source, same membership, same accumulation window, same methodology, a newer cycle) can count as a genuine forecast
// change. Missing or newly available inputs are never reported as atmospheric developments.
import { source } from './registry.js';
import { CAPABILITIES } from './capabilities.js';

export const EVOLUTION_VERSION = 'evo-1';
// Numerical methods behind the stored statistics. Christmas v1–v3 predate this field; all three were built from raw
// files with the aligned accumulation (ensembles.js accumulate, commit c9adade) and the same statistics, so they carry
// the same identifier. Narrative-only builder changes do not change it.
export const NUMERIC_METHOD = 'acc-align-1+ens-stats-1';
export const numericMethod = (inv) => inv.numeric_methods?.id ?? NUMERIC_METHOD;
export const THRESHOLDS = Object.freeze({ tmax_c: 1.0, tmin_c: 1.0, rh_pct: 10, wind_kmh: 8, msl_hpa: 2, ge5_points: 15, ge25_points: 5, cape_jkg: 300 });
const CLS = (mm) => !Number.isFinite(mm) ? null : mm < 1 ? 'dry' : mm < 5 ? 'light' : mm < 25 ? 'wet' : 'heavy';
const ORDER = ['dry', 'light', 'wet', 'heavy'];
const leadH = (init, day) => init ? Math.round((Date.parse(day + 'T02:00:00Z') - Date.parse(init.replace(/Z?$/, 'Z'))) / 3600e3) : null;   // to noon AEST of the day
const family = (id) => { try { return source(id).ic || source(id).id; } catch { return id; } };

function causes(prev, next, a, b, id, day) {
  const c = [];
  if (!a) c.push('model newly available'); if (!b) c.push('model missing in the newer version');
  if (!a || !b) return c;
  if (numericMethod(prev) !== numericMethod(next)) c.push(`methodology changed (${numericMethod(prev)} → ${numericMethod(next)})`);
  const ia = (prev.model_cycles || {})[id], ib = (next.model_cycles || {})[id];
  if (ia && ib && ia === ib) c.push('same model cycle (no new forecast information)');
  if (ia && ib && Date.parse(ib) < Date.parse(ia)) c.push('older cycle served in the newer version');
  const ma = a.rain_calendar?.members, mb = b.rain_calendar?.members;
  if (Number.isFinite(ma) && Number.isFinite(mb) && ma !== mb) c.push(`ensemble membership changed (${ma} → ${mb})`);
  const wa = a.rain_calendar?.actual, wb = b.rain_calendar?.actual;
  if (wa && wb && (wa.start_aest !== wb.start_aest || wa.end_aest !== wb.end_aest)) c.push('accumulation window changed');
  if (prev.resolution?.[id] && next.resolution?.[id] && prev.resolution[id] !== next.resolution[id]) c.push('source resolution changed');
  return c;
}

/** Compare one place and day between two frozen versions. */
export function compareVersions(prev, next, { place, day }) {
  const out = [];
  const add = (kind, id, variable, from, to, threshold, cs, extra = {}) => {
    const delta = Number.isFinite(from) && Number.isFinite(to) ? Math.round((to - from) * 10) / 10 : null;
    const blocking = cs.filter(x => !/^ensemble membership/.test(x) || /0 →/.test(x));
    const comparable = cs.filter(x => /newly available|missing|methodology|same model cycle|older cycle|window changed|resolution/.test(x)).length === 0;
    const material = delta !== null && Math.abs(delta) >= threshold;
    out.push({ kind, source: id, family: family(id), variable, from, to, delta, causes: cs,
      classification: !comparable ? `not a forecast change: ${cs.filter(x => !/^ensemble membership/.test(x)).join('; ') || cs.join('; ')}` : material ? (cs.some(x => /membership/.test(x)) ? 'forecast change (membership also changed)' : 'genuine forecast change') : 'no material change',
      lead_h: { from: leadH(prev.model_cycles?.[id], day), to: leadH(next.model_cycles?.[id], day) }, ...extra });
    void blocking;
  };
  const ids = new Set([...Object.keys(prev.ensembles || {}), ...Object.keys(next.ensembles || {})]);
  for (const id of ids) {
    const a = prev.ensembles?.[id]?.places?.[place]?.days?.[day], b = next.ensembles?.[id]?.places?.[place]?.days?.[day];
    const cs = causes(prev, next, a, b, id, day);
    add('ensemble', id, 'tmax_median_c', a?.tmax?.[1], b?.tmax?.[1], THRESHOLDS.tmax_c, cs);
    add('ensemble', id, 'tmin_median_c', a?.tmin?.[1], b?.tmin?.[1], THRESHOLDS.tmin_c, cs);
    add('ensemble', id, 'rain_ge5_pct', a?.rain_calendar?.raw_exceedance_percent?.ge_5mm, b?.rain_calendar?.raw_exceedance_percent?.ge_5mm, THRESHOLDS.ge5_points, cs, { probability_type: 'raw member fraction (uncalibrated)' });
    add('ensemble', id, 'rain_ge25_pct', a?.rain_calendar?.raw_exceedance_percent?.ge_25mm, b?.rain_calendar?.raw_exceedance_percent?.ge_25mm, THRESHOLDS.ge25_points, cs, { probability_type: 'raw member fraction (uncalibrated)' });
    add('ensemble', id, 'rain_median_mm', a?.rain_calendar?.median_mm, b?.rain_calendar?.median_mm, 2, cs, { class_from: CLS(a?.rain_calendar?.median_mm), class_to: CLS(b?.rain_calendar?.median_mm) });
    add('ensemble', id, 'tmax_spread_c', a?.tmax ? a.tmax[2] - a.tmax[0] : null, b?.tmax ? b.tmax[2] - b.tmax[0] : null, 1.5, cs);
    add('ensemble', id, 'rh_afternoon_pct', a?.rh_afternoon_median, b?.rh_afternoon_median, THRESHOLDS.rh_pct, cs);
    add('ensemble', id, 'wind_afternoon_kmh', a?.wind_afternoon_median_kmh, b?.wind_afternoon_median_kmh, THRESHOLDS.wind_kmh, cs, { dirs_from: a?.wind_dirs ?? null, dirs_to: b?.wind_dirs ?? null });
    add('ensemble', id, 'msl_min_median_hpa', a?.msl_min?.[1], b?.msl_min?.[1], THRESHOLDS.msl_hpa, cs);
  }
  const dids = new Set([...Object.keys(prev.deterministic || {}), ...Object.keys(next.deterministic || {})]);
  for (const id of dids) {
    const a = prev.deterministic?.[id]?.places?.[place]?.[day], b = next.deterministic?.[id]?.places?.[place]?.[day];
    const cs = causes(prev, next, a ? { rain_calendar: { actual: a.rain_window } } : null, b ? { rain_calendar: { actual: b.rain_window } } : null, id, day);
    for (const [v, k, th] of [['tmax_c', 'tmax', THRESHOLDS.tmax_c], ['tmin_c', 'tmin', THRESHOLDS.tmin_c], ['rain_mm', 'rain_mm', 5], ['dew_point_max_c', 'dew_point_max', 1.5], ['rh_min_pct', 'rh_min', THRESHOLDS.rh_pct], ['msl_min_hpa', 'msl_min', THRESHOLDS.msl_hpa], ['cape_max_jkg', 'cape_max', THRESHOLDS.cape_jkg], ['gust_max_kmh', 'gust_max', 10]])
      add('deterministic', id, v, a?.[k], b?.[k], th, cs);
  }
  return out;
}

/** Plain-language summary: genuine changes by independent family; non-atmospheric differences listed separately. */
export function explainChanges(rows, { place }) {
  const genuine = rows.filter(r => r.classification.startsWith('genuine') || r.classification.startsWith('forecast change'));
  const notChange = rows.filter(r => r.classification.startsWith('not a forecast change'));
  const byVarDir = {};
  for (const r of genuine) { const k = `${r.variable}|${r.delta > 0 ? 'up' : 'down'}`; (byVarDir[k] ??= new Set()).add(r.family); }
  const families = new Set(rows.filter(r => r.from !== undefined || r.to !== undefined).map(r => r.family)).size;
  const lines = Object.entries(byVarDir).sort((a, b) => b[1].size - a[1].size).map(([k, f]) => { const [v, d] = k.split('|'); return `${v.replace(/_/g, ' ')} ${d === 'up' ? 'rose' : 'fell'} in ${f.size} of ${families} independent families (${[...f].join(', ')})`; });
  return { place, genuine_count: genuine.length, lines,
    not_forecast_changes: [...new Set(notChange.map(r => `${r.source}: ${r.classification.replace('not a forecast change: ', '')}`))],
    why: 'Concurrent changes in the deterministic drivers (pressure, moisture, wind) are listed as context; causation is stated only where the investigation diagnostics support it.',
    version: EVOLUTION_VERSION };
}

/** Chart-ready series across a chain of versions (Phase 6). */
export function evolutionSeries(versions, { place, day, variable, kind = 'ensemble' }) {
  const ids = new Set(versions.flatMap(v => Object.keys((kind === 'ensemble' ? v.ensembles : v.deterministic) || {})));
  const pick = { tmax_median_c: d => d?.tmax?.[1], rain_ge5_pct: d => d?.rain_calendar?.raw_exceedance_percent?.ge_5mm, rain_median_mm: d => d?.rain_calendar?.median_mm, tmax_c: d => d?.tmax, rain_mm: d => d?.rain_mm }[variable];
  return [...ids].map(id => ({ source: id, family: family(id), variable, unit: /_c$/.test(variable) ? '°C' : /pct/.test(variable) ? '% (raw, uncalibrated)' : 'mm',
    points: versions.map(v => { const d = kind === 'ensemble' ? v.ensembles?.[id]?.places?.[place]?.days?.[day] : v.deterministic?.[id]?.places?.[place]?.[day]; return { version: v.version, init_utc: v.model_cycles?.[id] ?? null, lead_h: leadH(v.model_cycles?.[id], day), value: d ? pick(d) ?? null : null, available: !!d }; }) }));
}

/** Scenario persistence across a chain: per source the rain-class sequence, flips and warming/cooling; sample size stated. */
export function persistenceChain(versions, { place, day }) {
  const ids = new Set(versions.flatMap(v => Object.keys(v.ensembles || {})));
  const per = [...ids].map(id => {
    const seq = versions.map(v => v.ensembles?.[id]?.places?.[place]?.days?.[day]).map(d => d ? { cls: CLS(d.rain_calendar?.median_mm), tmax: d.tmax?.[1], ge5: d.rain_calendar?.raw_exceedance_percent?.ge_5mm } : null);
    const avail = seq.filter(Boolean);
    const flips = []; for (let k = 1; k < seq.length; k++) if (seq[k] && seq[k - 1] && seq[k].cls !== seq[k - 1].cls) flips.push(`${versions[k - 1].version}→${versions[k].version}: ${seq[k - 1].cls} → ${seq[k].cls}${ORDER.indexOf(seq[k].cls) > ORDER.indexOf(seq[k - 1].cls) ? ' (wetter)' : ' (drier)'}`);
    const t = avail.map(x => x.tmax).filter(Number.isFinite);
    return { source: id, family: family(id), ai: /aifs|aigfs|aigefs|weathernext/.test(id), versions_available: avail.length, classes: seq.map(x => x?.cls ?? 'missing'), flips,
      persistent: avail.length >= 2 && flips.length === 0 ? `persistent ${avail[0].cls}` : null, tmax_trend_c: t.length >= 2 ? Math.round((t.at(-1) - t[0]) * 10) / 10 : null };
  });
  const fam = {}; for (const p of per) (fam[p.family] ??= []).push(p);
  const support = {}; for (const [f, ps] of Object.entries(fam)) { const last = ps.map(p => p.classes.at(-1)).filter(c => c !== 'missing'); for (const c of new Set(last)) (support[c] ??= []).push(f); }
  const conv = per.filter(p => !p.ai), ai = per.filter(p => p.ai);
  return { place, day, sample: { versions: versions.length, sources: per.length, independent_families: Object.keys(fam).length },
    per_source: per, latest_class_support_by_family: support,
    conventional_vs_ai: { conventional_latest: conv.map(p => `${p.source}: ${p.classes.at(-1)}`), ai_latest: ai.map(p => `${p.source}: ${p.classes.at(-1)}`) },
    caution: `Sample: ${versions.length} versions — far too small for generalised persistence claims.` };
}
void CAPABILITIES;
