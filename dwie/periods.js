// Scientific periods (pre-registered in docs/dwie/validation-protocol.md and amendment 1). One source of truth for
// every DWIE analysis. Development: 15 Nov – 10 Dec 2026 AEST (26 days). 11 Dec AEST excluded (leakage incident).
// Hold-out: from 12 Dec 2026 AEST, sealed until Phase 7. Boundaries must not change.
export const PERIODS = Object.freeze({
  DEV_START_UTC: '2026-11-14T14:00:00Z',      // 15 Nov 00:00 AEST
  DEV_END_UTC: '2026-12-10T14:00:00Z',        // 11 Dec 00:00 AEST (exclusive)
  EXCLUDED_END_UTC: '2026-12-11T14:00:00Z',   // 12 Dec 00:00 AEST (exclusive): 11 Dec AEST excluded
  HOLDOUT_START_UTC: '2026-12-11T14:00:00Z',  // 12 Dec 00:00 AEST
  DEV_DAYS: 26,
});
export const PURPOSES = Object.freeze(['development', 'evaluation', 'tuning', 'prospective_investigation', 'archive_acquisition']);

export class HoldoutError extends Error {}

/** 'before_development' | 'development' | 'excluded' | 'holdout' for a valid time (ISO or ms). */
export function periodOf(valid) {
  const t = typeof valid === 'number' ? valid : Date.parse(valid);
  if (!Number.isFinite(t)) throw new HoldoutError(`unreadable valid time ${valid}`);
  if (t < Date.parse(PERIODS.DEV_START_UTC)) return 'before_development';
  if (t < Date.parse(PERIODS.DEV_END_UTC)) return 'development';
  if (t < Date.parse(PERIODS.EXCLUDED_END_UTC)) return 'excluded';
  return 'holdout';
}

/**
 * Gate for any analysis. Development/tuning/evaluation work may touch development records only; anything in the
 * excluded day or the hold-out throws (it is never silently dropped, so a leak is visible). Prospective investigations
 * may use data valid in the hold-out period but must never score it, so they get no verification observations.
 */
export function guardRecords(records, { purpose, validKey = 'valid', phase = 4 }) {
  if (!PURPOSES.includes(purpose)) throw new HoldoutError(`unknown purpose ${purpose}`);
  if (purpose === 'evaluation' && phase < 7) throw new HoldoutError('formal evaluation is a Phase 7 activity');
  if (purpose === 'prospective_investigation' || purpose === 'archive_acquisition') return records;
  for (const r of records) {
    const p = periodOf(r[validKey]);
    if (p !== 'development') throw new HoldoutError(`${purpose} touched a ${p} record (${r[validKey]}); development only`);
  }
  return records;
}

/** Filter to development records and report what was dropped (counts only), for exploratory scripts. */
export function developmentOnly(records, validKey = 'valid') {
  const out = [], dropped = { before_development: 0, excluded: 0, holdout: 0 };
  for (const r of records) { const p = periodOf(r[validKey]); if (p === 'development') out.push(r); else dropped[p]++; }
  return { records: out, dropped };
}

/** Verification observations for a prospective investigation: never those after its issue time. */
export function operationalEvidence(observations, issueUtc, validKey = 'valid') {
  const cut = Date.parse(issueUtc);
  return { evidence: observations.filter(o => Date.parse(o[validKey]) <= cut), withheld_after_issue: observations.filter(o => Date.parse(o[validKey]) > cut).length };
}
