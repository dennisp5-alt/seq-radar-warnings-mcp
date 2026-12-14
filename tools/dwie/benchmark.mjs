// Write the deterministic 10 Dec benchmark reports (7 am and noon cut-offs) from the preserved archive. Model data only.
import { writeFileSync } from 'node:fs';
import { archiveInputs } from './archive-inputs.mjs';
import { investigate, inputsHash } from '../../dwie/investigation.js';
import { renderReport } from '../../dwie/report.js';
const out = [];
for (const [label, cut] of [['7 am', '2026-12-09T21:00Z'], ['noon', '2026-12-10T02:00Z']]) {
  const inp = archiveInputs('2026-12-10', cut);
  const r = investigate(inp);
  out.push(renderReport(r, { title: `10 Dec 2026 benchmark, Downs (Toowoomba), ${label} cut-off` }) + `\nInputs SHA-256: ${await inputsHash(inp)}\n`);
}
writeFileSync('docs/dwie/benchmark-2026-12-10.md', out.join('\n---\n\n'));
console.log('written');
