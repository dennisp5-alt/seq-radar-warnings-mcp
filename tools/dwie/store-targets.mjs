// Phase 5: load saved targets and frozen investigation versions into the DWIE shadow schema (local or emulator
// database only). Verifies each file against its frozen hash before loading; never writes a Cloudflare database.
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { compareVersions, persistenceChain, EVOLUTION_VERSION, numericMethod } from '../../dwie/evolution.js';

const sha = (x) => createHash('sha256').update(x).digest('hex');
/** db: node:sqlite DatabaseSync with 0001–0005 applied. series: [{target, dir}] where dir holds FROZEN.json and investigation-vN.json. */
export function loadTargets(db, series) {
  let versions = 0, evo = 0;
  for (const { target, dir } of series) {
    db.prepare('INSERT OR IGNORE INTO dwie_targets VALUES (?,?,?,?,?,0)').run(target.id, target.name, JSON.stringify(target), target.created_utc, 'saved');
    const frozen = JSON.parse(readFileSync(`${dir}/FROZEN.json`, 'utf8'));
    const docs = [];
    for (const f of frozen.versions) {
      const p = `${dir}/investigation-${f.version}.json`; if (!existsSync(p)) throw new Error(`${p} missing`);
      const text = readFileSync(p, 'utf8');
      if (sha(text) !== f.json_sha256) throw new Error(`${p} does not match its frozen hash`);
      const inv = JSON.parse(text); docs.push(inv);
      db.prepare('INSERT OR IGNORE INTO dwie_target_versions VALUES (?,?,?,?,?,?,?,?,?,?,0,0)').run(target.id, f.version, f.frozen_utc, f.json_sha256, f.md_sha256, f.builder_sha256 ?? null,
        numericMethod(inv), f.previous_version ?? docs.at(-2)?.version ?? null, JSON.stringify(f.model_cycles), JSON.stringify(inv.source_manifest ?? []));
      versions++;
    }
    const ins = db.prepare('INSERT OR IGNORE INTO dwie_evolution VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
    for (let k = 1; k < docs.length; k++) for (const pl of target.places.map(p => p.id)) {
      for (const r of compareVersions(docs[k - 1], docs[k], { place: pl, day: target.focus_day })) {
        ins.run(target.id, docs[k - 1].version, docs[k].version, pl, target.focus_day, r.kind, r.source, r.family ?? null, r.variable, r.from ?? null, r.to ?? null, r.delta ?? null, r.lead_h?.to ?? null, JSON.stringify(r.causes ?? []), r.classification, EVOLUTION_VERSION);
        evo++;
      }
    }
    const pers = db.prepare('INSERT OR REPLACE INTO dwie_target_persistence VALUES (?,?,?,?,?,?,?,?,?,?)');
    for (const pl of target.places.map(p => p.id)) {
      const c = persistenceChain(docs, { place: pl, day: target.focus_day });
      for (const s of c.per_source) pers.run(target.id, pl, target.focus_day, s.source, s.family, JSON.stringify(docs.map(d => d.version)), JSON.stringify(s.classes), s.flips.length, s.persistent ? 1 : 0, c.caution);
    }
  }
  return { versions, evolution_rows: evo };
}
