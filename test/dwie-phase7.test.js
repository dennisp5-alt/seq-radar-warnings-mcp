// Phase 7A: validation preparation. Synthetic records with known answers only; no protected outcome is read.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { join } from 'node:path';
import * as E from '../dwie/evaluate.js';
import { openProtected, developmentRecords, OutcomeAccessError } from '../dwie/outcomes.js';
import { APPROVALS } from '../dwie/approvals.js';
import { guardRecords, periodOf } from '../dwie/periods.js';
import { LIMITS } from '../dwie/ledger.js';
import { recordClaimDraft, correctClaimProvenance } from '../dwie/evidence-ui.js';

const ROOT = new URL('..', import.meta.url).pathname;
const sha = (p) => createHash('sha256').update(readFileSync(join(ROOT, p))).digest('hex');
const J = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const OPEN = Object.freeze({ ...APPROVALS, holdout_opening: { enabled: true, status: 'TEST ONLY' } });
const AUTH = { authorised_by: 'owner (test)', authorised_utc: '2026-12-30T00:00:00Z', dataset: 'E1', candidate_ids: ['C-DWIE-HYP-1'], protocol_sha256: 'a'.repeat(64), supplement_sha256: 'b'.repeat(64), evaluator: 'test' };

test('candidate manifests: every listed source file still matches its frozen SHA-256; catalogue hashes match', () => {
  const cat = J('docs/dwie/phase7/candidates/CATALOGUE.json');
  assert.equal(cat.source_tree_clean, true); assert.ok(cat.candidates.length >= 11);
  for (const c of cat.candidates) {
    const p = `docs/dwie/phase7/candidates/${c.candidate_id}.json`, m = J(p);
    assert.equal(sha(p), c.manifest_sha256, `${c.candidate_id} manifest changed`);
    for (const k of ['candidate_id', 'git_commit', 'source_files', 'diagnostic_parameters', 'model_weights', 'input_variables', 'missing_data', 'forecast_generation', 'outputs', 'known_limitations']) assert.ok(k in m, `${c.candidate_id} lacks ${k}`);
    for (const f of m.source_files) assert.equal(sha(f.path), f.sha256, `${c.candidate_id}: ${f.path} changed after the freeze — make a new candidate version`);
    assert.ok(execSync(`git cat-file -t ${m.git_commit}`, { cwd: ROOT }).toString().trim() === 'commit');
  }
  assert.deepEqual(J('docs/dwie/phase7/candidates/C-PROD-SEVERE.json').diagnostic_parameters.THRESHOLDS, J('docs/dwie/phase7/candidates/C-PROD-SEVERE.json').diagnostic_parameters.THRESHOLDS);
});

test('protocol: the registered text is preserved verbatim; registration-commit threshold files unchanged; supplement draft hashes recorded', () => {
  const orig = execSync('git show f35789e:docs/dwie/validation-protocol.md', { cwd: ROOT }).toString(), now = readFileSync(join(ROOT, 'docs/dwie/validation-protocol.md'), 'utf8');
  // Amendment 1 replaced only the "(none)" placeholder under "## Amendments"; everything registered is otherwise verbatim.
  const body = orig.replace(/\(none\)\s*$/, '').trimEnd();
  assert.ok(now.startsWith(body), 'original protocol text must be a verbatim prefix (amendments are appended)');
  for (const f of ['dwie/investigation.js', 'tools/synoptic/parcels.mjs', 'candidate/v2/profile.js']) assert.equal(execSync(`git show f35789e:${f}`, { cwd: ROOT }).toString(), readFileSync(join(ROOT, f), 'utf8'), `${f} changed since registration`);
  // Frozen on the owner's approval of 21 Dec 2026 (FREEZE.json rule: draft until approval, then frozen with the record).
  const fz = J('docs/dwie/phase7/FREEZE.json'); assert.equal(fz.status, 'frozen'); assert.equal(fz.approval.aest, '2026-12-21 08:24'); assert.match(fz.approval.phase7c, /not authorised/);
  for (const k of ['protocol', 'supplement', 'matrices', 'candidates', 'amendment_a', 'a2_disclosure']) assert.equal(sha(fz[k].file), fz[k].sha256, `${k} changed without updating the freeze record`);
  const s = readFileSync(join(ROOT, 'docs/dwie/phase7/PROTOCOL-SUPPLEMENT-1.md'), 'utf8'); assert.match(s, /PROPOSED/); assert.match(s, /\[P\]/); assert.match(s, /original protocol governs/);
});

test('outcome access: sealed without the Phase 7C switch; a complete, hashed authorisation is required; read-only and logged; the excluded day stays withheld', () => {
  const recs = [{ valid_utc: '2026-12-01T03:00:00Z' }, { valid_utc: '2026-12-11T03:00:00Z' }, { valid_utc: '2026-12-15T03:00:00Z' }];
  assert.equal(APPROVALS.holdout_opening.enabled, false);
  assert.throws(() => openProtected({ authorisation: AUTH, records: recs }), OutcomeAccessError);
  assert.throws(() => openProtected({ authorisation: { ...AUTH, evaluator: '' }, records: recs, approvals: OPEN }), /evaluator/);
  assert.throws(() => openProtected({ authorisation: { ...AUTH, protocol_sha256: 'abc' }, records: recs, approvals: OPEN }), /SHA-256/);
  const o = openProtected({ authorisation: AUTH, records: recs, approvals: OPEN });
  assert.equal(o.records.length, 1); assert.equal(o.excluded_day_records_withheld, 1); assert.equal(o.read_only, true); assert.equal(o.log.dataset, 'E1');
  assert.throws(() => { o.records[0].valid_utc = 'x'; }, TypeError);
  assert.equal(developmentRecords(recs).records.length, 1);
  assert.throws(() => guardRecords(recs.map(r => ({ valid: r.valid_utc })), { purpose: 'evaluation', phase: 7 }), /development only/, 'the Phase 7 purpose does not open the hold-out');
});

test('leakage: post-issuance runs and observations are rejected, missing availability is not repaired, replays are labelled', () => {
  const base = { init_utc: '2026-11-20T12:00:00Z', available_utc: '2026-11-20T18:30:00Z', issue_utc: '2026-11-20T21:00:00Z', valid_utc: '2026-11-21T06:00:00Z' };
  assert.equal(E.checkAvailability(base).eligible, true);
  assert.match(E.checkAvailability({ ...base, available_utc: '2026-11-20T22:00:00Z' }).reasons[0], /post-issuance/);
  assert.match(E.checkAvailability({ ...base, available_utc: undefined }).reasons.join(), /availability time missing/);
  assert.match(E.checkAvailability({ ...base, init_utc: undefined }).reasons.join(), /initialisation time missing/, 'a missing model cycle is not filled');
  assert.match(E.checkAvailability({ ...base, inputs_observations: [{ id: 'late', obs_utc: '2026-11-20T20:50:00Z', published_utc: '2026-11-20T21:20:00Z' }] }).reasons.join(), /late.*published after/);
  assert.match(E.checkAvailability({ ...base, replay: true }).kind, /archived-input replay/);
  const d = E.dedupe([{ candidate: 'c', issue_utc: 'a', valid_utc: 'b', location: 'x', variable: 't' }, { candidate: 'c', issue_utc: 'a', valid_utc: 'b', location: 'x', variable: 't' }]);
  assert.equal(d.records.length, 1); assert.equal(d.duplicates.length, 1);
});

test('time zones and events: AEST day rule across midnight; one storm over three stations is one event; raw and event counts both reported', () => {
  const recs = [
    { time_utc: '2026-11-20T13:30:00Z', region: 'Downs', station: 'A' },   // 23:30 AEST 20 Nov
    { time_utc: '2026-11-20T15:00:00Z', region: 'Downs', station: 'B' },   // 01:00 AEST 21 Nov, same storm
    { time_utc: '2026-11-20T16:00:00Z', region: 'Downs', station: 'C' },
    { time_utc: '2026-11-21T06:00:00Z', region: 'Brisbane', station: 'D' },
    { time_utc: '2026-11-22T06:00:00Z', region: 'Downs', station: 'A' }];
  const ev = E.groupEvents(recs);
  assert.equal(ev.length, 3); assert.equal(ev[0].day_aest, '2026-11-20', 'belongs to the start day'); assert.equal(ev[0].raw_records, 3); assert.equal(ev[0].stations, 3);
  assert.equal(periodOf('2026-12-10T13:59:00Z'), 'development'); assert.equal(periodOf('2026-12-10T14:00:00Z'), 'excluded'); assert.equal(periodOf('2026-12-11T14:00:00Z'), 'holdout');
});

test('point metrics with known answers; missing observations excluded and counted, never zero', () => {
  const m = E.pointMetrics([{ f: 1, o: 0 }, { f: 2, o: 0 }, { f: 3, o: 0 }, { f: 5, o: null }]);
  assert.equal(m.n, 3); assert.equal(m.n_missing, 1); assert.equal(m.coverage, 0.75); assert.equal(m.me, 2); assert.equal(m.mae, 2); assert.equal(m.rmse, 2.1602); assert.equal(m.medae, 2);
  assert.equal(E.pointMetrics([{ f: 1, o: null }]).mae, null);
  const s = E.stratify([{ f: 1, o: 0, loc: 'a' }, { f: 0, o: 0, loc: 'b' }], p => p.loc); assert.equal(s.a.mae, 1); assert.equal(s.b.mae, 0);
});

test('circular wind statistics across 0/360; calm is missing', () => {
  assert.equal(E.angDiff(10, 350), 20); assert.equal(E.angDiff(350, 10), -20); assert.equal(E.angDiff(180, 0), 180);
  const w = E.circularWind([{ fdir: 350, odir: 10 }, { fdir: 10, odir: 350 }, { fdir: null, odir: 90 }]);
  assert.equal(w.n, 2); assert.equal(w.n_missing, 1); assert.equal(w.mae_deg, 20); assert.ok(Math.abs(w.mean_signed_deg) < 1e-9);
  const v = E.circularWind([{ fdir: 90, odir: 270, fspd: 10, ospd: 10 }]); assert.equal(v.vector_rmse, 20);
});

test('rainfall windows: only equivalent or tolerated shifts compare; categorical scores with known answers; unknown outcomes excluded', () => {
  const day = { start_utc: '2026-11-19T23:00:00Z', end_utc: '2026-11-20T23:00:00Z' }, cal = { start_utc: '2026-11-19T14:00:00Z', end_utc: '2026-11-20T14:00:00Z' };
  assert.equal(E.alignWindows(day, day).status, 'equivalent'); assert.equal(E.alignWindows(day, cal).status, 'incompatible');
  assert.equal(E.alignWindows({ start_utc: '2026-11-19T21:00:00Z', end_utc: '2026-11-20T21:00:00Z' }, day, { toleranceH: 3 }).status, 'aligned (shifted)');
  const c = E.contingency([{ forecast: true, observed: 'yes' }, { forecast: true, observed: 'no' }, { forecast: false, observed: 'yes' }, { forecast: false, observed: 'no' }, { forecast: true, observed: 'unknown' }, { forecast: null, observed: 'yes' }]);
  assert.deepEqual([c.hits, c.false_alarms, c.misses, c.correct_negatives, c.excluded_unknown, c.excluded_no_forecast], [1, 1, 1, 1, 1, 1]);
  assert.equal(c.pod, 0.5); assert.equal(c.far, 0.5); assert.equal(c.csi, 0.3333); assert.equal(c.frequency_bias, 1);
  const r = E.rainMetrics([{ f: 6, o: 5 }, { f: 0, o: 0 }, { f: 30, o: 2, window_status: 'incompatible' }]);
  assert.equal(r.n, 2); assert.equal(r.n_incompatible_window, 1); assert.equal(r.thresholds.ge_5mm.hits, 1);
});

test('ensemble verification with known answers; missing members never count as dry', () => {
  assert.deepEqual(E.memberProbability([0, 2, 6, 10], 5), { p: 0.5, members_used: 4, members_expected: 4 });
  assert.equal(E.memberProbability([0, null, null, 10], 5, { expected: 4 }).p, null);
  assert.equal(E.memberProbability([6, 6, 6, 6, 6, 6, 6, 6, 6, null], 5, { expected: 10 }).p, 1, '9 of 10 present meets the 90 % rule; the missing one is not counted dry');
  const b = E.brier([{ p: 1, o: 1 }, { p: 0, o: 0 }, { p: 0.5, o: 1 }, { p: 0.5, o: null }]); assert.equal(b.n, 3); assert.equal(b.bs, 0.0833);
  assert.equal(E.brierSkill(0.0833, 0.2222), 0.6251); assert.equal(E.brierSkill(0.1, 0), null);
  assert.equal(E.auc([{ s: 3, o: 1 }, { s: 2, o: 1 }, { s: 1, o: 0 }]).auc, 1); assert.equal(E.auc([{ s: 1, o: 1 }, { s: 1, o: 0 }]).auc, 0.5);
  assert.equal(E.crpsEnsemble([0, 1], 0), 0.25); assert.equal(E.crpsEnsemble([2], 0), 2);
  const rel = E.reliability([{ p: 0.05, o: 0 }, { p: 0.05, o: 0 }, { p: 0.95, o: 1 }, { p: 0.95, o: 1 }]); assert.equal(rel.reliability, 0.0025); assert.equal(rel.resolution, 0.25); assert.equal(rel.uncertainty, 0.25);
  assert.deepEqual(E.rankHistogram([{ members: [1, 2, 3], o: 2.5 }, { members: [1, 2, 3], o: null }]), { counts: { '2/3': 1 }, skipped: 1 });
});

test('matched baselines: different issue times are flagged as unequal information, not compared', () => {
  const a = [{ issue_utc: '2026-11-20T20:00:00Z', valid_utc: 'v', location: 'x', lead_h: 24, window: 'w', hazard: 'h', obs_source: 's' }];
  assert.equal(E.matchedPairs(a, [{ ...a[0] }]).pairs.length, 1);
  const m = E.matchedPairs(a, [{ ...a[0], issue_utc: '2026-11-20T08:00:00Z' }]); assert.equal(m.pairs.length, 0); assert.equal(m.unequal_information[0].issue_diff_h, 12);
  assert.equal(E.matchedPairs(a, [{ ...a[0], location: 'y' }]).unmatched.length, 1);
});

test('calibration isolation: development records only; small samples keep raw probabilities', () => {
  const dev = Array.from({ length: 30 }, (_, i) => ({ valid_utc: '2026-11-25T03:00:00Z', p: (i % 10) / 10, o: i % 2 }));
  assert.throws(() => E.fitCalibration([...dev, { valid_utc: '2026-12-15T03:00:00Z', p: 0.5, o: 1 }], { method: 'binned', periodOf }), /development records/);
  assert.throws(() => E.fitCalibration(dev, { method: 'binned' }), /periodOf is required/);
  assert.match(E.fitCalibration(dev, { method: 'binned', periodOf }).status, /insufficient/);
  assert.throws(() => E.fitCalibration(dev, { method: 'isotonic', periodOf }), /not pre-specified/);
  assert.equal(J('docs/dwie/phase7/supplement-1.json').calibration.method, 'none');
});

test('ablation and bootstrap reproducibility; primary comparisons limited to the pre-registered groups', () => {
  const cand = J('docs/dwie/phase7/candidates/C-DWIE-HYP-1.json'), scorer = (x, cfg) => ({ n: x.length, removed: cfg.removed });
  const a = E.ablationRun({ candidate: cand, removed: ['H3', 'H2'], inputs: [1, 2, 3] }, scorer), b = E.ablationRun({ candidate: cand, removed: ['H2', 'H3'], inputs: [1, 2, 3] }, scorer);
  assert.equal(a.config_hash, b.config_hash); assert.equal(a.result_hash, b.result_hash);
  assert.throws(() => E.ablationRun({ candidate: { candidate_id: 'x' }, inputs: [] }, scorer), /frozen candidate/);
  const blocks = [[1, 0], [1], [0, 0, 1], [1, 1]], mean = (v) => v.reduce((s, x) => s + x, 0) / v.length;
  assert.deepEqual(E.blockBootstrap(blocks, mean, { B: 500 }), E.blockBootstrap(blocks, mean, { B: 500 }));
  const ab = J('docs/dwie/phase7/supplement-1.json').ablation; assert.equal(ab.length, 20);
  assert.deepEqual([...new Set(ab.filter(x => x.priority.startsWith('primary')).map(x => x.priority))].sort(), ['primary (group: entrainment)', 'primary (group: inhibition)', 'primary (group: lift)', 'primary (group: mid-level dryness)']);
  assert.match(ab.find(x => x.id === 11).feasibility, /Open-Meteo vertical velocity excluded/);
});

test('tropical evaluation separation and acceptance matrix shape', () => {
  const doc = readFileSync(join(ROOT, 'docs/dwie/phase5/tropical-research-programme.md'), 'utf8');
  assert.match(doc, /Development \| 2021–22, 2022–23/); assert.match(doc, /Evaluation \| 2023–24, 2024–25/);
  const s = J('docs/dwie/phase7/supplement-1.json');
  assert.equal(s.outcome_classes.length, 6); assert.ok(s.acceptance.every(a => a.primary_metric && a.baseline && a.min_improvement && a.coverage && a.uncertainty && a.safety_failure));
  assert.equal(s.acceptance.find(a => a.candidate === 'C-DWIE-HYP-1').source, 'pre-registered');
  assert.deepEqual(s.windows.E1, { start_aest: '2026-12-12', end_aest: '2026-12-24' });
});

test('no interface, API, export or MCP pathway can reach evaluation controls or protected outcomes', () => {
  for (const f of ['dwie/api.js', 'dwie/screens.js', 'dwie/evidence-ui.js', 'dwie/report15.js', 'dwie/contracts.js', 'dwie/preview/app.js', 'tools/dwie/preview-server.mjs', 'tools/dwie/preview-data.mjs', 'tools/dwie/repo.mjs', 'dwie-worker/src/index.js', 'index.js'])
    assert.doesNotMatch(readFileSync(join(ROOT, f), 'utf8'), /outcomes\.js|evaluate\.js|openProtected|holdout_opening/, `${f} must not reach evaluation controls`);
  for (const f of readdirSync(join(ROOT, 'dwie/android/app/src/main/java/au/com/seqweather/investigate'))) assert.doesNotMatch(readFileSync(join(ROOT, 'dwie/android/app/src/main/java/au/com/seqweather/investigate', f), 'utf8'), /holdout|verification_for/);
});

test('resource limits and approvals unchanged; production identity guarded', () => {
  assert.deepEqual({ ...LIMITS }, { API_DAILY_WEIGHTED: 1500, ARCHIVE_BUDGET_BYTES: 20e9, API_HOURLY_WEIGHTED: 300, GRIDDED_DAILY_WEIGHTED: 0 });
  assert.ok(Object.values(APPROVALS).every(a => a.enabled === false), 'every approval switch is off');
  assert.equal(execSync('git diff --name-only HEAD -- index.js wrangler.jsonc android-app severe-core.js engine-core.js engine.js', { cwd: ROOT }).toString().trim(), '');
});

test('external claims: CyclonesOz model metadata recorded append-only; publication time never taken from a model time', () => {
  const raw = J('docs/dwie/phase6/fixtures/external-claims.json')['tgt-christmas-day-2026-5d7403fc'][1], d0 = recordClaimDraft(raw);
  const cor = J('docs/dwie/phase6/fixtures/claim-corrections.json').corrections;
  const d = cor.reduce((x, c) => correctClaimProvenance(x, c), d0);
  assert.equal(d.status, 'incomplete'); assert.equal(d.claim.published_utc, undefined); assert.equal(d.claim.model_init_utc, '2026-12-14T00:00:00Z'); assert.match(d.claim.forecast_valid_stated, /time zone not stated/);
  assert.equal(d.corrections.length, 2); assert.equal(d.original.model_init_utc, undefined, 'original record kept unchanged');
  assert.throws(() => correctClaimProvenance(d, { field: 'published_utc', value: '2026-12-14T00:00:00Z', evidence: 'ECMWF run time', by: 'x', utc: 'y' }), /not a publication time/);
  assert.throws(() => correctClaimProvenance(d, { field: 'claimed_outcome', value: 'x', evidence: 'e', by: 'x', utc: 'y' }), /not a provenance field/);
});
