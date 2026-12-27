# Worker PR #61 — pre-deployment review (26 Dec 2026)

**PR:** #61 (draft), branch `worker/local-model-evidence`, head e0d4c58.
**What it adds:** `local_evidence` in `/api/severe`, holding every model at the requested place (the area's centre point) at one common valid hour. It is additive.
**Status:** not merged, not deployed. Merging deploys production, so **deployment needs Dennis's explicit approval**, requested separately below.

## How it was reviewed
- **Worker test suite:** `npm test` gives 450/450 (CI run 51864899215 and the review runs).
- **Equivalence with main on identical mocked provider data:** the PR and main run on the same inputs. Everything except `local_evidence` must be identical (timing fields excluded).
  - Areas: Toowoomba, Mooloolah Valley, Brisbane, Maleny (`q:maleny`) and Ipswich (`q:ipswich`).
  - Provider situations: four models; two models down; missing CIN and freezing level; a weak day; all down.
  - Result: **25 of 25 cases identical** (review run 51870561524; `tools/review/pr61-equivalence.mjs` on branch `review/pr61-live-check`, not for merge).
- **Live run against the real providers:** five areas, on a GitHub runner, PR version (`tools/review/pr61-live-check.mjs`).
  - The review allowed 20 s provider timeouts (production uses 7 s with slow-skip).
  - Reason: an earlier attempt with production settings from a US runner had ICON and UKMO time out. That is runner latency, not the PR, but it shows the risk below.
- **Compute overhead:** 20 mocked assessments each way. main: 24.8–32.4 ms per assessment; PR: 24.2–28.2 ms. The difference is within noise.

## Checklist
| # | Item | Result |
|---|---|---|
| 1 | `evidence[]` behaviour unchanged | ✓ Identical in all 25 equivalence cases; the diff only adds one function call and one response field. |
| 2 | Hazard classes, thresholds, weights unchanged | ✓ Assessments, levels, timing, confidence and thresholds identical in all 25 cases; no code touching them changed. |
| 3 | Existing app versions stay API-compatible | ✓ The field is additive. The Android app reads JSON with `opt…` calls and ignores unknown fields. `appview` and the D1 archives (`severe_assessments`) store their own fields, so `local_evidence` is not archived. The MCP `severe` tool's text output grows by about 9 KB. |
| 4 | `local_evidence` retrieves the requested area for each supported model | ✓ Live, in all 5 areas, all 4 models reported at the centre point. In all 20 model–area pairs the grid equals the centre point's grid in `geography[0].model_grids`, 1.7–13.8 km from the place (model grid spacing). |
| 5 | Native grid coordinates, elevations and timing preserved | ✓ Grid latitude/longitude, `run_init_utc` and the valid time are kept. **Caveat:** `elevation_m` is the provider's terrain height at the requested point, identical for every model at a place (Toowoomba 598 m, Maleny 421 m, Ipswich 39 m). It is **not** each model's own orography. The app now labels it that way. |
| 6 | Common hour is deterministic and documented | ✓ The hour in the key period with output from the most models. Ties go to the higher mean organised class, then development class, then CAPE, then the earliest hour. Documented in SEVERE_METHOD.md and the code; unit-tested. |
| 7 | Missing values cannot make a false consensus | ✓ A model without output at the common hour gets `aligned: null` and a note, never filled. `models_with_output` is reported. Mocked "two models down" gives 2/2; "all down" gives no common hour and 0 models. The app ignores null entries, falls back to regional-only mode when none remain, and flags "models agree" with fewer than two local models. |
| 8 | Regional evidence stays separate | ✓ `evidence[]` (each model's maximum-support hour and point) is untouched. The app treats `evidence[]` entries at other places as regional only. |
| 9 | Latency, API usage, rate limits | ✓ No extra provider requests: the field reuses the centre-point rows already fetched (live: 10 Open-Meteo calls per area, unchanged). Compute is within noise. The response grows by about 9.3 KB (about 18% of about 50 KB). No D1 writes. |
| 10 | Rollback | ✓ Cloudflare dashboard → Workers → seq-radar-warnings-mcp → Deployments → roll back to the previous version, or `wrangler rollback`. Alternatively, `git revert -m 1 <merge>` on main redeploys without the field. The app falls back to `evidence[]` automatically. Documented in SEVERE_METHOD.md. |

## Live results (real providers, 26 Dec 2026 about 00:25 UTC, run 51870561524)
| Area | Common valid hour (AEST) | Models at the place | Grid distance from place | Where `evidence[]` put the models (unchanged) |
|---|---|---|---|---|
| Toowoomba | Mon 28 Dec 09:00 | 4/4 | 4.1–8.1 km | ECMWF Ipswich, GFS Gatton, ICON Ipswich, UKMO Ipswich (06:00) |
| Mooloolah Valley | Sun 27 Dec 18:00 | 4/4 | 2.9–6.6 km | ECMWF Mooloolah 20:00, GFS / ICON / UKMO Caboolture 18:00 |
| Maleny | Sun 27 Dec 20:00 | 4/4 | 2.1–9.9 km | ECMWF / GFS / UKMO Redcliffe, ICON Noosa Heads |
| Ipswich | Sun 27 Dec 21:00 | 4/4 | 5.5–13.8 km | all four at Coomera |
| Brisbane | Sun 27 Dec 19:00 | 4/4 | 1.7–4.5 km | ECMWF / GFS Brisbane, ICON / UKMO Caboolture |

So, with today's `evidence[]`, local model values were missing for Toowoomba, Maleny and Ipswich, and partly for Mooloolah Valley and Brisbane. With `local_evidence`, every model was at the place itself, at one hour.

Example (Toowoomba, Mon 09:00):

| Model | CAPE (J/kg) | Dew point (°C) | Deep shear (km/h) | Low-level shear (km/h) | Freezing level (m) |
|---|---|---|---|---|---|
| ECMWF | 750 | 19.7 | 48.7 | 9.8 | 4165 |
| GFS | 1020 | 19.6 | 50.9 | 5.7 | 4062 |
| ICON | 470 | 20.0 | 48.4 | 8.6 | 3952 |
| UKMO | 830 | 17.4 | 33.8 | 8.1 | 3999 |

## What it does not guarantee
- **The zero-local case is reduced, not eliminated.** A model still drops out when the provider times out or is down. In production that is the 7 s timeout and slow-skip (on the first attempt from a US runner, ICON and UKMO timed out). If every model is down there is no common hour, and the app shows "Regional context only".
- **The common hour is a comparison hour,** not a forecast of storm timing or a probability.
- **Elevation is the provider's terrain height** at the sampled point, not the model's orography.

## Request
Dennis, do you approve merging PR #61 to main, which deploys the Worker to production? Classes, thresholds, weights and archives are unchanged. Rollback as in item 10.
