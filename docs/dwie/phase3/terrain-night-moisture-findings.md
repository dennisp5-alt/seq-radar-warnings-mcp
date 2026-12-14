# Phase 3 — terrain method, night inversions and GFS moisture (exploratory)

Development days only (15 Nov – 10 Dec 23:00 AEST). The hold-out from 12 Dec is sealed; 11 Dec is excluded (leakage incident). Statistics only; the observations stay private. Numbers: `terrain-night-moisture-exploratory.json`; code: `tools/dwie/analyse_phase3.py`.

## 1. Terrain method frozen: `terrain-day-1`

`dwie/terrain.js`, SHA-256 `55c64aa3bf2e6bf030df5ddded35165af1c39637dfaba969244126f0e783ea5f`, frozen 14 Dec 2026 10:30 UTC.

- 2 m temperature only, 10:00–16:59 AEST only, 6.5 K/km (standard atmosphere), |Δz| ≤ 600 m.
- No night adjustment, no dew-point adjustment, no universal correction.
- The constants are physical defaults, not fitted. The development-day check below is **in-sample** (the same days informed the daytime-only choice in Phase 2); the only fair test is the hold-out in Phase 7.

| Daytime 2 m T | Raw bias / MAE | terrain-day-1 bias / MAE |
| --- | --- | --- |
| ECMWF, Toowoomba | +1.52 / 1.98 | +0.47 / 1.31 |
| ECMWF, Downs stations | −0.05 / 1.43 | −0.13 / 1.17 |
| ECMWF, lowland and coast | −0.71 / 1.20 | −0.42 / 1.10 |
| GFS, Toowoomba | +2.96 / 3.15 | +1.78 / 2.20 |
| GFS, lowland and coast | −0.37 / 1.39 | +0.03 / 1.35 |

## 2. Night inversions: Toowoomba (641 m) vs Gatton (89 m)

At 1 am and 4 am AEST (52 steps), a well-mixed atmosphere would give Toowoomba − Gatton ≈ −3.6 °C. Observed median −2.5 °C (10th–90th pct −3.8 to −0.8). **20 of 52 steps were weak or isothermal (−2 to +1 °C)**, with calm winds at Gatton (median 0 km/h vs 4 km/h on mixed nights): the Lockyer Valley pools cold air. No step had Toowoomba ≥ 1 °C warmer than Gatton in this period.

ECMWF night 2 m T error by observed inversion class:

| | Mixed nights (32) | Weak/isothermal (20) |
| --- | --- | --- |
| Toowoomba raw | +0.23 | −0.10 |
| Toowoomba with 6.5 K/km | −0.88 | **−1.22** |
| Gatton raw | −1.28 | −0.43 |
| Gatton with 6.5 K/km | −0.72 | +0.12 |

A lapse-rate correction makes Toowoomba worse at night in both classes. This confirms the daytime-only rule. Gatton's raw cold bias at night (model terrain ~175 m vs 89 m) is real but its sign depends on the inversion; a night method would need an inversion predictor (calm, clear, dry) and is **not** proposed. GFS has too few night steps here (archive sampling) to say anything.

## 3. GFS 2 m dew-point bias (daytime 10 am – 4 pm, 2,204 matched points)

Overall about −2.2 °C (too dry). Strata:

| Stratum | Bias °C |
| --- | --- |
| Lead 0–11 h / 12–23 h / 24 h+ | −2.49 / −2.11 / −2.41 |
| Init 12 / 18 / 00 UTC | −2.13 / −2.26 / −2.41 |
| Model 850 hPa wind < 20 / 20–40 / ≥ 40 km/h | **−2.64** / −1.63 / −0.70 |
| Model 10 m wind < 10 / 10–20 / ≥ 20 km/h | −2.71 / −2.09 / −1.62 |
| Observed dew-point depression < 8 / 8–14 / ≥ 14 °C | −1.80 / −2.37 / **−2.90** |
| Model T2 too warm (> +1) / within 1 / too cool | **−3.04** / −2.19 / −1.23 |

Interpretation (exploratory): the bias is present from the first hours, so it is not drift with lead time, and it does not depend on the cycle. It is largest on light-wind, hot, deeply mixed afternoons and when GFS is also too warm: the signature of **over-deep or over-dry boundary-layer mixing** in GFS, entraining dry air from aloft. Stronger winds (mechanical mixing of a moist layer, onshore flow) reduce it. This matches the Phase 2 finding that GFS surface-based CAPE is understated on Downs afternoons.

Per the approval: no automatic correction and no weighting penalty. This is exploratory evidence only; any correction would need its own pre-registered test.

## 4. Scenario persistence between cycles (ECMWF archive)

Evening rain (4 pm – 1 am AEST) per station, classified dry/light/wet/heavy, compared between cycles covering the same window. The archive's run selection leaves only one overlapping pair type (12 → 18 UTC on the previous day): **17 pairs, 71 % unchanged class, no dry↔wet flips.** Too few to generalise; the live ensemble storage (`dwie_ensemble_windows`, by cycle and retrieval) is the route to a proper persistence sample. The scenario module (`dwie/scenarios.js`, `persistence`) is ready for it.
