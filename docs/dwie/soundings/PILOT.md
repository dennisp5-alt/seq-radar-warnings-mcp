# Model-versus-sounding pilot: pre-registered plan (1 Jan 2027)

This plan was written and committed **before any model request was made**. It was approved by the owner on 1 Jan 2027 (deep-profile acceptance, item 8).

## Dates
Selected by `tools/dwie/sounding-pilot-select.mjs`, which reads only the stored soundings.

**Rule:** for each station, the latest two complete 00Z soundings dated from 2026-04-03 to 2026-12-10, at least 14 days apart.
- The window starts one day after the Single Runs archive start for non-ECMWF models (2 Apr 2026) and ends at the evidence date limit (10 Dec 2026).
- "Complete" means temperature and dew point at 850, 700 and 500 hPa, wind at 850 and 500 hPa, and temperature up to 200 hPa.

| Station | Soundings (nominal) | Model run compared |
|---|---|---|
| Charleville ASM00094510 (305.7 m) | 2026-12-10 00Z, 2026-11-26 00Z | 12Z the previous day |
| Brisbane Aero ASM00094578 (4.0 m) | 2026-07-30 00Z, 2026-07-16 00Z (no Brisbane soundings after 30 Jul) | 12Z the previous day |

**Why 12 h before:** each model run is from 12 hours before the sounding, so it cannot have assimilated that sounding. This is a 12-hour forecast, not an analysis.

## Models and requests
- **Models:** the four production models, requested as `ecmwf_ifs025`, `gfs_global` (GFS over Australia), `icon_global` and `ukmo_global_deterministic_10km`.
- **Source:** the Open-Meteo Single Runs API, which serves an exact run by its initialisation time.
- **Availability first:** each model and run is probed with one variable (1 weighted). A full profile is requested only if that run exists: 1000–200 hPa temperature, dew point, RH, height and wind, plus surface fields, at 6.5 weighted.
- **Upper limit:** 16 probes plus 16 profiles = 120 weighted, reserved in the DWIE ledger.

## Comparison (fixed in advance)
- **Levels:** the model levels above ground. Sounding values at those pressure levels come from the sounding's own mandatory levels (no extrapolation).
- **Per level:** temperature, dew point and wind-vector differences (model minus sounding), and the height difference.
- **Derived quantities:** 700–500 hPa lapse rate, 0–3 and 0–6 km bulk shear on heights above the station elevation, DCAPE and LCL height. All are calculated the same way for model and sounding.
- **What it is:** a description of agreement on 4 cases. **It is not a skill score**, and no threshold, class or method changes because of it.
