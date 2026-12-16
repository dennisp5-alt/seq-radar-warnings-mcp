// Phase 7A: evaluation toolkit. Pure functions, tested on synthetic records with known answers. Nothing here opens a
// protected dataset: hold-out records reach these functions only through dwie/outcomes.js after a separately
// authorised Phase 7C opening. Missing values are excluded and counted, never treated as zero or as "dry".
export const EVALUATE_VERSION = 'eval-1';

const fin = (x) => typeof x === 'number' && Number.isFinite(x);
const r4 = (x) => (fin(x) ? Math.round(x * 1e4) / 1e4 : null);
const quantile = (a, p) => { if (!a.length) return null; const v = [...a].sort((x, y) => x - y), k = (v.length - 1) * p, lo = Math.floor(k); return v[lo] + (v[Math.ceil(k)] - v[lo]) * (k - lo); };

// ---------------- time integrity (protocol §8; supplement §S4)
export const TIME_FIELDS = Object.freeze(['init_utc', 'available_utc', 'issue_utc', 'valid_utc', 'obs_utc', 'obs_published_utc', 'verification_utc']);
/**
 * A forecast record may only use model data available before its issue time and observations published before it.
 * Returns {eligible, reasons, kind}; never repairs a record. Replays of new candidates on archived inputs are labelled.
 */
export function checkAvailability(rec) {
  const t = (k) => (rec[k] ? Date.parse(rec[k]) : NaN), reasons = [];
  if (!fin(t('issue_utc'))) reasons.push('issue time missing');
  if (!fin(t('init_utc'))) reasons.push('model initialisation time missing');
  if (!fin(t('available_utc'))) reasons.push('model availability time missing (publication delay not recorded)');
  if (fin(t('available_utc')) && fin(t('init_utc')) && t('available_utc') < t('init_utc')) reasons.push('availability before initialisation');
  if (fin(t('available_utc')) && fin(t('issue_utc')) && t('available_utc') > t('issue_utc')) reasons.push('model run published after the issue time (post-issuance input)');
  for (const o of rec.inputs_observations || []) {
    const pub = Date.parse(o.published_utc ?? o.obs_utc);
    if (!fin(pub)) reasons.push(`input observation ${o.id ?? '?'} has no publication or observation time`);
    else if (pub > t('issue_utc')) reasons.push(`input observation ${o.id ?? '?'} published after the issue time`);
  }
  if (fin(t('valid_utc')) && fin(t('issue_utc')) && t('valid_utc') < t('issue_utc')) reasons.push('valid time before issue time (not a forecast)');
  return { eligible: reasons.length === 0, reasons, kind: rec.replay ? 'archived-input replay (not an operational historical forecast)' : 'issued forecast' };
}

/** Duplicate records (same candidate, issue, valid, location, variable) are reported, and only the first is kept. */
export function dedupe(records, key = (r) => [r.candidate, r.issue_utc, r.valid_utc, r.location, r.variable].join('|')) {
  const seen = new Map(), dups = [];
  for (const r of records) { const k = key(r); if (seen.has(k)) dups.push(k); else seen.set(k, r); }
  return { records: [...seen.values()], duplicates: dups };
}

// ---------------- point verification
export function pointMetrics(pairs) {
  const ok = pairs.filter(p => fin(p.f) && fin(p.o)), e = ok.map(p => p.f - p.o), ae = e.map(Math.abs);
  const n = ok.length, miss = pairs.length - n;
  if (!n) return { n: 0, n_missing: miss, coverage: pairs.length ? 0 : null, me: null, mae: null, rmse: null, medae: null, q90_abs: null };
  return { n, n_missing: miss, coverage: r4(n / pairs.length), me: r4(e.reduce((a, b) => a + b, 0) / n), bias: r4(e.reduce((a, b) => a + b, 0) / n), mae: r4(ae.reduce((a, b) => a + b, 0) / n),
    rmse: r4(Math.sqrt(e.reduce((a, b) => a + b * b, 0) / n)), medae: r4(quantile(ae, 0.5)), q10_err: r4(quantile(e, 0.1)), q90_err: r4(quantile(e, 0.9)), q90_abs: r4(quantile(ae, 0.9)) };
}
/** Stratify pairs by a key function; each stratum carries its own coverage. */
export function stratify(pairs, keyFn) {
  const g = {}; for (const p of pairs) (g[keyFn(p)] ??= []).push(p);
  return Object.fromEntries(Object.entries(g).map(([k, v]) => [k, pointMetrics(v)]));
}

// ---------------- circular statistics (wind direction)
export const angDiff = (f, o) => { const d = ((f - o) % 360 + 540) % 360 - 180; return d === -180 ? 180 : d; };   // signed, in (-180, 180]
export function circularWind(pairs) {
  const ok = pairs.filter(p => fin(p.fdir) && fin(p.odir)), d = ok.map(p => angDiff(p.fdir, p.odir));
  const sinM = d.reduce((a, x) => a + Math.sin(x * Math.PI / 180), 0) / (d.length || 1), cosM = d.reduce((a, x) => a + Math.cos(x * Math.PI / 180), 0) / (d.length || 1);
  const vec = pairs.filter(p => fin(p.fdir) && fin(p.odir) && fin(p.fspd) && fin(p.ospd)).map(p => {
    const uv = (s, dir) => [-s * Math.sin(dir * Math.PI / 180), -s * Math.cos(dir * Math.PI / 180)];
    const [fu, fv] = uv(p.fspd, p.fdir), [ou, ov] = uv(p.ospd, p.odir); return (fu - ou) ** 2 + (fv - ov) ** 2; });
  return { n: d.length, n_missing: pairs.length - d.length, mean_signed_deg: d.length ? r4(Math.atan2(sinM, cosM) * 180 / Math.PI) : null,
    mae_deg: d.length ? r4(d.reduce((a, x) => a + Math.abs(x), 0) / d.length) : null, resultant_length: d.length ? r4(Math.hypot(sinM, cosM)) : null,
    vector_rmse: vec.length ? r4(Math.sqrt(vec.reduce((a, b) => a + b, 0) / vec.length)) : null,
    note: 'directions differenced on the circle; calm or variable reports are missing, not 0°' };
}

// ---------------- rainfall windows and categorical rain
/** Windows: {start_utc, end_utc, kind}. Only equivalent or defensibly aligned windows may be compared. */
export function alignWindows(fw, ow, { toleranceH = 0 } = {}) {
  const ds = (Date.parse(fw.start_utc) - Date.parse(ow.start_utc)) / 36e5, de = (Date.parse(fw.end_utc) - Date.parse(ow.end_utc)) / 36e5;
  if (![ds, de].every(fin)) return { status: 'incompatible', reason: 'unreadable window' };
  if (ds === 0 && de === 0) return { status: 'equivalent', shift_h: 0 };
  if (Math.abs(ds) <= toleranceH && Math.abs(de) <= toleranceH && ds === de) return { status: 'aligned (shifted)', shift_h: ds, note: 'same length, shifted within the pre-specified tolerance; reported per value' };
  return { status: 'incompatible', start_diff_h: ds, end_diff_h: de, reason: 'different accumulation windows are not compared' };
}
export function rainMetrics(pairs, { wetMm = 0.2, thresholds = [1, 5, 10, 25, 50] } = {}) {
  const ok = pairs.filter(p => fin(p.f) && fin(p.o) && (p.window_status ?? 'equivalent') !== 'incompatible');
  const base = pointMetrics(ok.map(p => ({ f: p.f, o: p.o })));
  const cat = (thr) => contingency(ok.map(p => ({ forecast: p.f >= thr, observed: p.o >= thr ? 'yes' : 'no' })));
  return { ...base, n_incompatible_window: pairs.filter(p => p.window_status === 'incompatible').length, n_missing: pairs.length - ok.length,
    wet_day: cat(wetMm), thresholds: Object.fromEntries(thresholds.map(t => [`ge_${t}mm`, cat(t)])),
    note: 'one dry station does not establish a dry region; coverage rules apply before area claims' };
}

// ---------------- categorical (hazards, initiation)
export function contingency(rows) {
  let h = 0, m = 0, f = 0, c = 0, unknown = 0, noForecast = 0;
  for (const r of rows) {
    if (r.forecast === null || r.forecast === undefined) { noForecast++; continue; }
    if (!['yes', 'no'].includes(r.observed)) { unknown++; continue; }   // unknown / insufficient coverage: excluded, never "no"
    if (r.forecast && r.observed === 'yes') h++; else if (!r.forecast && r.observed === 'yes') m++; else if (r.forecast) f++; else c++;
  }
  const div = (a, b) => (b ? r4(a / b) : null);
  return { hits: h, misses: m, false_alarms: f, correct_negatives: c, excluded_unknown: unknown, excluded_no_forecast: noForecast,
    pod: div(h, h + m), far: div(f, h + f), csi: div(h, h + m + f), frequency_bias: div(h + f, h + m), n_scored: h + m + f + c };
}

// ---------------- probabilistic and ensemble
/** Raw member probability; null when fewer than minFraction of expected members are present (missing ≠ dry). */
export function memberProbability(members, threshold, { expected = members.length, minFraction = 0.9 } = {}) {
  const ok = members.filter(fin);
  if (!expected || ok.length / expected < minFraction) return { p: null, members_used: ok.length, members_expected: expected, reason: 'too many missing members' };
  return { p: r4(ok.filter(x => x >= threshold).length / ok.length), members_used: ok.length, members_expected: expected };
}
export function brier(rows) {
  const ok = rows.filter(r => fin(r.p) && (r.o === 0 || r.o === 1));
  if (!ok.length) return { n: 0, bs: null };
  const bs = ok.reduce((a, r) => a + (r.p - r.o) ** 2, 0) / ok.length, base = ok.reduce((a, r) => a + r.o, 0) / ok.length;
  return { n: ok.length, n_missing: rows.length - ok.length, bs: r4(bs), climatology: r4(base), bs_climatology: r4(base * (1 - base)) };
}
export const brierSkill = (bs, bsRef) => (fin(bs) && fin(bsRef) && bsRef > 0 ? r4(1 - bs / bsRef) : null);
/** Murphy decomposition with fixed bins; reliability, resolution, uncertainty and the reliability diagram rows. */
export function reliability(rows, { bins = 10 } = {}) {
  const ok = rows.filter(r => fin(r.p) && (r.o === 0 || r.o === 1)), n = ok.length; if (!n) return { n: 0, bins: [] };
  const ob = ok.reduce((a, r) => a + r.o, 0) / n, B = Array.from({ length: bins }, () => ({ n: 0, sp: 0, so: 0 }));
  for (const r of ok) { const k = Math.min(bins - 1, Math.floor(r.p * bins)); B[k].n++; B[k].sp += r.p; B[k].so += r.o; }
  let rel = 0, res = 0; const out = B.map((b, k) => { if (!b.n) return { bin: k, n: 0, mean_p: null, obs_freq: null }; const mp = b.sp / b.n, of = b.so / b.n; rel += b.n * (mp - of) ** 2; res += b.n * (of - ob) ** 2; return { bin: k, n: b.n, mean_p: r4(mp), obs_freq: r4(of) }; });
  return { n, reliability: r4(rel / n), resolution: r4(res / n), uncertainty: r4(ob * (1 - ob)), bins: out };
}
/** AUC via the Mann–Whitney statistic (ties count half). */
export function auc(rows) {
  const pos = rows.filter(r => r.o === 1 && fin(r.s)).map(r => r.s), neg = rows.filter(r => r.o === 0 && fin(r.s)).map(r => r.s);
  if (!pos.length || !neg.length) return { auc: null, n_pos: pos.length, n_neg: neg.length };
  let u = 0; for (const a of pos) for (const b of neg) u += a > b ? 1 : a === b ? 0.5 : 0;
  return { auc: r4(u / (pos.length * neg.length)), n_pos: pos.length, n_neg: neg.length };
}
/** Ensemble CRPS (energy form, fair-free): E|X−y| − ½E|X−X'|. */
export function crpsEnsemble(members, y) {
  const x = members.filter(fin); if (!x.length || !fin(y)) return null;
  const t1 = x.reduce((a, v) => a + Math.abs(v - y), 0) / x.length;
  let t2 = 0; for (const a of x) for (const b of x) t2 += Math.abs(a - b);
  return r4(t1 - t2 / (2 * x.length * x.length));
}
export function rankHistogram(cases) {
  const counts = {}; let skipped = 0;
  for (const c of cases) { const x = c.members.filter(fin); if (!fin(c.o) || !x.length) { skipped++; continue; } const k = x.filter(v => v < c.o).length; counts[`${k}/${x.length}`] = (counts[`${k}/${x.length}`] || 0) + 1; }
  return { counts, skipped };
}
export function spreadError(cases) {
  const ok = cases.map(c => ({ x: c.members.filter(fin), o: c.o })).filter(c => c.x.length > 1 && fin(c.o));
  if (!ok.length) return { n: 0 };
  const sd = ok.map(c => { const m = c.x.reduce((a, b) => a + b, 0) / c.x.length; return { m, s: Math.sqrt(c.x.reduce((a, b) => a + (b - m) ** 2, 0) / (c.x.length - 1)) }; });
  return { n: ok.length, mean_spread: r4(sd.reduce((a, b) => a + b.s, 0) / ok.length), rmse_mean: r4(Math.sqrt(ok.reduce((a, c, i) => a + (sd[i].m - c.o) ** 2, 0) / ok.length)) };
}

// ---------------- independent events (protocol §3 day rule; supplement §S5)
/**
 * Group records into independent events: same region family and regime, start times within gapHours chain together.
 * An event starting before midnight belongs to its start day (protocol §3). Model cycles and stations of one event
 * are one event.
 */
export function groupEvents(records, { gapHours = 6, regionKey = (r) => r.region, regimeKey = (r) => r.regime ?? 'unclassified' } = {}) {
  const sorted = [...records].filter(r => fin(Date.parse(r.time_utc))).sort((a, b) => Date.parse(a.time_utc) - Date.parse(b.time_utc)), events = [];
  for (const r of sorted) {
    const k = `${regionKey(r)}|${regimeKey(r)}`, t = Date.parse(r.time_utc);
    const ev = [...events].reverse().find(e => e.key === k && t - e.last <= gapHours * 36e5);
    if (ev) { ev.records.push(r); ev.last = t; ev.stations.add(r.station ?? '?'); }
    else events.push({ key: k, region: regionKey(r), regime: regimeKey(r), start_utc: r.time_utc, last: t, records: [r], stations: new Set([r.station ?? '?']) });
  }
  return events.map((e, i) => ({ id: `ev-${i + 1}`, region: e.region, regime: e.regime, start_utc: e.start_utc, day_aest: new Date(Date.parse(e.start_utc) + 10 * 36e5).toISOString().slice(0, 10),
    raw_records: e.records.length, stations: e.stations.size, records: e.records }));
}

// ---------------- uncertainty: event-level (block) bootstrap, deterministic seed
export function mulberry32(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export function blockBootstrap(blocks, stat, { B = 2000, seed = 20261214, alpha = 0.10 } = {}) {
  if (!blocks.length) return { estimate: null, lo: null, hi: null, blocks: 0 };
  const rnd = mulberry32(seed), est = stat(blocks.flat()), vals = [];
  for (let b = 0; b < B; b++) { const s = []; for (let i = 0; i < blocks.length; i++) s.push(...blocks[Math.floor(rnd() * blocks.length)]); const v = stat(s); if (fin(v)) vals.push(v); }
  return { estimate: r4(est), lo: r4(quantile(vals, alpha / 2)), hi: r4(quantile(vals, 1 - alpha / 2)), blocks: blocks.length, resamples: vals.length, level: 1 - alpha, method: 'block bootstrap by independent event (or day)' };
}

// ---------------- matched comparisons
export const MATCH_KEYS = Object.freeze(['issue_utc', 'valid_utc', 'location', 'lead_h', 'window', 'hazard', 'obs_source']);
export function matchedPairs(a, b, { keys = MATCH_KEYS, allowIssueDiffH = 0 } = {}) {
  const k = (r) => keys.filter(x => x !== 'issue_utc').map(x => JSON.stringify(r[x] ?? null)).join('|');
  const ib = new Map(b.map(r => [k(r), r])), pairs = [], unmatched = [], unequal = [];
  for (const r of a) {
    const s = ib.get(k(r)); if (!s) { unmatched.push(k(r)); continue; }
    const dh = (Date.parse(r.issue_utc) - Date.parse(s.issue_utc)) / 36e5;
    if (Math.abs(dh) > allowIssueDiffH) { unequal.push({ key: k(r), issue_diff_h: dh, note: 'candidates had different information; not a like-for-like comparison' }); continue; }
    pairs.push({ a: r, b: s });
  }
  return { pairs, unmatched, unequal_information: unequal };
}

// ---------------- calibration isolation (protocol: development data only; supplement §S7)
export function fitCalibration(rows, { method = 'none', minPerBin = 20, bins = 5, periodOf }) {
  if (typeof periodOf !== 'function') throw new Error('periodOf is required so calibration can prove it saw development data only');
  const bad = rows.filter(r => periodOf(r.valid_utc) !== 'development');
  if (bad.length) throw new Error(`calibration may only use development records; ${bad.length} other record(s) supplied`);
  if (method === 'none') return { method: 'none', status: 'raw probabilities retained', frozen: true };
  if (method !== 'binned') throw new Error(`calibration method ${method} is not pre-specified`);
  const ok = rows.filter(r => fin(r.p) && (r.o === 0 || r.o === 1)), table = [];
  for (let k = 0; k < bins; k++) { const sel = ok.filter(r => Math.min(bins - 1, Math.floor(r.p * bins)) === k); table.push({ bin: k, n: sel.length, mapped: sel.length >= minPerBin ? r4(sel.reduce((a, r) => a + r.o, 0) / sel.length) : null }); }
  if (table.some(t => t.mapped === null)) return { method: 'none', status: 'insufficient development sample for binned calibration; raw probabilities retained (calibration unvalidated)', table, frozen: true };
  return { method: 'binned', table, frozen: true };
}

// ---------------- ablation reproducibility
const canon = (x) => Array.isArray(x) ? `[${x.map(canon).join(',')}]` : x && typeof x === 'object' ? `{${Object.keys(x).sort().map(k => `${JSON.stringify(k)}:${canon(x[k])}`).join(',')}}` : JSON.stringify(x);
/** FNV-1a over canonical JSON: a reproducibility fingerprint, not a security hash (manifests use SHA-256). */
export function stableHash(obj) { let h = 0x811c9dc5; for (const ch of canon(obj)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); }
export function ablationRun({ candidate, removed = [], inputs }, scorer) {
  if (!candidate?.candidate_id || !candidate?.frozen) throw new Error('ablation runs need a frozen candidate manifest');
  const config = { candidate: candidate.candidate_id, commit: candidate.git_commit, removed: [...removed].sort() };
  const result = scorer(inputs, config);
  return { config, config_hash: stableHash(config), inputs_hash: stableHash(inputs), result, result_hash: stableHash(result) };
}
