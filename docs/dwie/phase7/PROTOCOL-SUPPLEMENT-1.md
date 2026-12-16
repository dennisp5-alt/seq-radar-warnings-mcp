# DWIE validation protocol — Supplement 1 (Phase 7A, PROPOSED)

Status: **proposed, not frozen.** Written 17 Dec 2026 before any hold-out outcome has been examined. It extends, and never replaces, the pre-registered protocol (`docs/dwie/validation-protocol.md`, registered at commit f35789e, amendment 1 at 39091ee). Where the two differ, the original protocol governs. Every item marked **[P]** is a proposed addition that needs owner approval. When approved, this file's SHA-256 is recorded in `docs/dwie/phase7/FREEZE.json`, and from then on it changes only through dated amendments. Machine-readable matrices: `supplement-1.json`.

## S1. What the original protocol already fixes (unchanged)

- Data sets: exploratory 15 Nov – 10 Dec; 11 Dec exposed (amendment 1) and kept out of the hold-out; hold-out 1 from 12 Dec AEST.
- Hypotheses H1–H10, definitions, regions, time windows, the event classes, missing-data rules, the ablation design, metrics (AUC with 2,000 day-bootstrap resamples, hit rate, FAR, CSI, bias, MAE), the minimum sample (10 events and 10 non-events) and the leakage controls.
- The thresholds in `dwie/investigation.js`, `tools/synoptic/parcels.mjs` and `candidate/v2/profile.js` at the registration commit. These three files are byte-identical at the Phase 7A commit (checked 17 Dec).

## S2. Candidates and baselines [P]

Manifests are in `docs/dwie/phase7/candidates/`, one per candidate. Each lists its source closure with SHA-256, parameters, inputs, missing-data rules, outputs and limits, generated at commit 9c94cb0 on a clean tree. Any change to a listed file makes a new candidate version. A candidate changed after the hold-out is opened is evaluated only on later, unseen evidence.

| ID | Role |
| --- | --- |
| C-PROD-SEVERE | pre-registered baseline (protocol §6) |
| C-SHADOW-0.1.0 | baseline for point variables |
| C-CAND-SEVERE-V1, C-CAND-SEVERE-V2, C-CAND-INIT-V3 | existing candidate engines |
| C-DWIE-HYP-1 | H1–H10 as registered |
| C-DWIE-PARCEL-BLML-1, C-DWIE-MDEPTH-1, C-DWIE-TERRAIN-DAY-1, C-DWIE-OBSADJ-SFC-1 | frozen Phase 4 methods |
| C-DWIE-TARGET-POINT-1 | target investigation point outputs (prospective only) |

Individual raw models (ECMWF IFS, GFS) are baselines at matched issue times. Official BOM forecasts are compared only through the separate comparison layer, never as inputs.

## S3. Evaluation windows [P]

| Window | Days (AEST) | Basis |
| --- | --- | --- |
| E1 historical hold-out | 12–24 Dec 2026 | archived ECMWF (all issuances to 18 UTC 23 Dec) and GFS 7 am runs (15, 17, 19, 21, 23 Dec), once the approved final archive batch completes |
| P1 prospective | from 25 Dec 2026, open-ended | forecasts frozen before the weather, recorded per S9 |

Archive coverage does not make a sample sufficient. If E1 has fewer than 10 events and 10 non-events for an endpoint, results for that endpoint are descriptive only (protocol §7), and the endpoint continues in P1. The window is fixed now and is not moved after outcomes are seen.

## S4. Issuance, availability and leakage [P, refining protocol §8]

- **Issuance rules:**
  - diagnostic hypotheses use the ECMWF 7 am issuance (12 UTC run, day before), as registered;
  - point endpoints use the 06:00 and 18:00 AEST issuances (the shadow engine's cadence);
  - lead categories are 0–24 h, 24–72 h, 3–7 d and 7–15 d.
- **Availability:** a run counts only if its measured publication time (Last-Modified), or the documented delay where that is missing, is at or before the issue time (`checkAvailability`). Records failing this are excluded and counted, never repaired.
- **Time fields:** initialisation, availability, issue, valid, observation, observation publication and verification times are stored separately.
- **Replays:** a candidate run retrospectively on archived inputs is labelled "archived-input replay", never an operational historical forecast. No historical issue time is ever invented.
- **Cleaning:** duplicates are removed by candidate, issue, valid time, location and variable (the first is kept, the rest counted).
- **Time zones:** day boundaries are AEST (UTC+10, no daylight saving). An event starting before midnight belongs to its start day (protocol §3).

## S5. Independent events [P]

- **Unit:** the primary unit is the independent event. Records are grouped by region (protocol §3 regions), regime and time, chaining starts within 6 h (`groupEvents`).
- **What counts once:** stations hit by one system count once, hourly records within one storm count once, model cycles forecasting one event count once, and related model-family members (AI with their parent) count as one family.
- **Event classes:** quiet, failed initiation, displaced, local storm, widespread convection, severe hail, damaging wind, heavy rain, elevated night convection, tropical development, non-developing tropical low. The first five follow protocol §4 and amendment 1. The others need evidence of the same strength (station signature or a medium- or high-confidence report). Warnings are never evidence, and a missing report is never evidence of absence.
- **Reporting:** raw record counts and independent event counts are reported side by side.

## S6. Metrics [P where not in the protocol]

Implementation: `dwie/evaluate.js` (eval-1), tested on synthetic records with known answers.

- **Point variables** (temperature, dew point, pressure, wind speed):
  - ME/bias, MAE, RMSE, median absolute error, 10th/90th error quantiles and coverage;
  - stratified by location, lead, time of day, regime, model family, terrain (Downs vs lowland) and coast vs inland.
- **Wind direction:** circular differences in (−180°, 180°], circular mean and MAE, and vector RMSE. Calm or variable reports are missing.
- **Rainfall:**
  - **Windows:** 9 am BOM day, AEST calendar day, custom storm windows and multi-day totals. Only equivalent or same-length windows shifted within a pre-specified tolerance (0 h unless approved) are compared.
  - **Scores:** bias, MAE, RMSE, wet day at 0.2 mm, exceedance at 1, 5, 10, 25 and 50 mm, heavy-rain detection and timing. Displacement is reported separately, never folded into misses.
  - **Area claims:** one dry station never establishes a dry area.
- **Categorical:** hits, misses, false alarms and correct negatives, giving POD, FAR, CSI and frequency bias. Unknown or insufficient-coverage outcomes are excluded and counted.
- **Probabilistic:**
  - Brier score and Brier skill score against sample climatology;
  - Murphy reliability, resolution and uncertainty, with a 10-bin reliability diagram;
  - AUC, ensemble CRPS, rank histograms and spread–error;
  - member probabilities are computed only when at least 90 % of expected members are present.
- **Uncertainty:** block bootstrap by independent event (by day where events cannot be separated); 2,000 resamples; seed 20261214; 90 % intervals. Sample size, event count, missing proportion, geographic and lead coverage, and sensitivity to eligibility rules are reported with every result.

## S7. Calibration [P]

The development set (26 days) is far below the existing design minimum (≥ 100 matched cases per lead bucket and place group; `docs/dwie/phase3/calibration-design.md`). The pre-specified method for Phase 7 is therefore **none**: raw member probabilities are evaluated as raw. `fitCalibration` refuses non-development records and returns "insufficient" unless each bin holds ≥ 20 development cases. Any calibrated candidate is a separate, later candidate with frozen coefficients, evaluated only on unseen data.

## S8. Feature ablation [P]

- **Primary (pre-registered, protocol §6):** four hypothesis groups, scored by adding one group at a time and then removing one at a time:
  - lift (H1, H4, H5);
  - mid-level dryness (H2);
  - entrainment (H3);
  - inhibition (H6).
- **Credit rule:** AUC +0.05, no FAR increase, and a 90 % day-bootstrap interval that excludes no improvement.
- **Multiple comparisons [P]:** Holm adjustment across the four primary groups.
- **Exploratory:** the other 15 capabilities in `supplement-1.json`. They are reported as exploratory with their data feasibility and are never credited as validated.
- **What is not allowed:** no combination is chosen after seeing the hold-out. An inconclusive ablation does not remove a capability from the project.

## S9. Prospective record [P]

Each prospective investigation records:

- ID, software commit, issue time, model cycles and input SHA-256s;
- valid period, predicted outcomes and alternatives;
- verification eligibility.

These are frozen before the weather (target-investigate already does this). No automatic retrieval or evaluation schedule is created.

## S10. Acceptance [P]

The per-candidate matrix is in `supplement-1.json`: primary metric, secondary metrics, baseline, minimum practical improvement, degradation limit, required coverage, uncertainty method and safety failure conditions. The pre-registered AUC rule is used wherever it applies.

Outcome classes:

- demonstrated improvement;
- promising but insufficient evidence;
- no demonstrated improvement;
- demonstrated degradation;
- unable to evaluate;
- scientifically useful but not a predictive improvement.

No winner is forced, and a better production result is a valid finding.

## S11. Tropical (unchanged assignments)

Seasons 2021–22 and 2022–23 are for development; 2023–24 and 2024–25 are for evaluation. Only original forecast products count for skill. Reanalysis may support physical study only. The programme stays blocked until an approved original-forecast source exists.

## S12. Hold-out access (Phase 7C only)

Protected outcomes open only through `dwie/outcomes.js`. That needs the `holdout_opening` switch, turned on by a reviewed commit after the owner's separate authorisation. The authorisation record names who authorised it, when, the dataset, the candidate IDs, the evaluator, and the protocol and supplement SHA-256s. Access is read-only and logged. The interface, API, export and MCP code cannot reach it (tested). Outputs are preserved exactly, and candidates are not changed after results are seen.
