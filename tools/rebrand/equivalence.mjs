// Forecast-equivalence harness: runs production forecast code on identical recorded inputs in a checkout and prints
// canonical JSON. Compare two checkouts; only the authorised product-name text may differ. Usage: node equivalence.mjs <repo>
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const repo = process.argv[2], imp = (p) => import(pathToFileURL(join(repo, p)).href);
const out = {};
const { replayDay, baselineLevel } = await imp('cases/replay-engine.js');
const HAZ = ['development', 'organised', 'hail', 'wind', 'rain', 'tornado'];
for (const f of readdirSync(join(repo, 'test/fixtures/cases')).filter(f => f.endsWith('-replay.json'))) {
  const r = JSON.parse(readFileSync(join(repo, 'test/fixtures/cases', f), 'utf8'));
  for (const h of HAZ) { try { out[`severe:${f}:${h}`] = replayDay(r, h, baselineLevel(h)); } catch (e) { out[`severe:${f}:${h}`] = `error ${e.message}`; } } }
const src = readFileSync(join(repo, 'test/briefing.test.js'), 'utf8');
const data = new Function(src.slice(src.indexOf('const NOW='), src.indexOf('\ntest(')) + '\nreturn data;')();
const { composeBriefing, FORMATS, PERIODS } = await imp('briefing.js');
for (const format of FORMATS) for (const period of PERIODS) for (const mode of ['independent', 'bom']) for (const brand of ['seq', 'stormdesk', 'none', undefined])
  out[`briefing:${format}:${period}:${mode}:${brand}`] = composeBriefing(data(), { format, period, mode, brand });
const { buildGlance } = await imp('glance.js');
const gsrc = readFileSync(join(repo, 'test/glance.test.js'), 'utf8');
out['glance:empty'] = buildGlance({ place: { name: 'Toowoomba' }, models: [], bom: null, nowMs: Date.parse('2026-11-15T11:00:00Z') });
process.stdout.write(JSON.stringify(out));
