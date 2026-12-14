// DWIE live checks (Phase 2, manual dispatch only). Every Open-Meteo request is reserved against today's aggregate
// experimental ledger before it is sent. Outputs: model data and summaries (docs/dwie/live/); raw BOM observation
// values are NOT written (only freshness, coverage and QC counts).
import { writeFileSync, mkdirSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { BudgetGuard, dayAest } from '../../dwie/budget.js';
import { weightOfUrl, PLACES } from '../../dwie/adapters.js';
import { source } from '../../dwie/registry.js';
import { profileDiagnostics, nativeFlags } from '../../dwie/diagnostics.js';
import { readStation, STATIONS, ObservationCache } from '../../dwie/observations.js';
import { ENSEMBLES, RESEARCH_ENSEMBLES, parseMembers, stepStats, rainDays, temperatureRanges, clusterMembers, timingSpread, familyAgreement, cycleChange } from '../../dwie/ensembles.js';
import { createHash } from 'node:crypto';
import { Ledger, AccountingError } from '../../dwie/ledger.js';
import { GitHubStore } from './gh-store.mjs';

const task = process.argv[2];
const ENV = process.env.DWIE_ENV || 'local';
const USAGE = 'https://seq-radar-warnings-mcp.dennisp5.workers.dev/api/usage?days=1';
const OUT = 'docs/dwie/live';
const tag = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
mkdirSync(OUT, { recursive: true });

async function productionUsage() {
  const j = await (await fetch(USAGE)).json();
  const d = (j.days || []).find(x => x.day_aest === dayAest(Date.now())) || { weighted: 0, http_429: 0, tags: {} };
  return { weighted: d.weighted, http_429: d.http_429, errors: Object.values(d.tags || {}).reduce((n, t) => n + (t.errors || 0), 0) };
}

// Phase 3 accounting: reserve this run's maximum Open-Meteo spend in the durable ledger BEFORE any request (fail
// closed); the guard then enforces production priority, the 429 policy and the hourly limit within that reservation.
const ESTIMATE = { profiles: 90, ensembles: 170, ensembles2: 155, christmas: 150, christmas_ens1: 260, christmas_ens2: 250, 'profiles+ensembles': 260 };
const RUN_ID = `${ENV}:${task}:${process.env.GITHUB_RUN_ATTEMPT || '1'}`;
const needsApi = (ESTIMATE[task] || 0) > 0;
let ledger = null, reservation = null, guardLedger;
const today = dayAest(Date.now());
if (needsApi) {
  try {
    ledger = new Ledger(new GitHubStore());
    reservation = await ledger.reserve({ run_id: RUN_ID, kind: 'api', amount: ESTIMATE[task], env: ENV, purpose: `live check ${task}` });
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
const result = { task, env: ENV, note: process.env.DWIE_NOTE || '', started_utc: new Date().toISOString(), guard_start: started, items: {} };

async function om(url, weighted) {
  const r = await guard.reserve(weighted, 'points');
  if (!r.ok) return { status: 'suspended', reason: r.reason };
  let status = 0, json = null;
  try { const res = await fetch(url); status = res.status; json = status === 200 ? await res.json() : null; }
  catch (e) { status = 0; }
  const s = guard.settle(r.token, { status });
  REQS.push({ id: `${RUN_ID}:${REQS.length + 1}`, url_sha256: createHash('sha256').update(url).digest('hex').slice(0, 16), weighted, status });
  return { status, json, guard: s };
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

if (task === 'retention') await retention();
else if (started.ok) {
  if (task === 'profiles') await profiles();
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
