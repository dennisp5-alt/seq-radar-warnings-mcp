// Test-only local server for the Investigation emulator check (CI only, never deployed).
// Serves the frozen 27 Dec 2026 Toowoomba captures and answers everything else with a labelled "unavailable" body.
// It NEVER forwards to production, so the emulator check makes no request to the live Worker or its providers.
// GET /__count returns how many app requests it has served (used to prove investigation export makes none).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const PORT = Number(process.argv[2] || 8790);
const DIR = process.argv[3] || 'android-app/investigation/src/test/resources/captures/2026-12-27-toowoomba';
const MAP = { '/api/severe': 'severe', '/api/atmosphere': 'atmosphere', '/api/bom-forecast': 'bom_forecast', '/api/outlook': 'outlook',
  '/api/glance': 'glance', '/api/storm': 'forecast', '/api/observations': 'observations', '/api/warnings': 'warnings' };
let count = 0;
http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/__count') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ count })); }
  count++;
  const area = url.searchParams.get('area') || url.searchParams.get('station') || '';
  const name = MAP[url.pathname];
  console.log(`req ${count} ${url.pathname}${url.search}`);
  if (name && (area === 'toowoomba' || area === '')) {
    const body = fs.readFileSync(path.join(DIR, `${name}.json`));
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(body);
  }
  res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify({ status: 'unavailable', test_fixture: true, note: 'Not served by the investigation test server.' }));
}).listen(PORT, '0.0.0.0', () => console.log('fixture server on', PORT, DIR));
