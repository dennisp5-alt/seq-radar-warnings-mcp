// P1 low-cost programme (owner approval 19 Dec 2026 13:00 AEST): the saved target for one issue day. Pure: no request,
// no schedule. Same configuration as the Christmas target the programme was costed on (2 registry places, offshore
// points, same hazards, 4-day window), so the measured weights apply (target_det 24, target_ens1 206).
// The window is the four AEST days after the issue day; days are fixed by the calendar, never by forecast signal.
// usage: node tools/dwie/p1-target.mjs YYYY-MM-DD   (issue day, AEST) -> writes docs/dwie/targets/<id>.json, prints a summary
import { writeFileSync, existsSync } from 'node:fs';
import { defineTarget, targetCost } from '../../dwie/targets.js';
import { cohortOf } from '../../dwie/prospective.js';

export const P1_TASKS = Object.freeze({ daily: ['target_det'], mon_thu: ['target_ens1'] });
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const weekdayAest = (d) => new Date(d + 'T12:00:00Z').getUTCDay();   // 0 Sunday .. 6 Saturday
export function p1Tasks(issueDay) { const w = weekdayAest(issueDay); return [...P1_TASKS.daily, ...(w === 1 || w === 4 ? P1_TASKS.mon_thu : [])]; }

export function p1Target(issueDay, created_utc) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(issueDay)) throw new Error('issue day YYYY-MM-DD (AEST) required');
  if (issueDay < '2026-12-25') throw new Error('P1 starts on 25 Dec 2026 (AEST)');
  const days = [1, 2, 3, 4].map(n => addDays(issueDay, n));
  const { target, problems } = defineTarget({ name: `P1 ${issueDay}`, places: ['mooloolah_valley', 'toowoomba'], days_aest: days, focus_day: days[0],
    hazards: ['general', 'heat', 'heavy_rain', 'thunderstorms', 'tropical'], offshore: true, created_utc });
  if (problems.length) throw new Error(problems.join('; '));
  // Cohort from issue and target dates only (never outcomes); the 00 UTC cycle is issued at 10:00 AEST on the issue day.
  const cohort = cohortOf({ issue_utc: `${issueDay}T00:00:00Z`, target_aest: days[0], frozen_utc: `${issueDay}T00:00:00Z` });
  return { target, cohort, tasks: p1Tasks(issueDay) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const issue = process.argv[2];
  const { target, cohort, tasks } = p1Target(issue, new Date().toISOString().slice(0, 19) + 'Z');
  const path = `docs/dwie/targets/${target.id}.json`;
  if (existsSync(path)) throw new Error(`${path} already exists (targets are saved once)`);
  writeFileSync(path, JSON.stringify(target, null, 1));
  console.log(JSON.stringify({ path, id: target.id, days_aest: target.days_aest, cohort, tasks, cost: Object.fromEntries(tasks.map(t => [t, targetCost(target, t.replace(/^target_/, '')).total])) }, null, 1));
}
