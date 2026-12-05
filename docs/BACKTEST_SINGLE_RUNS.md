# ECMWF Single Runs backtest (pilot)

Generated 2026-12-05T00:37:31.165Z by `tools/backtest-runs` (GitHub Actions). **ECMWF only: not a four-model comparison.** Historical results are kept apart from live verification and never count toward the live 30-day threshold.

- **Forecast:** Open-Meteo Single Runs API, one archived run per historical issue: the newest run initialised at least 8 h before the issue time (05:30 AEST same day, 11:00 AEST the day before). No reanalysis and no stitched historical-forecast series.
- **Observed:** Toowoomba Wellcamp Airport (YBWW) METAR temperatures from the Iowa Environmental Mesonet, with the forecast taken at the same point. IEM has no METAR archive for Toowoomba Airport (YTWB, the BOM 95551 site used by live verification), so this is a different site about 13 km west and lower: these results are not the live Toowoomba-station score. METARs report whole degrees, which adds up to ±0.5 °C rounding that the live BOM verification (0.1 °C) does not have. Gust and rain are not scored: METAR gusts are reported only when gusty, and rain amounts are not reliably included.
- **Rule:** the live version 2 rule (hours after issue, every hour must pair within ±10 min). An hour with no METAR is missing, not a pass.
- **Weighted Open-Meteo calls used so far:** 60 (Open-Meteo weighting, not HTTP requests).

| Model and lead | Days | Hours | MAE °C | Bias °C |
|---|---|---|---|---|
| ecmwf_ifs:d0 | 6 | 114 | 2.02 | -1.46 |
| ecmwf_ifs:d1 | 6 | 144 | 1.91 | -1.52 |
| ecmwf_ifs025:d0 | 2 | 38 | 1.28 | -1.05 |
| ecmwf_ifs025:d1 | 2 | 48 | 1.37 | -1.22 |

Statuses: ok 16, run_unavailable 8.

Unavailable runs:
- ecmwf_ifs025 2024-11-11T06:00: 400 {"error":true,"reason":"The requested model run is not available. Model: ecmwf_ifs025, run: 2024-11-11T06:00Z"}
- ecmwf_ifs025 2024-11-10T12:00: 400 {"reason":"The requested model run is not available. Model: ecmwf_ifs025, run: 2024-11-10T12:00Z","error":true}
- ecmwf_ifs025 2024-11-12T06:00: 400 {"reason":"The requested model run is not available. Model: ecmwf_ifs025, run: 2024-11-12T06:00Z","error":true}
- ecmwf_ifs025 2024-11-11T12:00: 400 {"reason":"The requested model run is not available. Model: ecmwf_ifs025, run: 2024-11-11T12:00Z","error":true}
- ecmwf_ifs025 2025-01-14T06:00: 400 {"reason":"The requested model run is not available. Model: ecmwf_ifs025, run: 2025-01-14T06:00Z","error":true}
- ecmwf_ifs025 2025-01-13T12:00: 400 {"error":true,"reason":"The requested model run is not available. Model: ecmwf_ifs025, run: 2025-01-13T12:00Z"}
- ecmwf_ifs025 2025-11-19T06:00: 400 {"reason":"The requested model run is not available. Model: ecmwf_ifs025, run: 2025-11-19T06:00Z","error":true}
- ecmwf_ifs025 2025-11-18T12:00: 400 {"error":true,"reason":"The requested model run is not available. Model: ecmwf_ifs025, run: 2025-11-18T12:00Z"}

## Differences from the operational model in the app
- The app archives `ecmwf_ifs025` (ECMWF open data at 0.25°, about 25 km). The Single Runs archive holds `ecmwf_ifs` (IFS HRES at about 9 km) from March 2024; Open-Meteo lists other models, which may include the 0.25° product, only from 2 April 2026. Grid cells, terrain height and resolution differ, so historical errors describe HRES, not the exact operational feed.
- The 8 h availability rule matches Open-Meteo's 0.25° publication times; HRES publication may differ slightly.
- The live verification uses BOM's 0.1 °C readings at Toowoomba (95551); this uses whole-degree METARs at Wellcamp.

## Rows
| Day | Lead | Model | Run | Status | Expected h | Obs h | Matched h | MAE | Bias |
|---|---|---|---|---|---|---|---|---|---|
| 2024-11-12 | d0 | ecmwf_ifs | 2024-11-11T06:00 | ok | 19 | 19 | 19 | 1.68 | -1.25 |
| 2024-11-12 | d0 | ecmwf_ifs025 | 2024-11-11T06:00 | run_unavailable |  |  |  |  |  |
| 2024-11-12 | d1 | ecmwf_ifs | 2024-11-10T12:00 | ok | 24 | 24 | 24 | 1.15 | -0.85 |
| 2024-11-12 | d1 | ecmwf_ifs025 | 2024-11-10T12:00 | run_unavailable |  |  |  |  |  |
| 2024-11-13 | d0 | ecmwf_ifs | 2024-11-12T06:00 | ok | 19 | 19 | 19 | 2.72 | -0.44 |
| 2024-11-13 | d0 | ecmwf_ifs025 | 2024-11-12T06:00 | run_unavailable |  |  |  |  |  |
| 2024-11-13 | d1 | ecmwf_ifs | 2024-11-11T12:00 | ok | 24 | 24 | 24 | 2.26 | -0.56 |
| 2024-11-13 | d1 | ecmwf_ifs025 | 2024-11-11T12:00 | run_unavailable |  |  |  |  |  |
| 2025-01-15 | d0 | ecmwf_ifs | 2025-01-14T06:00 | ok | 19 | 19 | 19 | 3.32 | -2.94 |
| 2025-01-15 | d0 | ecmwf_ifs025 | 2025-01-14T06:00 | run_unavailable |  |  |  |  |  |
| 2025-01-15 | d1 | ecmwf_ifs | 2025-01-13T12:00 | ok | 24 | 24 | 24 | 3.08 | -2.98 |
| 2025-01-15 | d1 | ecmwf_ifs025 | 2025-01-13T12:00 | run_unavailable |  |  |  |  |  |
| 2025-11-20 | d0 | ecmwf_ifs | 2025-11-19T06:00 | ok | 19 | 19 | 19 | 1.45 | -1.35 |
| 2025-11-20 | d0 | ecmwf_ifs025 | 2025-11-19T06:00 | run_unavailable |  |  |  |  |  |
| 2025-11-20 | d1 | ecmwf_ifs | 2025-11-18T12:00 | ok | 24 | 24 | 24 | 1.29 | -1.19 |
| 2025-11-20 | d1 | ecmwf_ifs025 | 2025-11-18T12:00 | run_unavailable |  |  |  |  |  |
| 2026-11-20 | d0 | ecmwf_ifs | 2026-11-19T06:00 | ok | 19 | 19 | 19 | 1.28 | -1.23 |
| 2026-11-20 | d0 | ecmwf_ifs025 | 2026-11-19T06:00 | ok | 19 | 19 | 19 | 0.98 | -0.79 |
| 2026-11-20 | d1 | ecmwf_ifs | 2026-11-18T12:00 | ok | 24 | 24 | 24 | 1.74 | -1.74 |
| 2026-11-20 | d1 | ecmwf_ifs025 | 2026-11-18T12:00 | ok | 24 | 24 | 24 | 1.27 | -1.23 |
| 2026-11-28 | d0 | ecmwf_ifs | 2026-11-27T06:00 | ok | 19 | 19 | 19 | 1.67 | -1.58 |
| 2026-11-28 | d0 | ecmwf_ifs025 | 2026-11-27T06:00 | ok | 19 | 19 | 19 | 1.58 | -1.31 |
| 2026-11-28 | d1 | ecmwf_ifs | 2026-11-26T12:00 | ok | 24 | 24 | 24 | 1.91 | -1.78 |
| 2026-11-28 | d1 | ecmwf_ifs025 | 2026-11-26T12:00 | ok | 24 | 24 | 24 | 1.46 | -1.21 |
