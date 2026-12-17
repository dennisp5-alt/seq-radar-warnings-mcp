// Phase 7B: prospective cohort eligibility and P1 programme costing. Pure functions; nothing here sends a request,
// creates a schedule or reads an outcome. Cohort rules are a PROPOSAL until Supplement 1 (or its amendment) is frozen.
import { LIMITS } from './ledger.js';

const AEST_MS = 10 * 3600e3;
/** AEST calendar date (YYYY-MM-DD) of a UTC instant. Queensland has no daylight saving. */
export const aestDate = (utc) => new Date(Date.parse(utc) + AEST_MS).toISOString().slice(0, 10);

/** Windows as in supplement-1.json (E1 12-24 Dec AEST; P1 from 25 Dec AEST, open-ended). */
export const COHORTS = Object.freeze({
  E1: Object.freeze({ start_aest: '2026-12-12', end_aest: '2026-12-24', role: 'historical hold-out (descriptive where the 10/10 minimum is not met)' }),
  P1: Object.freeze({ start_aest: '2026-12-25', end_aest: null, role: 'prospective' }),
  RULE: 'both: a record belongs to P1 only if it was issued on or after the P1 start (AEST) AND its target date is on or after the P1 start. A record issued before the P1 start for a P1 target (the Christmas v1-v4 series) is kept in its own bridging cohort, X-XMAS, reported separately and never pooled into P1 or E1.',
});

export class CohortError extends Error {}

/**
 * Cohort of one issued forecast, from its issue time and target date only (never from its outcome).
 * Requires a freeze time not later than any BOM retrieval for that record.
 */
export function cohortOf({ issue_utc, target_aest, frozen_utc, bom_retrieved_utc = null }) {
  if (!issue_utc || !target_aest || !frozen_utc) throw new CohortError('issue_utc, target_aest and frozen_utc are required');
  if (Date.parse(frozen_utc) < Date.parse(issue_utc)) throw new CohortError('frozen before issue');
  if (bom_retrieved_utc && Date.parse(bom_retrieved_utc) < Date.parse(frozen_utc)) throw new CohortError('BOM retrieved before the freeze: not eligible for any cohort');
  const issued = aestDate(issue_utc);
  if (target_aest < issued) throw new CohortError('target before issue');
  const inE1 = (d) => d >= COHORTS.E1.start_aest && d <= COHORTS.E1.end_aest;
  if (issued >= COHORTS.P1.start_aest && target_aest >= COHORTS.P1.start_aest) return 'P1';
  if (inE1(target_aest) && issued <= COHORTS.E1.end_aest) return 'E1';
  if (issued <= COHORTS.E1.end_aest && target_aest >= COHORTS.P1.start_aest) return 'X-XMAS';
  return 'none';
}

/** Append-only cohort register: a record is assigned once; a different later answer is refused, never applied. */
export function assignCohort(register, id, record, nowUtc) {
  const cohort = cohortOf(record), prior = register.find(r => r.id === id);
  if (prior) { if (prior.cohort !== cohort) throw new CohortError(`no retrospective reclassification: ${id} is ${prior.cohort}`); return register; }
  return [...register, Object.freeze({ id, cohort, issue_utc: record.issue_utc, target_aest: record.target_aest, frozen_utc: record.frozen_utc, assigned_utc: nowUtc })];
}

// ---------------- P1 programme options (proposal; no schedule is created)
/** Measured task weights (16 Dec ledger, AMENDMENT-1): Christmas target configuration, 2 places plus offshore points. */
export const TASK_WEIGHTS = Object.freeze({ target_det: 24, target_ens1: 206, target_ens2: 292, gridded_smoke: 104.4 });
export const STORED_REUSE = Object.freeze(['engine_runs (C-SHADOW-0.1.0)', 'severe_assessments (C-PROD-SEVERE)', 'severe_candidate_assessments v1/v2', 'bom_forecasts (comparison layer, retrieved after freeze)', 'run_availability']);

export const P1_OPTIONS = Object.freeze({
  low: { label: 'Low cost', tasks: [{ task: 'target_det', per_week: 7 }, { task: 'target_ens1', per_week: 2 }],
    note: 'deterministic daily; ensemble set 1 on two fixed weekdays (Mon, Thu) chosen in advance, never by forecast signal' },
  standard: { label: 'Standard', tasks: [{ task: 'target_det', per_week: 7 }, { task: 'target_ens1', per_week: 7 }],
    note: 'deterministic and ensemble set 1 daily from the 00 UTC cycle' },
  expanded: { label: 'Expanded', tasks: [{ task: 'target_det', per_week: 14 }, { task: 'target_ens1', per_week: 7 }, { task: 'target_ens2', per_week: 7 }],
    note: 'full investigation daily (00 UTC) plus a 12 UTC deterministic update; gridded data excluded (needs its own approval)' },
});

export function programmeCost(option, { days_per_month = 31 } = {}) {
  const o = P1_OPTIONS[option]; if (!o) throw new Error(`unknown option ${option}`);
  const daily = o.tasks.reduce((s, t) => s + TASK_WEIGHTS[t.task] * t.per_week / 7, 0);
  const peak_day = o.tasks.reduce((s, t) => s + TASK_WEIGHTS[t.task] * Math.ceil(t.per_week / 7), 0);
  const largest_task = Math.max(...o.tasks.map(t => TASK_WEIGHTS[t.task]));
  return { option, daily_weighted: Math.round(daily * 10) / 10, monthly_weighted: Math.round(daily * days_per_month), peak_day_weighted: peak_day,
    within_daily_limit: peak_day <= LIMITS.API_DAILY_WEIGHTED, largest_task_within_hour: largest_task <= LIMITS.API_HOURLY_WEIGHTED,
    staging: 'one task per rolling hour when the sum would exceed the hourly limit', schedule: null, archive_bytes: 0, gridded_weighted: 0 };
}
