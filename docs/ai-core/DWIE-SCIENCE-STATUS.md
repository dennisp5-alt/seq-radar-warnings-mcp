# SEQ Weather: DWIE scientific status and architecture review (27 Dec 2026)

This is a read-only review of branch `dwie/phase7b` at commit a5f2f07, plus production `main` at e208d33. Nothing was changed, merged, deployed or published. No hold-out or protected-date outcome was read.

The checks I ran were all read-only:
- frozen-file hash verification;
- the DWIE and candidate test suites, run locally.

**Correction to my earlier plan.** Section 9 of the next-phase plan proposed a new deterministic interpretation layer. That proposal is **withdrawn**. Most of it already exists in DWIE and the candidate engines, and is reviewed here. Any AI integration should reuse that work, not rebuild it.

---

## 1. Scientific capabilities implemented

| Area | Where | What it does |
|---|---|---|
| Parcel calculations (SB, 100 hPa ML, MU; CAPE, CIN, LCL, LFC, EL; virtual-temperature correction; terrain-aware surface; below-ground levels removed) | `candidate/parcel.js`, `candidate/v2/profile.js` (production `main`, shadow) | The core thermodynamics library |
| Inhibition, capping and initiation diagnostics (CIN weighed against CAPE and lift, not a universal CIN threshold) | `candidate/v3/initiation.js` | Separates "is there energy" from "can parcels release it" |
| Profile diagnostics with availability bookkeeping (wet-bulb, Bunkers and Corfidi storm motion, lapse rates, AGL and MSL heights, observation-adjusted profiles) | `dwie/diagnostics.js` | Wraps the validated library unchanged; reports anything unavailable with a reason, never invents it |
| Boundary-layer mixed-layer parcel and SB dew-point envelope (**blml-1**, frozen) | `dwie/parcelx.js` | BL depth from θv; Td ±1 °C sensitivity envelope (sensitivity, not probability) |
| Moisture depth (**mdepth-1**, frozen) | `dwie/moisture.js` | Mixing-ratio-based moist-layer depth |
| Daytime terrain temperature adjustment (**terrain-day-1**, frozen) | `dwie/terrain.js` | 2 m temperature only, 10:00–16:59, 6.5 K/km, at most 600 m height difference |
| Scenario investigation | `dwie/investigation.js` (dwie-0.1-phase1) | Evidence for, against and missing across four scenarios: development, organised, displaced, suppressed. No probabilities |
| Ingredient assessment with correlation groups | `dwie/assessment.js` | Correlated items count once. Initiation needs every necessary ingredient. A decisive contradiction is not outweighed by counting supports. Initiation, organisation, severity, displacement and suppression are assessed separately |
| Regional convection ingredients | `dwie/convection.js` | Supporting, limiting and unknown factors; explicitly "not a CAPE predictor" |
| Model disagreement | `dwie/disagreement.js` | Before calling a difference a genuine disagreement, checks mundane causes: cycle, time resolution or interpolated step, a missing field, terrain, shared ancestry |
| Qualitative confidence by dimension | `dwie/confidence.js`, `leadtime.js` | 16 dimensions, 5 levels, no percentages; lead-time limits on which claims are allowed |
| Deterministic narrative (**narr-1**) | `dwie/narrative.js` | Ten fixed parts filled from recorded evidence or marked missing |
| External and AI claim assessment | `dwie/claims.js` | Records outside claims, including the source class "AI-generated forecast", and grades them on a 7-level support scale, against frozen investigations only |
| Climate drivers as context | `dwie/drivers.js` | MJO, ENSO, SOI, IOD as context, never a local forecast |
| Ensembles, evolution, joint diagnostics (M5, proposed), profile plan (M6, proposed), offshore and tropical | various | Supporting research tooling |
| Evaluation toolkit (**eval-1**) | `dwie/evaluate.js`, `prospective.js`, `outcomes.js` | AUC with day bootstrap, contingency scores, time-integrity checks, cohort assignment. Tested on synthetic records only |
| Production severe engine (C-PROD-SEVERE) | `severe-core.js`, `severe.js` | The four app classes; ingredient classes, never probabilities, never overriding BOM |
| Independent shadow engine (C-SHADOW-0.1.0) | `engine-core.js`, `engine-skill.js` | Robust median of 4 models, verification and skill reporting rules |
| Stage 3C hail and storm diagnostics (shadow) | `storm-diagnostics.js` | Calculated, approximate or unavailable, labelled per value |

## 2. Numerically verified

"Verified" here means the **calculation is correct**. It does not mean the forecast is skilful (protocol §9).

**Candidate parcel library against MetPy 1.7**
- Algorithm agreement on the identical grid: within 4% or 25 J/kg (v1) and within 5% or 30 J/kg (v2). The profiles were six observed US radiosonde soundings plus the Weisman–Klemp analytic sounding at sea level and 690 m.
- There is also a corrected comparison on archived ECMWF (12 levels) and GFS (21 levels) model profiles (`tools/synoptic/metpy_compare.py`).
- Sampling error from model-like levels is documented, for example MU CAPE −18% on one sounding.
- Limit: no Australian radiosonde was reachable, so all observed references are US soundings.

**Frozen DWIE methods**
- **blml-1:** a test proves its fixed 100 hPa layer reproduces the library.
- **mdepth-1 and terrain-day-1:** unit-tested, and frozen with SHA-256 hashes before any Phase 7 use.
- **terrain-day-1** also reduced development-period temperature bias. For example, GFS at Toowoomba went from +2.96 to +1.78 °C, but that is in-sample and explicitly not validation.

**Not found in this review:** MetPy or other reference comparisons for the shear, Bunkers/Corfidi storm-motion, lapse-rate or wet-bulb diagnostics. They are implemented and unit-tested, but I found no independent numerical reference for them.

**Test run today** (local, `dwie/phase7b`): 227 DWIE and candidate tests, 222 passing. The 5 failures are stale test expectations, not data problems:
- Three tests expect Christmas versions v1–v4 only, but v5 was legitimately appended on 24 Dec. The v1–v5 file hashes themselves all pass.
- One isolation test compares against a `main` that has since moved on (PR #55 and later).
- These need a small test-maintenance fix (no data or method change), which I'll make only with your approval.

**Frozen research integrity, confirmed today:**
- the protocol, Supplement 1, the matrices, the candidate catalogue, Amendment A and the A2 disclosure all match the hashes in `FREEZE.json`;
- the P1 investigations for 25 and 26 Dec match their `FROZEN.json` hashes;
- both P1 days show no BOM data or external claims read before the freeze.

## 3. Experimental or exploratory

Every DWIE rule is labelled exploratory until Phase 7 validates it. This includes:
- the scenario rule thresholds, for example "MLCAPE ≥ 1000 supports development", "shear ≥ 10 m/s supports organisation", "RH500 < 20% contradicts", "entraining CAPE ≥ 300 supports";
- hypotheses H1–H10;
- the correlation-group assessment;
- convection screening values;
- confidence levels.

Prepared but not authorised: method proposals M1–M7, the gridded pilot, profiles in target investigations (PR-B), live investigations (liveflow-1) and a DWIE Worker.

The candidate severe engines v1/v2 and initiation v3 run in shadow only.

## 4. Demonstrated forecast skill

**None has been demonstrated under the registered protocol.**
- The hold-out (from 12 Dec) is sealed, and Phase 7C, which would open it, is not authorised.
- E1 (12–24 Dec) cannot reach the minimum of 10 events and 10 non-events for most endpoints, so it will be descriptive only.
- P1 has 2 completed days.
- The candidate backtest is below the minimum sample size for any skill claim.

**Production severe engine, for context only.** A two-season backtest (364 days, airport thunderstorm reports) gave CSI 0.38 at "≥ Elevated" (POD 40%, FAR 10%). But it used near-analysis model data, so it is an upper bound on same-day environment reading, not a day-ahead forecast, and it is not a registered skill result.

The independent shadow engine has its own Stage 3 skill rules. I did not query its records, to stay clear of protected dates.

## 5. Production engine vs DWIE

| | Production SEQ Weather | DWIE research engine |
|---|---|---|
| Code | `main`: severe engine (C-PROD-SEVERE), shadow independent engine (C-SHADOW-0.1.0), shadow candidate engines (`candidate/`) | Branch `dwie/phase7b` only (150 commits not on `main`); the `dwie/` directory is not in production |
| Runs | Cloudflare Worker schedules; candidate engine on its own shadow slots | Hand-dispatched GitHub workflows (`dwie-probe`) under its own durable ledger (1,500 per day, 300 per hour, the production guard at 6,500); no schedules |
| Data | Live provider data | Frozen archives and frozen targets; production D1 read only through allowlisted named SELECT queries, with outcomes and conclusions excluded; writes only to `dwie_*` shadow tables |
| Isolation | Production never imports `dwie/` (tested) | `dwie/` reuses only the validated `candidate/` library, unchanged |
| Output | App classes, never probabilities, never overriding BOM | Frozen investigations, the experimental app (0.4.0, separate app ID), reports |

The shared foundation is the MetPy-checked `candidate/` parcel library: production runs it in shadow, and DWIE wraps it.

## 6. Could DWIE findings go to Dennis AI Core as structured evidence?

**Yes, in principle, and they fit unusually well.** DWIE already produces what the AI prompt is trying to get E2B to work out from raw numbers:
- supporting, limiting and missing evidence;
- initiation kept separate from organisation;
- disagreement with its mundane explanations;
- confidence by dimension without percentages;
- "what would change the assessment".

`claims.js` already treats AI output as a claim source to be graded against a frozen investigation.

**Four obstacles must be resolved first:**
1. **Data mismatch.** DWIE's parcel diagnostics need pressure-level profiles. The app's `/api/severe` carries single-level provider fields such as CAPE, CIN, shear and freezing level. Production computes profiles only in the shadow candidate job, at 6 points twice a day. Even P1 targets have no profiles, because PR-B isn't approved.
2. **Rule conflicts.** DWIE's exploratory rules differ from the production app classes:
   - "MLCAPE ≥ 1000 supports" versus the CAPE classes 250/1000/2000 on provider CAPE of unstated parcel type;
   - "shear ≥ 10 m/s supports organisation" versus the elevated class at 56 km/h (15.6 m/s).
   - Giving the AI both would hand it contradictory "findings". A reconciliation decision is needed, and production classes are not to change without approval.
3. **Isolation rule.** Production must never import `dwie/`, and that is tested. Reuse therefore needs one of:
   - a separate DWIE service, which is not authorised;
   - extracting specific frozen pure functions into a versioned shared module, which changes the isolation rule and needs your approval.
   - Re-implementing them in Kotlin would duplicate work and risk drift, so I don't recommend it.
4. **Status.** The findings are exploratory. Showing them in the production app, even as AI context, would effectively promote an experimental method, and `production_promotion` is not authorised. Any use must say "exploratory, unvalidated".

## 7. Components to reuse instead of rebuilding

| Need in the AI work | Reuse |
|---|---|
| Ingredient findings, initiation vs organisation | `assessment.js`, `investigation.js`, `convection.js`, `candidate/v3/initiation.js` |
| Thermodynamics | `candidate/` library, plus `parcelx.js` (blml-1) and `moisture.js` (mdepth-1) |
| "Model disagreement" (E2B's frequent misuse) | `disagreement.js` mundane-cause checks |
| Uncertainty and lead-time limits | `confidence.js`, `leadtime.js` |
| Five-section structure, missing vs unfavourable | `narrative.js` (narr-1) parts |
| Grading AI statements | `claims.js` (support scale), alongside the app's numeric checker (ClaimCheck) |
| Provenance labels | `soundings.js` (model profile vs observed sounding), `registry.js` (model families, AI models never counted as independent) |

**What the AI work adds that DWIE lacks:** the Core connection, prompt budgeting, and numeric and attribution checking of AI text. Those stay in the app.

## 8. Validation, compatibility testing and approvals before integration

**Numerical**
- Any adapter must reproduce the frozen investigations exactly, checked by hash: Christmas v1–v5 and the P1 targets.
- Add MetPy or reference comparisons for shear, storm motion and lapse rates before relying on them.

**Scientific**
- Independent meteorological review of the wording of each finding.
- A reconciliation of DWIE rules against the production classes.
- Explicit exploratory labels.
- No skill claims until P1/Phase 7C evaluation meets the registered rules.

**Compatibility**
- Units and parcel-type labels.
- Native step versus aligned hour.
- Mapping DWIE registry points to app areas and local/regional roles.
- Missing-data meaning.
- Method IDs and hashes carried in every finding.
- Prompt size within the 2,048-token context.

**AI**
- Host benchmark comparing raw numbers with DWIE findings, on the same cases and rubric, then one phone session.

**Approvals needed**
- Using frozen DWIE records (Christmas, P1) as AI benchmark inputs: read-only forecasts, no outcomes.
- An offline findings adapter in CI.
- The rule reconciliation.
- Any isolation-rule change.
- For any live use, `dwie_worker_deploy`, `cloudflare_provisioning` and `production_promotion`, all currently not authorised.

**Suggested order**
1. **Offline only:** adapter and benchmark on frozen records.
2. **Decide the source of live findings:** a separate DWIE Worker (isolation options 1 and 2), or a production shadow computation from candidate profiles.
3. **Consider anything beyond exploratory context** only after a registered evaluation.

## 9. P1 programme status and milestones

- **Approved:** low-cost option, 19 Dec 13:00. Deterministic forecasts daily (24 weighted), plus ensemble set 1 on Mondays and Thursdays (206). Hand-dispatched, no schedule.
- **Done:**
  - 25 Dec: 24 weighted, frozen 10:12 UTC.
  - 26 Dec: 24 weighted, frozen 10:12 UTC.
  - Both runs settled, frozen before any BOM retrieval, hashes verified today.
- **Tonight, 27 Dec at 20:05 AEST:** the deterministic run only (Sunday), on the saved target `tgt-p1-2026-12-27-0e55b251`, under the runbook checks and the 6,500 guard.
- **Next:**
  - 28 Dec is the first Monday, so deterministic plus ensemble set 1 (230, within the hourly limit);
  - the run continues daily.
- **Milestones:**
  - accumulate P1 days; missed days stay missed;
  - outcomes are classified only with the registered classes, after you authorise Phase 7C;
  - skill is scored with eval-1 only once each endpoint has at least 10 events and 10 non-events;
  - E1 is reported descriptively, with the A2 disclosure.
  - The time to reach the minimum sample can't be predicted; it depends on the storm season.
- **Your pending decisions:**
  - the E1 final archive batch (recorded as approved for 24 Dec but not run, so it needs your confirmation now);
  - the Christmas v5 BOM comparison;
  - the Holm adjustment;
  - the P1 standard or expanded options;
  - profiles (PR-B);
  - the gridded pilot.

## 10. How much testing Claude and CI can do independently

**Without you:**
- all DWIE, candidate, production and AI test suites, plus frozen-hash audits;
- MetPy reference comparisons (MetPy installs from PyPI);
- adapter-reproduction tests against frozen records;
- host AI benchmarks with and without DWIE findings;
- emulator tests;
- the daily P1 runs within the ledger, as approved.

**Needs you:**
- approvals and scientific review of finding wording;
- the rule reconciliation;
- Phase 7C authorisation;
- human judgement on outcome reports at classification time;
- phone inference runs;
- any Cloudflare provisioning or deployment.

---

**Not done in this review, and not done without your explicit approval:** scientific method changes, production integration, Core changes, deployment, publication, hold-out access, changes to registered hypotheses, tuning on protected outcomes, threshold changes, and promotion of experimental methods.
