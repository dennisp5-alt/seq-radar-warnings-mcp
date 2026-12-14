-- DWIE shadow schema, Phase 3 (development only; applied locally and in the emulator, not to any Cloudflare database).
-- Ensemble statistics per accumulation window: family, cycle, location, lead and retrieval time, with the window
-- actually covered. Probabilities are raw member fractions; calibrated values are refused by the schema.
CREATE TABLE IF NOT EXISTS dwie_ensemble_windows (
  source_id TEXT NOT NULL, family TEXT NOT NULL, init_utc TEXT NOT NULL, retrieved_utc TEXT NOT NULL, place TEXT NOT NULL,
  window_kind TEXT NOT NULL CHECK (window_kind IN ('calendar_day','bom_day','custom')), window_label TEXT NOT NULL,
  requested_start_utc TEXT NOT NULL, requested_end_utc TEXT NOT NULL, actual_start_utc TEXT NOT NULL, actual_end_utc TEXT NOT NULL, exact INTEGER NOT NULL,
  lead_h_start REAL NOT NULL, lead_h_end REAL NOT NULL,
  members_expected INTEGER, members_available INTEGER NOT NULL,
  median_mm REAL, p10_mm REAL, p90_mm REAL, max_mm REAL, exceedance_json TEXT NOT NULL,
  probability_type TEXT NOT NULL CHECK (probability_type = 'raw member fraction (uncalibrated)'),
  research_only INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (source_id, init_utc, place, window_label, retrieved_utc));
CREATE INDEX IF NOT EXISTS dwie_ensemble_windows_lead ON dwie_ensemble_windows (place, window_label, lead_h_start);
INSERT OR IGNORE INTO dwie_migrations (version, description, applied_utc) VALUES (3, 'Phase 3: ensemble window statistics by family, cycle, location, lead and retrieval', strftime('%Y-%m-%dT%H:%M:%SZ','now'));
