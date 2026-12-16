// Phase 6.4–6.6: observation, screenshot-intake, tropical, external-claim and official-comparison screens.
// Read-only structured data. Observations keep their pressure reference; screenshot readings keep the original
// extraction alongside any correction; nothing here classifies a photograph as evidence of hail, rotation or a track.
import { val, fmt } from './contracts.js';
import { intakeEvidence } from './intake2.js';
import { periodOf } from './periods.js';
import { recordClaim, compareClaim, SUPPORT, CLAIM_TYPES } from './claims.js';
import { REGIONS } from './catalog.js';

const G = 9.80665, RD = 287.05;
/** Dew point from temperature and RH (Magnus, Alduchov & Eskridge 1996 coefficients). Labelled as derived. */
export function dewPointC(tC, rh) {
  if (val(tC) === null || val(rh) === null || rh <= 0 || rh > 100) return null;
  const a = 17.625, b = 243.04, g = Math.log(rh / 100) + a * tC / (b + tC);
  return Math.round(b * g / (a - g) * 10) / 10;
}
/** Station-level pressure to MSL: needs station elevation and temperature; otherwise refused (no silent comparison). */
export function mslFromStation(pStation, elevM, tC) {
  if (val(pStation) === null || val(elevM) === null || val(tC) === null) return { msl_hpa: null, method: null, reason: 'station elevation and temperature required to reduce to MSL' };
  const tm = tC + 273.15 + 0.0065 * elevM / 2;
  return { msl_hpa: Math.round(pStation * Math.exp(G * elevM / (RD * tm)) * 10) / 10, method: 'hypsometric reduction with a mean-layer temperature (standard lapse 6.5 K/km); approximate' };
}

// ---------------- observations
const delta = (rs, k, hours, now) => {
  const last = rs.at(-1); const t0 = Date.parse(last.utc) - hours * 36e5;
  const prev = [...rs].reverse().find(r => Date.parse(r.utc) <= t0 && val(r[k]) !== null);
  return prev && val(last[k]) !== null ? Math.round((last[k] - prev[k]) * 10) / 10 : null;
};
export function observationsScreen(stations, { nowUtc, userEvidence = [] } = {}) {
  return { stations: stations.map(s => {
    const rs = [...(s.readings || [])].sort((a, b) => Date.parse(a.utc) - Date.parse(b.utc)); const last = rs.at(-1) ?? {};
    const age = last.utc && nowUtc ? Math.round((Date.parse(nowUtc) - Date.parse(last.utc)) / 60e3) : null;
    const td = val(last.td) ?? dewPointC(last.t, last.rh);
    return { id: s.id, name: s.name, source: s.source, synthetic: !!s.synthetic, elevation_m: val(s.elevation_m), observed_utc: last.utc ?? null, age_min: age, stale: age !== null && age > (s.cadence_min ?? 30) * 3,
      latest: { temperature_c: val(last.t), dew_point_c: td, dew_point_derived: val(last.td) === null && td !== null, relative_humidity_pct: val(last.rh),
        pressure: val(last.p_msl) !== null ? { value_hpa: last.p_msl, reference: 'mean sea level' } : val(last.p_station) !== null ? { value_hpa: last.p_station, reference: 'station level (not comparable with MSL without reduction)' } : null,
        wind_dir_deg: val(last.wdir), wind_kmh: val(last.wspd), gust_kmh: val(last.gust), rain_since_9am_mm: val(last.rain9), solar_wm2: val(last.solar) },
      trends: { temperature_1h: delta(rs, 't', 1), temperature_3h: delta(rs, 't', 3), dew_point_3h: (() => { const a = rs.at(-1), t0 = Date.parse(a?.utc) - 3 * 36e5, b = [...rs].reverse().find(r => Date.parse(r.utc) <= t0);
          const x = a ? (val(a.td) ?? dewPointC(a.t, a.rh)) : null, y = b ? (val(b.td) ?? dewPointC(b.t, b.rh)) : null; return x !== null && y !== null ? Math.round((x - y) * 10) / 10 : null; })(),
        pressure_3h: delta(rs, val(last.p_msl) !== null ? 'p_msl' : 'p_station', 3), note: 'tendencies use the station\'s own pressure reference only' },
      quality_flags: s.quality_flags ?? [] };
  }), user_evidence: userEvidence };
}

// ---------------- screenshot intake with corrections
const SENSOR_RANGES = { soil_temperature_c: [-5, 60], temperature_c: [-10, 50], relative_humidity_percent: [1, 100], pressure_hpa: [850, 1050], solar_wm2: [0, 1400], wind_kmh: [0, 200] };
/** Screenshot readings (one or more times) → intake record plus derived dew point, pressure reference and sensor flags. */
export function screenshotRecord(input, { readings = [], stationElevationM = null } = {}) {
  const base = intakeEvidence(input);
  if (!base.record) return base;
  const flags = [];
  for (const r of readings) for (const [k, [lo, hi]] of Object.entries(SENSOR_RANGES)) if (val(r[k]) !== null && (r[k] < lo || r[k] > hi)) flags.push({ time: r.time, variable: k, value: r[k], flag: `outside the plausible range ${lo}–${hi}: likely sensor fault or disconnected sensor; not used` });
  const windAllZero = readings.length >= 2 && readings.every(r => r.wind_kmh === 0 && r.gust_kmh === 0);
  if (windAllZero) flags.push({ variable: 'wind_kmh', flag: 'zero wind and gust in every reading while other variables changed: possible stuck, sheltered or failed anemometer; treated as unreliable, not as calm' });
  const derived = readings.map(r => ({ time: r.time, dew_point_c: dewPointC(r.temperature_c, r.relative_humidity_percent), method: 'derived from T and RH (Magnus)', pressure_reference: 'station level', pressure_msl: mslFromStation(r.pressure_hpa, stationElevationM, r.temperature_c) }));
  const tds = derived.map(d => d.dew_point_c).filter(x => x !== null);
  const moisture = readings.length >= 2 && tds.length >= 2 ? { rh_change_pct: Math.round((readings.at(-1).relative_humidity_percent - readings[0].relative_humidity_percent) * 10) / 10, dew_point_change_c: Math.round((tds.at(-1) - tds[0]) * 10) / 10,
    interpretation: Math.abs(tds.at(-1) - tds[0]) < 1 ? 'relative humidity rose because the air cooled; the moisture content (dew point) stayed about the same' : 'dew point changed: the moisture content itself changed' } : null;
  return { problems: [], record: { ...base.record, original_extraction: Object.freeze(readings.map(r => Object.freeze({ ...r }))), current_values: readings.map(r => ({ ...r })), corrections: [], derived, sensor_flags: flags, moisture_check: moisture,
    integration: 'user-supplied screenshot; not an automated WeatherMation integration' } };
}
/** A correction is a new layer: the original extraction is kept unchanged and every change is logged. */
export function correctExtraction(rec, { time, variable, value, reason, by, utc }) {
  if (!by || !reason || !utc) throw new Error('a correction needs who, why and when');
  const i = rec.current_values.findIndex(r => r.time === time); if (i < 0) throw new Error(`no reading at ${time}`);
  const current = rec.current_values.map((r, k) => k === i ? { ...r, [variable]: value } : r);
  return { ...rec, current_values: current, corrections: [...rec.corrections, { time, variable, from: rec.current_values[i][variable] ?? null, to: value, reason, by, utc }] };
}
/** Real evidence dated in the excluded day or the hold-out is archived as protected: kept, not available to development. */
export function protectedArchive(rec) {
  const p = periodOf(rec.observed_or_published_utc);
  return { evidence_ref: rec.evidence_ref, period: p, stored: true, available_to_development: p === 'development', available_to_interface_outcome_views: p === 'development',
    note: p === 'development' ? 'development-period evidence' : 'protected until Phase 7: archived without exposing outcomes to development, tuning or interface outcome views' };
}

// ---------------- tropical
export const TROPICAL_STATUSES = Object.freeze([
  { id: 'potential_low', label: 'Potential tropical low', source: 'experimental screen' }, { id: 'developing_circulation', label: 'Developing tropical circulation', source: 'experimental screen' },
  { id: 'modelled_cyclone_scenario', label: 'Experimental modelled cyclone scenario', source: 'model output (experimental)' }, { id: 'official_low', label: 'Officially designated tropical low', source: 'BOM' },
  { id: 'official_cyclone', label: 'Official tropical cyclone', source: 'BOM' }, { id: 'official_track', label: 'Official forecast track', source: 'BOM' }, { id: 'official_warning', label: 'Official warning', source: 'BOM' }]);
export function tropicalScreen({ inv = null, evolution = null, drivers = null, official = null } = {}) {
  const regions = ['northern_queensland', 'gulf_of_carpentaria', 'cape_york', 'coral_sea', 'northern_australia', 'southwest_pacific'].map(id => ({ id, name: REGIONS[id].name, kind: REGIONS[id].kind, coverage: REGIONS[id].coverage ?? 'town set' }));
  const pressure = inv?.scenario_comparison?.pressure || {};
  const scenarios = Object.entries(pressure).map(([pt, p]) => ({ point: pt, kind: p.kind, per_model: p.values.map(v => ({ source: v.source, msl_min_hpa: val(v.hpa) })), averaged: false,
    note: p.kind === 'scenario' ? 'models disagree at scenario level: shown side by side, never averaged into one value or track' : 'numerical differences only' }));
  return { regions, statuses: TROPICAL_STATUSES.map(s => ({ ...s, state: s.source === 'BOM' ? (official ? official[s.id] ?? 'none in the retrieved feed' : 'not retrieved in this view') : 'see experimental scenarios' })),
    scenarios, evolution: evolution ?? { status: 'not available', reason: 'no multi-cycle tropical screen runs stored' },
    fields: Object.fromEntries(['monsoon trough', 'moisture transport', 'pressure fields', 'environmental wind shear', 'mid-level moisture', 'sea-surface temperature', 'ensemble track clusters'].map(k => [k, { status: 'not available', reason: 'needs gridded fields or approved feeds' }])),
    climate_drivers: drivers ?? { status: 'not available', reason: 'live climate-driver retrieval is approval-gated; context only, never a local rainfall forecast' },
    case_programme: { status: 'blocked', doc: 'docs/dwie/phase5/tropical-research-programme.md', reason: 'original forecasts out of retention; roles fixed before inspection' },
    caution: 'Experimental environment screen, not validated cyclone detection. Official BOM products are authoritative.' };
}

// ---------------- external claims
/** Keep a claim even when provenance is incomplete; it cannot be compared until complete. */
export function recordClaimDraft(c) {
  const r = recordClaim(c);
  if (r.claim) return { status: 'complete', claim: r.claim, problems: [] };
  return { status: 'incomplete', claim: Object.freeze({ ...c, layer: 'external claim (comparison layer)', independent_use: 'never an input to the independent investigation' }), problems: r.problems, comparable: false };
}
/** Append-only provenance correction for a claim record: the original record is kept; each change names its source in the
 * supplied material. Publication time, model initialisation time and forecast valid time are separate fields. */
export const PROVENANCE_FIELDS = Object.freeze(['published_utc', 'model_init_utc', 'forecast_valid_stated', 'forecast_valid_utc', 'target']);
export function correctClaimProvenance(draft, { field, value, evidence, by, utc }) {
  if (!PROVENANCE_FIELDS.includes(field)) throw new Error(`${field}: not a provenance field (${PROVENANCE_FIELDS.join(', ')})`);
  if (!evidence || !by || !utc) throw new Error('a provenance correction needs the evidence it comes from, who made it and when');
  if (field === 'published_utc' && !/publication|posted|published/i.test(evidence)) throw new Error('publication time needs direct evidence of publication; a model time is not a publication time');
  const corrections = [...(draft.corrections || []), Object.freeze({ field, from: draft.claim[field] ?? null, to: value, evidence, by, utc })];
  const merged = recordClaimDraft({ ...draft.original ?? draft.claim, ...Object.fromEntries(corrections.map(c => [c.field, c.to])) });
  return { ...merged, original: draft.original ?? draft.claim, corrections };
}
export function claimsScreen(drafts, frozenInv, { place, day, nowUtc }) {
  return { claims: drafts.map(d => ({ status: d.status, source: d.claim.source ?? null, source_class: d.claim.source_class ?? null, published_utc: d.claim.published_utc ?? null, claim_type: d.claim.claim_type ?? null,
      summary: d.claim.claimed_outcome ?? null, evidence_ref: d.claim.evidence_ref ?? null, origin: d.claim.origin ?? 'external', problems: d.problems,
      model_init_utc: d.claim.model_init_utc ?? null, forecast_valid_stated: d.claim.forecast_valid_stated ?? null, corrections: d.corrections ?? [] })),
    comparisons: drafts.filter(d => d.status === 'complete').map(d => (frozenInv ? compareClaim(d.claim, frozenInv, { place, day, nowUtc }) : { claim_ref: d.claim.evidence_ref, status: 'no eligible frozen investigation' })),
    support_classes: SUPPORT, claim_types: CLAIM_TYPES, rule: 'Support describes available evidence; it is not a verdict on accuracy. Claims never feed the independent calculation.' };
}

// ---------------- independent vs BOM
export function bomScreen(inv, bom = null) {
  const frozen = !!inv?.version;
  const steps = ['Independent evidence acquisition', 'Atmospheric investigation', 'Independent forecast generation', 'Independent forecast freeze', 'Checksum and timestamp', 'Separate BOM forecast retrieval', 'Comparison'];
  const done = frozen ? 5 : 0;
  return { sequence: steps.map((s, i) => ({ step: i + 1, name: s, status: i < done ? 'done' : i === 5 && bom?.retrieved_utc ? 'done' : i === 6 && bom?.retrieved_utc && bom?.covers_target ? 'done' : 'pending' })),
    comparison: !bom || !bom.covers_target ? { status: 'pending', reason: bom?.reason ?? 'no BOM forecast covering the target retrieved', disagreement: null, note: 'An unavailable BOM forecast is not a disagreement.' }
      : { status: 'available', bom_issue_utc: bom.issue_utc, independent_issue_utc: inv.created_utc, valid_periods: { bom: bom.valid, independent: inv.days }, items: bom.items ?? [], accuracy: 'formal accuracy comparison is Phase 7 work' },
    official_warnings_visible: true };
}
