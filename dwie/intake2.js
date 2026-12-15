// Phase 4N: external evidence intake, extending dwie/intake.js (Phase 3, unchanged) to more evidence classes.
// OCR and visual reading are never assumed error-free; nothing supplied by a user or read from an image enters formal
// validation; external forecasts go to the comparison layer only. The previously requested USQ screenshot and ChatGPT
// Christmas reference were not supplied and remain missing inputs (no stand-ins are fabricated).
import { intakeScreenshot } from './intake.js';

export const EVIDENCE_CLASSES = Object.freeze({
  usq_agplot_screenshot: { layer: 'supplementary observation', measurement: true },
  weathermation_screenshot: { layer: 'supplementary observation', measurement: true },
  independent_station: { layer: 'supplementary observation', measurement: true },
  atmospheric_chart: { layer: 'external analysis (context)', measurement: false },
  sounding_diagram: { layer: 'external analysis (context)', measurement: false, note: 'values read from a diagram are approximate; the diagram is not an archived radiosonde record' },
  radar_screenshot: { layer: 'supplementary remote sensing (context)', measurement: false, note: 'no hail size, wind speed or tornado inference' },
  satellite_screenshot: { layer: 'supplementary remote sensing (context)', measurement: false, note: 'satellite identity must be stated' },
  external_forecast_screenshot: { layer: 'external forecast (comparison layer only)', measurement: false, note: 'never an input to the independent forecast' },
  user_report: { layer: 'user report (context)', measurement: false, note: 'no storm tracks or distances from ordinary photographs' },
});
export const MISSING_INPUTS = Object.freeze([
  { item: 'USQ screenshot (requested in Phase 3)', status: 'not supplied' },
  { item: 'ChatGPT Christmas investigation reference (requested in Phase 3)', status: 'not supplied' },
]);
const FORBIDDEN = { radar_screenshot: /hail_size|wind_speed_gust_estimate|tornado/i, user_report: /track|distance|motion/i, satellite_screenshot: /rain_rate|hail/i };

export function intakeEvidence(input, opts = {}) {
  const cls = EVIDENCE_CLASSES[input?.evidence_class];
  if (!cls) return { record: null, problems: [`evidence_class must be one of ${Object.keys(EVIDENCE_CLASSES).join(', ')}`] };
  const problems = [], missing = [];
  for (const k of ['evidence_ref', 'source_identity', 'user_context', 'observed_or_published_utc']) if (!input[k]) missing.push(k);
  for (const v of input.extracted_values || []) {
    if (FORBIDDEN[input.evidence_class]?.test(v.variable)) problems.push(`${v.variable}: not inferable from a ${input.evidence_class.replace(/_/g, ' ')}`);
    if (!['high', 'medium', 'low'].includes(v.extraction_confidence)) problems.push(`${v.variable}: extraction confidence must be high, medium or low`);
  }
  if (input.evidence_class === 'satellite_screenshot' && !input.satellite) problems.push('satellite identity missing');
  let qc = null;
  if (cls.measurement && !problems.length) {
    const r = intakeScreenshot({ ...input, content_sha256: input.content_sha256 ?? 'not supplied', item_id: input.item_id ?? input.evidence_ref, supplied_by: input.supplied_by ?? 'owner',
      source_kind: input.evidence_class === 'independent_station' ? 'independent_station' : 'usq_weathermation', retrieval_utc: input.retrieval_utc, place: input.place, latitude: input.latitude, longitude: input.longitude, content_ref: input.evidence_ref }, opts);
    if (r.problems.length) problems.push(...r.problems); else qc = r.record.qc_findings;
  }
  if (problems.length) return { record: null, problems, missing };
  return { problems: [], record: Object.freeze({
    evidence_ref: input.evidence_ref, evidence_class: input.evidence_class, layer: cls.layer, source: input.source_identity, user_context: input.user_context ?? null,
    observed_or_published_utc: input.observed_or_published_utc ?? null, extracted_values: (input.extracted_values || []).map(v => ({ ...v, reading: 'visual/OCR reading — may contain errors' })),
    quality_flags: qc ?? [], missing_information: missing, note: cls.note ?? null,
    validation_use: 'excluded from formal scientific validation (no pre-registered protocol establishes suitability)',
    independent_forecast_use: input.evidence_class === 'external_forecast_screenshot' ? 'never (comparison layer only)' : 'context only' }) };
}
