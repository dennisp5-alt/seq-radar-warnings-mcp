// DWIE live checks (Phase 2, manual dispatch only). Every Open-Meteo request is reserved against today's aggregate
// experimental ledger before it is sent. Outputs: model data and summaries (docs/dwie/live/); raw BOM observation
// values are NOT written (only freshness, coverage and QC counts).
import { writeFileSync, mkdirSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { BudgetGuard, dayAest } from '../../dwie/budget.js';
import { weightOfUrl, PLACES } from '../../dwie/adapters.js';
import { source } from '../../dwie/registry.js';
import { profileDiagnostics, nativeFlags } from '../../dwie/diagnostics.js';
import { atmosDiagnostics } from '../../dwie/atmos.js';
import { readStation, STATIONS, ObservationCache } from '../../dwie/observations.js';
import { ENSEMBLES, RESEARCH_ENSEMBLES, parseMembers, stepStats, rainDays, temperatureRanges, clusterMembers, timingSpread, familyAgreement, cycleChange, accumulate, calendarDayAest, bomDayEnding, extremes } from '../../dwie/ensembles.js';
import { createHash } from 'node:crypto';
import { Ledger, AccountingError, LIMITS as LEDGER_LIMITS } from '../../dwie/ledger.js';
import { smokeTestPlan, smokeScopeProblems, priorSmokeUse } from '../../dwie/gridmask.js';
import { GitHubStore } from './gh-store.mjs';

const task = process.argv[2];
// Phase 5: saved target-date investigations. DWIE_TARGET points at a saved target (docs/dwie/targets/<id>.json); without
// it the target tasks refuse, and the Christmas tasks keep their original fixed definition for reproducibility.
import { targetCost, assertFetchable } from '../../dwie/targets.js';
if (process.env.DWIE_TARGET && !/^docs\/dwie\/targets\/tgt-[a-z0-9-]+\.json$/.test(process.env.DWIE_TARGET)) { console.error('DWIE_TARGET must be a saved target under docs/dwie/targets/ (refused)'); process.exit(1); }
const TGT = process.env.DWIE_TARGET ? JSON.parse(readFileSync(process.env.DWIE_TARGET, 'utf8')) : null;
const TARGET_TASK = { target_det: 'det', target_ens1: 'ens1', target_ens2: 'ens2' }[task] ?? null;
if (TARGET_TASK && !TGT) { console.error('target task without DWIE_TARGET: refused (no request sent)'); process.exit(1); }
if (TARGET_TASK) { try { assertFetchable(TGT, TARGET_TASK); } catch (e) { console.error(`${e.message}: refused (no request sent)`); process.exit(1); } }   // Phase 6: far-future targets save but do not fetch
const ENV = process.env.DWIE_ENV || 'local';
const USAGE = 'https://seq-radar-warnings-mcp.dennisp5.workers.dev/api/usage?days=1';
const OUT = 'docs/dwie/live';
const tag = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
mkdirSync(OUT, { recursive: true });

async function productionUsage() {
  const j = await (await fetch(USAGE)).json();
  const d = (j.days || []).find(x => x.day_aest === dayAest(Date.now()));
  if (!d) return null;   // no record for today: usage unknown, so the guard defers (Phase 4)
  return { weighted: d.weighted, http_429: d.http_429, errors: Object.values(d.tags || {}).reduce((n, t) => n + (t.errors || 0), 0) };
}

// Phase 3 accounting: reserve this run's maximum Open-Meteo spend in the durable ledger BEFORE any request (fail
// closed); the guard then enforces production priority, the 429 policy and the hourly limit within that reservation.
const ESTIMATE = { gridded_smoke: 110, grid_audit: 12, profiles: 90, ensembles: 170, ensembles2: 155, christmas: 40, christmas_ens1: 210, christmas_ens2: 295, 'profiles+ensembles': 260, profiles4: 70, sounding_pilot: 130 };   // sounding_pilot: 16 probes x 1 + up to 16 profiles x 6.5 = 120   // profiles4: 4 × weightOfUrl (2 places × 84 vars / 10) = 67.2
if (TARGET_TASK) ESTIMATE[task] = targetCost(TGT, TARGET_TASK).reserve;   // computed from the exact URLs before any request
const RUN_ID = `${ENV}:${task}:${process.env.GITHUB_RUN_ATTEMPT || '1'}`;
const needsApi = (ESTIMATE[task] || 0) > 0;
let ledger = null, reservation = null, guardLedger;
const today = dayAest(Date.now());
// Phase 7B: the one-use gridded smoke test. Fail closed before any reservation or request unless the approval is on,
// gridded_pilot stays off, the exact request matches the approved manifest and no smoke-test use exists in the ledger.
let SMOKE = null;
if (task === 'gridded_smoke') {
  try {
    const auth = JSON.parse(readFileSync('docs/dwie/phase7b/smoke-authorisation.json', 'utf8'));
    const plan = smokeTestPlan(), urlSha256 = createHash('sha256').update(plan.url).digest('hex');
    const problems = smokeScopeProblems(plan, auth, { urlSha256 });
    if (problems.length) throw new Error(`authorisation check failed: ${problems.join('; ')}`);
    SMOKE = { plan, urlSha256, scope: auth.scope, auth_id: auth.id };
  } catch (e) { console.error(`SMOKE TEST REFUSED (fail closed, nothing reserved or sent): ${e.message}`); process.exit(1); }
}
if (needsApi) {
  try {
    ledger = new Ledger(new GitHubStore());
    if (SMOKE) {
      const prior = priorSmokeUse(await ledger.snapshot(), SMOKE.scope.run_purpose);
      if (prior.length) throw new AccountingError(`the single-use smoke-test approval is already used: ${JSON.stringify(prior)}`);
    }
    reservation = SMOKE
      ? await ledger.reserve({ run_id: RUN_ID, kind: 'api', pool: 'gridded', amount: SMOKE.scope.reserve, env: ENV, purpose: SMOKE.scope.run_purpose,
          limits: { ...LEDGER_LIMITS, GRIDDED_DAILY_WEIGHTED: SMOKE.scope.reserve } })   // for this one reservation only; the constant stays 0
      : await ledger.reserve({ run_id: RUN_ID, kind: 'api', amount: ESTIMATE[task], env: ENV, purpose: `live check ${task}` });
    const doc = await ledger.snapshot();
    const day = doc.api.days[today] || {};
    const others = Ledger.apiUse(doc, today) - reservation.amount;
    guardLedger = { day_aest: today, used: { points: others, trigger: 0, triggerChecks: 0, gridded: 0 }, runs: [], observations: day.observations || [], cooldown_until: day.cooldown_until || null };
  } catch (e) { console.error(`ACCOUNTING FAILURE (fail closed, no request sent): ${e.message}`); process.exit(1); }
}
const guard = new BudgetGuard({ productionUsage, ledger: guardLedger, env: ENV,
  limits: needsApi ? { DWIE_DAILY_WEIGHTED: Math.min(1500, guardLedger.used.points + reservation.amount) } : {} });
const firstObs = guard.ledger.observations.length;
const started = needsApi ? await guard.start() : { ok: true, note: 'no Open-Meteo requests in this task' };
const REQS = [];
const result = { task, env: ENV, target: TGT ? { id: TGT.id, name: TGT.name, file: process.env.DWIE_TARGET } : null, note: process.env.DWIE_NOTE || '', started_utc: new Date().toISOString(), guard_start: started, items: {} };

async function om(url, weighted) {
  const r = await guard.reserve(weighted, 'points');
  if (!r.ok) return { status: 'suspended', reason: r.reason };
  let status = 0, json = null;
  let reason = null;
  try { const res = await fetch(url); status = res.status; if (status === 200) json = await res.json(); else { try { reason = (await res.json()).reason ?? null; } catch { reason = null; } } }
  catch (e) { status = 0; }
  const s = guard.settle(r.token, { status });
  REQS.push({ id: `${RUN_ID}:${REQS.length + 1}`, url_sha256: createHash('sha256').update(url).digest('hex').slice(0, 16), weighted, status });
  return { status, json, reason, guard: s };
}
const meta = async (s) => { try { const r = await fetch(`https://${s.api === 'ensemble' ? 'ensemble-' : ''}api.open-meteo.com/data/${s.meta}/static/meta.json`); return r.status === 200 ? await r.json() : null; } catch { return null; } };
const iso = (sec) => (Number.isFinite(sec) ? new Date(sec * 1000).toISOString().slice(0, 16) + 'Z' : null);

// ------------------------------------------------------------------ AI-model (and comparison) profiles
const LEVELS = [1000, 925, 850, 700, 600, 500, 400, 300, 250, 200];
const SURF = ['temperature_2m', 'dew_point_2m', 'relative_humidity_2m', 'surface_pressure', 'pressure_msl', 'wind_speed_10m', 'wind_direction_10m', 'precipitation', 'cape'];
const LV = LEVELS.flatMap(p => ['temperature', 'dew_point', 'relative_humidity', 'geopotential_height', 'wind_speed', 'wind_direction'].map(v => `${v}_${p}hPa`));
async function profiles() {
  const models = [['ecmwf_aifs025_single', 'ecmwf_aifs025_single'], ['ncep_aigfs025', 'ncep_aigfs025'], ['ecmwf_ifs025', 'ecmwf_ifs025'], ['gfs_seamless', 'gfs_global']];
  const places = ['toowoomba', 'gatton', 'mooloolah_valley'];
  const raw = {};
  for (const [id, model] of models) {
    const s = id.startsWith('ecmwf_ifs') ? { api: 'forecast', meta: 'ecmwf_ifs025' } : id === 'gfs_seamless' ? { api: 'forecast', meta: 'ncep_gfs025' } : source(id);
    const q = new URLSearchParams({ latitude: places.map(p => PLACES[p][0]).join(','), longitude: places.map(p => PLACES[p][1]).join(','), hourly: [...SURF, ...LV].join(','),
      models: model, forecast_days: '3', timezone: 'GMT', temporal_resolution: 'native' });
    const url = `https://api.open-meteo.com/v1/forecast?${q}`;
    const m0 = await meta(s);
    const res = await om(url, weightOfUrl(url));
    const m1 = await meta(s);
    if (res.status !== 200) { result.items[id] = { status: res.status, reason: res.reason }; continue; }
    const blocks = Array.isArray(res.json) ? res.json : [res.json];
    const stepH = m0?.temporal_resolution_seconds ? m0.temporal_resolution_seconds / 3600 : null;
    const init = iso(m0?.last_run_initialisation_time), init1 = iso(m1?.last_run_initialisation_time);
    const per = {};
    blocks.forEach((b, k) => {
      const place = places[k], h = b.hourly, times = h.time.map(t => t + 'Z');
      const steps = times.map((t, i) => ({ t, i })).filter(x => (Date.parse(x.t) - Date.now()) < 54 * 3600e3);
      const flags = nativeFlags(times, stepH || 1);
      const empties = [...SURF, ...LV].filter(v => !(h[v] || []).some(x => x !== null));
      per[place] = { elevation_m: b.elevation, latitude: b.latitude, longitude: b.longitude, step_hours_returned: times.length > 1 ? (Date.parse(times[1]) - Date.parse(times[0])) / 3600e3 : null,
        empty_variables: empties, steps: steps.map(({ t, i }) => profileDiagnostics(h, i, { elevation: b.elevation, levels: LEVELS, category: 'model', source: id, valid_utc: t, native: flags[i] })) };
      raw[`${id}|${place}`] = { times, hourly: h, elevation: b.elevation };
    });
    result.items[id] = { status: 'ok', model, init_utc: init === init1 ? init : null, run_changed_during_fetch: init !== init1, available_utc: iso(m0?.last_run_availability_time),
      native_step_hours: stepH, weighted: weightOfUrl(url), places: per };
  }
  writeFileSync(`${OUT}/profiles-raw-${tag}.json.gz`, gzipSync(JSON.stringify(raw)));
}

// ------------------------------------------------------------------ 1 Jan 2027 expansion: production-model profiles
// The four production models, each in its OWN request (one model, one run, one product per profile), at 1000–200 hPa
// including vertical velocity, plus boundary-layer height. Records, per model, which variables at which levels came back
// (stage B: no assumed parity), its run identity and native step, then stage D–F diagnostics per valid time.
const P4_MODELS = [['ecmwf_ifs025', 'ecmwf_ifs025', 'ecmwf_ifs025'], ['ncep_gfs_seamless', 'gfs_seamless', 'ncep_gfs025'],
  ['dwd_icon_global', 'icon_global', 'dwd_icon'], ['ukmo_global_deterministic_10km', 'ukmo_global_deterministic_10km', 'ukmo_global_deterministic_10km']];
const P4_SURF = [...SURF, 'boundary_layer_height', 'convective_inhibition', 'lifted_index', 'freezing_level_height', 'total_column_integrated_water_vapour'];
const P4_VARS = ['temperature', 'dew_point', 'relative_humidity', 'geopotential_height', 'wind_speed', 'wind_direction', 'vertical_velocity'];
const P4_LV = LEVELS.flatMap(p => P4_VARS.map(v => `${v}_${p}hPa`));
const P4_PLACES = ['toowoomba', 'mooloolah_valley'];
async function profiles4() {
  const raw = {};
  for (const [id, model, metaName] of P4_MODELS) {
    const s = { api: 'forecast', meta: metaName };
    const q = new URLSearchParams({ latitude: P4_PLACES.map(p => PLACES[p][0]).join(','), longitude: P4_PLACES.map(p => PLACES[p][1]).join(','), hourly: [...P4_SURF, ...P4_LV].join(','),
      models: model, forecast_days: '3', timezone: 'GMT', temporal_resolution: 'native' });   // no past_days: Open-Meteo fills past days from earlier runs, which would mix runs
    const url = `https://api.open-meteo.com/v1/forecast?${q}`;
    const m0 = await meta(s), res = await om(url, weightOfUrl(url)), m1 = await meta(s);
    if (res.status !== 200) { result.items[id] = { status: res.status, reason: res.reason, weighted: weightOfUrl(url) }; continue; }
    const blocks = Array.isArray(res.json) ? res.json : [res.json];
    const stepH = m0?.temporal_resolution_seconds ? m0.temporal_resolution_seconds / 3600 : null;
    const init = iso(m0?.last_run_initialisation_time), init1 = iso(m1?.last_run_initialisation_time);
    const per = {};
    blocks.forEach((b, k) => {
      const place = P4_PLACES[k], h = b.hourly, times = h.time.map(t => t + 'Z');
      const flags = nativeFlags(times, stepH || 1);
      const has = (v) => (h[v] || []).some(x => x !== null);
      const matrix = Object.fromEntries(P4_VARS.map(v => [v, LEVELS.filter(p => has(`${v}_${p}hPa`))]));
      const steps = times.map((t, i) => ({ t, i })).filter(x => (Date.parse(x.t) - Date.now()) < 54 * 3600e3 && flags[x.i]);
      per[place] = { elevation_m: b.elevation, grid_latitude: b.latitude, grid_longitude: b.longitude,
        step_hours_returned: times.length > 1 ? (Date.parse(times[1]) - Date.parse(times[0])) / 3600e3 : null,
        surface_supplied: P4_SURF.filter(has), surface_missing: P4_SURF.filter(v => !has(v)), levels_supplied: matrix,
        steps: steps.map(({ t, i }) => ({ valid_utc: t, native: flags[i],
          base: profileDiagnostics(h, i, { elevation: b.elevation, levels: LEVELS, category: 'model', source: id, valid_utc: t, native: flags[i] }),
          atmos: atmosDiagnostics(h, i, { elevation: b.elevation, levels: LEVELS, times: h.time, native: flags }),
          boundary_layer_height_m: h.boundary_layer_height?.[i] ?? null })) };
      raw[`${id}|${place}`] = { times, hourly: h, elevation: b.elevation, init_utc: init === init1 ? init : null };
    });
    result.items[id] = { status: 'ok', model, product: `${model} via Open-Meteo forecast API`, init_utc: init === init1 ? init : null, run_changed_during_fetch: init !== init1,
      available_utc: iso(m0?.last_run_availability_time), native_step_hours: stepH, weighted: weightOfUrl(url), places: per,
      note: 'diagnostics only at native steps; interpolated hours are not analysed' };
  }
  writeFileSync(`${OUT}/profiles4-raw-${tag}.json.gz`, gzipSync(JSON.stringify(raw)));
}

// ------------------------------------------------------------------ 1 Jan 2027: model-versus-sounding pilot
// Pre-registered (tools/dwie/sounding-pilot-select.mjs, docs/dwie/soundings/PILOT.md): two 00Z soundings per station, each
// compared with the 12Z run of the previous day (12 h lead, so the run cannot contain that sounding). Single Runs API
// gives the exact run. Availability is probed first (1 variable, 1 weighted); full profiles only for runs that exist.
const PILOT = [
  { station: 'ASM00094510', name: 'Charleville', lat: -26.4139, lon: 146.2558, valid: ['2026-12-10T00:00', '2026-11-26T00:00'] },
  { station: 'ASM00094578', name: 'Brisbane Aero', lat: -27.3917, lon: 153.1292, valid: ['2026-07-30T00:00', '2026-07-16T00:00'] },
];
const PILOT_MODELS = [['ecmwf_ifs025', 'ecmwf_ifs025'], ['ncep_gfs_seamless', 'gfs_global'], ['dwd_icon_global', 'icon_global'], ['ukmo_global_deterministic_10km', 'ukmo_global_deterministic_10km']];
const PILOT_SURF = ['temperature_2m', 'dew_point_2m', 'surface_pressure', 'wind_speed_10m', 'wind_direction_10m'];
const PILOT_LV = LEVELS.flatMap(p => ['temperature', 'dew_point', 'relative_humidity', 'geopotential_height', 'wind_speed', 'wind_direction'].map(v => `${v}_${p}hPa`));
async function soundingPilot() {
  const raw = {}; result.items.plan = { rule: 'latest two complete 00Z soundings 2026-04-03..2026-12-10, >= 14 days apart; previous-day 12Z run, 12 h lead', stations: PILOT };
  const single = (model, st, run, hourly) => `https://single-runs-api.open-meteo.com/v1/forecast?${new URLSearchParams({ latitude: String(st.lat), longitude: String(st.lon),
    hourly: hourly.join(','), models: model, run, forecast_hours: '13', forecast_days: '1', timezone: 'GMT', wind_speed_unit: 'kmh' })}`;
  for (const st of PILOT) for (const valid of st.valid) {
    const run = new Date(Date.parse(valid + 'Z') - 12 * 3600e3).toISOString().slice(0, 16);
    for (const [id, model] of PILOT_MODELS) {
      const key = `${st.station}|${valid}|${id}`, probeUrl = single(model, st, run, ['temperature_850hPa']);
      const pr = await om(probeUrl, weightOfUrl(probeUrl));
      const idx = pr.json?.hourly?.time?.indexOf(valid) ?? -1, v = idx >= 0 ? pr.json.hourly.temperature_850hPa[idx] : null;
      const item = result.items[key] = { station: st.station, valid_utc: valid + 'Z', model: id, request_model: model, run_init_utc: run + 'Z', lead_hours: 12,
        probe: { status: pr.status, reason: pr.reason ?? null, value_present: v !== null && v !== undefined, weighted: weightOfUrl(probeUrl) } };
      if (pr.status !== 200 || v === null || v === undefined) { item.status = 'run_unavailable'; continue; }
      const url = single(model, st, run, [...PILOT_SURF, ...PILOT_LV]);
      const r = await om(url, weightOfUrl(url));
      item.profile = { status: r.status, reason: r.reason ?? null, weighted: weightOfUrl(url) };
      if (r.status !== 200) { item.status = 'profile_failed'; continue; }
      item.status = 'ok'; item.grid = { latitude: r.json.latitude, longitude: r.json.longitude, elevation_m: r.json.elevation };
      raw[key] = { run_init_utc: run + 'Z', elevation: r.json.elevation, latitude: r.json.latitude, longitude: r.json.longitude, hourly: r.json.hourly };
    }
  }
  writeFileSync(`${OUT}/sounding_pilot-raw-${tag}.json.gz`, gzipSync(JSON.stringify(raw)));
}

// ------------------------------------------------------------------ ensembles
async function ensembles(ids) {
  const vars = ['temperature_2m', 'precipitation', 'pressure_msl'];
  const raw = {}, rd = {};
  for (const id of ids) {
    const s = source(id);
    const q = new URLSearchParams({ latitude: String(PLACES.toowoomba[0]), longitude: String(PLACES.toowoomba[1]), hourly: vars.join(','), models: s.model, forecast_days: '7', timezone: 'GMT', temporal_resolution: 'native' });
    const url = `https://ensemble-api.open-meteo.com/v1/ensemble?${q}`;
    const w = weightOfUrl(url) * s.members;           // conservative: as if every member counted
    const m0 = await meta(s);
    const res = await om(url, w);
    const m1 = await meta(s);
    if (res.status !== 200) { result.items[id] = { status: res.status, reason: res.reason, budgeted: w }; continue; }
    const ens = parseMembers(res.json, id);
    const stepH = m0?.temporal_resolution_seconds ? m0.temporal_resolution_seconds / 3600 : (Date.parse(ens.times[1]) - Date.parse(ens.times[0])) / 3600e3;
    const init = iso(m0?.last_run_initialisation_time);
    const days = rainDays(ens, { native: true, stepH: (Date.parse(ens.times[1]) - Date.parse(ens.times[0])) / 3600e3 });
    rd[id] = days.find(d => d.window_end_utc.slice(0, 10) === new Date(Date.now() + 86400e3 * 2).toISOString().slice(0, 10)) || null;
    const prevFile = existsSync(OUT) ? readdirSync(OUT).filter(f => f.startsWith('ensembles-') && f.endsWith('.json')).sort().at(-1) : null;
    const prev = prevFile ? JSON.parse(readFileSync(`${OUT}/${prevFile}`, 'utf8')).items?.[id] : null;
    const cur = { status: 'ok', research_only: RESEARCH_ENSEMBLES.includes(id), init_utc: init, init_changed_during_fetch: init !== iso(m1?.last_run_initialisation_time),
      available_utc: iso(m0?.last_run_availability_time), native_step_hours_meta: m0?.temporal_resolution_seconds / 3600 || null, step_hours_returned: (Date.parse(ens.times[1]) - Date.parse(ens.times[0])) / 3600e3,
      members_expected: s.members, members_returned: { temperature_2m: ens.members.temperature_2m?.length || 0, precipitation: ens.members.precipitation?.length || 0, pressure_msl: ens.members.pressure_msl?.length || 0 },
      budgeted_weighted: w, temperature_steps: stepStats(ens, 'temperature_2m').filter((_, i) => i % Math.max(1, Math.round(6 / stepH)) === 0),
      pressure_steps: stepStats(ens, 'pressure_msl').filter((_, i) => i % Math.max(1, Math.round(6 / stepH)) === 0),
      rain_days: days.map(({ totals, by_member, ...d }) => d), temperature_ranges: temperatureRanges(ens, stepH),
      clusters_day3: clusterMembers((ens.members.precipitation || []).map((m, k) => { const d = days[2]; if (!d) return [NaN]; return [d.by_member[k] ?? NaN, Math.max(...(ens.members.temperature_2m?.[k] || []).filter(Number.isFinite))]; }), 2),
      timing_5mm: timingSpread(ens, 5) };
    cur.cycle_change = cycleChange(prev, cur);
    result.items[id] = cur;
    raw[id] = { times: ens.times, members: ens.members };
  }
  result.family_agreement_day3_5mm = familyAgreement(rd, 5);
  writeFileSync(`${OUT}/ensembles-raw-${tag}.json.gz`, gzipSync(JSON.stringify(raw)));
}

// ------------------------------------------------------------------ observations (summaries only)
async function observations() {
  const cache = new ObservationCache();
  for (const key of Object.keys(STATIONS)) {
    const r = await readStation(key, { cache, fetchImpl: fetch });
    if (r.status !== 'ok') { result.items[key] = { status: r.status, errors: r.errors, note: r.note }; continue; }
    const qc = {}; for (const x of r.readings) for (const f of x.qc) qc[f] = (qc[f] || 0) + 1;
    result.items[key] = { status: 'ok', wmo: r.wmo, retrieved_utc: r.retrieved_utc, readings: r.readings.length, usable: r.readings.filter(x => x.usable).length,
      first_utc: r.readings[0]?.time_utc, freshness: r.freshness, qc_flags: qc, feed_lat: r.readings.at(-1)?.latitude, feed_lon: r.readings.at(-1)?.longitude };
  }
}

// ------------------------------------------------------------------ terrain metadata (official station heights)
async function terrain() {
  const wmo = Object.values(STATIONS);
  try {
    const r = await fetch('https://www.bom.gov.au/climate/data/lists_by_element/stations.txt', { headers: { 'user-agent': 'SEQWeatherIntelligence-DWIE/0.2 (personal non-commercial research)' } });
    const txt = r.status === 200 ? await r.text() : '';
    const rows = txt.split('\n').filter(l => /^\s*\d{4,6}\s/.test(l));
    const found = {};
    for (const l of rows) { const w = l.trim().split(/\s+/).at(-1); if (wmo.includes(w)) (found[w] ??= []).push(l.replace(/\s+/g, ' ').trim()); }
    result.items.bom_station_list = { status: r.status, rows: rows.length, matched: found };
  } catch (e) { result.items.bom_station_list = { status: 'error', error: String(e) }; }
}


// ------------------------------------------------------------------ target-date investigation (Christmas Day 2026)
const TARGET = TGT ? { start: TGT.fetch.start_date, end: TGT.fetch.end_date, days: TGT.days_aest, places: TGT.places.map(p => p.id), offshore: TGT.offshore }
  : { start: '2026-12-23', end: '2026-12-27', days: ['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'], places: ['mooloolah_valley', 'toowoomba'], offshore: true };
const LOC = (p) => { const x = TGT?.places.find(q => q.id === p); return x ? [x.lat, x.lon] : PLACES[p]; };
const PFX = TGT ? `target-${TGT.id}` : 'christmas';
const OFFSHORE = { coral_sea_north: [-16.0, 152.0], coral_sea_central: [-20.0, 156.0], tasman_north: [-26.0, 158.0] };
const aestDay = (t) => new Date(Date.parse(t) + 10 * 3600e3).toISOString().slice(0, 10);
const aestHour = (t) => new Date(Date.parse(t) + 10 * 3600e3).getUTCHours();
const q = (a, p) => { const v = a.filter(Number.isFinite).sort((x, y) => x - y); if (!v.length) return null; const k = (v.length - 1) * p, lo = Math.floor(k), hi = Math.ceil(k); return Math.round((v[lo] + (v[hi] - v[lo]) * (k - lo)) * 10) / 10; };
async function targetDeterministic() {
  const raw = {};
  const vars = ['temperature_2m', 'dew_point_2m', 'relative_humidity_2m', 'precipitation', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'pressure_msl', 'cape',
    'wind_speed_850hPa', 'wind_direction_850hPa', 'relative_humidity_850hPa', 'relative_humidity_500hPa', 'temperature_500hPa', 'geopotential_height_500hPa'];
  for (const [id, model, meta0] of [['ecmwf_ifs025', 'ecmwf_ifs025', 'ecmwf_ifs025'], ['gfs_seamless', 'gfs_global', 'ncep_gfs025'], ['ecmwf_aifs025_single', 'ecmwf_aifs025_single', 'ecmwf_aifs025_single'], ['ncep_aigfs025', 'ncep_aigfs025', 'ncep_aigfs025']]) {
    const mk = (lats, lons, v) => `https://api.open-meteo.com/v1/forecast?${new URLSearchParams({ latitude: lats.join(','), longitude: lons.join(','), hourly: v.join(','), models: model, start_date: TARGET.start, end_date: TARGET.end, timezone: 'GMT', temporal_resolution: 'native' })}`;
    const m0 = await meta({ api: 'forecast', meta: meta0 });
    const u1 = mk(TARGET.places.map(p => LOC(p)[0]), TARGET.places.map(p => LOC(p)[1]), vars);
    const u2 = mk(Object.values(OFFSHORE).map(x => x[0]), Object.values(OFFSHORE).map(x => x[1]), ['pressure_msl', 'wind_speed_10m', 'wind_direction_10m', 'precipitation']);
    const r1 = await om(u1, weightOfUrl(u1)), r2 = TARGET.offshore ? await om(u2, weightOfUrl(u2)) : { status: 'not requested', json: null };
    const m1 = await meta({ api: 'forecast', meta: meta0 });
    if (r1.status !== 200) { result.items[id] = { status: r1.status, reason: r1.reason }; continue; }
    const init = iso(m0?.last_run_initialisation_time);
    const places = {};
    (Array.isArray(r1.json) ? r1.json : [r1.json]).forEach((b, k) => {
      const h = b.hourly, t = h.time.map(x => x + 'Z'); const step = (Date.parse(t[1]) - Date.parse(t[0])) / 3600e3;
      const days = {};
      for (const d of TARGET.days) {
        const ix = t.map((x, i) => [x, i]).filter(([x]) => aestDay(x) === d).map(([, i]) => i);
        const at3 = ix.find(i => aestHour(t[i]) === 16) ?? ix.find(i => aestHour(t[i]) === 15) ?? null;
        const vals = (k2) => ix.map(i => h[k2]?.[i]).filter(v => v !== null && v !== undefined);
        days[d] = { steps: ix.length, step_h: step, tmax: Math.max(...vals('temperature_2m')), tmin: Math.min(...vals('temperature_2m')), rh_min: vals('relative_humidity_2m').length ? Math.min(...vals('relative_humidity_2m')) : null,
          rh_max: vals('relative_humidity_2m').length ? Math.max(...vals('relative_humidity_2m')) : null, dew_point_max: vals('dew_point_2m').length ? Math.max(...vals('dew_point_2m')) : null,
          rain_calendar_day_mm: accumulate({ times: t, members: { precipitation: [h.precipitation] } }, calendarDayAest(d)).median_mm ?? null,
          rain_window: (({ actual, exact }) => ({ actual, exact }))(accumulate({ times: t, members: { precipitation: [h.precipitation] } }, calendarDayAest(d))), gust_max: vals('wind_gusts_10m').length ? Math.max(...vals('wind_gusts_10m')) : null,
          wind_afternoon: at3 !== null ? { kmh: h.wind_speed_10m?.[at3], from_deg: h.wind_direction_10m?.[at3], valid_utc: t[at3] } : null,
          msl_min: Math.min(...vals('pressure_msl')), cape_max: vals('cape').length ? Math.max(...vals('cape')) : null,
          llj850_max: vals('wind_speed_850hPa').length ? Math.max(...vals('wind_speed_850hPa')) : null, rh500_min: vals('relative_humidity_500hPa').length ? Math.min(...vals('relative_humidity_500hPa')) : null,
          rh850_mean: vals('relative_humidity_850hPa').length ? Math.round(vals('relative_humidity_850hPa').reduce((a, b) => a + b, 0) / vals('relative_humidity_850hPa').length) : null,
          missing: vars.filter(v => !vals(v).length), note: step > 1 ? `${step}-hourly native steps: daily extremes may fall between steps` : 'hourly native steps' };
      }
      places[TARGET.places[k]] = { elevation_m: b.elevation, days };
    });
    const off = {};
    if (r2.status === 200) (Array.isArray(r2.json) ? r2.json : [r2.json]).forEach((b, k) => { const h = b.hourly; off[Object.keys(OFFSHORE)[k]] = { msl_min: Math.min(...h.pressure_msl.filter(Number.isFinite)), wind_max: Math.max(...h.wind_speed_10m.filter(Number.isFinite)) }; });
    result.items[id] = { status: 'ok', kind: 'deterministic', init_utc: init, init_changed_during_fetch: init !== iso(m1?.last_run_initialisation_time), available_utc: iso(m0?.last_run_availability_time), places, offshore: off };
    raw[id] = { main: r1.json, offshore: r2.json };
  }
  writeFileSync(`${OUT}/${PFX}-raw-${tag}.json.gz`, gzipSync(JSON.stringify(raw)));
}
async function targetEnsembles(ids) {
  const raw = {};
  const vars = ['temperature_2m', 'precipitation', 'relative_humidity_2m', 'wind_speed_10m', 'wind_direction_10m', 'pressure_msl'];
  for (const id of ids) {
    const s = source(id);
    const url = `https://ensemble-api.open-meteo.com/v1/ensemble?${new URLSearchParams({ latitude: TARGET.places.map(p => LOC(p)[0]).join(','), longitude: TARGET.places.map(p => LOC(p)[1]).join(','), hourly: vars.join(','), models: s.model, start_date: TARGET.start, end_date: TARGET.end, timezone: 'GMT', temporal_resolution: 'native' })}`;
    const m0 = await meta(s);
    const res = await om(url, weightOfUrl(url) * s.members);
    if (res.status !== 200) { result.items[id] = { status: res.status, reason: res.reason }; continue; }
    const places = {};
    (Array.isArray(res.json) ? res.json : [res.json]).forEach((b, k) => {
      const ens = parseMembers(b, id), step = (Date.parse(ens.times[1]) - Date.parse(ens.times[0])) / 3600e3;
      const windows = {};
      for (const d of TARGET.days) { windows[`calendar ${d}`] = accumulate(ens, calendarDayAest(d)); windows[`bom to ${d}`] = accumulate(ens, bomDayEnding(d)); }
      if (TGT) { if (TARGET.days.length > 1) windows[`multi-day ${TARGET.days[0]} to ${TARGET.days.at(-1)}`] = accumulate(ens, { startUtc: `${TARGET.start}T14:00:00Z`, endUtc: `${TARGET.days.at(-1)}T14:00:00Z`, kind: 'custom', label: `${TARGET.days[0]} to ${TARGET.days.at(-1)} AEST` });
        if (TGT.window) windows[`custom ${TGT.window.label ?? 'window'}`] = accumulate(ens, { startUtc: TGT.window.start_utc, endUtc: TGT.window.end_utc, kind: 'custom', label: TGT.window.label ?? 'custom window' }); }
      else windows['multi-day 24-27 Dec'] = accumulate(ens, { startUtc: '2026-12-23T14:00:00Z', endUtc: '2026-12-27T14:00:00Z', kind: 'custom', label: '24-27 Dec AEST (4 days)' });
      const T = ens.members.temperature_2m || [], RH = ens.members.relative_humidity_2m || [], WS = ens.members.wind_speed_10m || [], WD = ens.members.wind_direction_10m || [], MSL = ens.members.pressure_msl || [];
      const days = {};
      for (const d of TARGET.days) {
        const ix = ens.times.map((t, i) => [t, i]).filter(([t]) => aestDay(t) === d).map(([, i]) => i);
        const aft = ix.find(i => aestHour(ens.times[i]) === 16) ?? ix.find(i => aestHour(ens.times[i]) === 15) ?? null;
        const tmax = T.map(m => Math.max(...ix.map(i => m[i]).filter(Number.isFinite))), tmin = T.map(m => Math.min(...ix.map(i => m[i]).filter(Number.isFinite)));
        const pmin = MSL.map(m => Math.min(...ix.map(i => m[i]).filter(Number.isFinite)));
        const calTotals = (accumulate(ens, { ...calendarDayAest(d), withMembers: true }).member_totals || []).map(v => v ?? NaN);   // same aligned window as the reported totals
        days[d] = { steps: ix.length, step_h: step, tmax_p10: q(tmax, 0.1), tmax_median: q(tmax, 0.5), tmax_p90: q(tmax, 0.9), tmin_p10: q(tmin, 0.1), tmin_median: q(tmin, 0.5), tmin_p90: q(tmin, 0.9),
          rh_afternoon_median: aft !== null ? q(RH.map(m => m[aft]), 0.5) : null, wind_afternoon_median_kmh: aft !== null ? q(WS.map(m => m[aft]), 0.5) : null,
          wind_afternoon_dirs: aft !== null ? Object.entries(WD.map(m => m[aft]).filter(Number.isFinite).reduce((o, x) => { const k2 = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(x / 45) % 8]; o[k2] = (o[k2] || 0) + 1; return o; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 3) : null,
          msl_min_median: q(pmin, 0.5), msl_min_p10: q(pmin, 0.1), members_msl_below_1000: pmin.filter(x => x < 1000).length,
          clusters_rain_tmax: clusterMembers(calTotals.map((r, j) => [r, tmax[j]]), 2), extremes: extremes(calTotals),
          note: step > 1 ? `${step}-hourly native steps: daily extremes may fall between steps` : 'hourly native steps' };
      }
      places[TARGET.places[k]] = { members_returned: (ens.members.temperature_2m || []).length, members_expected: s.members, windows, days };
      raw[`${id}|${TARGET.places[k]}`] = { times: ens.times, members: ens.members };
    });
    result.items[id] = { status: 'ok', kind: 'ensemble', research_only: RESEARCH_ENSEMBLES.includes(id), family: s.ic, init_utc: iso(m0?.last_run_initialisation_time), available_utc: iso(m0?.last_run_availability_time), budgeted_weighted: weightOfUrl(url) * s.members, places };
  }
  writeFileSync(`${OUT}/${PFX}-ens-raw-${tag}.json.gz`, gzipSync(JSON.stringify(raw)));
}

// ------------------------------------------------------------------ archive retention (header-only, no data downloaded)
async function retention() {
  const ec = (d, h) => `https://storage.googleapis.com/ecmwf-open-data/${d.replaceAll('-', '')}/${h}z/ifs/0p25/oper/${d.replaceAll('-', '')}${h}0000-0h-oper-fc.index`;
  const gfs = (d, h) => `https://noaa-gfs-bdp-pds.s3.amazonaws.com/gfs.${d.replaceAll('-', '')}/${h}/atmos/gfs.t${h}z.pgrb2.0p25.f000.idx`;
  const days = [0, 30, 45, 55, 60, 70].map(k => new Date(Date.now() - k * 86400e3).toISOString().slice(0, 10));
  for (const d of days) for (const [name, url] of [['ecmwf_00', ec(d, '00')], ['gfs_00', gfs(d, '00')]]) {
    try { const r = await fetch(url, { method: 'HEAD' }); result.items[`${name}|${d}`] = { status: r.status, last_modified: r.headers.get('last-modified') }; }
    catch (e) { result.items[`${name}|${d}`] = { status: 'error', error: String(e).slice(0, 80) }; }
  }
}

// ------------------------------------------------------------------ Phase 4: gridded variable audit (one point, no grid)
async function gridAudit() {
  const { VARIABLES, GRID_MODELS } = await import('../../dwie/grid.js');
  for (const model of GRID_MODELS) {
    const q = new URLSearchParams({ latitude: '-27.5', longitude: '152.0', hourly: VARIABLES.map(v => v.name).join(','), models: model, forecast_days: '1', timezone: 'UTC', temporal_resolution: 'native' });
    const url = `https://api.open-meteo.com/v1/forecast?${q}`;
    const r = await om(url, weightOfUrl(url));
    if (r.status !== 200) { result.items[model] = { status: r.status, reason: r.reason }; continue; }
    const h = r.json.hourly, vals = (k) => (h[k] || []).filter(x => x !== null);
    result.items[model] = { status: 'ok', step_h: (Date.parse(h.time[1] + 'Z') - Date.parse(h.time[0] + 'Z')) / 3600e3,
      returned: VARIABLES.filter(v => vals(v.name).length).map(v => v.name), all_null: VARIABLES.filter(v => !vals(v.name).length).map(v => v.name),
      units: r.json.hourly_units, vertical_velocity_sample: { w850: vals('vertical_velocity_850hPa').slice(0, 4), w500: vals('vertical_velocity_500hPa').slice(0, 4) } };
  }
}

// ------------------------------------------------------------------ Phase 7B: the one-use gridded smoke test
async function griddedSmoke() {
  const { parseGrid } = await import('../../dwie/grid.js');
  const { plan, urlSha256 } = SMOKE, s = { api: 'forecast', meta: 'ecmwf_ifs025' };
  const m0 = await meta(s);
  const r = await om(plan.url, plan.weighted);
  const m1 = await meta(s);
  if (r.status !== 200) { result.items.ecmwf_ifs025 = { status: r.status, reason: r.reason }; return; }
  const buf = gzipSync(JSON.stringify(r.json)), rawFile = `${OUT}/gridded_smoke-raw-${tag}.json.gz`;
  writeFileSync(rawFile, buf);
  const arr = Array.isArray(r.json) ? r.json : [r.json];
  let parsed = null, parseError = null; try { parsed = parseGrid(r.json, plan.model); } catch (e) { parseError = e.message; }
  result.items.ecmwf_ifs025 = { status: 'ok', url_sha256: urlSha256, weighted: plan.weighted, init_utc: iso(m0?.last_run_initialisation_time), run_changed_during_fetch: iso(m0?.last_run_initialisation_time) !== iso(m1?.last_run_initialisation_time),
    available_utc: iso(m0?.last_run_availability_time), native_step_seconds: m0?.temporal_resolution_seconds ?? null, raw_file: rawFile, raw_sha256: createHash('sha256').update(buf).digest('hex'),
    locations_returned: arr.length, steps: parsed?.times.length ?? null, missing_variables: parsed?.missing ?? null, parse_error: parseError, units: arr[0]?.hourly_units ?? null };
}

if (task === 'grid_audit') await gridAudit();
else if (task === 'gridded_smoke' && started.ok) await griddedSmoke();
else if (task === 'retention') await retention();
else if (started.ok) {
  if (task === 'christmas' || task === 'target_det') await targetDeterministic();
  else if (task === 'target_ens1') await targetEnsembles(['ecmwf_ifs025_ensemble', 'ncep_gefs05', 'cmc_gem_global_ensemble']);
  else if (task === 'target_ens2') await targetEnsembles(['ecmwf_aifs025_ensemble', 'ncep_aigefs025', 'google_weathernext2_ensemble']);
  else if (task === 'christmas_ens1') await targetEnsembles(['ecmwf_ifs025_ensemble', 'ncep_gefs05', 'cmc_gem_global_ensemble']);
  else if (task === 'christmas_ens2') await targetEnsembles(['ecmwf_aifs025_ensemble', 'ncep_aigefs025', 'google_weathernext2_ensemble']);
  else if (task === 'profiles') await profiles();
  else if (task === 'profiles4') await profiles4();
  else if (task === 'sounding_pilot') await soundingPilot();
  else if (task === 'ensembles') await ensembles(ENSEMBLES.slice(0, 4).concat(['cmc_gem_global_ensemble']));
  else if (task === 'ensembles2') await ensembles(['ecmwf_aifs025_ensemble', 'ncep_aigefs025', ...RESEARCH_ENSEMBLES]);
  else if (task === 'observations') await observations();
  else if (task === 'terrain') await terrain();
  else if (task === 'profiles+ensembles') { await profiles(); await ensembles(ENSEMBLES.slice(0, 4).concat(['cmc_gem_global_ensemble'])); }
  else result.error = `unknown task ${task}`;
}
result.ended_utc = new Date().toISOString();
result.guard = { suspended: guard.suspended, run: guard.run };
const fin = guard.finish();
if (needsApi) {
  try {
    await ledger.settle({ run_id: RUN_ID, actual: guard.run.weighted, requests: REQS, observations: fin.observations.slice(firstObs), cooldown_until: fin.cooldown_until });
    result.accounting = { run_id: RUN_ID, reserved: reservation.amount, actual: guard.run.weighted, requests: REQS.length };
  } catch (e) {
    result.accounting = { run_id: RUN_ID, error: e.message, note: 'reservation left open and counted in full' };
    writeFileSync(`${OUT}/${task.replace('+', '-')}-${tag}.json`, JSON.stringify(result, null, 1));
    console.error(`ACCOUNTING FAILURE: ${e.message}`); process.exit(1);
  }
}
writeFileSync(`${OUT}/${task.replace('+', '-')}-${tag}.json`, JSON.stringify(result, null, 1));
console.log(JSON.stringify({ task, guard_start: started, suspended: guard.suspended, run: guard.run, items: Object.fromEntries(Object.entries(result.items).map(([k, v]) => [k, v.status])) }, null, 1));
