// DWIE budget guard (Phase 1, strengthened in Phase 2 on the owner's instructions of 14 Dec 2026).
//
// Limits (unchanged): 1,500 weighted Open-Meteo calls a day for ALL experimental use in every environment (GitHub
// Actions included: provider terms and the project budget apply wherever a request comes from); combined production +
// experimental hard stop 8,000; experimental work stops for the day once production alone reaches 6,500; 300 an hour;
// 6 small trigger checks a day kept separate; no gridded allowance unless a batch is approved.
//
// Phase 2 additions
// - Reservations: a request's cost is reserved atomically BEFORE it is sent (concurrent callers cannot both pass a
//   check and then overspend), and settled with the actual cost afterwards.
// - Aggregate ledger: `ledger` holds today's experimental use and observations from every environment (persisted by
//   the caller, e.g. docs/dwie/budget/<day>.json, committed by each run). The guard starts from it.
// - HTTP 429 policy (production counters are cumulative per AEST day, so only CHANGES carry timing information):
//     existing   429s already counted before the first experimental observation of the day are of unknown age:
//                a settle check (two reads SETTLE_MS apart) must show no increase, then work runs cautiously
//                (hourly limit halved) for the first hour.
//     new        any increase between two observations (by any environment, recorded in the ledger) is treated as
//                having happened at the moment it was detected: suspend at once, cooldown COOLDOWN_MS.
//     recovery   after a cooldown, a settle check must show no further increase; then the hourly limit is halved
//                for RECOVERY_MS. Production's own failures (errors +3 or more) are treated the same way.
//   The guard never tries to judge production's 429s as harmless; it only refuses to add load while they rise.

export const LIMITS = Object.freeze({
  DWIE_DAILY_WEIGHTED: 1500,
  COMBINED_DAILY_WEIGHTED: 8000,
  DWIE_HOURLY_WEIGHTED: 300,
  PRODUCTION_HEADROOM_STOP: 6500,
  TRIGGER_CHECKS_PER_DAY: 6,
  TRIGGER_MAX_WEIGHTED_EACH: 20,
  GRIDDED_BYTES_PER_DAY: 0,
  MAX_CONSECUTIVE_FAILURES: 2,
});
export const POLICY = Object.freeze({ COOLDOWN_MS: 30 * 60e3, SETTLE_MS: 5 * 60e3, CAUTIOUS_MS: 60 * 60e3, RECOVERY_MS: 60 * 60e3, ERRORS_JUMP: 3 });

export function dayAest(ms) { return new Date(ms + 10 * 3600e3).toISOString().slice(0, 10); }

export function emptyLedger(day) { return { day_aest: day, used: { points: 0, trigger: 0, triggerChecks: 0, gridded: 0 }, runs: [], observations: [], cooldown_until: null }; }

export class BudgetGuard {
  /**
   * @param {object} o
   * @param {() => Promise<{weighted:number,http_429:number,errors:number}>} o.productionUsage production's counters today
   * @param {object} [o.ledger] today's aggregate experimental ledger (all environments); defaults to empty
   * @param {string} [o.env] where this run executes (e.g. 'actions:123', 'local')
   * @param {(ms:number)=>Promise<void>} [o.sleep] injected for the settle check
   * @param {object} [o.limits] test overrides; can never raise an approved limit
   * @param {object} [o.used] legacy: today's use (Phase 1 callers)
   */
  constructor({ productionUsage, ledger, env = 'local', now = () => Date.now(), sleep = (ms) => new Promise(r => setTimeout(r, ms)), limits = {}, policy = {}, used }) {
    for (const [k, v] of Object.entries(limits)) if (!(k in LIMITS) || v > LIMITS[k]) throw new Error(`limit ${k} cannot be raised`);
    this.limits = { ...LIMITS, ...limits };
    this.policy = { ...POLICY, ...policy };
    this.productionUsage = productionUsage; this.now = now; this.sleep = sleep; this.env = env;
    this.day = dayAest(now());
    this.ledger = ledger && ledger.day_aest === this.day ? structuredClone(ledger) : emptyLedger(this.day);
    if (used) Object.assign(this.ledger.used, used);
    this.used = this.ledger.used;                 // shared object: what this run spends is added to today's total
    this.reserved = 0;
    this.hour = [];
    this.hourlyFactor = 1;
    this.cautiousUntil = 0;
    this.last = null;
    this.failures = 0;
    this.suspended = null;
    this.run = { env, started_utc: new Date(now()).toISOString(), weighted: 0, requests: 0, http_429: 0, suspended: null };
    this._lock = Promise.resolve();
  }

  _observe(p, note) {
    const o = { utc: new Date(this.now()).toISOString(), env: this.env, weighted: p.weighted, http_429: p.http_429, errors: p.errors, note };
    this.ledger.observations.push(o); this.last = o; return o;
  }

  _suspend(reason, cooldown = false) {
    this.suspended = reason; this.run.suspended = reason;
    if (cooldown) this.ledger.cooldown_until = new Date(this.now() + this.policy.COOLDOWN_MS).toISOString();
    return { ok: false, reason };
  }

  _rose(prev, p) {
    if (p.http_429 > prev.http_429) return `production HTTP 429 responses rose (${prev.http_429} → ${p.http_429})`;
    if (p.errors >= prev.errors + this.policy.ERRORS_JUMP) return `production upstream failures rose (${prev.errors} → ${p.errors})`;
    return null;
  }

  /** Start of a run: apply the cooldown, compare with the last observation by ANY environment, settle-check if needed. */
  async start() {
    if (this.ledger.cooldown_until && Date.parse(this.ledger.cooldown_until) > this.now()) return this._suspend(`cooldown until ${this.ledger.cooldown_until}`);
    const prior = this.ledger.observations.at(-1) || null;
    // Phase 4: if production's usage cannot be established reliably, the experimental run is deferred (never assumed 0).
    let p;
    try { p = await this.productionUsage(); } catch (e) { return this._suspend(`combined usage unknown (${e.message}): deferred`); }
    if (!p || !Number.isFinite(p.weighted) || !Number.isFinite(p.http_429)) return this._suspend('combined usage unknown: deferred');
    if (prior) { const r = this._rose(prior, p); if (r) { this._observe(p, 'start'); return this._suspend(r + ' since the last observation', true); } }
    this._observe(p, 'start');
    const recovering = Boolean(this.ledger.cooldown_until);
    const unknownAge = !prior && p.http_429 > 0;
    if (recovering || unknownAge) {
      await this.sleep(this.policy.SETTLE_MS);
      const q = await this.productionUsage();
      this._observe(q, 'settle');
      const r = this._rose(p, q);
      if (r) return this._suspend(r + ' during the settle check', true);
      this.cautiousUntil = this.now() + (recovering ? this.policy.RECOVERY_MS : this.policy.CAUTIOUS_MS);
      this.hourlyFactor = 0.5;
      if (recovering) this.ledger.cooldown_until = null;
    }
    return this._evaluate(this.last, 0, 'points', 0);
  }

  _evaluate(p, weighted, allowance, bytes) {
    if (p.weighted >= this.limits.PRODUCTION_HEADROOM_STOP) return this._suspend(`production use is high today (${p.weighted} weighted)`);
    const exp = this.used.points + this.used.trigger + this.reserved;
    if (p.weighted + exp + weighted > this.limits.COMBINED_DAILY_WEIGHTED) return { ok: false, reason: 'combined daily hard stop (8,000 weighted)' };
    const t = this.now();
    this.hour = this.hour.filter(([ms]) => t - ms < 3600e3);
    const hourly = this.limits.DWIE_HOURLY_WEIGHTED * (t < this.cautiousUntil ? this.hourlyFactor : 1);
    if (this.hour.reduce((n, [, w]) => n + w, 0) + weighted > hourly) return { ok: false, reason: `hourly limit (${hourly} weighted)` };
    if (allowance === 'points') {
      if (exp + weighted > this.limits.DWIE_DAILY_WEIGHTED) return { ok: false, reason: 'experimental daily ceiling (1,500 weighted, all environments)' };
    } else if (allowance === 'trigger') {
      if (weighted > this.limits.TRIGGER_MAX_WEIGHTED_EACH) return { ok: false, reason: 'a trigger check must be lightweight' };
      if (this.used.triggerChecks >= this.limits.TRIGGER_CHECKS_PER_DAY) return { ok: false, reason: 'trigger checks used up for today' };
      if (exp + weighted > this.limits.DWIE_DAILY_WEIGHTED) return { ok: false, reason: 'experimental daily ceiling (1,500 weighted, all environments)' };
    } else if (allowance === 'gridded') {
      if (this.used.gridded + bytes > this.limits.GRIDDED_BYTES_PER_DAY) return { ok: false, reason: 'no gridded allowance approved' };
    } else return { ok: false, reason: `unknown allowance ${allowance}` };
    return { ok: true };
  }

  /** Check only (no reservation). Prefer reserve() wherever requests can overlap. */
  async check(weighted, allowance = 'points', bytes = 0) {
    if (this.suspended) return { ok: false, reason: this.suspended };
    if (dayAest(this.now()) !== this.day) return this._suspend('AEST day changed during the run; start again');
    if (!this.last) return { ok: false, reason: 'start() not called' };
    const p = await this.productionUsage();
    const r = this._rose(this.last, p);
    this._observe(p, 'check');
    if (r) return this._suspend(r, true);
    return this._evaluate(p, weighted, allowance, bytes);
  }

  /** Atomic: check and reserve in one step, serialised across concurrent callers. Returns {ok, token}. */
  reserve(weighted, allowance = 'points', bytes = 0) {
    const next = this._lock.then(async () => {
      const c = await this.check(weighted, allowance, bytes);
      if (!c.ok) return c;
      this.reserved += weighted;
      this.hour.push([this.now(), weighted]);
      return { ok: true, token: { weighted, allowance } };
    });
    this._lock = next.catch(() => {});
    return next;
  }

  /** Settle a reservation with what the request actually cost and how it went. */
  settle(token, { weighted = token.weighted, status = 200, bytes = 0, triggerCheck = false } = {}) {
    this.reserved -= token.weighted;
    const h = this.hour.find(([, w]) => w === token.weighted); if (h) h[1] = weighted;
    return this._book(weighted, token.allowance, bytes, status, triggerCheck);
  }

  /** Legacy (Phase 1): record without a reservation. */
  record({ weighted = 0, allowance = 'points', bytes = 0, status = 200, triggerCheck = false }) {
    this.hour.push([this.now(), weighted]);
    return this._book(weighted, allowance, bytes, status, triggerCheck);
  }

  _book(weighted, allowance, bytes, status, triggerCheck) {
    if (allowance === 'gridded') this.used.gridded += bytes; else this.used[allowance] += weighted;
    if (triggerCheck) this.used.triggerChecks += 1;
    this.run.weighted += weighted; this.run.requests += 1;
    if (status === 429) { this.run.http_429 += 1; return this._suspend('experimental request received HTTP 429', true); }
    if (status === 0 || status >= 500) {
      this.failures += 1;
      if (this.failures >= this.limits.MAX_CONSECUTIVE_FAILURES) return this._suspend('upstream failures');
    } else this.failures = 0;
    return { ok: true };
  }

  /** The ledger to persist after the run (today's aggregate, with this run appended). */
  finish() {
    this.run.ended_utc = new Date(this.now()).toISOString();
    this.ledger.runs.push(this.run);
    return this.ledger;
  }
}
