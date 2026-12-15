-- DWIE shadow schema, Phase 4 (development only; local and emulator databases, never a Cloudflare database).
-- Additive: new columns on the Phase 3 ensemble table and a persistence table. Nothing is dropped or rewritten.
ALTER TABLE dwie_ensemble_windows ADD COLUMN members_missing INTEGER;
ALTER TABLE dwie_ensemble_windows ADD COLUMN scenario_class TEXT;
ALTER TABLE dwie_ensemble_windows ADD COLUMN source_meta_json TEXT;
CREATE TABLE IF NOT EXISTS dwie_scenario_persistence (
  source_id TEXT NOT NULL, place TEXT NOT NULL, window_label TEXT NOT NULL,
  from_init_utc TEXT NOT NULL, to_init_utc TEXT NOT NULL, from_class TEXT, to_class TEXT,
  change TEXT NOT NULL CHECK (change IN ('unchanged','wetter','drier','not comparable')), note TEXT,
  PRIMARY KEY (source_id, place, window_label, from_init_utc, to_init_utc));
INSERT OR IGNORE INTO dwie_migrations (version, description, applied_utc) VALUES (4, 'Phase 4: ensemble missing members, scenario class, source metadata; scenario persistence', strftime('%Y-%m-%dT%H:%M:%SZ','now'));
