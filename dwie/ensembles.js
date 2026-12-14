// DWIE ensemble intelligence (Phase 2B). Experimental. Raw member statistics only: every probability here is a RAW
// member fraction, never a calibrated probability (no calibration exists yet). Mean-only or mean-and-spread products
// are refused. Related ensembles (shared initial conditions) are grouped by family and never counted as independent.
import { source } from './registry.js';

export const ENSEMBLES = Object.freeze(['ecmwf_ifs025_ensemble', 'ncep_gefs025', 'dwd_icon_global_eps', 'ukmo_global_ensemble_20km',
  'ecmwf_aifs025_ensemble', 'ncep_aigefs025', 'cmc_gem_global_ensemble']);
export const RESEARCH_ENSEMBLES = Object.freeze(['google_weathernext2_ensemble']);

const q = (sorted, p) => { if (!sorted.length) return null; const x = (sorted.length - 1) * p, lo = Math.floor(x), hi = Math.ceil(x); return sorted[lo] + (sorted[hi] - sorted[lo]) * (x - lo); };
const r1 = (x) => (x === null || !Number.isFinite(x) ? null : Math.round(x * 10) / 10);

/** Open-Meteo ensemble response → {times, members: {variable: number[member][time]}}. Member 0 is the control. */
export function parseMembers(json, id) {
  const s = source(id);
  if (s.probabilities !== 'members') throw new Error(`${id} does not provide individual members: refused`);
  const h = json?.hourly || {};
  const times = (h.time || []).map(t => (t.length === 16 ? t + 'Z' : t));
  const members = {};
  for (const [k, v] of Object.entries(h)) {
    if (k === 'time' || !Array.isArray(v)) continue;
    const m = k.match(/^(.*?)(?:_member(\d+))?$/);
    const name = m[1], idx = m[2] ? Number(m[2]) : 0;
    (members[name] ??= [])[idx] = v.map(x => (x === null || x === undefined ? null : Number(x)));
  }
  for (const name of Object.keys(members)) members[name] = members[name].filter(Boolean);
  return { id, times, members, expected_members: s.members };
}

/** Per-time statistics for one variable. */
export function stepStats(ens, variable) {
  const M = ens.members[variable] || [];
  return ens.times.map((t, i) => {
    const vals = M.map(m => m[i]).filter(v => v !== null && Number.isFinite(v)).sort((a, b) => a - b);
    const n = vals.length;
    const mean = n ? vals.reduce((a, b) => a + b, 0) / n : null;
    const sd = n > 1 ? Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : null;
    return { valid_utc: t, available: n, expected: ens.expected_members, mean: r1(mean), median: r1(q(vals, 0.5)), p10: r1(q(vals, 0.1)), p25: r1(q(vals, 0.25)), p75: r1(q(vals, 0.75)), p90: r1(q(vals, 0.9)), spread_sd: r1(sd), min: r1(vals[0] ?? null), max: r1(vals.at(-1) ?? null) };
  });
}

/**
 * Rain-day totals per member: 24 h ending 00 UTC (10 am AEST, close to BOM's 9 am rain day). Uses native steps only:
 * with native output each precipitation value is the total since the previous step, so the sum is exact.
 */
export function rainDays(ens, { native = true, stepH = 6 } = {}) {
  if (!native) throw new Error('rain-day totals need native steps (interpolated hourly values are redistributed totals)');
  const P = ens.members.precipitation || [];
  const days = {};
  ens.times.forEach((t, i) => {
    const ms = Date.parse(t);
    const end = new Date(Math.ceil(ms / 86400e3) * 86400e3).toISOString().slice(0, 10);   // the 00 UTC that closes this step's day
    (days[end] ??= []).push(i);
  });
  return Object.entries(days).map(([end, idx]) => {
    const byMember = P.map(m => { const v = idx.map(i => m[i]); return v.some(x => x === null) ? null : v.reduce((a, b) => a + b, 0); });
    const totals = byMember.filter(v => v !== null);
    const sorted = [...totals].sort((a, b) => a - b), n = totals.length;
    const exceed = Object.fromEntries([1, 5, 10, 25, 50].map(mm => [`ge_${mm}mm`, n ? r1(100 * totals.filter(v => v >= mm).length / n) : null]));
    return { window_end_utc: `${end}T00:00Z`, window: `24 h to ${end} 10:00 AEST`, steps: idx.length, members: n, mean_mm: r1(n ? totals.reduce((a, b) => a + b, 0) / n : null),
      median_mm: r1(q(sorted, 0.5)), p10_mm: r1(q(sorted, 0.1)), p90_mm: r1(q(sorted, 0.9)), raw_exceedance_percent: exceed, probability_type: 'raw member fraction (uncalibrated)', totals, by_member: byMember };
  }).filter(d => d.steps >= Math.round(24 / stepH));     // complete windows only
}

/** Daily temperature range per member from native steps (coarse steps under-sample the true max and min: stated). */
export function temperatureRanges(ens, stepH) {
  const T = ens.members.temperature_2m || [];
  const byDay = {};
  ens.times.forEach((t, i) => { const d = new Date(Date.parse(t) + 10 * 3600e3).toISOString().slice(0, 10); (byDay[d] ??= []).push(i); });
  return Object.entries(byDay).filter(([, idx]) => idx.length >= Math.min(4, 24 / stepH)).map(([d, idx]) => {
    const mx = T.map(m => Math.max(...idx.map(i => m[i]).filter(Number.isFinite))).filter(Number.isFinite).sort((a, b) => a - b);
    const mn = T.map(m => Math.min(...idx.map(i => m[i]).filter(Number.isFinite))).filter(Number.isFinite).sort((a, b) => a - b);
    return { day_aest: d, steps: idx.length, max_p10: r1(q(mx, 0.1)), max_median: r1(q(mx, 0.5)), max_p90: r1(q(mx, 0.9)), min_p10: r1(q(mn, 0.1)), min_median: r1(q(mn, 0.5)), min_p90: r1(q(mn, 0.9)),
      note: stepH > 1 ? `from ${stepH}-hourly native steps: the true daily extremes may fall between steps` : 'hourly native steps' };
  });
}

/** Deterministic k-means (farthest-point start) on standardised member features. Returns clusters with sizes. */
export function clusterMembers(features, k = 2) {
  const X = features.filter(f => f.every(Number.isFinite));
  if (X.length < k * 3) return { available: false, reason: `too few complete members (${X.length})` };
  const dims = X[0].length, mu = [], sd = [];
  for (let j = 0; j < dims; j++) { const c = X.map(x => x[j]); const m = c.reduce((a, b) => a + b, 0) / c.length; mu[j] = m; sd[j] = Math.sqrt(c.reduce((a, b) => a + (b - m) ** 2, 0) / c.length) || 1; }
  const Z = X.map(x => x.map((v, j) => (v - mu[j]) / sd[j]));
  const d2 = (a, b) => a.reduce((s, v, j) => s + (v - b[j]) ** 2, 0);
  const C = [Z[0]];
  while (C.length < k) C.push(Z.reduce((best, z) => (Math.min(...C.map(c => d2(z, c))) > Math.min(...C.map(c => d2(best, c))) ? z : best), Z[0]));
  let lab = [];
  for (let it = 0; it < 50; it++) {
    lab = Z.map(z => C.map(c => d2(z, c)).reduce((bi, v, i, a) => (v < a[bi] ? i : bi), 0));
    for (let c = 0; c < k; c++) { const m = Z.filter((_, i) => lab[i] === c); if (m.length) C[c] = m[0].map((_, j) => m.reduce((s, z) => s + z[j], 0) / m.length); }
  }
  return { available: true, k, clusters: C.map((c, ci) => ({ size: lab.filter(l => l === ci).length, centre: c.map((v, j) => r1(v * sd[j] + mu[j])) })).sort((a, b) => b.size - a.size) };
}

/** Timing uncertainty: for each member, the first native step at which the running rain total reaches `mm`. */
export function timingSpread(ens, mm = 5) {
  const P = ens.members.precipitation || [];
  const t = P.map(m => { let s = 0; for (let i = 0; i < m.length; i++) { s += m[i] ?? 0; if (s >= mm) return Date.parse(ens.times[i]); } return null; });
  const hit = t.filter(x => x !== null).sort((a, b) => a - b);
  if (hit.length < 3) return { available: false, reason: `fewer than 3 members reach ${mm} mm`, members_reaching: hit.length, members: P.length };
  const h = (x) => new Date(x).toISOString().slice(0, 16) + 'Z';
  return { available: true, threshold_mm: mm, members_reaching: hit.length, members: P.length, earliest: h(hit[0]), median: h(q(hit, 0.5)), latest: h(hit.at(-1)), iqr_hours: r1((q(hit, 0.75) - q(hit, 0.25)) / 3600e3) };
}

/**
 * Model-family agreement for one rain day. Related ensembles collapse into one vote per initial-condition family
 * (their members pooled); only distinct families count as independent.
 */
export function familyAgreement(rainDayByEnsemble, mm = 5) {
  const fam = {};
  for (const [id, d] of Object.entries(rainDayByEnsemble)) { if (!d) continue; const f = source(id).ic; (fam[f] ??= { ensembles: [], totals: [] }); fam[f].ensembles.push(id); fam[f].totals.push(...d.totals); }
  const votes = Object.entries(fam).map(([f, v]) => ({ family: f, ensembles: v.ensembles, members: v.totals.length, raw_percent_ge: r1(100 * v.totals.filter(x => x >= mm).length / v.totals.length) }));
  const ge50 = votes.filter(v => v.raw_percent_ge >= 50).length;
  return { threshold_mm: mm, independent_families: votes.length, ensembles: Object.keys(rainDayByEnsemble).length, families_majority_ge: ge50, families: votes,
    note: 'Families pool their members; ECMWF IFS ENS, AIFS ENS and WeatherNext 2 share ECMWF initial conditions; GEFS and AIGEFS share NOAA\'s.' };
}

/** Change between two cycles of the same ensemble for matching rain days. */
export function cycleChange(prev, cur) {
  if (!prev || !cur || prev.init_utc === cur.init_utc) return { available: false, reason: 'no earlier cycle stored' };
  const out = [];
  for (const d of cur.rain_days || []) { const p = (prev.rain_days || []).find(x => x.window_end_utc === d.window_end_utc); if (p) out.push({ window: d.window, median_from: p.median_mm, median_to: d.median_mm, ge5_from: p.raw_exceedance_percent.ge_5mm, ge5_to: d.raw_exceedance_percent.ge_5mm }); }
  return { available: out.length > 0, from_init: prev.init_utc, to_init: cur.init_utc, days: out, note: 'A newer cycle is not assumed to be more accurate.' };
}

/**
 * Accumulate each member's precipitation over a requested window, using native steps only. A native value at time t
 * is the total over (t - step, t]. Steps are included when their whole interval lies inside the window; when the
 * window edges do not fall on native boundaries the ACTUAL window is reported with the limitation.
 * @param {string} kind 'calendar_day' (midnight-midnight AEST) | 'bom_day' (9 am-9 am AEST) | 'custom'
 */
export function accumulate(ens, { startUtc, endUtc, kind = 'custom', label, align = 'nearest', withMembers = false }) {
  const P = ens.members.precipitation || [];
  const T = ens.times.map(t => Date.parse(t));
  const steps = T.slice(1).map((t, k) => t - T[k]);
  const stepMs = Math.max(...steps);   // the coarsest native step governs alignment
  let S = Date.parse(startUtc), E = Date.parse(endUtc);
  // Native boundaries rarely fall on the requested edges (e.g. AEST midnight is 14 UTC). By default the window is
  // shifted to the nearest native boundary keeping its length, and the actual window is reported.
  if (align === 'nearest' && (S - T[0]) % stepMs !== 0) {
    const off = ((S - T[0]) % stepMs + stepMs) % stepMs, shift = off <= stepMs / 2 ? -off : stepMs - off;
    S += shift; E += shift;
  }
  const idx = T.map((t, i) => ({ t, i, from: t - (i ? T[i] - T[i - 1] : stepMs) })).filter(x => x.from >= S && x.t <= E);
  if (!idx.length) return { available: false, reason: 'no complete native interval inside the window' };
  const actualS = Math.min(...idx.map(x => x.from)), actualE = Math.max(...idx.map(x => x.t));
  const perMember = P.map(m => { const v = idx.map(x => m[x.i]); return v.some(x => x === null || x === undefined) ? null : v.reduce((a, b) => a + b, 0); });
  const totals = perMember.filter(v => v !== null).sort((a, b) => a - b);
  const n = totals.length;
  const iso = (ms) => new Date(ms).toISOString().slice(0, 16) + 'Z', aest = (ms) => new Date(ms + 10 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
  const exact = actualS === Date.parse(startUtc) && actualE === Date.parse(endUtc);
  return { available: true, kind, label: label || kind, requested: { start_utc: iso(S), end_utc: iso(E) },
    actual: { start_utc: iso(actualS), end_utc: iso(actualE), start_aest: aest(actualS), end_aest: aest(actualE) }, exact,
    limitation: exact ? null : `native ${stepMs / 3600e3}-hourly steps: the totals cover ${aest(actualS)} to ${aest(actualE)} AEST (${Math.round((actualE - actualS) / 3600e3)} h), not exactly the requested window`,
    members: n, median_mm: r1(q(totals, 0.5)), p10_mm: r1(q(totals, 0.1)), p90_mm: r1(q(totals, 0.9)), max_mm: r1(totals.at(-1) ?? null),
    raw_exceedance_percent: Object.fromEntries([1, 5, 10, 25, 50, 100].map(mm => [`ge_${mm}mm`, n ? r1(100 * totals.filter(v => v >= mm).length / n) : null])),
    probability_type: 'raw member fraction (uncalibrated)', ...(withMembers ? { member_totals: perMember.map(v => v === null ? null : r1(v)) } : {}) };
}

export function calendarDayAest(day) { const s = Date.parse(day + 'T00:00:00Z') - 10 * 3600e3; return { startUtc: new Date(s).toISOString(), endUtc: new Date(s + 86400e3).toISOString(), kind: 'calendar_day', label: `${day} midnight to midnight AEST` }; }
export function bomDayEnding(day) { const e = Date.parse(day + 'T09:00:00Z') - 10 * 3600e3; return { startUtc: new Date(e - 86400e3).toISOString(), endUtc: new Date(e).toISOString(), kind: 'bom_day', label: `24 h to 9 am AEST ${day}` }; }

/** Extreme alternatives: the members furthest into each tail, with how many members share that tail. */
export function extremes(values, { highMm = 50 } = {}) {
  const v = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!v.length) return { available: false };
  return { available: true, wettest: r1(v.at(-1)), driest: r1(v[0]), members_ge_high: v.filter(x => x >= highMm).length, members: v.length, high_threshold_mm: highMm,
    note: 'Extreme members are shown, not averaged away; their count is a raw fraction, not a probability.' };
}
