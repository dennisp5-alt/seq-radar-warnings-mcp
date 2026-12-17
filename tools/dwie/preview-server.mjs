// Phase 6: local-only experimental preview server. Serves dwie/preview/ and the read-only API at /api/v1/<method>.
// Binds to 127.0.0.1 by default (DWIE_PREVIEW_HOST=0.0.0.0 to reach it from an emulator via 10.0.2.2). Not deployed.
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, normalize } from 'node:path';
import { previewApi, buildBundle, ROOT } from './preview-data.mjs';

const api = previewApi(), PORT = +(process.env.DWIE_PREVIEW_PORT || 8790), HOST = process.env.DWIE_PREVIEW_HOST || '127.0.0.1';
const MAP = { overview: 'get_overview', evolution: 'get_evolution', diagnostics: 'get_diagnostics', soundings: 'get_soundings', maps: 'get_maps', observations: 'get_observations', tropical: 'get_tropical',
  claims: 'get_claims', bom: 'get_bom_comparison', report: 'get_report', sources: 'get_source_status', resources: 'get_resource_status', accuracy: 'get_accuracy', list: 'list_investigations', full: 'get_full' };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (req.method !== 'GET') { res.writeHead(405).end('read-only'); return; }
  if (u.pathname === '/api/v1/bundle') {   // the whole stored-record bundle (same builder as the static preview), for the Android app
    try { res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ...buildBundle({ nowUtc: new Date().toISOString() }), served_by: 'local experimental preview server' })); }
    catch (e) { res.writeHead(500, { 'content-type': 'application/json' }).end(JSON.stringify({ error: e.message })); }
    return;
  }
  const m = u.pathname.match(/^\/api\/v1\/([a-z]+)$/);
  if (m) {
    try { const fn = MAP[m[1]]; if (!fn) throw new Error('unknown endpoint');
      const args = Object.fromEntries([...u.searchParams].filter(([k]) => ['target', 'version', 'place', 'cursor', 'limit'].includes(k)));
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(api[fn](args)));
    } catch (e) { res.writeHead(400, { 'content-type': 'application/json' }).end(JSON.stringify({ error: e.message })); }
    return;
  }
  const p = normalize(join(ROOT, 'dwie/preview', u.pathname === '/' ? 'index.html' : u.pathname));
  if (!p.startsWith(join(ROOT, 'dwie/preview')) || !existsSync(p)) { res.writeHead(404).end('not found'); return; }
  res.writeHead(200, { 'content-type': TYPES[p.slice(p.lastIndexOf('.'))] ?? 'application/octet-stream' }).end(readFileSync(p));
}).listen(PORT, HOST, () => console.log(`DWIE experimental preview (local only): http://${HOST}:${PORT}/`));
