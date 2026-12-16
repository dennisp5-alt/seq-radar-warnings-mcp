// DWIE durable resource ledger (Phase 3, owner requirements of 14 Dec 2026, section 5).
//
// Why: in Phase 2 a run's ledger update was committed to the working branch together with its results; a git
// rebase conflict was swallowed, and the run's usage went missing until it was entered by hand. Accounting must never
// depend on a results commit again.
//
// How: one JSON document, updated only by compare-and-swap (CAS) against a store that rejects a write whose parent is
// no longer current (the GitHub store does this with a fast-forward-only ref update on a dedicated branch). Every
// change re-reads, re-applies and retries on conflict, so two overlapping runs cannot both spend the same allowance.
//
//   reserve   before ANY request: a run reserves its maximum spend under a unique run id (idempotent: the same id
//             returns the same reservation). Open reservations count as fully used by everyone else.
//   settle    after the run: actual usage and per-request records replace the reservation (idempotent).
//   recover   open reservations older than RESERVATION_TTL_MS are marked abandoned and kept at their FULL reserved
//             amount (conservative: unknown usage is assumed spent) until a human reconciles them.
//   fail closed: if the ledger cannot be read or written, the run does not start, and a settle that cannot be written
//             leaves the reservation open (still counted in full) and exits with an error.

export const RESERVATION_TTL_MS = 2 * 3600e3;
export const LIMITS = Object.freeze({ API_DAILY_WEIGHTED: 1500, ARCHIVE_BUDGET_BYTES: 20e9,
  // Phase 4: the 300-per-hour DWIE limit is enforced across runs here (rolling 60 minutes, every pool), and the gridded
  // pool has its own daily allowance, ZERO until the owner approves the pilot (approval-dependent: see APPROVALS).
  API_HOURLY_WEIGHTED: 300, GRIDDED_DAILY_WEIGHTED: 0 });
export const POOLS = Object.freeze(['standard', 'gridded']);
const HOUR_MS = 3600e3;

export class AccountingError extends Error {}

export function emptyDoc() {
  return { version: 2, api: { days: {} }, archive: { budget_bytes: LIMITS.ARCHIVE_BUDGET_BYTES, used_bytes: 0, batches: [] }, reservations: {} };
}
const dayAest = (ms) => new Date(ms + 10 * 3600e3).toISOString().slice(0, 10);

/** In-memory store with the same CAS contract as the GitHub store (tests and local dry runs). */
export class MemoryStore {
  constructor(doc = emptyDoc()) { this.doc = structuredClone(doc); this.rev = 'r0'; this.n = 0; this.fail = null; }
  async read() { if (this.fail === 'read') throw new Error('store unreachable'); return { doc: structuredClone(this.doc), rev: this.rev }; }
  async write(doc, parentRev) {
    if (this.fail === 'write') throw new Error('store unreachable');
    if (parentRev !== this.rev) return { ok: false, conflict: true };
    this.doc = structuredClone(doc); this.rev = `r${++this.n}`; return { ok: true, rev: this.rev };
  }
}

export class Ledger {
  constructor(store, { now = () => Date.now(), maxRetries = 8 } = {}) { this.store = store; this.now = now; this.maxRetries = maxRetries; }

  /** Read-modify-CAS with retries. `fn(doc)` mutates and returns a result; throwing aborts without writing. */
  async _txn(label, fn) {
    for (let k = 0; k < this.maxRetries; k++) {
      let cur;
      try { cur = await this.store.read(); } catch (e) { throw new AccountingError(`ledger unreadable (${label}): ${e.message}; failing closed`); }
      const doc = cur.doc || emptyDoc();
      this._recover(doc);
      const result = fn(doc);
      let w;
      try { w = await this.store.write(doc, cur.rev, label); } catch (e) { throw new AccountingError(`ledger write failed (${label}): ${e.message}; failing closed`); }
      if (w.ok) return result;
    }
    throw new AccountingError(`ledger kept changing under ${label}; failing closed`);
  }

  _recover(doc) {
    const t = this.now();
    for (const r of Object.values(doc.reservations)) {
      if (r.status === 'open' && t - Date.parse(r.created_utc) > RESERVATION_TTL_MS) {
        r.status = 'abandoned'; r.abandoned_utc = new Date(t).toISOString();
        r.note = 'never settled: counted at the full reserved amount until reconciled by a person';
      }
    }
  }

  /** Experimental API use for an AEST day: settled actual + open and abandoned reservations at full amount. */
  static apiUse(doc, day) {
    let used = doc.api.days[day]?.used_weighted || 0;
    for (const r of Object.values(doc.reservations)) if (r.kind === 'api' && r.day_aest === day && (r.status === 'open' || r.status === 'abandoned')) used += r.amount;
    return used;
  }
  /** Gridded-pool use for an AEST day (settled + open/abandoned in full). */
  static griddedUse(doc, day) {
    let used = doc.api.days[day]?.gridded_weighted || 0;
    for (const r of Object.values(doc.reservations)) if (r.kind === 'api' && r.pool === 'gridded' && r.day_aest === day && (r.status === 'open' || r.status === 'abandoned')) used += r.amount;
    return used;
  }
  /** Rolling-hour DWIE use (all pools): runs reserved in the last 60 minutes, settled at actual, open/abandoned in full. */
  static hourUse(doc, nowMs) {
    let used = 0;
    for (const r of Object.values(doc.reservations)) {
      if (r.kind !== 'api') continue;
      const t = Date.parse(r.created_utc);
      if (!(t > nowMs - HOUR_MS && t <= nowMs)) continue;
      used += r.status === 'settled' ? Math.max(r.actual ?? r.amount, 0) : r.amount;
    }
    return Math.round(used * 100) / 100;
  }
  /** When rolling-hour headroom for `amount` next becomes available (ISO), or now if it already is. */
  static hourFreeAt(doc, nowMs, amount, limit = LIMITS.API_HOURLY_WEIGHTED) {
    const recent = Object.values(doc.reservations).filter(r => r.kind === 'api' && Date.parse(r.created_utc) > nowMs - HOUR_MS)
      .map(r => ({ t: Date.parse(r.created_utc), w: r.status === 'settled' ? Math.max(r.actual ?? r.amount, 0) : r.amount })).sort((a, b) => a.t - b.t);
    let used = recent.reduce((a, x) => a + x.w, 0);
    if (used + amount <= limit) return new Date(nowMs).toISOString();
    for (const x of recent) { used -= x.w; if (used + amount <= limit) return new Date(x.t + HOUR_MS + 1000).toISOString(); }
    return null;   // amount alone exceeds the hourly limit: it can never be fetched in one run
  }
  static archiveUse(doc) {
    let used = doc.archive.used_bytes;
    for (const r of Object.values(doc.reservations)) if (r.kind === 'archive' && (r.status === 'open' || r.status === 'abandoned')) used += r.amount;
    return used;
  }

  /** Reserve before any request. Idempotent per run_id. Throws AccountingError (fail closed) if it cannot. */
  async reserve({ run_id, kind, amount, env, purpose, pool = 'standard', limits = LIMITS }) {
    if (!/^[A-Za-z0-9:_.-]{6,120}$/.test(run_id || '')) throw new AccountingError('a unique run id is required');
    if (!['api', 'archive'].includes(kind) || !(amount > 0)) throw new AccountingError('reservation needs kind api|archive and a positive amount');
    if (!POOLS.includes(pool)) throw new AccountingError(`unknown pool ${pool}`);
    return this._txn(`reserve ${run_id}`, (doc) => {
      const existing = doc.reservations[run_id];
      if (existing) { if (existing.status !== 'open') throw new AccountingError(`run id ${run_id} was already ${existing.status}`); return { ...existing, reused: true }; }
      if (doc.halt) throw new AccountingError(`spending halted since ${doc.halt.utc}: ${doc.halt.reason}; a person must reconcile and clear it`);
      const day = dayAest(this.now());
      if (kind === 'api') {
        if (pool === 'gridded') {
          const g = Ledger.griddedUse(doc, day);
          if (g + amount > limits.GRIDDED_DAILY_WEIGHTED) throw new AccountingError(`gridded allowance: ${g} used or reserved today + ${amount} > ${limits.GRIDDED_DAILY_WEIGHTED}${limits.GRIDDED_DAILY_WEIGHTED === 0 ? ' (zero until the pilot is approved)' : ''}`);
        } else {
          const use = Ledger.apiUse(doc, day);
          if (use + amount > limits.API_DAILY_WEIGHTED) throw new AccountingError(`experimental API ceiling: ${use} used or reserved today + ${amount} > ${limits.API_DAILY_WEIGHTED}`);
        }
        const h = Ledger.hourUse(doc, this.now());
        if (h + amount > limits.API_HOURLY_WEIGHTED) throw new AccountingError(`hourly limit: ${h} used or reserved in the last 60 minutes + ${amount} > ${limits.API_HOURLY_WEIGHTED}; next headroom ${Ledger.hourFreeAt(doc, this.now(), amount, limits.API_HOURLY_WEIGHTED) ?? 'never (larger than the hourly limit)'}`);
      } else {
        const use = Ledger.archiveUse(doc);
        if (use + amount > doc.archive.budget_bytes) throw new AccountingError(`archive allowance: ${use} used or reserved + ${amount} > ${doc.archive.budget_bytes}`);
      }
      const r = { run_id, kind, amount, env, purpose, ...(kind === 'api' ? { pool } : {}), day_aest: day, created_utc: new Date(this.now()).toISOString(), status: 'open' };
      doc.reservations[run_id] = r;
      return { ...r };
    });
  }

  /**
   * Settle with actual usage and per-request records ({id, weighted|bytes, status}). Idempotent: settling a settled
   * run returns the stored record. Actual use above the reservation is still recorded in full (never hidden).
   */
  settle({ run_id, actual, requests = [], note, observations = [], cooldown_until = null }) {
    return this._txn(`settle ${run_id}`, (doc) => {
      const r = doc.reservations[run_id];
      if (!r) throw new AccountingError(`no reservation ${run_id}`);
      if (r.status === 'settled') return { ...r, reused: true };
      const ids = new Set();
      for (const q of requests) { if (ids.has(q.id)) throw new AccountingError(`duplicate request id ${q.id}`); ids.add(q.id); }
      r.status = 'settled'; r.actual = actual; r.settled_utc = new Date(this.now()).toISOString(); r.requests = requests; if (note) r.note = note;
      if (!(actual >= 0)) throw new AccountingError(`actual usage for ${run_id} must be a number ≥ 0`);
      if (actual > r.amount) {   // never hidden, and no further spending until a person looks at it
        r.overrun = Math.round((actual - r.amount) * 100) / 100;
        doc.halt = { utc: new Date(this.now()).toISOString(), run_id, reason: `${run_id} used ${actual} against a reservation of ${r.amount}` };
      }
      if (r.kind === 'api') {
        const d = (doc.api.days[r.day_aest] ??= { used_weighted: 0, runs: [], observations: [], cooldown_until: null });
        if (r.pool === 'gridded') d.gridded_weighted = Math.round(((d.gridded_weighted || 0) + actual) * 100) / 100;
        else d.used_weighted = Math.round((d.used_weighted + actual) * 100) / 100;
        d.runs.push(run_id);
        (d.observations ??= []).push(...observations);
        if (cooldown_until && (!d.cooldown_until || cooldown_until > d.cooldown_until)) d.cooldown_until = cooldown_until;
      } else { doc.archive.used_bytes += actual; doc.archive.batches.push({ run_id, bytes: actual }); }
      return { ...r };
    });
  }

  /** A person's reconciliation of an abandoned reservation, with the evidence used. */
  reconcile({ run_id, actual, evidence }) {
    return this._txn(`reconcile ${run_id}`, (doc) => {
      const r = doc.reservations[run_id];
      if (!r || r.status !== 'abandoned') throw new AccountingError(`${run_id} is not an abandoned reservation`);
      r.status = 'settled'; r.actual = actual; r.reconciled = evidence; r.settled_utc = new Date(this.now()).toISOString();
      if (r.kind === 'api') { const d = (doc.api.days[r.day_aest] ??= { used_weighted: 0, runs: [] }); d.used_weighted += actual; d.runs.push(run_id); } else doc.archive.used_bytes += actual;
      return { ...r };
    });
  }

  /** A person clears a spending halt after looking at the overrun; the halt and the evidence stay in the history. */
  async clearHalt({ by, evidence }) {
    if (!by || !evidence) throw new AccountingError('clearing a halt needs who and the evidence');
    return this._txn('clear halt', (doc) => {
      if (!doc.halt) return { cleared: false };
      (doc.halt_history ??= []).push({ ...doc.halt, cleared_utc: new Date(this.now()).toISOString(), by, evidence });
      delete doc.halt; return { cleared: true };
    });
  }

  async snapshot() { const { doc } = await this.store.read(); const d = doc || emptyDoc(); this._recover(d); return d; }
}
