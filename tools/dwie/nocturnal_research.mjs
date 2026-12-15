// Phase 4E: nocturnal and boundary-layer research on the exploratory profile set (development period only).
// Night (1 am, 4 am AEST): stable surface layers, elevated most-unstable parcels, 850 hPa low-level jet.
// Day (1 pm, 4 pm): diagnosed boundary-layer depth per model/station/time, exported for the GFS moisture strata.
// Usage: node tools/dwie/nocturnal_research.mjs /tmp/p2 /tmp/p4/bl.json > docs/dwie/phase4/nocturnal-research.json
import { readFileSync, writeFileSync } from 'node:fs';
import { periodOf } from '../../dwie/periods.js';
import { buildProfileV2, parcelsV2 } from '../../candidate/v2/profile.js';
import { diagnoseBoundaryLayer } from '../../dwie/parcelx.js';

const [, , dir, blOut] = process.argv;
const rows = JSON.parse(readFileSync(`${dir}/rows.json`, 'utf8')), keys = JSON.parse(readFileSync(`${dir}/keys.json`, 'utf8'));
const q = (a, p) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); if (!s.length) return null; const i = (s.length - 1) * p, f = Math.floor(i); return Math.round((s[f] + (s[Math.ceil(i)] - s[f]) * (i - f)) * 10) / 10; };
const night = {}, bl = {};
for (let n = 0; n < rows.length; n++) {
  const valid = keys[n].valid; if (periodOf(valid) !== 'development') continue;
  const hh = valid.slice(11, 13), r = rows[n], [model, init, , station] = r.id.split('|');
  const prof = buildProfileV2(r.h, 0, r.elevation); if (!prof.ok) continue;
  const pc = parcelsV2(prof);
  if (hh === '03' || hh === '06') { const d = diagnoseBoundaryLayer(prof); if (d.status === 'ok') bl[`${model}|${init}|${station}|${valid}`] = d.depth_m; continue; }
  if (hh !== '15' && hh !== '18') continue;
  const sfc = prof.levels[0], above = prof.levels.find(l => l.p <= sfc.p - 30);
  const stable = above ? above.t - sfc.t : null;   // > 0: temperature rises above the surface (inversion)
  const mu = pc.parcels.mu, sb = pc.parcels.sb, elevated = mu && mu.start_hpa < sfc.p - 25;
  const j850 = r.h.wind_speed_850hPa?.[0];
  const k = `${model}|${station}`; const o = (night[k] ??= { n: 0, inversion: 0, elevated_mu: 0, elevated_mu_cape_ge_250: 0, sb_cape_lt_50: 0, llj_ge_45kmh: 0, mu_cape: [] });
  o.n++; if (stable !== null && stable > 0) o.inversion++; if (elevated) { o.elevated_mu++; if (mu.cape_jkg >= 250) o.elevated_mu_cape_ge_250++; o.mu_cape.push(mu.cape_jkg); }
  if (sb.cape_jkg < 50) o.sb_cape_lt_50++; if (Number.isFinite(j850) && j850 >= 45) o.llj_ge_45kmh++;
}
writeFileSync(blOut, JSON.stringify(bl));
console.log(JSON.stringify({ dataset: 'dwie-p2-v1, development period only; night = 1 am and 4 am AEST', inversion_def: 'temperature 30+ hPa above the surface warmer than the 2 m temperature',
  elevated_def: 'most-unstable parcel starts more than 25 hPa above the surface', llj_def: '850 hPa wind ≥ 45 km/h (exploratory)',
  by_model_station: Object.fromEntries(Object.entries(night).map(([k, v]) => [k, { ...v, mu_cape: undefined, elevated_mu_cape_median: q(v.mu_cape, 0.5) }])), day_bl_records: Object.keys(bl).length }, null, 1));
