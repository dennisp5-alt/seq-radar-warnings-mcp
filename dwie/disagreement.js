// DWIE model-disagreement intelligence (Phase 2B). Before a difference between two models is called a genuine
// atmospheric disagreement, every mundane explanation is checked: different initialisation cycles, different native
// time resolution or an interpolated step, a field one model lacks (or offers only from pressure levels), terrain,
// and shared ancestry. A newer run is never assumed to be more accurate.
import { source } from './registry.js';
import { profileDiagnostics } from './diagnostics.js';

const fam = (id) => { try { return source(id).ic; } catch { return id; } };

/**
 * @param {object} a {source, init_utc, valid_utc, native, step_h, value, available, levels_only, grid_elevation_m}
 * @param {object} b same shape
 * @param {object} o {variable, tolerance, surface (true for 2 m / 10 m variables)}
 */
export function classifyDisagreement(a, b, { variable, tolerance, surface = false }) {
  const why = [];
  const ab = { a: { source: a.source, value: a.available ? a.value : null }, b: { source: b.source, value: b.available ? b.value : null } };
  if (!a.available || !b.available) return { variable, comparable: false, ...ab, categories: ['missing_fields'], explanation: `${!a.available ? a.source : b.source} does not provide it` };
  if (Boolean(a.levels_only) !== Boolean(b.levels_only)) return { variable, comparable: false, ...ab, categories: ['missing_fields'], explanation: `${a.levels_only ? a.source : b.source} offers it from pressure levels only (no surface data): not the same quantity` };
  const diff = Math.round((b.value - a.value) * 10) / 10;
  if (a.init_utc && b.init_utc && a.init_utc !== b.init_utc) why.push({ category: 'different_cycles', detail: `runs ${Math.round(Math.abs(Date.parse(a.init_utc) - Date.parse(b.init_utc)) / 3600e3)} h apart` });
  if (a.step_h && b.step_h && a.step_h !== b.step_h) why.push({ category: 'different_resolution', detail: `native steps ${a.step_h} h and ${b.step_h} h` });
  if (a.native === false || b.native === false) why.push({ category: 'interpolation_artefact', detail: 'one value is interpolated between native steps' });
  if (surface && Number.isFinite(a.grid_elevation_m) && Number.isFinite(b.grid_elevation_m) && Math.abs(a.grid_elevation_m - b.grid_elevation_m) > 100) why.push({ category: 'terrain', detail: `model ground differs by ${Math.round(Math.abs(a.grid_elevation_m - b.grid_elevation_m))} m` });
  const shared = fam(a.source) === fam(b.source);
  if (shared) why.push({ category: 'shared_ancestry', detail: `both start from ${fam(a.source)} analyses: agreement is not independent, and disagreement reflects model physics or AI emulation` });
  const large = Math.abs(diff) >= tolerance;
  const confounded = why.some(w => ['different_cycles', 'interpolation_artefact', 'terrain'].includes(w.category));
  const categories = large ? (confounded ? why.map(w => w.category) : ['genuine', ...why.map(w => w.category)]) : ['within_tolerance', ...why.map(w => w.category)];
  return { variable, comparable: true, a: { source: a.source, value: a.value }, b: { source: b.source, value: b.value }, difference: diff, tolerance, large, categories, reasons: why,
    explanation: !large ? 'within tolerance' : confounded ? 'large, but at least partly explained by cycle, interpolation or terrain differences' : 'large and not explained by cycle, resolution, terrain or missing fields: a genuine disagreement' };
}

/**
 * Why did a newer cycle change an instability diagnostic? Recompute the parcel swapping one part of the profile at a
 * time from the new run into the old: surface (2 m T and dew point, surface pressure), the low levels (925-700 hPa)
 * and mid/upper levels (600 hPa and above). Contributions are approximate (interactions remain) and are reported as
 * such. Returns the CAPE of each hybrid.
 */
export function attributeCycleChange(hOld, iOld, hNew, iNew, { elevation, levels, parcel = 'ml' }) {
  const part = { surface: ['temperature_2m', 'dew_point_2m', 'surface_pressure'], low: levels.filter(p => p >= 700), upper: levels.filter(p => p < 700) };
  const keysFor = (name) => (name === 'surface' ? part.surface : part[name].flatMap(p => ['temperature', 'dew_point', 'geopotential_height', 'relative_humidity'].map(v => `${v}_${p}hPa`)));
  const one = (src, i) => Object.fromEntries(Object.entries(src).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, [v[i]]]));
  const old1 = one(hOld, iOld), new1 = one(hNew, iNew);
  const cape = (h) => { const r = profileDiagnostics(h, 0, { elevation, levels }); return r.d[parcel]?.available ? r.d[parcel].cape : null; };
  const base = cape(old1), full = cape(new1);
  const out = { parcel, old_cape: base, new_cape: full, change: base !== null && full !== null ? Math.round(full - base) : null, contributions: {} };
  for (const name of ['surface', 'low', 'upper']) {
    const h = { ...old1 }; for (const k of keysFor(name)) if (k in new1) h[k] = new1[k];
    const c = cape(h); out.contributions[name] = c !== null && base !== null ? Math.round(c - base) : null;
  }
  const known = Object.values(out.contributions).filter(v => v !== null);
  out.interaction = out.change !== null && known.length === 3 ? Math.round(out.change - known.reduce((s, v) => s + v, 0)) : null;
  out.note = 'Each contribution swaps one layer from the newer run into the older profile; the remainder is interaction between layers. The newer run is not assumed to be more accurate.';
  return out;
}
