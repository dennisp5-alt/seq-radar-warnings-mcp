// Phase 7A: candidate manifest catalogue. Writes docs/dwie/phase7/candidates/<id>.json with the transitive local
// source closure of each candidate and SHA-256 per file, exported parameters/thresholds, inputs, missing-data rules,
// outputs and limitations. Status: PROPOSED FREEZE — becomes the evaluation freeze only when the owner approves the
// protocol supplement; any later change to a listed file means a new candidate version.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, normalize, relative } from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = new URL('../..', import.meta.url).pathname, OUT = join(ROOT, 'docs/dwie/phase7/candidates');
const sha = (p) => createHash('sha256').update(readFileSync(join(ROOT, p))).digest('hex');
/** Local import closure (static imports and re-exports only; bare package imports are listed separately). */
export function closure(entry) {
  const seen = new Set(), pkgs = new Set(), stack = [entry];
  while (stack.length) {
    const f = stack.pop(); if (seen.has(f)) continue; seen.add(f);
    const src = readFileSync(join(ROOT, f), 'utf8');
    for (const m of src.matchAll(/(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]|import\s+['"]([^'"]+)['"]/g)) {
      const spec = m[1] ?? m[2];
      if (spec.startsWith('.')) { const p = normalize(join(dirname(f), spec)); if (existsSync(join(ROOT, p))) stack.push(relative('', p)); }
      else pkgs.add(spec);
    }
  }
  return { files: [...seen].sort(), packages: [...pkgs].sort() };
}
const pick = async (mod, names) => { const m = await import(join(ROOT, mod)); return Object.fromEntries(names.map(n => [n, JSON.parse(JSON.stringify(m[n] ?? null))])); };

const C = [
  { id: 'C-PROD-SEVERE', role: 'baseline (pre-registered, protocol §6)', name: 'Production severe-weather engine', entry: 'severe.js', params: ['severe-core.js', ['THRESHOLDS', 'LEVELS', 'BOM_SEVERE_CRITERIA', 'HAZARDS']],
    weights: 'multi-model valid-time-aligned evidence (severe-models.js); no tunable weights recorded as constants', inputs: 'ECMWF, GFS, ICON, UKMO deterministic hourly fields at the sampling points; station observations for the nowcast layer only',
    missing: 'fewer models lower coverage; "Insufficient information" when evidence is missing (severe-core INSUFFICIENT)', generation: 'production code path, unchanged', outputs: 'per-hazard environment level 0–3 per area and time block',
    limits: ['environment levels, not occurrence forecasts', 'production remains the reference implementation'] },
  { id: 'C-SHADOW-0.1.0', role: 'baseline', name: 'Independent shadow engine v0 (Stage 1)', entry: 'engine-core.js', params: ['engine-core.js', ['ENGINE_VERSION', 'LEAD_HOURS', 'MIN_MODELS', 'RAIN_HOUR_MM', 'RAIN_DAY_MM', 'VARIABLES']],
    weights: 'equal: robust median across available models', inputs: 'ECMWF, GFS, ICON, UKMO hourly', missing: 'fewer than MIN_MODELS models: no combined value for that hour', generation: 'twice-daily shadow snapshots (06:00 and 18:00 AEST) stored insert-once',
    outputs: 'hourly temperature, humidity, dew point, wind, rain consensus and range to 48 h', limits: ['stored only from its start date; earlier days need replay (labelled)'] },
  { id: 'C-CAND-SEVERE-V1', role: 'candidate (frozen Stage 3)', name: 'Candidate severe engine v1', entry: 'candidate/engine.js', params: ['candidate/engine.js', ['CANDIDATE_VERSION', 'OPTIONS_ALL', 'CANDIDATE_SETTINGS']],
    weights: 'none (rule-based)', inputs: 'same model data as production', missing: 'per module; insufficient → no class', generation: 'shadow, insert-once', outputs: 'hazard classes incl. hail and elevated', limits: ['shadow only'] },
  { id: 'C-CAND-SEVERE-V2', role: 'candidate (Stage 4)', name: 'Candidate severe engine v2', entry: 'candidate/v2/engine.js', params: ['candidate/v2/engine.js', ['ENGINE_VERSION', 'OPTIONS_V2', 'SETTINGS_V2']],
    weights: 'none (rule-based)', inputs: 'same model data; up to 16 pressure levels', missing: 'below-ground levels excluded; truncation explicit', generation: 'shadow, insert-once', outputs: 'ordinary and severe hail, conditional rain, other hazards', limits: ['shadow only'] },
  { id: 'C-CAND-INIT-V3', role: 'candidate (experimental addendum)', name: 'Candidate initiation diagnostics v3', entry: 'candidate/v3/initiation.js', params: ['candidate/v3/initiation.js', ['INITIATION_SETTINGS']],
    weights: 'none', inputs: 'Stage 4 profiles and parcels', missing: 'per profile', generation: 'shadow', outputs: 'initiation state (experimental)', limits: ['no universal CIN threshold by design'] },
  { id: 'C-DWIE-HYP-1', role: 'candidate (protocol hypotheses H1–H10)', name: 'DWIE diagnostic hypotheses as registered', entry: 'dwie/investigation.js', params: ['dwie/investigation.js', ['ENGINE_VERSION', 'SCENARIOS']],
    weights: 'none', inputs: 'ECMWF 12 UTC issuance profiles; regions per protocol §3', missing: 'protocol §5 (nothing imputed)', generation: 'diagnostic values at the frozen thresholds in dwie/investigation.js (unchanged since registration commit f35789e)',
    outputs: 'per-day diagnostic values and categorical calls for H1–H10', limits: ['exploratory set gave hypotheses only', 'MetPy agreement is calculation consistency, not skill'], extra: ['tools/synoptic/parcels.mjs', 'candidate/v2/profile.js'] },
  { id: 'C-DWIE-PARCEL-BLML-1', role: 'candidate (frozen Phase 4)', name: 'Boundary-layer mixed-layer parcels (blml-1)', entry: 'dwie/parcelx.js', params: ['dwie/parcelx.js', ['FROZEN']],
    weights: 'none', inputs: 'Open-Meteo hourly profiles', missing: 'unavailable parcels stay unavailable', generation: 'parcelDiagnostics', outputs: 'ML/SB/MU/BLML CAPE, CIN, LCL, LFC, EL, envelope', limits: ['model BLH path fixture-tested only'] },
  { id: 'C-DWIE-MDEPTH-1', role: 'candidate (frozen)', name: 'Moisture depth (mdepth-1)', entry: 'dwie/moisture.js', params: ['dwie/moisture.js', ['MDEPTH']], weights: 'none', inputs: 'profiles', missing: 'unavailable when levels missing', generation: 'frozen', outputs: 'moisture depth', limits: [] },
  { id: 'C-DWIE-TERRAIN-DAY-1', role: 'candidate (frozen)', name: 'Daytime terrain adjustment (terrain-day-1)', entry: 'dwie/terrain.js', params: ['dwie/terrain.js', ['TERRAIN_METHOD']], weights: 'none', inputs: 'model and station elevation', missing: 'no adjustment without elevation', generation: 'frozen', outputs: 'adjusted surface values', limits: ['no automatic night correction'] },
  { id: 'C-DWIE-OBSADJ-SFC-1', role: 'candidate (frozen)', name: 'Observation-adjusted surface profile (obsadj-sfc-1)', entry: 'dwie/obsadjust.js', params: ['dwie/obsadjust.js', ['OBSADJ_METHOD']], weights: 'none', inputs: 'observations at or before issue', missing: 'no adjustment without eligible obs', generation: 'frozen', outputs: 'adjusted surface layer', limits: ['observations after issue never used'] },
  { id: 'C-DWIE-TARGET-POINT-1', role: 'candidate', name: 'DWIE target investigation point outputs (acc-align-1 + ens-stats-1)', entry: 'tools/dwie/target-investigate.mjs', params: ['dwie/evolution.js', ['EVOLUTION_VERSION', 'NUMERIC_METHOD', 'THRESHOLDS']],
    weights: 'none: family medians; raw member fractions', inputs: 'deterministic and ensemble fetches via the ledger', missing: 'missing models and variables reported, never filled', generation: 'manual target dispatch, frozen per version',
    outputs: 'family-median max/min temperature, raw P(≥5 mm), P(≥25 mm), alternatives', limits: ['raw probabilities uncalibrated', 'small number of frozen versions'] },
];

const head = execSync('git rev-parse HEAD', { cwd: ROOT }).toString().trim();
const dirty = execSync('git status --porcelain', { cwd: ROOT }).toString().split('\n').filter(l => l && !l.includes('docs/dwie/phase7/candidates/'));
mkdirSync(OUT, { recursive: true });
const catalogue = [];
for (const c of C) {
  const cl = closure(c.entry); const files = [...new Set([...cl.files, ...(c.extra || [])])].sort();
  const m = { candidate_id: c.id, role: c.role, name: c.name, status: 'proposed freeze (Phase 7A); evaluation freeze on owner approval of the protocol supplement',
    frozen: true, git_commit: head, source_tree_clean: dirty.length === 0, entry: c.entry, source_files: files.map(p => ({ path: p, sha256: sha(p) })), packages: cl.packages,
    diagnostic_parameters: await pick(c.params[0], c.params[1]), parameters_from: c.params[0], model_weights: c.weights, input_variables: c.inputs, missing_data: c.missing, forecast_generation: c.generation,
    outputs: c.outputs, known_limitations: c.limits };
  writeFileSync(join(OUT, `${c.id}.json`), JSON.stringify(m, null, 1));
  catalogue.push({ candidate_id: c.id, role: c.role, files: files.length, manifest_sha256: createHash('sha256').update(JSON.stringify(m, null, 1)).digest('hex') });
}
writeFileSync(join(OUT, 'CATALOGUE.json'), JSON.stringify({ generated_at_commit: head, source_tree_clean: dirty.length === 0, candidates: catalogue }, null, 1));
console.log(`${catalogue.length} manifests at ${head.slice(0, 7)}${dirty.length ? ` (WARNING: ${dirty.length} uncommitted source changes)` : ''}`);
