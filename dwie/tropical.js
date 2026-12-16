// Phase 4G: tropical and large-scale monitoring. Broad-scale only: a low central pressure is never treated as a
// tropical cyclone, scenarios are never averaged into one track, and no independent cyclone warning is issued (official
// warnings stay a separate, authoritative layer).
import { gradient, R_EARTH } from './spatial.js';

/** Relative vorticity (s⁻¹) on a lat/lon grid (rows north → south). Southern-hemisphere cyclonic = negative. */
export function vorticity(u, v, lats, dLon) {
  const gv = gradient(v, lats, Math.abs(lats[1] - lats[0]), dLon), gu = gradient(u, lats, Math.abs(lats[1] - lats[0]), dLon);
  return u.map((r, i) => r.map((_, j) => gv.gx[i][j] !== null && gu.gy[i][j] !== null ? gv.gx[i][j] - gu.gy[i][j] + u[i][j] * Math.tan(lats[i] * Math.PI / 180) / R_EARTH : null));
}

/**
 * Candidate lows: interior MSL minima at least `depthHpa` below the mean of the surrounding ring, with cyclonic
 * 850 hPa vorticity. Returns descriptors, never a cyclone label.
 */
export function findLows({ msl, u850, v850, u200, v200, rh700, lsm }, lats, lons, { depthHpa = 1.5, ring = 2 } = {}) {
  const dLon = Math.abs(lons[1] - lons[0]), vort = u850 ? vorticity(u850, v850, lats, dLon) : null, out = [];
  for (let i = ring; i < lats.length - ring; i++) for (let j = ring; j < lons.length - ring; j++) {
    const c = msl[i][j]; if (c === null) continue;
    let isMin = true, sum = 0, n = 0;
    for (let a = -ring; a <= ring; a++) for (let b = -ring; b <= ring; b++) {
      if (!a && !b) continue; const x = msl[i + a]?.[j + b]; if (x === null || x === undefined) continue;
      if (x < c) isMin = false; if (Math.max(Math.abs(a), Math.abs(b)) === ring) { sum += x; n++; }
    }
    if (!isMin || !n) continue;
    const depth = sum / n - c; if (depth < depthHpa) continue;
    const z = vort?.[i][j] ?? null, shear = u200 && u850 ? Math.hypot(u200[i][j] - u850[i][j], v200[i][j] - v850[i][j]) : null;
    out.push({ lat: lats[i], lon: lons[j], msl_hpa: Math.round(c * 10) / 10, depth_hpa: Math.round(depth * 10) / 10, vort850_e5: z === null ? null : Math.round(z * 1e6) / 10,
      cyclonic: z === null ? null : z < 0, shear_200_850_ms: shear === null ? null : Math.round(shear * 10) / 10, rh700: rh700?.[i][j] ?? null, over: lsm ? (lsm[i][j] >= 0.5 ? 'land' : 'sea') : 'unknown' });
  }
  return out.sort((a, b) => a.msl_hpa - b.msl_hpa);
}

/** Monsoon-trough / shear-line latitude per longitude: where 850 hPa zonal wind turns from westerly (north) to easterly (south). */
export function monsoonShearLine(u850, lats, lons) {
  return lons.map((lon, j) => { for (let i = 0; i < lats.length - 1; i++) { const a = u850[i][j], b = u850[i + 1][j]; if (a !== null && b !== null && a > 0 && b <= 0) return { lon, lat: lats[i] + (lats[i + 1] - lats[i]) * a / (a - b) }; } return { lon, lat: null }; });
}

export const TROPICAL_SCENARIOS = Object.freeze(['no tropical development', 'persistent tropical trough', 'developing tropical low', 'offshore movement', 'coastal approach', 'moisture transport without cyclone development']);
// Environment screen for a closed low (exploratory thresholds): over sea, 200–850 hPa shear < 15 m/s, 700 hPa RH ≥ 60 %.
export const TROPICAL_SCREEN = Object.freeze({ max_shear_ms: 15, min_rh700: 60, min_depth_hpa: 2, status: 'exploratory' });
export function screenLow(l) {
  const reasons = [];
  if (l.over === 'land') reasons.push('over land (heat low or trough)');
  if (l.shear_200_850_ms !== null && l.shear_200_850_ms >= TROPICAL_SCREEN.max_shear_ms) reasons.push(`shear ${l.shear_200_850_ms} m/s`);
  if (l.rh700 !== null && l.rh700 < TROPICAL_SCREEN.min_rh700) reasons.push(`dry mid-levels (RH700 ${Math.round(l.rh700)} %)`);
  if (!l.cyclonic) reasons.push('no cyclonic 850 hPa circulation');
  return { favourable: reasons.length === 0, reasons };
}
/** Classify one model run's tropical picture from its lows and moisture. Descriptive, never a warning. */
export function classifyTropical(lows, { westerlyShearLine = false, tcwvSouth = null } = {}) {
  const closed = lows.filter(l => l.cyclonic && l.depth_hpa >= TROPICAL_SCREEN.min_depth_hpa).map(l => ({ ...l, screen: screenLow(l) }));
  const favourable = closed.filter(l => l.screen.favourable), weak = lows.filter(l => l.cyclonic);
  let scenario = 'no tropical development';
  if (favourable.length) scenario = 'developing tropical low';
  else if (westerlyShearLine && weak.length) scenario = 'persistent tropical trough';
  else if (Number.isFinite(tcwvSouth) && tcwvSouth >= 50) scenario = 'moisture transport without cyclone development';   // deep tropical moisture reaching 20–25 °S (toward SEQ)
  return { scenario, closed_lows: closed.slice(0, 3), unfavourable: closed.filter(l => !l.screen.favourable).map(l => `${l.lat},${l.lon}: ${l.screen.reasons.join('; ')}`),
    caution: 'A low central pressure alone is not tropical cyclone development; official warnings are the authoritative safety layer.' };
}
/** Track comparison across members or models: groups positions into distinct tracks; never averages them. */
export function trackScenarios(tracks, { coastLon = 153.2, sepKm = 400 } = {}) {
  const end = tracks.map(t => ({ id: t.id, last: t.points.at(-1) })).filter(t => t.last);
  const dist = (a, b) => 111 * Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180));
  const groups = [];
  for (const t of end) { const g = groups.find(g => dist(g[0].last, t.last) <= sepKm); if (g) g.push(t); else groups.push([t]); }
  return { groups: groups.map(g => ({ members: g.map(x => x.id), end: g[0].last, kind: g[0].last.lon >= coastLon + 2 ? 'offshore movement' : 'coastal approach' })),
    note: 'Distinct tracks are listed separately; no average track position is formed.' };
}

// ---------------- Phase 5G: multi-cycle evolution of the tropical screen (experimental, never a warning)
const kmBetween = (a, b) => 111 * Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos(((a.lat + b.lat) / 2) * Math.PI / 180));
/**
 * runs: [{model, family, cycle_utc, valid_utc, classification: classifyTropical(...)} | {model, family, cycle_utc, valid_utc, missing: 'reason'}]
 * Returns, per valid time, each model's scenario across successive cycles, how the deepest closed low moved between
 * cycles, and whether a signal persisted across cycles and independent families. A model missing from a cycle is
 * reported as missing, never as the signal disappearing.
 */
export function tropicalEvolution(runs, { persistCycles = 3, minFamilies = 2 } = {}) {
  const byValid = {};
  for (const r of runs) ((byValid[r.valid_utc] ??= {})[r.model] ??= []).push(r);
  const out = {};
  for (const [valid, models] of Object.entries(byValid)) {
    const rows = {}, persistentFamilies = new Set();
    for (const [model, rs] of Object.entries(models)) {
      const seq = rs.sort((a, b) => Date.parse(a.cycle_utc) - Date.parse(b.cycle_utc));
      const steps = seq.map((r, k) => {
        const lead_h = Math.round((Date.parse(valid) - Date.parse(r.cycle_utc)) / 36e5);
        if (r.missing) return { cycle_utc: r.cycle_utc, lead_h, status: 'missing', reason: r.missing };
        const low = r.classification.closed_lows[0] ?? null, prev = seq.slice(0, k).reverse().find(p => !p.missing);
        const plow = prev?.classification.closed_lows[0] ?? null;
        const change = !prev ? 'first available cycle' : prev.classification.scenario === r.classification.scenario ? 'same scenario'
          : `${prev.classification.scenario} → ${r.classification.scenario}${seq.slice(0, k).some(p => p.missing) && seq[k - 1].missing ? ' (previous cycle missing for this model: compared with an older cycle)' : ''}`;
        return { cycle_utc: r.cycle_utc, lead_h, status: 'ok', scenario: r.classification.scenario, deepest_low: low ? { lat: low.lat, lon: low.lon, msl_hpa: low.msl_hpa } : null,
          low_moved_km: low && plow ? Math.round(kmBetween(low, plow)) : null, low_deepened_hpa: low && plow ? Math.round((plow.msl_hpa - low.msl_hpa) * 10) / 10 : null, change };
      });
      const ok = steps.filter(s => s.status === 'ok');
      let run = 0, best = 0; for (const s of ok) { run = s.scenario === 'developing tropical low' ? run + 1 : 0; best = Math.max(best, run); }
      if (best >= persistCycles) persistentFamilies.add(seq[0].family);
      rows[model] = { family: seq[0].family, steps, consecutive_development_cycles: best, cycles_available: ok.length, cycles_missing: steps.length - ok.length };
    }
    out[valid] = { models: rows, persistent_development_signal: persistentFamilies.size >= minFamilies, families_with_persistent_signal: [...persistentFamilies],
      sample: `${Object.keys(rows).length} models, ${Object.values(rows).reduce((a, r) => a + r.cycles_available, 0)} model-cycles`,
      caution: 'Experimental environment screen, not a validated cyclone detection system. Persistence across cycles is not demonstrated skill; official warnings are the authoritative layer.' };
  }
  return out;
}
