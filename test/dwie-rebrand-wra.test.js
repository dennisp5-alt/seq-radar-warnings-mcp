// Weather Recon Australia rebrand on the DWIE branch: branding only. DWIE is not renamed; report15-3 content, frozen
// records, identifiers, approvals and the experimental app id are unchanged; report15-4 adds the identity line only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { buildReport4, BRAND, BRAND_LINE, REPORT_VERSION } from '../dwie/report15v4.js';
import { buildReport3 } from '../dwie/report15v3.js';
import { APPROVALS } from '../dwie/approvals.js';
import { LIMITS } from '../dwie/ledger.js';
import { createApi } from '../dwie/api.js';
import { fileRepo } from '../tools/dwie/repo.mjs';

const BASE = '05c76f6', T = 'tgt-christmas-day-2026-5d7403fc', repo = fileRepo(process.cwd());

test('identity: Weather Recon Australia, Independent Weather Intelligence, Powered by DWIE; DWIE unchanged', () => {
  assert.deepEqual([BRAND.product, BRAND.short, BRAND.abbreviation, BRAND.tagline, BRAND.attribution, BRAND.formerly], ['Weather Recon Australia', 'Weather Recon', 'WRA', 'Independent Weather Intelligence', 'Powered by DWIE', 'SEQ Weather Intelligence']);
  assert.match(BRAND.engine, /^DWIE — Deep Weather Investigation Engine$/);
  assert.match(readFileSync('dwie/android/app/src/main/res/values/strings.xml', 'utf8'), /<string name="app_name">DWIE Investigate<\/string>/);
  assert.match(readFileSync('dwie/android/app/build.gradle.kts', 'utf8'), /applicationId = "au\.com\.seqweather\.intelligence\.investigate\.experimental"/);
});

test('report15-4 is report15-3 plus the identity line and appendix D only; numbers and content unchanged', () => {
  assert.equal(REPORT_VERSION, 'report15-4');
  for (const v of ['v1', 'v4']) for (const place of ['toowoomba', 'mooloolah_valley']) {
    const inv = repo.record(T, v).inv, r3 = buildReport3(inv, { place }), r4 = buildReport4(inv, { place });
    const strip = (t) => t.split('\n').filter(l => l !== BRAND_LINE && !/^Appendix D\. Product identity$/.test(l) && !/formerly known as SEQ Weather Intelligence|Branding only: the investigation content/.test(l)).join('\n').replace(/report15-4/g, 'report15-3').replace(/\n\n\n/g, '\n\n');
    assert.equal(strip(r4.text), r3.text, `${v} ${place}`);
    assert.deepEqual(r4.parts, r3.parts); assert.deepEqual(r4.summary_stats, r3.summary_stats);
  }
  const api = createApi(repo, { nowUtc: () => '2026-12-18T12:00:00Z' }), t = api.get_report({ target: T, version: 'v4', place: 'toowoomba' }).data.text;
  assert.equal(t.split('\n')[1], 'Weather Recon Australia — Independent Weather Intelligence · Powered by DWIE');
  for (const f of ['dwie/report15.js', 'dwie/report15v2.js', 'dwie/report15v3.js']) assert.equal(execSync(`git diff ${BASE} -- ${f}`).toString(), '', f);
});

test('frozen records, approvals, limits, identifiers and user agents unchanged; phase unchanged', () => {
  assert.equal(execSync(`git diff --name-only ${BASE} -- docs/dwie/christmas docs/dwie/live docs/dwie/targets docs/dwie/phase7 dwie/observations.js dwie/ledger.js dwie/approvals.js dwie/periods.js dwie/outcomes.js android-app wrangler.jsonc`).toString().trim(), '');
  assert.ok(Object.values(APPROVALS).every(a => a.enabled === false)); assert.equal(APPROVALS.holdout_opening.enabled, false);
  assert.deepEqual([LIMITS.API_DAILY_WEIGHTED, LIMITS.API_HOURLY_WEIGHTED, LIMITS.GRIDDED_DAILY_WEIGHTED], [1500, 300, 0]);
  assert.match(readFileSync('dwie/observations.js', 'utf8'), /SEQWeatherIntelligence-DWIE\/0\.2/);
});
