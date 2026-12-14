// Phase 3 supplementary intake for screenshots and photos (e.g. a USQ WeatherMation screen). Builds on
// normaliseSupplementary: provenance is required, and on top of it the extracted values, their extraction confidence,
// quality-control findings and the owner's context are recorded.
// Rules (Phase 3 approval): screenshots and photos are not verified measurements; they never enter sealed validation
// outcomes; thunderstorm tracks or distances are never inferred from cloud photographs alone.
import { normaliseSupplementary } from './supplementary.js';

export const INTAKE_VERSION = 'intake-1';
const RANGES = { temperature_c: [-10, 50], dew_point_c: [-30, 35], relative_humidity_percent: [0, 100], wind_kmh: [0, 250], gust_kmh: [0, 300],
  rain_mm: [0, 1000], rain_rate_mm_h: [0, 500], pressure_hpa: [900, 1060], solar_w_m2: [0, 1500] };
const PHOTO_FORBIDDEN = /track|distance|motion|speed_of_storm|cell_/i;

export function intakeScreenshot(input, { now = Date.now(), nearestStation = null } = {}) {
  const problems = [];
  const photo = input?.source_kind === 'eyewitness' || input?.media === 'photo';
  for (const k of ['retrieval_utc', 'extracted_values', 'user_context', 'content_sha256']) if (!input?.[k]) problems.push(`missing ${k}`);
  if (input?.retrieval_utc && input?.observed_or_published_utc && Date.parse(input.retrieval_utc) < Date.parse(input.observed_or_published_utc)) problems.push('retrieved before it was observed');
  const values = Array.isArray(input?.extracted_values) ? input.extracted_values : [];
  const qc = [];
  for (const v of values) {
    if (!['high', 'medium', 'low'].includes(v.extraction_confidence)) problems.push(`${v.variable}: extraction confidence must be high, medium or low`);
    if (photo && PHOTO_FORBIDDEN.test(v.variable)) problems.push(`${v.variable}: storm tracks, distances or motion cannot be taken from a photograph alone`);
    const r = RANGES[v.variable];
    if (!r) qc.push({ variable: v.variable, check: 'range', result: 'no range defined', pass: false });
    else qc.push({ variable: v.variable, check: 'range', result: `${v.value} ${v.unit ?? ''} within ${r[0]}–${r[1]}`, pass: Number.isFinite(v.value) && v.value >= r[0] && v.value <= r[1] });
  }
  const T = values.find(v => v.variable === 'temperature_c')?.value, Td = values.find(v => v.variable === 'dew_point_c')?.value;
  if (Number.isFinite(T) && Number.isFinite(Td)) qc.push({ check: 'dew point not above temperature', pass: Td <= T + 0.1, result: `T ${T}, Td ${Td}` });
  if (input?.retrieval_utc && input?.observed_or_published_utc) { const lag = (Date.parse(input.retrieval_utc) - Date.parse(input.observed_or_published_utc)) / 60e3; qc.push({ check: 'retrieval lag', pass: lag >= 0 && lag <= 180, result: `${Math.round(lag)} min` }); }
  if (nearestStation) for (const v of values) {
    const ref = nearestStation.values?.[v.variable]; if (!Number.isFinite(ref) || !Number.isFinite(v.value)) continue;
    const tol = { temperature_c: 3, dew_point_c: 3, relative_humidity_percent: 15, wind_kmh: 15, pressure_hpa: 3 }[v.variable];
    if (tol) qc.push({ variable: v.variable, check: `vs ${nearestStation.name} (${nearestStation.distance_km} km, ${nearestStation.valid_utc})`, pass: Math.abs(v.value - ref) <= tol, result: `difference ${Math.round((v.value - ref) * 10) / 10} (tolerance ${tol}); flagged only, never corrected` });
  }
  const base = normaliseSupplementary({ ...input, reliability: 'low', independent_eligible: false, quality_checks: { qc_all_passed: qc.length > 0 && qc.every(c => c.pass) } }, { now });
  problems.push(...base.problems);
  if (problems.length) return { record: null, problems };
  return { problems: [], record: Object.freeze({
    version: INTAKE_VERSION, item: base.item, retrieval_utc: input.retrieval_utc, media: photo ? 'photo' : 'screenshot',
    extracted_values: values.map(v => ({ variable: v.variable, value: v.value, unit: v.unit ?? null, as_displayed: v.as_displayed ?? null, extraction_confidence: v.extraction_confidence })),
    qc_findings: qc, user_context: input.user_context,
    status: 'supplementary evidence — not a verified measurement',
    validation_use: 'excluded from sealed validation outcomes',
    independent_use: 'context only (not an input to the frozen independent calculation)' }) };
}
