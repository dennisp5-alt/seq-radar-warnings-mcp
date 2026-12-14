// DWIE read-only evidence interface (Phase 1, owner-approved 14 Dec 2026).
//
// The ONLY way DWIE code reads the production database. It accepts the name of a predefined, parameterised query and
// validated parameters; it never accepts SQL. Each query names the tables and fields it may touch, and rows come back
// with only those fields, frozen.
//
// IMPORTANT: this is software-enforced read-only access. It is NOT equivalent to database-level access control: a
// Cloudflare Worker binding to D1 can read and write, and code holding that binding could bypass this module. Before
// any live DWIE deployment, the stronger isolation in docs/dwie/isolation.md (separate execution environment with no
// write-capable production binding) must be in place. In local tests the production database is also opened with a
// read-only SQLite handle, which IS enforced by the database engine.
//
// Modes
//   independent  - building a frozen independent investigation: raw observations up to the data cut-off, raw model
//                  values production already fetched, station metadata. No forecasts, assessments, warnings, BOM
//                  forecasts, local reports or outcomes (they would leak conclusions or outcomes into the investigation).
//   verification - after an investigation is frozen: may also read production/candidate output, BOM forecasts and
//                  warnings, local reports and outcomes, for comparison and scoring only.
//   operations   - budget guard only: today's production API usage counters.

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const NAME = /^[a-z][a-z0-9_]{1,40}$/;
const AREA = /^[a-z][a-z0-9_]{1,40}$/;

const P = {
  station: { type: 'string', re: NAME },
  stations: { type: 'list', re: NAME, max: 20 },
  area: { type: 'string', re: AREA },
  from_utc: { type: 'string', re: ISO },
  to_utc: { type: 'string', re: ISO },
  day_aest: { type: 'string', re: DAY },
  model: { type: 'string', re: NAME },
};

// name -> definition. SQL is fixed text; '?' placeholders are bound in `params` order. A 'list' parameter expands to
// a fixed number of placeholders (validated length), never to text.
const DEFS = {
  observations: {
    modes: ['independent', 'verification'], cutoff: 'to_utc',
    purpose: 'BOM station observations (raw), half-hourly or finer',
    tables: ['obs_records'],
    fields: ['station', 'time_utc', 'temperature_c', 'dew_point_c', 'relative_humidity_percent', 'wind_kmh', 'gust_kmh', 'rain_since_9am_mm', 'pressure_msl_hpa', 'flags'],
    params: ['stations', 'from_utc', 'to_utc'],
    sql: (n) => `SELECT station, time_utc, temperature_c, dew_point_c, relative_humidity_percent, wind_kmh, gust_kmh, rain_since_9am_mm, pressure_msl_hpa, flags FROM obs_records WHERE station IN (${Array(n).fill('?').join(',')}) AND time_utc >= ? AND time_utc <= ? ORDER BY station, time_utc LIMIT 20000`,
  },
  stations: {
    modes: ['independent', 'verification'],
    purpose: 'Verification station metadata',
    tables: ['verification_stations'],
    fields: ['area', 'station', 'wmo', 'label', 'latitude', 'longitude', 'distance_km', 'role'],
    params: ['area'],
    sql: () => 'SELECT area, station, wmo, label, latitude, longitude, distance_km, role FROM verification_stations WHERE area = ? ORDER BY station',
  },
  cached_model_points: {
    modes: ['independent', 'verification'], cutoff: 'issued_before',
    purpose: 'Raw model values production already fetched (shared raw cache; no production reasoning)',
    tables: ['forecast_points'],
    fields: ['station', 'model', 'valid_utc', 'issued_utc', 'run_init_utc', 'run_available_utc', 'lead_hours', 'grid_lat', 'grid_lon', 'grid_elev', 'temp_c', 'gust_kmh', 'rain_mm', 'source_kind'],
    params: ['station', 'from_utc', 'to_utc'],
    sql: () => 'SELECT station, model, valid_utc, issued_utc, run_init_utc, run_available_utc, lead_hours, grid_lat, grid_lon, grid_elev, temp_c, gust_kmh, rain_mm, source_kind FROM forecast_points WHERE station = ? AND valid_utc >= ? AND valid_utc <= ? ORDER BY model, valid_utc LIMIT 20000',
  },
  production_engine_runs: {
    modes: ['verification'],
    purpose: 'Production independent-engine runs, for comparison after freezing',
    tables: ['engine_runs'],
    fields: ['run_id', 'area', 'issue_slot_aest', 'issue_utc', 'engine_version', 'mode', 'status', 'days_json'],
    params: ['area', 'from_utc', 'to_utc'],
    sql: () => 'SELECT run_id, area, issue_slot_aest, issue_utc, engine_version, mode, status, days_json FROM engine_runs WHERE area = ? AND issue_utc >= ? AND issue_utc <= ? ORDER BY issue_utc LIMIT 500',
  },
  official_forecasts: {
    modes: ['verification'],
    purpose: 'BOM forecasts: comparison pathway only',
    tables: ['bom_forecasts'],
    fields: ['area', 'bom_town', 'bom_issue_utc', 'day_aest', 'min_c', 'max_c', 'chance_of_rain_percent', 'rain_range_text', 'precis', 'storm_mentioned'],
    params: ['area', 'day_aest'],
    sql: () => 'SELECT area, bom_town, bom_issue_utc, day_aest, min_c, max_c, chance_of_rain_percent, rain_range_text, precis, storm_mentioned FROM bom_forecasts WHERE area = ? AND day_aest = ? ORDER BY bom_issue_utc LIMIT 200',
  },
  local_reports: {
    modes: ['verification'],
    purpose: 'Eyewitness and media reports, with their own confidence: outcomes, never investigation inputs',
    tables: ['local_reports'],
    fields: ['id', 'area', 'day_aest', 'kind', 'size_mm', 'time_utc', 'time_precision', 'verification', 'confidence'],
    params: ['area', 'day_aest'],
    sql: () => 'SELECT id, area, day_aest, kind, size_mm, time_utc, time_precision, verification, confidence FROM local_reports WHERE area = ? AND day_aest = ? ORDER BY time_utc LIMIT 200',
  },
  api_usage_today: {
    modes: ['operations'],
    purpose: "Production's Open-Meteo use today, for the budget guard",
    tables: ['api_usage'],
    fields: ['weighted', 'http_429', 'errors'],
    params: ['day_aest'],
    sql: () => "SELECT COALESCE(SUM(weighted),0) AS weighted, COALESCE(SUM(http_429),0) AS http_429, COALESCE(SUM(errors),0) AS errors FROM api_usage WHERE day_aest = ?",
  },
};

const WRITE = /\b(INSERT|UPDATE|DELETE|REPLACE|UPSERT|CREATE|DROP|ALTER|ATTACH|DETACH|PRAGMA|VACUUM|REINDEX|ANALYZE|BEGIN|COMMIT|ROLLBACK|SAVEPOINT|RELEASE|INTO|TRIGGER)\b/i;
export const ALLOWED_TABLES = Object.freeze(['obs_records', 'verification_stations', 'forecast_points', 'engine_runs', 'bom_forecasts', 'local_reports', 'api_usage']);

function deepFreeze(o) { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const v of Object.values(o)) deepFreeze(v); } return o; }

// Load-time audit of every definition: one SELECT, no statement separator, no write keyword, allowlisted tables only.
for (const [name, d] of Object.entries(DEFS)) {
  const sql = d.sql(d.params.includes('stations') ? 3 : 0);
  if (!/^SELECT\s/i.test(sql) || sql.includes(';') || WRITE.test(sql)) throw new Error(`evidence query ${name} is not a single read`);
  for (const t of d.tables) if (!ALLOWED_TABLES.includes(t)) throw new Error(`evidence query ${name} uses table ${t}`);
  const from = [...sql.matchAll(/\b(?:FROM|JOIN)\s+([a-z_]+)/gi)].map(m => m[1]);
  for (const t of from) if (!d.tables.includes(t)) throw new Error(`evidence query ${name} reads undeclared table ${t}`);
}
export const QUERIES = deepFreeze(Object.fromEntries(Object.entries(DEFS).map(([k, d]) => [k, { modes: d.modes, purpose: d.purpose, tables: d.tables, fields: d.fields, params: d.params }])));

function validate(def, params) {
  if (params === null || typeof params !== 'object' || Array.isArray(params) || Object.getPrototypeOf(params) !== Object.prototype) throw new Error('parameters must be a plain object');
  const keys = Object.keys(params);
  for (const k of keys) if (!def.params.includes(k)) throw new Error(`unexpected parameter ${k}`);
  const out = [];
  for (const k of def.params) {
    const spec = P[k], v = params[k];
    if (spec.type === 'list') {
      if (!Array.isArray(v) || v.length < 1 || v.length > spec.max || !v.every(x => typeof x === 'string' && spec.re.test(x))) throw new Error(`invalid ${k}`);
      out.push(...v);
    } else {
      if (typeof v !== 'string' || !spec.re.test(v)) throw new Error(`invalid ${k}`);
      out.push(v);
    }
  }
  return out;
}

/**
 * @param {object} db a D1-compatible handle to the production database (held privately; never exposed)
 * @param {{mode:'independent'|'verification'|'operations', cutoffUtc?:string, onQuery?:(name:string)=>void}} o
 *   cutoffUtc: in independent mode, nothing timed after this instant can be read (no outcome leakage).
 */
export function evidenceReader(db, { mode, cutoffUtc, onQuery } = {}) {
  if (!['independent', 'verification', 'operations'].includes(mode)) throw new Error('mode required');
  if (mode === 'independent' && !(typeof cutoffUtc === 'string' && ISO.test(cutoffUtc))) throw new Error('independent mode needs a data cut-off');
  const reader = {
    mode,
    cutoffUtc: cutoffUtc ?? null,
    list: () => Object.keys(QUERIES).filter(k => QUERIES[k].modes.includes(mode)),
    async query(name, params) {
      if (typeof name !== 'string' || !Object.prototype.hasOwnProperty.call(DEFS, name)) throw new Error(`no such evidence query: ${String(name)}`);
      const def = DEFS[name];
      if (!def.modes.includes(mode)) throw new Error(`${name} is not available in ${mode} mode`);
      const args = validate(def, params);
      if (mode === 'independent') {
        if (def.cutoff === 'to_utc' && Date.parse(params.to_utc) > Date.parse(cutoffUtc)) throw new Error(`${name}: data after the cut-off ${cutoffUtc} cannot be read`);
      }
      const n = def.params.includes('stations') ? params.stations.length : 0;
      onQuery?.(name);
      const res = await db.prepare(def.sql(n)).bind(...args).all();
      let rows = (res?.results || []).map(r => Object.fromEntries(def.fields.map(f => [f, r[f] ?? null])));
      // Shared raw model rows: in independent mode only runs already AVAILABLE before the cut-off are visible.
      if (mode === 'independent' && def.cutoff === 'issued_before') rows = rows.filter(r => Date.parse(r.run_available_utc || r.issued_utc) <= Date.parse(cutoffUtc));
      return deepFreeze(rows);
    },
  };
  return Object.freeze(reader);
}
