// Classifies each failed staging check as an infrastructure failure (runner, emulator, network, provider rate limit or
// timeout), an application failure (a check's own FAIL line), or both, from the reports the checks already write.
// It only reports: it never changes whether the job passes. Usage: node tools/e2e/classify-failures.mjs <dir> <step=outcome>...
import fs from 'node:fs';
import path from 'node:path';

export const INFRA = [
 [/TimeoutError|Timeout \d+ms exceeded|net::ERR_|ECONNRESET|ETIMEDOUT|EAI_AGAIN|socket hang up|fetch failed/i, 'network or page-load timeout'],
 [/status rate_limited|HTTP 429|Too many concurrent requests|rate.?limit/i, 'upstream provider rate limit'],
 [/adb: device offline|device not found|failed with exit code 1\b.*adb|emulator.*(did not|failed to) boot/i, 'emulator or adb'],
 [/Could not (resolve|GET).*maven|Received status code 429 from server/i, 'dependency download'],
 [/HTTP 50[0-9]|Service unavailable|upstream (model )?API.*(timed out|unavailable)/i, 'upstream provider unavailable']
];

/** { infrastructure: [reasons], application: [FAIL lines] } for one report's text. */
export function classify(text) {
 const infrastructure = [...new Set(INFRA.filter(([re]) => re.test(text)).map(([, why]) => why))];
 const application = text.split('\n').filter(l => /^\s*FAIL\b/.test(l) && !INFRA.some(([re]) => re.test(l))).map(l => l.trim());
 return { infrastructure, application };
}

const REPORTS = { api: 'api-report.txt', engine: 'engine-report.txt', stage3: 'stage3-report.txt', stormmap: 'storm-map-report.txt', verify: 'ui-report.txt', mcp: 'mcp-report.txt' };

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
 const [dir, ...pairs] = process.argv.slice(2);
 const rows = [];
 for (const p of pairs) {
  const [step, outcome] = p.split('=');
  if (outcome !== 'failure') { rows.push(`| ${step} | ${outcome || 'not run'} | | |`); continue; }
  const file = path.join(dir, REPORTS[step] || '');
  const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const c = classify(text);
  const kind = c.application.length && c.infrastructure.length ? 'application and infrastructure' : c.application.length ? 'application' : c.infrastructure.length ? 'infrastructure' : 'unclassified (see the report)';
  rows.push(`| ${step} | failure: ${kind} | ${c.infrastructure.join('; ')} | ${c.application.slice(0, 4).join('<br>').replace(/\|/g, '/')} |`);
 }
 const out = ['## Failure classification (report only; the job result is unchanged)', '', '| Check | Outcome | Infrastructure signs | Application FAIL lines |', '| --- | --- | --- | --- |', ...rows].join('\n');
 console.log(out);
 if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, out + '\n');
}
