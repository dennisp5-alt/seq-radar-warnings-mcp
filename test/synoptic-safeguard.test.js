// PR #33 corrections (Phase 5): the four legacy synoptic/DWIE Phase 0 workflows pass the shared safeguard checker, and
// the ledger they use is the Phase 4 version (overrun halt, numeric settlement only).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkWorkflow } from '../tools/dwie/check_workflow_safeguards.mjs';
import { Ledger, MemoryStore, emptyDoc } from '../dwie/ledger.js';

const WF = ['dwie-phase0-extract', 'synoptic-analyse', 'synoptic-phase1', 'synoptic-validation'];
test('legacy workflows: dispatch-only, reserve before download, settle always, branch-head sync, no suppressed failures, no empty reports', () => {
  for (const w of WF) { const r = checkWorkflow(readFileSync(`.github/workflows/${w}.yml`, 'utf8'), w); assert.deepEqual(r.findings, [], w); }
});
test('checker still catches each corrected fault', () => {
  const ok = readFileSync('.github/workflows/synoptic-phase1.yml', 'utf8');
  assert.match(checkWorkflow(ok.replace(/      - name: Sync to the branch head[^\n]*\n[^\n]*\n/, '')).findings.join(), /branch-head sync/);
  assert.match(checkWorkflow(ok + '\n          git push || true\n').findings.join(), /\|\| true/);
  assert.match(checkWorkflow(ok + "\n          echo '{}' > data/synoptic/preserve-report.json\n").findings.join(), /empty report/);
  assert.match(checkWorkflow(ok.replace('workflow_dispatch:', 'schedule:')).findings.join(), /dispatch-only/);
});
test('no-download modes report zero bytes; a missing validation report is an error, never zero', () => {
  const p1 = readFileSync('.github/workflows/synoptic-phase1.yml', 'utf8'), val = readFileSync('.github/workflows/synoptic-validation.yml', 'utf8');
  assert.equal((p1.match(/"downloaded_bytes":0/g) || []).length, 2); assert.match(p1, /downloaded_bytes: \(\.resources\.downloaded_bytes \/\/ 0\)/);
  assert.doesNotMatch(val, /echo '\{"resources":\{"downloaded_bytes":0\}\}'/); assert.match(val, /bytes unknown/);
  assert.doesNotMatch(val, /preserve\.py \|\| echo/);
});
test('ledger is the Phase 4 version: an overrun halts spending until a person clears it with evidence', async () => {
  const L = new Ledger(new MemoryStore(emptyDoc()), { now: () => Date.parse('2026-12-16T00:00:00Z') });
  await L.reserve({ run_id: 'legacy:a:1', kind: 'archive', amount: 1e6, env: 'x' });
  await L.settle({ run_id: 'legacy:a:1', actual: 1.2e6 });
  await assert.rejects(L.reserve({ run_id: 'legacy:a:2', kind: 'archive', amount: 1, env: 'x' }), /spending halted/);
  await assert.rejects(L.clearHalt({ by: 'owner' }), /evidence/);
  await L.clearHalt({ by: 'owner', evidence: 'downloader overshot its cap; margin kept at 97 %' });
  await L.reserve({ run_id: 'legacy:a:3', kind: 'archive', amount: 10, env: 'x' });
  await assert.rejects(L.settle({ run_id: 'legacy:a:3', actual: 'unknown' }), /≥ 0/);
});
