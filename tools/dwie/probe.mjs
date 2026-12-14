// DWIE Phase 1 live check (manual, owner-approved 14 Dec 2026): one guarded point fetch from each of the four new
// adapters and a limited WeatherNext 2 capability check. Model data only. Production counters are read from the
// Worker's public, read-only /api/usage route; DWIE stops if production's 429s or failures rise.
import { writeFileSync, mkdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { BudgetGuard, dayAest } from '../../dwie/budget.js';
import { fetchSource, PLACES } from '../../dwie/adapters.js';
import { ENABLED_FOR_FETCH, source } from '../../dwie/registry.js';

const USAGE = 'https://seq-radar-warnings-mcp.dennisp5.workers.dev/api/usage?days=1';
async function productionUsage() {
  const j = await (await fetch(USAGE)).json();
  const d = (j.days || []).find(x => x.day_aest === dayAest(Date.now())) || { weighted: 0, http_429: 0, tags: {} };
  return { weighted: d.weighted, http_429: d.http_429, errors: Object.values(d.tags || {}).reduce((n, t) => n + (t.errors || 0), 0) };
}

const guard = new BudgetGuard({ productionUsage });
const start = await guard.start();
const out = { started_utc: new Date().toISOString(), production_at_start: guard.baseline, guard_start: start, sources: {} };
const rows = [];
if (start.ok) {
  for (const id of ENABLED_FOR_FETCH) {
    const r = await fetchSource(id, { places: Object.keys(PLACES), guard, forecastDays: 3 });
    out.sources[id] = summarise(r); if (r.rows) rows.push(...r.rows);
  }
  const wnVars = ['temperature_2m', 'dew_point_2m', 'relative_humidity_2m', 'pressure_msl', 'precipitation', 'wind_speed_10m', 'cape', 'temperature_500hPa', 'relative_humidity_500hPa', 'geopotential_height_500hPa'];
  const wn = await fetchSource('google_weathernext2_ensemble', { places: ['toowoomba'], guard, forecastDays: 2, variables: wnVars, allowResearch: true });
  out.sources.google_weathernext2_ensemble = summarise(wn, true);
}
out.production_at_end = await productionUsage();
out.dwie_used = guard.used; out.suspended = guard.suspended;
mkdirSync('docs/dwie/probe', { recursive: true });
const tag = new Date().toISOString().slice(0, 13).replace(/[-:T]/g, '');
writeFileSync(`docs/dwie/probe/probe-${tag}.json`, JSON.stringify(out, null, 1));
writeFileSync(`docs/dwie/probe/points-${tag}.json.gz`, gzipSync(JSON.stringify(rows)));
console.log(JSON.stringify(out, null, 1));

function summarise(r, members = false) {
  if (!r.rows) return r;
  const s = source(r.source);
  const vars = {};
  for (const x of r.rows) {
    const k = x.level === 'surface' ? x.variable : `${x.variable}@${x.level}`;
    const v = (vars[k] ??= { n: 0, min: Infinity, max: -Infinity, members: new Set() });
    v.n++; v.min = Math.min(v.min, x.value); v.max = Math.max(v.max, x.value); v.members.add(x.member);
  }
  for (const v of Object.values(vars)) { v.members = v.members.size; v.min = Math.round(v.min * 10) / 10; v.max = Math.round(v.max * 10) / 10; }
  const steps = [...new Set(r.rows.map(x => x.valid_utc))].sort();
  return { status: r.status, model: s.model, init_utc: r.init_utc, available_utc: r.available_utc, retrieved_utc: r.retrievedUtc,
    delay_h: r.init_utc && r.available_utc ? Math.round((Date.parse(r.available_utc) - Date.parse(r.init_utc)) / 36e5 * 10) / 10 : null,
    weighted_budgeted: r.weighted, rows: r.rows.length, valid_steps: steps.length, first_valid: steps[0], last_valid: steps.at(-1),
    empty_variables: r.empty_variables, variables: vars, ...(members ? { members_seen: Math.max(...Object.values(vars).map(v => v.members)) } : {}) };
}
