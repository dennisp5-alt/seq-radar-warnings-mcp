// Load ensemble window statistics from live-check results into a local SQLite copy of the DWIE shadow schema.
// Local only (node:sqlite); nothing is written to Cloudflare. Usage: node tools/dwie/store-ensembles.mjs <db.sqlite> <result.json> [...]
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { dwieStore, splitSql } from '../../dwie/store.js';
import { source } from '../../dwie/registry.js';
import { CAPABILITIES } from '../../dwie/capabilities.js';
const CLASS = (mm) => !Number.isFinite(mm) ? null : mm < 1 ? 'dry' : mm < 5 ? 'light' : mm < 25 ? 'wet' : 'heavy';

export function sqliteD1(file) {
  const db = new DatabaseSync(file);
  const stmt = (sql, args = []) => ({ bind: (...a) => stmt(sql, a), run: async () => db.prepare(sql).run(...args), all: async () => ({ results: db.prepare(sql).all(...args) }) });
  return { raw: db, prepare: sql => stmt(sql) };
}
export async function loadResults(d1, files) {
  const store = dwieStore(d1);
  for (const f of ['0001_dwie_shadow.sql', '0002_phase2.sql', '0003_phase3.sql']) await store.migrate(readFileSync(new URL(`../../dwie/migrations/${f}`, import.meta.url), 'utf8'));
  // 0004 adds columns (ALTER TABLE is not repeatable), so it runs once, recorded in dwie_migrations.
  const has4 = (await d1.prepare('SELECT COUNT(*) AS n FROM dwie_migrations WHERE version = 4').all()).results[0].n > 0;
  if (!has4) await store.migrate(readFileSync(new URL('../../dwie/migrations/0004_phase4.sql', import.meta.url), 'utf8'));
  let n = 0;
  for (const file of files) {
    const r = JSON.parse(readFileSync(file, 'utf8'));
    for (const [id, it] of Object.entries(r.items || {})) {
      if (it.kind !== 'ensemble' || it.status !== 'ok') continue;
      for (const [place, p] of Object.entries(it.places)) for (const w of Object.values(p.windows)) {
        if (!w.available) continue;
        await store.addEnsembleWindow({ source_id: id, family: it.family, init_utc: it.init_utc, retrieved_utc: r.started_utc, place, members_expected: source(id).members, research_only: it.research_only, window: w });
        // Phase 4 columns: missing members are recorded (never counted as dry), plus the median's rain class and source metadata.
        const c = CAPABILITIES[id];
        await d1.prepare('UPDATE dwie_ensemble_windows SET members_missing = ?, scenario_class = ?, source_meta_json = ? WHERE source_id = ? AND init_utc = ? AND place = ? AND window_label = ? AND retrieved_utc = ?')
          .bind(Math.max(0, (source(id).members ?? w.members) - w.members), CLASS(w.median_mm), JSON.stringify({ resolution: c?.resolution?.value ?? null, step_h: c?.step_h?.value ?? null, licence: c?.licence?.value ?? null }), id, it.init_utc, place, w.label, r.started_utc).run();
        n++;
      }
    }
  }
  return n;
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const [,, dbFile, ...files] = process.argv;
  const d1 = sqliteD1(dbFile); console.log('windows stored', await loadResults(d1, files));
}
