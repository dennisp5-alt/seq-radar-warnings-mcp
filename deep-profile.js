// GET /api/deep-profile?area=<curated area>[&models=a,b]: optional, user-initiated deep atmospheric profile.
// Never called by the app's normal refreshes, the severe assessment, the storm map or any scheduled job.
//
// Safety and cost:
//  - OFF unless the Worker variable DEEP_PROFILE is "on" (status "disabled" otherwise, with no upstream request).
//  - One request per model (one model, one run, one place per profile); run identity from the model's meta.json.
//  - Per-run cache (D1 table deep_profile_cache, or this isolate's memory without a database): a second request for
//    the same model run and place costs nothing upstream.
//  - Daily budget DEEP_PROFILE_DAILY_WEIGHTED (default 200 weighted) reserved BEFORE each upstream request, and a stop
//    when the Worker's own Open-Meteo use today reaches DEEP_PROFILE_PRODUCTION_STOP (default 6,500).
//  - Missing fields, masked below-ground levels, unknown runs and refusals are explicit states, never zeros.
import { resilientJson } from './resilience.js';
import { SAMPLING, MODELS, runInfo } from './severe-models.js';
import { samplingFor } from './places.js';
import { weightOfUrl } from './usage.js';
import { DEEP_CONTRACT, DEEP_FIELDS, NOTES, DEFINITIONS, modelProfile } from './deep-profile-core.js';

export const DEEP_MIGRATION_SQL = [
  'CREATE TABLE IF NOT EXISTS deep_profile_cache (model TEXT NOT NULL, run_init_utc TEXT NOT NULL, place_key TEXT NOT NULL, body TEXT NOT NULL, created_utc TEXT NOT NULL, PRIMARY KEY (model, run_init_utc, place_key))',
  'CREATE TABLE IF NOT EXISTS deep_profile_budget (day_aest TEXT PRIMARY KEY, weighted REAL NOT NULL DEFAULT 0, acquisitions INTEGER NOT NULL DEFAULT 0, refused INTEGER NOT NULL DEFAULT 0)',
];
// Native output step through Open-Meteo in the first 48 h (audited 1 Jan 2027, run 53058423807). Only native steps are analysed.
export const NATIVE_STEP_H = Object.freeze({ ecmwf_ifs025: 3, ncep_gfs_seamless: 1, dwd_icon_global: 1, ukmo_global_deterministic_10km: 1 });
const msg = (e) => String(e?.message || e).slice(0, 160);
const dayAest = (ms) => new Date(ms + 36e6).toISOString().slice(0, 10);

export function deepConfig(env) {
  const n = (v, d) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : d);
  return { enabled: env?.DEEP_PROFILE === 'on', daily: n(env?.DEEP_PROFILE_DAILY_WEIGHTED, 200), productionStop: n(env?.DEEP_PROFILE_PRODUCTION_STOP, 6500) };
}
export function deepUrl(model, pt) {
  const u = new URL('https://api.open-meteo.com/v1/forecast');
  for (const [k, v] of Object.entries({ latitude: String(pt.latitude), longitude: String(pt.longitude), hourly: DEEP_FIELDS.join(','), models: model, forecast_days: '3', timezone: 'GMT', wind_speed_unit: 'kmh' })) u.searchParams.set(k, v);
  return u.toString();
}

// ---- Storage: D1 when bound, otherwise this isolate's memory (tests, local runs).
const mem = { cache: new Map(), budget: new Map() };
export function _resetMemory() { mem.cache.clear(); mem.budget.clear(); }
const migrated = new WeakSet();   // per database binding (an isolate can see more than one in tests)
async function migrate(db) { if (db && !migrated.has(db)) { for (const s of DEEP_MIGRATION_SQL) await db.prepare(s).run(); migrated.add(db); } }
async function cacheGet(db, model, run, key) {
  if (!db) return mem.cache.get(`${model}|${run}|${key}`) ?? null;
  const r = await db.prepare('SELECT body FROM deep_profile_cache WHERE model=? AND run_init_utc=? AND place_key=?').bind(model, run, key).first();
  return r ? JSON.parse(r.body) : null;
}
async function cachePut(db, model, run, key, body, nowMs) {
  if (!db) { mem.cache.set(`${model}|${run}|${key}`, body); return; }
  await db.prepare('INSERT OR REPLACE INTO deep_profile_cache (model, run_init_utc, place_key, body, created_utc) VALUES (?,?,?,?,?)').bind(model, run, key, JSON.stringify(body), new Date(nowMs).toISOString()).run();
  // Older runs are no longer served: keep the table small.
  await db.prepare('DELETE FROM deep_profile_cache WHERE model=? AND place_key=? AND run_init_utc<>?').bind(model, key, run).run();
}
async function budgetUsed(db, day) {
  if (!db) return mem.budget.get(day)?.weighted ?? 0;
  const r = await db.prepare('SELECT weighted FROM deep_profile_budget WHERE day_aest=?').bind(day).first();
  return r?.weighted ?? 0;
}
/** Reserve `w` weighted for today; false when it would exceed the daily budget (compare-and-add in one statement). */
async function reserve(db, day, w, limit) {
  if (!db) { const b = mem.budget.get(day) ?? { weighted: 0, acquisitions: 0, refused: 0 }; if (b.weighted + w > limit + 1e-9) { b.refused++; mem.budget.set(day, b); return false; } b.weighted += w; b.acquisitions++; mem.budget.set(day, b); return true; }
  await db.prepare('INSERT OR IGNORE INTO deep_profile_budget (day_aest) VALUES (?)').bind(day).run();
  const r = await db.prepare('UPDATE deep_profile_budget SET weighted=weighted+?, acquisitions=acquisitions+1 WHERE day_aest=? AND weighted+?<=?').bind(w, day, w, limit + 1e-9).run();
  if ((r?.meta?.changes ?? 0) === 1) return true;
  await db.prepare('UPDATE deep_profile_budget SET refused=refused+1 WHERE day_aest=?').bind(day).run();
  return false;
}
async function refund(db, day, w) {
  if (!db) { const b = mem.budget.get(day); if (b) b.weighted = Math.max(0, b.weighted - w); return; }
  await db.prepare('UPDATE deep_profile_budget SET weighted=MAX(0, weighted-?) WHERE day_aest=?').bind(w, day).run();
}
async function productionUseToday(db, day) {
  if (!db) return 0;
  try { const r = await db.prepare('SELECT COALESCE(SUM(weighted),0) AS w FROM api_usage WHERE day_aest=?').bind(day).first(); return r?.w ?? 0; } catch { return 0; }
}

export async function deepProfile(env, { area = 'toowoomba', models = null, nowMs = Date.now(), fetchJson = resilientJson, run = runInfo } = {}) {
  const cfg = deepConfig(env), db = env?.WEATHER_DB ?? null, day = dayAest(nowMs);
  const base = { contract: DEEP_CONTRACT, generated_utc: new Date(nowMs).toISOString(), notes: NOTES, definitions: DEFINITIONS,
    independence: 'The models are separate forecasts. Levels or resolutions of one model are not independent agreement.' };
  if (!cfg.enabled) return { ...base, status: 'disabled', reason: 'Deep profiles are switched off on this server (DEEP_PROFILE is not "on"). No request was made.' };
  const s = SAMPLING[area] ?? samplingFor(area);
  if (!s) return { ...base, status: 'invalid_area', valid_areas: Object.keys(SAMPLING), note: 'Any Queensland BOM forecast town is also accepted as q:<town id>.' };
  const pt = s.points[0], placeKey = `${pt.latitude.toFixed(2)},${pt.longitude.toFixed(2)}`;
  const want = models ? String(models).split(',').filter(m => MODELS[m]) : Object.keys(MODELS);
  if (!want.length) return { ...base, status: 'invalid_models', valid_models: Object.keys(MODELS) };
  await migrate(db);
  const prodUse = await productionUseToday(db, day);
  const out = [];
  let spent = 0, cacheHits = 0;
  for (const model of want) {
    const label = MODELS[model].label, url = deepUrl(model, pt), w = Math.round(weightOfUrl(url) * 100) / 100;
    const head = { model, label, product: `${model} via the Open-Meteo forecast API`, native_step_hours: NATIVE_STEP_H[model] ?? 1 };
    const ri = await run(model, nowMs);
    if (!ri?.run_init_utc) { out.push({ ...head, status: 'run_unknown', reason: `model run time unavailable (${ri?.run_error || 'no metadata'}); not fetched, so the profile's run identity cannot be confirmed` }); continue; }
    const runHead = { ...head, run_init_utc: ri.run_init_utc, run_available_utc: ri.available_utc ?? null };
    let block = await cacheGet(db, model, ri.run_init_utc, placeKey), source = 'cache';
    if (block) cacheHits++;
    else {
      if (prodUse + spent + w > cfg.productionStop) { out.push({ ...runHead, status: 'refused', reason: `the server's Open-Meteo use today is near its stop (${Math.round(prodUse)} of ${cfg.productionStop} weighted)` }); continue; }
      if (!(await reserve(db, day, w, cfg.daily))) { out.push({ ...runHead, status: 'budget_exhausted', reason: `today's deep-profile budget (${cfg.daily} weighted) is used; cached runs are still served` }); continue; }
      try {
        const r = await fetchJson(url, { timeoutMs: 9000, retries: 0, cacheTtl: 1800, maxBytes: 1500000, usageTag: 'deep_profile' });
        const d = Array.isArray(r.data) ? r.data[0] : r.data;
        if (!d || d.error || !d.hourly) throw new Error(`Open-Meteo: ${String(d?.reason || 'no hourly data').slice(0, 100)}`);
        const ri2 = await run(model, nowMs);
        block = { latitude: d.latitude, longitude: d.longitude, elevation: d.elevation, hourly: d.hourly };
        spent += w; source = 'upstream';
        if (ri2?.run_init_utc !== ri.run_init_utc) { out.push({ ...runHead, status: 'run_changed', reason: `the model run changed during the request (${ri.run_init_utc} → ${ri2?.run_init_utc ?? 'unknown'}); not used or cached, to avoid mixing runs`, weighted: w }); continue; }
        await cachePut(db, model, ri.run_init_utc, placeKey, block, nowMs);
      } catch (e) { await refund(db, day, w); out.push({ ...runHead, status: 'unavailable', reason: msg(e) }); continue; }
    }
    const prof = modelProfile(block, { nativeStepH: NATIVE_STEP_H[model] ?? 1, nowMs });
    out.push({ ...runHead, status: prof.steps.length ? 'ok' : 'no_steps', ...(prof.steps.length ? {} : { reason: 'no native steps in the next 48 h (or no grid elevation)' }), source, weighted: source === 'upstream' ? w : 0, ...prof });
  }
  const ok = out.filter(m => m.status === 'ok').length;
  return { ...base, status: ok === out.length ? 'ok' : ok ? 'partial' : 'unavailable', area, place: { id: pt.id, name: pt.name, latitude: Math.round(pt.latitude * 100) / 100, longitude: Math.round(pt.longitude * 100) / 100 },
    budget: { day_aest: day, daily_weighted: cfg.daily, used_weighted: Math.round((await budgetUsed(db, day)) * 100) / 100, this_request_weighted: Math.round(spent * 100) / 100, cache_hits: cacheHits, production_stop: cfg.productionStop },
    models: out };
}
