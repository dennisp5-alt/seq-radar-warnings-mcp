-- DWIE shadow database, migration 0002 (Phase 2). Local SQLite only; the D1 database is not provisioned.

-- Station observations kept with investigations. 'live_bom' (read at investigation time) and 'archive' (production's
-- twice-daily copy, read through the evidence interface) stay distinguishable. Raw BOM values stay in this private
-- database; only summaries are published.
CREATE TABLE IF NOT EXISTS dwie_observations (
  investigation_id TEXT, station TEXT NOT NULL, time_utc TEXT NOT NULL, retrieved_utc TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('live_bom','archive')),
  temperature_c REAL, dew_point_c REAL, relative_humidity_percent REAL, wind_kmh REAL, gust_kmh REAL, pressure_msl_hpa REAL, rain_since_9am_mm REAL,
  qc_json TEXT NOT NULL, usable INTEGER NOT NULL CHECK (usable IN (0,1)),
  PRIMARY KEY (station, time_utc, source, retrieved_utc));

-- Profile diagnostics in three separate categories; an adjusted profile always points at its original.
CREATE TABLE IF NOT EXISTS dwie_profiles (
  profile_id TEXT PRIMARY KEY, investigation_id TEXT, source_id TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('model','observed','obs_adjusted')),
  original_profile_id TEXT, init_utc TEXT, valid_utc TEXT NOT NULL, native_step INTEGER NOT NULL CHECK (native_step IN (0,1)),
  place TEXT NOT NULL, elevation_m REAL, diagnostics_json TEXT NOT NULL, adjustment_json TEXT,
  CHECK ((category = 'obs_adjusted') = (original_profile_id IS NOT NULL AND adjustment_json IS NOT NULL)));

-- Ensemble statistics per run (raw member statistics; never calibrated).
CREATE TABLE IF NOT EXISTS dwie_ensemble_stats (
  source_id TEXT NOT NULL, init_utc TEXT NOT NULL, place TEXT NOT NULL, retrieved_utc TEXT NOT NULL,
  members_expected INTEGER, members_available INTEGER, stats_json TEXT NOT NULL,
  probability_type TEXT NOT NULL CHECK (probability_type = 'raw'),
  PRIMARY KEY (source_id, init_utc, place));

-- Evidence contributions for later feature ablation (one row per evidence item and assessment).
CREATE TABLE IF NOT EXISTS dwie_contributions (
  investigation_id TEXT NOT NULL, evidence_id TEXT NOT NULL, assessment TEXT NOT NULL CHECK (assessment IN ('initiation','organisation','severity','displacement','suppression')),
  ingredient TEXT NOT NULL, correlation_group TEXT NOT NULL, stance TEXT NOT NULL, rule_status TEXT NOT NULL,
  PRIMARY KEY (investigation_id, evidence_id, assessment));

INSERT OR IGNORE INTO dwie_migrations (version, description, applied_utc) VALUES (2, 'Phase 2: observations, profiles, ensemble statistics, contributions', strftime('%Y-%m-%dT%H:%M:%SZ','now'));
