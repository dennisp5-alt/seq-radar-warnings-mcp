# Stream G: historical and prospective forecast verification audit

AR2 corrections, section 9. Prepared 28 Dec 2026.

**Scope**
- This is an audit and proposal only.
- No data was downloaded for it.
- No production database was queried.
- The sealed DWIE hold-out (from 11 Dec 2026) was not opened. Its outcomes were not examined, and its files were not read beyond their manifest.
- P1 resources were not used.
- Production forecasting logic is unchanged.

**Facts and sources**
- Facts about third-party sources were checked against their own documentation on 27–28 Dec 2026, linked at the end.
- Anything marked **to verify** was not confirmed.

## G1. Inventory of existing evidence

| Evidence | Where | Coverage | Usable for | Limits |
|---|---|---|---|---|
| **DWIE model archive** | GitHub release assets of this repository. Manifest `docs/dwie/archive/manifest.json` (dwie/phase7b); checksums in `SHA256SUMS.txt` | 136 manifest entries from 14 Nov 2026: ECMWF IFS 0.25° part A (76 runs), part B (42 runs, all issuances and night steps), GFS part C (14 runs, selected by a pre-registered forecast-only rule), R refresh runs (2 ECMWF, 2 GFS). Plus the 127 original Phase 0 runs (`val_*.nc`) | Retrospective replay with real issuance times. Diagnostics are MetPy-validated (`docs/synoptic/metpy-comparison.json`) | Days from 11 Dec are the **sealed hold-out**: unusable without Phase 7C authorisation. The 15 Nov – 10 Dec exploratory set (26 days) is already examined, so it serves development only, never evaluation |
| **Pre-registered protocol** | `docs/dwie/validation-protocol.md`, `phase7/PROTOCOL-SUPPLEMENT-1.md`, `phase7/FREEZE.json` (frozen) | Hypotheses H1–H10, fixed definitions, event classes, missing-data rules | The method and outcome rules for any replay | Thresholds are frozen; they must not be re-optimised on any evaluation set |
| **P1 prospective programme** | `docs/dwie/targets/tgt-p1-*`, `docs/dwie/p1/LOG.md` | Frozen investigations issued 25, 26 and 27 Dec (target days 26–31 Dec); 28 Dec target saved | Genuine prospective tests: frozen before outcomes, with no BOM forecast before the freeze | 3 issue days so far; target days are not yet verified |
| **Christmas case** | `docs/dwie/christmas/` | Investigations v1–v5 (frozen), BOM comparisons v4–v5, checkpoint record | One prospective case study | A single case, and a 22 Dec checkpoint was skipped by the budget guard |
| **Production verification archive** | Worker D1 tables (`archive.js`, `history.js`, `afternoon.js`, `point-verify.js`, `outcome-v2.js`) | `forecast_points` (ECMWF/GFS/ICON hourly temperature, gust and rain at station points, with run, **availability**, issue and valid times and lead); `run_availability`; `obs_records` (17 BOM stations, quality flags); `station_days`; `verified_daily` (models from the Open-Meteo Single Runs API vs BOM); `hazard_outcomes` and `hazard_outcomes_v2` (warned and observed kept apart); `verification_days`; `point_verification`; `engine_runs`, `engine_hours`, `engine_verification`; `assessment_blocks`; `bom_forecasts`; `local_reports` | The richest existing source for temperature, rain and gust verification. Observations are archived because BOM keeps only about 72 h online | **Row counts were not read**: the audit did not query production. Coverage per station and day is an open item (see the owner decisions at the end) |
| **Case studies** | `cases/2026-11-16`, `2026-11-25-26`, `2026-12-07-08`, `2026-12-09` (Toowoomba); `docs/CASE_2026-11-16_TOOWOOMBA.md`; `docs/CASE_2026-11-21_STORM_REPORTING.md`; BOM station fixtures under `test/fixtures/cases/` | Five events, including storm-reporting and replay cases | Challenge-library candidates | All fall in the exploratory period (development only) |
| **Mooloolah Valley rain-gauge study** | `gauges.js` (PR #55, merged 22 Dec) | Four flood-warning gauges kept separate, prospective from 22 Dec, 4 weeks | Representativeness of Sunshine Coast Airport and Nambour rain for the hinterland | The record started 22 Dec, so about 6 days by now; the study ends about 19 Jan |
| **Failed-initiation cases** | Exploratory analysis behind H2, H3 and H6 | Within the exploratory 26 days | Hypothesis generation only | Not usable as evaluation evidence |
| **Investigation captures** | `android-app/investigation/src/test/resources/captures/` | 26–27 Dec, Toowoomba and Mooloolah, all feeds | Export fixtures | Snapshots only, not a verification dataset |
| **Storm-map replay recording** | `test/fixtures/stormmap-replay/` (PR #66) | One complete build, 27 Dec 09:26Z | Engineering replay | Not scientific evidence |

**Usable now for independent evaluation, without new acquisition or unsealing:**
1. The production archive's post-registration days that are not part of the DWIE hold-out definition. **To verify:** whether the hold-out definition covers production verification tables. The protocol seals DWIE outcomes from 11 Dec, so production outcome tables for the same days must be treated as sealed for DWIE purposes.
2. P1 targets, once their target days pass.

The honest position is therefore **no unsealed independent evaluation set yet**. The pilot below is designed with that in mind.

## G2. Historical forecast archives

| Source | What it preserves | Coverage | Fit |
|---|---|---|---|
| **Open-Meteo Single Runs API** (`single-runs-api.open-meteo.com/v1/forecast`, `run=` parameter) | The complete forecast of one run, selected by initialisation time. The original run structure is preserved | ECMWF IFS HRES 9 km from March 2024. **All other models from 2 April 2026**, which covers this app's ECMWF IFS 0.25°, GFS, ICON and UKMO | **Best fit.** Real issued runs, the same variables as the live API, so the Worker's own methods can be replayed. **Caveat:** `run=` is the initialisation time, not when the output became available, so a replay must add each model's real availability delay. Production's `run_availability` table records observed delays |
| **Open-Meteo Previous Runs API** | Continuous series at fixed lead offsets of 1–7 days | From January 2024 | Lead-time-stratified skill for single variables only. It stitches runs and does not give the run of each value, so it cannot reproduce an investigation as issued |
| **Open-Meteo Historical Forecast API** | Runs stitched into a continuous series | 2021/2022 onwards, by model | **Not suitable** for replaying issued forecasts: stitching discards the issuance structure |
| **Original model archives** (ECMWF open data, NOAA GFS) | Raw GRIB, real issuance | ECMWF open data is held for a limited retention (the DWIE archive confirms retention back to about 11 Dec at the time of archiving). GFS is on NOAA open data (**to verify** the exact retention) | Already used by the DWIE archive. Bulk use needs resource approval |
| **Reanalysis** (ERA5, BARRA) | Analyses, not forecasts | Long | **Never a substitute** for issued forecasts. At most a separate reference |

**Compatibility with the investigation method:**
- Single Runs returns the same Open-Meteo variables the Worker uses, so CAPE, CIN, shear, lapse rate, freezing level and the other investigation parameters can be recomputed with the frozen code.
- Single Runs has the same temporal-provenance limits as the live API: hourly interpolation for coarser models, and elevation taken from Open-Meteo's 90 m DEM. These must be carried into any replay, exactly as in the hourly-evidence work (PR #64).

## G3. Independent observation evidence

| Source | Strength | Classification use |
|---|---|---|
| BOM AWS observations (archived in `obs_records`) | Measured, with quality flags. Coverage gaps are known per half-hour | Confirmed event (a station signature under protocol §4) or confirmed non-event (the quiet rule: ≥90% half-hour coverage). Otherwise uncertain |
| Rain gauges: the four Mooloolah flood-warning gauges (study) and Queensland Water Monitoring (**to verify** terms) | Measured rain at sub-daily resolution | Local heavy rain; the representativeness study |
| River observations (flood-warning network) | Measured | Flash flooding, as a supporting signal only |
| BOM Severe Storms Archive | Reports of hail, wind, rain, tornado and lightning, queryable by date and area, downloadable as CSV | Confirmed events. **Never** confirmed non-events: reporting depends on population density and staff availability |
| BOM thunderstorm confirmation reports | Area confirmations from lightning and wind; Queensland lists maximum gusts above 55 km/h at continuous-wind sites | Confirmed storm occurrence in an area. Hail is not covered, and the network can miss localised gusts |
| Australian radar archive (AURA, released for research and education via NCI) | 20 years of operational radar | Storm occurrence, timing and displacement. Access method and terms: **to verify** before use |
| Lightning archives | Commercial or with restricted terms | Not assumed available |
| Official warnings | Forecasts | **Never** outcome evidence (protocol §4) |

**Classification rule (unchanged from the protocol):** confirmed event, confirmed non-event (only under the coverage rule), or insufficient observation coverage. The absence of a report is never a non-event.

## G4. Proposed historical challenge library

**Separation.** Challenge cases are kept apart from any representative sample. They are chosen *because* they are hard, so they must never feed skill or false-alarm estimates.

| Category | Candidate sources | Status |
|---|---|---|
| Severe thunderstorm outbreaks (Downs, SEQ) | Severe Storms Archive (Apr–Dec 2026, matching Single Runs coverage); existing case files | To be listed from the archive CSV (one GET per query; not yet run) |
| Failed initiation and strong capping | DWIE exploratory failures (development only); new cases from the archive's quiet days with high forecast CAPE | Needs forecast-only preselection (CAPE ≥ 1000 J/kg), as in the archive C rule, decided before the outcome is examined |
| Large hail; damaging winds | Severe Storms Archive hail and wind reports; thunderstorm confirmations | As above |
| Localised heavy rain; flash flooding | Gauges and the rain archive; flood-warning river data | As above |
| Coastal convergence; tropical moisture; complex troughs | Synoptic classification from archived analyses (DWIE `features.py`) | Needs a fixed, pre-registered synoptic definition |
| Ordinary weather and non-events | **Representative sample**, drawn at random by date | Separate from challenge cases |

## G5. Scientific replay protocol (proposed)

1. **Freeze first.** The method version is fixed before any replay: code commit, thresholds and parameter definitions. Everything is recorded in a manifest with hashes, as `phase7/FREEZE.json` does.
2. **Information cutoff.** For each historical issue time T, use only runs with initialisation + availability delay ≤ T. Delays come from `run_availability` medians per model, with a conservative upper quantile. Observations are used only if timestamped ≤ T.
3. **No future leakage.** Outcomes are fetched and scored by a separate step that runs only after all forecasts for the set are frozen. The forecast step has no access path to outcome tables. Re-runs after outcomes are seen are labelled as development.
4. **Unknowns preserved.** Missing runs and variables stay missing. Nothing is imputed. Interpolated hours are flagged and not counted as independent.
5. **Independent outcome verification.** Classes follow protocol §4 (station signatures, reports with confidence, radar when available), applied by a script frozen before scoring.
6. **Failures recorded.** Every case gets a result line, including errors and "uncertain".
7. **Labelling.** Retrospective replay results are always labelled retrospective. Only P1-style frozen-before-outcome runs count as prospective.

## G6. Verification measures (proposed)

| Quantity | Measure | Benchmark | Uncertainty and dependence |
|---|---|---|---|
| Temperature, dew point | MAE, bias, RMSE by lead | Persistence (same hour yesterday), climatology for the day of year, and raw model | Block bootstrap by day (whole days resampled) |
| Rain amount | MAE on 9 am rain days; quantile errors for heavy rain | Climatology, persistence | Day blocks; heavy rain is rare, so intervals will be wide |
| Rain occurrence | Hit rate, false-alarm ratio, Peirce skill score, frequency bias | Climatological frequency | Wilson intervals; day blocks |
| Thunderstorm initiation (area, day) | POD, FAR, CSI, Peirce, frequency bias against confirmed events and non-events; "uncertain" excluded and counted | Climatological storm-day frequency, persistence | **One outbreak = one event** (protocol: an event spanning midnight counts once); neighbouring areas on the same day are one cluster; cluster bootstrap |
| Timing | Peak-period error in hours (forecast block vs observed onset) | Climatological diurnal peak | Per event |
| Displacement | Distance between the forecast favoured area and the observed storm area (radar, when available) | Random placement within the region | Per event |
| Severe hazard detection | POD and FAR per hazard against archive reports and station signatures | — | Event clustering as above; small counts reported exactly, with intervals |
| Confidence and calibration | Reliability diagrams and Brier score, **only where real probabilities exist** | Climatology | The app's classes are not probabilities and are not scored this way |

Every score reports n, the excluded "uncertain" count and the coverage. A score with too few independent events reads "insufficient evidence", consistent with `docs/VERIFICATION.md`.

## G7. Accelerated pilot (proposal; not started)

**Purpose:** demonstrate the replay pipeline end to end on a small, honest sample, before any larger replay.

| Item | Proposal |
|---|---|
| Dataset | Single Runs API, Toowoomba, 2 Apr – 30 Nov 2026 (before the DWIE exploratory and hold-out periods; no overlap with sealed data). The app's four models; 00Z and 12Z runs only |
| Development and evaluation split | Apr–Jul: development (pipeline checks only). Aug–Nov: evaluation, frozen after development |
| Case selection | Representative: every 3rd day by date (no outcome look-up). Challenge: up to 10 Severe Storms Archive cases, kept separate |
| Independent events available | Unknown until the archive CSV is read: one or two GETs per region, which needs approval as acquisition. Expected to be small (tens of storm days at most) |
| Methodology | G5 and G6, with the frozen Worker methods (commit recorded) |
| Requests and cost | About 81 representative days × 2 runs × 4 models ≈ 650 Single Runs requests, plus about 80 for challenge cases. At an assumed 2–4 weighted calls each (48 h, about 35 variables; **to verify** against Open-Meteo's weighting), that is about 1,500–3,000 weighted calls, spread over at least 3 days to stay well below the 10,000/day free limit and production's own use (7-day production baseline: 2,500–7,500 weighted a day). No paid data |
| Compute | Negligible (the Worker's methods run in milliseconds per run) |
| Resource limits | ≤1,000 weighted calls a day; stop if production use passes 6,500 that day (the existing guard). Fail closed on any HTTP 429 burst |
| Expected limitations | Temperature and dew point verification are sound. Storm-day counts are small, so storm scores will mostly read "insufficient evidence". Station gaps make many days uncertain. Interpolated hours (ECMWF) reduce independent samples |
| Success criteria | The pipeline reproduces frozen forecasts exactly from stored inputs (hash match); there is zero leakage (an audit of access paths); temperature MAE and bias come with intervals against persistence; every case has a result line |
| Stopping criteria | Any leakage finding; availability delays that cannot be established for a model; or an API weighting much above the estimate (stop at 2× the estimate) |

Separate approvals are needed: (a) the Single Runs acquisition at the stated limits, (b) the archive CSV queries, and (c) any use of production D1 rows for outcomes.

## Potential time savings
- Single Runs replaces months of waiting for prospective evidence on temperature, dew point and rain: about 8 months of issued runs are available now.
- Production's existing `obs_records` and `run_availability` remove the need to rebuild an observation archive or to estimate availability delays.
- The frozen protocol, MetPy-validated diagnostics and the FREEZE manifest pattern can be reused as they are.

## Owner decisions needed
1. Approve, or not, the G7 pilot acquisition (Single Runs, ≤1,000 weighted a day, about 3,000 in total).
2. Approve, or not, reading the BOM Severe Storms Archive CSV for the pilot regions (a few GETs).
3. Approve, or not, read-only row counts (coverage per station and day) from production D1 verification tables, to complete the G1 inventory.
4. Confirm that production outcome tables for 11 Dec onwards are treated as sealed for DWIE purposes.

## Sources
- [Open-Meteo Single Runs API](https://open-meteo.com/en/docs/single-runs-api)
- [Open-Meteo Previous Runs API](https://open-meteo.com/en/docs/previous-runs-api)
- [Open-Meteo Historical Forecast API](https://open-meteo.com/en/docs/historical-forecast-api)
- [Open-Meteo model updates (run initialisation and availability times)](https://open-meteo.com/en/docs/model-updates)
- [BOM Severe Storms Archive](https://www.bom.gov.au/australia/stormarchive/storm.php)
- [BOM: About the Severe Storms Archive](https://www.bom.gov.au/australia/stormarchive/about.shtml)
- [BOM thunderstorm confirmation reports](https://www.bom.gov.au/climate/storms/overview.shtml)
- [Australian Operational Weather Radar Dataset announcement (CLEX)](https://climateextremes.org.au/new-dataset-reveals-key-to-townsville-flood-disaster)
