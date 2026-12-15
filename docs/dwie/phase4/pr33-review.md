# PR #33 (synoptic safeguard) — review against Phase 4 accounting requirements

Draft PR #33 (`dwie/synoptic-safeguard` → `synoptic/phase1`, head 47d4f69) is preserved and **not merged**. Reviewed with `tools/dwie/check_workflow_safeguards.mjs` (regression-tested in `test/dwie-phase4.test.js`) and by reading the diff.

What it gets right: all four synoptic workflows become dispatch-only; `synoptic-phase1.yml` and `synoptic-validation.yml` reserve bytes in the shared ledger before downloading, cap the downloader at 97 % of the reservation, and settle in an `always()` step only when the reservation succeeded; `dwie-phase0-extract.yml` reuses stored elevations instead of calling Open-Meteo.

Corrections needed before any merge:

| # | Finding | Why it matters | Correction |
| --- | --- | --- | --- |
| 1 | It carries the **Phase 3** copy of `dwie/ledger.js` | Phase 4 adds a spending halt on overruns and refuses non-numeric settlements. A Phase 3 copy ignores a halt set by Phase 4 code, so mixed versions could keep spending after an overrun. | Replace with the Phase 4 `ledger.js` (document format is backward-compatible; new fields are additive). |
| 2 | No branch-head sync before reserving (all four workflows) | Dispatched runs use the dispatch-time commit; Phase 2's lost-commit incident came from this. | Add `git fetch origin $GITHUB_REF_NAME && git reset --hard origin/$GITHUB_REF_NAME` first. |
| 3 | `availability`, `checksums` and `probe` modes write an empty or no report | `settle-archive` then fails and the full reservation stays counted until a person reconciles it. | Reserve 0 bytes (skip the ledger) for modes that download nothing, or write `{"resources":{"downloaded_bytes":0,...}}`. |
| 4 | `|| true` on report copy/commit/push lines (1–7 per workflow) | Reports and checksums can be lost silently. Accounting is unaffected (ledger is separate), but the brief forbids suppressed failures. | Fail the job on a failed report commit, as DWIE's own workflows now do. |
| 5 | The legacy downloader stops "just after" its cap (hence 97 %) | An overrun beyond the reservation now triggers the ledger halt. | Keep the 97 % margin; the halt is the backstop. |

DWIE's own workflows pass the same checker. In Phase 4 one DWIE issue of type 4 was fixed: `dwie-archive.yml` no longer suppresses a failed batch-report commit.
