# Final archive batch — Phase 4 preparation (batch not authorised; nothing downloaded)

Checked 15 Dec 2026, 11:12 UTC, on `dwie/phase4`:

- **Retention** (headers only, no API or byte cost; `docs/dwie/live/retention-202612151112.json`): ECMWF and GFS 00 UTC files return 200 back to at least 16 Oct 2026, so every needed run (15–24 Dec) is well inside retention.
- **Dry run** (workflow run 49526748772, reads the durable ledger, downloads nothing): 5 runs / 40 steps not yet archived are old enough today, projected 1.462 GB; allowance left **10.480 GB** (unchanged since Phase 3); job cap 9.5 GB. The full batch can only be complete after the ECMWF 18 UTC 23 Dec run (~10:30 am AEST 24 Dec).
- **Manifests**: `manifest-amendment-1.json` (approved GFS days 15/17/19/21/23 Dec; measured 29.36 MB per ECMWF step and 70.49 MB per GFS step) is unchanged; the 14 Nov GFS runs stay excluded.
- **Checksums**: the workflow appends SHA-256 lines for every new asset to `docs/dwie/archive/SHA256SUMS.txt` and never overwrites an existing release asset.
- **Hold-out separation**: the batch acquires hold-out-period forecasts (purpose `archive_acquisition`); development routines refuse them (`dwie/periods.js`, `tools/dwie/archive_grid.py`).
- **Phase 4 change**: a failed batch-report commit now fails the job instead of being suppressed.

The procedure in `docs/dwie/archive/FINAL-BATCH.md` stands; dispatch `ref` should be the branch in use at the time (`dwie/phase4`).
