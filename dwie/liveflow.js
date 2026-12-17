// Phase 7B architecture (PREPARED, not deployed): manually initiated live investigations from the experimental app.
// Two separate kinds of request:
//   read     – remote retrieval of STORED (frozen) records: read-only, zero weather-API cost, no state change anywhere.
//   acquire  – NEW model-data acquisition for a target place and date: a request record that moves through explicit
//              states; each transition has a guard. Independent freezing happens before any BOM retrieval.
// Pure functions only: nothing here sends a request, reserves, deploys or schedules. See
// docs/dwie/phase7b/LIVE-INVESTIGATION-ARCHITECTURE.md.
export const LIVEFLOW_VERSION = 'liveflow-1 (prepared)';
export const STATES = Object.freeze(['draft', 'submitted', 'approved', 'planned', 'reserved', 'acquired', 'frozen', 'bom_retrieved', 'compared', 'published', 'cancelled', 'failed']);
const NEXT = Object.freeze({ draft: ['submitted', 'cancelled'], submitted: ['approved', 'cancelled'], approved: ['planned', 'cancelled'], planned: ['reserved', 'cancelled'],
  reserved: ['acquired', 'failed'], acquired: ['frozen', 'failed'], frozen: ['bom_retrieved', 'published'], bom_retrieved: ['compared'], compared: ['published'], published: [], cancelled: [], failed: [] });
export class FlowError extends Error {}
export const LIMITS = Object.freeze({ hourly: 300, daily_standard: 1500, combined_hard_stop: 8000 });

/** Classify an app request: reading stored records never touches the acquisition path. */
export function requestKind(req) {
  if (req?.kind === 'read') return { kind: 'read', api_weighted: 0, state_change: false, note: 'remote retrieval of stored frozen records (read-only)' };
  if (req?.kind === 'acquire') return { kind: 'acquire', note: 'new model-data acquisition: approval, cost plan, ledger reservation, freeze before BOM' };
  throw new FlowError('request kind must be read or acquire');
}

/** Advance an acquisition request by one event. Returns a new record (the input is not modified) or throws. */
export function advance(r, event, ctx = {}) {
  const to = event.to, now = ctx.nowUtc ?? new Date().toISOString();
  if (r.kind !== 'acquire') throw new FlowError('only acquisition requests have states');
  if (!(NEXT[r.state] || []).includes(to)) throw new FlowError(`${r.state} → ${to} is not allowed`);
  const g = {
    submitted: () => { if (!r.target?.places?.length || !r.target?.focus_day) throw new FlowError('target place and date required'); if (r.target.focus_day < (ctx.todayAest ?? now.slice(0, 10))) throw new FlowError('past target dates are not live investigations (archive path and hold-out rules apply)'); },
    approved: () => { if (event.by !== ctx.owner || !event.authorised_utc) throw new FlowError('approval must come from the owner, with a time'); if (event.request_id !== r.id) throw new FlowError('approval must name this request'); },
    planned: () => { const p = event.plan; if (!p || !(p.total_weighted > 0) || !Array.isArray(p.url_sha256)) throw new FlowError('an exact cost plan (URL hashes and weighted total) is required');
      if (p.items?.some(i => i.weighted > LIMITS.hourly)) throw new FlowError('a single request exceeds the hourly limit');
      if (ctx.usedToday + p.total_weighted > LIMITS.daily_standard) throw new FlowError('plan exceeds the remaining daily allowance'); },
    reserved: () => { if (!event.reservation?.run_id || event.reservation.amount < r.plan.total_weighted) throw new FlowError('a durable-ledger reservation covering the plan is required'); },
    acquired: () => { if (!event.raw?.length || event.raw.some(x => !/^[0-9a-f]{64}$/.test(x.sha256 || ''))) throw new FlowError('raw files with SHA-256 are required'); if (event.raw.some(x => x.bom)) throw new FlowError('BOM data may not be acquired before the freeze'); },
    frozen: () => { if (!/^[0-9a-f]{64}$/.test(event.frozen_sha256 || '')) throw new FlowError('freeze needs the frozen record hash'); },
    bom_retrieved: () => { if (!(Date.parse(event.bom_retrieved_utc) > Date.parse(r.frozen_utc))) throw new FlowError('BOM retrieval must come after the freeze'); },
    compared: () => {}, published: () => { if (!r.frozen_sha256) throw new FlowError('only frozen records are published'); }, cancelled: () => {},
    failed: () => { if (!Number.isFinite(event.actual_weighted)) throw new FlowError('a failed acquisition must still settle actual use'); },
  }[to];
  g();
  const n = { ...r, state: to, history: [...(r.history || []), { from: r.state, to, utc: now }] };
  if (to === 'approved') n.approval = { by: event.by, authorised_utc: event.authorised_utc };
  if (to === 'planned') n.plan = event.plan;
  if (to === 'reserved') n.reservation = event.reservation;
  if (to === 'acquired') n.raw = event.raw;
  if (to === 'frozen') { n.frozen_sha256 = event.frozen_sha256; n.frozen_utc = now; }
  if (to === 'bom_retrieved') n.bom_retrieved_utc = event.bom_retrieved_utc;
  if (to === 'failed') n.actual_weighted = event.actual_weighted;
  return Object.freeze(n);
}
