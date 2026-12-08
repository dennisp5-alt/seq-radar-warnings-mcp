# Candidate vs production backtest (Stage 2, shadow)

Generated 2026-12-08T11:29:44.958Z by `tools/backtest-candidate` (GitHub Actions). Identical inputs for both engines: the model runs each archived production record used, from the Open-Meteo Single Runs API.

Issues: 44 (32 with data). Production rules re-run on this data reproduce the archived production classes exactly for 26 of 32 issues (differences come from degraded live inputs on those days or from Single Runs vs live API data).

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
| 2026-11-22 | d1 | 0/0/0/0/0 | 0/0/0/0/0 | 1/1/0/1/0 | 3 models |
| 2026-11-23 | d0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 1 models |
| 2026-11-24 | d0 | ?/?/?/0/0 | 1/1/0/1/1 | 1/1/1/1/1 | 4 models; provider PW missing for 2 |
| 2026-11-24 | d1 | ?/?/?/0/0 | 1/1/0/1/1 | 1/1/0/1/1 | 4 models; provider PW missing for 2 |
| 2026-11-25 | d1 | 0/0/0/0/0 | 0/0/0/0/0 | 1/0/0/0/1 | 2 models |
| 2026-11-28 | d0 | ?/?/?/0/0 | 1/1/0/1/1 | 2/1/1/1/2 | 4 models; provider PW missing for 2 |
| 2026-11-28 | d1 | ?/?/?/0/0 | 2/1/0/1/1 | 2/1/1/1/2 | 4 models; provider PW missing for 2 |
| 2026-11-29 | d0 | 1/1/?/0/1 | 3/2/0/2/2 | 3/2/2/2/2 | 4 models; provider PW missing for 2 |
| 2026-11-29 | d1 | 1/1/?/0/1 | 2/2/0/2/2 | 3/2/2/2/2 | 4 models; provider PW missing for 2 |
| 2026-12-01 | d0 | 0/0/0/0/0 | 0/0/0/0/– | 0/0/0/0/0 | 1 models |
| 2026-12-02 | d0 | 0/0/0/0/0 | 0/0/0/0/– | 0/0/0/0/0 | 1 models |
| 2026-12-03 | d0 | 0/0/0/0/0 | 0/0/0/0/0 | 1/0/1/0/1 | 4 models; provider PW missing for 2 |
| 2026-12-03 | d1 | 0/0/0/0/0 | 1/0/0/0/0 | 1/0/1/0/1 | 4 models; provider PW missing for 2 |
| 2026-12-05 | d0 | ?/?/?/0/0 | 3/0/0/1/1 | 3/0/1/1/2 | 4 models; provider PW missing for 2 |
| 2026-12-05 | d1 | ?/?/?/0/0 | 2/0/0/1/1 | 2/1/1/1/2 | 4 models; provider PW missing for 2 |
| 2026-12-06 | d0 | 0/0/0/0/0 | 1/1/0/1/– | 1/1/1/1/1 | 1 models |
| 2026-12-07 | d0 | 1/1/1/0/1 | 2/1/0/1/1 | 2/1/1/1/2 | 4 models; provider PW missing for 2 |
| 2026-12-07 | d1 | 1/1/1/0/1 | 2/1/0/1/1 | 2/1/1/1/2 | 4 models; provider PW missing for 2 |
| 2026-12-08 | d0 | ?/?/?/0/0 | 1/1/0/1/0 | 1/1/1/1/1 | 4 models; provider PW missing for 2 |
| 2026-12-08 | d1 | ?/?/?/0/0 | 1/1/0/1/0 | 1/1/1/1/1 | 4 models; provider PW missing for 2 |

## Contingency at "Some" or higher (≥1) and "Elevated" or higher (≥2), all issues

| Hazard | Threshold | Engine | Hits | Misses | False alarms | Correct neg. | Events | POD | FAR | CSI |
|---|---|---|---|---|---|---|---|---|---|---|
| development | ≥1 | production | 5 | 0 | 2 | 15 | 5 | 1 | 0.29 | 0.71 |
| development | ≥1 | candidate | 5 | 0 | 7 | 10 | 5 | 1 | 0.58 | 0.42 |
| organised | ≥1 | production | 5 | 0 | 1 | 16 | 5 | 1 | 0.17 | 0.83 |
| organised | ≥1 | candidate | 5 | 0 | 4 | 13 | 5 | 1 | 0.44 | 0.56 |
| hail | ≥1 | production | 0 | 3 | 0 | 17 | 3 | 0 | – | 0 |
| hail | ≥1 | candidate | 3 | 0 | 4 | 13 | 3 | 1 | 0.57 | 0.43 |
| wind | ≥1 | production | 1 | 0 | 13 | 16 | 1 | 1 | 0.93 | 0.07 |
| wind | ≥1 | candidate | 1 | 0 | 16 | 13 | 1 | 1 | 0.94 | 0.06 |
| rain | ≥1 | production | 4 | 0 | 9 | 14 | 4 | 1 | 0.69 | 0.31 |
| rain | ≥1 | candidate | 4 | 0 | 13 | 13 | 4 | 1 | 0.76 | 0.24 |
| development | ≥2 | production | 5 | 0 | 0 | 17 | 5 | 1 | 0 | 1 |
| development | ≥2 | candidate | 5 | 0 | 0 | 17 | 5 | 1 | 0 | 1 |
| organised | ≥2 | production | 3 | 2 | 0 | 17 | 5 | 0.6 | 0 | 0.6 |
| organised | ≥2 | candidate | 3 | 2 | 0 | 17 | 5 | 0.6 | 0 | 0.6 |
| hail | ≥2 | production | 0 | 3 | 0 | 17 | 3 | 0 | – | 0 |
| hail | ≥2 | candidate | 1 | 2 | 0 | 17 | 3 | 0.33 | 0 | 0.33 |
| wind | ≥2 | production | 1 | 0 | 2 | 27 | 1 | 1 | 0.67 | 0.33 |
| wind | ≥2 | candidate | 1 | 0 | 2 | 27 | 1 | 1 | 0.67 | 0.33 |
| rain | ≥2 | production | 2 | 2 | 0 | 23 | 4 | 0.5 | 0 | 0.5 |
| rain | ≥2 | candidate | 4 | 0 | 5 | 21 | 4 | 1 | 0.56 | 0.44 |
