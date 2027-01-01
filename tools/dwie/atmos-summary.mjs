// Offline re-analysis of a profiles4 capture (no network): per-model availability matrix (stage A/B) and stage D–F
// diagnostics at native steps, written compactly to docs/dwie/atmos/profiles4-summary-<tag>.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { nativeFlags, profileDiagnostics } from '../../dwie/diagnostics.js';
import { atmosDiagnostics } from '../../dwie/atmos.js';
const tag = process.argv[2];
const res = JSON.parse(readFileSync(`docs/dwie/live/profiles4-${tag}.json`, 'utf8'));
const raw = JSON.parse(gunzipSync(readFileSync(`docs/dwie/live/profiles4-raw-${tag}.json.gz`)));
const L = [1000, 925, 850, 700, 600, 500, 400, 300, 250, 200];
const pick = (o, ...k) => k.reduce((a, x) => (a == null ? a : a[x]), o);
const val = (x, k) => (x && x.available !== false ? x[k] ?? null : { unavailable: x?.reason ?? 'not computed' });
const out = { srh_note: 'Helicity is environmental evidence for a stated storm motion, not a forecast of rotating storms. DCAPE is environmental evidence, not a wind forecast.', source: `docs/dwie/live/profiles4-${tag}.json`, note: 'Model data only (Open-Meteo). One request per model; each profile is one model, one run. Diagnostics at native steps only. Research evidence, not a forecast.', models: {} };
for (const [id, item] of Object.entries(res.items)) {
  if (item.status !== 'ok') { out.models[id] = { status: item.status, reason: item.reason }; continue; }
  const m = out.models[id] = { init_utc: item.init_utc, native_step_hours: item.native_step_hours, weighted: item.weighted, places: {} };
  for (const [place, pp] of Object.entries(item.places)) {
    const r = raw[`${id}|${place}`], h = r.hourly, flags = nativeFlags(r.times, item.native_step_hours || 1);
    const rows = [];
    r.times.forEach((t, i) => {
      if (!flags[i] || !pp.steps.some(s => s.valid_utc === t)) return;
      const b = profileDiagnostics(h, i, { elevation: r.elevation, levels: L, category: 'model', source: id, valid_utc: t, native: true }).d;
      const a = atmosDiagnostics(h, i, { elevation: r.elevation, levels: L, times: h.time, native: flags });
      rows.push({ valid_utc: t, dcape: val(a.dcape, 'j_per_kg'), srh_0_1km_assumed_left: val(a.srh_0_1km.by_motion.bunkers_left, 'm2_s2'), srh_0_3km_assumed_left: val(a.srh_0_3km.by_motion.bunkers_left, 'm2_s2'), srh_0_3km_assumed_right: val(a.srh_0_3km.by_motion.bunkers_right, 'm2_s2'), srh_0_3km_mean_wind: val(a.srh_0_3km.by_motion.mean_wind_0_6km, 'm2_s2'),
        lcl_agl_m: val(a.subcloud, 'lcl_agl_m'), surface_dewpoint_depression_c: val(a.subcloud, 'surface_depression_c'),
        shear_0_6km_kmh: pick(b, 'shear_0_6km', 'kmh') ?? null, lapse_700_500: pick(b, 'lapse_700_500', 'c_per_km') ?? pick(b, 'lapse_700_500', 'value') ?? null,
        dz500_12h_m: a.height_tendency_500.changes?.['12h']?.m ?? null, upper_max: val(a.upper_winds, 'max'),
        boundary_layer_height_m: h.boundary_layer_height?.[i] ?? null, vv700_pa_s: h.vertical_velocity_700hPa?.[i] ?? null });
    });
    m.places[place] = { elevation_m: pp.elevation_m, grid: [pp.grid_latitude, pp.grid_longitude], levels_below_ground: rows.length ? atmosDiagnostics(h, r.times.findIndex(t => t === rows[0].valid_utc), { elevation: r.elevation, levels: L }).levels_below_ground : [],
      surface_missing: pp.surface_missing, levels_supplied: pp.levels_supplied, steps: rows };
  }
}
writeFileSync(`docs/dwie/atmos/profiles4-summary-${tag}.json`, JSON.stringify(out, null, 1));
console.log(Object.entries(out.models).map(([k, v]) => `${k}: ${Object.entries(v.places || {}).map(([p, x]) => `${p} ${x.steps.length} steps`).join(', ')}`).join('\n'));
