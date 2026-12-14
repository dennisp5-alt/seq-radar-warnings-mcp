-- DWIE shadow database, migration 0001 (Phase 1, owner-approved 14 Dec 2026).
-- For the separate `dwie-shadow` D1 database ONLY. Not provisioned: this file is tested against local SQLite until
-- the owner approves creating the database. Production's database never receives these tables, and production code
-- never reads them.

CREATE TABLE IF NOT EXISTS dwie_migrations (version INTEGER PRIMARY KEY, description TEXT NOT NULL, applied_utc TEXT NOT NULL);

-- Registry snapshot used by each investigation (so later registry changes never rewrite history).
CREATE TABLE IF NOT EXISTS dwie_sources (
  source_id TEXT NOT NULL, registry_version TEXT NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL,
  family TEXT, initial_conditions TEXT, status TEXT NOT NULL, route TEXT NOT NULL,
  probabilities TEXT NOT NULL CHECK (probabilities IN ('members','mean_only','none')), members INTEGER,
  details_json TEXT NOT NULL, PRIMARY KEY (source_id, registry_version));

-- Every upstream request DWIE makes, with its weighted cost (Open-Meteo free-tier rule).
CREATE TABLE IF NOT EXISTS dwie_fetches (
  fetch_id TEXT PRIMARY KEY, source_id TEXT NOT NULL, api TEXT NOT NULL, url_hash TEXT NOT NULL,
  requested_utc TEXT NOT NULL, status INTEGER, weighted REAL NOT NULL, bytes INTEGER,
  cache TEXT NOT NULL CHECK (cache IN ('fetched','dwie_cache','production_cache','archive')),
  error TEXT);

-- Raw model values at points. Provenance on every row: model identity, initialisation, availability, retrieval, valid.
CREATE TABLE IF NOT EXISTS dwie_model_points (
  source_id TEXT NOT NULL, member INTEGER NOT NULL DEFAULT -1,  -- -1 deterministic or mean; 0..n ensemble member
  init_utc TEXT NOT NULL, available_utc TEXT, retrieved_utc TEXT NOT NULL, valid_utc TEXT NOT NULL,
  place TEXT NOT NULL, latitude REAL NOT NULL, longitude REAL NOT NULL, grid_elevation_m REAL,
  variable TEXT NOT NULL, level TEXT NOT NULL DEFAULT 'surface', value REAL, unit TEXT NOT NULL,
  fetch_id TEXT NOT NULL, provenance TEXT NOT NULL CHECK (provenance IN ('dwie_fetch','production_cache','archive')),
  PRIMARY KEY (source_id, member, init_utc, valid_utc, place, variable, level));

-- Investigations. Once frozen, the independent part never changes; comparisons attach afterwards in their own table.
CREATE TABLE IF NOT EXISTS dwie_investigations (
  investigation_id TEXT PRIMARY KEY, area TEXT NOT NULL, target_day_aest TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('benchmark','target_date','on_demand')),
  requested_utc TEXT NOT NULL, data_cutoff_utc TEXT NOT NULL, registry_version TEXT NOT NULL, engine_version TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('open','frozen','abandoned')), frozen_utc TEXT, inputs_hash TEXT,
  report_md TEXT, notes TEXT);

-- One row per piece of evidence an investigation weighed. stance: supports / contradicts / missing / context.
CREATE TABLE IF NOT EXISTS dwie_evidence (
  investigation_id TEXT NOT NULL, evidence_id TEXT NOT NULL, factor TEXT NOT NULL,
  stance TEXT NOT NULL CHECK (stance IN ('supports','contradicts','missing','context')),
  scenario TEXT, source_kind TEXT NOT NULL CHECK (source_kind IN ('model','observation','supplementary','derived')),
  source_ids TEXT NOT NULL, families TEXT NOT NULL, value REAL, unit TEXT, valid_utc TEXT, init_utc TEXT,
  rule TEXT NOT NULL, rule_status TEXT NOT NULL CHECK (rule_status IN ('exploratory','validated')),
  documented_model_use INTEGER NOT NULL DEFAULT 0 CHECK (documented_model_use IN (0,1)),
  detail TEXT, PRIMARY KEY (investigation_id, evidence_id));

-- Competing scenarios with the evidence for and against each (no probabilities without member-level data).
CREATE TABLE IF NOT EXISTS dwie_scenarios (
  investigation_id TEXT NOT NULL, scenario TEXT NOT NULL, summary TEXT NOT NULL,
  supports INTEGER NOT NULL, contradicts INTEGER NOT NULL, missing INTEGER NOT NULL,
  PRIMARY KEY (investigation_id, scenario));

-- Changes between forecast cycles for the same target (cycle-to-cycle drift is evidence in its own right).
CREATE TABLE IF NOT EXISTS dwie_cycle_changes (
  investigation_id TEXT NOT NULL, source_id TEXT NOT NULL, variable TEXT NOT NULL, place TEXT NOT NULL, valid_utc TEXT NOT NULL,
  from_init_utc TEXT NOT NULL, to_init_utc TEXT NOT NULL, from_value REAL, to_value REAL, change REAL,
  PRIMARY KEY (investigation_id, source_id, variable, place, valid_utc, from_init_utc, to_init_utc));

-- Manually supplied evidence. Never automatically reliable; interpretations and official products never enter the
-- frozen independent calculation (enforced in code and by the CHECK below).
CREATE TABLE IF NOT EXISTS dwie_supplementary (
  item_id TEXT PRIMARY KEY, supplied_by TEXT NOT NULL, supplied_utc TEXT NOT NULL,
  source_identity TEXT NOT NULL, source_kind TEXT NOT NULL,                  -- e.g. 'USQ WeatherMation', 'WindBorne', 'radiosonde'
  evidence_type TEXT NOT NULL CHECK (evidence_type IN ('observation','model_forecast','third_party_interpretation','official_product')),
  observed_or_published_utc TEXT NOT NULL, time_basis TEXT NOT NULL CHECK (time_basis IN ('observation','publication','model_valid')),
  latitude REAL, longitude REAL, place TEXT, relevance_km REAL, relevance_note TEXT,
  reliability TEXT NOT NULL CHECK (reliability IN ('unverified','low','medium','high')),
  quality_checks_json TEXT NOT NULL, content_ref TEXT NOT NULL, content_sha256 TEXT, notes TEXT,
  independent_eligible INTEGER NOT NULL CHECK (independent_eligible IN (0,1)),
  CHECK (independent_eligible = 0 OR evidence_type IN ('observation','model_forecast')));

-- Official forecasts and warnings: comparison pathway only, attached after the independent result is frozen.
CREATE TABLE IF NOT EXISTS dwie_comparisons (
  investigation_id TEXT NOT NULL, comparison_id TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('official_forecast','official_warning','production_forecast','candidate_forecast','outcome')),
  attached_utc TEXT NOT NULL, summary_json TEXT NOT NULL, PRIMARY KEY (investigation_id, comparison_id));

-- Budget ledger: DWIE's own use per AEST day, by allowance.
CREATE TABLE IF NOT EXISTS dwie_budget (
  day_aest TEXT NOT NULL, allowance TEXT NOT NULL CHECK (allowance IN ('points','trigger','gridded')),
  weighted REAL NOT NULL DEFAULT 0, requests INTEGER NOT NULL DEFAULT 0, bytes INTEGER NOT NULL DEFAULT 0,
  suspended_reason TEXT, updated_utc TEXT NOT NULL, PRIMARY KEY (day_aest, allowance));

-- Frozen investigations cannot be edited or have independent evidence added.
CREATE TRIGGER IF NOT EXISTS dwie_frozen_no_update BEFORE UPDATE OF area, target_day_aest, data_cutoff_utc, inputs_hash, report_md ON dwie_investigations
  WHEN OLD.status = 'frozen' BEGIN SELECT RAISE(ABORT, 'investigation is frozen'); END;
CREATE TRIGGER IF NOT EXISTS dwie_frozen_no_evidence BEFORE INSERT ON dwie_evidence
  WHEN (SELECT status FROM dwie_investigations WHERE investigation_id = NEW.investigation_id) = 'frozen'
  BEGIN SELECT RAISE(ABORT, 'investigation is frozen'); END;
CREATE TRIGGER IF NOT EXISTS dwie_comparison_after_freeze BEFORE INSERT ON dwie_comparisons
  WHEN (SELECT status FROM dwie_investigations WHERE investigation_id = NEW.investigation_id) IS NOT 'frozen'
  BEGIN SELECT RAISE(ABORT, 'comparisons attach only after the independent result is frozen'); END;

INSERT OR IGNORE INTO dwie_migrations (version, description, applied_utc) VALUES (1, 'DWIE shadow schema (Phase 1)', strftime('%Y-%m-%dT%H:%M:%SZ','now'));
