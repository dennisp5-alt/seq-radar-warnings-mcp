// Phase 7A: protected-outcome access control. The hold-out (from 12 Dec 2026 AEST) and the excluded day stay sealed.
// Opening them is Phase 7C, which needs the holdout_opening switch turned on by a reviewed commit after the owner's
// separate explicit authorisation, plus an authorisation record naming who, when, which dataset, which frozen
// candidates and which frozen protocol supplement. Every opening is logged; nothing here can be reached from the
// interface, API, export or MCP code (tested).
import { APPROVALS, requireApproval } from './approvals.js';
import { periodOf } from './periods.js';

export class OutcomeAccessError extends Error {}
const REQUIRED = ['authorised_by', 'authorised_utc', 'dataset', 'candidate_ids', 'protocol_sha256', 'supplement_sha256', 'evaluator'];

/** Gate for protected verification outcomes. Throws unless Phase 7C is authorised and the record is complete. */
export function openProtected({ authorisation, records, approvals = APPROVALS, validKey = 'valid_utc' }) {
  try { requireApproval('holdout_opening', approvals); } catch (e) { throw new OutcomeAccessError(`protected outcomes are sealed: ${e.message}`); }
  for (const k of REQUIRED) if (!authorisation?.[k] || (Array.isArray(authorisation[k]) && !authorisation[k].length)) throw new OutcomeAccessError(`authorisation record missing ${k}`);
  if (!/^[0-9a-f]{64}$/.test(authorisation.protocol_sha256) || !/^[0-9a-f]{64}$/.test(authorisation.supplement_sha256)) throw new OutcomeAccessError('protocol and supplement must be identified by SHA-256');
  const inScope = records.filter(r => ['holdout'].includes(periodOf(r[validKey])));
  const outOfScope = records.length - inScope.length;
  return { records: Object.freeze(inScope.map(r => Object.freeze({ ...r }))), read_only: true, excluded_day_records_withheld: records.filter(r => periodOf(r[validKey]) === 'excluded').length,
    log: Object.freeze({ ...authorisation, opened_utc: new Date().toISOString(), record_count: inScope.length, out_of_scope: outOfScope }) };
}

/** Development records for exploratory or calibration work: never touches protected periods. */
export function developmentRecords(records, validKey = 'valid_utc') {
  const out = records.filter(r => periodOf(r[validKey]) === 'development');
  return { records: out, withheld: records.length - out.length };
}
