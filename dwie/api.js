// Phase 6.7: read-only investigation API and MCP tool definitions (local only; nothing here is deployed or bound to
// production). Every method reads stored records through a repository; none can fetch, start a workflow or call a
// paid service. Responses use the versioned contracts, are paginated or bounded, and never include protected
// verification observations, hold-out outcomes, credentials or private user evidence without owner authorisation.
import { envelope, CONTRACTS_VERSION } from './contracts.js';
import { overviewScreen, synopticScreen, modelsScreen, ensembleScreen, triggersScreen, severeScreen, confidenceScreen, mapLayers, evolutionScreen, resourcesScreen, sourcesScreen, accuracyScreen, soundingsScreen } from './screens.js';
import { observationsScreen, tropicalScreen, claimsScreen, bomScreen } from './evidence-ui.js';
import { buildReport2 } from './report15v2.js';
import { buildReport3 } from './report15v3.js';
import { buildReport4 } from './report15v4.js';
import { rollingHourAudit } from './ledgeraudit.js';
import { APPROVALS } from './approvals.js';
import { periodOf } from './periods.js';

export const MAX_BYTES = 262144, MAX_LIMIT = 50;

// The repository is supplied by the host: tools/dwie/repo.mjs (local files, hash-checked) or a shadow-database
// adapter. It must return frozen records only after checking them against their freeze hashes.
const page = (items, { cursor = 0, limit = 20 } = {}) => { const n = Math.min(Math.max(1, +limit || 20), MAX_LIMIT), c = Math.max(0, +cursor || 0); return { items: items.slice(c, c + n), page: { cursor: c, limit: n, next: c + n < items.length ? c + n : null, total: items.length } }; };
const bounded = (env) => { const n = JSON.stringify(env).length; if (n > MAX_BYTES) throw new Error(`response ${n} bytes exceeds ${MAX_BYTES}; request fewer parts`); return env; };
const src = (id, f) => ({ target: id, version: f.version, frozen_utc: f.frozen_utc, json_sha256: f.json_sha256 });

export function createApi(repo, { nowUtc = () => new Date().toISOString() } = {}) {
  const latest = (id) => repo.versions(id).at(-1)?.version;
  const load = (target, version) => { const v = version ?? latest(target); if (!v) throw new Error(`no frozen versions for ${target}`); return { ...repo.record(target, v), version: v }; };
  const firstPlace = (inv, place) => place ?? Object.keys(inv.places || {})[0];
  const api = {
    list_investigations: ({ cursor, limit } = {}) => { const items = repo.listTargets().map(t => ({ id: t.id, name: t.name, focus_day: t.focus_day, places: t.places.map(p => p.id), versions: repo.versions(t.id).map(v => v.version) }));
      return envelope('investigations.list', page(items, { cursor, limit })); },
    get_overview: ({ target, version, place, official_warnings = null }) => { const { inv, frozen } = load(target, version); const pl = firstPlace(inv, place);
      return bounded(envelope('investigation.overview', overviewScreen(inv, { place: pl, target: repo.target(target), versions: repo.versions(target).map(v => v.version), officialWarnings: official_warnings, nowUtc: nowUtc() }), { source: src(target, frozen) })); },
    get_full: ({ target, version, parts = ['synthesis', 'warnings', 'model_cycles', 'confidence', 'scenario_comparison'] }) => { const { inv, frozen } = load(target, version);
      const allowed = Object.keys(inv); const pick = Object.fromEntries(parts.filter(p => allowed.includes(p)).map(p => [p, inv[p]]));
      return bounded(envelope('investigation.full', { record: { version: inv.version, created_utc: inv.created_utc, places: inv.places, days: inv.days, ...pick }, available_parts: allowed, manifest: inv.source_manifest ?? null, frozen }, { source: src(target, frozen) })); },
    get_evolution: ({ target, place }) => { const t = repo.target(target), vs = repo.versions(target).map(v => repo.record(target, v.version).inv); const pl = place ?? t.places[0].id;
      return bounded(envelope('investigation.evolution', evolutionScreen(t, vs, { place: pl }), { source: { target, versions: vs.map(v => v.version) } })); },
    get_diagnostics: ({ target, version, place }) => { const { inv, frozen } = load(target, version); const pl = firstPlace(inv, place), o = { place: pl };
      return bounded(envelope('investigation.diagnostics', { synoptic: synopticScreen(inv, o), models: modelsScreen(inv, o), ensembles: ensembleScreen(inv, o), triggers: triggersScreen(inv, o), severe: severeScreen(inv, o), confidence: confidenceScreen(inv) }, { source: src(target, frozen) })); },
    get_soundings: () => { const prof = repo.profiles(); return envelope('investigation.soundings', soundingsScreen(prof), { synthetic: prof.length > 0 && prof.every(p => p.kind === 'synthetic_profile') }); },
    get_maps: ({ target, version }) => { const { inv, frozen } = load(target, version); return bounded(envelope('investigation.maps', mapLayers(inv, { target: repo.target(target), stations: repo.observations().filter(s => !s.private) }), { source: src(target, frozen) })); },
    get_observations: ({ auth = null } = {}) => {
      const all = repo.observations();
      const visible = all.filter(s => !s.verification_for_holdout).filter(s => !s.private || auth?.owner === true)
        .map(s => ({ ...s, readings: (s.readings || []).filter(r => s.synthetic || periodOf(r.utc) === 'development' || s.context_only) }));
      const withheld = all.length - visible.length;
      return envelope('investigation.observations', { ...observationsScreen(visible, { nowUtc: nowUtc() }), withheld_count: withheld, withheld_reason: withheld ? 'private evidence without owner authorisation, or protected verification observations' : null },
        { synthetic: visible.length > 0 && visible.every(s => s.synthetic) }); },
    get_tropical: ({ target, version }) => { const { inv, frozen } = load(target, version); return envelope('investigation.tropical', tropicalScreen({ inv }), { source: src(target, frozen) }); },
    get_claims: ({ target, version, place }) => { const { inv, frozen } = load(target, version); const pl = firstPlace(inv, place);
      return envelope('investigation.claims', claimsScreen(repo.claims(target), inv, { place: pl, day: inv.target, nowUtc: nowUtc() }), { source: src(target, frozen) }); },
    get_bom_comparison: ({ target, version }) => { const { inv, frozen, version: v } = load(target, version); return envelope('investigation.bom', bomScreen(inv, repo.bom(target, v)), { source: src(target, frozen) }); },
    // Phase 7B: report15-2 (presentation corrections; report15-1 stays in report15.js for reproduction). Evolution uses only
    // versions up to and including the one requested, so an earlier report never shows later information.
    get_report: ({ target, version, place }) => { const { inv, frozen } = load(target, version); const pl = firstPlace(inv, place), t = repo.target(target);
      const order = repo.versions(target).map(v => v.version), upTo = order.slice(0, order.indexOf(inv.version) + 1).map(v => repo.record(target, v).inv);
      // Phase 7B (17 Dec evening): report15-3 refinements on the accepted report15-2 baseline (both renderers kept).
      // Weather Recon Australia branding (18 Dec): report15-4 = report15-3 + product identity line (report15-3 kept).
      const r = buildReport4(inv, { target: t, place: pl, bom: repo.bom(target, inv.version), evolution: upTo.length > 1 ? evolutionScreen(t, upTo, { place: pl }) : null, history: upTo, annotations: repo.annotations?.(target, inv.version) ?? null });
      return bounded(envelope('investigation.report', { parts: r.parts, appendices: r.appendices, text: r.text, header: r.header, spec_note: r.spec_note, report_version: r.version }, { source: src(target, frozen) })); },
    get_source_status: ({ target, version }) => { const { inv, frozen } = load(target, version); return envelope('status.sources', sourcesScreen(inv, { approvals: APPROVALS, nowUtc: nowUtc() }), { source: src(target, frozen) }); },
    get_resource_status: () => { const L = repo.ledger(); if (!L) return envelope('status.resources', { limits: null, consumption: null, reservations: null, halt: null, archive: null, rolling_hour_peak: null }, { missing: ['ledger snapshot not available locally'] });
      const rs = Object.entries(L.reservations).map(([run_id, v]) => ({ ...v, run_id })); return envelope('status.resources', resourcesScreen(L, rollingHourAudit(rs), { nowUtc: nowUtc() }), { source: { ledger: 'stored snapshot' } }); },
    get_accuracy: () => envelope('status.accuracy', accuracyScreen()),
  };
  return Object.freeze(api);
}

// ---------------- MCP tool definitions (prepared and tested locally; not registered in the production Worker)
const T = (name, description, properties = {}, required = []) => ({ name, description, inputSchema: { type: 'object', properties, required, additionalProperties: false }, readOnly: true });
const tgt = { target: { type: 'string', pattern: '^tgt-[a-z0-9-]+$' } }, ver = { version: { type: 'string', pattern: '^v\\d+$' } }, plc = { place: { type: 'string' } };
export const MCP_TOOLS = Object.freeze([
  T('dwie_list_investigations', 'List saved investigations and their frozen versions (read-only).', { cursor: { type: 'integer', minimum: 0 }, limit: { type: 'integer', minimum: 1, maximum: MAX_LIMIT } }),
  T('dwie_get_overview', 'Investigation overview for one frozen version (read-only; never fetches).', { ...tgt, ...ver, ...plc }, ['target']),
  T('dwie_get_full', 'Selected parts of a complete frozen investigation (bounded).', { ...tgt, ...ver, parts: { type: 'array', items: { type: 'string' }, maxItems: 12 } }, ['target']),
  T('dwie_get_evolution', 'Forecast evolution across frozen versions with cause classification.', { ...tgt, ...plc }, ['target']),
  T('dwie_get_diagnostics', 'Scientific diagnostics (synoptic, models, ensembles, triggers, severe, confidence).', { ...tgt, ...ver, ...plc }, ['target']),
  T('dwie_get_observations', 'Observational evidence summary (protected and private items withheld).', {}),
  T('dwie_get_tropical', 'Tropical investigation (experimental screen; official products authoritative).', { ...tgt, ...ver }, ['target']),
  T('dwie_get_claims', 'External claim records and comparisons with a frozen investigation.', { ...tgt, ...ver, ...plc }, ['target']),
  T('dwie_get_source_status', 'Source health from stored records.', { ...tgt, ...ver }, ['target']),
  T('dwie_get_resource_status', 'Resource limits, consumption, reservations and halt status from the stored ledger snapshot.', {}),
]);
const TOOL_TO_API = { dwie_list_investigations: 'list_investigations', dwie_get_overview: 'get_overview', dwie_get_full: 'get_full', dwie_get_evolution: 'get_evolution', dwie_get_diagnostics: 'get_diagnostics',
  dwie_get_observations: 'get_observations', dwie_get_tropical: 'get_tropical', dwie_get_claims: 'get_claims', dwie_get_source_status: 'get_source_status', dwie_get_resource_status: 'get_resource_status' };
export function callTool(api, name, args = {}) {
  const tool = MCP_TOOLS.find(t => t.name === name); if (!tool) throw new Error(`unknown tool ${name}`);
  for (const k of Object.keys(args)) if (!(k in tool.inputSchema.properties)) throw new Error(`${name}: unexpected argument ${k}`);
  for (const k of tool.inputSchema.required) if (!(k in args)) throw new Error(`${name}: ${k} required`);
  return api[TOOL_TO_API[name]](args);   // observations: never owner-authorised through MCP
}
export { CONTRACTS_VERSION };
