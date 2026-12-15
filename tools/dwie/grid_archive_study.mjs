// Phase 4A: gridded diagnostics on archived development-period forecasts (ECMWF IFS and GFS original forecasts,
// sampled to the 0.5° SEQ grid by tools/dwie/archive_grid.py). Benchmark days only; hold-out never read.
// Usage: node tools/dwie/grid_archive_study.mjs /tmp/p4/seq.json > docs/dwie/phase4/grid-archive-benchmarks.json
import { readFileSync } from 'node:fs';
import { guardRecords } from '../../dwie/periods.js';
import { divergence, moistureFlux, troughAxis, pressureGradient, lowLevelJet, southerlyReach, dryIntrusion, frontalZone, ingredientOverlap, specificHumidity } from '../../dwie/spatial.js';

const BENCH = ['2026-11-16', '2026-11-21', '2026-11-25', '2026-11-26', '2026-12-05', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10'];
const CELLS = { toowoomba: [2, 2], lockyer: [3, 3], brisbane: [3, 4], sunshine_coast: [1, 4] };   // nearest 0.5° cells ([row, col])
const d = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const rows = guardRecords(d.rows, { purpose: 'development' });
const aest = v => new Date(Date.parse(v) + 10 * 3600e3), dayA = v => aest(v).toISOString().slice(0, 10), hourA = v => aest(v).getUTCHours();
const map2 = (a, b, f) => a.map((r, i) => r.map((x, j) => (x === null || b[i][j] === null) ? null : f(x, b[i][j])));
const rhFromQ = (q, t, p) => { if (q === null || t === null) return null; const e = q * p / (0.622 + 0.378 * q), es = 6.112 * Math.exp(17.67 * t / (t + 243.5)); return Math.min(100, 100 * e / es); };
const spd = (u, v) => map2(u, v, (a, b) => Math.hypot(a, b) * 3.6), dir = (u, v) => map2(u, v, (a, b) => (Math.atan2(-a, -b) * 180 / Math.PI + 360) % 360);
const r1 = x => x === null || x === undefined ? null : Math.round(x * 100) / 100;

// Latest available run per model for each benchmark step (shortest lead), so each step is one original forecast.
const pick = new Map();
for (const r of rows) {
  if (!BENCH.includes(dayA(r.valid)) || ![13, 16, 1, 4].includes(hourA(r.valid))) continue;
  const k = `${r.model}|${r.valid}`; if (!pick.has(k) || pick.get(k).lead > r.lead) pick.set(k, r);
}
const out = [];
for (const r of [...pick.values()].sort((a, b) => (a.valid + a.model).localeCompare(b.valid + b.model))) {
  const F = r.fields;
  const div10 = divergence(F.u10, F.v10, d.lats), div925 = divergence(F.u925, F.v925, d.lats);
  // Specific humidity: IFS archives carry q; GFS archives carry RH, converted with temperature and pressure (never RH alone).
  const q925 = F.q925 || (F.rh925 ? map2(F.rh925, F.t925, (rh, t) => specificHumidity(t, rh, 925)) : null);
  const q_source = F.q925 ? 'specific humidity (archive)' : F.rh925 ? 'from RH, T and p' : null;
  const mf = q925 ? moistureFlux(q925, F.u925, F.v925, d.lats) : null;
  const rh700 = F.rh700 || (F.q700 ? map2(F.q700, F.t700, (q, t) => rhFromQ(q, t, 700)) : null);
  const rh500 = F.rh500 || (F.q500 ? map2(F.q500, F.t500, (q, t) => rhFromQ(q, t, 500)) : null);
  const shear = F.u500 ? map2(map2(F.u500, F.u10, (a, b) => a - b), map2(F.v500, F.v10, (a, b) => a - b), (a, b) => Math.hypot(a, b)) : null;
  const cape = F.sbcape || F.mucape || null;
  const ov = ingredientOverlap({ cape, q925, mfc: mf?.mfc ?? null, shear });
  const w500 = F.w500;
  const ascent = w500 ? w500.flat().filter(x => x !== null) : [];
  const cell = (f, [i, j], k = 1) => f ? r1(f[i][j] * k) : null;
  out.push({ model: r.model, init: r.init, lead_h: r.lead, valid: r.valid, aest: aest(r.valid).toISOString().slice(0, 16).replace('T', ' '), q925_source: q_source, cape_field: F.sbcape ? 'surface CAPE (GFS)' : F.mucape ? 'most-unstable CAPE (IFS)' : null,
    trough: troughAxis(F.msl).rows.filter(x => x.lons.length).map(x => `${x.lat}: ${x.lons.join('/')}`),
    strongest_pressure_gradient: pressureGradient(F.msl, d.lats).strongest,
    llj_850: (({ present, max_kmh, from_deg, lat, lon }) => ({ present, max_kmh, from_deg: r1(from_deg), lat, lon }))(lowLevelJet(spd(F.u850, F.v850), dir(F.u850, F.v850))),
    southerly_reach: southerlyReach(dir(F.u10, F.v10), spd(F.u10, F.v10)).cols.map(c => c.northernmost_lat),
    frontal_zone_850: frontalZone(F.t850, d.lats).strongest,
    dry_air_share: dryIntrusion(rh700, rh500).share,
    ascent_share_500: ascent.length ? r1(ascent.filter(x => x < 0).length / ascent.length) : null,   // ω Pa/s, negative = ascent
    cells: Object.fromEntries(Object.entries(CELLS).map(([k, c]) => [k, { conv10_e5: cell(div10.conv, c, 1e5), conv925_e5: cell(div925.conv, c, 1e5),
      mfc925_g_kg_day: mf ? cell(mf.mfc_g_per_kg_day, c) : null, cape: cell(cape, c), q925_gkg: cell(q925, c, 1000), shear_ms: cell(shear, c),
      ingredients: ov.cells[c[0]][c[1]].present, unknown: ov.cells[c[0]][c[1]].unknown }])) });
}
console.log(JSON.stringify({ dataset: 'archive crops, development period only (hold-out never read)', grid: '0.5° SEQ', benchmark_days: BENCH,
  method: 'Shortest-lead original forecast per model and valid step (1 pm, 4 pm, 1 am, 4 am AEST). Convergence ×1e-5 s⁻¹; MFC g/kg/day at 925 hPa; ω < 0 = ascent. Resolution-limited.', steps: out }, null, 1));
