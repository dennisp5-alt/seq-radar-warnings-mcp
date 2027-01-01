// Test-only local server for the deep-acquisition end-to-end check (CI only, never deployed).
//  - Ordinary app feeds: the frozen 27 Dec 2026 Toowoomba captures (as mock-fixtures.mjs); never forwarded anywhere.
//  - /api/deep-profile: forwarded to a LOCAL staging Worker (wrangler dev) chosen by the test mode:
//      live      -> http://localhost:8787 (DEEP_PROFILE=on, daily budget 200, live Open-Meteo)
//      exhausted -> http://localhost:8788 (DEEP_PROFILE=on, daily budget 0: every model refused, no upstream request)
//      malformed -> a truncated JSON body (no Worker)
//      fail      -> HTTP 502 (no Worker)
//  - GET /__mode?deep=<mode> switches; GET /__count returns {ordinary, deep}; a one-line summary of every deep response
//    (status, per-model status/source/weight, bytes) is logged. Full deep payloads are NOT written to disk.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const PORT = Number(process.argv[2] || 8790);
const DIR = process.argv[3] || 'android-app/investigation/src/test/resources/captures/2026-12-27-toowoomba';
const LOG = process.argv[4] || 'deep-responses.log';
const MAP = { '/api/severe': 'severe', '/api/atmosphere': 'atmosphere', '/api/bom-forecast': 'bom_forecast', '/api/outlook': 'outlook',
  '/api/glance': 'glance', '/api/storm': 'forecast', '/api/observations': 'observations', '/api/warnings': 'warnings' };
const UP = { live: 'http://localhost:8787', exhausted: 'http://localhost:8788' };
let ordinary = 0, deep = 0, mode = 'live';
const json = (res, code, body) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(typeof body === 'string' ? body : JSON.stringify(body)); };
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/__count') return json(res, 200, { ordinary, deep, mode });
  if (url.pathname === '/__mode') { mode = url.searchParams.get('deep') || 'live'; return json(res, 200, { mode }); }
  if (url.pathname === '/api/deep-profile') {
    deep++;
    if (mode === 'malformed') { fs.appendFileSync(LOG, `deep ${deep} mode=malformed served truncated JSON\n`); return json(res, 200, '{"contract":"deep-profile-1","status":"ok","models":['); }
    if (mode === 'fail') { fs.appendFileSync(LOG, `deep ${deep} mode=fail served HTTP 502\n`); return json(res, 502, { error: 'test source failure' }); }
    try {
      const t0 = Date.now(), r = await fetch(UP[mode] + url.pathname + url.search), body = await r.text();
      let s = ''; try { const j = JSON.parse(body); s = `status=${j.status} budget=${JSON.stringify(j.budget)} models=${(j.models || []).map(m => `${m.model}:${m.status}:${m.source ?? '-'}:${m.weighted ?? 0}:${m.run_init_utc ?? '-'}:${(m.steps || []).length}`).join(',')}`; } catch { s = 'unparseable'; }
      fs.appendFileSync(LOG, `deep ${deep} mode=${mode} http=${r.status} bytes=${Buffer.byteLength(body)} ms=${Date.now() - t0} ${s}\n`);
      return json(res, r.status, body);
    } catch (e) { fs.appendFileSync(LOG, `deep ${deep} mode=${mode} forward failed ${e.message}\n`); return json(res, 502, { error: 'staging worker unreachable' }); }
  }
  ordinary++;
  const area = url.searchParams.get('area') || url.searchParams.get('station') || '';
  const name = MAP[url.pathname];
  if (name && (area === 'toowoomba' || area === '')) return json(res, 200, fs.readFileSync(path.join(DIR, `${name}.json`), 'utf8'));
  return json(res, 200, { status: 'unavailable', test_fixture: true, note: 'Not served by the deep e2e test server.' });
}).listen(PORT, '0.0.0.0', () => console.log('deep e2e proxy on', PORT));
