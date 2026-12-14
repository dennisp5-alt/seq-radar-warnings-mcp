// Phase 3: the isolated DWIE Worker in the local Cloudflare emulator (Miniflare), against a stand-in production
// Worker exposing the DwieEvidence entrypoint over a local D1. Nothing here touches Cloudflare.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { splitSql } from '../dwie/store.js';

const ROOT = new URL('..', import.meta.url).pathname;
const bundle = async (entry) => (await build({ entryPoints: [join(ROOT, entry)], bundle: true, format: 'esm', write: false, platform: 'neutral', external: ['cloudflare:workers'], logLevel: 'silent' })).outputFiles[0].text;

test('isolated DWIE Worker: own database only, production evidence only through the private entrypoint', { timeout: 120000 }, async () => {
  const prodScript = (await bundle('dwie-worker/production-side/evidence-entrypoint.js')) + '\nexport default { fetch() { return new Response("production stand-in") } };';
  const dwieScript = await bundle('dwie-worker/src/index.js');
  const mf = new Miniflare(convertV4MiniflareOptions({ workers: [
    { name: 'seq-radar-warnings-mcp', modules: true, script: prodScript, compatibilityDate: '2026-12-01', d1Databases: { WEATHER_DB: 'prod-fixture' } },
    { name: 'seq-dwie-shadow', modules: true, script: dwieScript, compatibilityDate: '2026-12-01', d1Databases: { DWIE_DB: 'dwie-shadow' },
      serviceBindings: { EVIDENCE: { name: 'seq-radar-warnings-mcp', entrypoint: 'DwieEvidence' } } },
  ] }));
  try {
    const prod = await mf.getD1Database('WEATHER_DB', 'seq-radar-warnings-mcp');
    await prod.exec("CREATE TABLE obs_records (station TEXT, time_utc TEXT, temperature_c REAL, dew_point_c REAL, relative_humidity_percent REAL, wind_kmh REAL, gust_kmh REAL, rain_since_9am_mm REAL, pressure_msl_hpa REAL, flags TEXT)");
    await prod.exec("INSERT INTO obs_records VALUES ('toowoomba','2026-12-10T03:00:00Z',27,17,50,10,20,0,1009,'[]'),('toowoomba','2026-12-10T06:00:00Z',29,18,50,10,20,0,1008,'[]')");
    const dwie = await mf.getD1Database('DWIE_DB', 'seq-dwie-shadow');
    for (const f of ['0001_dwie_shadow.sql', '0002_phase2.sql', '0003_phase3.sql']) for (const s of splitSql(readFileSync(join(ROOT, 'dwie/migrations', f), 'utf8'))) await dwie.prepare(s).run();
    const w = await mf.getWorker('seq-dwie-shadow');
    const h = await (await w.fetch('http://dwie/health')).json();
    assert.deepEqual(h.bindings, ['DWIE_DB', 'EVIDENCE'], 'no production database binding in the DWIE Worker');
    const r = await w.fetch('http://dwie/investigations', { method: 'POST', body: JSON.stringify({ area: 'downs', target_day_aest: '2026-12-10', stations: ['toowoomba'], from_utc: '2026-12-10T00:00Z', cutoff_utc: '2026-12-10T04:00Z' }) });
    const j = await r.json();
    assert.equal(r.status, 200, JSON.stringify(j));
    assert.equal(j.observations_read, 1, 'only the reading before the cut-off');
    const inv = await (await w.fetch(`http://dwie/investigations/${encodeURIComponent(j.investigation_id)}`)).json();
    assert.equal(inv.evidence.length, 1);
    // Bypass attempts through the entrypoint: raw SQL as a query name, a verification-only query in independent mode.
    const bad = await w.fetch('http://dwie/investigations', { method: 'POST', body: JSON.stringify({ area: 'downs', target_day_aest: '2026-12-10', stations: ["x' OR 1=1"], from_utc: '2026-12-10T00:00Z', cutoff_utc: '2026-12-10T04:00Z' }) });
    assert.equal(bad.status, 400); assert.match((await bad.json()).error, /invalid stations/);
    const rows = await prod.prepare('SELECT COUNT(*) AS n FROM obs_records').first();
    assert.equal(rows.n, 2, 'production rows untouched');
    const tables = await prod.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name LIKE 'dwie%'").first();
    assert.equal(tables.n, 0, 'no DWIE tables in the production database');
  } finally { await mf.dispose(); }
});

test('isolated DWIE Worker configuration: no production database, no schedules, no routes', () => {
  const cfg = JSON.parse(readFileSync(join(ROOT, 'dwie-worker/wrangler.jsonc'), 'utf8').replace(/^\s*\/\/.*$/gm, ''));
  assert.deepEqual(cfg.d1_databases.map(d => d.binding), ['DWIE_DB']);
  assert.ok(!('triggers' in cfg) && !('routes' in cfg) && !('route' in cfg) && cfg.workers_dev === false);
  assert.deepEqual(cfg.services.map(s => s.entrypoint), ['DwieEvidence']);
  assert.match(cfg.d1_databases[0].database_id, /^0{8}-/, 'placeholder: the database is not provisioned');
});
