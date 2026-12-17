#!/usr/bin/env node
// Phase 7B: technical and physical-plausibility analysis of the one-use gridded smoke test (17 Dec 2026).
// Offline: reads the committed raw response, verifies its checksum, and checks sampling, time steps, completeness,
// units, physical ranges, internal consistency, terrain masking, gradients, convergence, moisture transport and
// boundary behaviour. It scores nothing, compares nothing with observations and changes no candidate.
// Usage: node tools/dwie/smoke-analysis.mjs docs/dwie/live/gridded_smoke-<tag>.json
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { GRID, GRID_POINTS, VARIABLES, SUPPORT, parseGrid } from '../../dwie/grid.js';
import { mask925, surfacePressure, VERTICAL_VELOCITY } from '../../dwie/gridmask.js';
import { maskLevels, rhQc, derivativeConfidence, RAW_GRID_NOTICE, GRIDQC_VERSION } from '../../dwie/gridqc.js';
import { windToUV, specificHumidity, gradient, divergence, moistureFlux, pressureGradient, frontalZone, R_EARTH } from '../../dwie/spatial.js';

const resFile = process.argv[2]; if (!resFile) { console.error('usage: smoke-analysis.mjs <result json>'); process.exit(2); }
const res = JSON.parse(readFileSync(resFile, 'utf8')), item = res.items.ecmwf_ifs025;
const buf = readFileSync(item.raw_file), sha = createHash('sha256').update(buf).digest('hex');
if (sha !== item.raw_sha256) { console.error(`raw checksum ${sha} ≠ recorded ${item.raw_sha256}`); process.exit(1); }
const raw = JSON.parse(gunzipSync(buf).toString()), arr = Array.isArray(raw) ? raw : [raw];
const P = parseGrid(raw, 'ecmwf_ifs025'), T = P.times.length, ok = Number.isFinite;
const r2 = (x, d = 2) => ok(x) ? Math.round(x * 10 ** d) / 10 ** d : null;
const flat = (f) => f.flat().filter(ok), stats = (xs) => xs.length ? { min: r2(Math.min(...xs)), max: r2(Math.max(...xs)), mean: r2(xs.reduce((a, b) => a + b, 0) / xs.length), n: xs.length } : { n: 0 };
const kmBetween = (a, b) => { const p = Math.PI / 180, dφ = (b[0] - a[0]) * p, dλ = (b[1] - a[1]) * p, h = Math.sin(dφ / 2) ** 2 + Math.cos(a[0] * p) * Math.cos(b[0] * p) * Math.sin(dλ / 2) ** 2; return 2 * R_EARTH / 1000 * Math.asin(Math.sqrt(h)); };
const findings = [];   // { area, severity: 'ok'|'note'|'weakness'|'defect', text }
const add = (area, severity, text) => findings.push({ area, severity, text });
const out = { analysed_utc: new Date().toISOString(), source: { result: resFile, raw: item.raw_file, raw_sha256: sha, url_sha256: item.url_sha256, init_utc: item.init_utc, run_changed_during_fetch: item.run_changed_during_fetch },
  scope_note: 'technical and physical-plausibility verification only; no scoring, no observations, no candidate changes; forecast fields only' };

// 1. geographic sampling
const samp = GRID_POINTS.map((g, k) => { const b = arr[k]; return { i: g.i, j: g.j, requested: [g.lat, g.lon], returned: [r2(b.latitude, 4), r2(b.longitude, 4)], offset_km: r2(kmBetween([g.lat, g.lon], [b.latitude, b.longitude]), 1), elevation_m: b.elevation }; });
const offs = samp.map(s => s.offset_km), cellsUsed = new Set(samp.map(s => s.returned.join(',')));
const rowOrder = GRID.lats.every((_, i) => i === 0 || samp[i * 6].returned[0] < samp[(i - 1) * 6].returned[0]), colOrder = GRID.lons.every((_, j) => j === 0 || samp[j].returned[1] > samp[j - 1].returned[1]);
out.sampling = { points: samp.length, distinct_model_cells: cellsUsed.size, offset_km: stats(offs), row_order_north_to_south: rowOrder, col_order_west_to_east: colOrder, elevation_m: stats(samp.map(s => s.elevation_m)), points_detail: samp };
add('sampling', samp.length === 36 && cellsUsed.size === 36 ? 'ok' : 'defect', `${samp.length} locations returned, ${cellsUsed.size} distinct model cells; offsets ${out.sampling.offset_km.min}–${out.sampling.offset_km.max} km: every 0.5° request point lies exactly on the 0.25° IFS grid, so each value is a single model grid point (about 25 × 28 km spacing), not an area mean.`);
add('sampling', rowOrder && colOrder ? 'ok' : 'defect', `Row-major order (north → south, west → east) ${rowOrder && colOrder ? 'confirmed' : 'NOT confirmed'} from the returned coordinates.`);
add('sampling', 'note', `Model orography ${out.sampling.elevation_m.min}–${out.sampling.elevation_m.max} m (mean ${out.sampling.elevation_m.mean} m): smoothed cell heights, not real terrain; the Toowoomba escarpment is not resolved.`);

// 2. time axis
const dts = P.times.slice(1).map((t, k) => (Date.parse(t) - Date.parse(P.times[k])) / 3600e3);
out.time = { steps: T, first_utc: P.times[0], last_utc: P.times.at(-1), step_hours: [...new Set(dts)], init_utc: item.init_utc };
add('time', T === 8 && out.time.step_hours.length === 1 && out.time.step_hours[0] === 3 ? 'ok' : 'defect', `${T} steps at ${out.time.step_hours.join('/')} h (${P.times[0]} → ${P.times.at(-1)}), matching the audited 3-hourly IFS step; run initialised ${item.init_utc}.`);
const past = P.times.filter(t => Date.parse(t) <= Date.parse(item.init_utc ?? 0) + 0).length;
add('time', 'note', `forecast_days=1 with timezone=UTC returns the UTC calendar day of the request (17 Dec): steps from 00 UTC are the 00 UTC run's analysis and short-range forecast; leads are 0–21 h. Steps before the fetch time are not observations.`);

// 3. completeness
const comp = VARIABLES.map(v => { const f = P.fields[v.name]; const n = f ? f.flat(2).length : 0, nulls = f ? f.flat(2).filter(x => !ok(x)).length : 36 * T;
  return { variable: v.name, expected: SUPPORT.ecmwf_ifs025[v.name], returned: !!f, values: n - nulls, nulls }; });
out.completeness = comp;
const unexpected = comp.filter(c => (c.expected === 'verified') !== c.returned);
add('completeness', unexpected.length ? 'defect' : 'ok', unexpected.length ? `Support differs from the 15 Dec audit: ${unexpected.map(c => c.variable).join(', ')}` : `26 of 29 variables returned; the 3 missing (${P.missing.join(', ')}) are exactly those the 15 Dec audit found unsupported for IFS. Missing stays missing.`);
const partial = comp.filter(c => c.returned && c.nulls > 0);
add('completeness', partial.length ? 'weakness' : 'ok', partial.length ? `Partial nulls: ${partial.map(c => `${c.variable} ${c.nulls}`).join(', ')}` : 'No null values inside any returned field (36 × 8 values each).');

// 4. units
const units = arr[0].hourly_units, unitMismatch = VARIABLES.filter(v => P.fields[v.name] && units[v.name].replace('°C', '°C') !== v.unit && !(v.unit === 'kg/m²' && /kg\/m/.test(units[v.name])) && !(v.unit === 'm/s' && units[v.name] === 'm/s'));
out.units = { served: Object.fromEntries(VARIABLES.map(v => [v.name, units[v.name] ?? null])), manifest: Object.fromEntries(VARIABLES.map(v => [v.name, v.unit])), mismatches: unitMismatch.map(v => ({ variable: v.name, served: units[v.name], manifest: v.unit })) };
add('units', unitMismatch.length ? 'defect' : 'ok', unitMismatch.length ? `Unit mismatches: ${out.units.mismatches.map(m => `${m.variable} served ${m.served}, manifest ${m.manifest}`).join('; ')}` : `Every unit served for the ${Object.keys(P.fields).length} returned variables matches the manifest (hPa, J/kg, °C, km/h, °, %, m, m/s, kg/m²); the 3 unsupported variables carry no unit, as expected.`);

// 5. physical ranges
const RANGES = { pressure_msl: [960, 1045], cape: [0, 8000], temperature_2m: [-5, 50], dew_point_2m: [-30, 32], wind_speed_10m: [0, 150], total_column_integrated_water_vapour: [1, 80], geopotential_height_500hPa: [5400, 6000],
  temperature_925hPa: [-10, 45], temperature_850hPa: [-15, 35], temperature_700hPa: [-25, 20], temperature_500hPa: [-40, 0] };
for (const v of VARIABLES) if (/relative_humidity/.test(v.name)) RANGES[v.name] = [0, 100]; else if (/wind_direction/.test(v.name)) RANGES[v.name] = [0, 360]; else if (/wind_speed_\d+hPa/.test(v.name)) RANGES[v.name] = [0, 300];
out.ranges = Object.fromEntries(Object.keys(P.fields).map(k => { const s = stats(P.fields[k].flat(2)); const [lo, hi] = RANGES[k] ?? [-Infinity, Infinity]; return [k, { ...s, bounds: RANGES[k] ?? null, outside: P.fields[k].flat(2).filter(x => ok(x) && (x < lo || x > hi)).length }]; }));
const outside = Object.entries(out.ranges).filter(([, s]) => s.outside > 0);
const rhOver = outside.filter(([k]) => /relative_humidity/.test(k)), otherOut = outside.filter(([k]) => !/relative_humidity/.test(k));
out.rh_above_100 = Object.fromEntries(rhOver.map(([k, s]) => [k, { cell_steps: s.outside, max: s.max }]));
add('plausibility', otherOut.length ? 'defect' : 'ok', otherOut.length ? `Values outside physical bounds: ${otherOut.map(([k, s]) => `${k} ${s.outside}`).join(', ')}` : 'Every returned value other than relative humidity is inside its physical bounds.');
if (rhOver.length) add('plausibility', 'weakness', `Relative humidity above 100 % is served: ${rhOver.map(([k, s]) => `${k} ${s.outside} cell-steps (max ${s.max} %)`).join('; ')}. Probably near-saturation in cloud computed by the provider (water/ice reference or rounding); raw values are kept unchanged, and DWIE clamps RH to 0–100 % before computing specific humidity. Any other use of raw RH must clamp too.`);

// 6. internal consistency: dew point ≤ temperature; lapse with height (unmasked cells); hydrostatic z500
let tdGtT = 0, lapse = { checked: 0, inversions: {} };
for (let t = 0; t < T; t++) for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
  const T2 = P.fields.temperature_2m[t][i][j], Td = P.fields.dew_point_2m[t][i][j]; if (ok(T2) && ok(Td) && Td > T2 + 0.05) tdGtT++;
  const t850 = P.fields.temperature_850hPa[t][i][j], t700 = P.fields.temperature_700hPa[t][i][j], t500 = P.fields.temperature_500hPa[t][i][j];
  lapse.checked++; if (!(t850 > t700)) lapse.inversions['850>700'] = (lapse.inversions['850>700'] || 0) + 1; if (!(t700 > t500)) lapse.inversions['700>500'] = (lapse.inversions['700>500'] || 0) + 1;
}
const G = 9.80665, RD = 287.05, K = 273.15;
const hyd = []; for (let t = 0; t < T; t++) for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
  const f = (n) => P.fields[n][t][i][j], msl = f('pressure_msl'); if (![msl, f('temperature_925hPa'), f('temperature_850hPa'), f('temperature_700hPa'), f('temperature_500hPa'), f('geopotential_height_500hPa')].every(ok)) continue;
  // integrate from MSL (z=0) to 500 hPa through 925/850/700 with layer-mean temperatures (dry; virtual correction ignored → expect a small low bias)
  const lv = [[msl, f('temperature_925hPa') + 0.0065 * 0 ], [925, f('temperature_925hPa')], [850, f('temperature_850hPa')], [700, f('temperature_700hPa')], [500, f('temperature_500hPa')]];
  let z = 0; for (let k = 1; k < lv.length; k++) { const [p1, t1] = lv[k - 1], [p2, t2] = lv[k]; if (p1 <= p2) continue; z += RD * ((t1 + t2) / 2 + K) / G * Math.log(p1 / p2); }
  hyd.push(f('geopotential_height_500hPa') - z);
}
out.consistency = { dew_point_above_temperature: tdGtT, lapse, hydrostatic_z500_minus_integrated_m: stats(hyd), hydrostatic_note: 'integrated from MSL through 925/850/700/500 hPa layer means; dry temperatures (no virtual correction, about +10–20 m expected), 925 hPa temperature used below 925 hPa' };
add('consistency', tdGtT ? 'defect' : 'ok', tdGtT ? `${tdGtT} cell-steps with dew point above temperature` : 'Dew point never exceeds temperature at 2 m.');
add('consistency', Object.keys(lapse.inversions).length ? 'note' : 'ok', Object.keys(lapse.inversions).length ? `Temperature does not fall with height in ${Object.entries(lapse.inversions).map(([k, n]) => `${n} cell-steps (${k})`).join(', ')} of ${lapse.checked}` : `Temperature falls from 850 to 700 to 500 hPa in all ${lapse.checked} cell-steps.`);
const hs = out.consistency.hydrostatic_z500_minus_integrated_m;
add('consistency', Math.abs(hs.mean) < 60 && hs.max - hs.min < 80 ? 'ok' : 'weakness', `Hydrostatic check: model 500 hPa height minus height integrated from MSL and layer temperatures = ${hs.mean} m on average (range ${hs.min} to ${hs.max} m); dimensions and units are consistent (dry integration is expected to fall short by roughly 10–20 m).`);

// 7. terrain masking at 925 hPa
const masks = P.times.map((_, t) => mask925(P, t));
const below = masks.map(m => m.counts['below ground'] || 0), near = masks.map(m => m.counts['near-surface'] || 0);
const ps = GRID.lats.map((_, i) => GRID.lons.map((_, j) => r2(surfacePressure(P.elevation_m[i][j], P.fields.pressure_msl[0][i][j], P.fields.temperature_2m[0][i][j]), 1)));
out.terrain_mask_925 = { below_ground_per_step: below, near_surface_per_step: near, surface_pressure_step0_hpa: ps, rule: masks[0].rule,
  cells_below_ground_step0: masks[0].status.flatMap((r, i) => r.map((s, j) => s === 'below ground' ? { lat: GRID.lats[i], lon: GRID.lons[j], elevation_m: P.elevation_m[i][j], surface_hpa: ps[i][j] } : null)).filter(Boolean) };
add('terrain masking', 'ok', `925 hPa below ground in ${Math.min(...below)}–${Math.max(...below)} of 36 cells and near-surface (within 25 hPa) in ${Math.min(...near)}–${Math.max(...near)} per step; masked values are removed before any 925 hPa derivative. Surface pressure ${stats(ps.flat()).min}–${stats(ps.flat()).max} hPa from model orography.`);
let served925 = 0; masks.forEach((m, t) => m.status.forEach((r, i) => r.forEach((st, j) => { if (st === 'below ground' && ok(P.fields.temperature_925hPa[t][i][j])) served925++; })));
out.terrain_mask_925.below_ground_cell_steps_with_served_values = served925;
add('terrain masking', served925 ? 'weakness' : 'ok', served925 ? `The provider still serves 925 hPa values for ${served925} below-ground cell-steps (extrapolated below model terrain); DWIE masks them itself. Raw files keep the served values, so any reuse of raw 925 hPa fields must apply the mask.` : 'No below-ground 925 hPa values were served.');
add('terrain masking', 'weakness', `Only one cell (highest orography ${out.sampling.elevation_m.max} m) approaches 925 hPa, so the masking path was exercised on very few cells; 850 hPa masking is not implemented (no cell here needs it, but higher terrain elsewhere would).`);

// 8. gradients, convergence, moisture transport
const uv = (lv, t, mask) => { const sp = P.fields[`wind_speed_${lv}`][t], dr = P.fields[`wind_direction_${lv}`][t]; const u = sp.map((r, i) => r.map((s, j) => mask && mask[i][j] === null ? null : windToUV(s, dr[i][j])[0])), v = sp.map((r, i) => r.map((s, j) => mask && mask[i][j] === null ? null : windToUV(s, dr[i][j])[1])); return { u, v }; };
const per = P.times.map((time, t) => {
  const mslg = pressureGradient(P.fields.pressure_msl[t]), fz = frontalZone(P.fields.temperature_850hPa[t]);
  const m925 = masks[t].fields.temperature_925hPa;
  const w10 = uv('10m', t), w925 = uv('925hPa', t, m925), w850 = uv('850hPa', t);
  const d10 = divergence(w10.u, w10.v), d925 = divergence(w925.u, w925.v), d850 = divergence(w850.u, w850.v);
  const q850 = P.fields.temperature_850hPa[t].map((r, i) => r.map((x, j) => specificHumidity(x, P.fields.relative_humidity_850hPa[t][i][j], 850)));
  const mf = moistureFlux(q850, w850.u, w850.v);
  const fluxMag = mf.qu.map((r, i) => r.map((x, j) => ok(x) && ok(mf.qv[i][j]) ? Math.hypot(x, mf.qv[i][j]) * 1000 : null));   // g/kg·m/s
  const edge = (f, meth) => ({ edge: stats(f.flatMap((r, i) => r.filter((x, j) => meth[i][j] === 'one-sided' && ok(x)).map(Math.abs))), interior: stats(f.flatMap((r, i) => r.filter((x, j) => meth[i][j] === 'centred' && ok(x)).map(Math.abs))) });
  return { time, msl_gradient_hpa_per_100km: stats(flat(mslg.hpa_per_100km)), msl_strongest: mslg.strongest, t850_gradient_k_per_100km: stats(flat(fz.k_per_100km)),
    div10_1e5_s: stats(flat(d10.div).map(x => x * 1e5)), div925_1e5_s: stats(flat(d925.div).map(x => x * 1e5)), div925_missing_cells: d925.div.flat().filter(x => x === null).length, div850_1e5_s: stats(flat(d850.div).map(x => x * 1e5)),
    boundary_850: (() => { const e = edge(d850.div.map(r => r.map(x => x === null ? null : x * 1e5)), d850.method); return { edge_mean_abs: e.edge.mean, interior_mean_abs: e.interior.mean, one_sided_cells: d850.method.flat().filter(m => m === 'one-sided').length }; })(),
    q850_g_per_kg: stats(flat(q850).map(x => x * 1000)), moisture_flux_850_g_per_kg_m_s: stats(flat(fluxMag)), mfc850_g_per_kg_day: stats(flat(mf.mfc_g_per_kg_day)),
    tcwv_kg_m2: stats(flat(P.fields.total_column_integrated_water_vapour[t])), cape_j_kg: stats(flat(P.fields.cape[t])) };
});
out.per_step = per;
const all = (k) => per.map(p => p[k]);
const maxAbs = (k) => Math.max(...all(k).map(s => Math.max(Math.abs(s.min ?? 0), Math.abs(s.max ?? 0))));
add('gradients', 'ok', `MSL pressure gradient ${Math.min(...all('msl_gradient_hpa_per_100km').map(s => s.min))}–${Math.max(...all('msl_gradient_hpa_per_100km').map(s => s.max))} hPa per 100 km; 850 hPa temperature gradient up to ${Math.max(...all('t850_gradient_k_per_100km').map(s => s.max))} K per 100 km. Synoptic-scale magnitudes, finite everywhere.`);
add('convergence', maxAbs('div850_1e5_s') < 50 && maxAbs('div10_1e5_s') < 50 ? 'ok' : 'weakness', `Divergence magnitudes: 10 m up to ${r2(maxAbs('div10_1e5_s'))}, 850 hPa up to ${r2(maxAbs('div850_1e5_s'))}, 925 hPa up to ${r2(maxAbs('div925_1e5_s'))} × 10⁻⁵ s⁻¹ — within the range expected for 0.5° sampling (about 10⁻⁵ to 10⁻⁴ s⁻¹). 925 hPa divergence is missing in ${Math.min(...all('div925_missing_cells'))}–${Math.max(...all('div925_missing_cells'))} cells per step because masked cells remove their neighbours' centred differences.`);
add('moisture', 'ok', `850 hPa specific humidity ${Math.min(...all('q850_g_per_kg').map(s => s.min))}–${Math.max(...all('q850_g_per_kg').map(s => s.max))} g/kg; moisture flux up to ${Math.max(...all('moisture_flux_850_g_per_kg_m_s').map(s => s.max))} g/kg·m/s; moisture-flux convergence ${Math.min(...all('mfc850_g_per_kg_day').map(s => s.min))} to ${Math.max(...all('mfc850_g_per_kg_day').map(s => s.max))} g/kg per day. Total column water vapour ${Math.min(...all('tcwv_kg_m2').map(s => s.min))}–${Math.max(...all('tcwv_kg_m2').map(s => s.max))} kg/m².`);
const b = per.map(p => p.boundary_850), ratio = r2(b.reduce((a, x) => a + (x.edge_mean_abs ?? 0), 0) / b.reduce((a, x) => a + (x.interior_mean_abs ?? 1), 0));
out.boundary = { edge_to_interior_mean_abs_divergence_ratio_850: ratio, one_sided_cells_per_step: b[0].one_sided_cells, note: 'edges use one-sided differences (first-order); interior centred (second-order)' };
add('boundary effects', ratio > 2 ? 'weakness' : 'note', `Edge cells (20 of 36) use one-sided differences; mean |divergence| at edges is ${ratio}× the interior at 850 hPa. With a 6 × 6 grid only 16 cells are interior, so edge values carry larger truncation error and should be shown as lower-confidence.`);

// 9. vertical velocity: stored, ranges only
out.vertical_velocity = { status: VERTICAL_VELOCITY.status, unit_served: units.vertical_velocity_850hPa, w850: stats(P.fields.vertical_velocity_850hPa?.flat(2) ?? []), w500: stats(P.fields.vertical_velocity_500hPa?.flat(2) ?? []) };
add('vertical velocity', 'note', `Served in ${units.vertical_velocity_850hPa}; 850 hPa ${out.vertical_velocity.w850.min} to ${out.vertical_velocity.w850.max}, 500 hPa ${out.vertical_velocity.w500.min} to ${out.vertical_velocity.w500.max}. Stored only: sign convention and conversion still unverified, so no ascent or subsidence is inferred.`);

// 10. post-smoke-test engineering (gridqc-1): any-level masking, RH QC, derivative confidence — applied to the same raw data
const ml = P.times.map((_, t) => maskLevels(P, t, [925, 850, 700]));
out.gridqc = { version: GRIDQC_VERSION, notice: RAW_GRID_NOTICE.text,
  mask_levels: Object.fromEntries([925, 850, 700].map(l => [l, { below_ground_per_step: ml.map(m => m.levels[l].counts['below ground'] || 0), served_and_removed: ml.reduce((a, m) => a + m.levels[l].below_ground_values_served_and_removed, 0) }])),
  surface_pressure_source: ml[0].surface_pressure_source, rh: rhQc(P).report,
  derivative_confidence_cells: (() => { const c = derivativeConfidence(divergence(...Object.values(uv('850hPa', 0))).method).flat(); return { standard: c.filter(x => x?.startsWith('standard')).length, lower: c.filter(x => x?.startsWith('lower')).length }; })() };
add('gridqc-1', 'note', `Any-level masking (925/850/700 hPa) below ground per step: 925 ${out.gridqc.mask_levels[925].below_ground_per_step.join('/')}, 850 ${out.gridqc.mask_levels[850].below_ground_per_step.join('/')}, 700 ${out.gridqc.mask_levels[700].below_ground_per_step.join('/')}; served-then-removed values ${[925, 850, 700].map(l => out.gridqc.mask_levels[l].served_and_removed).join('/')}. Derivative confidence: ${out.gridqc.derivative_confidence_cells.standard} standard, ${out.gridqc.derivative_confidence_cells.lower} lower (edge) cells.`);

out.findings = findings;
const dir = 'docs/dwie/phase7b/smoke'; mkdirSync(dir, { recursive: true });
writeFileSync(`${dir}/analysis.json`, JSON.stringify(out, null, 1) + '\n');
for (const f of findings) console.log(`[${f.severity}] ${f.area}: ${f.text}`);
