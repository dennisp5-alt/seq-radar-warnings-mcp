# Ensemble calibration — design only (no calibrated output is issued)

Status: design. All ensemble fractions in DWIE stay **raw member fractions, uncalibrated**; the schema (`dwie_ensemble_windows.probability_type`) refuses anything else. Calibration may be switched on only after separate approval and after the Phase 7 validation.

## What is stored now (input to any future calibration)

`dwie_ensemble_windows` (migration 0003): one row per family, model, cycle, place, accumulation window and retrieval time, with the actual window covered, lead hours at both ends, member counts, median/p10/p90/max and raw exceedance fractions at 1, 5, 10, 25, 50, 100 mm. Loader: `tools/dwie/store-ensembles.mjs`.

## Targets and observations

| Target | Observation | Window |
| --- | --- | --- |
| Rain ≥ 1, 5, 10, 25 mm | BOM station gauges (24 h to 9 am) | BOM day only, so the target matches the observing practice |
| Daily max / min temperature | BOM station max/min | Calendar day (AEST) |

Calendar-day rain cannot be calibrated against 9 am gauges; it would need sub-daily gauges (AWS 10-minute rain), which only some stations have.

## Methods (candidates, to be pre-registered before fitting)

1. **Rain exceedance:** logistic regression per threshold on the raw member fraction (and ensemble mean), separately per lead bucket (0–3, 4–7, 8–15 days) and per place group (Downs, lowland/coast). Simple, few parameters, suits small samples.
2. **Rain amounts:** censored, shifted gamma EMOS (Scheuerer & Hamill) once ≥ 2 seasons exist.
3. **Temperature:** non-homogeneous Gaussian regression (EMOS) on ensemble mean and spread, per place and lead bucket.
4. **Multi-model:** calibrate each family separately first. Any combination weights wait for the Phase 7 independent comparison (no operational weighting now).

## Sample size and splitting

- Minimum before fitting: one full warm season (Nov–Mar) with ≥ 100 matched cases per lead bucket and place group; heavy-rain thresholds (≥ 25 mm) will stay unfittable for several seasons and must say so.
- Fitting uses blocked cross-validation by week (no same-week leakage). The sealed hold-out (from 12 Dec 2026) is never used for fitting or selection.

## Verification

Brier score and its reliability/resolution parts, reliability diagrams with consistency bars, CRPS for amounts and temperature, sharpness, all against the raw-fraction baseline and climatology. A calibrated product is accepted only if it beats the raw fractions out of sample, by a margin set before fitting.

## Labelling if ever approved

Every calibrated value names the method, training period, sample size and lead bucket, sits beside the raw fraction, and carries "calibrated, experimental".
