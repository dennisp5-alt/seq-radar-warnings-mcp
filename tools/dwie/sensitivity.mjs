// Phase 3 sensitivity studies (exploratory dataset only; the hold-out from 12 Dec AEST is excluded).
// The parcel library is used unchanged: every case perturbs the INPUT profile, or (mixed-layer depth) forms a layer
// mean in this script and lifts it with the library's own liftParcel.
// Usage: node tools/dwie/sensitivity.mjs /tmp/p2 > docs/dwie/phase3/sensitivity-exploratory.json
import { readFileSync } from 'node:fs';
import { buildProfileV2, parcelsV2 } from '../../candidate/v2/profile.js';
import { entrainingCape } from '../../candidate/v3/initiation.js';
import { liftParcel, mixingRatio } from '../../candidate/parcel.js';

const HOLDOUT_START_UTC = '2026-12-11T14:00Z';     // 12 Dec 00:00 AEST
const AFTERNOON_UTC = new Set(['03', '06']);        // 1 pm and 4 pm AEST
const FULL = [1000, 925, 850, 700, 600, 500, 400, 300, 250, 200];
const COARSE = [1000, 925, 850, 700, 500, 300, 200];
const KAPPA = 0.2857;

const dir = process.argv[2];
const rows = JSON.parse(readFileSync(`${dir}/rows.json`, 'utf8')), keys = JSON.parse(readFileSync(`${dir}/keys.json`, 'utf8'));
const clone = h => JSON.parse(JSON.stringify(h));
const set = (h, k, f) => { if (h[k]?.[0] != null) h[k][0] = f(h[k][0]); return h; };

function run(h, elev, levels = FULL) {
  const prof = buildProfileV2(h, 0, elev, { levels });
  if (!prof.ok) return null;
  const pc = parcelsV2(prof);
  if (!pc.ok) return null;
  const P = pc.parcels;
  let ent = null; try { ent = entrainingCape(prof, 0); } catch { ent = null; }
  return { prof, sb: P.sb?.cape_jkg ?? null, sb_cin: P.sb?.cin_jkg ?? null, ml: P.ml?.cape_jkg ?? null, ml_cin: P.ml?.cin_jkg ?? null,
    mu: P.mu?.cape_jkg ?? null, mu_start: P.mu?.start_hpa ?? null, ent: ent?.entraining_jkg ?? null, below: pc.below_ground ?? prof.below_ground ?? [] };
}

// Mixed layer of a chosen depth: pressure-weighted mean θ and mixing ratio on the library's 5 hPa grid, lifted with
// the library's liftParcel (same method as parcelsV2's 100 hPa layer).
function mlDepth(prof, depth) {
  const G = prof._grid, top = prof.p_sfc_hpa - depth;
  if (!G || G.p.at(-1) >= top) return null;
  let th = 0, r = 0, w = 0;
  for (let j = 0; j < G.p.length - 1; j++) {
    const a = G.p[j], b = Math.max(G.p[j + 1], top); if (a <= top) break; const dp = a - b;
    th += ((G.t[j] + 273.15) * Math.pow(1000 / G.p[j], KAPPA)) * dp; r += G.r[j] * dp; w += dp;
  }
  th /= w; r /= w;
  const p0 = prof.p_sfc_hpa, T = th * Math.pow(p0 / 1000, KAPPA) - 273.15;
  // invert the mixing ratio for the dew point (bisection on the library's mixingRatio)
  let lo = -60, hi = T; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; const mr = mixingRatio(p0, m); if (mr === null || mr > r) hi = m; else lo = m; }
  const x = liftParcel(prof, p0, T, Math.min(lo, T));
  return x.cape_jkg;
}

const q = (a, p) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); if (!s.length) return null; const i = (s.length - 1) * p, f = Math.floor(i); return Math.round(s[f] + (s[Math.ceil(i)] - s[f]) * (i - f)); };
const summary = d => ({ n: d.filter(Number.isFinite).length, median: q(d, 0.5), p10: q(d, 0.1), p90: q(d, 0.9), abs_p90: q(d.map(Math.abs), 0.9) });
const crosses = (a, b, t = 500) => a.filter((x, k) => Number.isFinite(x) && Number.isFinite(b[k]) && (x >= t) !== (b[k] >= t)).length;

const cases = {};
const add = (name, base, val) => { (cases[name] ??= { base: [], val: [] }); cases[name].base.push(base); cases[name].val.push(val); };
const index = new Map(rows.map((r, n) => [`${r.id.split('|')[0]}|${r.id.split('|')[1]}|${r.id.split('|')[3]}|${keys[n].valid}`, { r, n }]));
const below = {}, used = { rows: 0, excluded_holdout: 0, not_afternoon: 0, no_profile: 0 };

for (let n = 0; n < rows.length; n++) {
  const r = rows[n], valid = keys[n].valid, [model, init, , station] = r.id.split('|');
  if (valid >= HOLDOUT_START_UTC) { used.excluded_holdout++; continue; }
  if (!AFTERNOON_UTC.has(valid.slice(11, 13))) { used.not_afternoon++; continue; }
  const b = run(r.h, r.elevation);
  if (!b) { used.no_profile++; continue; }
  used.rows++;
  (below[station] ??= { rows: 0, with_below_ground: 0, levels: {} }); below[station].rows++;
  if (b.below.length) { below[station].with_below_ground++; for (const p of b.below) below[station].levels[p] = (below[station].levels[p] || 0) + 1; }
  for (const [name, f] of [['surface T +1 °C', h => set(h, 'temperature_2m', x => x + 1)], ['surface T −1 °C', h => set(h, 'temperature_2m', x => x - 1)],
    ['surface Td +1 °C', h => set(h, 'dew_point_2m', x => x + 1)], ['surface Td −1 °C', h => set(h, 'dew_point_2m', x => x - 1)], ['surface Td −2 °C', h => set(h, 'dew_point_2m', x => x - 2)]]) {
    const v = run(f(clone(r.h)), r.elevation); add(`${name}: SB CAPE`, b.sb, v?.sb ?? null); add(`${name}: ML CAPE`, b.ml, v?.ml ?? null);
  }
  for (const d of [50, 150]) add(`mixed layer ${d} vs 100 hPa: ML CAPE`, b.ml, mlDepth(b.prof, d));
  const c = run(r.h, r.elevation, COARSE); add('7 vs 10 pressure levels: SB CAPE', b.sb, c?.sb ?? null); add('7 vs 10 pressure levels: MU CAPE', b.mu, c?.mu ?? null);
  const md = clone(r.h); for (const p of [925, 850]) set(md, `dew_point_${p}hPa`, x => x - 2);
  const mv = run(md, r.elevation); add('shallower moisture (Td 925/850 −2 °C): ML CAPE', b.ml, mv?.ml ?? null); add('shallower moisture (Td 925/850 −2 °C): MU CAPE', b.mu, mv?.mu ?? null);
  const dry = clone(r.h); for (const p of [700, 600, 500]) set(dry, `dew_point_${p}hPa`, x => x - 5);
  const dv = run(dry, r.elevation); add('mid-level drying (Td 700–500 −5 °C): SB CAPE', b.sb, dv?.sb ?? null); add('mid-level drying (Td 700–500 −5 °C): entraining CAPE', b.ent, dv?.ent ?? null);
  add('parcel origin: MU − SB CAPE', b.sb, b.mu); add('parcel origin: ML − SB CAPE', b.sb, b.ml); add('parcel origin: SB CIN vs ML CIN', b.sb_cin, b.ml_cin);
  // Interpolation: 03 UTC from the 00 and 06 UTC native steps of the same run (only where 03 UTC is native).
  if (valid.slice(11, 13) === '03') {
    const k = (hh) => index.get(`${model}|${init}|${station}|${valid.slice(0, 11)}${hh}:00Z`);
    const a = k('00'), z = k('06');
    if (a && z) {
      const h = clone(r.h); for (const key of Object.keys(h)) { const x0 = a.r.h[key]?.[0], x1 = z.r.h[key]?.[0]; h[key] = [Number.isFinite(x0) && Number.isFinite(x1) && !/direction/.test(key) ? (x0 + x1) / 2 : null]; }
      const iv = run(h, r.elevation); add('interpolated 03 UTC (mean of 00/06) vs native: SB CAPE', b.sb, iv?.sb ?? null);
    }
  }
}

const out = { dataset: 'dwie-p2-v1 (exploratory; hold-out from 12 Dec AEST excluded)', created_utc: new Date().toISOString().slice(0, 16) + 'Z',
  method: 'Library unchanged; inputs perturbed one at a time. Afternoon steps only (03 and 06 UTC). Differences are perturbed minus base, J/kg. "crosses_500" counts cases that change side of 500 J/kg.',
  rows: used, below_ground: below, cases: {} };
for (const [name, { base, val }] of Object.entries(cases)) {
  const d = base.map((x, k) => Number.isFinite(x) && Number.isFinite(val[k]) ? val[k] - x : NaN);
  out.cases[name] = { ...summary(d), crosses_500: crosses(base, val), lost: val.filter((x, k) => Number.isFinite(base[k]) && !Number.isFinite(x)).length };
}
console.log(JSON.stringify(out, null, 1));
