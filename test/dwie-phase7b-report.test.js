// Phase 7B report quality audit: regression tests for every confirmed reporting defect in the Christmas Day v1–v4
// reports, plus preservation of the frozen records and of report15-1. report15-2 changes presentation only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildReport2, summaryStats, CAUSES, CORRECTIONS, REPORT_VERSION } from '../dwie/report15v2.js';
import { buildReport, REPORT_VERSION as V1 } from '../dwie/report15.js';
import { createApi } from '../dwie/api.js';
import { fileRepo } from '../tools/dwie/repo.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const T = 'tgt-christmas-day-2026-5d7403fc', DIR = join(ROOT, 'docs/dwie/christmas');
const J = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const sha = (p) => createHash('sha256').update(readFileSync(join(ROOT, p))).digest('hex');
const inv = (v) => J(`docs/dwie/christmas/investigation-${v}.json`);
const target = J(`docs/dwie/targets/${T}.json`), ann4 = J(`docs/dwie/phase7b/annotations/${T}-v4.json`);
const VERSIONS = ['v1', 'v2', 'v3', 'v4'], PLACES = ['mooloolah_valley', 'toowoomba'];
const r4 = buildReport2(inv('v4'), { target, place: 'toowoomba', annotations: ann4 });
const part = (r, n) => r.parts[n - 1].lines.join('\n');
const api = createApi(fileRepo(ROOT), { nowUtc: () => '2026-12-17T01:00:00Z' });
const BASE = 'eca70e3';

test('frozen v1–v4 records, checksums and source manifests are unchanged', () => {
  const fz = J('docs/dwie/christmas/FROZEN.json');
  for (const v of fz.versions) { assert.equal(sha(`docs/dwie/christmas/investigation-${v.version}.json`), v.json_sha256); assert.equal(sha(`docs/dwie/christmas/investigation-${v.version}.md`), v.md_sha256); }
  for (const m of inv('v4').source_manifest) assert.equal(sha(m.file), m.sha256, m.file);
  // No existing frozen file may be modified, deleted, renamed or retyped. New run records (e.g. later checkpoints or the
  // 17 Dec smoke test) may be added to docs/dwie/live; nothing may be added to the frozen Christmas, target or candidate sets.
  // FROZEN.json is the index of frozen versions: later approved checkpoints (v5, 24 Dec, commit 63ebd04) append to it.
  // So it may change only by appending: every entry present at BASE must be unchanged, in the same order.
  const changed = execSync(`git diff --diff-filter=MDRT --name-only ${BASE} -- docs/dwie/christmas docs/dwie/live docs/dwie/targets docs/dwie/phase7/candidates tools/dwie/target-investigate.mjs`, { cwd: ROOT }).toString().trim().split('\n').filter(Boolean);
  assert.deepEqual(changed.filter(f => f !== 'docs/dwie/christmas/FROZEN.json'), [], 'no frozen file modified, deleted, renamed or retyped');
  const before = JSON.parse(execSync(`git show ${BASE}:docs/dwie/christmas/FROZEN.json`, { cwd: ROOT }).toString());
  assert.deepEqual(fz.versions.slice(0, before.versions.length), before.versions, 'FROZEN.json entries present at BASE are unchanged');
  assert.ok(fz.versions.length >= before.versions.length);
  assert.deepEqual(Object.keys(fz).filter(k => k !== 'versions').map(k => [k, fz[k]]), Object.keys(before).filter(k => k !== 'versions').map(k => [k, before[k]]), 'FROZEN.json header unchanged');
  for (const v of fz.versions.slice(before.versions.length)) assert.ok(v.frozen_utc > before.versions.at(-1).frozen_utc && v.previous_version === fz.versions[fz.versions.indexOf(v) - 1].version, `${v.version} is a later, chained checkpoint`);
  assert.equal(execSync(`git diff --diff-filter=A --name-only ${BASE} -- docs/dwie/christmas/investigation-v1.json docs/dwie/christmas/investigation-v2.json docs/dwie/christmas/investigation-v3.json docs/dwie/christmas/investigation-v4.json docs/dwie/phase7/candidates`, { cwd: ROOT }).toString().trim(), '');
});

test('report15-1 is kept verbatim for reproduction; report15-2 is a separate, versioned renderer', () => {
  assert.equal(V1, 'report15-1'); assert.equal(REPORT_VERSION, 'report15-2');
  assert.equal(execSync(`git show ${BASE}:dwie/report15.js`, { cwd: ROOT }).toString(), readFileSync(join(ROOT, 'dwie/report15.js'), 'utf8'));
  assert.equal(r4.header.methodology.report, 'report15-2'); assert.equal(r4.parts.length, 15);
  assert.ok(r4.appendices.some(a => a.id === 'B' && a.lines.some(l => /Scientific methods unchanged/.test(l))));
  assert.ok(CORRECTIONS.length >= 10);
  // since 17 Dec evening the API serves report15-3 (refinements on this baseline); report15-2 itself is unchanged
  assert.equal(api.get_report({ target: T, version: 'v4', place: 'toowoomba' }).data.report_version, 'report15-3');
});

test('defect 2: individual-ensemble and family-summary probability ranges are reported separately', () => {
  const p1 = part(r4, 1);
  assert.match(p1, /individual ensembles: 9\.7 % to 41\.2 %/);
  assert.match(p1, /model-family summaries: 17\.8 % to 32\.4 % \(ecmwf 32\.4 %, noaa 17\.8 %, cmc 28\.6 %\)/);
  for (const l of r4.text.split('\n').filter(l => /by model family/.test(l))) assert.match(l, /^\s+(Frozen wording|P1 Probability ranges)/, `mislabel survives: ${l}`);
  const v1 = buildReport2(inv('v1'), { place: 'toowoomba' });   // one ensemble per family: both ranges coincide and the report says so
  assert.match(part(v1, 1), /equals the median of family medians/);
});

test('defect 3: the 25.8 °C maximum and every headline number recompute exactly from the frozen record with the frozen rule', () => {
  const num = (s) => Number(s);
  for (const v of VERSIONS) for (const pl of PLACES) {
    const i = inv(v), st = summaryStats(i, { place: pl }), lead = i.synthesis[pl].leading;
    const m = lead.match(/Max ([\d.]+) °C \(family medians; typical member range ([\d.]+)–([\d.]+) °C\), min near ([\d.]+) °C.*?(?:\((\d+)–(\d+) % of members by family.*?)?\(median of family medians ([\d.]+) mm\)/);
    assert.ok(m, `${v} ${pl}: frozen wording not parsed`);
    assert.deepEqual([st.tmax_c.value, st.tmax_c.central_lo, st.tmax_c.central_hi, st.tmin_c.value, st.rain_median_mm.value], [m[1], m[2], m[3], m[4], m[7]].map(num), `${v} ${pl}`);
    if (m[5]) assert.deepEqual([Math.round(st.ge5_individual.lo), Math.round(st.ge5_individual.hi)], [num(m[5]), num(m[6])], `${v} ${pl} ge5 range`);
    const fs = (i.synthesis[pl].supporting || []).concat(i.synthesis[pl].limiting || []).join(' ');
    for (const f of st.families) { const t = fs.match(new RegExp(`${f.family} ([\\d.]+) °C`)); if (t) assert.equal(f.tmax_median_c, num(t[1])); const p = fs.match(new RegExp(`${f.family} ([\\d.]+) %`)); if (p) assert.equal(f.ge5_pct, num(p[1])); }
  }
  const st = summaryStats(inv('v4'), { place: 'toowoomba' });
  assert.equal(st.tmax_c.value, 25.8); assert.deepEqual(st.ensembles, ['ecmwf_ifs025_ensemble', 'ncep_gefs05', 'cmc_gem_global_ensemble', 'ecmwf_aifs025_ensemble', 'ncep_aigefs025']);
  assert.match(part(r4, 1), /25\.8 °C: median of the individual non-research ensembles' median daily maxima, each ensemble weighted equally\. This is not a median of family medians/);
});

test('defect 4: P10–P90 is labelled and explained; the central range is not called a member range', () => {
  const p1 = part(r4, 1);
  assert.match(p1, /Central range 22–30\.1 °C: median of the ensembles' P10 and median of their P90/);
  assert.match(p1, /P10–P90: in one ensemble, 10 % of members lie below the P10 value and 10 % above the P90 value/);
  assert.doesNotMatch(r4.parts.slice(0, 14).map(p => p.lines.join('\n')).join('\n'), /typical member range/);
  assert.match(part(r4, 10), /max median 23\.7 °C \(P10 21\.3, P90 27\.2\)/);
});

test('defect 5: pressure values are minima with time windows; offshore minima cover the fetched period', () => {
  const p2 = part(r4, 2);
  assert.doesNotMatch(p2, /point samples/);
  assert.match(p2, /Minimum mean sea-level pressure at Toowoomba during 2026-12-25 AEST/);
  assert.match(p2, /ecmwf_ifs025 1005\.3 hPa \(3-hourly, instantaneous values at 01:00–22:00 AEST\)/);
  assert.match(p2, /whole fetched period, 2026-12-23 10:00–2026-12-28 07:00 AEST.*not only 2026-12-25/);
  assert.match(part(r4, 11), /minima: ecmwf_ifs025 1004\.3 hPa/);
});

test('defect 6: conventional and AI deterministic values side by side, family dependence preserved', () => {
  const p8 = part(r4, 8);
  for (const re of [/ECMWF IFS 0\.25° \[conventional, ecmwf family/, /NOAA GFS \[conventional, noaa family/, /ECMWF AIFS Single \[AI, ecmwf family.*max 28\.5 °C/, /NOAA AIGFS \[AI, noaa family.*rain 21\.8 mm/]) assert.match(p8, re);
  assert.match(p8, /Same-family comparison \(noaa\): gfs_seamless max 23\.5 °C, rain 0 mm vs ncep_aigfs025 max 22\.8 °C, rain 21\.8 mm\. An AI model and its parent analysis are shown side by side but not counted as independent/);
  assert.match(p8, /Independent families: 3/);
});

test('defect 7: research-only WeatherNext guidance is identified for every summary statistic and changes none of them', () => {
  assert.match(part(r4, 1), /Google WeatherNext 2 ensemble \(research only\): excluded from every summary statistic above and from the family summaries/);
  assert.match(part(r4, 10), /google_weathernext2_ensemble \[ecmwf family; research only — excluded from all summary statistics\]/);
  assert.equal((part(r4, 10).match(/contributes to the summary statistics/g) || []).length, 5);
  const i = inv('v4'), { google_weathernext2_ensemble, ...rest } = i.ensembles;
  assert.deepEqual(summaryStats({ ...i, ensembles: rest }, { place: 'toowoomba' }).tmax_c, summaryStats(i, { place: 'toowoomba' }).tmax_c);
  assert.match(part(r4, 13), /google_weathernext2_ensemble \(research\) 7\.8 %/);
});

test('defect 8: actual rainfall windows and native time steps for every contributing model', () => {
  const ensLines = part(r4, 10).split('\n').filter(l => /members \d+\/\d+/.test(l));
  assert.equal(ensLines.length, 6);
  for (const l of ensLines) assert.match(l, /rain window \d{4}-\d\d-\d\d \d\d:\d\d–\d{4}-\d\d-\d\d \d\d:\d\d AEST.*\d-hourly native steps/);
  assert.match(part(r4, 10), /ecmwf_aifs025_ensemble.*rain window 2026-12-24 22:00–2026-12-25 22:00 AEST \(calendar day shifted to native boundaries\), 6-hourly/);
  for (const l of part(r4, 8).split('\n').filter(l => /\[(AI|conventional)/.test(l))) assert.match(l, /rain [\d.]+ mm \(\d{4}-\d\d-\d\d \d\d:\d\d–.* AEST.*-hourly/);
});

test('defect 9: confidence in ensemble information is distinguished from spread magnitude', () => {
  assert.match(part(r4, 14), /confidence in the ensemble information \(frozen dimension "ensemble spread"\): low — a confidence rating, not the spread size/);
  assert.doesNotMatch(part(r4, 14), /^ensemble spread: /m);
  assert.match(part(r4, 10), /Ensemble spread magnitude \(physical units, not a confidence level\): max-temperature P10–P90 width ecmwf_ifs025_ensemble 5\.9 °C/);
  assert.match(part(r4, 1), /rates the evidence, not the size of the ensemble spread/);
});

test('defect 10: evolution and persistence are in the exported report, without later-version leakage', () => {
  const t4 = api.get_report({ target: T, version: 'v4', place: 'toowoomba' }).data.text;
  assert.match(t4, /Appendix A\. Forecast evolution and persistence/);
  for (const v of VERSIONS) assert.match(t4, new RegExp(`\\n   ${v} \\(`));
  assert.match(t4, /v3 → v4: \d+ genuine changes/); assert.match(t4, /Persistence ncep_gefs05: dry → dry → light → dry/); assert.match(t4, /far too small for generalised persistence claims/);
  const t2 = api.get_report({ target: T, version: 'v2', place: 'toowoomba' }).data.text;
  assert.doesNotMatch(t2, /\n   v3 \(|\n   v4 \(|v2 → v3/);
  assert.match(api.get_report({ target: T, version: 'v1', place: 'toowoomba' }).data.text, /First frozen version: no earlier versions/);
});

test('defect 11: missing evidence is classified by cause', () => {
  const p = (n) => part(r4, n);
  assert.match(p(6), /Convergence: not available — approval restriction/); assert.match(p(6), /Frontal lifting: not available — approval restriction/);
  assert.match(p(3), /Moisture depth: not available — incomplete implementation/); assert.match(p(5), /Capping: not available — incomplete implementation/);
  assert.match(p(7), /Wind shear: not available — incomplete implementation/);
  const p14 = p(14);
  assert.match(p14, /forecast horizon: ensembles not reaching 2026-12-25: dwd_icon_global_eps \(7\.5 d\), ukmo_global_ensemble_20km \(8 d\)/);
  assert.match(p14, /source does not provide the variable: ncep_aigfs025 lacks relative_humidity_2m, dew_point_2m, wind_gusts_10m, cape/);
  assert.match(p14, /approval restriction: observed soundings/); assert.match(p14, /sequence rule: the official BOM forecast is compared only after the freeze/);
  for (const l of r4.text.split('\n').filter(l => /not available —/.test(l))) assert.ok(Object.values(CAUSES).some(c => l.includes(`— ${c}`)), l);
});

test('defect 12: separate CAPE and dew-point maxima are never presented as simultaneous', () => {
  const p4 = part(r4, 4);
  assert.match(p4, /CAPE maximum \(ecmwf_ifs025, 2026-12-25 16:00 AEST\) and the dew-point maximum \(ecmwf_ifs025, 2026-12-25 01:00 AEST\) do not coincide\. At the CAPE maximum the dew point was 16\.9 °C/);
  assert.match(p4, /Separate daily maxima do not establish simultaneous favourable storm conditions/);
  assert.doesNotMatch(r4.text, /max of models\): 770/);
  for (const v of ['v1', 'v2', 'v3']) assert.match(part(buildReport2(inv(v), { place: 'toowoomba' }), 4), /cannot say whether they coincide/);
  // annotations agree with the frozen daily maxima they explain
  for (const [id, d] of Object.entries(ann4.deterministic)) for (const pl of PLACES) for (const [day, a] of Object.entries(d.places[pl] || {})) {
    const f = inv('v4').deterministic[id].places[pl][day];
    assert.equal(a.cape_max?.value ?? null, f.cape_max ?? null, `${id} ${pl} ${day} cape`); assert.equal(a.dew_point_max?.value ?? null, f.dew_point_max ?? null, `${id} ${pl} ${day} dew point`);
  }
  assert.ok(inv('v4').source_manifest.some(m => m.file === ann4.source));
});

test('defect 13: competing scenarios with the evidence that would strengthen or weaken each', () => {
  const p13 = part(r4, 13);
  for (const s of ['Mostly dry', 'Showers (≥ 5 mm)', 'Heavy rain (≥ 25 mm)', 'Temperature']) assert.match(p13, new RegExp(`${s.replace(/[()≥]/g, m => '\\' + m)}:.*Strengthened`));
  assert.match(p13, /Thunderstorms: Not assessed/);
  assert.match(p13, /largest deterministic total ncep_aigfs025 21\.8 mm/);
  assert.match(p13, /20 % only groups the evidence and classifies nothing/);
  assert.doesNotMatch(p13, /probability of (dry|showers|heavy)/i);
});

test('overview: labelled statement shown with the frozen wording kept unchanged', () => {
  const ov = api.get_overview({ target: T, version: 'v4', place: 'toowoomba' }).data;
  assert.equal(ov.summary.statement, inv('v4').synthesis.toowoomba.lead_statement);
  assert.match(ov.summary.labelled_statement, /9\.7–41\.2 % across individual ensembles; 17\.8–32\.4 % by family summary/);
  const b = J('dwie/android/app/src/main/assets/dwie/bundle.json');
  assert.equal(b.places.toowoomba.report.v4.data.report_version, 'report15-3');
  assert.match(b.places.toowoomba.overview.v4.data.summary.labelled_statement, /17\.8–32\.4 %/);
});

test('report15-2 sends nothing and reads no files', () => {
  for (const f of ['dwie/report15v2.js', 'dwie/summarystats.js']) assert.doesNotMatch(readFileSync(join(ROOT, f), 'utf8'), /\bfetch\(|node:fs|ledger\.reserve|XMLHttpRequest/);
  assert.equal(buildReport2(inv('v4'), { target, place: 'toowoomba', annotations: ann4 }).text, r4.text);
  void buildReport;
});
