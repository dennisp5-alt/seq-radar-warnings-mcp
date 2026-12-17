// Phase 7B method proposal M5 (joint-1, PROPOSED, not used by any report or candidate): simultaneous atmospheric
// diagnostics. Instead of separate daily maxima, every native step is evaluated with its own CAPE and dew point, so
// co-occurrence is shown, never implied. Thresholds are the unchanged existing severe thresholds (no new criteria).
// Inputs are hourly arrays from a frozen record's manifest-verified raw file; nothing is fetched.
import { THRESHOLDS } from './severe-thresholds.js';

export const JOINT_VERSION = 'joint-1 (proposed)';
const AEST = 10 * 3600e3;
const aest = (t) => new Date(Date.parse(t.endsWith('Z') ? t : t + 'Z') + AEST).toISOString().slice(0, 16).replace('T', ' ');

/** Per-step co-location of CAPE and 2 m dew point for one AEST day. */
export function jointDiagnostics({ time, cape, dew_point_2m }, dayAest) {
  const steps = time.map((t, i) => ({ t, i })).filter(({ t }) => aest(t).slice(0, 10) === dayAest)
    .map(({ t, i }) => ({ aest: aest(t), cape: Number.isFinite(cape?.[i]) ? cape[i] : null, dew_point_c: Number.isFinite(dew_point_2m?.[i]) ? dew_point_2m[i] : null }));
  const capeOk = (x) => x !== null && x >= THRESHOLDS.cape_jkg.some, tdOk = (x) => x !== null && x >= THRESHOLDS.dew_point_min_c.value;
  const both = steps.filter(s => capeOk(s.cape) && tdOk(s.dew_point_c));
  const known = steps.filter(s => s.cape !== null && s.dew_point_c !== null);
  const capeMax = known.reduce((a, s) => (a === null || s.cape > a.cape ? s : a), null);
  return { version: JOINT_VERSION, day_aest: dayAest, steps_total: steps.length, steps_with_both_values: known.length,
    steps_both_supportive: both.map(s => s.aest.slice(11)), co_occurrence_share: known.length ? Math.round(both.length / known.length * 100) / 100 : null,
    cape_max_with_simultaneous_dew_point: capeMax ? { cape: capeMax.cape, dew_point_c: capeMax.dew_point_c, aest: capeMax.aest } : null,
    thresholds: { cape_jkg: THRESHOLDS.cape_jkg.some, dew_point_c: THRESHOLDS.dew_point_min_c.value, status: 'existing severe thresholds (unchanged)' },
    missing: steps.length === known.length ? [] : ['one or both variables missing at some steps (shown as missing, never filled)'],
    caution: 'Co-occurrence at a point describes the environment; it does not establish storm initiation.' };
}
