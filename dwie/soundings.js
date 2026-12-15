// Phase 3: profile provenance. A vertical profile is an "observed sounding" only when it comes from a radiosonde
// flight with a station, a release time and a named archive. Model pressure-level output is always a "model profile",
// whatever variables it has, so model data can never be passed off as an observation.

export const PROFILE_KINDS = ['observed_sounding', 'model_profile', 'observation_adjusted_model_profile'];
const RADIOSONDE_ARCHIVES = ['IGRA2', 'BOM', 'UWYO', 'COD'];

export function labelProfile(p) {
  if (!p || typeof p !== 'object') throw new Error('profile required');
  if (p.kind === 'observed_sounding') {
    const missing = ['wmo', 'release_utc', 'archive'].filter(k => !p[k]);
    if (missing.length) throw new Error(`not an observed sounding: missing ${missing.join(', ')}`);
    if (!RADIOSONDE_ARCHIVES.includes(p.archive)) throw new Error(`not an observed sounding: ${p.archive} is not a radiosonde archive`);
    if (p.model) throw new Error('not an observed sounding: it names a model');
    return { kind: 'observed_sounding', label: `observed sounding ${p.wmo} released ${p.release_utc} (${p.archive})`,
      caveats: [p.archive === 'COD' ? 'third-party decode, no documented QC, research reading only' : null,
        p.vertical_resolution ? null : 'vertical resolution unknown', p.missing_levels?.length ? `missing: ${p.missing_levels.join(', ')}` : null].filter(Boolean) };
  }
  if (!p.model) throw new Error('a profile that is not a radiosonde flight must name its model');
  const adjusted = p.kind === 'observation_adjusted_model_profile';
  return { kind: adjusted ? 'observation_adjusted_model_profile' : 'model_profile',
    label: `${adjusted ? 'observation-adjusted ' : ''}model profile (${p.model}${p.init_utc ? ` ${p.init_utc}` : ''})`, caveats: ['model output, not an observation'] };
}

// Phase 4 (labelProfileV2): stricter provenance and two more categories. labelProfile (Phase 3) is kept unchanged so
// earlier records keep their original labels; new code uses V2.
export const PROFILE_KINDS_V2 = ['observed_radiosonde', 'model_sounding', 'observation_adjusted_model_sounding', 'reanalysis_profile', 'synthetic_profile'];
export function labelProfileV2(p) {
  if (!p || !PROFILE_KINDS_V2.includes(p.kind)) throw new Error(`profile kind must be one of ${PROFILE_KINDS_V2.join(', ')}`);
  if (p.kind === 'observed_radiosonde') {
    const missing = ['station', 'wmo', 'release_utc', 'archive', 'retrieval_utc', 'checksum'].filter(k => !p[k]);
    if (missing.length) throw new Error(`not an observed radiosonde: missing ${missing.join(', ')}`);
    if (!RADIOSONDE_ARCHIVES.includes(p.archive)) throw new Error(`not an observed radiosonde: ${p.archive} is not a radiosonde archive`);
    if (p.model || p.reanalysis) throw new Error('not an observed radiosonde: it names a model or reanalysis');
    return { kind: p.kind, label: `observed radiosonde ${p.station} (WMO ${p.wmo}) released ${p.release_utc}, ${p.archive}`, quality: p.quality ?? 'no quality metadata supplied' };
  }
  if (p.kind === 'reanalysis_profile') { if (!p.reanalysis) throw new Error('a reanalysis profile must name its reanalysis'); return { kind: p.kind, label: `reanalysis profile (${p.reanalysis}) — not a forecast and not an observation` }; }
  if (p.kind === 'synthetic_profile') return { kind: p.kind, label: 'synthetic profile (test fixture) — not data' };
  if (!p.model) throw new Error(`${p.kind} must name its model`);
  return { kind: p.kind, label: `${p.kind === 'observation_adjusted_model_sounding' ? 'observation-adjusted ' : ''}model sounding (${p.model})` };
}
