// Phase 2 example expanded reports. (a) 10 Dec benchmark at the noon cut-off from the archive; (b) a live target-day
// investigation from the Phase 2 live checks. Model data only.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { archiveInputs } from './archive-inputs.mjs';
import { investigate } from '../../dwie/investigation.js';
import { assess } from '../../dwie/assessment.js';
import { classifyDisagreement, attributeCycleChange } from '../../dwie/disagreement.js';
import { profileDiagnostics } from '../../dwie/diagnostics.js';
import { renderExpanded } from '../../dwie/report2.js';
import { familyAgreement } from '../../dwie/ensembles.js';

const ROOT = new URL('../../', import.meta.url).pathname;
const gz = (p) => JSON.parse(gunzipSync(readFileSync(ROOT + p)).toString());
const which = process.argv[2] || 'both';
const rowsPath = process.argv[3] || '/tmp/p2/rows.json';

if (which !== 'live') {
  // ---------------- (a) 10 Dec at noon
  const inp = archiveInputs('2026-12-10', '2026-12-10T02:00Z'); const inv = investigate(inp);
  const P = gz('docs/dwie/phase2/profiles.json.gz'), PT = gz('docs/dwie/phase2/points.json.gz');
  const at = (model, init, st, v) => P.find(p => p.model === model && p.init === init && p.station === st && p.valid === v && p.src === 'run');
  const pt = (model, init, st, v) => PT.find(p => p.model === model && p.init === init && p.station === st && p.valid === v && p.src === 'run');
  const v = '2026-12-10T06:00Z', step = { ecmwf: 3, gfs: 3 };
  const side = (model, init, key, field) => { const p = at(model, init, 'toowoomba', v); const x = p?.d?.[key]; return { source: model === 'ecmwf' ? 'ecmwf_ifs025' : 'gfs_seamless', init_utc: init.replace(/T(\d\d)Z/, 'T$1:00Z'), valid_utc: v, native: true, step_h: step[model], available: Boolean(x?.available), levels_only: x?.levels_only, value: x?.[field] ?? null }; };
  const sideSfc = (model, init, f) => { const p = pt(model, init, 'toowoomba', v); return { source: model === 'ecmwf' ? 'ecmwf_ifs025' : 'gfs_seamless', init_utc: init.replace(/T(\d\d)Z/, 'T$1:00Z'), valid_utc: v, native: true, step_h: 3, available: p?.[f] != null, value: p?.[f], grid_elevation_m: p?.orog }; };
  const dis = [
    classifyDisagreement(sideSfc('ecmwf', '2026-12-09T18Z', 'td2'), sideSfc('gfs', '2026-12-09T18Z', 'td2'), { variable: 'surface dew point (°C), Toowoomba 4 pm', tolerance: 2, surface: true }),
    classifyDisagreement(side('ecmwf', '2026-12-09T18Z', 'ml', 'cape'), side('gfs', '2026-12-09T18Z', 'ml', 'cape'), { variable: 'ML CAPE (J/kg), 4 pm', tolerance: 500 }),
    classifyDisagreement(side('ecmwf', '2026-12-09T18Z', 'ml', 'cin'), side('gfs', '2026-12-09T18Z', 'ml', 'cin'), { variable: 'ML CIN (J/kg), 4 pm', tolerance: 50 }),
    classifyDisagreement(side('ecmwf', '2026-12-09T12Z', 'ml', 'cape'), side('gfs', '2026-12-09T18Z', 'ml', 'cape'), { variable: 'ML CAPE (J/kg): ECMWF 7 am run vs GFS noon run', tolerance: 500 }),
    classifyDisagreement(side('ecmwf', '2026-12-09T18Z', 'precipitable_water', 'mm'), side('gfs', '2026-12-09T18Z', 'precipitable_water', 'mm'), { variable: 'precipitable water (mm)', tolerance: 5 }),
    classifyDisagreement(side('ecmwf', '2026-12-09T18Z', 'shear_0_6km', 'kmh'), side('gfs', '2026-12-09T18Z', 'shear_0_6km', 'kmh'), { variable: '0-6 km shear (km/h)', tolerance: 15 }),
  ];
  const rows = JSON.parse(readFileSync(rowsPath, 'utf8')); const row = (id) => rows.find(r => r.id === id);
  const attribution = [];
  for (const [model, o, nw, lo, ln] of [['ecmwf', '2026-12-09T12Z', '2026-12-09T18Z', 18, 12], ['gfs', '2026-12-09T12Z', '2026-12-09T18Z', 18, 12]]) {
    const ro = row(`${model}|${o}|${lo}|toowoomba|run`), rn = row(`${model}|${nw}|${ln}|toowoomba|run`);
    if (!ro || !rn) continue;
    for (const parcel of ['sb', 'ml']) attribution.push({ label: `${model.toUpperCase()} ${o.slice(11, 13)}→${nw.slice(11, 13)} UTC, Toowoomba, 4 pm`, ...attributeCycleChange(ro.h, 0, rn.h, 0, { elevation: ro.elevation, levels: ro.levels, parcel }) });
  }
  const profiles = ['ecmwf', 'gfs'].map(m => { const p = at(m, '2026-12-09T18Z', 'toowoomba', v); return { source: m, valid_utc: v, native_step: true, d: p.d }; });
  const sev = (d) => [
    { factor: 'hail-growth-zone buoyancy (approximate)', value: d.hail_growth_zone?.value ?? null, unit: 'K', stance: (d.hail_growth_zone?.value ?? 0) >= 10 ? 'supports' : 'context' },
    { factor: 'precipitable water (heavy-rain potential)', value: d.precipitable_water?.mm ?? null, unit: 'mm', stance: (d.precipitable_water?.mm ?? 0) >= 40 ? 'supports' : 'context' },
    { factor: 'freezing level AGL (high levels reduce hail reaching the ground)', value: d.freezing_level?.agl_m ?? null, unit: 'm', stance: 'context' }];
  const md = renderExpanded({ title: '10 Dec 2026 benchmark: Downs (Toowoomba), noon cut-off, expanded investigation', inv, assessment: assess(inv, { severity: sev(at('ecmwf', '2026-12-09T18Z', 'toowoomba', v).d) }), disagreements: dis, attribution, profiles,
    limitations: ['Archive replay: no station observations, soundings, radar or satellite were used at the cut-off.', 'Assessment rules were written knowing the exploratory set (15 Nov to 10 Dec); they are validated only on the hold-out from 12 Dec (protocol).',
      'Model ground at Toowoomba is about 170 m below the station (ECMWF derived 473 m, GFS 460 m, BOM station 640.9 m).', 'Forecast steps are 3-hourly; changes between steps are not resolved.'] });
  writeFileSync(ROOT + 'docs/dwie/examples/expanded-2026-12-10-noon.md', md); console.log('written (a)');
}

if (which !== 'archive') {
  // ---------------- (b) live target day
  const dir = ROOT + 'docs/dwie/live/';
  const pf = readdirSync(dir).filter(f => /^profiles-\d+\.json$/.test(f)).sort().at(-1);
  const raw = gz('docs/dwie/live/' + pf.replace('profiles-', 'profiles-raw-').replace('.json', '.json.gz'));
  const res = JSON.parse(readFileSync(dir + pf, 'utf8'));
  const target = process.argv[4] || '2026-12-16', v = `${target}T06:00Z`;
  const LEVELS = [1000, 925, 850, 700, 600, 500, 400, 300, 250, 200];
  const profiles = [], ph = {};
  for (const [id, item] of Object.entries(res.items)) {
    const r = raw[`${id}|toowoomba`]; if (!r) continue;
    const i = r.times.indexOf(v); if (i < 0) continue;
    const d = profileDiagnostics(r.hourly, i, { elevation: r.elevation, levels: LEVELS, source: id, valid_utc: v, native: true });
    profiles.push({ source: id, valid_utc: v, native_step: true, d: d.d, step_h: item.native_step_hours, init: item.init_utc, h: r.hourly, i });
    ph[id] = { d: d.d, init: item.init_utc, step: item.native_step_hours, rh500: r.hourly.relative_humidity_500hPa?.[i], rh700: r.hourly.relative_humidity_700hPa?.[i], elev: r.elevation };
  }
  const side = (id, key, field) => ({ source: id, init_utc: ph[id]?.init, valid_utc: v, native: true, step_h: ph[id]?.step, available: Boolean(ph[id]?.d?.[key]?.available), levels_only: ph[id]?.d?.[key]?.levels_only, value: ph[id]?.d?.[key]?.[field] ?? null });
  const dis = [
    classifyDisagreement(side('ecmwf_ifs025', 'sb', 'cape'), side('ecmwf_aifs025_single', 'sb', 'cape'), { variable: 'SB CAPE (J/kg)', tolerance: 500 }),
    classifyDisagreement(side('ecmwf_ifs025', 'sb', 'cape'), side('gfs_seamless', 'sb', 'cape'), { variable: 'SB CAPE (J/kg)', tolerance: 500 }),
    classifyDisagreement(side('ecmwf_aifs025_single', 'mu', 'cape'), side('ncep_aigfs025', 'mu', 'cape'), { variable: 'MU CAPE (J/kg)', tolerance: 500 }),
    classifyDisagreement(side('ecmwf_ifs025', 'precipitable_water', 'mm'), side('ncep_aigfs025', 'precipitable_water', 'mm'), { variable: 'precipitable water (mm)', tolerance: 5 }),
    classifyDisagreement(side('gfs_seamless', 'shear_0_6km', 'kmh'), side('ncep_aigfs025', 'shear_0_6km', 'kmh'), { variable: '0-6 km shear (km/h)', tolerance: 15 }),
    classifyDisagreement(side('ecmwf_ifs025', 'freezing_level', 'agl_m'), side('gfs_seamless', 'freezing_level', 'agl_m'), { variable: 'freezing level AGL (m)', tolerance: 300 }),
  ];
  // Evidence in the Phase 1 format from the live profiles (lift is unavailable: point data only).
  const prof = Object.entries(ph).filter(([id]) => ['ecmwf_ifs025', 'gfs_seamless'].includes(id)).map(([id, x]) => ({ model: id === 'ecmwf_ifs025' ? 'ecmwf' : 'gfs', init_utc: x.init, valid_utc: v, station: 'toowoomba',
    ml: x.d.ml?.available ? { cape: x.d.ml.cape, cin: x.d.ml.cin } : null, entraining_sb: x.d.entraining_cape?.available ? { entraining_jkg: x.d.entraining_cape.value } : null, rh500: x.rh500, rh700: x.rh700,
    shear06: x.d.shear_0_6km?.available ? x.d.shear_0_6km.kmh / 3.6 : null, hail_growth_zone: x.d.hail_growth_zone }));
  const ensStarts = readdirSync(dir).filter(f => /^ensembles2?-\d+\.json$/.test(f)).map(f => JSON.parse(readFileSync(dir + f, 'utf8')).started_utc);
  const cutoff = [res.started_utc, ...ensStarts].sort().at(-1).slice(0, 16) + 'Z';   // the latest data used
  const inv = investigate({ target_day_aest: target, area: 'downs', place: 'toowoomba', cutoff_utc: cutoff, window_valid_utc: [v],
    runs: prof.map(p => ({ model: p.model, init_utc: p.init_utc, issuance: 'live' })), profiles: prof, areas: [], points: [], climatology: {},
    expected_sources: ['cmc_gem_gdps', 'meteofrance_arpege_world'], missing_kinds: ['regional lift fields (point data only in live checks)', 'station observations at the cut-off (live check kept separate)', 'radar and satellite'] });
  const ensFiles = readdirSync(dir).filter(f => /^ensembles2?-\d+\.json$/.test(f)).sort();
  const items = {}; for (const f of ensFiles) Object.assign(items, JSON.parse(readFileSync(dir + f, 'utf8')).items);
  const day = new Date(Date.parse(target) + 86400e3).toISOString().slice(0, 10);
  const rd = Object.fromEntries(Object.entries(items).filter(([, e]) => e.status === 'ok').map(([id, e]) => [id, e.rain_days.find(d => d.window_end_utc.startsWith(day)) || null]));
  // Family view: members pooled within each initial-condition family (a member-weighted raw fraction); research
  // ensembles (WeatherNext) are shown but kept out of the family count.
  const fams = {};
  for (const [id, d] of Object.entries(rd)) {
    if (!d || items[id].research_only) continue;
    const f = ({ ecmwf_ifs025_ensemble: 'ecmwf', ecmwf_aifs025_ensemble: 'ecmwf', ncep_gefs025: 'noaa', ncep_aigefs025: 'noaa', dwd_icon_global_eps: 'dwd', ukmo_global_ensemble_20km: 'ukmo', cmc_gem_global_ensemble: 'cmc' })[id];
    const x = (fams[f] ??= { family: f, ensembles: [], members: 0, hits: 0 }); x.ensembles.push(id); x.members += d.members; x.hits += d.raw_exceedance_percent.ge_5mm * d.members / 100;
  }
  const family = { families: Object.values(fams).map(x => ({ family: x.family, ensembles: x.ensembles, members: x.members, raw_percent_ge: Math.round(1000 * x.hits / x.members) / 10 })) };
  const sd = ph.ecmwf_ifs025?.d || {};
  const sev = [{ factor: 'precipitable water (heavy-rain potential)', value: sd.precipitable_water?.mm ?? null, unit: 'mm', stance: (sd.precipitable_water?.mm ?? 0) >= 40 ? 'supports' : 'context' },
    { factor: 'hail-growth-zone buoyancy (approximate)', value: sd.hail_growth_zone?.value ?? null, unit: 'K', stance: (sd.hail_growth_zone?.value ?? 0) >= 10 ? 'supports' : 'context' }];
  const md = renderExpanded({ title: `Live investigation example: Downs (Toowoomba), ${target} 4 pm`, inv, assessment: assess(inv, { severity: sev }), disagreements: dis, profiles: profiles.map(({ h, i, ...p }) => p),
    ensembles: { day, family, items: Object.fromEntries(Object.entries(items).filter(([, e]) => e.status === 'ok')) },
    limitations: ['Live point data: regional convergence and ascent are not available, so lift is reported as missing, not as absent.', 'AI models are 6-hourly; 4 pm AEST is a native step for all four models used here.',
      'AIGFS has no 2 m dew point or humidity: its surface-based parcels are unavailable and its MU parcel uses pressure levels only.', 'Ensemble percentages are raw member fractions, not calibrated probabilities.',
      `Model runs differ: ${Object.entries(ph).map(([id, x]) => `${id} ${x.init}`).join('; ')}.`] });
  writeFileSync(ROOT + `docs/dwie/examples/expanded-live-${target}.md`, md); console.log('written (b)');
}
