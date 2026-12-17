// Phase 6: build the static experimental preview bundle (dwie/preview/data/bundle.json) and the Android experimental
// assets from stored records only. No network request; writes only inside dwie/preview/ and dwie/android assets.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { buildBundle, ROOT } from './preview-data.mjs';

const NOW = process.env.DWIE_PREVIEW_NOW || '2026-12-16T12:00:00Z';   // fixed reference time so the bundle is reproducible
const bundle = buildBundle({ nowUtc: NOW }), versions = bundle.versions;
mkdirSync(join(ROOT, 'dwie/preview/data'), { recursive: true });
writeFileSync(join(ROOT, 'dwie/preview/data/bundle.json'), JSON.stringify(bundle));
const A = join(ROOT, 'dwie/android/app/src/main/assets/dwie'); mkdirSync(A, { recursive: true });
const mv = bundle.places.mooloolah_valley, last = versions.at(-1);
for (const [k, v] of Object.entries({ overview: mv.overview[last], evolution: mv.evolution, diagnostics: mv.diagnostics[last], observations: bundle.observations, report: mv.report[last] })) writeFileSync(join(A, `${k}.json`), JSON.stringify(v));
writeFileSync(join(A, 'bundle.json'), JSON.stringify(bundle));   // the same stored-record bundle the web preview reads
console.log(`bundle ${JSON.stringify(bundle).length} bytes; android assets written`);
