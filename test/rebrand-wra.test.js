// Weather Recon Australia rebrand (owner-approved 18 Dec 2026): user-facing names change; technical identifiers,
// endpoints, storage, signing and forecast logic do not. Historical records keep their original names.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';

const read = (p) => readFileSync(p, 'utf8');
const BASE = '0a2655d';   // main at the start of the rebrand

test('technical identifiers unchanged: app id, namespace, signing, Worker names, D1, routes, user agents', () => {
  const g = read('android-app/app/build.gradle.kts');
  assert.match(g, /applicationId = "au\.com\.seqweather\.intelligence"/); assert.match(g, /namespace = "au\.com\.seqweather\.intelligence"/);
  assert.match(g, /keyAlias = "seqweather"/);
  for (const f of ['wrangler.jsonc', 'stormdesk/wrangler.jsonc', 'android-app/app/build.gradle.kts', 'android-app/settings.gradle.kts', 'android-app/app/src/main/res/values/styles.xml', 'resilience.js', 'tools/places/build.mjs', 'android-app/app/src/main/java/au/com/seqweather/intelligence/data/WeatherRepository.kt'].filter(existsSync))
    assert.equal(execSync(`git diff ${BASE} -- ${f}`).toString(), '', `${f} must not change`);
  assert.equal(execSync(`git diff --name-only ${BASE} -- migrations '*.sql' android-app/signing`).toString().trim(), '');
  assert.match(read('android-app/app/src/main/res/values-v31/styles.xml'), /<style name="Theme\.SEQWeather"/);
});

test('user-facing names: Weather Recon / Weather Recon Australia, with continuity notes', () => {
  const s = read('android-app/app/src/main/res/values/strings.xml');
  assert.match(s, /<string name="app_name">Weather Recon<\/string>/); assert.match(s, /Formerly SEQ Weather Intelligence/); assert.match(s, /Independent Weather Intelligence/);
  assert.match(read('android-app/app/src/main/AndroidManifest.xml'), /Weather Recon · small/);
  assert.match(read('dashboard.js'), /<h1>Weather Recon Australia<\/h1>/); assert.match(read('dashboard.js'), /rel="icon"/);
  for (const f of ['map.js', 'accuracy-page.js', 'stormmap-page.js']) { assert.match(read(f), /Weather Recon/); assert.match(read(f), /application-name" content="Weather Recon"/); }
  assert.match(read('stormdesk/src/render.js'), /WEATHER RECON <span class="l2">AUSTRALIA<\/span>/);
  assert.match(read('stormdesk/src/render.js'), /\(formerly SEQ Weather Intelligence\)/);
  assert.match(read('README.md'), /was formerly SEQ Weather Intelligence/);
});

test('no stray old product name in current user-facing sources (historical records excluded)', () => {
  const files = ['dashboard.js', 'map.js', 'accuracy-page.js', 'stormmap-page.js', 'briefing.js', 'stormdesk/src/render.js', 'android-app/app/src/main/res/values/strings.xml', 'android-app/app/src/main/AndroidManifest.xml',
    ...execSync('git ls-files android-app/app/src/main/java').toString().trim().split('\n')];
  for (const f of files) for (const l of read(f).split('\n')) if (/SEQ Weather(?! ·)|SEQ WEATHER/.test(l)) assert.match(l, /formerly|Pictures\/SEQ Weather|SEQWeather|seqweather/i, `${f}: ${l.trim().slice(0, 120)}`);
});

test('briefing brand option keeps its stored key and only its label changes', async () => {
  const src = read('briefing.js');
  assert.match(src, /const BRANDS=Object\.freeze\(\{seq:'Weather Recon Australia',stormdesk:'StormDesk',none:null\}\)/);
  assert.match(read('android-app/app/src/main/java/au/com/seqweather/intelligence/ui/BriefingScreen.kt'), /"seq" to "Weather Recon Australia"/);
});

test('branding only: every changed line outside icons and docs is a name, label, title, comment or metadata line', () => {
  const diff = execSync(`git diff -U0 ${BASE} -- '*.js' '*.kt' '*.xml' '*.yml' ':!test/rebrand-wra.test.js'`).toString().split('\n').filter(l => /^[+-][^+-]/.test(l));
  const allowed = /ASSET="|WEATHER RECON|Brand option key|SEQ weather dashboard|android:width="108dp"|Weather Recon|SEQ Weather|SEQ WEATHER|formerly|BRANDS|LOGO|<svg|rel="icon"|application-name|og:site_name|Pictures\/|windowSplash|<style|<item|<\/style>|<resources>|<\/resources>|<!--|^[+-]\s*$|<string name="app_|ic_launcher|<vector|<path|<\/vector>|<gradient|<item android:offset|<\/gradient>|<\/aapt:attr>|<\/path>|aapt:attr|<\?xml|^-\s*<shape|^-\s*<solid|^-\s*<\/shape>/;
  const bad = diff.filter(l => !allowed.test(l));
  assert.deepEqual(bad, [], 'unexpected non-branding change');
});

test('historical records keep their original names', () => {
  assert.equal(execSync(`git diff --name-only ${BASE} -- stormdesk/original stormdesk/test docs/STAGE_3C_3D_REPORT.md android-app/app/src/test cases`).toString().trim(), '');
});
