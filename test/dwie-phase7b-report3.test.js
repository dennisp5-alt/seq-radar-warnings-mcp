// Phase 7B (17 Dec evening): report15-3 refinements on the accepted report15-2 baseline. Presentation only; report15-1
// and report15-2 are preserved verbatim; frozen records and every number are unchanged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { buildReport3, REPORT_VERSION, skillClaims, tidyNumbers, offshoreAttribution, scenarioChangeCause, REFINEMENTS } from '../dwie/report15v3.js';
import { buildReport2, summaryStats } from '../dwie/report15v2.js';
import { createApi } from '../dwie/api.js';
import { fileRepo } from '../tools/dwie/repo.mjs';

const T = 'tgt-christmas-day-2026-5d7403fc', repo = fileRepo(process.cwd()), api = createApi(repo, { nowUtc: () => '2026-12-17T10:00:00Z' });
const rep = (v, place) => api.get_report({ target: T, version: v, place }).data;
const ALL = ['v1', 'v2', 'v3', 'v4'].flatMap(v => ['toowoomba', 'mooloolah_valley'].map(p => [v, p, rep(v, p)]));
const t4 = rep('v4', 'toowoomba').text;

test('versioning: report15-3 served; report15-1 and report15-2 preserved verbatim', () => {
  assert.equal(REPORT_VERSION, 'report15-3'); assert.equal(REFINEMENTS.length, 7);
  for (const f of ['dwie/report15.js', 'dwie/report15v2.js']) assert.equal(execSync(`git show fe4bedb:${f}`).toString(), readFileSync(f, 'utf8'), f);
  for (const [, , d] of ALL) { assert.equal(d.report_version, 'report15-4'); /* served since the 18 Dec rebrand; report15-3 content inside */ assert.match(d.text, /Appendix C\. Presentation refinements in report15-3/); }
  const inv = repo.record(T, 'v4').inv;
  assert.deepEqual(summaryStats(inv, { place: 'toowoomba' }), buildReport3(inv, { place: 'toowoomba' }).summary_stats);
  const p1v2 = buildReport2(inv, { place: 'toowoomba' }).parts[0].lines.join('\n');
  for (const n of ['25.8 °C', '22–30.1 °C', '9.7 % to 41.2 %', '17.8 % to 32.4 %', '0.8 mm']) { assert.ok(p1v2.includes(n)); assert.ok(t4.includes(n), n); }
});

test('R1: within-family disagreement separated from agreement across independent families', () => {
  assert.match(t4, /Within-family disagreement \(members of one family are not independent evidence\): ecmwf: ecmwf_ifs025_ensemble 41\.2 % vs ecmwf_aifs025_ensemble 23\.5 % \(spread 17\.7 points\)/);
  assert.match(t4, /noaa: ncep_gefs05 25\.8 % vs ncep_aigefs025 9\.7 % \(spread 16\.1 points\)/);
  assert.match(t4, /Across 3 independent families \(one value per family\): daily ≥ 5 mm summaries ecmwf 32\.4 %, noaa 17\.8 %, cmc 28\.6 %, a spread of 14\.6 points; max-temperature family medians spread 4\.6 °C/);
  assert.match(t4, /never counted as agreement or as independent support/);
  assert.match(rep('v1', 'toowoomba').text, /one ensemble per family in this version, so none to report/);
});

test('R2: scenario changes attributed to new information, source composition, threshold crossing or relative classification', () => {
  for (const re of [/v1 → v2, no longer supported: warmer family: ncep_gefs05[^\n]*cause: source composition \(ncep_gefs05 itself did not change \(same model cycle\)/,
    /v2 → v3, new: heavy rain \(≥ 25 mm\): 5\.9 % of ecmwf_ifs025_ensemble members — cause: threshold crossing \(ecmwf_ifs025_ensemble changed by less than the evo-1 materiality threshold \(3\.9 → 5\.9\)/,
    /v3 → v4, no longer supported: heavy rain \(≥ 25 mm\): 7\.8 % of ecmwf_aifs025_ensemble members — cause: new forecast information \(rain ge25 pct 7\.8 → 0\)/,
    /v3 → v4, new: cooler family: cmc_gem_global_ensemble[^\n]*cause: threshold crossing \([^\n]*\(22\.9 → 22\)/]) assert.match(t4, re);
  assert.match(rep('v4', 'mooloolah_valley').text, /v1 → v2, new: heavy rain \(≥ 25 mm\): 11\.8 % of ecmwf_aifs025_ensemble members — cause: source composition \(ecmwf_aifs025_ensemble was added in v2\)/);
  assert.match(t4, /concurrent changes \(context, not causes\)/);
  assert.equal(scenarioChangeCause({ from: 'a', to: 'b', rows: [] }, 'something odd').cause, 'unattributed');
  assert.doesNotMatch(rep('v2', 'toowoomba').text, /v2 → v3|v3 → v4/);
});

test('R3: no floating-point artefacts in any exported report', () => {
  assert.equal(tidyNumbers('tmax spread c 6.199999999999999 → 6.199999999999999'), 'tmax spread c 6.2 → 6.2');
  assert.equal(tidyNumbers('1005.3 hPa and 0.125 °'), '1005.3 hPa and 0.125 °');
  for (const [v, p, d] of ALL) assert.doesNotMatch(d.text, /\d\.\d{4,}/, `${v} ${p}`);
  assert.match(buildReport2(repo.record(T, 'v4').inv, { place: 'toowoomba', evolution: api.get_evolution({ target: T, place: 'toowoomba' }).data }).text, /6\.199999999999999/);   // the defect existed in report15-2
});

test('R4/R5: narr-1 thresholds named, narr-2 only a proposal; no unsupported skill claims anywhere', () => {
  assert.match(t4, /frozen narr-1 wording calls family probabilities "similar" when they lie within 20 percentage points; that threshold is under review as a separate proposal \(narr-2\)/);
  assert.ok(existsSync('docs/dwie/phase7b/NARR-2-PROPOSAL.md'));
  for (const f of readdirSync('dwie').filter(f => f.endsWith('.js'))) assert.doesNotMatch(readFileSync(`dwie/${f}`, 'utf8'), /narr-2['"]\s*[,;)]|NARR2|narrative2/, `${f} must not activate narr-2`);
  for (const [v, p, d] of ALL) assert.deepEqual(skillClaims(d.text), [], `${v} ${p}`);
  assert.match(t4, /No forecast-skill claim is made: DWIE accuracy is awaiting Phase 7 validation/);
  assert.equal(skillClaims('DWIE is more accurate than the BOM forecast').length, 1);
  assert.equal(skillClaims('Accuracy is not validated and awaiting Phase 7 validation').length, 0);
});

test('R6: daily accumulation thresholds distinguished from rainfall intensity', () => {
  assert.match(t4, /Raw chance of a daily total of 5 mm or more, individual ensembles/);
  assert.match(t4, /Daily rainfall of 25 mm or more \(calendar-day accumulation\):/);
  assert.match(t4, /All rainfall thresholds here are daily accumulations, not rainfall intensity/);
  assert.doesNotMatch(t4.split('\nAppendix ')[0], /\n      Heavy rain \(≥ 25 mm\):/);
});

test('R7: no offshore-pressure → inland-rainfall attribution without physical linkage evidence', () => {
  assert.equal(offshoreAttribution({}).allowed, false); assert.equal(offshoreAttribution({}).missing.length, 4);
  assert.equal(offshoreAttribution({ moisture_transport: 1, deep_moisture: 1, inland_lift: 1, trajectory: 1 }).allowed, true);
  for (const [v, p, d] of ALL) { const body = d.text.split('\nAppendix ')[0];
    assert.match(body, /Offshore pressure minima are not linked to inland rainfall here/, `${v} ${p}`);
    for (const l of body.split('\n').filter(l => /rain/i.test(l) && /offshore/i.test(l))) assert.match(l, /not (linked|used as evidence)/, `${v} ${p}: ${l}`); }
  assert.doesNotMatch(t4, /lower offshore minima where models currently disagree/);
});
