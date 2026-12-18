// Phase 7B (app 0.3.0): identity and icon, five-destination navigation keeping every screen, information labels,
// offline public-domain basemap, readable names, draft-only new investigations, and readiness preparation only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const APP = join(ROOT, 'dwie/android/app'), RES = join(APP, 'src/main/res'), KT = join(APP, 'src/main/java/au/com/seqweather/investigate');
const read = (p) => readFileSync(p, 'utf8'), sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
const pngSize = (p) => { const b = readFileSync(p); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
const screen = read(join(KT, 'InvestigateScreen.kt'));

test('identity: launcher name, full name, unchanged experimental app id, version 0.3.0', () => {
  const strings = read(join(RES, 'values/strings.xml'));
  assert.match(strings, /<string name="app_name">DWIE Investigate<\/string>/);
  assert.match(strings, /Weather Recon Australia — DWIE Investigate/); assert.match(strings, /Powered by DWIE/); assert.match(strings, /Formerly SEQ Weather Intelligence/);
  const g = read(join(APP, 'build.gradle.kts'));
  assert.match(g, /applicationId = "au\.com\.seqweather\.intelligence\.investigate\.experimental"/);
  assert.match(g, /versionName = "0\.3\.0-experimental"/);
  assert.match(screen, /"EXPERIMENTAL"/);
});

test('icon: adaptive foreground, background and monochrome; legacy densities; original artwork distinct from production', () => {
  const m = read(join(APP, 'src/main/AndroidManifest.xml'));
  assert.match(m, /android:icon="@mipmap\/ic_launcher"/); assert.match(m, /android:roundIcon="@mipmap\/ic_launcher_round"/);
  for (const n of ['ic_launcher', 'ic_launcher_round']) { const a = read(join(RES, `mipmap-anydpi-v26/${n}.xml`));
    for (const k of ['background', 'foreground', 'monochrome']) assert.match(a, new RegExp(`<${k} android:drawable="@drawable/ic_launcher_${k}"`)); }
  const fg = read(join(RES, 'drawable/ic_launcher_foreground.xml')), mono = read(join(RES, 'drawable/ic_launcher_monochrome.xml'));
  assert.match(fg, /#38D6EA/); assert.match(fg, /#FFB547/); assert.match(read(join(RES, 'drawable/ic_launcher_background.xml')), /#0A1A2F/);
  assert.deepEqual([...new Set(mono.match(/#[0-9A-F]{6}/g))], ['#FFFFFF']);
  for (const [d, n] of [['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192]]) for (const f of ['ic_launcher.png', 'ic_launcher_round.png']) assert.deepEqual(pngSize(join(RES, `mipmap-${d}/${f}`)), [n, n], `${d}/${f}`);
  const prod = readdirSync(join(ROOT, 'android-app/app/src/main/res'), { recursive: true }).filter(f => /ic_launcher/.test(f)).map(f => join(ROOT, 'android-app/app/src/main/res', f)).filter(f => !f.endsWith('/'));
  const ours = new Set(readdirSync(RES, { recursive: true }).filter(f => /ic_launcher/.test(f) && /\.(png|xml|webp)$/.test(f)).map(f => sha(join(RES, f))));
  for (const p of prod) if (/\.(png|xml|webp)$/.test(p) && !/mipmap-anydpi/.test(p)) assert.ok   // the anydpi wrappers are standard boilerplate; the artwork must differ
    (!ours.has(sha(p)), `production icon file reused: ${p}`);
  assert.ok(existsSync(join(ROOT, 'dwie/android/design/icon-fg.svg')));
});

test('splash: Android 12+ system splash and pre-12 launch background, both midnight navy', () => {
  const v31 = read(join(RES, 'values-v31/themes.xml')), v = read(join(RES, 'values/themes.xml'));
  assert.match(v31, /windowSplashScreenAnimatedIcon">@drawable\/ic_launcher_foreground/); assert.match(v31, /windowSplashScreenBackground">@color\/dwie_midnight/);
  assert.match(v, /Theme\.DwieInvestigate\.Launch/); assert.match(read(join(RES, 'drawable/splash_background.xml')), /@drawable\/ic_launcher_foreground/);
  assert.match(read(join(APP, 'src/main/AndroidManifest.xml')), /android:theme="@style\/Theme\.DwieInvestigate\.Launch"/);
  assert.match(read(join(KT, 'MainActivity.kt')), /setTheme\(R\.style\.Theme_DwieInvestigate\)\s+super\.onCreate/);
});

test('navigation: five principal destinations; every 0.2 screen still reachable', () => {
  const labels = [...screen.matchAll(/Dest\("(\w+)", "([^"]+)"/g)].map(m => m[2]);
  assert.deepEqual(labels, ['Overview', 'Investigate', 'Regional', 'Tropical', 'Reports']);
  const old = ['overview', 'atmosphere', 'soundings', 'models', 'ensembles', 'evolution', 'observations', 'maps', 'tropical', 'claims', 'bom', 'confidence', 'sources', 'report', 'accuracy'];
  const destBlock = screen.slice(screen.indexOf('val DESTS'), screen.indexOf('/** Every screen'));
  for (const id of old) { assert.match(destBlock, new RegExp(`"${id}" to "`), id); assert.match(screen, new RegExp(`"${id}" -> `), `${id} not rendered`); }
  assert.match(screen, /NavigationBar\(/); assert.doesNotMatch(screen, /ScrollableTabRow/);
  assert.match(screen, /"tropical_evolution" -> /); assert.match(screen, /"draft" -> /);
});

test('header and safeguards: target date prominent, place and version pickers, official warnings kept separate on every screen', () => {
  assert.match(screen, /longDate\(ov\.o\("target"\)\.s\("focus_day"\)\), color = Cyan, fontWeight = FontWeight\.Bold, fontSize = 21\.sp/);
  assert.match(screen, /AssistChip\(onClick = \{ placeOpen = true \}/); assert.match(screen, /AssistChip\(onClick = \{ verOpen = true \}/);
  assert.match(screen, /item \{ \/\/ official warnings stay visible and separate on every screen/);
  assert.match(screen, /Official BOM warnings: /);
});

test('information labels: stored, synthetic, live, unavailable, unvalidated; live never claimed in this build', () => {
  for (const p of ['STORED', 'SYNTHETIC', 'LIVE', 'UNAVAILABLE', 'UNVALIDATED']) assert.match(screen, new RegExp(`\\n    ${p}\\("`));
  assert.equal((screen.match(/Prov\.LIVE/g) || []).length, 0);
  assert.match(screen, /ProvChip\(if \(syn\) Prov\.SYNTHETIC else Prov\.STORED\)/);
  assert.match(screen, /ProvChip\(Prov\.UNAVAILABLE\)/);
});

test('regional map: public-domain offline coastline, graticule labels, label collision avoidance, synthetic drawn differently', () => {
  const bm = JSON.parse(read(join(APP, 'src/main/assets/dwie/basemap.json')));
  assert.match(bm.licence, /public domain/); assert.match(bm.source, /Natural Earth 1:10m/);
  for (const r of bm.rings) { const xs = r.map(p => p[0]), ys = r.map(p => p[1]); assert.ok(!(Math.max(...xs) - Math.min(...xs) > 10 && Math.max(...ys) - Math.min(...ys) < 1), 'antimeridian strip'); }
  const charts = read(join(KT, 'Charts.kt'));
  assert.match(charts, /deg\(la, "N", "S"\)/); assert.match(charts, /deg\(lo, "E", "W"\)/);
  assert.match(charts, /placed\.none \{ it\.overlaps\(r\) \}/);
  assert.match(charts, /observed && synthetic -> drawRect\(SynPink/);
  assert.match(screen, /South-east Queensland detail/);
  assert.doesNotMatch(charts, /https?:\/\//);
});

test('readable names, pressure units, time windows and model provenance on regional and tropical screens', () => {
  const b = JSON.parse(read(join(APP, 'src/main/assets/dwie/bundle.json')));
  assert.equal(b.names.offshore.tasman_north, 'Northern Tasman Sea (26°S 158°E)');
  assert.equal(b.names.models.ecmwf_ifs025, 'ECMWF IFS 0.25°');
  assert.ok(b.windows.v4.offshore_minima.per_model.length === 4); assert.match(b.windows.v1.offshore_minima.note, /not recorded/);
  assert.deepEqual(Object.keys(b.tropical_by_version), ['v1', 'v2', 'v3', 'v4']);
  assert.match(screen, /minimum mean sea-level pressure in hPa/); assert.match(screen, /Names\.of\(it\.optString\("source"\)\)\} \$\{num\(it\.n\("msl_min_hpa"\), 1, "hPa"\)\}/);
  assert.match(screen, /not only the target day/);
});

test('new-investigation drafts and readiness: prepared only, nothing activated', () => {
  const data = read(join(KT, 'Data.kt'));
  assert.match(data, /api_calls_on_save", 0/); assert.match(screen, /This build never runs it/);
  assert.equal((data.match(/openConnection\(\)/g) || []).length, 1, 'only the stored-record loader opens a connection');
  const doc = read(join(ROOT, 'docs/dwie/phase7b/OPERATIONAL-READINESS.md'));
  assert.match(doc, /Nothing in this document has been created, connected or enabled/);
  assert.match(doc, /required reviewer: you/);
  assert.deepEqual(readdirSync(join(ROOT, '.github/workflows')).filter(f => /sign/i.test(f)), []);
});

test('0.3.0 build: checksum and signing certificate always logged; the APK leaves the runner only encrypted, for an approved [package-apk] commit', () => {
  const wf = read(join(ROOT, '.github/workflows/dwie-android-experimental.yml'));
  assert.match(wf, /- name: Checksum the experimental APK \(always[^\n]*\n\s+run: \|/);
  assert.doesNotMatch(wf, /upload-artifact|gh release/);
  assert.match(wf, /=====BEGIN DWIE ENCRYPTED APK=====/);
});
