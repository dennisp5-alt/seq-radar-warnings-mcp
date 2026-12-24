// P1 low-cost programme: daily target definition (same configuration and cost as approved), P1 cohort, task days.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { p1Target, p1Tasks } from '../tools/dwie/p1-target.mjs';
import { targetCost } from '../dwie/targets.js';

test('P1 target: the four days after the issue day, Christmas configuration, P1 cohort, approved costs', () => {
  const { target, cohort, tasks } = p1Target('2026-12-25', '2026-12-25T00:00:00Z');
  assert.deepEqual(target.days_aest, ['2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29']);
  assert.equal(target.fetch.start_date, '2026-12-25'); assert.equal(cohort, 'P1');
  const xmas = JSON.parse(readFileSync(new URL('../docs/dwie/targets/tgt-christmas-day-2026-5d7403fc.json', import.meta.url)));
  assert.deepEqual(target.places.map(p => [p.id, p.lat, p.lon]), xmas.places.map(p => [p.id, p.lat, p.lon]));
  assert.deepEqual(target.hazards, xmas.hazards); assert.equal(target.offshore, true);
  assert.equal(Math.round(targetCost(target, 'det').total), 24); assert.equal(Math.round(targetCost(target, 'ens1').total), 206);
  assert.deepEqual(tasks, ['target_det'], '25 Dec 2026 is a Friday: deterministic only');
});

test('P1 task days are fixed by the calendar: ensemble set 1 on Mondays and Thursdays only', () => {
  assert.deepEqual(p1Tasks('2026-12-28'), ['target_det', 'target_ens1']);   // Monday
  assert.deepEqual(p1Tasks('2026-12-31'), ['target_det', 'target_ens1']);   // Thursday
  for (const d of ['2026-12-26', '2026-12-27', '2026-12-29', '2026-12-30', '2027-01-01']) assert.deepEqual(p1Tasks(d), ['target_det']);
  assert.throws(() => p1Target('2026-12-24'), /P1 starts/);
});
