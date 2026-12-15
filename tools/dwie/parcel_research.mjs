// Phase 4B research: blml-1 parcels vs fixed-depth, surface-based, most-unstable and entraining parcels, and the SB
// dew-point envelope, on the exploratory dataset (dwie-p2-v1), development period only (dwie/periods.js).
// Usage: node tools/dwie/parcel_research.mjs /tmp/p2 > docs/dwie/phase4/parcel-research.json
import { readFileSync } from 'node:fs';
import { PERIODS, periodOf } from '../../dwie/periods.js';
import { parcelDiagnostics, sbEnvelope } from '../../dwie/parcelx.js';

const dir = process.argv[2];
const rows = JSON.parse(readFileSync(`${dir}/rows.json`, 'utf8')), keys = JSON.parse(readFileSync(`${dir}/keys.json`, 'utf8'));
const q = (a, p) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); if (!s.length) return null; const i = (s.length - 1) * p, f = Math.floor(i); return Math.round(s[f] + (s[Math.ceil(i)] - s[f]) * (i - f)); };
const sum = (d) => ({ n: d.filter(Number.isFinite).length, median: q(d, 0.5), p10: q(d, 0.1), p90: q(d, 0.9), abs_p90: q(d.map(Math.abs), 0.9) });
const counts = { development: 0, excluded: 0, holdout: 0, before_development: 0, not_afternoon: 0, unavailable: 0 };
const D = { blml_minus_ml100: [], ml50_minus_ml100: [], blml_minus_sb: [], mu_minus_sb: [], ent_minus_ml100: [], bl_depth_hpa: [], bl_depth_m: [],
  env_minus1: [], env_plus1: [], env_minus2: [], env_plus2: [], crosses500_1: 0, crosses500_2: 0 };
const byStation = {}, unavailableReasons = {};
for (let n = 0; n < rows.length; n++) {
  const valid = keys[n].valid, per = periodOf(valid); if (per !== 'development') { counts[per]++; continue; }
  if (!['03', '06'].includes(valid.slice(11, 13))) { counts.not_afternoon++; continue; }
  const r = rows[n], station = r.id.split('|')[3], model = r.id.split('|')[0];
  const d = parcelDiagnostics(r.h, 0, r.elevation);
  if (d.status !== 'ok') { counts.unavailable++; continue; }
  counts.development++;
  const P = d.parcels, ml = P.ml100?.cape_jkg;
  if (P.blml.status === 'ok') { D.blml_minus_ml100.push(P.blml.cape_jkg - ml); D.blml_minus_sb.push(P.blml.cape_jkg - P.sb.cape_jkg); D.bl_depth_hpa.push(d.boundary_layer.diagnosed.depth_hpa); D.bl_depth_m.push(d.boundary_layer.diagnosed.depth_m);
    (byStation[`${model}|${station}`] ??= []).push(d.boundary_layer.diagnosed.depth_m); }
  else unavailableReasons[P.blml.reason.replace(/\(\d+ hPa.*\)/, '(…)')] = (unavailableReasons[P.blml.reason.replace(/\(\d+ hPa.*\)/, '(…)')] || 0) + 1;
  if (P.ml50.status === 'ok') D.ml50_minus_ml100.push(P.ml50.cape_jkg - ml);
  D.mu_minus_sb.push(P.mu.cape_jkg - P.sb.cape_jkg);
  if (Number.isFinite(d.entraining_cape_jkg)) D.ent_minus_ml100.push(d.entraining_cape_jkg - ml);
  const e = d.sb_envelope, nom = e.nominal.sb_cape;
  D.env_minus1.push(e.perturbations[0].sb_cape - nom); D.env_plus1.push(e.perturbations[1].sb_cape - nom);
  if ((e.perturbations[0].sb_cape >= 500) !== (nom >= 500)) D.crosses500_1++;
  const e2 = sbEnvelope(r.h, 0, r.elevation, { deltas: [-2, 2] });   // development-only ±2 °C experiment
  D.env_minus2.push(e2.perturbations[0].sb_cape - nom); D.env_plus2.push(e2.perturbations[1].sb_cape - nom);
  if ((e2.perturbations[0].sb_cape >= 500) !== (nom >= 500)) D.crosses500_2++;
}
const bl = Object.fromEntries(Object.entries(byStation).map(([k, v]) => [k, { n: v.length, median_m: q(v, 0.5), p10_m: q(v, 0.1), p90_m: q(v, 0.9) }]));
console.log(JSON.stringify({ dataset: 'dwie-p2-v1 afternoon profiles (1 pm, 4 pm AEST), development period only', periods: PERIODS, method: 'blml-1 (dwie/parcelx.js)', counts,
  differences_jkg: Object.fromEntries(['blml_minus_ml100', 'ml50_minus_ml100', 'blml_minus_sb', 'mu_minus_sb', 'ent_minus_ml100', 'env_minus1', 'env_plus1', 'env_minus2', 'env_plus2'].map(k => [k, sum(D[k])])),
  sb_crossing_500_jkg: { td_minus1: D.crosses500_1, td_minus2: D.crosses500_2, of: counts.development },
  boundary_layer_depth: { hpa: sum(D.bl_depth_hpa), m: sum(D.bl_depth_m), by_model_station: bl, blml_unavailable: unavailableReasons } }, null, 1));
