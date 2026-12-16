// Phase 5 tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { rollingHourAudit } from '../dwie/ledgeraudit.js';
const ROOT = new URL('..', import.meta.url).pathname;

test('ledger audit: rolling-hour peaks reconstructed from the recorded 15 Dec reservations', () => {
  // Copied from the dwie-ledger branch (commit 4bb7011) reservations created on 15 Dec 2026.
  const R = {
    'actions:49521718505:grid_audit:1': { kind: 'api', created_utc: '2026-12-15T10:44:23.008Z', amount: 12, actual: 11.6, status: 'settled' },
    'actions:49525752504:christmas:1': { kind: 'api', created_utc: '2026-12-15T11:07:08.190Z', amount: 40, actual: 24, status: 'settled' },
    'actions:49525893922:christmas_ens1:1': { kind: 'api', created_utc: '2026-12-15T11:07:50.464Z', amount: 210, actual: 206, status: 'settled' },
    'actions:49536933510:christmas_ens2:1': { kind: 'api', created_utc: '2026-12-15T12:11:13.990Z', amount: 295, actual: 292, status: 'settled' },
  };
  const a = rollingHourAudit(R);
  assert.equal(a.peak_at_reservation.at_reservation, 295); assert.equal(a.peak_at_reservation.run_id, 'actions:49536933510:christmas_ens2:1');
  assert.equal(a.peak_actual.actual, 292);
  assert.equal(a.rows[2].at_reservation, 245.6); assert.equal(a.rows[2].actual, 241.6, 'the Phase 4 report figure is the 11:07 window, not the peak');
  assert.deepEqual(a.rows[3].runs_in_window, ['actions:49536933510:christmas_ens2:1']);
  assert.equal(a.within_limit, true);
});
