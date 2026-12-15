// Phase 4: safeguard checker for resource-consuming workflows (used for the PR #33 review and DWIE's own workflows).
// Usage: node tools/dwie/check_workflow_safeguards.mjs <workflow.yml> [...]
import { readFileSync } from 'node:fs';
export function checkWorkflow(raw, name = '') {
  const f = [], y = raw.split('\n').filter(l => !/^\s*#/.test(l)).map(l => l.replace(/\s+#\s.*$/, '')).join('\n');   // comments ignored
  if (!/workflow_dispatch:/.test(y) || /^\s*(push|schedule|pull_request):/m.test(y)) f.push('not dispatch-only');
  const res = y.search(/reserve-archive|ledger\.reserve|reserve in the (shared )?DWIE ledger/i), dl = y.search(/preserve\.py|curl |wget |python -u tools\/synoptic\/(preserve|availability)/);
  if (dl >= 0 && (res < 0 || res > dl)) f.push('download not preceded by a ledger reservation');
  if (/settle-archive/.test(y) && !/if: \$\{\{ always\(\)|if: always\(\)/.test(y)) f.push('settle step does not run on failure');
  const work = res >= 0 ? res : y.search(/node tools\/dwie\/live\.mjs|python -u|python3 -I/);
  if (work >= 0 && !/git (fetch|reset).*(\$GITHUB_REF_NAME|origin\/)/.test(y.slice(0, work))) f.push('no branch-head sync before reserving or working (stale-checkout risk)');
  const lines = y.split('\n').filter(l => /\|\|\s*true/.test(l));
  if (lines.length) f.push(`'|| true' suppresses failures on ${lines.length} line(s): ${lines.map(l => l.trim().slice(0, 60)).join(' | ')}`);
  if (/echo '\{\}' > .*preserve-report\.json/.test(y)) f.push("a mode writes an empty report: settle-archive will fail and the full reservation stays counted (reserve 0 for modes that download nothing)");
  return { name, findings: f, ok: f.length === 0 };
}
if (import.meta.url === `file://${process.argv[1]}`) for (const p of process.argv.slice(2)) console.log(JSON.stringify(checkWorkflow(readFileSync(p, 'utf8'), p)));
