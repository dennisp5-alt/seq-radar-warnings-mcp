// Run dwie/diagnostics.js over extracted archive profile rows (model category; archive steps are native 3-hourly).
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { profileDiagnostics } from '../../dwie/diagnostics.js';
const [,, dir] = process.argv;
const rows = JSON.parse(readFileSync(`${dir}/rows.json`, 'utf8')), keys = JSON.parse(readFileSync(`${dir}/keys.json`, 'utf8'));
const out = rows.map((r, n) => {
  const [model, init, lead, station, kind] = r.id.split('|');
  const res = profileDiagnostics(r.h, 0, { elevation: r.elevation, levels: r.levels, category: 'model', source: model, valid_utc: keys[n].valid, native: true });
  return { model, init, lead: Number(lead), station, src: kind, valid: keys[n].valid, grid_km: keys[n].grid_km, elevation_m: r.elevation, inputs: res.inputs, p_surface: res.p_surface, d: res.d };
});
writeFileSync(`${dir}/profiles.json.gz`, gzipSync(JSON.stringify(out)));
console.log('profiles', out.length, 'sb available', out.filter(x => x.d.sb.available).length);
