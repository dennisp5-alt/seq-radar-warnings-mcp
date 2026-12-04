# ECMWF Single Runs backtest (pilot)

Generated 2026-12-04T23:54:11.371Z by `tools/backtest-runs` (GitHub Actions). **ECMWF only: not a four-model comparison.** Historical results are kept apart from live verification and never count toward the live 30-day threshold.

- **Forecast:** Open-Meteo Single Runs API, one archived run per historical issue: the newest run initialised at least 8 h before the issue time (05:30 AEST same day, 11:00 AEST the day before). No reanalysis and no stitched historical-forecast series.
- **Observed:** Toowoomba Airport (YTWB) METAR temperatures from the Iowa Environmental Mesonet. METARs report whole degrees, which adds up to ±0.5 °C rounding that the live BOM verification (0.1 °C) does not have. Gust and rain are not scored: METAR gusts are reported only when gusty, and rain amounts are not reliably included.
- **Rule:** the live version 2 rule (hours after issue, every hour must pair within ±10 min). An hour with no METAR is missing, not a pass.
- **Weighted Open-Meteo calls used so far:** 24 (Open-Meteo weighting, not HTTP requests).

| Model and lead | Days | Hours | MAE °C | Bias °C |
|---|---|---|---|---|
| ecmwf_ifs:d0 | 0 | 0 | — | — |
| ecmwf_ifs:d1 | 0 | 0 | — | — |
| ecmwf_ifs025:d0 | 0 | 0 | — | — |
| ecmwf_ifs025:d1 | 0 | 0 | — | — |

Statuses: observations_incomplete 10, run_unavailable 14.

Unavailable runs:
- ecmwf_ifs025 2024-11-11T06:00: 400 {"reason":"The requested model run is not available. Model: ecmwf_ifs025, run: 2024-11-11T06:00Z","error":true}
- ecmwf_ifs025 2024-11-10T12:00: 400 {"reason":"The requested model run is not available. Model: ecmwf_ifs025, run: 2024-11-10T12:00Z","error":true}
- ecmwf_ifs025 2024-11-12T06:00: 0 TypeError: fetch failed
- ecmwf_ifs 2024-11-11T12:00: 0 TypeError: fetch failed
- ecmwf_ifs025 2024-11-11T12:00: 400 {"reason":"The requested model run is not available. Model: ecmwf_ifs025, run: 2024-11-11T12:00Z","error":true}
- ecmwf_ifs025 2025-01-14T06:00: 400 {"reason":"The requested model run is not available. Model: ecmwf_ifs025, run: 2025-01-14T06:00Z","error":true}
- ecmwf_ifs025 2025-01-13T12:00: 400 {"reason":"The requested model run is not available. Model: ecmwf_ifs025, run: 2025-01-13T12:00Z","error":true}
- ecmwf_ifs025 2025-11-19T06:00: 400 {"reason":"The requested model run is not available. Model: ecmwf_ifs025, run: 2025-11-19T06:00Z","error":true}
- ecmwf_ifs025 2025-11-18T12:00: 0 TypeError: fetch failed
- ecmwf_ifs 2026-11-19T06:00: 0 TypeError: fetch failed
- ecmwf_ifs025 2026-11-19T06:00: 0 TypeError: fetch failed
- ecmwf_ifs025 2026-11-27T06:00: 0 TypeError: fetch failed
- ecmwf_ifs 2026-11-26T12:00: 0 TypeError: fetch failed
- ecmwf_ifs025 2026-11-26T12:00: 0 TypeError: fetch failed

## Differences from the operational model in the app
- The app archives `ecmwf_ifs025` (ECMWF open data at 0.25°, about 25 km). The Single Runs archive holds `ecmwf_ifs` (IFS HRES at about 9 km) from March 2024; Open-Meteo lists other models, which may include the 0.25° product, only from 2 April 2026. Grid cells, terrain height and resolution differ, so historical errors describe HRES, not the exact operational feed.
- The 8 h availability rule matches Open-Meteo's 0.25° publication times; HRES publication may differ slightly.
- The live verification uses BOM's 0.1 °C readings; this uses whole-degree METARs at the same site.

## Rows
| Day | Lead | Model | Run | Status | Expected h | Obs h | Matched h | MAE | Bias |
|---|---|---|---|---|---|---|---|---|---|
| 2024-11-12 | d0 | ecmwf_ifs | 2024-11-11T06:00 | observations_incomplete | 19 | 0 | 0 |  |  |
| 2024-11-12 | d0 | ecmwf_ifs025 | 2024-11-11T06:00 | run_unavailable |  |  |  |  |  |
| 2024-11-12 | d1 | ecmwf_ifs | 2024-11-10T12:00 | observations_incomplete | 24 | 0 | 0 |  |  |
| 2024-11-12 | d1 | ecmwf_ifs025 | 2024-11-10T12:00 | run_unavailable |  |  |  |  |  |
| 2024-11-13 | d0 | ecmwf_ifs | 2024-11-12T06:00 | observations_incomplete | 19 | 0 | 0 |  |  |
| 2024-11-13 | d0 | ecmwf_ifs025 | 2024-11-12T06:00 | run_unavailable |  |  |  |  |  |
| 2024-11-13 | d1 | ecmwf_ifs | 2024-11-11T12:00 | run_unavailable |  |  |  |  |  |
| 2024-11-13 | d1 | ecmwf_ifs025 | 2024-11-11T12:00 | run_unavailable |  |  |  |  |  |
| 2025-01-15 | d0 | ecmwf_ifs | 2025-01-14T06:00 | observations_incomplete | 19 | 0 | 0 |  |  |
| 2025-01-15 | d0 | ecmwf_ifs025 | 2025-01-14T06:00 | run_unavailable |  |  |  |  |  |
| 2025-01-15 | d1 | ecmwf_ifs | 2025-01-13T12:00 | observations_incomplete | 24 | 0 | 0 |  |  |
| 2025-01-15 | d1 | ecmwf_ifs025 | 2025-01-13T12:00 | run_unavailable |  |  |  |  |  |
| 2025-11-20 | d0 | ecmwf_ifs | 2025-11-19T06:00 | observations_incomplete | 19 | 0 | 0 |  |  |
| 2025-11-20 | d0 | ecmwf_ifs025 | 2025-11-19T06:00 | run_unavailable |  |  |  |  |  |
| 2025-11-20 | d1 | ecmwf_ifs | 2025-11-18T12:00 | observations_incomplete | 24 | 0 | 0 |  |  |
| 2025-11-20 | d1 | ecmwf_ifs025 | 2025-11-18T12:00 | run_unavailable |  |  |  |  |  |
| 2026-11-20 | d0 | ecmwf_ifs | 2026-11-19T06:00 | run_unavailable |  |  |  |  |  |
| 2026-11-20 | d0 | ecmwf_ifs025 | 2026-11-19T06:00 | run_unavailable |  |  |  |  |  |
| 2026-11-20 | d1 | ecmwf_ifs | 2026-11-18T12:00 | observations_incomplete | 24 | 0 | 0 |  |  |
| 2026-11-20 | d1 | ecmwf_ifs025 | 2026-11-18T12:00 | observations_incomplete | 24 | 0 | 0 |  |  |
| 2026-11-28 | d0 | ecmwf_ifs | 2026-11-27T06:00 | observations_incomplete | 19 | 0 | 0 |  |  |
| 2026-11-28 | d0 | ecmwf_ifs025 | 2026-11-27T06:00 | run_unavailable |  |  |  |  |  |
| 2026-11-28 | d1 | ecmwf_ifs | 2026-11-26T12:00 | run_unavailable |  |  |  |  |  |
| 2026-11-28 | d1 | ecmwf_ifs025 | 2026-11-26T12:00 | run_unavailable |  |  |  |  |  |
