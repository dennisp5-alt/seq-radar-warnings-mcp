// DWIE store: the only code that writes, and it writes only to the separate dwie-shadow database (Phase 1).
// Fixed statements; no SQL is accepted from callers. The production database handle is never passed here.
// The schema lives in migrations/0001_dwie_shadow.sql (applied with the D1 migration tooling once approved).

const DWIE_TABLES = /\b(?:INTO|UPDATE)\s+(dwie_[a-z_]+)/i;

const SQL = {
  investigation: 'INSERT INTO dwie_investigations (investigation_id, area, target_day_aest, kind, requested_utc, data_cutoff_utc, registry_version, engine_version, status, notes) VALUES (?,?,?,?,?,?,?,?,?,?)',
  evidence: 'INSERT INTO dwie_evidence (investigation_id, evidence_id, factor, stance, scenario, source_kind, source_ids, families, value, unit, valid_utc, init_utc, rule, rule_status, documented_model_use, detail) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
  scenario: 'INSERT INTO dwie_scenarios (investigation_id, scenario, summary, supports, contradicts, missing) VALUES (?,?,?,?,?,?)',
  cycle: 'INSERT INTO dwie_cycle_changes (investigation_id, source_id, variable, place, valid_utc, from_init_utc, to_init_utc, from_value, to_value, change) VALUES (?,?,?,?,?,?,?,?,?,?)',
  freeze: "UPDATE dwie_investigations SET status = 'frozen', frozen_utc = ?, inputs_hash = ?, report_md = ? WHERE investigation_id = ? AND status = 'open'",
  comparison: 'INSERT INTO dwie_comparisons (investigation_id, comparison_id, kind, attached_utc, summary_json) VALUES (?,?,?,?,?)',
  supplementary: 'INSERT INTO dwie_supplementary (item_id, supplied_by, supplied_utc, source_identity, source_kind, evidence_type, observed_or_published_utc, time_basis, latitude, longitude, place, relevance_km, relevance_note, reliability, quality_checks_json, content_ref, content_sha256, notes, independent_eligible) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
  fetch: 'INSERT INTO dwie_fetches (fetch_id, source_id, api, url_hash, requested_utc, status, weighted, bytes, cache, error) VALUES (?,?,?,?,?,?,?,?,?,?)',
  ensembleWindow: 'INSERT OR IGNORE INTO dwie_ensemble_windows (source_id, family, init_utc, retrieved_utc, place, window_kind, window_label, requested_start_utc, requested_end_utc, actual_start_utc, actual_end_utc, exact, lead_h_start, lead_h_end, members_expected, members_available, median_mm, p10_mm, p90_mm, max_mm, exceedance_json, probability_type, research_only) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
  point: 'INSERT OR IGNORE INTO dwie_model_points (source_id, member, init_utc, available_utc, retrieved_utc, valid_utc, place, latitude, longitude, grid_elevation_m, variable, level, value, unit, fetch_id, provenance) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
};
for (const [k, s] of Object.entries(SQL)) if (!DWIE_TABLES.test(s)) throw new Error(`store statement ${k} does not target a dwie_ table`);

export function dwieStore(db) {
  if (!db || db.__production === true) throw new Error('the DWIE store needs the dwie-shadow database, never production');
  const run = (k, args) => db.prepare(SQL[k]).bind(...args.map(v => (v === undefined ? null : v))).run();
  return Object.freeze({
    async migrate(sqlText) { for (const stmt of splitSql(sqlText)) await db.prepare(stmt).run(); },
    openInvestigation: (i) => run('investigation', [i.investigation_id, i.area, i.target_day_aest, i.kind, i.requested_utc, i.data_cutoff_utc, i.registry_version, i.engine_version, 'open', i.notes]),
    addEvidence: (inv, e) => run('evidence', [inv, e.evidence_id, e.factor, e.stance, e.scenario, e.source_kind, JSON.stringify(e.source_ids), JSON.stringify(e.families), e.value, e.unit, e.valid_utc, e.init_utc, e.rule, e.rule_status, e.documented_model_use ? 1 : 0, e.detail]),
    addScenario: (inv, s) => run('scenario', [inv, s.scenario, s.summary, s.supports, s.contradicts, s.missing]),
    addCycleChange: (inv, c) => run('cycle', [inv, c.source_id, c.variable, c.place, c.valid_utc, c.from_init_utc, c.to_init_utc, c.from_value, c.to_value, c.change]),
    freeze: (inv, { frozen_utc, inputs_hash, report_md }) => run('freeze', [frozen_utc, inputs_hash, report_md, inv]),
    attachComparison: (inv, c) => run('comparison', [inv, c.comparison_id, c.kind, c.attached_utc, JSON.stringify(c.summary)]),
    addSupplementary: (s) => run('supplementary', [s.item_id, s.supplied_by, s.supplied_utc, s.source_identity, s.source_kind, s.evidence_type, s.observed_or_published_utc, s.time_basis, s.latitude, s.longitude, s.place, s.relevance_km, s.relevance_note, s.reliability, JSON.stringify(s.quality_checks), s.content_ref, s.content_sha256, s.notes, s.independent_eligible ? 1 : 0]),
    recordFetch: (f) => run('fetch', [f.fetch_id, f.source_id, f.api, f.url_hash, f.requested_utc, f.status, f.weighted, f.bytes, f.cache, f.error]),
    addEnsembleWindow: (w) => {
      const lead = (t) => Math.round((Date.parse(t) - Date.parse(w.init_utc)) / 3600e3 * 10) / 10;
      return run('ensembleWindow', [w.source_id, w.family, w.init_utc, w.retrieved_utc, w.place, w.window.kind, w.window.label, w.window.requested.start_utc, w.window.requested.end_utc,
        w.window.actual.start_utc, w.window.actual.end_utc, w.window.exact ? 1 : 0, lead(w.window.actual.start_utc), lead(w.window.actual.end_utc), w.members_expected, w.window.members,
        w.window.median_mm, w.window.p10_mm, w.window.p90_mm, w.window.max_mm, JSON.stringify(w.window.raw_exceedance_percent), w.window.probability_type, w.research_only ? 1 : 0]);
    },
    addPoint: (p) => run('point', [p.source_id, p.member ?? -1, p.init_utc, p.available_utc, p.retrieved_utc, p.valid_utc, p.place, p.latitude, p.longitude, p.grid_elevation_m, p.variable, p.level || 'surface', p.value, p.unit, p.fetch_id, p.provenance]),
  });
}

/** Split the migration file into statements, keeping trigger bodies (which contain ';') whole. */
export function splitSql(text) {
  const lines = text.split('\n').filter(l => !l.trim().startsWith('--'));
  const out = []; let cur = '', inTrigger = false;
  for (const l of lines) {
    cur += l + '\n';
    if (/^\s*CREATE TRIGGER/i.test(l)) inTrigger = true;
    const done = inTrigger ? /\bEND;\s*$/i.test(l) : /;\s*$/.test(l);
    if (done) { out.push(cur.trim().replace(/;\s*$/, '')); cur = ''; inTrigger = false; }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
