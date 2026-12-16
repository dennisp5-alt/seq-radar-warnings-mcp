-- DWIE shadow schema, Phase 5 (development only; local and emulator databases, never a Cloudflare database).
-- Additive: new tables only. Frozen records are append-only: triggers refuse UPDATE and DELETE on them.
CREATE TABLE IF NOT EXISTS dwie_targets (
  target_id TEXT PRIMARY KEY, name TEXT NOT NULL, definition_json TEXT NOT NULL, created_utc TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('saved','archived')), api_calls_on_save INTEGER NOT NULL DEFAULT 0 CHECK (api_calls_on_save = 0));
CREATE TABLE IF NOT EXISTS dwie_target_versions (
  target_id TEXT NOT NULL REFERENCES dwie_targets(target_id), version TEXT NOT NULL, frozen_utc TEXT NOT NULL,
  json_sha256 TEXT NOT NULL, md_sha256 TEXT NOT NULL, builder_sha256 TEXT, numeric_method TEXT NOT NULL, previous_version TEXT,
  model_cycles_json TEXT NOT NULL, source_manifest_json TEXT NOT NULL,
  official_retrieved_before_freeze INTEGER NOT NULL DEFAULT 0 CHECK (official_retrieved_before_freeze = 0),
  external_claims_read_before_freeze INTEGER NOT NULL DEFAULT 0 CHECK (external_claims_read_before_freeze = 0),
  PRIMARY KEY (target_id, version));
CREATE TABLE IF NOT EXISTS dwie_evolution (
  target_id TEXT NOT NULL, from_version TEXT NOT NULL, to_version TEXT NOT NULL, place TEXT NOT NULL, day_aest TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('ensemble','deterministic')), source_id TEXT NOT NULL, family TEXT, variable TEXT NOT NULL,
  from_value REAL, to_value REAL, delta REAL, lead_h_to REAL, causes_json TEXT NOT NULL, classification TEXT NOT NULL,
  evolution_method TEXT NOT NULL, PRIMARY KEY (target_id, from_version, to_version, place, day_aest, source_id, variable));
CREATE TABLE IF NOT EXISTS dwie_model_cycle_comparisons (
  target_id TEXT NOT NULL, source_id TEXT NOT NULL, from_init_utc TEXT NOT NULL, to_init_utc TEXT NOT NULL,
  same_cycle INTEGER NOT NULL, membership_from INTEGER, membership_to INTEGER, window_changed INTEGER NOT NULL, note TEXT,
  PRIMARY KEY (target_id, source_id, from_init_utc, to_init_utc));
CREATE TABLE IF NOT EXISTS dwie_target_persistence (
  target_id TEXT NOT NULL, place TEXT NOT NULL, day_aest TEXT NOT NULL, source_id TEXT NOT NULL, family TEXT,
  versions_json TEXT NOT NULL, classes_json TEXT NOT NULL, flips INTEGER NOT NULL, persistent INTEGER NOT NULL, sample_note TEXT NOT NULL,
  PRIMARY KEY (target_id, place, day_aest, source_id));
CREATE TABLE IF NOT EXISTS dwie_external_claims (
  claim_id TEXT PRIMARY KEY, source TEXT NOT NULL, source_class TEXT NOT NULL, published_utc TEXT NOT NULL, recorded_utc TEXT NOT NULL,
  target_start_utc TEXT NOT NULL, target_end_utc TEXT NOT NULL, geography TEXT NOT NULL,
  claim_type TEXT NOT NULL CHECK (claim_type IN ('deterministic forecast','ensemble probability','worst-case scenario','conditional warning','official warning','climatological outlook','speculative interpretation')),
  claimed_outcome TEXT NOT NULL, excerpt TEXT, numeric_claims_json TEXT NOT NULL DEFAULT '[]',
  extraction_confidence TEXT NOT NULL CHECK (extraction_confidence IN ('high','medium','low')), evidence_ref TEXT NOT NULL, licence_note TEXT);
CREATE TABLE IF NOT EXISTS dwie_claim_comparisons (
  claim_id TEXT NOT NULL REFERENCES dwie_external_claims(claim_id), target_id TEXT NOT NULL, version TEXT NOT NULL, compared_utc TEXT NOT NULL,
  variable TEXT NOT NULL, support TEXT NOT NULL CHECK (support IN ('strongly supported by available evidence','partially supported','plausible but uncertain','conditional on a particular scenario','not supported by currently available evidence','contradicted by available evidence','insufficient evidence to assess')),
  reasons_json TEXT NOT NULL, verification TEXT NOT NULL, blind_note TEXT NOT NULL,
  PRIMARY KEY (claim_id, target_id, version, variable),
  FOREIGN KEY (target_id, version) REFERENCES dwie_target_versions(target_id, version));
CREATE TABLE IF NOT EXISTS dwie_source_health (
  source_id TEXT NOT NULL, checked_utc TEXT NOT NULL, status TEXT NOT NULL, latest_cycle_utc TEXT, detail TEXT,
  PRIMARY KEY (source_id, checked_utc));
CREATE TABLE IF NOT EXISTS dwie_resource_use (
  run_id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('api','archive')), pool TEXT, reserved REAL NOT NULL, actual REAL,
  reserved_utc TEXT NOT NULL, settled_utc TEXT, target_id TEXT, note TEXT);
CREATE TABLE IF NOT EXISTS dwie_method_versions (
  method_id TEXT PRIMARY KEY, component TEXT NOT NULL, frozen_utc TEXT, sha256 TEXT, description TEXT NOT NULL, supersedes TEXT);
CREATE TRIGGER IF NOT EXISTS dwie_target_versions_no_update BEFORE UPDATE ON dwie_target_versions BEGIN SELECT RAISE(ABORT, 'frozen versions are append-only'); END;
CREATE TRIGGER IF NOT EXISTS dwie_target_versions_no_delete BEFORE DELETE ON dwie_target_versions BEGIN SELECT RAISE(ABORT, 'frozen versions are append-only'); END;
CREATE TRIGGER IF NOT EXISTS dwie_claim_comparisons_no_update BEFORE UPDATE ON dwie_claim_comparisons BEGIN SELECT RAISE(ABORT, 'comparisons are append-only'); END;
CREATE TRIGGER IF NOT EXISTS dwie_method_versions_no_update BEFORE UPDATE ON dwie_method_versions WHEN OLD.frozen_utc IS NOT NULL BEGIN SELECT RAISE(ABORT, 'a frozen method version cannot change; add a new version'); END;
INSERT OR IGNORE INTO dwie_migrations (version, description, applied_utc) VALUES (5, 'Phase 5: saved targets, frozen versions, evolution, cycle comparisons, persistence, external claims and comparisons, source health, resource use, method versions', strftime('%Y-%m-%dT%H:%M:%SZ','now'));
