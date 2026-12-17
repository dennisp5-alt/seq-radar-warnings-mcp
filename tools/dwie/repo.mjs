// Phase 6: Node-only file repository for the read-only investigation API (local preview, tests, tools). Every frozen
// record is checked against its FROZEN.json hash before it is served.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
const sha = (t) => createHash('sha256').update(t).digest('hex');

/** File-backed repository over the frozen records in the repository checkout. */
export function fileRepo(root, { observations = [], claims = {}, profiles = [], ledgerFile = null, bom = {} } = {}) {
  const dirOf = (id) => id === 'tgt-christmas-day-2026-5d7403fc' ? join(root, 'docs/dwie/christmas') : join(root, 'docs/dwie/targets', id);
  return {
    listTargets: () => readdirSync(join(root, 'docs/dwie/targets')).filter(f => /^tgt-.*\.json$/.test(f)).sort().map(f => JSON.parse(readFileSync(join(root, 'docs/dwie/targets', f), 'utf8'))),
    target: (id) => { const p = join(root, 'docs/dwie/targets', `${id}.json`); if (!/^tgt-[a-z0-9-]+$/.test(id) || !existsSync(p)) throw new Error(`unknown target ${id}`); return JSON.parse(readFileSync(p, 'utf8')); },
    versions: (id) => { const p = join(dirOf(id), 'FROZEN.json'); return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')).versions : []; },
    record: (id, version) => {
      const f = (existsSync(join(dirOf(id), 'FROZEN.json')) ? JSON.parse(readFileSync(join(dirOf(id), 'FROZEN.json'), 'utf8')).versions : []).find(v => v.version === version);
      if (!f) throw new Error(`no frozen version ${version} for ${id}`);
      const text = readFileSync(join(dirOf(id), `investigation-${version}.json`), 'utf8');
      if (sha(text) !== f.json_sha256) throw new Error(`investigation ${version} does not match its frozen hash`);
      return { inv: JSON.parse(text), frozen: f };
    },
    ledger: () => ledgerFile && existsSync(ledgerFile) ? JSON.parse(readFileSync(ledgerFile, 'utf8')) : null,
    // Phase 7B: report15-2 presentation annotations (derived from manifest-verified raw files; null when not recorded)
    annotations: (id, version) => { const p = join(root, 'docs/dwie/phase7b/annotations', `${id}-${version}.json`); return /^tgt-[a-z0-9-]+$/.test(id) && /^v\d+$/.test(version) && existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null; },
    observations: () => observations, claims: (id) => claims[id] ?? [], profiles: () => profiles, bom: (id, version) => bom[`${id}:${version}`] ?? null,
  };
}

