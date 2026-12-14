// DWIE point adapters (Phase 1, owner-approved 14 Dec 2026): GEM GDPS, ARPEGE World, ECMWF AIFS Single and NOAA AIGFS
// through Open-Meteo, plus a limited WeatherNext 2 capability check. Manual or on-demand only; every request passes
// the budget guard before it is sent and is recorded after it returns.
//
// Provenance on every value: model identity, run initialisation (from Open-Meteo's run metadata, read before AND
// after the data request so a run change in between is detected), availability, retrieval and valid time.
// The four core models are never fetched here: DWIE reads production's cached raw rows instead (shared raw cache).
import { source, ENABLED_FOR_FETCH } from './registry.js';

/** Open-Meteo free-tier weight (same rule production uses in usage.js; copied so DWIE imports no production module). */
export function weightOfUrl(url) {
  const q = new URL(url).searchParams;
  const locations = Math.max(1, (q.get('latitude') || '').split(',').filter(Boolean).length);
  const vars = ['hourly', 'daily', 'current', 'minutely_15'].reduce((n, k) => n + (q.get(k) ? q.get(k).split(',').filter(Boolean).length : 0), 0);
  const models = Math.max(1, (q.get('models') || '').split(',').filter(Boolean).length);
  const days = Number(q.get('forecast_days') || q.get('past_days') || 7) || 7;
  return locations * Math.max(1, vars * models / 10) * Math.max(1, days / 14);
}

export const PLACES = Object.freeze({
  toowoomba: [-27.5425, 151.9134], dalby: [-27.1605, 151.2633], warwick: [-28.2061, 152.1003],
  gatton: [-27.5436, 152.3375], mooloolah_valley: [-26.765, 152.96],
});

export const SURFACE_VARS = Object.freeze(['temperature_2m', 'dew_point_2m', 'pressure_msl', 'wind_speed_10m', 'wind_direction_10m', 'precipitation', 'cape']);
export const LEVEL_VARS = Object.freeze(['temperature_850hPa', 'temperature_700hPa', 'temperature_500hPa', 'relative_humidity_850hPa', 'relative_humidity_700hPa', 'relative_humidity_500hPa', 'wind_speed_500hPa', 'geopotential_height_500hPa']);
const UNITS = { temperature: 'degC', dew_point: 'degC', pressure: 'hPa', wind_speed: 'km/h', wind_direction: 'deg', precipitation: 'mm', cape: 'J/kg', relative_humidity: '%', geopotential_height: 'm', convective_inhibition: 'J/kg' };
const unitOf = v => UNITS[Object.keys(UNITS).find(k => v.startsWith(k))] || '';

const HOST = { forecast: 'https://api.open-meteo.com', ensemble: 'https://ensemble-api.open-meteo.com' };

export function buildUrl(src, places, { forecastDays = 3, variables } = {}) {
  const s = typeof src === 'string' ? source(src) : src;
  const path = s.api === 'ensemble' ? '/v1/ensemble' : '/v1/forecast';
  const vars = variables || [...SURFACE_VARS, ...(s.pressure_levels ? LEVEL_VARS : [])].filter(v => v !== 'cape' || s.cape || s.api === 'ensemble');
  const q = new URLSearchParams({
    latitude: places.map(p => PLACES[p][0]).join(','), longitude: places.map(p => PLACES[p][1]).join(','),
    hourly: vars.join(','), models: s.model, forecast_days: String(forecastDays), timezone: 'GMT', timeformat: 'iso8601',
  });
  return `${HOST[s.api]}${path}?${q}`;
}

export const metaUrl = (s) => `${HOST[s.api]}/data/${s.meta}/static/meta.json`;

/**
 * Weighted cost used for budgeting. For ensembles the free-tier counting of members is not documented on the page we
 * checked, so DWIE budgets conservatively as if every member counted as a model.
 */
export function budgetWeight(url, s) {
  const w = weightOfUrl(url);
  return s.api === 'ensemble' ? w * Math.max(1, (s.members || 1)) : w;
}

const iso = (sec) => (Number.isFinite(sec) ? new Date(sec * 1000).toISOString().slice(0, 16) + 'Z' : null);

/** Pure: Open-Meteo response(s) + run metadata → point rows with provenance. Ensemble members are kept separately. */
export function parsePoints(json, { s, places, metaBefore, metaAfter, retrievedUtc, fetchId }) {
  const blocks = Array.isArray(json) ? json : [json];
  const init = iso(metaBefore?.last_run_initialisation_time);
  const initAfter = iso(metaAfter?.last_run_initialisation_time);
  const runChanged = Boolean(init && initAfter && init !== initAfter);
  const rows = [];
  blocks.forEach((b, i) => {
    const place = places[i], h = b?.hourly || {};
    const times = h.time || [];
    for (const [key, values] of Object.entries(h)) {
      if (key === 'time' || !Array.isArray(values)) continue;
      const m = key.match(/^(.*?)(?:_member(\d+))?$/);
      const base = m[1], member = m[2] !== undefined ? Number(m[2]) : (s.api === 'ensemble' ? 0 : -1);
      const lv = base.match(/_(\d+)hPa$/);
      const variable = lv ? base.replace(/_\d+hPa$/, '') : base;
      values.forEach((v, k) => {
        if (v === null || v === undefined) return;
        rows.push({ source_id: s.id, member, init_utc: runChanged ? null : init, available_utc: iso(metaBefore?.last_run_availability_time),
          retrieved_utc: retrievedUtc, valid_utc: times[k].length === 16 ? times[k] + 'Z' : times[k], place,
          latitude: b.latitude, longitude: b.longitude, grid_elevation_m: null, variable, level: lv ? `${lv[1]}hPa` : 'surface',
          value: v, unit: unitOf(variable), fetch_id: fetchId, provenance: 'dwie_fetch' });
      });
    }
  });
  return { rows, runChanged, init };
}

/** Which requested variables came back entirely empty (capability check). */
export function emptyVariables(json, requested) {
  const blocks = Array.isArray(json) ? json : [json];
  return requested.filter(v => blocks.every(b => {
    const h = b?.hourly || {};
    const keys = Object.keys(h).filter(k => k === v || k.startsWith(v + '_member'));
    return keys.length === 0 || keys.every(k => (h[k] || []).every(x => x === null));
  }));
}

/**
 * Fetch one source for the given places, guarded. Returns { status, rows, ... } and never throws for upstream errors.
 * `fetchImpl` and `guard` are injected (tests use fakes; nothing here reaches production's database).
 */
export async function fetchSource(id, { places, guard, fetchImpl = fetch, now = () => Date.now(), forecastDays = 3, variables, allowResearch = false }) {
  const s = source(id);
  if (!ENABLED_FOR_FETCH.includes(id) && !(allowResearch && s.status === 'research' && s.api)) return { status: 'not_enabled', source: id };
  const url = buildUrl(s, places, { forecastDays, variables });
  const weighted = budgetWeight(url, s);
  const ok = await guard.reserve(weighted, 'points');          // atomic: reserved before anything is sent
  if (!ok.ok) return { status: 'suspended', source: id, reason: ok.reason };
  let settled = false;
  const settle = (status) => { if (!settled) { settled = true; return guard.settle(ok.token, { status }); } return { ok: true }; };
  const getJson = async (u) => { const r = await fetchImpl(u); return { status: r.status, json: r.status === 200 ? await r.json() : null, bytes: Number(r.headers?.get?.('content-length')) || null }; };
  try {
    const mb = await getJson(metaUrl(s));
    const res = await getJson(url);
    const rec = settle(res.status);
    const ma = await getJson(metaUrl(s));
    if (res.status !== 200) return { status: 'http_' + res.status, source: id, weighted, guard: rec };
    const retrievedUtc = new Date(now()).toISOString().slice(0, 19) + 'Z';
    const fetchId = `${id}:${retrievedUtc}`;
    const req = (variables || url.match(/hourly=([^&]*)/)[1].split('%2C')).map(decodeURIComponent);
    const parsed = parsePoints(res.json, { s, places, metaBefore: mb.json, metaAfter: ma.json, retrievedUtc, fetchId });
    return { status: parsed.runChanged ? 'run_changed_during_fetch' : 'ok', source: id, url, weighted, fetchId, retrievedUtc,
      init_utc: parsed.init, available_utc: iso(mb.json?.last_run_availability_time), rows: parsed.rows,
      empty_variables: emptyVariables(res.json, req), guard: rec };
  } catch (e) {
    settle(0);
    return { status: 'error', source: id, error: String(e?.message || e) };
  }
}
