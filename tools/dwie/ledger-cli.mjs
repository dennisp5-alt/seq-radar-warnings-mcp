// DWIE ledger command line (used by the dispatch-only workflows). Fails closed: any accounting error exits non-zero.
//   node tools/dwie/ledger-cli.mjs status
//   node tools/dwie/ledger-cli.mjs reserve-archive <run_id> <bytes> <purpose>   -> prints the reserved byte cap
//   node tools/dwie/ledger-cli.mjs settle-archive <run_id> <preserve-report.json>
import { readFileSync, existsSync } from 'node:fs';
import { Ledger } from '../../dwie/ledger.js';
import { GitHubStore } from './gh-store.mjs';
const [cmd, a, b, c] = process.argv.slice(2);
try {
  const ledger = new Ledger(new GitHubStore());
  if (cmd === 'status') {
    const d = await ledger.snapshot();
    console.log(JSON.stringify({ archive_used_or_reserved: Ledger.archiveUse(d), archive_budget: d.archive.budget_bytes, open: Object.values(d.reservations).filter(r => r.status !== 'settled') }, null, 1));
  } else if (cmd === 'reserve-archive') {
    const d = await ledger.snapshot(); const left = d.archive.budget_bytes - Ledger.archiveUse(d);
    const amount = Math.min(Number(b), left);
    if (!(amount > 0)) throw new Error(`no archive allowance left (${left} bytes)`);
    const r = await ledger.reserve({ run_id: a, kind: 'archive', amount, env: process.env.DWIE_ENV || 'local', purpose: c || 'archive batch' });
    console.log(String(r.amount));
  } else if (cmd === 'settle-archive') {
    const rep = existsSync(b) ? JSON.parse(readFileSync(b, 'utf8')) : null;
    const bytes = rep?.resources?.downloaded_bytes;
    if (!Number.isFinite(bytes)) throw new Error('no byte count in the report: reservation left open and counted in full');
    const r = await ledger.settle({ run_id: a, actual: bytes, note: rep.stopped ? `stopped: ${rep.stopped}` : undefined,
      requests: [{ id: `${a}:summary`, bytes, requests: rep.resources.requests, failed: rep.resources.failed_requests, refused: rep.resources.refused_reservations }] });
    console.log(JSON.stringify({ settled: r.run_id, bytes: r.actual }));
  } else throw new Error(`unknown command ${cmd}`);
} catch (e) { console.error(`ACCOUNTING FAILURE (fail closed): ${e.message}`); process.exit(1); }
