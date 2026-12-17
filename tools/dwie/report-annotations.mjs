#!/usr/bin/env node
// Phase 7B report audit: presentation annotations for report15-2, derived from the raw files named in a frozen
// version's source manifest. Read-only: every raw file is checked against its manifest SHA-256 first, nothing is
// fetched, and the frozen investigation is not modified. Output: docs/dwie/phase7b/annotations/<target>-<version>.json
// Usage: node tools/dwie/report-annotations.mjs <target-id> <version>
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const [target, version] = process.argv.slice(2);
if (!target || !version) { console.error('usage: report-annotations.mjs <target> <version>'); process.exit(2); }
const invPath = target === 'tgt-christmas-day-2026-5d7403fc' ? `docs/dwie/christmas/investigation-${version}.json` : `docs/dwie/targets/${target}/investigation-${version}.json`;
const inv = JSON.parse(readFileSync(join(ROOT, invPath), 'utf8'));
const tgt = JSON.parse(readFileSync(join(ROOT, `docs/dwie/targets/${target}.json`), 'utf8'));
if (!Array.isArray(inv.source_manifest)) { console.error(`${version} has no source manifest; no annotations`); process.exit(1); }

const verified = (file) => {
  const m = inv.source_manifest.find(x => x.file === file); if (!m) throw new Error(`${file} not in the manifest`);
  const buf = readFileSync(join(ROOT, file)), h = createHash('sha256').update(buf).digest('hex');
  if (h !== m.sha256) throw new Error(`${file}: SHA-256 ${h} differs from the manifest ${m.sha256}`);
  return JSON.parse(file.endsWith('.gz') ? gunzipSync(buf).toString() : buf.toString());
};
const aest = (utc) => new Date(Date.parse(utc.replace(/Z?$/, 'Z')) + 10 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
const aestDay = (utc) => aest(utc).slice(0, 10);

const detRawFile = inv.source_manifest.map(m => m.file).find(f => /-raw-\d+\.json\.gz$/.test(f) && !/ens-raw/.test(f));
const raw = verified(detRawFile), places = tgt.places.map(p => p.id), out = { target, version, rule: 'presentation annotations from manifest-verified raw files; frozen values unchanged', source: detRawFile, deterministic: {} };
for (const [id, r] of Object.entries(raw)) {
  if (!r.main) continue;
  const mains = Array.isArray(r.main) ? r.main : [r.main], per = {};
  mains.forEach((b, k) => {
    const h = b.hourly, t = h.time, pl = places[k]; per[pl] = {};
    for (const d of tgt.days_aest) {
      const ix = t.map((x, i) => [x, i]).filter(([x]) => aestDay(x) === d).map(([, i]) => i);
      const at = (key, i) => Number.isFinite(h[key]?.[i]) ? h[key][i] : null;
      const argmax = (key) => ix.filter(i => at(key, i) !== null).reduce((a, i) => a === null || h[key][i] > h[key][a] ? i : a, null);
      const ic = argmax('cape'), id2 = argmax('dew_point_2m');
      per[pl][d] = { steps: ix.length, first_step_aest: ix.length ? aest(t[ix[0]]) : null, last_step_aest: ix.length ? aest(t[ix.at(-1)]) : null,
        cape_max: ic === null ? null : { value: h.cape[ic], aest: aest(t[ic]), dew_point_c_then: at('dew_point_2m', ic) },
        dew_point_max: id2 === null ? null : { value: h.dew_point_2m[id2], aest: aest(t[id2]), cape_then: at('cape', id2) } };
    }
  });
  const off = r.offshore ? (Array.isArray(r.offshore) ? r.offshore : [r.offshore]) : [];
  out.deterministic[id] = { places: per, offshore_window: off.length ? { first_step_aest: aest(off[0].hourly.time[0]), last_step_aest: aest(off[0].hourly.time.at(-1)), steps: off[0].hourly.time.length } : null };
}
const dir = join(ROOT, 'docs/dwie/phase7b/annotations'); mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, `${target}-${version}.json`), JSON.stringify(out, null, 1) + '\n');
console.log(`wrote ${target}-${version}.json from ${detRawFile} (checksum verified)`);
