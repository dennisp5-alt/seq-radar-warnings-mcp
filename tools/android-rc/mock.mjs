// Test-only proxy for the emulator check of the Now screen's rain attribution (CI only, never deployed).
// /api/observations for Sunshine Coast Airport and Brisbane Airport returns the scenario chosen with /__scenario;
// every other request goes to production unchanged. Timestamps are made relative to now, so freshness is real.
import http from 'node:http';
const PROD = 'https://seq-radar-warnings-mcp.dennisp5.workers.dev';
const PORT = Number(process.argv[2] || 8788);
let scenario = { sunshine: 'field', brisbane: 'own' };
const iso = m => new Date(Date.now() - m * 60e3).toISOString().replace(/\.\d+Z$/, 'Z');
const base = (station, label, wmo, wind, rain) => ({ status: 'ok', station, station_label: label, observed_utc: iso(3), observation_age_minutes: 3,
  latest: { time_utc: iso(3), station_name: label, temperature_c: 23.2, relative_humidity_percent: 85, dew_point_c: 20.5, wind_kmh: 9, gust_kmh: 15,
    wind_direction: wind, pressure_msl_hpa: 1012.1, rain_since_9am_mm: rain }, history: [], reporting_station: { key: station, wmo, label },
  data_type: 'BOM automatic weather station readings (not a numerical model)', test_fixture: true });
const alt = (station, label, wmo, value, mins) => ({ rain_since_9am_mm: { status: 'alternative_station', value_mm: value, station, station_label: label, wmo,
  observed_utc: iso(mins), observation_age_minutes: mins, source: `BOM automatic weather station ${label} (${wmo}), measured` } });
function observations(station) {
  if (station === 'sunshine') {
    const s = scenario.sunshine;
    if (s === 'field') return { ...base('sunshine', 'Sunshine Coast Airport', '94569', 'E', null), field_fallbacks: alt('nambour', 'Nambour', '95572', 8.4, 5) };
    if (s === 'stale-alt') return { ...base('sunshine', 'Sunshine Coast Airport', '94569', 'E', null), field_fallbacks: alt('nambour', 'Nambour', '95572', 8.4, 120) };
    if (s === 'recover') return base('sunshine', 'Sunshine Coast Airport', '94569', 'E', 9.0);
    if (s === 'zero') return { ...base('sunshine', 'Sunshine Coast Airport', '94569', 'E', 0), field_fallbacks: alt('nambour', 'Nambour', '95572', 8.4, 5) };
    if (s === 'station') { const r = base('nambour', 'Nambour', '95572', 'SE', 11.2);
      r.latest.station_name = 'Nambour (standing in for Sunshine Coast Airport)'; r.requested_station = 'sunshine';
      r.fallback = { active: true, requested_station: 'sunshine', requested_label: 'Sunshine Coast Airport', requested_wmo: '94569', reporting_station: 'nambour', reporting_label: 'Nambour', reporting_wmo: '95572' };
      return r; }
  }
  // Brisbane's station is Brisbane city from 22 Dec 2026; Brisbane Airport is its first alternative.
  if (station === 'brisbanecity') {
    if (scenario.brisbane === 'field') return { ...base('brisbanecity', 'Brisbane', '94576', 'NE', null), field_fallbacks: alt('brisbane', 'Brisbane Airport', '94578', 2.6, 5) };
    return base('brisbanecity', 'Brisbane', '94576', 'NE', 0.6);
  }
  return null;
}
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/__scenario') { for (const k of ['sunshine', 'brisbane']) if (url.searchParams.get(k)) scenario[k] = url.searchParams.get(k);
    res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(scenario)); }
  if (url.pathname === '/api/observations') { const o = observations(url.searchParams.get('station'));
    if (o) { console.log('mock', url.search, JSON.stringify(scenario)); res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(JSON.stringify(o)); } }
  try {
    const up = await fetch(PROD + url.pathname + url.search, { headers: { 'user-agent': 'seq-weather-android-rc-check' } });
    const body = Buffer.from(await up.arrayBuffer());
    res.writeHead(up.status, { 'content-type': up.headers.get('content-type') || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(body);
  } catch (e) { res.writeHead(502); res.end(String(e)); }
}).listen(PORT, '0.0.0.0', () => console.log('mock on', PORT));
