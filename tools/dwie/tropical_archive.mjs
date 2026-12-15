// Phase 4G: tropical diagnostics on archived development-period forecasts (10–25 °S, 140–165 °E, 1° sampling).
// Usage: node tools/dwie/tropical_archive.mjs /tmp/p4/tropics.json > docs/dwie/phase4/tropical-archive.json
import { readFileSync } from 'node:fs';
import { guardRecords } from '../../dwie/periods.js';
import { findLows, monsoonShearLine, classifyTropical } from '../../dwie/tropical.js';
const d = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const rows = guardRecords(d.rows, { purpose: 'development' }).filter(r => r.valid.endsWith('00:00Z') || r.valid.endsWith('12:00Z'));
const pick = new Map(); for (const r of rows) { const k = `${r.model}|${r.valid}`; if (!pick.has(k) || pick.get(k).lead > r.lead) pick.set(k, r); }
const rhq = (q, t, p) => q === null || t === null ? null : Math.min(100, 100 * (q * p / (0.622 + 0.378 * q)) / (6.112 * Math.exp(17.67 * t / (t + 243.5))));
const out = [];
for (const r of [...pick.values()].sort((a, b) => (a.valid + a.model).localeCompare(b.valid + b.model))) {
  const F = r.fields;
  const rh700 = F.rh700 || (F.q700 ? F.q700.map((row, i) => row.map((q, j) => rhq(q, F.t700[i][j], 700))) : null);
  const lows = findLows({ msl: F.msl, u850: F.u850, v850: F.v850, u200: F.u200, v200: F.v200, rh700, lsm: F.lsm }, d.lats, d.lons);
  const sl = monsoonShearLine(F.u850, d.lats, d.lons).filter(x => x.lat !== null);
  const tcwvMax = Math.max(...F.tcwv.flat().filter(Number.isFinite));
  const tcwvSouth = Math.max(...F.tcwv.filter((_, i) => d.lats[i] <= -20).flat().filter(Number.isFinite));
  const c = classifyTropical(lows, { westerlyShearLine: sl.length >= 5, tcwvSouth });
  out.push({ model: r.model, init: r.init, lead_h: r.lead, valid: r.valid, scenario: c.scenario, closed_lows: c.closed_lows.map(l => ({ ...l, rh700: l.rh700 === null ? null : Math.round(l.rh700) })), unfavourable: c.unfavourable,
    shear_line_lons: sl.length, shear_line_mean_lat: sl.length ? Math.round(sl.reduce((a, x) => a + x.lat, 0) / sl.length * 10) / 10 : null, tcwv_max: Math.round(tcwvMax), tcwv_max_20_25S: Math.round(tcwvSouth) });
}
const counts = {}; for (const o of out) counts[`${o.model}|${o.scenario}`] = (counts[`${o.model}|${o.scenario}`] || 0) + 1;
console.log(JSON.stringify({ dataset: 'archive crops, development period only, 00 and 12 UTC valid times, shortest lead per model', domain: '10–25 °S, 140–165 °E at 1°', counts, steps: out }, null, 1));
