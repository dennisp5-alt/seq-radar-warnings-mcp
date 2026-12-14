// DWIE live station observations (Phase 2A, owner-approved 14 Dec 2026): controlled, read-only retrieval of current
// BOM automatic weather station readings at investigation time. Production's twice-daily archive and its schedule
// are untouched; this never writes to production.
//
// Every reading carries its observation time AND its retrieval time, a source tag ('live_bom', distinct from the
// production archive's 'archive'), and quality-control flags. Readings after the investigation cut-off are dropped
// before anything else sees them. An unavailable or stale station is recorded as unavailable: never as quiet weather.
// BOM data are for personal, non-commercial use under BOM's copyright terms: raw readings are kept with the
// investigation in the local DWIE database, and only summaries (freshness, coverage, QC counts) are published.

export const STATIONS = Object.freeze({
  toowoomba: '95551', wellcamp: '99435', oakey: '94552', gatton: '94562', anduramba: '99128', warwick: '94555', amberley: '94568',
  dalby: '94542', kingaroy: '94549', archerfield: '94575', brisbanecity: '94576', greenbank: '94419', beaudesert: '95575',
  brisbane: '94578', applethorpe: '94553', sunshine: '94569', nambour: '95572',
});
export const USER_AGENT = 'SEQWeatherIntelligence-DWIE/0.2 (personal non-commercial research; read-only; +https://github.com/dennisp5-alt)';
export const feedUrls = (wmo) => [`https://www.bom.gov.au/fwo/IDQ60801/IDQ60801.${wmo}.json`, `https://reg.bom.gov.au/fwo/IDQ60801/IDQ60801.${wmo}.json`];
export const CACHE_TTL_MS = 10 * 60e3;       // BOM updates every 10-30 min; one read per station per 10 min at most

const num = (v) => (v === null || v === undefined || v === '' || v === '-' || !Number.isFinite(Number(v)) ? null : Number(v));
const bomTime = (raw) => { const m = String(raw || '').match(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?$/); return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] || '00'}Z` : null; };

/** Parse BOM JSON rows → readings, oldest first, with retrieval time and source tag. */
export function parseFeed(body, { station, retrievedUtc }) {
  const rows = body?.observations?.data;
  if (!Array.isArray(rows)) return [];
  return rows.map(d => ({ station, source: 'live_bom', time_utc: bomTime(d.aifstime_utc), retrieved_utc: retrievedUtc,
    temperature_c: num(d.air_temp), dew_point_c: num(d.dewpt), relative_humidity_percent: num(d.rel_hum), wind_kmh: num(d.wind_spd_kmh), wind_dir: d.wind_dir || null,
    gust_kmh: num(d.gust_kmh), rain_since_9am_mm: num(d.rain_trace), pressure_msl_hpa: num(d.press_msl), latitude: num(d.lat), longitude: num(d.lon) }))
    .filter(r => r.time_utc).sort((a, b) => a.time_utc.localeCompare(b.time_utc));
}

/** Quality control. Flags are added; values are never altered. A reading with any 'reject' flag is not used. */
export function qualityControl(readings, { retrievedUtc }) {
  const out = [];
  let prev = null;
  for (const r of readings) {
    const f = [];
    const age = (Date.parse(retrievedUtc) - Date.parse(r.time_utc)) / 60e3;
    if (age < -5) f.push('reject:future_time');
    if (r.temperature_c !== null && (r.temperature_c < -10 || r.temperature_c > 50)) f.push('reject:temperature_range');
    if (r.dew_point_c !== null && (r.dew_point_c < -30 || r.dew_point_c > 35)) f.push('reject:dew_point_range');
    if (r.temperature_c !== null && r.dew_point_c !== null && r.dew_point_c > r.temperature_c + 0.5) f.push('reject:dew_point_above_temperature');
    if (r.relative_humidity_percent !== null && (r.relative_humidity_percent < 0 || r.relative_humidity_percent > 100)) f.push('reject:humidity_range');
    if (r.pressure_msl_hpa !== null && (r.pressure_msl_hpa < 950 || r.pressure_msl_hpa > 1050)) f.push('reject:pressure_range');
    if (r.gust_kmh !== null && r.wind_kmh !== null && r.gust_kmh < r.wind_kmh) f.push('suspect:gust_below_mean_wind');
    if (r.gust_kmh !== null && r.gust_kmh > 250) f.push('reject:gust_range');
    if (prev && r.time_utc === prev.time_utc) f.push('reject:duplicate_time');
    if (prev && r.temperature_c !== null && prev.temperature_c !== null) {
      const mins = (Date.parse(r.time_utc) - Date.parse(prev.time_utc)) / 60e3;
      if (mins > 0 && mins <= 30 && Math.abs(r.temperature_c - prev.temperature_c) > 8) f.push('suspect:temperature_jump');
      if (mins > 0 && mins <= 30 && prev.dew_point_c !== null && r.dew_point_c !== null && Math.abs(r.dew_point_c - prev.dew_point_c) > 8) f.push('suspect:dew_point_jump');
    }
    if (r.temperature_c === null && r.dew_point_c === null && r.pressure_msl_hpa === null) f.push('reject:no_values');
    out.push({ ...r, qc: f, usable: !f.some(x => x.startsWith('reject')) });
    prev = r;
  }
  return out;
}

/** Freshness and coverage of one station, as seen at retrieval. */
export function freshness(readings, { retrievedUtc, hours = 24 }) {
  if (!readings.length) return { status: 'unavailable', note: 'no readings: NOT evidence of quiet weather' };
  const latest = readings.at(-1);
  const age = Math.round((Date.parse(retrievedUtc) - Date.parse(latest.time_utc)) / 60e3);
  const since = Date.parse(retrievedUtc) - hours * 3600e3;
  const slots = new Set(readings.filter(r => Date.parse(r.time_utc) >= since && r.usable !== false).map(r => Math.floor(Date.parse(r.time_utc) / 1800e3)));
  const expected = hours * 2;
  const gaps = [];
  for (let k = 1; k < readings.length; k++) { const g = (Date.parse(readings[k].time_utc) - Date.parse(readings[k - 1].time_utc)) / 60e3; if (g > 45) gaps.push({ after: readings[k - 1].time_utc, minutes: Math.round(g) }); }
  return { status: age <= 45 ? 'fresh' : age <= 120 ? 'late' : 'stale', latest_utc: latest.time_utc, age_minutes: age,
    half_hours_covered: slots.size, half_hours_expected: expected, coverage_percent: Math.round(100 * slots.size / expected), gaps_over_45_min: gaps.length, longest_gap_minutes: gaps.length ? Math.max(...gaps.map(g => g.minutes)) : 0 };
}

/** Readings an investigation may use: usable, observed at or before the cut-off. Later ones are dropped, not hidden. */
export function forInvestigation(readings, cutoffUtc) {
  const c = Date.parse(cutoffUtc);
  return readings.filter(r => r.usable !== false && Date.parse(r.time_utc) <= c);
}

/** Simple time-limited cache (per process; the DWIE database keeps the readings with each investigation). */
export class ObservationCache {
  constructor(now = () => Date.now()) { this.now = now; this.map = new Map(); }
  get(station) { const e = this.map.get(station); return e && this.now() - e.at < CACHE_TTL_MS ? e.value : null; }
  set(station, value) { this.map.set(station, { at: this.now(), value }); }
}

/** Read one station (cache first). Never throws: failures come back as status 'unavailable'. */
export async function readStation(key, { fetchImpl = fetch, cache, now = () => Date.now() } = {}) {
  const wmo = STATIONS[key];
  if (!wmo) return { station: key, status: 'unknown_station' };
  const hit = cache?.get(key); if (hit) return { ...hit, cache: 'hit' };
  const retrievedUtc = new Date(now()).toISOString().slice(0, 19) + 'Z';
  const errors = [];
  for (const url of feedUrls(wmo)) {
    try {
      const r = await fetchImpl(url, { headers: { accept: 'application/json', 'user-agent': USER_AGENT } });
      if (r.status !== 200) { errors.push(`${url}: HTTP ${r.status}`); continue; }
      const readings = qualityControl(parseFeed(await r.json(), { station: key, retrievedUtc }), { retrievedUtc });
      const res = { station: key, wmo, url, retrieved_utc: retrievedUtc, status: 'ok', readings, freshness: freshness(readings, { retrievedUtc }) };
      cache?.set(key, res);
      return { ...res, cache: 'miss' };
    } catch (e) { errors.push(`${url}: ${String(e?.message || e).slice(0, 80)}`); }
  }
  return { station: key, wmo, retrieved_utc: retrievedUtc, status: 'unavailable', errors, note: 'unavailable: NOT evidence of quiet weather' };
}
