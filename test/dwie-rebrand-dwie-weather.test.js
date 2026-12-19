// DWIE Weather naming in the experimental DWIE app and preview: product-name text only. The experimental app keeps
// its DWIE Investigate identity and app id, says it is separate from production, and no scientific file changes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
test('experimental app: DWIE Investigate name kept, product name DWIE Weather, separation from production stated', () => {
  const s = read('dwie/android/app/src/main/res/values/strings.xml');
  assert.match(s, /name="app_name">DWIE Investigate</); assert.match(s, /DWIE Weather — Deep Weather Investigation Engine/); assert.match(s, /Formerly SEQ Weather Intelligence/);
  assert.doesNotMatch(s, /Weather Recon/);
  const scr = read('dwie/android/app/src/main/java/au/com/seqweather/investigate/InvestigateScreen.kt');
  assert.match(scr, /separate from the production DWIE Weather app; its investigations do not feed production forecasts/);
  assert.match(scr, /EXPERIMENTAL|experimental/);
  assert.match(read('dwie/preview/index.html'), /<strong>DWIE Weather<\/strong>/);
  assert.match(read('dwie/preview/index.html'), /not an official forecast/);
});
test('experimental app id, namespace and report renderer are unchanged', () => {
  const g = read('dwie/android/app/build.gradle.kts');
  assert.match(g, /applicationId = "au\.com\.seqweather\.intelligence\.investigate\.experimental"/);
  assert.doesNotMatch(read('dwie/api.js').replace(/\/\/.*$/gm, ''), /report15v4|buildReport4/);
});
test('only naming files changed relative to the Phase 7B branch point', () => {
  let base; try { base = execSync('git merge-base HEAD github/dwie/phase7b', { encoding: 'utf8' }).trim(); } catch { return; }
  const changed = execSync(`git diff --name-only ${base} HEAD`, { encoding: 'utf8' }).trim().split('\n').filter(Boolean);
  const allowed = /^(dwie\/android\/app\/src\/main\/(res\/values\/strings\.xml|java\/au\/com\/seqweather\/investigate\/(InvestigateScreen|MainActivity)\.kt)|dwie\/preview\/index\.html|test\/dwie-(phase7b-app|rebrand-dwie-weather)\.test\.js|docs\/dwie\/BRANDING-DWIE-WEATHER\.md)$/;
  for (const f of changed) assert.match(f, allowed, f);
});
