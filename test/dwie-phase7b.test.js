// Phase 7B: experimental APK packaging and identity, production separation, physical-device connection, protocol
// freezing still pending, prospective cohorts, dataset eligibility, resource accounting, hold-out and smoke-test controls.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { join } from 'node:path';
import { APPROVALS } from '../dwie/approvals.js';
import { LIMITS } from '../dwie/ledger.js';
import { guardRecords } from '../dwie/periods.js';
import { openProtected } from '../dwie/outcomes.js';
import { smokeTestPlan, runSmokeTest, interpretVerticalVelocity } from '../dwie/gridmask.js';
import { cohortOf, assignCohort, COHORTS, programmeCost, P1_OPTIONS, TASK_WEIGHTS } from '../dwie/prospective.js';

const read = (p) => readFileSync(p, 'utf8');
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
const walk = (d) => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? (f === 'build' || f === '.gradle' ? [] : walk(p)) : [p]; });
const APP = 'dwie/android/app';
const KT = join(APP, 'src/main/java/au/com/seqweather/investigate');

test('APK packaging: gated, short-lived artifact; never a release; no signing material in the experimental project', () => {
  const wf = read('.github/workflows/dwie-android-experimental.yml');
  // 17 Dec (owner instruction): the plaintext APK is never uploaded from this public repository; only ciphertext for a
  // single-use transport key leaves the runner, and only for [package-apk] commits.
  assert.doesNotMatch(wf, /upload-artifact/);
  assert.match(wf, /- name: Encrypted transfer for private owner delivery \(ciphertext only\)\n\s+if: contains\(github\.event\.head_commit\.message, '\[package-apk\]'\)/);
  assert.match(wf, /rsa_padding_mode:oaep -pkeyopt rsa_oaep_md:sha256/); assert.match(wf, /aes-256-cbc/);
  assert.match(wf, /apksigner" verify --verbose --print-certs/);
  assert.match(read('dwie/android/delivery/transport-pub.pem'), /^-----BEGIN PUBLIC KEY-----/);
  assert.deepEqual(walk('dwie/android').filter(f => /PRIVATE KEY/.test(read(f).slice(0, 200)) || /priv/i.test(f)), []);
  assert.match(wf, /sha256sum/);
  assert.doesNotMatch(wf, /gh release|releases\/|softprops|schedule:|pull_request|secrets\./);
  const g = read(join(APP, 'build.gradle.kts'));
  assert.match(g, /versionCode = 5/); assert.match(g, /versionName = "0\.4\.0-experimental"/);
  assert.match(g, /GIT_COMMIT/);
  assert.doesNotMatch(g, /signingConfig|storePassword|keyAlias|storeFile/);
  assert.deepEqual(walk('dwie/android').filter(f => /\.(jks|keystore|p12)$/i.test(f)), []);
});

test('App identity: distinct id, labelled experimental, installs beside production', () => {
  const g = read(join(APP, 'build.gradle.kts')), prod = read('android-app/app/build.gradle.kts');
  const id = g.match(/applicationId = "([^"]+)"/)[1], prodId = prod.match(/applicationId = "([^"]+)"/)[1];
  assert.equal(id, 'au.com.seqweather.intelligence.investigate.experimental');
  assert.notEqual(id, prodId); assert.notEqual(id, `${prodId}.staging`);
  assert.match(read(join(KT, 'MainActivity.kt')), /experimental, not an official forecast/);
  assert.match(read(join(APP, 'src/main/res/values/strings.xml')), /EXPERIMENTAL — independent investigation, not an official forecast/);
});

test('Production separation: production app untouched and has no Investigate tab', () => {
  const diff = execSync('git diff --stat origin/main -- android-app 2>/dev/null || git diff --stat github/main -- android-app 2>/dev/null || true').toString();
  assert.equal(diff.trim(), '', 'android-app differs from main');
  const prodSrc = walk('android-app/app/src/main').filter(f => f.endsWith('.kt')).map(read).join('\n');
  assert.doesNotMatch(prodSrc, /Investigate/);
});

test('Physical-device connection: USB adb reverse to 127.0.0.1, emulator address labelled, bundled default, no weather hosts', () => {
  const data = read(join(KT, 'Data.kt')), screen = read(join(KT, 'InvestigateScreen.kt'));
  assert.match(data, /USB\("Local experimental server over USB \(adb reverse, 127\.0\.0\.1:8790\)", "http:\/\/127\.0\.0\.1:8790\/api\/v1\/bundle"\)/);
  assert.match(data, /EMULATOR\("[^"]*emulator[^"]*", "http:\/\/10\.0\.2\.2:8790/);
  assert.match(data, /adb reverse tcp:8790 tcp:8790/);
  assert.match(screen, /mutableStateOf\(Source\.BUNDLED\)/);
  assert.match(screen, /Source\.BUNDLED -> "Bundled · offline"; Source\.USB -> "Local server · USB"/); assert.match(screen, /Source\.values\(\)\.forEach \{ s -> DropdownMenuItem\(text = \{ Text\(s\.label\) \}/);
  const nsc = read(join(APP, 'src/main/res/xml/network_security_config.xml'));
  assert.deepEqual([...nsc.matchAll(/<domain[^>]*>([^<]+)<\/domain>/g)].map(m => m[1]).sort(), ['10.0.2.2', '127.0.0.1']);
  const all = walk(join(APP, 'src/main')).filter(f => /\.(kt|xml)$/.test(f)).map(read).join('\n');
  assert.doesNotMatch(all, /open-meteo|api\.weather|bom\.gov\.au|workers\.dev|cloudflare/i);
  const manifest = read(join(APP, 'src/main/AndroidManifest.xml'));
  assert.deepEqual([...manifest.matchAll(/uses-permission android:name="([^"]+)"/g)].map(m => m[1]), ['android.permission.INTERNET']);
  const server = read('tools/dwie/preview-server.mjs');
  assert.match(server, /HOST = '127\.0\.0\.1'|HOST = "127\.0\.0\.1"|127\.0\.0\.1/);
  assert.match(server, /req\.method !== 'GET'/);
});

test('Bundled records: every version and place, no fetches triggered, no private observations', () => {
  const raw = read(join(APP, 'src/main/assets/dwie/bundle.json')), b = JSON.parse(raw);
  assert.deepEqual(b.versions, ['v1', 'v2', 'v3', 'v4']);
  for (const p of Object.values(b.places)) for (const v of b.versions) assert.equal(p.overview[v].fetch_triggered, false);
  assert.doesNotMatch(raw, /obs3h|\/tmp\/dwie0/);
  assert.equal(b.accuracy.data.dwie.status, 'Awaiting Phase 7 validation');
});

test('Protocol freezing: Supplement 1 and amendment A frozen on owner approval (21 Dec 2026), exactly as drafted; registered protocol and hashes unchanged; hold-out still sealed', () => {
  const f = JSON.parse(read('docs/dwie/phase7/FREEZE.json'));
  assert.equal(f.status, 'frozen'); assert.equal(f.approval.by, 'owner (Dennis Perren)'); assert.match(f.approval.decision, /Amendment A, including the recommended A2 disclosure/);
  for (const k of ['amendment_a', 'a2_disclosure']) assert.equal(sha(f[k].file), f[k].sha256, `${f[k].file} changed after freezing`);
  const s = JSON.parse(read('docs/dwie/phase7/supplement-1.json'));
  assert.match(s.status, /PROPOSED|draft/i);
  const reg = execSync('git show f35789e:docs/dwie/validation-protocol.md').toString().replace(/\(none\)\s*$/, '').trimEnd();
  assert.ok(read('docs/dwie/validation-protocol.md').startsWith(reg), 'registered protocol must stay a verbatim prefix');
  const hashed = ['protocol', 'supplement', 'matrices', 'candidates'].map(k => [f[k].file, f[k].sha256]);
  for (const [p, h] of hashed) assert.equal(sha(p), h, `${p} changed after the draft freeze record`);
  assert.equal(APPROVALS.holdout_opening.enabled, false, 'freezing the supplement does not open the hold-out');
});

test('Prospective collection: cohort by issue AND target time; Christmas kept separate; no reclassification', () => {
  assert.equal(COHORTS.E1.end_aest, '2026-12-24'); assert.equal(COHORTS.P1.start_aest, '2026-12-25');
  assert.equal(cohortOf({ issue_utc: '2026-12-14T10:00:00Z', target_aest: '2026-12-25', frozen_utc: '2026-12-14T10:23:34Z' }), 'X-XMAS');
  assert.equal(cohortOf({ issue_utc: '2026-12-13T00:00:00Z', target_aest: '2026-12-16', frozen_utc: '2026-12-13T01:00:00Z' }), 'E1');
  assert.equal(cohortOf({ issue_utc: '2026-12-24T14:00:00Z', target_aest: '2026-12-25', frozen_utc: '2026-12-24T15:00:00Z' }), 'P1'); // 00:00 AEST 25 Dec
  assert.equal(cohortOf({ issue_utc: '2026-12-24T13:59:00Z', target_aest: '2026-12-26', frozen_utc: '2026-12-24T13:59:30Z' }), 'X-XMAS');
  assert.throws(() => cohortOf({ issue_utc: '2026-12-26T00:00:00Z', target_aest: '2026-12-27', frozen_utc: '2026-12-26T02:00:00Z', bom_retrieved_utc: '2026-12-26T01:00:00Z' }), /BOM retrieved before the freeze/);
  assert.throws(() => cohortOf({ issue_utc: '2026-12-26T00:00:00Z', target_aest: '2026-12-25', frozen_utc: '2026-12-26T01:00:00Z' }), /target before issue/);
  let reg = assignCohort([], 'xmas-v1', { issue_utc: '2026-12-14T10:00:00Z', target_aest: '2026-12-25', frozen_utc: '2026-12-14T10:23:34Z' }, '2026-12-17T01:00:00Z');
  reg = assignCohort(reg, 'xmas-v1', { issue_utc: '2026-12-14T10:00:00Z', target_aest: '2026-12-25', frozen_utc: '2026-12-14T10:23:34Z' }, '2026-12-18T01:00:00Z');
  assert.equal(reg.length, 1);
  assert.throws(() => assignCohort(reg, 'xmas-v1', { issue_utc: '2026-12-25T01:00:00Z', target_aest: '2026-12-25', frozen_utc: '2026-12-25T02:00:00Z' }, 'x'), /no retrospective reclassification/);
  // Christmas freezes preserved with their times
  const fz = JSON.parse(read('docs/dwie/christmas/FROZEN.json'));
  assert.ok(fz.versions.length >= 4 && fz.versions.every(v => v.frozen_utc && v.json_sha256 && v.bom_retrieved_before_freeze === false));
});

test('Dataset eligibility: hold-out records refused for development, tuning and evaluation', () => {
  const recs = [{ valid: '2026-12-26T00:00:00Z' }];
  for (const purpose of ['development', 'tuning', 'evaluation']) assert.throws(() => guardRecords(recs, { purpose, phase: 7 }));
});

test('Resource accounting: P1 options fit the unchanged limits and create no schedule', () => {
  assert.equal(LIMITS.API_DAILY_WEIGHTED, 1500); assert.equal(LIMITS.API_HOURLY_WEIGHTED, 300);
  assert.equal(LIMITS.GRIDDED_DAILY_WEIGHTED, 0); assert.equal(LIMITS.ARCHIVE_BUDGET_BYTES, 20e9);
  assert.deepEqual(TASK_WEIGHTS, { target_det: 24, target_ens1: 206, target_ens2: 292, gridded_smoke: 104.4 });
  const c = Object.fromEntries(Object.keys(P1_OPTIONS).map(o => [o, programmeCost(o)]));
  assert.deepEqual([c.low.daily_weighted, c.standard.daily_weighted, c.expanded.daily_weighted], [82.9, 230, 546]);
  for (const x of Object.values(c)) { assert.ok(x.within_daily_limit && x.largest_task_within_hour); assert.equal(x.schedule, null); assert.equal(x.gridded_weighted, 0); }
  // with a Christmas checkpoint (522) on the same day, the expanded peak still fits the daily limit
  assert.ok(c.expanded.peak_day_weighted + 522 <= LIMITS.API_DAILY_WEIGHTED);
  for (const f of readdirSync('.github/workflows').filter(f => f.startsWith('dwie'))) assert.doesNotMatch(read(join('.github/workflows', f)), /^\s*schedule:/m, f);
});

test('Hold-out protection: protected outcomes cannot be opened in 7B', () => {
  assert.equal(APPROVALS.holdout_opening.enabled, false);
  assert.throws(() => openProtected({ authorisation: { authorised_by: 'x' }, records: [] }));
});

test('Smoke-test controls: prepared only; gridded allowance zero; vertical velocity uninterpreted', () => {
  assert.equal(APPROVALS.gridded_pilot.enabled, false); assert.equal(APPROVALS.final_archive_batch.enabled, false);
  const p = smokeTestPlan();
  assert.equal(p.points, 36); assert.equal(p.weighted, 104.4); assert.equal(p.enabled, false);
  assert.throws(() => runSmokeTest(), /disabled/);
  assert.throws(() => interpretVerticalVelocity(1), /not interpreted/);
  assert.ok(existsSync('docs/dwie/archive/FINAL-BATCH.md'));
});
