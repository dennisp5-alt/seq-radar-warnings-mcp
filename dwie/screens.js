// Phase 6.2–6.6: investigation screens as structured, read-only data. Each builder takes stored records (frozen
// investigations, saved targets, ledger snapshots, observation summaries, claims) and returns plain data for the
// web preview, the Android experimental screen, copy/export text, the API and MCP tools. No builder fetches, and
// none recomputes a forecast: scientific numbers come from the frozen record or from the validated modules.
import { val, fmt } from './contracts.js';
import { SOURCES, source } from './registry.js';
import { CAPABILITIES, independentOpinions } from './capabilities.js';
import { DIMENSIONS } from './confidence.js';
import { leadBand } from './leadtime.js';
import { labelProfileV2 } from './soundings.js';
import { parcelDiagnostics } from './parcelx.js';
import { evolutionSeries, persistenceChain, compareVersions, explainChanges } from './evolution.js';
import { droppedAlternatives } from './narrative.js';
import { THRESHOLDS, levelLabel } from './severe-thresholds.js';
import { OFFSHORE_POINTS } from './targets.js';
import { labelledStatement } from './summarystats.js';

const RAW = 'raw ensemble probability (uncalibrated member fraction; Phase 7 calibration has not been done)';
const notAvail = (reason) => ({ status: 'not available', reason });
const day0 = (inv) => inv.target ?? inv.days?.[0];
const ensIds = (inv) => Object.keys(inv.ensembles || {});
const detIds = (inv) => Object.keys(inv.deterministic || {});
const leadH = (init, day) => init ? Math.round((Date.parse(`${day}T00:00:00+10:00`) + 12 * 3600e3 - Date.parse(init.replace(/Z?$/, 'Z'))) / 36e5) : null;
export const ACTIONS = Object.freeze([
  ['full', 'View full investigation'], ['atmosphere', 'View atmospheric analysis'], ['evolution', 'View forecast evolution'], ['models', 'View model comparisons'],
  ['observations', 'View observations'], ['claims', 'View external forecast comparison'], ['copy_summary', 'Copy forecast summary'], ['copy_full', 'Copy full investigation'],
].map(([id, label]) => Object.freeze({ id, label, triggers_fetch: false })));

/** Official warnings stay separate and visible; "not retrieved" is never shown as "no warnings". */
export function officialLayer(warnings) {
  if (warnings === null || warnings === undefined) return { source: 'Bureau of Meteorology', authoritative: true, status: 'not retrieved in this view', items: [], note: 'Check bom.gov.au for current warnings. Absence here does not mean no warnings are current.' };
  return { source: 'Bureau of Meteorology', authoritative: true, status: warnings.length ? 'current warnings' : 'no current warnings in the retrieved feed', items: warnings, retrieved_utc: warnings.retrieved_utc ?? null,
    note: 'Official warnings are shown for safety only. They are never an input to the independent investigation.' };
}

// ---------------- 6.2 overview
export function overviewScreen(inv, { place, target = null, versions = null, officialWarnings = null, nowUtc = null } = {}) {
  const s = inv.synthesis?.[place]; if (!s) throw new Error(`no synthesis for ${place} in ${inv.version}`);
  const cycles = inv.model_cycles || {};
  const ages = Object.entries(cycles).map(([id, c]) => ({ id, init_utc: c, age_h: nowUtc ? Math.round((Date.parse(nowUtc) - Date.parse(c.replace(/Z?$/, 'Z'))) / 36e5) : null }));
  const conf = (inv.confidence || []).map(c => ({ dimension: c.dimension, level: c.level ?? null, reason: c.reason ?? null }));
  return {
    official_warnings: officialLayer(officialWarnings),
    status: { experimental: true, engine: 'shadow', frozen: true, text: 'Independent experimental investigation. Frozen before any official forecast or external claim was consulted.' },
    location: { id: place, name: inv.places?.[place] ?? place, kind: 'place' },
    target: { id: target?.id ?? null, name: target?.name ?? null, focus_day: day0(inv), days: inv.days ?? [day0(inv)] },
    version: { selected: inv.version, available: versions ?? [inv.version] },
    issue_utc: inv.created_utc ?? null,
    model_cycles: cycles,
    freshness: { inputs_cutoff_utc: inv.inputs_cutoff_utc ?? null, oldest_cycle_utc: Object.values(cycles).sort()[0] ?? null, cycle_ages_h: ages,
      mixed_cycles: new Set(Object.values(cycles)).size > 1, note: nowUtc ? null : 'age not shown: no reference time supplied' },
    summary: { statement: s.lead_statement ?? s.leading, labelled_statement: labelledStatement(inv, { place }), statement_note: 'statement = frozen wording; labelled_statement = same values with corrected derivation labels (report15-2)', detail: s.leading, lead_days: val(s.lead_days), lead_band: s.lead_days !== undefined ? leadBand(s.lead_days * 24).band : null, confidence: s.confidence ?? null },
    supporting: s.supporting?.length ? s.supporting : [],
    limiting: [...(s.limiting || []), ...(inv.warnings || []).filter(w => /lead|cycle|lacks|not reaching/i.test(w))],
    alternatives: s.alternatives || [],
    disagreements: { deterministic: s.deterministic_disagreement || [], scenario_kinds: inv.scenario_comparison?.kind ?? null, displacement: (inv.scenario_comparison?.displacement || []).slice(0, 5) },
    confidence: conf,
    monitoring_areas: Object.entries(inv.scenario_comparison?.pressure || {}).map(([pt, p]) => ({ id: pt, kind: 'offshore sampling point', lat: OFFSHORE_POINTS[pt]?.[0] ?? null, lon: OFFSHORE_POINTS[pt]?.[1] ?? null, spread_hpa: val(p.spread_hpa), classification: p.kind })),
    actions: ACTIONS,
  };
}

// ---------------- 6.3 scientific screens
export function synopticScreen(inv, { place, day = day0(inv) } = {}) {
  const meta = (id) => ({ model: id, init_utc: inv.model_cycles?.[id] ?? null, valid: `${day} AEST (daily extreme)`, resolution: source(id)?.name ?? id, method: 'point-sampled model output at the investigation places; not a field analysis' });
  const msl = detIds(inv).map(id => ({ ...meta(id), units: 'hPa', place_min: val(inv.deterministic[id].places?.[place]?.[day]?.msl_min),
    offshore_min: Object.fromEntries(Object.entries(inv.deterministic[id].offshore || {}).map(([k, v]) => [k, val(v.msl_min)])) }));
  const wind = detIds(inv).map(id => ({ ...meta(id), units: 'km/h', afternoon_surface_wind: inv.deterministic[id].places?.[place]?.[day]?.wind_afternoon ?? null }));
  const gridded = notAvail('needs gridded fields; the gridded pilot is not approved, so no field is drawn');
  return { place, day, mean_sea_level_pressure: msl, surface_wind: wind,
    pressure_gradients: gridded, surface_troughs: gridded, fronts: gridded, southerly_changes: notAvail('needs gridded or station sequences; not in this record'),
    circulation_850: notAvail('850 hPa winds were fetched for deterministic models but are not kept in this frozen record'), geopotential_500: notAvail('not kept in this frozen record'),
    upper_troughs: gridded, jet: gridded, ascent_subsidence: notAvail('vertical velocity is stored but not interpreted (sign and units unverified)'), moisture_transport: gridded, low_level_jets: gridded,
    evolution: inv.scenario_comparison?.pressure ? Object.entries(inv.scenario_comparison.pressure).map(([pt, p]) => ({ point: pt, spread_hpa: val(p.spread_hpa), kind: p.kind, values: p.values.map(v => ({ source: v.source, hpa: val(v.hpa) })) })) : [],
    rule: 'No synoptic feature is drawn where the underlying data is missing.' };
}

/** Hands a level profile to the validated parcel module in its own input layout (no new thermodynamics here). */
export function profileToHourly(p) {
  const sf = p.surface; if (!sf || val(sf.t) === null || val(sf.td) === null || val(sf.elevation_m) === null) return null;
  const h = { temperature_2m: [sf.t], dew_point_2m: [sf.td], surface_pressure: [val(sf.p)], wind_speed_10m: [val(sf.wspd)], wind_direction_10m: [val(sf.wdir)] };
  for (const l of p.levels || []) { h[`temperature_${l.p}hPa`] = [val(l.t)]; h[`dew_point_${l.p}hPa`] = [val(l.td)]; h[`geopotential_height_${l.p}hPa`] = [val(l.z)]; h[`wind_speed_${l.p}hPa`] = [val(l.wspd)]; h[`wind_direction_${l.p}hPa`] = [val(l.wdir)]; }
  return h;
}
/** Skew-T/log-P and hodograph data from stored profiles; profile kind labels are enforced; below-ground levels removed. */
export function soundingsScreen(profiles) {
  return { profiles: profiles.map(p => {
    let label; try { label = labelProfileV2(p); } catch (e) { return { kind: p.kind ?? null, status: 'refused', reason: e.message }; }
    const sfc = val(p.surface_hpa);
    const levels = (p.levels || []).map(l => ({ p: l.p, t: val(l.t), td: val(l.td), wspd_kmh: val(l.wspd), wdir: val(l.wdir), z_m: val(l.z) }));
    const above = levels.filter(l => sfc === null || l.p <= sfc);
    const masked = levels.filter(l => sfc !== null && l.p > sfc).map(l => l.p);
    const hodo = above.filter(l => l.wspd_kmh !== null && l.wdir !== null).map(l => { const r = l.wdir * Math.PI / 180; return { p: l.p, u: Math.round(-l.wspd_kmh * Math.sin(r) * 10) / 10, v: Math.round(-l.wspd_kmh * Math.cos(r) * 10) / 10 }; });
    const hourly = p.hourly ?? profileToHourly(p);
    let diag = hourly ? parcelDiagnostics(hourly, p.index ?? 0, p.elevation_m ?? p.surface?.elevation_m ?? null) : notAvail('no surface values supplied, so the validated parcel module cannot run');
    const g = (o, k) => (o && o.status !== 'unavailable' ? val(o[k]) : null);
    const P = diag.parcels || {};
    const summary = diag.status === 'ok' ? { mlcape_jkg: g(P.ml100, 'cape_jkg'), sbcape_jkg: g(P.sb, 'cape_jkg'), sbcape_envelope_jkg: diag.sb_envelope?.range_jkg ?? null, mucape_jkg: g(P.mu, 'cape_jkg'),
      cin_jkg: g(P.sb, 'cin_jkg'), lcl_hpa: g(P.sb, 'lcl_hpa'), lfc_hpa: g(P.sb, 'lfc_hpa'), el_hpa: g(P.sb, 'el_hpa'), el_note: P.sb?.buoyant_at_top ? `parcel still buoyant at the profile top (${P.sb.top_hpa} hPa): equilibrium level lies above the data, so none is shown` : null, lapse_rates_c_per_km: diag.lapse_rates_c_per_km,
      boundary_layer: diag.boundary_layer, moisture_depth: diag.moisture_depth, entraining_cape_jkg: val(diag.entraining_cape_jkg), elevated_instability: val(P.mu?.cape_jkg) !== null && val(P.sb?.cape_jkg) !== null ? (P.mu.cape_jkg > P.sb.cape_jkg + 100 ? 'most-unstable parcel above the surface has more CAPE (elevated instability possible)' : 'no clear elevated instability') : null,
      method: diag.method } : null;
    return { kind: p.kind, label: label.label, synthetic: p.kind === 'synthetic_profile', status: 'ok', surface_hpa: sfc, levels: above, masked_below_ground_hpa: masked, hodograph: hodo, diagnostics: summary ?? diag,
      missing: ['t', 'td', 'wspd_kmh', 'z_m'].filter(k => above.some(l => l[k] === null)).map(k => `${k} missing at some levels`) };
  }) };
}

const CONVENTIONAL = ['ecmwf_ifs025', 'gfs_seamless', 'icon_global', 'ukmo_global_10km', 'cmc_gem_gdps', 'jma_gsm', 'meteofrance_arpege_world', 'cma_grapes_global'];
const AI = ['ecmwf_aifs025_single', 'ncep_aigfs025', 'ecmwf_aifs025_ensemble', 'ncep_aigefs025', 'google_weathernext2_ensemble', 'google_weathernext3_ensemble_mean', 'gfs_graphcast025', 'windborne'];
const STATUS_TEXT = { core: 'available (core)', unvalidated: 'available, not validated', research: 'research only', planned: 'planned, not providing guidance', held: 'held, not providing guidance', stale: 'stale, not providing guidance', separate: 'separate (official BOM model)' };
export function modelsScreen(inv, { place, day = day0(inv) } = {}) {
  const row = (id) => {
    const s = SOURCES.find(x => x.id === id); const inRec = !!(inv.deterministic?.[id] || inv.ensembles?.[id]);
    const d = inv.deterministic?.[id]?.places?.[place]?.[day];
    return { id, name: s?.name ?? id, family: s?.family ?? null, kind: s?.kind ?? null, registry_status: STATUS_TEXT[s?.status] ?? s?.status ?? 'unknown', horizon_days: val(CAPABILITIES[id]?.horizon_d?.value),
      in_this_investigation: inRec, init_utc: inv.model_cycles?.[id] ?? null,
      values: d ? { tmax_c: val(d.tmax), tmin_c: val(d.tmin), rain_mm: val(d.rain_mm), cape_jkg: val(d.cape_max), gust_kmh: val(d.gust_max), msl_min_hpa: val(d.msl_min) } : null,
      missing_variables: d?.missing ?? [], note: inRec ? null : 'not fetched for this target; no guidance shown' };
  };
  const aiRows = AI.map(id => ({ ...row(id), parent_analysis: SOURCES.find(x => x.id === id)?.family ?? 'none recorded', independence: 'counted with its parent analysis family, not as an independent opinion' }));
  const used = [...detIds(inv), ...ensIds(inv).filter(id => !inv.ensembles[id].research_only)];
  return { conventional: CONVENTIONAL.map(row), ai: aiRows, independence: independentOpinions(used), rule: 'AI and conventional outputs that share an analysis family are not pooled as independent opinions.' };
}

export function ensembleScreen(inv, { place, day = day0(inv) } = {}) {
  return { place, day, probability_label: RAW, families: ensIds(inv).map(id => {
    const e = inv.ensembles[id], p = e.places?.[place], d = p?.days?.[day];
    const expected = val(e.members ?? source(id)?.members);
    return { id, family: e.family, research_only: !!e.research_only, init_utc: e.init_utc, lead_h: leadH(e.init_utc, day), members_expected: expected, members_returned: val(p?.members_returned),
      members_missing: expected !== null && val(p?.members_returned) !== null ? Math.max(0, expected - p.members_returned) : null,
      tmax_c: d ? { p10: val(d.tmax[0]), median: val(d.tmax[1]), p90: val(d.tmax[2]) } : null, tmin_c: d ? { p10: val(d.tmin[0]), median: val(d.tmin[1]), p90: val(d.tmin[2]) } : null,
      rain_mm: d ? { median: val(d.rain_calendar?.median_mm), p90: val(d.rain_calendar?.p90_mm) } : null,
      exceedance: d ? Object.fromEntries(Object.entries(d.rain_calendar?.raw_exceedance_percent || {}).map(([k, v]) => [k, { percent: val(v), type: RAW }])) : null,
      accumulation_window: d?.rain_calendar?.actual ?? null, exact_window: d?.rain_calendar?.exact ?? null };
  }) };
}

const lvl = (x, t) => x === null ? null : x >= t.strong ? 3 : x >= t.elevated ? 2 : x >= t.some ? 1 : 0;
export function triggersScreen(inv, { place, day = day0(inv) } = {}) {
  const det = detIds(inv).map(id => inv.deterministic[id].places?.[place]?.[day]).filter(Boolean);
  const maxOf = (k) => { const v = det.map(d => val(d[k])).filter(x => x !== null); return v.length ? Math.max(...v) : null; };
  const cape = maxOf('cape_max'), td = maxOf('dew_point_max');
  const ing = (name, value, unit, stance, basis) => ({ ingredient: name, value: val(value), unit, stance, basis });
  return { place, day, resolution_note: 'Global-model point values: no thunderstorm initiation location can be inferred from coarse grids.', ingredients: [
    ing('Instability (deterministic CAPE, max of models)', cape, 'J/kg', cape === null ? 'missing' : cape >= THRESHOLDS.cape_jkg.some ? 'supportive' : 'limiting', 'existing severe thresholds (unchanged)'),
    ing('Surface moisture (max dew point)', td, '°C', td === null ? 'missing' : td >= THRESHOLDS.dew_point_min_c.value ? 'supportive' : 'limiting', 'existing severe thresholds (unchanged)'),
    ing('Moisture depth', null, '', 'missing', 'needs a profile (mdepth-1); not in this record'),
    ing('Surface heating', null, '', 'missing', 'needs hourly temperature and cloud; not in this record'),
    ing('Capping (CIN)', null, 'J/kg', 'missing', 'needs a profile'),
    ing('Convergence', null, '', 'missing', 'needs gridded fields (pilot not approved)'),
    ing('Moisture-flux convergence', null, '', 'missing', 'needs gridded fields (pilot not approved)'),
    ing('Frontal lifting', null, '', 'missing', 'needs gridded fields'),
    ing('Terrain-related lifting', null, '', 'missing', 'terrain-day-1 applies to daytime point diagnostics only'),
    ing('Wind shear', null, 'km/h', 'missing', 'needs a wind profile'),
    ing('Elevated instability', null, '', 'missing', 'needs a profile') ] };
}

export const SEVERE_HAZARDS = Object.freeze(['thunderstorm development', 'storm organisation', 'heavy rainfall', 'damaging winds', 'large hail', 'flash flooding', 'elevated nighttime convection']);
export function severeScreen(inv, { place, day = day0(inv) } = {}) {
  const det = detIds(inv).map(id => inv.deterministic[id].places?.[place]?.[day]).filter(Boolean);
  const mx = (k) => { const v = det.map(d => val(d[k])).filter(x => x !== null); return v.length ? Math.max(...v) : null; };
  const cape = mx('cape_max'), gust = mx('gust_max');
  const ens = ensIds(inv).filter(id => !inv.ensembles[id].research_only).map(id => inv.ensembles[id].places?.[place]?.days?.[day]).filter(Boolean);
  const p25 = ens.map(d => val(d.rain_calendar?.raw_exceedance_percent?.ge_25mm)).filter(x => x !== null);
  const support = { 'thunderstorm development': lvl(cape, THRESHOLDS.cape_jkg), 'storm organisation': null, 'heavy rainfall': null, 'damaging winds': null, 'large hail': null, 'flash flooding': null, 'elevated nighttime convection': null };
  return { place, day, rule: 'Environmental support is not a forecast that the hazard will occur. No warnings are issued; official warnings are authoritative.', thresholds_source: 'severe-core.js THRESHOLDS (unchanged; frozen copy dwie/severe-thresholds.js)',
    hazards: SEVERE_HAZARDS.map(h => ({ hazard: h, environmental_support: levelLabel(support[h]), occurrence: 'not forecast (environment only)',
      evidence: h === 'thunderstorm development' ? `max deterministic CAPE ${fmt(cape, 'J/kg', 0)} (thresholds ${THRESHOLDS.cape_jkg.some}/${THRESHOLDS.cape_jkg.elevated}/${THRESHOLDS.cape_jkg.strong})`
        : h === 'heavy rainfall' ? `raw P(≥25 mm) by family ${p25.length ? p25.map(x => `${x} %`).join(', ') : '–'} (${RAW})` : h === 'damaging winds' ? `max deterministic gust ${fmt(gust, 'km/h', 0)}; BOM severe criterion 90 km/h` : 'needs profile or gridded ingredients not in this record' })) };
}

export function confidenceScreen(inv) {
  const have = Object.fromEntries((inv.confidence || []).map(c => [c.dimension, c]));
  const wanted = ['synoptic pattern', 'temperature', 'moisture availability', 'instability', 'initiation', 'storm timing', 'storm location', 'severity', 'rainfall distribution', 'tropical development', 'model agreement', 'ensemble spread', 'observation quality', 'source completeness'];
  return { combined_percentage: null, rule: 'Dimensions are never combined into one percentage.', dimensions: wanted.map(d => ({ dimension: d, level: have[d]?.level ?? null, reason: have[d]?.reason ?? 'not assessed in this version',
    known_dimension: DIMENSIONS.includes(d) })), strengthen_or_weaken: ['later model cycles shifting family medians or wet-member share', 'observations nearer the date', 'gridded convergence and moisture flux (pilot not approved)', 'an observed sounding (access blocked)'] };
}

// ---------------- 9 maps
export const EVIDENCE_STYLES = Object.freeze({ observed: { line: 'solid', marker: 'filled circle' }, modelled: { line: 'dashed', marker: 'hollow circle' }, inferred: { line: 'dotted', marker: 'hollow diamond' },
  experimental: { line: 'dash-dot', marker: 'hollow square' }, official: { line: 'solid thick', marker: 'warning triangle' } });
export const SCALES = Object.freeze({ rain_probability: { units: '% of members (raw)', palette: 'single-hue blue, light→dark' }, rain_intensity: { units: 'mm', palette: 'green→yellow sequential' },
  severe_support: { units: 'qualitative class', palette: 'grey→purple (not red/orange, which are reserved for official warnings)' } });
export function mapLayers(inv, { target = null, stations = [], tropical = null } = {}) {
  const L = [];
  for (const p of target?.places || Object.keys(inv.places || {}).map(id => ({ id, name: inv.places[id] }))) L.push({ id: `sample-${p.id}`, layer: 'Model sampling locations', evidence_type: 'modelled', source: 'investigation places', lat: val(p.lat), lon: val(p.lon), label: p.name, precision: 'point sample of 0.25–0.5° model grids (no street-level precision)' });
  for (const [pt, xy] of Object.entries(OFFSHORE_POINTS)) L.push({ id: `offshore-${pt}`, layer: 'Offshore pressure samples', evidence_type: 'modelled', source: 'deterministic models', lat: xy[0], lon: xy[1], label: pt, values: inv.scenario_comparison?.pressure?.[pt]?.values ?? null });
  for (const s of stations) L.push({ id: `stn-${s.id}`, layer: 'Observation stations', evidence_type: 'observed', source: s.source, lat: val(s.lat), lon: val(s.lon), label: s.name });
  const off = (layer, reason) => ({ id: layer.toLowerCase().replace(/\W+/g, '-'), layer, evidence_type: 'experimental', available: false, reason });
  L.push(off('Gridded convergence', 'gridded pilot not approved'), off('Moisture transport', 'gridded pilot not approved'), off('Synoptic features', 'needs gridded fields'),
    off('Ensemble track alternatives', tropical ? 'no ensemble low positions stored' : 'no tropical record'), off('Radar', 'not authorised (NCI licence pending)'), off('Satellite', 'Himawari pilot not approved'));
  return { layers: L, legend: { styles: EVIDENCE_STYLES, scales: SCALES, rule: 'Rainfall probability, rainfall intensity and severe-weather support use separate scales and are never drawn on the same colour ramp. Inferred tracks are never drawn as observed.' } };
}

// ---------------- 6.5 evolution
export function evolutionScreen(target, versions, { place }) {
  const day = target.focus_day, pairs = [];
  for (let k = 1; k < versions.length; k++) {
    const rows = compareVersions(versions[k - 1], versions[k], { place, day });
    const appeared = ensIds(versions[k]).filter(id => !versions[k - 1].ensembles?.[id]).concat(detIds(versions[k]).filter(id => !versions[k - 1].deterministic?.[id]));
    const missing = ensIds(versions[k - 1]).filter(id => !versions[k].ensembles?.[id]);
    pairs.push({ from: versions[k - 1].version, to: versions[k].version, explained: explainChanges(rows, { place }), rows: rows.filter(r => r.classification !== 'no material change'),
      newly_available: appeared, missing, dropped_scenarios: droppedAlternatives(versions[k - 1].synthesis?.[place]?.alternatives || [], versions[k].synthesis?.[place]?.alternatives || [], rows),
      emerging_scenarios: (versions[k].synthesis?.[place]?.alternatives || []).filter(a => !(versions[k - 1].synthesis?.[place]?.alternatives || []).includes(a)) });
  }
  return { target: { id: target.id, name: target.name, focus_day: day }, place,
    versions: versions.map(v => ({ version: v.version, created_utc: v.created_utc, cycles: v.model_cycles, statement: v.synthesis?.[place]?.lead_statement ?? v.synthesis?.[place]?.leading ?? null,
      confidence: (v.confidence || []).map(c => ({ dimension: c.dimension, level: c.level })) })),
    series: ['tmax_median_c', 'rain_ge5_pct', 'rain_median_mm'].map(variable => ({ variable, label: variable === 'rain_ge5_pct' ? RAW : null, lines: evolutionSeries(versions, { place, day, variable }) })),
    changes: pairs, persistence: persistenceChain(versions, { place, day }), method: 'evo-1 (cause-classified; a model appearing or leaving is never a forecast change)' };
}

// ---------------- 21 sources and resources
export function resourcesScreen(ledger, audit, { nowUtc }) {
  const day = nowUtc.slice(0, 10), R = Object.entries(ledger.reservations || {});
  return { limits: { standard_daily_weighted: 1500, combined_hard_stop: 8000, rolling_hour: 300, archive_bytes: 20e9, gridded_daily_weighted: 0 },
    consumption: { day, dwie_weighted: val(ledger.api?.days?.[day]?.used_weighted) ?? 0, runs: ledger.api?.days?.[day]?.runs ?? [],
      shared_provider_ip: (ledger.api?.days?.[day]?.observations || []).slice(-1).map(o => ({ utc: o.utc, weighted: val(o.weighted), http_429: val(o.http_429), note: 'shared Open-Meteo counter for the runner address; includes other users, not DWIE consumption' }))[0] ?? null },
    reservations: { open: R.filter(([, v]) => v.status === 'reserved').map(([k]) => k), abandoned: R.filter(([, v]) => v.status === 'abandoned').map(([k]) => k), settled: R.filter(([, v]) => v.status === 'settled').length },
    halt: ledger.halt ?? null, archive: { used_bytes: val(ledger.archive?.used_bytes), remaining_bytes: val(ledger.archive?.budget_bytes) !== null ? ledger.archive.budget_bytes - ledger.archive.used_bytes : null },
    rolling_hour_peak: { reserved: val(audit.peak_at_reservation?.at_reservation), actual: val(audit.peak_actual?.actual), at_utc: audit.peak_at_reservation?.created_utc ?? null, within_limit: audit.within_limit },
    note: 'Shown from the stored ledger snapshot; this screen never starts a retrieval.' };
}
export function sourcesScreen(inv, { approvals, nowUtc }) {
  const ids = [...detIds(inv), ...ensIds(inv)];
  return { sources: ids.map(id => { const c = inv.model_cycles?.[id] ?? null; const age = c ? Math.round((Date.parse(nowUtc) - Date.parse(c.replace(/Z?$/, 'Z'))) / 36e5) : null;
      const miss = Object.values(inv.deterministic?.[id]?.places || {}).flatMap(p => Object.values(p).flatMap(d => d.missing || []));
      return { id, last_successful_cycle_utc: c, cycle_age_h: age, stale: age !== null && age > 30, missing_variables: [...new Set(miss)] }; }),
    integrations: Object.entries(approvals).map(([k, v]) => ({ id: k, enabled: !!v.enabled, note: v.note ?? null })) };
}
export const accuracyScreen = () => ({ dwie: { status: 'Awaiting Phase 7 validation', note: 'No DWIE accuracy figure exists; the hold-out stays sealed.' },
  production: { status: 'existing production verification remains in its own screens', note: 'Production verification is not DWIE validation.' } });
