// Exports the exact profile inputs used by the stage D–F checks (docs/dwie/atmos/cases.json), so MetPy
// (tools/dwie/atmos_reference.py) and dwie/atmos.js are compared on identical data. Model data only (14 Dec capture).
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { profilePoints, stormMotions } from '../../dwie/atmos.js';
const raw = JSON.parse(gunzipSync(readFileSync('docs/dwie/live/profiles-raw-202612140735.json.gz')));
const LEVELS = [1000, 925, 850, 700, 600, 500, 400, 300, 250, 200];
const pick = [['ecmwf_ifs025|toowoomba', '06:00'], ['gfs_seamless|mooloolah_valley', '04:00'], ['gfs_seamless|toowoomba', '18:00'], ['ecmwf_ifs025|mooloolah_valley', '06:00']];
const cases = [];
for (const [key, hhmm] of pick) {
  const r = raw[key]; if (!r) { console.error('missing', key); continue; }
  const i = r.times.findIndex(t => t.slice(11, 16) === hhmm);
  const { pts, wpts } = profilePoints(r.hourly, i, { elevation: r.elevation, levels: LEVELS });
  const m = stormMotions(wpts, r.elevation).bunkers_left;
  cases.push({ id: `${key}@${r.times[i]}`, elevation: r.elevation, pts, wpts, motion: m.available ? { u: m.u, v: m.v } : null });
}
writeFileSync('docs/dwie/atmos/cases.json', JSON.stringify({ note: 'Inputs for the MetPy cross-check of dwie/atmos.js; Open-Meteo model profiles from docs/dwie/live/profiles-raw-202612140735.json.gz (model data, not observations).', cases }, null, 1));
console.log(cases.map(c => `${c.id}: ${c.pts.length} thermo points, ${c.wpts.length} wind points, motion ${c.motion ? 'yes' : 'no'}`).join('\n'));
