# Candidate vs production backtest (Stage 2, shadow)

Generated 2026-12-08T17:44:06.612Z by `tools/backtest-candidate` (GitHub Actions). Identical inputs for both engines: the model runs each archived production record used, from the Open-Meteo Single Runs API.

Issues: 44 (43 with data). Production rules re-run on this data reproduce the archived production classes exactly for 38 of 43 issues (differences come from degraded live inputs on those days or from Single Runs vs live API data).

**Sample size:** far below the app's minimum for a skill claim (30 cases with 5 or more events per hazard). Every figure below is descriptive only.

## Per issue (day class: development / organised / hail / wind / rain)

| Day | Lead | Truth | Production | Candidate | Quality |
|---|---|---|---|---|---|
| 2026-11-16 | d0 | 1/1/1/1/0 | 2/2/0/2/1 | 2/2/2/2/2 | 3 models |
| 2026-11-17 | d0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 4 models; provider PW missing for 2 |
| 2026-11-17 | d1 | 0/0/0/0/0 | 0/0/0/0/0 | 1/1/1/1/0 | 3 models |
| 2026-11-18 | d0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 4 models; provider PW missing for 2 |
| 2026-11-18 | d1 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 4 models; provider PW missing for 2 |
| 2026-11-19 | d0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 4 models; provider PW missing for 2 |
| 2026-11-19 | d1 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 4 models; provider PW missing for 2 |
| 2026-11-20 | d0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 4 models; provider PW missing for 2 |
| 2026-11-20 | d1 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 4 models; provider PW missing for 2 |
| 2026-11-21 | d0 | ?/?/?/0/0 | 1/1/0/1/1 | 1/1/1/1/1 | 4 models; provider PW missing for 2 |
| 2026-11-21 | d1 | ?/?/?/0/0 | 1/1/0/1/1 | 1/1/1/1/1 | 4 models; provider PW missing for 2 |
| 2026-11-22 | d0 | 0/0/0/0/0 | 0/0/0/0/0 | 1/1/0/1/0 | 4 models; provider PW missing for 2 |
| 2026-11-22 | d1 | 0/0/0/0/0 | 0/0/0/0/0 | 1/1/0/1/0 | 4 models; provider PW missing for 2 |
| 2026-11-23 | d0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 4 models; provider PW missing for 2 |
| 2026-11-23 | d1 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 4 models; provider PW missing for 2 |
| 2026-11-24 | d0 | ?/?/?/0/0 | 1/1/0/1/1 | 1/1/1/1/1 | 4 models; provider PW missing for 2 |
| 2026-11-24 | d1 | ?/?/?/0/0 | 1/1/0/1/1 | 1/1/0/1/1 | 4 models; provider PW missing for 2 |
| 2026-11-25 | d0 | 0/0/0/0/0 | 1/0/0/0/1 | 2/1/1/1/2 | 4 models; provider PW missing for 2 |
| 2026-11-25 | d1 | 0/0/0/0/0 | 1/0/0/0/0 | 2/1/1/1/2 | 4 models; provider PW missing for 2 |
| 2026-11-26 | d0 | 0/0/0/0/0 | 1/0/0/0/0 | 1/0/0/1/1 | 4 models; provider PW missing for 2 |
| 2026-11-26 | d1 | 0/0/0/0/0 | 0/0/0/0/0 | 1/0/0/0/1 | 4 models; provider PW missing for 2 |
| 2026-11-27 | d0 | ?/?/?/0/0 | 2/0/0/0/1 | 2/0/1/0/2 | 4 models; provider PW missing for 2 |
| 2026-11-27 | d1 | ?/?/?/0/0 | 1/0/0/0/1 | 2/0/1/0/2 | 4 models; provider PW missing for 2 |
| 2026-11-28 | d0 | ?/?/?/0/0 | 1/1/0/1/1 | 2/1/1/1/2 | 4 models; provider PW missing for 2 |
| 2026-11-28 | d1 | ?/?/?/0/0 | 2/1/0/1/1 | 2/1/1/1/2 | 4 models; provider PW missing for 2 |
| 2026-11-29 | d0 | 1/1/?/0/1 | 3/2/0/2/2 | 3/2/2/2/2 | 4 models; provider PW missing for 2 |
| 2026-11-29 | d1 | 1/1/?/0/1 | 2/2/0/2/2 | 3/2/2/2/2 | 4 models; provider PW missing for 2 |
| 2026-11-30 | d0 | 0/0/0/0/0 | 1/1/0/1/1 | 1/1/1/1/1 | 3 models |
| 2026-11-30 | d1 | 0/0/0/0/0 | 1/0/0/0/0 | 1/1/1/1/1 | 4 models; provider PW missing for 2 |
| 2026-12-01 | d0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 3 models |
| 2026-12-01 | d1 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 4 models; provider PW missing for 2 |
| 2026-12-02 | d0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 4 models; provider PW missing for 2 |
| 2026-12-03 | d0 | 0/0/0/0/0 | 0/0/0/0/0 | 1/0/1/0/1 | 4 models; provider PW missing for 2 |
| 2026-12-03 | d1 | 0/0/0/0/0 | 1/0/0/0/0 | 1/0/1/0/1 | 4 models; provider PW missing for 2 |
| 2026-12-04 | d0 | 0/0/0/0/0 | 1/0/0/1/1 | 1/0/1/1/1 | 4 models; provider PW missing for 2 |
| 2026-12-04 | d1 | 0/0/0/0/0 | 1/0/0/1/1 | 1/0/1/1/1 | 4 models; provider PW missing for 2 |
| 2026-12-05 | d0 | ?/?/?/0/0 | 3/0/0/1/1 | 3/0/1/1/2 | 4 models; provider PW missing for 2 |
| 2026-12-05 | d1 | ?/?/?/0/0 | 2/0/0/1/1 | 2/1/1/1/2 | 4 models; provider PW missing for 2 |
| 2026-12-06 | d0 | 0/0/0/0/0 | 1/1/0/1/1 | 1/1/1/1/1 | 4 models; provider PW missing for 2 |
| 2026-12-07 | d0 | 1/1/1/0/1 | 2/1/0/1/1 | 2/1/1/1/2 | 4 models; provider PW missing for 2 |
| 2026-12-07 | d1 | 1/1/1/0/1 | 2/1/0/1/1 | 2/1/1/1/2 | 4 models; provider PW missing for 2 |
| 2026-12-08 | d0 | ?/?/?/0/0 | 1/1/0/1/0 | 1/1/1/1/1 | 4 models; provider PW missing for 2 |
| 2026-12-08 | d1 | ?/?/?/0/0 | 1/1/0/1/0 | 1/1/1/1/1 | 4 models; provider PW missing for 2 |

## Contingency at "Some" or higher (≥1) and "Elevated" or higher (≥2), all issues

| Hazard | Threshold | Engine | Hits | Misses | False alarms | Correct neg. | Events | POD | FAR | CSI |
|---|---|---|---|---|---|---|---|---|---|---|
| development | ≥1 | production | 5 | 0 | 9 | 17 | 5 | 1 | 0.64 | 0.36 |
| development | ≥1 | candidate | 5 | 0 | 14 | 12 | 5 | 1 | 0.74 | 0.26 |
| organised | ≥1 | production | 5 | 0 | 2 | 24 | 5 | 1 | 0.29 | 0.71 |
| organised | ≥1 | candidate | 5 | 0 | 8 | 18 | 5 | 1 | 0.62 | 0.38 |
| hail | ≥1 | production | 0 | 3 | 0 | 26 | 3 | 0 | – | 0 |
| hail | ≥1 | candidate | 3 | 0 | 10 | 16 | 3 | 1 | 0.77 | 0.23 |
| wind | ≥1 | production | 1 | 0 | 16 | 24 | 1 | 1 | 0.94 | 0.06 |
| wind | ≥1 | candidate | 1 | 0 | 23 | 17 | 1 | 1 | 0.96 | 0.04 |
| rain | ≥1 | production | 4 | 0 | 16 | 21 | 4 | 1 | 0.8 | 0.2 |
| rain | ≥1 | candidate | 4 | 0 | 22 | 15 | 4 | 1 | 0.85 | 0.15 |
| development | ≥2 | production | 5 | 0 | 0 | 26 | 5 | 1 | 0 | 1 |
| development | ≥2 | candidate | 5 | 0 | 2 | 24 | 5 | 1 | 0.29 | 0.71 |
| organised | ≥2 | production | 3 | 2 | 0 | 26 | 5 | 0.6 | 0 | 0.6 |
| organised | ≥2 | candidate | 3 | 2 | 0 | 26 | 5 | 0.6 | 0 | 0.6 |
| hail | ≥2 | production | 0 | 3 | 0 | 26 | 3 | 0 | – | 0 |
| hail | ≥2 | candidate | 1 | 2 | 0 | 26 | 3 | 0.33 | 0 | 0.33 |
| wind | ≥2 | production | 1 | 0 | 2 | 38 | 1 | 1 | 0.67 | 0.33 |
| wind | ≥2 | candidate | 1 | 0 | 2 | 38 | 1 | 1 | 0.67 | 0.33 |
| rain | ≥2 | production | 2 | 2 | 0 | 37 | 4 | 0.5 | 0 | 0.5 |
| rain | ≥2 | candidate | 4 | 0 | 9 | 28 | 4 | 1 | 0.69 | 0.31 |
