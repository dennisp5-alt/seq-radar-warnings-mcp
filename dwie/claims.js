// Phase 5E: external weather forecast and claim investigation. Claims are recorded on their own; they are never an
// input to the independent investigation (enforced by a test that no investigation module imports this file).
// Comparison happens only against an already frozen independent investigation.
export const CLAIM_TYPES = Object.freeze(['deterministic forecast', 'ensemble probability', 'worst-case scenario', 'conditional warning', 'official warning', 'climatological outlook', 'speculative interpretation']);
export const SOURCE_CLASSES = Object.freeze(['published article', 'independent forecaster', 'social media', 'weather graphic', 'model chart', 'screenshot', 'television summary', 'official outlook', 'user-supplied forecast', 'AI-generated forecast']);
export const SUPPORT = Object.freeze(['strongly supported by available evidence', 'partially supported', 'plausible but uncertain', 'conditional on a particular scenario', 'not supported by currently available evidence', 'contradicted by available evidence', 'insufficient evidence to assess']);
const MAX_EXCERPT_WORDS = 25;   // a short excerpt only; longer wording is summarised, never reproduced

export function recordClaim(c) {
  const problems = [];
  for (const k of ['source', 'source_class', 'published_utc', 'target', 'geography', 'claim_type', 'claimed_outcome', 'extraction_confidence', 'evidence_ref']) if (!c?.[k]) problems.push(`missing ${k}`);
  if (c?.source_class && !SOURCE_CLASSES.includes(c.source_class)) problems.push(`source_class must be one of ${SOURCE_CLASSES.join(', ')}`);
  if (c?.claim_type && !CLAIM_TYPES.includes(c.claim_type)) problems.push(`claim_type must be one of ${CLAIM_TYPES.join(', ')}`);
  if (c?.excerpt && c.excerpt.trim().split(/\s+/).length > MAX_EXCERPT_WORDS) problems.push(`excerpt longer than ${MAX_EXCERPT_WORDS} words: summarise instead of reproducing`);
  if (!['high', 'medium', 'low'].includes(c?.extraction_confidence)) problems.push('extraction_confidence must be high, medium or low');
  for (const n of c?.numeric_claims || []) {
    if (!n.variable || !Number.isFinite(n.value)) problems.push('numeric claims need a variable and a number');
    if (!['as stated', 'approximate', 'range bound'].includes(n.precision)) problems.push(`${n.variable}: precision must say how the source expressed it ("as stated", "approximate" or "range bound")`);
  }
  if (c?.target && !(Date.parse(c.target.end_utc) > Date.parse(c.target.start_utc))) problems.push('target period needs start_utc and end_utc');
  if (problems.length) return { claim: null, problems };
  return { problems: [], claim: Object.freeze({ ...c, layer: c.claim_type === 'official warning' ? 'official (authoritative, shown separately)' : 'external claim (comparison layer)', independent_use: 'never an input to the independent investigation', recorded_utc: c.recorded_utc ?? new Date().toISOString() }) };
}

/**
 * Compare a claim with a FROZEN independent investigation. Each numeric claim gets a support class with reasons.
 * @param claim from recordClaim; @param inv frozen investigation (synthesis + ensembles); @param o {place, day, nowUtc, holdoutStartUtc}
 */
export function compareClaim(claim, inv, { place, day, nowUtc = new Date().toISOString(), holdoutStartUtc = '2026-12-11T14:00:00Z', humanReadClaimFirst = true }) {
  if (!inv?.frozen_utc && !inv?.version) throw new Error('compare only against a frozen independent investigation');
  if (JSON.stringify(inv).includes(claim.evidence_ref)) throw new Error('independence breach: the investigation references the claim');
  const ens = Object.entries(inv.ensembles || {}).filter(([, x]) => !x.research_only).map(([id, x]) => ({ id, family: x.family, d: x.places?.[place]?.days?.[day] })).filter(x => x.d);
  const families = [...new Set(ens.map(e => e.family))];
  const results = (claim.numeric_claims || []).map(n => {
    if (/^tmax/.test(n.variable)) {
      if (!ens.length) return { ...n, support: 'insufficient evidence to assess', reasons: ['no ensemble temperatures for this place and day'] };
      const inside = ens.filter(e => n.value >= e.d.tmax[0] && n.value <= e.d.tmax[2]), nearMed = ens.filter(e => Math.abs(n.value - e.d.tmax[1]) <= 1.5);
      const famIn = new Set(inside.map(e => e.family)).size, famMed = new Set(nearMed.map(e => e.family)).size;
      const allOut = ens.every(e => n.value < e.d.tmax[0] - 1 || n.value > e.d.tmax[2] + 1);
      const lead = (Date.parse(day + 'T02:00:00Z') - Date.parse(inv.created_utc)) / 864e5;
      const support = famMed === families.length ? 'strongly supported by available evidence' : famIn === families.length ? 'partially supported' : famIn > 0 ? 'plausible but uncertain'
        : allOut && lead <= 7 ? 'contradicted by available evidence' : 'not supported by currently available evidence';
      return { ...n, support, reasons: [`within the 10th–90th percentile member range in ${famIn} of ${families.length} independent families`, `within 1.5 °C of the family median in ${famMed}`, ...(allOut && lead > 7 ? ['outside every family range, but at this lead that is not treated as contradiction'] : [])] };
    }
    if (/^rain_ge_(\d+)mm/.test(n.variable)) {
      const thr = +n.variable.match(/^rain_ge_(\d+)mm/)[1], key = `ge_${thr}mm`;
      const p = ens.map(e => ({ family: e.family, pct: e.d.rain_calendar?.raw_exceedance_percent?.[key] })).filter(x => Number.isFinite(x.pct));
      if (!p.length) return { ...n, support: 'insufficient evidence to assess', reasons: [`no ${thr} mm exceedance in the investigation`] };
      const hi = p.filter(x => x.pct >= 50).length, some = p.filter(x => x.pct >= 10).length;
      const support = n.claim_is_possibility ? (some ? 'conditional on a particular scenario' : 'not supported by currently available evidence') : hi === p.length ? 'strongly supported by available evidence' : hi > 0 ? 'partially supported' : some ? 'plausible but uncertain' : 'not supported by currently available evidence';
      return { ...n, support, reasons: [`raw member fractions for ≥ ${thr} mm: ${p.map(x => `${x.family} ${x.pct} %`).join(', ')} (uncalibrated)`] };
    }
    return { ...n, support: 'insufficient evidence to assess', reasons: [`${n.variable} is not in the independent investigation`] };
  });
  const verif = Date.parse(claim.target.end_utc) > Date.parse(nowUtc) ? 'not yet verifiable (the target period has not ended)'
    : Date.parse(claim.target.start_utc) >= Date.parse(holdoutStartUtc) ? 'verification reserved for Phase 7 (target period is in the sealed hold-out)' : 'verifiable with development-period observations';
  return { claim_ref: claim.evidence_ref, investigation: inv.version, compared_utc: nowUtc, results, verification: verif,
    blind: humanReadClaimFirst ? 'computational pathway independent; the human investigator had read the claim (not a blind human assessment)' : 'computational pathway independent',
    note: 'Support describes the evidence available now. It is not a judgement that the forecaster is wrong; accuracy can only be assessed after verification.' };
}
