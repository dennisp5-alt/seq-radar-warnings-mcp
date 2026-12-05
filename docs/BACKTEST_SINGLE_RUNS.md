# ECMWF Single Runs backtest (season)

Generated 2026-12-05T21:53:56.599Z by `tools/backtest-runs` (GitHub Actions). **ECMWF only: not a four-model comparison.** Historical results are kept apart from live verification and never count toward the live 30-day threshold.

- **Forecast:** Open-Meteo Single Runs API, one archived run per historical issue: the newest run initialised at least 8 h before the issue time (05:30 AEST same day, 11:00 AEST the day before). No reanalysis and no stitched historical-forecast series.
- **Observed:** Toowoomba Wellcamp Airport (YBWW) METAR temperatures from the Iowa Environmental Mesonet, with the forecast taken at the same point. IEM has no METAR archive for Toowoomba Airport (YTWB, the BOM 95551 site used by live verification), so this is a different site about 13 km west and lower: these results are not the live Toowoomba-station score. METARs report whole degrees, which adds up to ±0.5 °C rounding that the live BOM verification (0.1 °C) does not have. Gust and rain are not scored: METAR gusts are reported only when gusty, and rain amounts are not reliably included.
- **Rule:** the live version 2 rule (hours after issue, every hour must pair within ±10 min). An hour with no METAR is missing, not a pass.
- **Weighted Open-Meteo calls used so far:** 300 (Open-Meteo weighting, not HTTP requests).

| Model and lead | Days | Hours | MAE °C | Bias °C |
|---|---|---|---|---|
| ecmwf_ifs:d0 | 107 | 2033 | 1.54 | -1.05 |
| ecmwf_ifs:d1 | 106 | 2544 | 1.56 | -1.02 |

Statuses: observations_incomplete 10, ok 213, not_downloaded_yet 505.

## Differences from the operational model in the app
- The app archives `ecmwf_ifs025` (ECMWF open data at 0.25°, about 25 km). The Single Runs archive holds `ecmwf_ifs` (IFS HRES at about 9 km) from March 2024; Open-Meteo lists other models, which may include the 0.25° product, only from 2 April 2026. Grid cells, terrain height and resolution differ, so historical errors describe HRES, not the exact operational feed.
- The 8 h availability rule matches Open-Meteo's 0.25° publication times; HRES publication may differ slightly.
- The live verification uses BOM's 0.1 °C readings at Toowoomba (95551); this uses whole-degree METARs at Wellcamp.
- The bias found here (forecast colder than observed at Wellcamp) is a property of HRES at Wellcamp. It is **not** applied to the operational Toowoomba forecast, and no bias correction exists in production.
- Consumption and coverage: see the weighted-call totals and statuses above. A run-day with incomplete observations is excluded, never counted as valid.

## Rows
| Day | Lead | Model | Run | Status | Expected h | Obs h | Matched h | MAE | Bias |
|---|---|---|---|---|---|---|---|---|---|
| 2024-10-01 | d0 | ecmwf_ifs | 2024-09-30T06:00 | observations_incomplete | 19 | 15 | 15 |  |  |
| 2024-10-01 | d1 | ecmwf_ifs | 2024-09-29T12:00 | observations_incomplete | 24 | 15 | 15 |  |  |
| 2024-10-02 | d0 | ecmwf_ifs | 2024-10-01T06:00 | ok | 19 | 19 | 19 | 1.36 | -1.33 |
| 2024-10-02 | d1 | ecmwf_ifs | 2024-09-30T12:00 | ok | 24 | 24 | 24 | 1.18 | -1.05 |
| 2024-10-03 | d0 | ecmwf_ifs | 2024-10-02T06:00 | ok | 19 | 19 | 19 | 1.39 | -1.39 |
| 2024-10-03 | d1 | ecmwf_ifs | 2024-10-01T12:00 | ok | 24 | 24 | 24 | 1.41 | -0.8 |
| 2024-10-04 | d0 | ecmwf_ifs | 2024-10-03T06:00 | ok | 19 | 19 | 19 | 1.28 | -0.28 |
| 2024-10-04 | d1 | ecmwf_ifs | 2024-10-02T12:00 | ok | 24 | 24 | 24 | 1.23 | -0.4 |
| 2024-10-05 | d0 | ecmwf_ifs | 2024-10-04T06:00 | ok | 19 | 19 | 19 | 1.34 | -0.41 |
| 2024-10-05 | d1 | ecmwf_ifs | 2024-10-03T12:00 | ok | 24 | 24 | 24 | 1.57 | -0.46 |
| 2024-10-06 | d0 | ecmwf_ifs | 2024-10-05T06:00 | ok | 19 | 19 | 19 | 1.39 | 0.44 |
| 2024-10-06 | d1 | ecmwf_ifs | 2024-10-04T12:00 | ok | 24 | 24 | 24 | 1.8 | 0.89 |
| 2024-10-07 | d0 | ecmwf_ifs | 2024-10-06T06:00 | ok | 19 | 19 | 19 | 1.91 | -1.25 |
| 2024-10-07 | d1 | ecmwf_ifs | 2024-10-05T12:00 | ok | 24 | 24 | 24 | 2.79 | -0.62 |
| 2024-10-08 | d0 | ecmwf_ifs | 2024-10-07T06:00 | ok | 19 | 19 | 19 | 2.88 | 1.87 |
| 2024-10-08 | d1 | ecmwf_ifs | 2024-10-06T12:00 | ok | 24 | 24 | 24 | 1.53 | 0.9 |
| 2024-10-09 | d0 | ecmwf_ifs | 2024-10-08T06:00 | ok | 19 | 19 | 19 | 1.38 | -1.11 |
| 2024-10-09 | d1 | ecmwf_ifs | 2024-10-07T12:00 | ok | 24 | 24 | 24 | 1.04 | -0.44 |
| 2024-10-10 | d0 | ecmwf_ifs | 2024-10-09T06:00 | ok | 19 | 19 | 19 | 1.03 | -0.54 |
| 2024-10-10 | d1 | ecmwf_ifs | 2024-10-08T12:00 | ok | 24 | 24 | 24 | 1.2 | -0.5 |
| 2024-10-11 | d0 | ecmwf_ifs | 2024-10-10T06:00 | ok | 19 | 19 | 19 | 1.54 | -1.49 |
| 2024-10-11 | d1 | ecmwf_ifs | 2024-10-09T12:00 | ok | 24 | 24 | 24 | 1.73 | -1.68 |
| 2024-10-12 | d0 | ecmwf_ifs | 2024-10-11T06:00 | ok | 19 | 19 | 19 | 2.06 | -1.79 |
| 2024-10-12 | d1 | ecmwf_ifs | 2024-10-10T12:00 | ok | 24 | 24 | 24 | 2.03 | -1.28 |
| 2024-10-13 | d0 | ecmwf_ifs | 2024-10-12T06:00 | ok | 19 | 19 | 19 | 1.24 | -1.08 |
| 2024-10-13 | d1 | ecmwf_ifs | 2024-10-11T12:00 | ok | 24 | 24 | 24 | 0.91 | -0.6 |
| 2024-10-14 | d0 | ecmwf_ifs | 2024-10-13T06:00 | ok | 19 | 19 | 19 | 0.81 | -0.34 |
| 2024-10-14 | d1 | ecmwf_ifs | 2024-10-12T12:00 | ok | 24 | 24 | 24 | 0.97 | -0.58 |
| 2024-10-15 | d0 | ecmwf_ifs | 2024-10-14T06:00 | ok | 19 | 19 | 19 | 0.81 | -0.51 |
| 2024-10-15 | d1 | ecmwf_ifs | 2024-10-13T12:00 | ok | 24 | 24 | 24 | 0.97 | -0.82 |
| 2024-10-16 | d0 | ecmwf_ifs | 2024-10-15T06:00 | observations_incomplete | 19 | 18 | 18 |  |  |
| 2024-10-16 | d1 | ecmwf_ifs | 2024-10-14T12:00 | observations_incomplete | 24 | 23 | 23 |  |  |
| 2024-10-17 | d0 | ecmwf_ifs | 2024-10-16T06:00 | ok | 19 | 19 | 19 | 1.85 | -1.58 |
| 2024-10-17 | d1 | ecmwf_ifs | 2024-10-15T12:00 | ok | 24 | 24 | 24 | 1.35 | -0.71 |
| 2024-10-18 | d0 | ecmwf_ifs | 2024-10-17T06:00 | ok | 19 | 19 | 19 | 2.32 | -2.29 |
| 2024-10-18 | d1 | ecmwf_ifs | 2024-10-16T12:00 | ok | 24 | 24 | 24 | 2.09 | -1.97 |
| 2024-10-19 | d0 | ecmwf_ifs | 2024-10-18T06:00 | ok | 19 | 19 | 19 | 1.62 | -1.5 |
| 2024-10-19 | d1 | ecmwf_ifs | 2024-10-17T12:00 | ok | 24 | 24 | 24 | 1.81 | -0.96 |
| 2024-10-20 | d0 | ecmwf_ifs | 2024-10-19T06:00 | ok | 19 | 19 | 19 | 1.78 | -1.27 |
| 2024-10-20 | d1 | ecmwf_ifs | 2024-10-18T12:00 | ok | 24 | 24 | 24 | 1.67 | -1 |
| 2024-10-21 | d0 | ecmwf_ifs | 2024-10-20T06:00 | observations_incomplete | 19 | 15 | 15 |  |  |
| 2024-10-21 | d1 | ecmwf_ifs | 2024-10-19T12:00 | observations_incomplete | 24 | 20 | 20 |  |  |
| 2024-10-22 | d0 | ecmwf_ifs | 2024-10-21T06:00 | ok | 19 | 19 | 19 | 1.29 | -1.27 |
| 2024-10-22 | d1 | ecmwf_ifs | 2024-10-20T12:00 | ok | 24 | 24 | 24 | 1.19 | -0.79 |
| 2024-10-23 | d0 | ecmwf_ifs | 2024-10-22T06:00 | ok | 19 | 19 | 19 | 1.27 | -1.22 |
| 2024-10-23 | d1 | ecmwf_ifs | 2024-10-21T12:00 | ok | 24 | 24 | 24 | 1.35 | -1.26 |
| 2024-10-24 | d0 | ecmwf_ifs | 2024-10-23T06:00 | ok | 19 | 19 | 19 | 1.41 | 0.23 |
| 2024-10-24 | d1 | ecmwf_ifs | 2024-10-22T12:00 | ok | 24 | 24 | 24 | 1.72 | 0.6 |
| 2024-10-25 | d0 | ecmwf_ifs | 2024-10-24T06:00 | ok | 19 | 19 | 19 | 1.36 | -0.57 |
| 2024-10-25 | d1 | ecmwf_ifs | 2024-10-23T12:00 | ok | 24 | 24 | 24 | 1.05 | -0.25 |
| 2024-10-26 | d0 | ecmwf_ifs | 2024-10-25T06:00 | ok | 19 | 19 | 19 | 1.89 | -1.77 |
| 2024-10-26 | d1 | ecmwf_ifs | 2024-10-24T12:00 | ok | 24 | 24 | 24 | 2.1 | -1.65 |
| 2024-10-27 | d0 | ecmwf_ifs | 2024-10-26T06:00 | ok | 19 | 19 | 19 | 1.88 | -1.74 |
| 2024-10-27 | d1 | ecmwf_ifs | 2024-10-25T12:00 | ok | 24 | 24 | 24 | 2.14 | -2.07 |
| 2024-10-28 | d0 | ecmwf_ifs | 2024-10-27T06:00 | ok | 19 | 19 | 19 | 1.81 | -1.24 |
| 2024-10-28 | d1 | ecmwf_ifs | 2024-10-26T12:00 | ok | 24 | 24 | 24 | 1.87 | -1.35 |
| 2024-10-29 | d0 | ecmwf_ifs | 2024-10-28T06:00 | ok | 19 | 19 | 19 | 2.26 | -1.95 |
| 2024-10-29 | d1 | ecmwf_ifs | 2024-10-27T12:00 | ok | 24 | 24 | 24 | 2.63 | -1.24 |
| 2024-10-30 | d0 | ecmwf_ifs | 2024-10-29T06:00 | ok | 19 | 19 | 19 | 2.03 | -2.03 |
| 2024-10-30 | d1 | ecmwf_ifs | 2024-10-28T12:00 | ok | 24 | 24 | 24 | 1.77 | -1.77 |
| 2024-10-31 | d0 | ecmwf_ifs | 2024-10-30T06:00 | ok | 19 | 19 | 19 | 2.01 | -0.35 |
| 2024-10-31 | d1 | ecmwf_ifs | 2024-10-29T12:00 | ok | 24 | 24 | 24 | 2.59 | -0.74 |
| 2024-11-01 | d0 | ecmwf_ifs | 2024-10-31T06:00 | ok | 19 | 19 | 19 | 1.95 | -1.26 |
| 2024-11-01 | d1 | ecmwf_ifs | 2024-10-30T12:00 | ok | 24 | 24 | 24 | 2.44 | -1.16 |
| 2024-11-02 | d0 | ecmwf_ifs | 2024-11-01T06:00 | ok | 19 | 19 | 19 | 2.29 | -2.29 |
| 2024-11-02 | d1 | ecmwf_ifs | 2024-10-31T12:00 | ok | 24 | 24 | 24 | 2.34 | -2.34 |
| 2024-11-03 | d0 | ecmwf_ifs | 2024-11-02T06:00 | ok | 19 | 19 | 19 | 2.47 | -2.47 |
| 2024-11-03 | d1 | ecmwf_ifs | 2024-11-01T12:00 | ok | 24 | 24 | 24 | 1.89 | -1.85 |
| 2024-11-04 | d0 | ecmwf_ifs | 2024-11-03T06:00 | ok | 19 | 19 | 19 | 2.11 | -2.08 |
| 2024-11-04 | d1 | ecmwf_ifs | 2024-11-02T12:00 | ok | 24 | 24 | 24 | 2 | -1.66 |
| 2024-11-05 | d0 | ecmwf_ifs | 2024-11-04T06:00 | ok | 19 | 19 | 19 | 1.34 | -0.62 |
| 2024-11-05 | d1 | ecmwf_ifs | 2024-11-03T12:00 | ok | 24 | 24 | 24 | 1.36 | -1.24 |
| 2024-11-06 | d0 | ecmwf_ifs | 2024-11-05T06:00 | ok | 19 | 19 | 19 | 1.25 | 0.55 |
| 2024-11-06 | d1 | ecmwf_ifs | 2024-11-04T12:00 | ok | 24 | 24 | 24 | 0.98 | -0.17 |
| 2024-11-07 | d0 | ecmwf_ifs | 2024-11-06T06:00 | ok | 19 | 19 | 19 | 1.8 | -0.17 |
| 2024-11-07 | d1 | ecmwf_ifs | 2024-11-05T12:00 | ok | 24 | 24 | 24 | 2.32 | -1.96 |
| 2024-11-08 | d0 | ecmwf_ifs | 2024-11-07T06:00 | ok | 19 | 19 | 19 | 2.12 | 0.93 |
| 2024-11-08 | d1 | ecmwf_ifs | 2024-11-06T12:00 | ok | 24 | 24 | 24 | 2.5 | 0.63 |
| 2024-11-09 | d0 | ecmwf_ifs | 2024-11-08T06:00 | ok | 19 | 19 | 19 | 0.64 | -0.31 |
| 2024-11-09 | d1 | ecmwf_ifs | 2024-11-07T12:00 | ok | 24 | 24 | 24 | 1 | 0.82 |
| 2024-11-10 | d0 | ecmwf_ifs | 2024-11-09T06:00 | ok | 19 | 19 | 19 | 2.27 | -1.89 |
| 2024-11-10 | d1 | ecmwf_ifs | 2024-11-08T12:00 | ok | 24 | 24 | 24 | 1.57 | -1.25 |
| 2024-11-11 | d0 | ecmwf_ifs | 2024-11-10T06:00 | ok | 19 | 19 | 19 | 1.96 | -1.95 |
| 2024-11-11 | d1 | ecmwf_ifs | 2024-11-09T12:00 | ok | 24 | 24 | 24 | 1.75 | -1.73 |
| 2024-11-12 | d0 | ecmwf_ifs | 2024-11-11T06:00 | ok | 19 | 19 | 19 | 1.68 | -1.25 |
| 2024-11-12 | d1 | ecmwf_ifs | 2024-11-10T12:00 | ok | 24 | 24 | 24 | 1.15 | -0.85 |
| 2024-11-13 | d0 | ecmwf_ifs | 2024-11-12T06:00 | ok | 19 | 19 | 19 | 2.72 | -0.44 |
| 2024-11-13 | d1 | ecmwf_ifs | 2024-11-11T12:00 | ok | 24 | 24 | 24 | 2.26 | -0.56 |
| 2024-11-14 | d0 | ecmwf_ifs | 2024-11-13T06:00 | ok | 19 | 19 | 19 | 1.13 | -0.48 |
| 2024-11-14 | d1 | ecmwf_ifs | 2024-11-12T12:00 | ok | 24 | 24 | 24 | 0.98 | -0.66 |
| 2024-11-15 | d0 | ecmwf_ifs | 2024-11-14T06:00 | ok | 19 | 19 | 19 | 2.97 | -2.97 |
| 2024-11-15 | d1 | ecmwf_ifs | 2024-11-13T12:00 | ok | 24 | 24 | 24 | 2.37 | -2.37 |
| 2024-11-16 | d0 | ecmwf_ifs | 2024-11-15T06:00 | ok | 19 | 19 | 19 | 1.33 | -1.32 |
| 2024-11-16 | d1 | ecmwf_ifs | 2024-11-14T12:00 | ok | 24 | 24 | 24 | 1.64 | -1.64 |
| 2024-11-17 | d0 | ecmwf_ifs | 2024-11-16T06:00 | ok | 19 | 19 | 19 | 1.52 | -1.42 |
| 2024-11-17 | d1 | ecmwf_ifs | 2024-11-15T12:00 | ok | 24 | 24 | 24 | 1.51 | -1.48 |
| 2024-11-18 | d0 | ecmwf_ifs | 2024-11-17T06:00 | ok | 19 | 19 | 19 | 0.78 | -0.58 |
| 2024-11-18 | d1 | ecmwf_ifs | 2024-11-16T12:00 | ok | 24 | 24 | 24 | 1.02 | -0.92 |
| 2024-11-19 | d0 | ecmwf_ifs | 2024-11-18T06:00 | ok | 19 | 19 | 19 | 0.62 | -0.46 |
| 2024-11-19 | d1 | ecmwf_ifs | 2024-11-17T12:00 | ok | 24 | 24 | 24 | 1.01 | -0.86 |
| 2024-11-20 | d0 | ecmwf_ifs | 2024-11-19T06:00 | ok | 19 | 19 | 19 | 0.8 | -0.76 |
| 2024-11-20 | d1 | ecmwf_ifs | 2024-11-18T12:00 | ok | 24 | 24 | 24 | 0.78 | -0.48 |
| 2024-11-21 | d0 | ecmwf_ifs | 2024-11-20T06:00 | observations_incomplete | 19 | 18 | 18 |  |  |
| 2024-11-21 | d1 | ecmwf_ifs | 2024-11-19T12:00 | observations_incomplete | 24 | 23 | 23 |  |  |
| 2024-11-22 | d0 | ecmwf_ifs | 2024-11-21T06:00 | observations_incomplete | 19 | 18 | 18 |  |  |
| 2024-11-22 | d1 | ecmwf_ifs | 2024-11-20T12:00 | observations_incomplete | 24 | 21 | 21 |  |  |
| 2024-11-23 | d0 | ecmwf_ifs | 2024-11-22T06:00 | ok | 19 | 19 | 19 | 2.19 | -2.19 |
| 2024-11-23 | d1 | ecmwf_ifs | 2024-11-21T12:00 | ok | 24 | 24 | 24 | 1.68 | -1.68 |
| 2024-11-24 | d0 | ecmwf_ifs | 2024-11-23T06:00 | ok | 19 | 19 | 19 | 1.48 | -1.48 |
| 2024-11-24 | d1 | ecmwf_ifs | 2024-11-22T12:00 | ok | 24 | 24 | 24 | 1.5 | -1.5 |
| 2024-11-25 | d0 | ecmwf_ifs | 2024-11-24T06:00 | ok | 19 | 19 | 19 | 1.48 | -1.47 |
| 2024-11-25 | d1 | ecmwf_ifs | 2024-11-23T12:00 | ok | 24 | 24 | 24 | 1.69 | -1.65 |
| 2024-11-26 | d0 | ecmwf_ifs | 2024-11-25T06:00 | ok | 19 | 19 | 19 | 1.76 | -1.76 |
| 2024-11-26 | d1 | ecmwf_ifs | 2024-11-24T12:00 | ok | 24 | 24 | 24 | 1.73 | -1.71 |
| 2024-11-27 | d0 | ecmwf_ifs | 2024-11-26T06:00 | ok | 19 | 19 | 19 | 1.98 | -1.98 |
| 2024-11-27 | d1 | ecmwf_ifs | 2024-11-25T12:00 | ok | 24 | 24 | 24 | 1.54 | -1.52 |
| 2024-11-28 | d0 | ecmwf_ifs | 2024-11-27T06:00 | ok | 19 | 19 | 19 | 2.38 | -2.38 |
| 2024-11-28 | d1 | ecmwf_ifs | 2024-11-26T12:00 | ok | 24 | 24 | 24 | 2.05 | -2.05 |
| 2024-11-29 | d0 | ecmwf_ifs | 2024-11-28T06:00 | ok | 19 | 19 | 19 | 0.88 | -0.5 |
| 2024-11-29 | d1 | ecmwf_ifs | 2024-11-27T12:00 | ok | 24 | 24 | 24 | 1.33 | -1.26 |
| 2024-11-30 | d0 | ecmwf_ifs | 2024-11-29T06:00 | ok | 19 | 19 | 19 | 1.45 | -1.34 |
| 2024-11-30 | d1 | ecmwf_ifs | 2024-11-28T12:00 | ok | 24 | 24 | 24 | 1.1 | -0.75 |
| 2024-12-01 | d0 | ecmwf_ifs | 2024-11-30T06:00 | ok | 19 | 19 | 19 | 1.49 | -1.36 |
| 2024-12-01 | d1 | ecmwf_ifs | 2024-11-29T12:00 | ok | 24 | 24 | 24 | 2.35 | -2.34 |
| 2024-12-02 | d0 | ecmwf_ifs | 2024-12-01T06:00 | ok | 19 | 19 | 19 | 1.39 | -1.27 |
| 2024-12-02 | d1 | ecmwf_ifs | 2024-11-30T12:00 | ok | 24 | 24 | 24 | 1.55 | -1.5 |
| 2024-12-03 | d0 | ecmwf_ifs | 2024-12-02T06:00 | ok | 19 | 19 | 19 | 0.84 | -0.43 |
| 2024-12-03 | d1 | ecmwf_ifs | 2024-12-01T12:00 | ok | 24 | 24 | 24 | 0.91 | -0.75 |
| 2024-12-04 | d0 | ecmwf_ifs | 2024-12-03T06:00 | ok | 19 | 19 | 19 | 1.2 | -0.89 |
| 2024-12-04 | d1 | ecmwf_ifs | 2024-12-02T12:00 | ok | 24 | 24 | 24 | 1.17 | -0.18 |
| 2024-12-05 | d0 | ecmwf_ifs | 2024-12-04T06:00 | ok | 19 | 19 | 19 | 1.67 | -1.62 |
| 2024-12-05 | d1 | ecmwf_ifs | 2024-12-03T12:00 | ok | 24 | 24 | 24 | 2.01 | -2.01 |
| 2024-12-06 | d0 | ecmwf_ifs | 2024-12-05T06:00 | ok | 19 | 19 | 19 | 1.06 | -0.6 |
| 2024-12-06 | d1 | ecmwf_ifs | 2024-12-04T12:00 | ok | 24 | 24 | 24 | 1.36 | -1.12 |
| 2024-12-07 | d0 | ecmwf_ifs | 2024-12-06T06:00 | ok | 19 | 19 | 19 | 1.29 | -1.29 |
| 2024-12-07 | d1 | ecmwf_ifs | 2024-12-05T12:00 | ok | 24 | 24 | 24 | 1.49 | -1.49 |
| 2024-12-08 | d0 | ecmwf_ifs | 2024-12-07T06:00 | ok | 19 | 19 | 19 | 1.73 | -1.02 |
| 2024-12-08 | d1 | ecmwf_ifs | 2024-12-06T12:00 | ok | 24 | 24 | 24 | 1.7 | -0.65 |
| 2024-12-09 | d0 | ecmwf_ifs | 2024-12-08T06:00 | ok | 19 | 19 | 19 | 1.18 | -1.15 |
| 2024-12-09 | d1 | ecmwf_ifs | 2024-12-07T12:00 | ok | 24 | 24 | 24 | 2.03 | -1.96 |
| 2024-12-10 | d0 | ecmwf_ifs | 2024-12-09T06:00 | ok | 19 | 19 | 19 | 1.07 | 0.55 |
| 2024-12-10 | d1 | ecmwf_ifs | 2024-12-08T12:00 | ok | 24 | 24 | 24 | 1.22 | -1 |
| 2024-12-11 | d0 | ecmwf_ifs | 2024-12-10T06:00 | ok | 19 | 19 | 19 | 1.29 | 0.47 |
| 2024-12-11 | d1 | ecmwf_ifs | 2024-12-09T12:00 | ok | 24 | 24 | 24 | 1.4 | 0.04 |
| 2024-12-12 | d0 | ecmwf_ifs | 2024-12-11T06:00 | ok | 19 | 19 | 19 | 1.17 | -1.01 |
| 2024-12-12 | d1 | ecmwf_ifs | 2024-12-10T12:00 | ok | 24 | 24 | 24 | 1.22 | -1.2 |
| 2024-12-13 | d0 | ecmwf_ifs | 2024-12-12T06:00 | ok | 19 | 19 | 19 | 1.64 | -1.62 |
| 2024-12-13 | d1 | ecmwf_ifs | 2024-12-11T12:00 | ok | 24 | 24 | 24 | 1.43 | -1.43 |
| 2024-12-14 | d0 | ecmwf_ifs | 2024-12-13T06:00 | ok | 19 | 19 | 19 | 0.99 | -0.33 |
| 2024-12-14 | d1 | ecmwf_ifs | 2024-12-12T12:00 | ok | 24 | 24 | 24 | 1.56 | -0.84 |
| 2024-12-15 | d0 | ecmwf_ifs | 2024-12-14T06:00 | ok | 19 | 19 | 19 | 1.45 | -1.45 |
| 2024-12-15 | d1 | ecmwf_ifs | 2024-12-13T12:00 | ok | 24 | 24 | 24 | 1.93 | -1.93 |
| 2024-12-16 | d0 | ecmwf_ifs | 2024-12-15T06:00 | ok | 19 | 19 | 19 | 1.69 | -1.42 |
| 2024-12-16 | d1 | ecmwf_ifs | 2024-12-14T12:00 | ok | 24 | 24 | 24 | 1.47 | -0.73 |
| 2024-12-17 | d0 | ecmwf_ifs | 2024-12-16T06:00 | ok | 19 | 19 | 19 | 1.65 | -1.45 |
| 2024-12-17 | d1 | ecmwf_ifs | 2024-12-15T12:00 | ok | 24 | 24 | 24 | 1.6 | -1.47 |
| 2024-12-18 | d0 | ecmwf_ifs | 2024-12-17T06:00 | ok | 19 | 19 | 19 | 0.65 | -0.38 |
| 2024-12-18 | d1 | ecmwf_ifs | 2024-12-16T12:00 | ok | 24 | 24 | 24 | 1.2 | -0.32 |
| 2024-12-19 | d0 | ecmwf_ifs | 2024-12-18T06:00 | ok | 19 | 19 | 19 | 0.69 | -0.53 |
| 2024-12-19 | d1 | ecmwf_ifs | 2024-12-17T12:00 | ok | 24 | 24 | 24 | 0.71 | -0.49 |
| 2024-12-20 | d0 | ecmwf_ifs | 2024-12-19T06:00 | ok | 19 | 19 | 19 | 0.96 | -0.77 |
| 2024-12-20 | d1 | ecmwf_ifs | 2024-12-18T12:00 | ok | 24 | 24 | 24 | 1.17 | -0.46 |
| 2024-12-21 | d0 | ecmwf_ifs | 2024-12-20T06:00 | ok | 19 | 19 | 19 | 1.14 | -1.08 |
| 2024-12-21 | d1 | ecmwf_ifs | 2024-12-19T12:00 | ok | 24 | 24 | 24 | 1.16 | -1.07 |
| 2024-12-22 | d0 | ecmwf_ifs | 2024-12-21T06:00 | ok | 19 | 19 | 19 | 1.68 | -1.61 |
| 2024-12-22 | d1 | ecmwf_ifs | 2024-12-20T12:00 | ok | 24 | 24 | 24 | 1.54 | -1.27 |
| 2024-12-23 | d0 | ecmwf_ifs | 2024-12-22T06:00 | ok | 19 | 19 | 19 | 1.93 | -1.85 |
| 2024-12-23 | d1 | ecmwf_ifs | 2024-12-21T12:00 | ok | 24 | 24 | 24 | 1.8 | -1.74 |
| 2024-12-24 | d0 | ecmwf_ifs | 2024-12-23T06:00 | ok | 19 | 19 | 19 | 1.78 | -1.53 |
| 2024-12-24 | d1 | ecmwf_ifs | 2024-12-22T12:00 | ok | 24 | 24 | 24 | 1.96 | -0.38 |
| 2024-12-25 | d0 | ecmwf_ifs | 2024-12-24T06:00 | ok | 19 | 19 | 19 | 1.1 | -1.1 |
| 2024-12-25 | d1 | ecmwf_ifs | 2024-12-23T12:00 | ok | 24 | 24 | 24 | 1.55 | -1.55 |
| 2024-12-26 | d0 | ecmwf_ifs | 2024-12-25T06:00 | ok | 19 | 19 | 19 | 0.63 | -0.57 |
| 2024-12-26 | d1 | ecmwf_ifs | 2024-12-24T12:00 | ok | 24 | 24 | 24 | 0.52 | -0.25 |
| 2024-12-27 | d0 | ecmwf_ifs | 2024-12-26T06:00 | ok | 19 | 19 | 19 | 0.91 | -0.72 |
| 2024-12-27 | d1 | ecmwf_ifs | 2024-12-25T12:00 | ok | 24 | 24 | 24 | 0.65 | -0.37 |
| 2024-12-28 | d0 | ecmwf_ifs | 2024-12-27T06:00 | ok | 19 | 19 | 19 | 0.67 | -0.11 |
| 2024-12-28 | d1 | ecmwf_ifs | 2024-12-26T12:00 | ok | 24 | 24 | 24 | 1.66 | -1.05 |
| 2024-12-29 | d0 | ecmwf_ifs | 2024-12-28T06:00 | ok | 19 | 19 | 19 | 1.25 | 0.32 |
| 2024-12-29 | d1 | ecmwf_ifs | 2024-12-27T12:00 | ok | 24 | 24 | 24 | 0.93 | 0.23 |
| 2024-12-30 | d0 | ecmwf_ifs | 2024-12-29T06:00 | ok | 19 | 19 | 19 | 1.84 | 0.53 |
| 2024-12-30 | d1 | ecmwf_ifs | 2024-12-28T12:00 | ok | 24 | 24 | 24 | 1.84 | 0.12 |
| 2024-12-31 | d0 | ecmwf_ifs | 2024-12-30T06:00 | ok | 19 | 19 | 19 | 1.85 | -1.79 |
| 2024-12-31 | d1 | ecmwf_ifs | 2024-12-29T12:00 | ok | 24 | 24 | 24 | 1.88 | -1.77 |
| 2025-01-01 | d0 | ecmwf_ifs | 2024-12-31T06:00 | ok | 19 | 19 | 19 | 1.13 | -0.72 |
| 2025-01-01 | d1 | ecmwf_ifs | 2024-12-30T12:00 | ok | 24 | 24 | 24 | 1.18 | -1.18 |
| 2025-01-02 | d0 | ecmwf_ifs | 2025-01-01T06:00 | ok | 19 | 19 | 19 | 1.51 | -1.33 |
| 2025-01-02 | d1 | ecmwf_ifs | 2024-12-31T12:00 | ok | 24 | 24 | 24 | 2.64 | -2.54 |
| 2025-01-03 | d0 | ecmwf_ifs | 2025-01-02T06:00 | ok | 19 | 19 | 19 | 1.82 | -1.61 |
| 2025-01-03 | d1 | ecmwf_ifs | 2025-01-01T12:00 | ok | 24 | 24 | 24 | 2.22 | -1.18 |
| 2025-01-04 | d0 | ecmwf_ifs | 2025-01-03T06:00 | ok | 19 | 19 | 19 | 1.53 | -1.53 |
| 2025-01-04 | d1 | ecmwf_ifs | 2025-01-02T12:00 | ok | 24 | 24 | 24 | 1.38 | -1.37 |
| 2025-01-05 | d0 | ecmwf_ifs | 2025-01-04T06:00 | ok | 19 | 19 | 19 | 1.01 | -0.75 |
| 2025-01-05 | d1 | ecmwf_ifs | 2025-01-03T12:00 | ok | 24 | 24 | 24 | 1.24 | -0.31 |
| 2025-01-06 | d0 | ecmwf_ifs | 2025-01-05T06:00 | ok | 19 | 19 | 19 | 0.84 | -0.59 |
| 2025-01-06 | d1 | ecmwf_ifs | 2025-01-04T12:00 | ok | 24 | 24 | 24 | 0.96 | -0.46 |
| 2025-01-07 | d0 | ecmwf_ifs | 2025-01-06T06:00 | ok | 19 | 19 | 19 | 1.18 | -0.3 |
| 2025-01-07 | d1 | ecmwf_ifs | 2025-01-05T12:00 | ok | 24 | 24 | 24 | 0.87 | 0.43 |
| 2025-01-08 | d0 | ecmwf_ifs | 2025-01-07T06:00 | ok | 19 | 19 | 19 | 1.76 | -1.69 |
| 2025-01-08 | d1 | ecmwf_ifs | 2025-01-06T12:00 | ok | 24 | 24 | 24 | 1.58 | -1.42 |
| 2025-01-09 | d0 | ecmwf_ifs | 2025-01-08T06:00 | ok | 19 | 19 | 19 | 1.91 | 0.63 |
| 2025-01-09 | d1 | ecmwf_ifs | 2025-01-07T12:00 | ok | 24 | 24 | 24 | 1.63 | -0.25 |
| 2025-01-10 | d0 | ecmwf_ifs | 2025-01-09T06:00 | ok | 19 | 19 | 19 | 1.33 | 0.96 |
| 2025-01-10 | d1 | ecmwf_ifs | 2025-01-08T12:00 | ok | 24 | 24 | 24 | 0.92 | 0.68 |
| 2025-01-11 | d0 | ecmwf_ifs | 2025-01-10T06:00 | ok | 19 | 19 | 19 | 2.09 | -2.07 |
| 2025-01-11 | d1 | ecmwf_ifs | 2025-01-09T12:00 | ok | 24 | 24 | 24 | 1.82 | -1.72 |
| 2025-01-12 | d0 | ecmwf_ifs | 2025-01-11T06:00 | ok | 19 | 19 | 19 | 2.01 | -2.01 |
| 2025-01-12 | d1 | ecmwf_ifs | 2025-01-10T12:00 | ok | 24 | 24 | 24 | 1.47 | -1.47 |
| 2025-01-13 | d0 | ecmwf_ifs | 2025-01-12T06:00 | ok | 19 | 19 | 19 | 1.76 | -1.76 |
| 2025-01-13 | d1 | ecmwf_ifs | 2025-01-11T12:00 | ok | 24 | 24 | 24 | 1.63 | -1.63 |
| 2025-01-14 | d0 | ecmwf_ifs | 2025-01-13T06:00 | ok | 19 | 19 | 19 | 1.46 | -1.34 |
| 2025-01-14 | d1 | ecmwf_ifs | 2025-01-12T12:00 | ok | 24 | 24 | 24 | 2 | -1.93 |
| 2025-01-15 | d0 | ecmwf_ifs | 2025-01-14T06:00 | ok | 19 | 19 | 19 | 3.32 | -2.94 |
| 2025-01-15 | d1 | ecmwf_ifs | 2025-01-13T12:00 | ok | 24 | 24 | 24 | 3.08 | -2.98 |
| 2025-01-16 | d0 | ecmwf_ifs | 2025-01-15T06:00 | ok | 19 | 19 | 19 | 0.91 | -0.77 |
| 2025-01-16 | d1 | ecmwf_ifs | 2025-01-14T12:00 | ok | 24 | 24 | 24 | 1.03 | -0.73 |
| 2025-01-17 | d0 | ecmwf_ifs | 2025-01-16T06:00 | ok | 19 | 19 | 19 | 2.09 | -1.95 |
| 2025-01-17 | d1 | ecmwf_ifs | 2025-01-15T12:00 | ok | 24 | 24 | 24 | 1.41 | -0.61 |
| 2025-01-18 | d0 | ecmwf_ifs | 2025-01-17T06:00 | ok | 19 | 19 | 19 | 1.61 | -1.08 |
| 2025-01-18 | d1 | ecmwf_ifs | 2025-01-16T12:00 | ok | 24 | 24 | 24 | 0.94 | -0.4 |
| 2025-01-19 | d0 | ecmwf_ifs | 2025-01-18T06:00 | ok | 19 | 19 | 19 | 1.31 | -1.31 |
| 2025-01-19 | d1 | ecmwf_ifs | 2025-01-17T12:00 | ok | 24 | 24 | 24 | 1.41 | -1.41 |
| 2025-01-20 | d0 | ecmwf_ifs | 2025-01-19T06:00 | ok | 19 | 19 | 19 | 1.52 | -1.52 |
| 2025-01-20 | d1 | ecmwf_ifs | 2025-01-18T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-01-21 | d0 | ecmwf_ifs | 2025-01-20T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-01-21 | d1 | ecmwf_ifs | 2025-01-19T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-01-22 | d0 | ecmwf_ifs | 2025-01-21T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-01-22 | d1 | ecmwf_ifs | 2025-01-20T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-01-23 | d0 | ecmwf_ifs | 2025-01-22T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-01-23 | d1 | ecmwf_ifs | 2025-01-21T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-01-24 | d0 | ecmwf_ifs | 2025-01-23T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-01-24 | d1 | ecmwf_ifs | 2025-01-22T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-01-25 | d0 | ecmwf_ifs | 2025-01-24T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-01-25 | d1 | ecmwf_ifs | 2025-01-23T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-01-26 | d0 | ecmwf_ifs | 2025-01-25T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-01-26 | d1 | ecmwf_ifs | 2025-01-24T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-01-27 | d0 | ecmwf_ifs | 2025-01-26T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-01-27 | d1 | ecmwf_ifs | 2025-01-25T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-01-28 | d0 | ecmwf_ifs | 2025-01-27T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-01-28 | d1 | ecmwf_ifs | 2025-01-26T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-01-29 | d0 | ecmwf_ifs | 2025-01-28T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-01-29 | d1 | ecmwf_ifs | 2025-01-27T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-01-30 | d0 | ecmwf_ifs | 2025-01-29T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-01-30 | d1 | ecmwf_ifs | 2025-01-28T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-01-31 | d0 | ecmwf_ifs | 2025-01-30T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-01-31 | d1 | ecmwf_ifs | 2025-01-29T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-01 | d0 | ecmwf_ifs | 2025-01-31T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-01 | d1 | ecmwf_ifs | 2025-01-30T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-02 | d0 | ecmwf_ifs | 2025-02-01T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-02 | d1 | ecmwf_ifs | 2025-01-31T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-03 | d0 | ecmwf_ifs | 2025-02-02T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-03 | d1 | ecmwf_ifs | 2025-02-01T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-04 | d0 | ecmwf_ifs | 2025-02-03T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-04 | d1 | ecmwf_ifs | 2025-02-02T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-05 | d0 | ecmwf_ifs | 2025-02-04T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-05 | d1 | ecmwf_ifs | 2025-02-03T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-06 | d0 | ecmwf_ifs | 2025-02-05T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-06 | d1 | ecmwf_ifs | 2025-02-04T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-07 | d0 | ecmwf_ifs | 2025-02-06T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-07 | d1 | ecmwf_ifs | 2025-02-05T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-08 | d0 | ecmwf_ifs | 2025-02-07T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-08 | d1 | ecmwf_ifs | 2025-02-06T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-09 | d0 | ecmwf_ifs | 2025-02-08T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-09 | d1 | ecmwf_ifs | 2025-02-07T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-10 | d0 | ecmwf_ifs | 2025-02-09T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-10 | d1 | ecmwf_ifs | 2025-02-08T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-11 | d0 | ecmwf_ifs | 2025-02-10T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-11 | d1 | ecmwf_ifs | 2025-02-09T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-12 | d0 | ecmwf_ifs | 2025-02-11T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-12 | d1 | ecmwf_ifs | 2025-02-10T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-13 | d0 | ecmwf_ifs | 2025-02-12T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-13 | d1 | ecmwf_ifs | 2025-02-11T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-14 | d0 | ecmwf_ifs | 2025-02-13T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-14 | d1 | ecmwf_ifs | 2025-02-12T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-15 | d0 | ecmwf_ifs | 2025-02-14T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-15 | d1 | ecmwf_ifs | 2025-02-13T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-16 | d0 | ecmwf_ifs | 2025-02-15T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-16 | d1 | ecmwf_ifs | 2025-02-14T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-17 | d0 | ecmwf_ifs | 2025-02-16T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-17 | d1 | ecmwf_ifs | 2025-02-15T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-18 | d0 | ecmwf_ifs | 2025-02-17T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-18 | d1 | ecmwf_ifs | 2025-02-16T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-19 | d0 | ecmwf_ifs | 2025-02-18T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-19 | d1 | ecmwf_ifs | 2025-02-17T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-20 | d0 | ecmwf_ifs | 2025-02-19T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-20 | d1 | ecmwf_ifs | 2025-02-18T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-21 | d0 | ecmwf_ifs | 2025-02-20T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-21 | d1 | ecmwf_ifs | 2025-02-19T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-22 | d0 | ecmwf_ifs | 2025-02-21T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-22 | d1 | ecmwf_ifs | 2025-02-20T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-23 | d0 | ecmwf_ifs | 2025-02-22T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-23 | d1 | ecmwf_ifs | 2025-02-21T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-24 | d0 | ecmwf_ifs | 2025-02-23T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-24 | d1 | ecmwf_ifs | 2025-02-22T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-25 | d0 | ecmwf_ifs | 2025-02-24T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-25 | d1 | ecmwf_ifs | 2025-02-23T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-26 | d0 | ecmwf_ifs | 2025-02-25T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-26 | d1 | ecmwf_ifs | 2025-02-24T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-27 | d0 | ecmwf_ifs | 2025-02-26T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-27 | d1 | ecmwf_ifs | 2025-02-25T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-28 | d0 | ecmwf_ifs | 2025-02-27T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-02-28 | d1 | ecmwf_ifs | 2025-02-26T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-01 | d0 | ecmwf_ifs | 2025-02-28T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-01 | d1 | ecmwf_ifs | 2025-02-27T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-02 | d0 | ecmwf_ifs | 2025-03-01T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-02 | d1 | ecmwf_ifs | 2025-02-28T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-03 | d0 | ecmwf_ifs | 2025-03-02T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-03 | d1 | ecmwf_ifs | 2025-03-01T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-04 | d0 | ecmwf_ifs | 2025-03-03T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-04 | d1 | ecmwf_ifs | 2025-03-02T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-05 | d0 | ecmwf_ifs | 2025-03-04T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-05 | d1 | ecmwf_ifs | 2025-03-03T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-06 | d0 | ecmwf_ifs | 2025-03-05T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-06 | d1 | ecmwf_ifs | 2025-03-04T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-07 | d0 | ecmwf_ifs | 2025-03-06T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-07 | d1 | ecmwf_ifs | 2025-03-05T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-08 | d0 | ecmwf_ifs | 2025-03-07T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-08 | d1 | ecmwf_ifs | 2025-03-06T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-09 | d0 | ecmwf_ifs | 2025-03-08T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-09 | d1 | ecmwf_ifs | 2025-03-07T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-10 | d0 | ecmwf_ifs | 2025-03-09T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-10 | d1 | ecmwf_ifs | 2025-03-08T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-11 | d0 | ecmwf_ifs | 2025-03-10T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-11 | d1 | ecmwf_ifs | 2025-03-09T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-12 | d0 | ecmwf_ifs | 2025-03-11T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-12 | d1 | ecmwf_ifs | 2025-03-10T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-13 | d0 | ecmwf_ifs | 2025-03-12T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-13 | d1 | ecmwf_ifs | 2025-03-11T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-14 | d0 | ecmwf_ifs | 2025-03-13T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-14 | d1 | ecmwf_ifs | 2025-03-12T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-15 | d0 | ecmwf_ifs | 2025-03-14T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-15 | d1 | ecmwf_ifs | 2025-03-13T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-16 | d0 | ecmwf_ifs | 2025-03-15T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-16 | d1 | ecmwf_ifs | 2025-03-14T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-17 | d0 | ecmwf_ifs | 2025-03-16T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-17 | d1 | ecmwf_ifs | 2025-03-15T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-18 | d0 | ecmwf_ifs | 2025-03-17T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-18 | d1 | ecmwf_ifs | 2025-03-16T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-19 | d0 | ecmwf_ifs | 2025-03-18T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-19 | d1 | ecmwf_ifs | 2025-03-17T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-20 | d0 | ecmwf_ifs | 2025-03-19T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-20 | d1 | ecmwf_ifs | 2025-03-18T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-21 | d0 | ecmwf_ifs | 2025-03-20T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-21 | d1 | ecmwf_ifs | 2025-03-19T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-22 | d0 | ecmwf_ifs | 2025-03-21T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-22 | d1 | ecmwf_ifs | 2025-03-20T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-23 | d0 | ecmwf_ifs | 2025-03-22T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-23 | d1 | ecmwf_ifs | 2025-03-21T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-24 | d0 | ecmwf_ifs | 2025-03-23T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-24 | d1 | ecmwf_ifs | 2025-03-22T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-25 | d0 | ecmwf_ifs | 2025-03-24T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-25 | d1 | ecmwf_ifs | 2025-03-23T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-26 | d0 | ecmwf_ifs | 2025-03-25T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-26 | d1 | ecmwf_ifs | 2025-03-24T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-27 | d0 | ecmwf_ifs | 2025-03-26T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-27 | d1 | ecmwf_ifs | 2025-03-25T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-28 | d0 | ecmwf_ifs | 2025-03-27T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-28 | d1 | ecmwf_ifs | 2025-03-26T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-29 | d0 | ecmwf_ifs | 2025-03-28T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-29 | d1 | ecmwf_ifs | 2025-03-27T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-30 | d0 | ecmwf_ifs | 2025-03-29T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-30 | d1 | ecmwf_ifs | 2025-03-28T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-31 | d0 | ecmwf_ifs | 2025-03-30T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-03-31 | d1 | ecmwf_ifs | 2025-03-29T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-01 | d0 | ecmwf_ifs | 2025-09-30T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-01 | d1 | ecmwf_ifs | 2025-09-29T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-02 | d0 | ecmwf_ifs | 2025-10-01T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-02 | d1 | ecmwf_ifs | 2025-09-30T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-03 | d0 | ecmwf_ifs | 2025-10-02T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-03 | d1 | ecmwf_ifs | 2025-10-01T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-04 | d0 | ecmwf_ifs | 2025-10-03T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-04 | d1 | ecmwf_ifs | 2025-10-02T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-05 | d0 | ecmwf_ifs | 2025-10-04T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-05 | d1 | ecmwf_ifs | 2025-10-03T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-06 | d0 | ecmwf_ifs | 2025-10-05T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-06 | d1 | ecmwf_ifs | 2025-10-04T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-07 | d0 | ecmwf_ifs | 2025-10-06T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-07 | d1 | ecmwf_ifs | 2025-10-05T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-08 | d0 | ecmwf_ifs | 2025-10-07T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-08 | d1 | ecmwf_ifs | 2025-10-06T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-09 | d0 | ecmwf_ifs | 2025-10-08T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-09 | d1 | ecmwf_ifs | 2025-10-07T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-10 | d0 | ecmwf_ifs | 2025-10-09T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-10 | d1 | ecmwf_ifs | 2025-10-08T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-11 | d0 | ecmwf_ifs | 2025-10-10T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-11 | d1 | ecmwf_ifs | 2025-10-09T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-12 | d0 | ecmwf_ifs | 2025-10-11T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-12 | d1 | ecmwf_ifs | 2025-10-10T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-13 | d0 | ecmwf_ifs | 2025-10-12T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-13 | d1 | ecmwf_ifs | 2025-10-11T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-14 | d0 | ecmwf_ifs | 2025-10-13T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-14 | d1 | ecmwf_ifs | 2025-10-12T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-15 | d0 | ecmwf_ifs | 2025-10-14T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-15 | d1 | ecmwf_ifs | 2025-10-13T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-16 | d0 | ecmwf_ifs | 2025-10-15T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-16 | d1 | ecmwf_ifs | 2025-10-14T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-17 | d0 | ecmwf_ifs | 2025-10-16T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-17 | d1 | ecmwf_ifs | 2025-10-15T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-18 | d0 | ecmwf_ifs | 2025-10-17T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-18 | d1 | ecmwf_ifs | 2025-10-16T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-19 | d0 | ecmwf_ifs | 2025-10-18T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-19 | d1 | ecmwf_ifs | 2025-10-17T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-20 | d0 | ecmwf_ifs | 2025-10-19T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-20 | d1 | ecmwf_ifs | 2025-10-18T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-21 | d0 | ecmwf_ifs | 2025-10-20T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-21 | d1 | ecmwf_ifs | 2025-10-19T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-22 | d0 | ecmwf_ifs | 2025-10-21T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-22 | d1 | ecmwf_ifs | 2025-10-20T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-23 | d0 | ecmwf_ifs | 2025-10-22T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-23 | d1 | ecmwf_ifs | 2025-10-21T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-24 | d0 | ecmwf_ifs | 2025-10-23T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-24 | d1 | ecmwf_ifs | 2025-10-22T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-25 | d0 | ecmwf_ifs | 2025-10-24T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-25 | d1 | ecmwf_ifs | 2025-10-23T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-26 | d0 | ecmwf_ifs | 2025-10-25T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-26 | d1 | ecmwf_ifs | 2025-10-24T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-27 | d0 | ecmwf_ifs | 2025-10-26T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-27 | d1 | ecmwf_ifs | 2025-10-25T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-28 | d0 | ecmwf_ifs | 2025-10-27T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-28 | d1 | ecmwf_ifs | 2025-10-26T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-29 | d0 | ecmwf_ifs | 2025-10-28T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-29 | d1 | ecmwf_ifs | 2025-10-27T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-30 | d0 | ecmwf_ifs | 2025-10-29T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-30 | d1 | ecmwf_ifs | 2025-10-28T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-31 | d0 | ecmwf_ifs | 2025-10-30T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-10-31 | d1 | ecmwf_ifs | 2025-10-29T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-01 | d0 | ecmwf_ifs | 2025-10-31T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-01 | d1 | ecmwf_ifs | 2025-10-30T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-02 | d0 | ecmwf_ifs | 2025-11-01T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-02 | d1 | ecmwf_ifs | 2025-10-31T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-03 | d0 | ecmwf_ifs | 2025-11-02T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-03 | d1 | ecmwf_ifs | 2025-11-01T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-04 | d0 | ecmwf_ifs | 2025-11-03T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-04 | d1 | ecmwf_ifs | 2025-11-02T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-05 | d0 | ecmwf_ifs | 2025-11-04T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-05 | d1 | ecmwf_ifs | 2025-11-03T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-06 | d0 | ecmwf_ifs | 2025-11-05T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-06 | d1 | ecmwf_ifs | 2025-11-04T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-07 | d0 | ecmwf_ifs | 2025-11-06T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-07 | d1 | ecmwf_ifs | 2025-11-05T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-08 | d0 | ecmwf_ifs | 2025-11-07T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-08 | d1 | ecmwf_ifs | 2025-11-06T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-09 | d0 | ecmwf_ifs | 2025-11-08T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-09 | d1 | ecmwf_ifs | 2025-11-07T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-10 | d0 | ecmwf_ifs | 2025-11-09T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-10 | d1 | ecmwf_ifs | 2025-11-08T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-11 | d0 | ecmwf_ifs | 2025-11-10T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-11 | d1 | ecmwf_ifs | 2025-11-09T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-12 | d0 | ecmwf_ifs | 2025-11-11T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-12 | d1 | ecmwf_ifs | 2025-11-10T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-13 | d0 | ecmwf_ifs | 2025-11-12T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-13 | d1 | ecmwf_ifs | 2025-11-11T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-14 | d0 | ecmwf_ifs | 2025-11-13T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-14 | d1 | ecmwf_ifs | 2025-11-12T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-15 | d0 | ecmwf_ifs | 2025-11-14T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-15 | d1 | ecmwf_ifs | 2025-11-13T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-16 | d0 | ecmwf_ifs | 2025-11-15T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-16 | d1 | ecmwf_ifs | 2025-11-14T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-17 | d0 | ecmwf_ifs | 2025-11-16T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-17 | d1 | ecmwf_ifs | 2025-11-15T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-18 | d0 | ecmwf_ifs | 2025-11-17T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-18 | d1 | ecmwf_ifs | 2025-11-16T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-19 | d0 | ecmwf_ifs | 2025-11-18T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-19 | d1 | ecmwf_ifs | 2025-11-17T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-20 | d0 | ecmwf_ifs | 2025-11-19T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-20 | d1 | ecmwf_ifs | 2025-11-18T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-21 | d0 | ecmwf_ifs | 2025-11-20T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-21 | d1 | ecmwf_ifs | 2025-11-19T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-22 | d0 | ecmwf_ifs | 2025-11-21T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-22 | d1 | ecmwf_ifs | 2025-11-20T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-23 | d0 | ecmwf_ifs | 2025-11-22T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-23 | d1 | ecmwf_ifs | 2025-11-21T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-24 | d0 | ecmwf_ifs | 2025-11-23T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-24 | d1 | ecmwf_ifs | 2025-11-22T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-25 | d0 | ecmwf_ifs | 2025-11-24T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-25 | d1 | ecmwf_ifs | 2025-11-23T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-26 | d0 | ecmwf_ifs | 2025-11-25T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-26 | d1 | ecmwf_ifs | 2025-11-24T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-27 | d0 | ecmwf_ifs | 2025-11-26T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-27 | d1 | ecmwf_ifs | 2025-11-25T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-28 | d0 | ecmwf_ifs | 2025-11-27T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-28 | d1 | ecmwf_ifs | 2025-11-26T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-29 | d0 | ecmwf_ifs | 2025-11-28T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-29 | d1 | ecmwf_ifs | 2025-11-27T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-30 | d0 | ecmwf_ifs | 2025-11-29T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-11-30 | d1 | ecmwf_ifs | 2025-11-28T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-01 | d0 | ecmwf_ifs | 2025-11-30T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-01 | d1 | ecmwf_ifs | 2025-11-29T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-02 | d0 | ecmwf_ifs | 2025-12-01T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-02 | d1 | ecmwf_ifs | 2025-11-30T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-03 | d0 | ecmwf_ifs | 2025-12-02T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-03 | d1 | ecmwf_ifs | 2025-12-01T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-04 | d0 | ecmwf_ifs | 2025-12-03T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-04 | d1 | ecmwf_ifs | 2025-12-02T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-05 | d0 | ecmwf_ifs | 2025-12-04T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-05 | d1 | ecmwf_ifs | 2025-12-03T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-06 | d0 | ecmwf_ifs | 2025-12-05T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-06 | d1 | ecmwf_ifs | 2025-12-04T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-07 | d0 | ecmwf_ifs | 2025-12-06T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-07 | d1 | ecmwf_ifs | 2025-12-05T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-08 | d0 | ecmwf_ifs | 2025-12-07T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-08 | d1 | ecmwf_ifs | 2025-12-06T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-09 | d0 | ecmwf_ifs | 2025-12-08T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-09 | d1 | ecmwf_ifs | 2025-12-07T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-10 | d0 | ecmwf_ifs | 2025-12-09T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-10 | d1 | ecmwf_ifs | 2025-12-08T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-11 | d0 | ecmwf_ifs | 2025-12-10T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-11 | d1 | ecmwf_ifs | 2025-12-09T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-12 | d0 | ecmwf_ifs | 2025-12-11T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-12 | d1 | ecmwf_ifs | 2025-12-10T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-13 | d0 | ecmwf_ifs | 2025-12-12T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-13 | d1 | ecmwf_ifs | 2025-12-11T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-14 | d0 | ecmwf_ifs | 2025-12-13T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-14 | d1 | ecmwf_ifs | 2025-12-12T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-15 | d0 | ecmwf_ifs | 2025-12-14T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-15 | d1 | ecmwf_ifs | 2025-12-13T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-16 | d0 | ecmwf_ifs | 2025-12-15T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-16 | d1 | ecmwf_ifs | 2025-12-14T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-17 | d0 | ecmwf_ifs | 2025-12-16T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-17 | d1 | ecmwf_ifs | 2025-12-15T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-18 | d0 | ecmwf_ifs | 2025-12-17T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-18 | d1 | ecmwf_ifs | 2025-12-16T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-19 | d0 | ecmwf_ifs | 2025-12-18T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-19 | d1 | ecmwf_ifs | 2025-12-17T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-20 | d0 | ecmwf_ifs | 2025-12-19T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-20 | d1 | ecmwf_ifs | 2025-12-18T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-21 | d0 | ecmwf_ifs | 2025-12-20T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-21 | d1 | ecmwf_ifs | 2025-12-19T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-22 | d0 | ecmwf_ifs | 2025-12-21T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-22 | d1 | ecmwf_ifs | 2025-12-20T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-23 | d0 | ecmwf_ifs | 2025-12-22T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-23 | d1 | ecmwf_ifs | 2025-12-21T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-24 | d0 | ecmwf_ifs | 2025-12-23T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-24 | d1 | ecmwf_ifs | 2025-12-22T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-25 | d0 | ecmwf_ifs | 2025-12-24T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-25 | d1 | ecmwf_ifs | 2025-12-23T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-26 | d0 | ecmwf_ifs | 2025-12-25T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-26 | d1 | ecmwf_ifs | 2025-12-24T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-27 | d0 | ecmwf_ifs | 2025-12-26T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-27 | d1 | ecmwf_ifs | 2025-12-25T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-28 | d0 | ecmwf_ifs | 2025-12-27T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-28 | d1 | ecmwf_ifs | 2025-12-26T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-29 | d0 | ecmwf_ifs | 2025-12-28T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-29 | d1 | ecmwf_ifs | 2025-12-27T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-30 | d0 | ecmwf_ifs | 2025-12-29T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-30 | d1 | ecmwf_ifs | 2025-12-28T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-31 | d0 | ecmwf_ifs | 2025-12-30T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2025-12-31 | d1 | ecmwf_ifs | 2025-12-29T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-01 | d0 | ecmwf_ifs | 2025-12-31T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-01 | d1 | ecmwf_ifs | 2025-12-30T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-02 | d0 | ecmwf_ifs | 2026-01-01T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-02 | d1 | ecmwf_ifs | 2025-12-31T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-03 | d0 | ecmwf_ifs | 2026-01-02T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-03 | d1 | ecmwf_ifs | 2026-01-01T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-04 | d0 | ecmwf_ifs | 2026-01-03T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-04 | d1 | ecmwf_ifs | 2026-01-02T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-05 | d0 | ecmwf_ifs | 2026-01-04T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-05 | d1 | ecmwf_ifs | 2026-01-03T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-06 | d0 | ecmwf_ifs | 2026-01-05T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-06 | d1 | ecmwf_ifs | 2026-01-04T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-07 | d0 | ecmwf_ifs | 2026-01-06T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-07 | d1 | ecmwf_ifs | 2026-01-05T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-08 | d0 | ecmwf_ifs | 2026-01-07T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-08 | d1 | ecmwf_ifs | 2026-01-06T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-09 | d0 | ecmwf_ifs | 2026-01-08T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-09 | d1 | ecmwf_ifs | 2026-01-07T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-10 | d0 | ecmwf_ifs | 2026-01-09T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-10 | d1 | ecmwf_ifs | 2026-01-08T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-11 | d0 | ecmwf_ifs | 2026-01-10T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-11 | d1 | ecmwf_ifs | 2026-01-09T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-12 | d0 | ecmwf_ifs | 2026-01-11T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-12 | d1 | ecmwf_ifs | 2026-01-10T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-13 | d0 | ecmwf_ifs | 2026-01-12T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-13 | d1 | ecmwf_ifs | 2026-01-11T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-14 | d0 | ecmwf_ifs | 2026-01-13T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-14 | d1 | ecmwf_ifs | 2026-01-12T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-15 | d0 | ecmwf_ifs | 2026-01-14T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-15 | d1 | ecmwf_ifs | 2026-01-13T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-16 | d0 | ecmwf_ifs | 2026-01-15T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-16 | d1 | ecmwf_ifs | 2026-01-14T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-17 | d0 | ecmwf_ifs | 2026-01-16T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-17 | d1 | ecmwf_ifs | 2026-01-15T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-18 | d0 | ecmwf_ifs | 2026-01-17T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-18 | d1 | ecmwf_ifs | 2026-01-16T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-19 | d0 | ecmwf_ifs | 2026-01-18T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-19 | d1 | ecmwf_ifs | 2026-01-17T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-20 | d0 | ecmwf_ifs | 2026-01-19T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-20 | d1 | ecmwf_ifs | 2026-01-18T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-21 | d0 | ecmwf_ifs | 2026-01-20T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-21 | d1 | ecmwf_ifs | 2026-01-19T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-22 | d0 | ecmwf_ifs | 2026-01-21T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-22 | d1 | ecmwf_ifs | 2026-01-20T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-23 | d0 | ecmwf_ifs | 2026-01-22T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-23 | d1 | ecmwf_ifs | 2026-01-21T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-24 | d0 | ecmwf_ifs | 2026-01-23T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-24 | d1 | ecmwf_ifs | 2026-01-22T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-25 | d0 | ecmwf_ifs | 2026-01-24T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-25 | d1 | ecmwf_ifs | 2026-01-23T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-26 | d0 | ecmwf_ifs | 2026-01-25T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-26 | d1 | ecmwf_ifs | 2026-01-24T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-27 | d0 | ecmwf_ifs | 2026-01-26T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-27 | d1 | ecmwf_ifs | 2026-01-25T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-28 | d0 | ecmwf_ifs | 2026-01-27T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-28 | d1 | ecmwf_ifs | 2026-01-26T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-29 | d0 | ecmwf_ifs | 2026-01-28T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-29 | d1 | ecmwf_ifs | 2026-01-27T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-30 | d0 | ecmwf_ifs | 2026-01-29T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-30 | d1 | ecmwf_ifs | 2026-01-28T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-31 | d0 | ecmwf_ifs | 2026-01-30T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-01-31 | d1 | ecmwf_ifs | 2026-01-29T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-01 | d0 | ecmwf_ifs | 2026-01-31T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-01 | d1 | ecmwf_ifs | 2026-01-30T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-02 | d0 | ecmwf_ifs | 2026-02-01T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-02 | d1 | ecmwf_ifs | 2026-01-31T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-03 | d0 | ecmwf_ifs | 2026-02-02T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-03 | d1 | ecmwf_ifs | 2026-02-01T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-04 | d0 | ecmwf_ifs | 2026-02-03T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-04 | d1 | ecmwf_ifs | 2026-02-02T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-05 | d0 | ecmwf_ifs | 2026-02-04T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-05 | d1 | ecmwf_ifs | 2026-02-03T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-06 | d0 | ecmwf_ifs | 2026-02-05T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-06 | d1 | ecmwf_ifs | 2026-02-04T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-07 | d0 | ecmwf_ifs | 2026-02-06T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-07 | d1 | ecmwf_ifs | 2026-02-05T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-08 | d0 | ecmwf_ifs | 2026-02-07T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-08 | d1 | ecmwf_ifs | 2026-02-06T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-09 | d0 | ecmwf_ifs | 2026-02-08T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-09 | d1 | ecmwf_ifs | 2026-02-07T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-10 | d0 | ecmwf_ifs | 2026-02-09T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-10 | d1 | ecmwf_ifs | 2026-02-08T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-11 | d0 | ecmwf_ifs | 2026-02-10T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-11 | d1 | ecmwf_ifs | 2026-02-09T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-12 | d0 | ecmwf_ifs | 2026-02-11T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-12 | d1 | ecmwf_ifs | 2026-02-10T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-13 | d0 | ecmwf_ifs | 2026-02-12T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-13 | d1 | ecmwf_ifs | 2026-02-11T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-14 | d0 | ecmwf_ifs | 2026-02-13T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-14 | d1 | ecmwf_ifs | 2026-02-12T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-15 | d0 | ecmwf_ifs | 2026-02-14T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-15 | d1 | ecmwf_ifs | 2026-02-13T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-16 | d0 | ecmwf_ifs | 2026-02-15T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-16 | d1 | ecmwf_ifs | 2026-02-14T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-17 | d0 | ecmwf_ifs | 2026-02-16T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-17 | d1 | ecmwf_ifs | 2026-02-15T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-18 | d0 | ecmwf_ifs | 2026-02-17T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-18 | d1 | ecmwf_ifs | 2026-02-16T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-19 | d0 | ecmwf_ifs | 2026-02-18T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-19 | d1 | ecmwf_ifs | 2026-02-17T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-20 | d0 | ecmwf_ifs | 2026-02-19T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-20 | d1 | ecmwf_ifs | 2026-02-18T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-21 | d0 | ecmwf_ifs | 2026-02-20T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-21 | d1 | ecmwf_ifs | 2026-02-19T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-22 | d0 | ecmwf_ifs | 2026-02-21T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-22 | d1 | ecmwf_ifs | 2026-02-20T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-23 | d0 | ecmwf_ifs | 2026-02-22T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-23 | d1 | ecmwf_ifs | 2026-02-21T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-24 | d0 | ecmwf_ifs | 2026-02-23T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-24 | d1 | ecmwf_ifs | 2026-02-22T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-25 | d0 | ecmwf_ifs | 2026-02-24T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-25 | d1 | ecmwf_ifs | 2026-02-23T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-26 | d0 | ecmwf_ifs | 2026-02-25T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-26 | d1 | ecmwf_ifs | 2026-02-24T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-27 | d0 | ecmwf_ifs | 2026-02-26T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-27 | d1 | ecmwf_ifs | 2026-02-25T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-28 | d0 | ecmwf_ifs | 2026-02-27T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-02-28 | d1 | ecmwf_ifs | 2026-02-26T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-01 | d0 | ecmwf_ifs | 2026-02-28T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-01 | d1 | ecmwf_ifs | 2026-02-27T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-02 | d0 | ecmwf_ifs | 2026-03-01T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-02 | d1 | ecmwf_ifs | 2026-02-28T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-03 | d0 | ecmwf_ifs | 2026-03-02T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-03 | d1 | ecmwf_ifs | 2026-03-01T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-04 | d0 | ecmwf_ifs | 2026-03-03T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-04 | d1 | ecmwf_ifs | 2026-03-02T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-05 | d0 | ecmwf_ifs | 2026-03-04T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-05 | d1 | ecmwf_ifs | 2026-03-03T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-06 | d0 | ecmwf_ifs | 2026-03-05T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-06 | d1 | ecmwf_ifs | 2026-03-04T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-07 | d0 | ecmwf_ifs | 2026-03-06T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-07 | d1 | ecmwf_ifs | 2026-03-05T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-08 | d0 | ecmwf_ifs | 2026-03-07T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-08 | d1 | ecmwf_ifs | 2026-03-06T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-09 | d0 | ecmwf_ifs | 2026-03-08T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-09 | d1 | ecmwf_ifs | 2026-03-07T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-10 | d0 | ecmwf_ifs | 2026-03-09T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-10 | d1 | ecmwf_ifs | 2026-03-08T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-11 | d0 | ecmwf_ifs | 2026-03-10T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-11 | d1 | ecmwf_ifs | 2026-03-09T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-12 | d0 | ecmwf_ifs | 2026-03-11T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-12 | d1 | ecmwf_ifs | 2026-03-10T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-13 | d0 | ecmwf_ifs | 2026-03-12T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-13 | d1 | ecmwf_ifs | 2026-03-11T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-14 | d0 | ecmwf_ifs | 2026-03-13T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-14 | d1 | ecmwf_ifs | 2026-03-12T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-15 | d0 | ecmwf_ifs | 2026-03-14T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-15 | d1 | ecmwf_ifs | 2026-03-13T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-16 | d0 | ecmwf_ifs | 2026-03-15T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-16 | d1 | ecmwf_ifs | 2026-03-14T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-17 | d0 | ecmwf_ifs | 2026-03-16T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-17 | d1 | ecmwf_ifs | 2026-03-15T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-18 | d0 | ecmwf_ifs | 2026-03-17T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-18 | d1 | ecmwf_ifs | 2026-03-16T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-19 | d0 | ecmwf_ifs | 2026-03-18T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-19 | d1 | ecmwf_ifs | 2026-03-17T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-20 | d0 | ecmwf_ifs | 2026-03-19T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-20 | d1 | ecmwf_ifs | 2026-03-18T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-21 | d0 | ecmwf_ifs | 2026-03-20T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-21 | d1 | ecmwf_ifs | 2026-03-19T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-22 | d0 | ecmwf_ifs | 2026-03-21T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-22 | d1 | ecmwf_ifs | 2026-03-20T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-23 | d0 | ecmwf_ifs | 2026-03-22T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-23 | d1 | ecmwf_ifs | 2026-03-21T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-24 | d0 | ecmwf_ifs | 2026-03-23T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-24 | d1 | ecmwf_ifs | 2026-03-22T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-25 | d0 | ecmwf_ifs | 2026-03-24T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-25 | d1 | ecmwf_ifs | 2026-03-23T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-26 | d0 | ecmwf_ifs | 2026-03-25T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-26 | d1 | ecmwf_ifs | 2026-03-24T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-27 | d0 | ecmwf_ifs | 2026-03-26T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-27 | d1 | ecmwf_ifs | 2026-03-25T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-28 | d0 | ecmwf_ifs | 2026-03-27T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-28 | d1 | ecmwf_ifs | 2026-03-26T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-29 | d0 | ecmwf_ifs | 2026-03-28T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-29 | d1 | ecmwf_ifs | 2026-03-27T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-30 | d0 | ecmwf_ifs | 2026-03-29T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-30 | d1 | ecmwf_ifs | 2026-03-28T12:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-31 | d0 | ecmwf_ifs | 2026-03-30T06:00 | not_downloaded_yet |  |  |  |  |  |
| 2026-03-31 | d1 | ecmwf_ifs | 2026-03-29T12:00 | not_downloaded_yet |  |  |  |  |  |
