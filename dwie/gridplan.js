// Phase 4A: staged gridded retrieval. A full investigation (4 models × 104.4 = 417.6 weighted) cannot fit in one
// 300-per-hour window, so it is fetched in stages: each manual run fetches only the model requests that fit BOTH the
// gridded daily allowance and the DWIE hourly limit (counting open and abandoned reservations), persists the partial
// state, and a later manually started run resumes. No schedule, no limit increase, no duplicate retrieval.
import { Ledger, LIMITS } from './ledger.js';
import { gridCosts, GRID } from './grid.js';

const dayAest = (ms) => new Date(ms + 10 * 3600e3).toISOString().slice(0, 10);
// FNV-1a 64-bit fingerprint of the exact request URL (dwie/ modules stay runtime-neutral: no node:crypto).
const sha = (s) => { let h = 0xcbf29ce484222325n; for (const c of new TextEncoder().encode(s)) { h ^= BigInt(c); h = (h * 0x100000001b3n) & 0xffffffffffffffffn; } return h.toString(16).padStart(16, '0'); };

export function newInvestigation({ id, nominal_cycle_utc, days = 3, models, now = Date.now() }) {
  if (!/^grid-[a-z0-9-]{6,80}$/.test(id || '')) throw new Error('investigation id must look like grid-<slug>');
  if (!nominal_cycle_utc) throw new Error('the intended model cycle must be stated');
  const c = gridCosts({ days, models });
  return { investigation_id: id, grid: GRID.id, created_utc: new Date(now).toISOString(), nominal_cycle_utc, days, status: 'planned',
    models: Object.fromEntries(c.items.map(x => [x.model, { status: 'pending', weighted: x.weighted, request_fp: sha(x.url) }])),
    total_weighted: c.total, stages: [] };
}

/** Which pending model requests fit now. Pure: reads a ledger snapshot, never writes. */
export function planStage(state, ledgerDoc, { now = Date.now(), limits = LIMITS } = {}) {
  const day = dayAest(now);
  const pending = Object.entries(state.models).filter(([, m]) => m.status === 'pending');
  let daily = limits.GRIDDED_DAILY_WEIGHTED - Ledger.griddedUse(ledgerDoc, day);
  let hourly = limits.API_HOURLY_WEIGHTED - Ledger.hourUse(ledgerDoc, now);
  const fetch = [], defer = {};
  for (const [model, m] of pending) {
    if (limits.GRIDDED_DAILY_WEIGHTED === 0) { defer[model] = 'gridded allowance is zero until the pilot is approved'; continue; }
    if (m.weighted > daily) { defer[model] = `daily gridded headroom ${Math.max(0, Math.round(daily * 10) / 10)} < ${m.weighted}`; continue; }
    if (m.weighted > hourly) { defer[model] = `hourly headroom ${Math.max(0, Math.round(hourly * 10) / 10)} < ${m.weighted}`; continue; }
    fetch.push(model); daily -= m.weighted; hourly -= m.weighted;
  }
  const reserve = Math.round(fetch.reduce((a, k) => a + state.models[k].weighted, 0) * 100) / 100;
  const next = fetch.length < pending.length && limits.GRIDDED_DAILY_WEIGHTED > 0
    ? Ledger.hourFreeAt(ledgerDoc, now, reserve + Math.min(...pending.filter(([k]) => !fetch.includes(k)).map(([, m]) => m.weighted)), limits.API_HOURLY_WEIGHTED) : null;   // after this stage's own reservation
  return { fetch, reserve, defer, next_headroom_utc: next, complete_after: fetch.length === pending.length };
}

/** Record one fetched model. Refuses duplicates; flags a cycle that differs from the intended one (never discards it). */
export function recordFetch(state, model, { init_utc, weighted, request_fp, run_id, now = Date.now() }) {
  const m = state.models[model];
  if (!m) throw new Error(`${model} is not part of ${state.investigation_id}`);
  if (m.status === 'fetched') throw new Error(`${model} already fetched for ${state.investigation_id} (duplicate retrieval refused)`);
  if (request_fp && request_fp !== m.request_fp) throw new Error(`${model}: request differs from the planned one`);
  Object.assign(m, { status: 'fetched', init_utc, actual_weighted: weighted, run_id, fetched_utc: new Date(now).toISOString(),
    cycle_match: init_utc === state.nominal_cycle_utc, ...(init_utc !== state.nominal_cycle_utc ? { cycle_note: `served ${init_utc}, intended ${state.nominal_cycle_utc}` } : {}) });
  const all = Object.values(state.models);
  state.status = all.every(x => x.status === 'fetched') ? (all.every(x => x.cycle_match) ? 'complete' : 'complete_mixed_cycles') : 'partial';
  return state;
}
export function recordStage(state, plan, { run_id, now = Date.now() }) {
  state.stages.push({ run_id, utc: new Date(now).toISOString(), fetched: plan.fetch, reserved: plan.reserve, deferred: plan.defer });
  return state;
}
