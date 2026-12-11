// Gridded and sounding parcels for the synoptic prototype, using the existing validated Stage 4 / addendum code
// unchanged (candidate/v2/profile.js, candidate/v3/initiation.js). Reads a JSON array of
// {id, h: {open-meteo style single-hour fields as one-element arrays}, elevation} and writes the results.
// Usage: node tools/synoptic/parcels.mjs in.json out.json [--samples]
import fs from 'node:fs';
import { buildProfileV2, parcelsV2, hailGrowthZone } from '../../candidate/v2/profile.js';
import { mixedLayerMetpy, stableLayers, convectiveTemperature, entrainingCape, aboveLfc } from '../../candidate/v3/initiation.js';

const [,, inp, outp, flag] = process.argv;
const rows = JSON.parse(fs.readFileSync(inp, 'utf8'));
const keepSamples = flag === '--samples';
const r1 = x => (x === null || x === undefined || !Number.isFinite(x)) ? null : Math.round(x * 10) / 10;
const out = rows.map(({ id, h, elevation, levels }) => {
  // levels: the model's own pressure levels (GFS has 21 between 1000 and 100 hPa, ECMWF open data 12)
  const prof = buildProfileV2(h, 0, elevation, levels ? { levels } : undefined);
  if (!prof.ok) return { id, ok: false, reason: prof.reason };
  const pc = parcelsV2(prof);
  if (!pc.ok) return { id, ok: false, reason: pc.reason };
  const ml = mixedLayerMetpy(prof);
  let st = null, tc = null;
  try { st = stableLayers(prof); } catch { st = null; }
  try { tc = convectiveTemperature(prof); } catch { tc = null; }
  let ent = null, above = null;
  try { ent = entrainingCape(prof, 0); } catch { ent = null; }
  let hgz = null; try { hgz = hailGrowthZone(pc); } catch { hgz = null; }
  try { above = aboveLfc(pc.samples.sb, pc.parcels.sb.lfc_hpa, pc.parcels.sb.el_hpa); } catch { above = null; }
  const P = pc.parcels, pick = k => P[k] ? {
    cape: r1(P[k].cape_jkg), cin: r1(P[k].cin_jkg), lcl: r1(P[k].lcl_hpa), lfc: r1(P[k].lfc_hpa), el: r1(P[k].el_hpa),
    start: P[k].start_hpa, truncated: P[k].truncated } : null;
  const res = { id, ok: true, p_sfc: pc.p_sfc_hpa, levels_used: pc.levels_used, below_ground: pc.below_ground,
    sb: pick('sb'), mu: pick('mu'), ml_stage4: pick('ml'),
    ml: ml ? { cape: r1(ml.cape_jkg), cin: r1(ml.cin_jkg), lcl: r1(ml.lcl_hpa), lfc: r1(ml.lfc_hpa), el: r1(ml.el_hpa), truncated: ml.truncated } : null,
    stable_layers: st, convective_temperature: tc, entraining_sb: ent, above_lfc_sb: above, hail_growth_zone: hgz,
    profile: prof.levels.map(l => ({ p: r1(l.p), t: r1(l.t), td: r1(l.td), z: Math.round(l.z), ws: r1(l.ws), wd: r1(l.wd), src: l.src })) };
  if (keepSamples) res.samples = Object.fromEntries(Object.entries(pc.samples).map(([k, s]) => [k, s.map(x => [r1(x.p), r1(x.Tp)])]));
  return res;
});
fs.writeFileSync(outp, JSON.stringify(out));
console.log(`parcels: ${out.filter(x => x.ok).length}/${out.length} profiles`);
