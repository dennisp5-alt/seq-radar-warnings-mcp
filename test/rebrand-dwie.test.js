// DWIE Weather candidate rename (pending owner confirmation): product-name text only. These tests pin the original
// SEQ Weather artwork, theme, widget layouts and every compatibility identifier, so the rename cannot drift into a redesign.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url));
const sha = (p) => createHash('sha256').update(read(p)).digest('hex');
const ORIGINAL = [
  ['android-app/app/src/main/res/drawable/ic_launcher_background.xml','a9f216d5a385e20cc7854ddf38852eb89d7c06565d33f464610e14b10bd92f91'],
  ['android-app/app/src/main/res/drawable/ic_launcher_foreground.webp','c8225cba6260943d0cae0156faf37c44b1d65c44d3841942cf6073b865dd708a'],
  ['android-app/app/src/main/res/drawable/ic_launcher_monochrome.xml','925437780c5a9ac8ce1379d5dff9dda331adfdb71c8e35fae4e228b12978c819'],
  ['android-app/app/src/main/res/layout/widget_medium.xml','c982d26a60ca3851f167ce594c1f8ea3b7932ec3a70ea57c8933188ce2b40222'],
  ['android-app/app/src/main/res/layout/widget_small.xml','19aaa6c8a47d79db6a095be87f8660882883734ae8f1ff9ba5d486032d068cc1'],
  ['android-app/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml','ada31da9e23f4520f3753e71ca23799a107431473daa3774b6cecac26847260c'],
  ['android-app/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml','ada31da9e23f4520f3753e71ca23799a107431473daa3774b6cecac26847260c'],
  ['android-app/app/src/main/res/mipmap-hdpi/ic_launcher.webp','cc4eb54c59ff23c7609b43efa1557efbc3c41db43f740e01115b0662b6841034'],
  ['android-app/app/src/main/res/mipmap-hdpi/ic_launcher_round.webp','cc4eb54c59ff23c7609b43efa1557efbc3c41db43f740e01115b0662b6841034'],
  ['android-app/app/src/main/res/mipmap-mdpi/ic_launcher.webp','6b935184b130cc05acbbae5c5ff170fab179d67cc5fe9534a38a517f4fe83b9a'],
  ['android-app/app/src/main/res/mipmap-mdpi/ic_launcher_round.webp','6b935184b130cc05acbbae5c5ff170fab179d67cc5fe9534a38a517f4fe83b9a'],
  ['android-app/app/src/main/res/mipmap-xhdpi/ic_launcher.webp','437cee0d1a6a4cf44f09114aa8fd63261ea117f7edbd5d516f165312eda4e218'],
  ['android-app/app/src/main/res/mipmap-xhdpi/ic_launcher_round.webp','437cee0d1a6a4cf44f09114aa8fd63261ea117f7edbd5d516f165312eda4e218'],
  ['android-app/app/src/main/res/mipmap-xxhdpi/ic_launcher.webp','3d49e3d0ed3664be4a46fb685c8f96ee6e752e799b34c94675243053c1e9972c'],
  ['android-app/app/src/main/res/mipmap-xxhdpi/ic_launcher_round.webp','3d49e3d0ed3664be4a46fb685c8f96ee6e752e799b34c94675243053c1e9972c'],
  ['android-app/app/src/main/res/mipmap-xxxhdpi/ic_launcher.webp','01b2c6d16a890700b53f831c808ecdc36b8ee0757ddb1b2a5088d68a1065ee43'],
  ['android-app/app/src/main/res/mipmap-xxxhdpi/ic_launcher_round.webp','01b2c6d16a890700b53f831c808ecdc36b8ee0757ddb1b2a5088d68a1065ee43'],
  ['android-app/app/src/main/res/values/styles.xml','47df34cf22b1df81c8fadebe6fb5b035f3bf7bfefa22c91e00c6276da8b066f4'],
];
test('original launcher icons, adaptive and monochrome layers, theme, colours and widget layouts are byte-identical to the pre-rebrand originals', () => {
  for (const [p, h] of ORIGINAL) assert.equal(sha(p), h, p);
});
test('no Weather Recon artwork, splash screen or favicon is active in the product', () => {
  const res = 'android-app/app/src/main/res';
  assert.equal(existsSync(res + '/values-v31/styles.xml'), false);
  for (const d of readdirSync(new URL('../' + res, import.meta.url))) for (const f of readdirSync(new URL('../' + res + '/' + d, import.meta.url)))
    assert.doesNotMatch(String(read(res + '/' + d + '/' + f)), /Weather Recon|WEATHER RECON/i, d + '/' + f);
  for (const p of ['dashboard.js', 'map.js', 'accuracy-page.js', 'stormmap-page.js', 'index.js', 'briefing.js', 'stormdesk/src/render.js']) {
    const s = String(read(p)); assert.doesNotMatch(s, /Weather Recon/i, p); assert.doesNotMatch(s, /rel="icon"/, p);
  }
});
test('the StormDesk logo artwork is the original', () => {
  const line = String(read('stormdesk/src/render.js')).split('\n').find((l) => l.startsWith('const LOGO='));
  assert.equal(createHash('sha256').update(line + '\n').digest('hex'), '5c63e6f30c18fc0847c11f1ec8633c7d2c067b8b4d7914a43b3c7e4163e8b254');
});
test('compatibility identifiers are unchanged: app id, namespace, brand option key, saved-image folder, Worker and database names', () => {
  const g = String(read('android-app/app/build.gradle.kts'));
  assert.match(g, /namespace = "au\.com\.seqweather\.intelligence"/); assert.match(g, /applicationId = "au\.com\.seqweather\.intelligence"/);
  assert.match(String(read('briefing.js')), /BRANDS=Object\.freeze\(\{seq:'DWIE Weather',/);
  assert.match(String(read('android-app/app/src/main/java/au/com/seqweather/intelligence/ui/BriefingCard.kt')), /"Pictures\/SEQ Weather"/);
  assert.match(String(read('wrangler.jsonc')), /"name": "seq-radar-warnings-mcp"/);
  assert.match(String(read('stormdesk/wrangler.jsonc')), /"name": "seq-weather-stormdesk"/);
});
test('the product name appears where users see it, with the formerly note and the production/DWIE separation', () => {
  const s = String(read('android-app/app/src/main/res/values/strings.xml'));
  assert.match(s, /name="app_name">DWIE Weather</); assert.match(s, /Independent Weather Intelligence/); assert.match(s, /Formerly SEQ Weather Intelligence/);
  assert.match(s, /experimental, run separately in shadow mode/);
  assert.match(String(read('dashboard.js')), /<h1>DWIE Weather<\/h1>/);
  const r = String(read('stormdesk/src/render.js')); assert.match(r, /formerly SEQ Weather Intelligence/); assert.match(r, /shadow mode/);
});
test('production surfaces do not claim to be powered by DWIE', () => {
  for (const p of ['dashboard.js', 'map.js', 'accuracy-page.js', 'stormmap-page.js', 'index.js', 'briefing.js', 'glance.js', 'stormdesk/src/render.js', 'android-app/app/src/main/res/values/strings.xml'])
    assert.doesNotMatch(String(read(p)), /Powered by DWIE/i, p);
});
