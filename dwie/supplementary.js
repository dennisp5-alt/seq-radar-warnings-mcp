// Supplementary external evidence (Phase 1, owner-approved 14 Dec 2026): manually supplied material such as USQ
// WeatherMation screenshots, WindBorne output the owner obtains, NOAA or other agencies' products, soundings,
// charts, satellite imagery, independent forecasters and eyewitness reports.
//
// Each item records who supplied it, the source's identity, when it was observed or published, where it applies,
// what kind of evidence it is and how reliable it is. Nothing is automatically reliable: every item starts
// 'unverified' unless its quality checks pass. Third-party interpretations and official products can never enter the
// frozen independent calculation; they are context or comparison only.

export const EVIDENCE_TYPES = Object.freeze(['observation', 'model_forecast', 'third_party_interpretation', 'official_product']);
export const RELIABILITY = Object.freeze(['unverified', 'low', 'medium', 'high']);

const KNOWN_KINDS = Object.freeze({
  usq_weathermation: { evidence_type: 'observation', time_basis: 'observation' },
  windborne: { evidence_type: 'model_forecast', time_basis: 'model_valid' },
  noaa_product: { evidence_type: 'model_forecast', time_basis: 'publication' },
  agency_product: { evidence_type: 'model_forecast', time_basis: 'publication' },
  radiosonde: { evidence_type: 'observation', time_basis: 'observation' },
  weather_chart: { evidence_type: 'model_forecast', time_basis: 'publication' },
  station_screenshot: { evidence_type: 'observation', time_basis: 'observation' },
  satellite_image: { evidence_type: 'observation', time_basis: 'observation' },
  independent_forecaster: { evidence_type: 'third_party_interpretation', time_basis: 'publication' },
  eyewitness: { evidence_type: 'observation', time_basis: 'observation' },
  official_warning_or_forecast: { evidence_type: 'official_product', time_basis: 'publication' },
});

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?Z$/;

/**
 * Validate and normalise one supplied item. Returns { item, problems }. `item` is null when it cannot be stored.
 * The quality checks are recorded, and reliability is capped by them (a failed or missing check means 'unverified').
 */
export function normaliseSupplementary(input, { now = Date.now() } = {}) {
  const problems = [];
  const kind = KNOWN_KINDS[input?.source_kind];
  if (!kind) problems.push(`unknown source kind ${input?.source_kind}`);
  for (const k of ['item_id', 'supplied_by', 'source_identity', 'observed_or_published_utc', 'content_ref']) if (!input?.[k]) problems.push(`missing ${k}`);
  if (input?.observed_or_published_utc && !ISO.test(input.observed_or_published_utc)) problems.push('time must be ISO UTC');
  if (input?.observed_or_published_utc && Date.parse(input.observed_or_published_utc) > now + 5 * 60e3) problems.push('time is in the future');
  const evidence_type = input?.evidence_type || kind?.evidence_type;
  if (!EVIDENCE_TYPES.includes(evidence_type)) problems.push(`unknown evidence type ${evidence_type}`);
  // A source kind fixes the most permissive type it may claim: an interpretation cannot be relabelled an observation.
  const rank = t => EVIDENCE_TYPES.indexOf(t);
  if (kind && evidence_type && rank(evidence_type) < rank(kind.evidence_type)) problems.push(`${input.source_kind} cannot be entered as ${evidence_type}`);
  const located = Number.isFinite(input?.latitude) && Number.isFinite(input?.longitude);
  if (!located && !input?.place) problems.push('no location: give latitude/longitude or a place');
  if (problems.length) return { item: null, problems };

  const checks = { ...(input.quality_checks || {}) };
  checks.time_known = true;
  checks.location_known = located || Boolean(input.place);
  checks.content_hashed = Boolean(input.content_sha256);
  const passed = Object.values(checks).every(v => v === true);
  const asked = RELIABILITY.includes(input.reliability) ? input.reliability : 'unverified';
  const reliability = passed ? asked : 'unverified';
  const independent_eligible = (evidence_type === 'observation' || evidence_type === 'model_forecast') && input.independent_eligible !== false;
  return {
    problems,
    item: Object.freeze({
      item_id: input.item_id, supplied_by: input.supplied_by, supplied_utc: input.supplied_utc || new Date(now).toISOString().slice(0, 19) + 'Z',
      source_identity: input.source_identity, source_kind: input.source_kind, evidence_type,
      observed_or_published_utc: input.observed_or_published_utc, time_basis: input.time_basis || kind.time_basis,
      latitude: located ? input.latitude : null, longitude: located ? input.longitude : null, place: input.place || null,
      relevance_km: Number.isFinite(input.relevance_km) ? input.relevance_km : null, relevance_note: input.relevance_note || null,
      reliability, quality_checks: checks, content_ref: input.content_ref, content_sha256: input.content_sha256 || null,
      notes: input.notes || null, independent_eligible,
    }),
  };
}

/** Items the frozen independent calculation may use: observations and model forecasts only, timed before the cut-off. */
export function independentItems(items, cutoffUtc) {
  return items.filter(i => i.independent_eligible && ['observation', 'model_forecast'].includes(i.evidence_type)
    && Date.parse(i.observed_or_published_utc) <= Date.parse(cutoffUtc));
}
