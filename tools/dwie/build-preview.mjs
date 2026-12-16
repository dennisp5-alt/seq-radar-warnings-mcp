// Phase 6: build the static experimental preview bundle (dwie/preview/data/bundle.json) and the Android experimental
// assets from stored records only. No network request; writes only inside dwie/preview/ and dwie/android assets.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { previewApi, intakeDemo, LOCATIONS, TARGET, ROOT } from './preview-data.mjs';

const NOW = process.env.DWIE_PREVIEW_NOW || '2026-12-16T12:00:00Z';   // fixed reference time so the bundle is reproducible
const api = previewApi({ nowUtc: () => NOW });
const places = ['mooloolah_valley', 'toowoomba'];
const bundle = { built_for: NOW, target: TARGET, locations: LOCATIONS(), intake_demo: intakeDemo(), list: api.list_investigations({}), places: {} };
for (const place of places) bundle.places[place] = {
  overview: Object.fromEntries(['v1', 'v2', 'v3', 'v4'].map(v => [v, api.get_overview({ target: TARGET, version: v, place })])),
  evolution: api.get_evolution({ target: TARGET, place }), diagnostics: api.get_diagnostics({ target: TARGET, place }), claims: api.get_claims({ target: TARGET, place }), report: api.get_report({ target: TARGET, place }) };
Object.assign(bundle, { soundings: api.get_soundings(), maps: api.get_maps({ target: TARGET }), observations: api.get_observations(), tropical: api.get_tropical({ target: TARGET }),
  bom: api.get_bom_comparison({ target: TARGET }), sources: api.get_source_status({ target: TARGET }), resources: api.get_resource_status(), accuracy: api.get_accuracy() });
mkdirSync(join(ROOT, 'dwie/preview/data'), { recursive: true });
writeFileSync(join(ROOT, 'dwie/preview/data/bundle.json'), JSON.stringify(bundle));
const A = join(ROOT, 'dwie/android/app/src/main/assets/dwie'); mkdirSync(A, { recursive: true });
const mv = bundle.places.mooloolah_valley;
for (const [k, v] of Object.entries({ overview: mv.overview.v4, evolution: mv.evolution, diagnostics: mv.diagnostics, observations: bundle.observations, report: mv.report })) writeFileSync(join(A, `${k}.json`), JSON.stringify(v));
console.log(`bundle ${JSON.stringify(bundle).length} bytes; android assets written`);
