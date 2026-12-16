// Phase 6.1: versioned read-only response contracts shared by the web preview, the Android experimental screen, the
// copy/export text, the read-only API and the MCP tools. Every response is built from stored records only; nothing
// here can fetch. Missing values stay null (never 0); the label and experimental flag travel with every payload.
export const CONTRACTS_VERSION = 'dwie-contracts-1';
export const CONTRACTS = Object.freeze({
  'investigations.list': { required: ['items', 'page'] },
  'investigation.overview': { required: ['official_warnings', 'status', 'location', 'target', 'version', 'issue_utc', 'model_cycles', 'freshness', 'summary', 'supporting', 'limiting', 'alternatives', 'disagreements', 'confidence', 'monitoring_areas', 'actions'] },
  'investigation.full': { required: ['record', 'manifest', 'frozen'] },
  'investigation.evolution': { required: ['target', 'versions', 'series', 'changes', 'persistence'] },
  'investigation.diagnostics': { required: ['synoptic', 'models', 'ensembles', 'triggers', 'severe', 'confidence'] },
  'investigation.soundings': { required: ['profiles'] },
  'investigation.maps': { required: ['layers', 'legend'] },
  'investigation.observations': { required: ['stations', 'user_evidence'] },
  'investigation.tropical': { required: ['regions', 'statuses', 'scenarios'] },
  'investigation.claims': { required: ['claims', 'comparisons'] },
  'investigation.bom': { required: ['sequence', 'comparison'] },
  'investigation.report': { required: ['parts', 'text'] },
  'status.sources': { required: ['sources', 'integrations'] },
  'status.resources': { required: ['limits', 'consumption', 'reservations', 'halt', 'archive', 'rolling_hour_peak'] },
  'status.accuracy': { required: ['dwie', 'production'] },
});
export const LABEL = 'EXPERIMENTAL — independent investigation, not an official forecast';
export const SYNTHETIC_LABEL = 'SYNTHETIC DATA — development fixture, not a real forecast or observation';

/** Finite number or null. Use everywhere a scientific value is presented. */
export const val = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
/** Text form of a value: '–' for missing, never 0. */
export const fmt = (x, unit = '', dp = 1) => { const v = val(x); return v === null ? '–' : `${Math.round(v * 10 ** dp) / 10 ** dp}${unit ? ` ${unit}` : ''}`; };

export function envelope(contract, data, { source = null, synthetic = false, missing = [] } = {}) {
  if (!CONTRACTS[contract]) throw new Error(`unknown contract ${contract}`);
  return { contract, version: CONTRACTS_VERSION, experimental: true, label: synthetic ? `${LABEL} · ${SYNTHETIC_LABEL}` : LABEL, synthetic: !!synthetic,
    source, missing, data, fetch_triggered: false };
}

export function validate(env) {
  const errors = [];
  if (!env || typeof env !== 'object') return { ok: false, errors: ['not an object'] };
  const spec = CONTRACTS[env.contract];
  if (!spec) errors.push(`unknown contract ${env.contract}`);
  if (env.version !== CONTRACTS_VERSION) errors.push(`version must be ${CONTRACTS_VERSION}`);
  if (env.experimental !== true) errors.push('experimental flag missing');
  if (typeof env.label !== 'string' || !env.label.startsWith('EXPERIMENTAL')) errors.push('experimental label missing');
  if (typeof env.synthetic !== 'boolean') errors.push('synthetic flag missing');
  if (env.synthetic && !env.label.includes('SYNTHETIC')) errors.push('synthetic data not labelled');
  if (env.fetch_triggered !== false) errors.push('a read-only response must not trigger a fetch');
  for (const k of spec?.required ?? []) if (!(k in (env.data ?? {}))) errors.push(`data.${k} missing`);
  const bad = []; (function walk(x, path) {
    if (Number.isNaN(x)) bad.push(path);
    else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) walk(v, `${path}.${k}`);
  })(env.data, 'data');
  if (bad.length) errors.push(`NaN at ${bad.slice(0, 3).join(', ')}`);
  return { ok: errors.length === 0, errors };
}
