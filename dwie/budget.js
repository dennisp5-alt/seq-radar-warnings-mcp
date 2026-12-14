// DWIE budget guard (Phase 1, owner-approved 14 Dec 2026). Checked before EVERY request and again after it.
//
// - Production comes first: DWIE stops whenever production's use, failures or HTTP 429 responses rise.
// - 1,500 weighted Open-Meteo calls a day is DWIE's ceiling (a limit, not a target).
// - Combined hard stop: production + DWIE never above 8,000 weighted calls in an AEST day (the free tier is 10,000),
//   and no more than DWIE_HOURLY in any hour of DWIE's own use.
// - The lightweight trigger allowance (a few small investigation checks a day) is separate from point fetches, and
//   gridded downloads have their own byte allowance, which is ZERO unless the owner approves a batch.
// Pure logic: the caller supplies production's counters (read through the read-only evidence interface).

export const LIMITS = Object.freeze({
  DWIE_DAILY_WEIGHTED: 1500,
  COMBINED_DAILY_WEIGHTED: 8000,
  DWIE_HOURLY_WEIGHTED: 300,
  PRODUCTION_HEADROOM_STOP: 6500,   // production alone at or above this: DWIE does nothing that day
  TRIGGER_CHECKS_PER_DAY: 6,
  TRIGGER_MAX_WEIGHTED_EACH: 20,
  GRIDDED_BYTES_PER_DAY: 0,         // no gridded processing without a separately approved batch
  MAX_CONSECUTIVE_FAILURES: 2,
});

export function dayAest(ms) { return new Date(ms + 10 * 3600e3).toISOString().slice(0, 10); }

export class BudgetGuard {
  /**
   * @param {object} o
   * @param {() => Promise<{weighted:number,http_429:number,errors:number}>} o.productionUsage today's production counters
   * @param {object} [o.used] DWIE's use already recorded today {points, trigger, triggerChecks, gridded}
   * @param {object} [o.limits] overrides (tests only; never raises a limit above the approved values)
   */
  constructor({ productionUsage, used = {}, limits = {}, now = () => Date.now() }) {
    for (const [k, v] of Object.entries(limits)) if (!(k in LIMITS) || v > LIMITS[k]) throw new Error(`limit ${k} cannot be raised`);
    this.limits = { ...LIMITS, ...limits };
    this.productionUsage = productionUsage;
    this.now = now;
    this.day = dayAest(now());
    this.used = { points: 0, trigger: 0, triggerChecks: 0, gridded: 0, ...used };
    this.hour = [];          // [ms, weighted] of DWIE's own requests in the last hour
    this.baseline = null;    // production counters when DWIE started
    this.failures = 0;
    this.suspended = null;
  }

  async start() {
    this.baseline = await this.productionUsage();
    return this.check(0, 'points');
  }

  _suspend(reason) { this.suspended = reason; return { ok: false, reason }; }

  /** Before a request: may DWIE spend `weighted` from `allowance` ('points' | 'trigger') or `bytes` ('gridded')? */
  async check(weighted, allowance = 'points', bytes = 0) {
    if (this.suspended) return { ok: false, reason: this.suspended };
    if (dayAest(this.now()) !== this.day) return this._suspend('AEST day changed during the run; start again');
    if (!this.baseline) return { ok: false, reason: 'start() not called' };
    const p = await this.productionUsage();
    if (p.http_429 > this.baseline.http_429) return this._suspend(`production HTTP 429 responses rose (${this.baseline.http_429} → ${p.http_429})`);
    if (p.errors > this.baseline.errors + 2) return this._suspend(`production upstream failures rose (${this.baseline.errors} → ${p.errors})`);
    if (p.weighted >= this.limits.PRODUCTION_HEADROOM_STOP) return this._suspend(`production use is high today (${p.weighted} weighted)`);
    const dwie = this.used.points + this.used.trigger;
    if (p.weighted + dwie + weighted > this.limits.COMBINED_DAILY_WEIGHTED) return { ok: false, reason: 'combined daily hard stop (8,000 weighted)' };
    const t = this.now();
    this.hour = this.hour.filter(([ms]) => t - ms < 3600e3);
    if (this.hour.reduce((n, [, w]) => n + w, 0) + weighted > this.limits.DWIE_HOURLY_WEIGHTED) return { ok: false, reason: 'DWIE hourly limit' };
    if (allowance === 'points') {
      if (this.used.points + weighted > this.limits.DWIE_DAILY_WEIGHTED) return { ok: false, reason: 'DWIE daily ceiling (1,500 weighted)' };
    } else if (allowance === 'trigger') {
      if (weighted > this.limits.TRIGGER_MAX_WEIGHTED_EACH) return { ok: false, reason: 'a trigger check must be lightweight' };
      if (this.used.triggerChecks >= this.limits.TRIGGER_CHECKS_PER_DAY) return { ok: false, reason: 'trigger checks used up for today' };
      if (dwie + weighted > this.limits.DWIE_DAILY_WEIGHTED) return { ok: false, reason: 'DWIE daily ceiling (1,500 weighted)' };
    } else if (allowance === 'gridded') {
      if (this.used.gridded + bytes > this.limits.GRIDDED_BYTES_PER_DAY) return { ok: false, reason: 'no gridded allowance approved' };
    } else return { ok: false, reason: `unknown allowance ${allowance}` };
    return { ok: true };
  }

  /** After a request: record what it actually cost and how it went. */
  record({ weighted = 0, allowance = 'points', bytes = 0, status = 200, triggerCheck = false }) {
    this.used[allowance === 'gridded' ? 'gridded' : allowance] += allowance === 'gridded' ? bytes : weighted;
    if (triggerCheck) this.used.triggerChecks += 1;
    this.hour.push([this.now(), weighted]);
    if (status === 429) return this._suspend('DWIE received HTTP 429');
    if (status === 0 || status >= 500) {
      this.failures += 1;
      if (this.failures >= this.limits.MAX_CONSECUTIVE_FAILURES) return this._suspend('upstream failures');
    } else this.failures = 0;
    return { ok: true };
  }
}
