// Model-versus-sounding pilot comparison (no network). Inputs: the stored soundings (dates <= 2026-12-10 only), the
// IGRA2 station list, and the pilot capture docs/dwie/live/sounding_pilot-<tag>.json(.gz). Output:
// docs/dwie/soundings/PILOT-RESULTS.json. Descriptive agreement on 4 cases x 4 models; NOT a skill score.
// Heights above ground use the IGRA2 station elevation for both sounding and model (same reference).
import { readFileSync, writeFileSync, readdirSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { gunzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseIgra2 } from '../../dwie/igra2.js';
import { dcape, subcloudDryness, profilePoints } from '../../dwie/atmos.js';
const tag = process.argv[2], LAST = '2026-12-10';
const cap = JSON.parse(readFileSync(`docs/dwie/live/sounding_pilot-${tag}.json`, 'utf8'));
const raw = JSON.parse(gunzipSync(readFileSync(`docs/dwie/live/sounding_pilot-raw-${tag}.json.gz`)));
const stations = JSON.parse(readFileSync('docs/dwie/soundings/STATIONS.json', 'utf8')).stations;
const LV = [1000, 925, 850, 700, 600, 500, 400, 300, 250, 200];
const r1 = (x) => (x === null || !Number.isFinite(x) ? null : Math.round(x * 10) / 10);

// Soundings for the selected nominal times (values of later soundings are never read).
const wanted = new Set(Object.values(cap.items).filter(v => v.station).map(v => `${v.station}|${v.valid_utc}`));
const snd = {};
const DIR = 'docs/dwie/soundings/igra2-20270101T0341Z';
for (const f of readdirSync(DIR).filter(x => x.endsWith('.zip'))) {
  const tmp = mkdtempSync(join(tmpdir(), 'igra-')); execFileSync('unzip', ['-q', '-o', join(DIR, f), '-d', tmp]);
  const blocks = readFileSync(join(tmp, readdirSync(tmp)[0]), 'utf8').split(/\n(?=#)/).filter(b => `${b.slice(13, 17)}-${b.slice(18, 20)}-${b.slice(21, 23)}` <= LAST);
  for (const s of parseIgra2(blocks.join('\n'))) if (wanted.has(`${s.station_id}|${s.nominal_utc}`)) snd[`${s.station_id}|${s.nominal_utc}`] = s;
}
const vec = (kmh, deg) => { const r = deg * Math.PI / 180; return { u: -kmh * Math.sin(r), v: -kmh * Math.cos(r) }; };
function windAt(w, z) { for (let k = 0; k < w.length - 1; k++) { const a = w[k], b = w[k + 1]; if (z >= a.z && z <= b.z) { const f = (z - a.z) / (b.z - a.z || 1); return { u: a.u + f * (b.u - a.u), v: a.v + f * (b.v - a.v) }; } } return null; }
const shear = (w, elev, d) => { const a = windAt(w, elev + 10), b = windAt(w, elev + d); return a && b ? r1(Math.hypot(b.u - a.u, b.v - a.v)) : null; };
const lapse = (lv, a, b) => (lv[a] && lv[b] && lv[a].t != null && lv[b].t != null && lv[a].z != null && lv[b].z != null ? r1((lv[a].t - lv[b].t) / ((lv[b].z - lv[a].z) / 1000)) : null);

function fromSounding(s, elev) {
  const sf = s.levels.find(l => l.surface && l.p_hpa);
  const lv = {}; for (const p of LV) { const l = s.levels.find(x => x.p_hpa === p && !x.surface && (!sf || p < sf.p_hpa)); if (l) lv[p] = { t: l.t_c, td: l.td_c, z: l.z_m, ws: l.ws_ms === null ? null : l.ws_ms * 3.6, wd: l.wd }; }
  const pts = []; if (sf && sf.t_c != null && sf.td_c != null) pts.push({ p: sf.p_hpa, z: elev + 2, t: sf.t_c, td: sf.td_c, src: '2 m' });
  for (const p of LV) if (lv[p]?.z != null && lv[p].t != null) pts.push({ p, z: lv[p].z, t: lv[p].t, td: lv[p].td, src: `${p} hPa` });
  const w = []; if (sf && sf.ws_ms != null && sf.wd != null) w.push({ z: elev + 10, ...vec(sf.ws_ms * 3.6, sf.wd) });
  for (const p of LV) if (lv[p]?.z != null && lv[p].ws != null && lv[p].wd != null) w.push({ z: lv[p].z, ...vec(lv[p].ws, lv[p].wd) });
  w.sort((a, b) => a.z - b.z);
  return { lv, pts, w, surface_p: sf?.p_hpa ?? null };
}
function fromModel(m, i, elev) {
  const { inv, pts } = profilePoints(m.hourly, i, { elevation: elev, levels: LV });
  const lv = {}; for (const l of inv.above) lv[l.p] = { t: l.t, td: l.td, z: l.z, ws: l.ws, wd: l.wd };
  const w = []; if (inv.ws10 != null && inv.wd10 != null) w.push({ z: elev + 10, ...vec(inv.ws10, inv.wd10) });
  for (const l of inv.above) if (l.z != null && l.ws != null && l.wd != null) w.push({ z: l.z, ...vec(l.ws, l.wd) });
  w.sort((a, b) => a.z - b.z);
  return { lv, pts, w, below: inv.below_ground };
}
const out = { comparison: 'sounding-pilot-1', plan: 'docs/dwie/soundings/PILOT.md', capture: `docs/dwie/live/sounding_pilot-${tag}.json`,
  note: 'Model minus sounding. 12 h forecasts from the previous-day 12Z run (Open-Meteo Single Runs API), valid at the nominal 00Z sounding time; the sounding is released about 45 min earlier. Point values at the requested coordinates (Open-Meteo interpolation). Descriptive agreement on 4 cases; not a skill score.',
  cases: [] };
for (const [key, it] of Object.entries(cap.items)) {
  if (!it.station || it.status !== 'ok') continue;
  const st = stations[it.station].station_list, elev = st.elev_m, s = snd[`${it.station}|${it.valid_utc}`];
  const m = raw[key], i = m.hourly.time.indexOf(it.valid_utc.replace(/Z$/, ''));
  if (!s || i < 0) { out.cases.push({ key, status: !s ? 'no sounding' : 'valid time missing' }); continue; }
  const S = fromSounding(s, elev), M = fromModel(m, i, elev);
  const levels = LV.filter(p => S.lv[p] && M.lv[p]).map(p => {
    const a = S.lv[p], b = M.lv[p], va = a.ws != null && a.wd != null ? vec(a.ws, a.wd) : null, vb = b.ws != null && b.wd != null ? vec(b.ws, b.wd) : null;
    return { p_hpa: p, t_diff_c: a.t != null && b.t != null ? r1(b.t - a.t) : null, td_diff_c: a.td != null && b.td != null ? r1(b.td - a.td) : null,
      z_diff_m: a.z != null && b.z != null ? Math.round(b.z - a.z) : null, wind_vector_diff_kmh: va && vb ? r1(Math.hypot(vb.u - va.u, vb.v - va.v)) : null,
      wind_speed_diff_kmh: a.ws != null && b.ws != null ? r1(b.ws - a.ws) : null };
  });
  const der = (P) => ({ lapse_700_500: lapse(P.lv, 700, 500), shear_0_3km_kmh: shear(P.w, elev, 3000), shear_0_6km_kmh: shear(P.w, elev, 6000),
    dcape: (d => d.available ? d.j_per_kg : null)(dcape(P.pts)), lcl_agl_m: (d => d.available ? d.lcl_agl_m : null)(subcloudDryness(P.pts)) });
  out.cases.push({ key, station: it.station, valid_utc: it.valid_utc, model: it.model, run_init_utc: it.run_init_utc, lead_hours: 12,
    model_time_axis_start: m.hourly.time[0] + 'Z', run_confirmed: m.hourly.time[0] + 'Z' === it.run_init_utc,
    station_elevation_m: elev, model_levels_below_ground: M.below, sounding_release_utc: s.release_utc, sounding_surface_hpa: S.surface_p,
    levels, derived: { sounding: der(S), model: der(M) } });
}
// Summary per model: mean absolute differences over the 4 cases at 850/700/500 hPa, and derived-quantity differences.
const agg = {};
for (const c of out.cases.filter(c => c.levels)) {
  const a = agg[c.model] ??= { n_cases: 0, abs_t: [], abs_td: [], wind_vec: [], abs_z500: [], dcape_diff: [], shear06_diff: [], lapse_diff: [] };
  a.n_cases++;
  for (const l of c.levels.filter(l => [850, 700, 500].includes(l.p_hpa))) { if (l.t_diff_c != null) a.abs_t.push(Math.abs(l.t_diff_c)); if (l.td_diff_c != null) a.abs_td.push(Math.abs(l.td_diff_c)); if (l.wind_vector_diff_kmh != null) a.wind_vec.push(l.wind_vector_diff_kmh); if (l.p_hpa === 500 && l.z_diff_m != null) a.abs_z500.push(Math.abs(l.z_diff_m)); }
  const d = (k) => (c.derived.model[k] != null && c.derived.sounding[k] != null ? c.derived.model[k] - c.derived.sounding[k] : null);
  if (d('dcape') != null) a.dcape_diff.push(d('dcape')); if (d('shear_0_6km_kmh') != null) a.shear06_diff.push(d('shear_0_6km_kmh')); if (d('lapse_700_500') != null) a.lapse_diff.push(d('lapse_700_500'));
}
const mean = (x) => (x.length ? r1(x.reduce((p, q) => p + q, 0) / x.length) : null), rng = (x) => (x.length ? [r1(Math.min(...x)), r1(Math.max(...x))] : null);
out.summary = Object.fromEntries(Object.entries(agg).map(([k, a]) => [k, { n_cases: a.n_cases, mean_abs_t_850_700_500_c: mean(a.abs_t), mean_abs_td_850_700_500_c: mean(a.abs_td),
  mean_wind_vector_diff_850_700_500_kmh: mean(a.wind_vec), mean_abs_z500_m: mean(a.abs_z500), dcape_diff_range_j_kg: rng(a.dcape_diff), shear_0_6km_diff_range_kmh: rng(a.shear06_diff), lapse_700_500_diff_range: rng(a.lapse_diff) }]));
writeFileSync('docs/dwie/soundings/PILOT-RESULTS.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify(out.summary, null, 1));
for (const c of out.cases) console.log(c.key, c.run_confirmed, 'below', JSON.stringify(c.model_levels_below_ground), 'S', JSON.stringify(c.derived?.sounding), 'M', JSON.stringify(c.derived?.model));
