# Phase 3 sensitivity studies — findings (exploratory, not validation)

Dataset dwie-p2-v1, afternoon steps (1 pm and 4 pm AEST), 15 Nov – 11 Dec, ECMWF IFS and GFS archive profiles at 7 SEQ stations: **1,862 profiles**. The hold-out (from 12 Dec AEST) is excluded: 686 rows were dropped. Parcel library unchanged; each case perturbs one input. Full numbers: `sensitivity-exploratory.json`; code: `tools/dwie/sensitivity.mjs`.

| Perturbation | Median change | 90th pct of |change| | Cases crossing 500 J/kg |
| --- | --- | --- | --- |
| Surface Td −1 °C → SB CAPE | −190 | 530 | 206 (11 %) |
| Surface Td −2 °C → SB CAPE | −253 | 1,002 | 409 (22 %) |
| Surface Td +1 °C → SB CAPE | +313 | 580 | 152 |
| Surface T ±1 °C → SB CAPE | ±120–145 | 222 | 68–86 |
| Surface Td −1 °C → **ML** CAPE | −6 | 147 | 42 |
| Mixed layer 50 vs 100 hPa | +33 | 361 | 133 |
| Mixed layer 150 vs 100 hPa | −6 | 183 | 64 |
| 7 vs 10 pressure levels → SB CAPE | 0 | 97 | 30 |
| Moisture depth (Td 925/850 −2 °C) → ML CAPE | −17 | 541 | 205 |
| Mid-level drying (Td 700–500 −5 °C) → entraining CAPE | 0 | 85 | 66 |
| Mid-level drying → undiluted SB CAPE | +13 | 36 | 4 |
| ML − SB CAPE (parcel origin) | −209 | 850 | 334 |
| MU − SB CAPE | 0 | 0 | 0 |
| Interpolated 1 pm (mean of 10 am and 4 pm) vs native | −31 | 652 | 36 of 567 |

## What it means

1. **Surface dew point dominates surface-based CAPE.** A 1 °C dew-point error (typical of models and of station-to-grid differences) moves SB CAPE by ~500 J/kg in 1 in 10 afternoons; 2 °C flips the 500 J/kg threshold in 22 % of cases. SB CAPE must not be reported without that uncertainty. Mixed-layer CAPE is about 4× less sensitive, so it is the better headline parcel; this supports the Phase 2 choice to show ML alongside SB.
2. **Mixed-layer depth matters as much as a 1 °C dew-point error.** A 50 hPa layer gives more CAPE than 100 hPa in moist, shallow boundary layers. The depth should follow the boundary-layer height where the model provides it (research item for Phase 4); until then, 100 hPa stays, labelled.
3. **Moisture depth matters for ML parcels, not for surface or MU parcels**: drying 925/850 hPa by 2 °C changed ML CAPE by >500 J/kg in 10 % of cases while leaving MU unchanged (the most unstable parcel is the surface one on afternoons in this set).
4. **Mid-level dry air** barely changes undiluted CAPE (it even rises slightly via virtual temperature), but entraining CAPE drops up to ~85 J/kg. Undiluted CAPE cannot see dry-air entrainment; keep entraining CAPE as the indicator, labelled experimental.
5. **Vertical resolution** (7 vs 10 levels) is a minor effect at the 90th percentile (~100 J/kg) — the library's 5 hPa interpolation grid helps.
6. **Interpolating in time across the diurnal cycle is unsafe**: averaging 10 am and 4 pm to get 1 pm underestimated SB CAPE by >600 J/kg at the 90th percentile. This supports the existing rule: native steps only, interpolated steps flagged.
7. **Below-ground levels:** the 1000 hPa level is below ground at Toowoomba, Dalby and Warwick on every afternoon, at Gatton on 98 %, Amberley 24 %, Nambour 11 %, Brisbane never. The library already excludes them; no 925 hPa exclusions occurred in this set.

## Limits

Two models only (IFS, GFS); November–December only; one perturbation at a time (no interactions); no observations involved (this is model-input sensitivity, not error). Thresholds (500 J/kg) are for counting, not for forecasting.

No library change is proposed. Proposed for Phase 4 (each needs regression tests first): boundary-layer-height mixed layer as an additional labelled parcel; SB CAPE reported with a ±1 °C Td range.
