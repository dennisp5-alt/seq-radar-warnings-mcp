# Candidate vs production backtest (Stage 2, shadow)

Generated 2026-12-08T06:24:57.989Z by `tools/backtest-candidate` (GitHub Actions). Identical inputs for both engines: the model runs each archived production record used, from the Open-Meteo Single Runs API.

Issues: 44 (17 with data). Production rules re-run on this data reproduce the archived production classes exactly for 14 of 17 issues (differences come from degraded live inputs on those days or from Single Runs vs live API data).

**Sample size:** far below the app's minimum for a skill claim (30 cases with 5 or more events per hazard). Every figure below is descriptive only.

## Per issue (day class: development / organised / hail / wind / rain)

| Day | Lead | Truth | Production | Candidate | Quality |
|---|---|---|---|---|---|
| 2026-11-16 | d0 | 1/1/1/1/0 | 2/2/0/2/1 | 2/2/2/2/2 | 3 models |
| 2026-11-23 | d0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 1 models |
| 2026-11-24 | d0 | ?/?/?/0/0 | 1/1/0/1/1 | 1/1/1/1/1 | 4 models; provider PW missing for 2 |
| 2026-11-24 | d1 | ?/?/?/0/0 | 1/1/0/1/1 | 1/1/0/1/1 | 4 models; provider PW missing for 2 |
| 2026-11-25 | d1 | 0/0/0/0/0 | 0/0/0/0/0 | 1/0/0/0/1 | 2 models |
| 2026-11-28 | d0 | ?/?/?/0/0 | 1/1/0/1/1 | 2/1/1/1/2 | 4 models; provider PW missing for 2 |
| 2026-11-28 | d1 | ?/?/?/0/0 | 2/1/0/1/1 | 2/1/1/1/2 | 4 models; provider PW missing for 2 |
| 2026-11-29 | d0 | 1/1/?/0/1 | 3/2/0/2/2 | 3/2/2/2/2 | 4 models; provider PW missing for 2 |
| 2026-11-29 | d1 | 1/1/?/0/1 | 2/2/0/2/2 | 3/2/2/2/2 | 4 models; provider PW missing for 2 |
| 2026-12-03 | d0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 2 models |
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
| development | ≥1 | production | 5 | 0 | 1 | 3 | 5 | 1 | 0.17 | 0.83 |
| development | ≥1 | candidate | 5 | 0 | 2 | 2 | 5 | 1 | 0.29 | 0.71 |
| organised | ≥1 | production | 5 | 0 | 1 | 3 | 5 | 1 | 0.17 | 0.83 |
| organised | ≥1 | candidate | 5 | 0 | 1 | 3 | 5 | 1 | 0.17 | 0.83 |
| hail | ≥1 | production | 0 | 3 | 0 | 4 | 3 | 0 | – | 0 |
| hail | ≥1 | candidate | 3 | 0 | 1 | 3 | 3 | 1 | 0.25 | 0.75 |
| wind | ≥1 | production | 1 | 0 | 11 | 3 | 1 | 1 | 0.92 | 0.08 |
| wind | ≥1 | candidate | 1 | 0 | 11 | 3 | 1 | 1 | 0.92 | 0.08 |
| rain | ≥1 | production | 4 | 0 | 7 | 3 | 4 | 1 | 0.64 | 0.36 |
| rain | ≥1 | candidate | 4 | 0 | 9 | 2 | 4 | 1 | 0.69 | 0.31 |
| development | ≥2 | production | 5 | 0 | 0 | 4 | 5 | 1 | 0 | 1 |
| development | ≥2 | candidate | 5 | 0 | 0 | 4 | 5 | 1 | 0 | 1 |
| organised | ≥2 | production | 3 | 2 | 0 | 4 | 5 | 0.6 | 0 | 0.6 |
| organised | ≥2 | candidate | 3 | 2 | 0 | 4 | 5 | 0.6 | 0 | 0.6 |
| hail | ≥2 | production | 0 | 3 | 0 | 4 | 3 | 0 | – | 0 |
| hail | ≥2 | candidate | 1 | 2 | 0 | 4 | 3 | 0.33 | 0 | 0.33 |
| wind | ≥2 | production | 1 | 0 | 2 | 12 | 1 | 1 | 0.67 | 0.33 |
| wind | ≥2 | candidate | 1 | 0 | 2 | 12 | 1 | 1 | 0.67 | 0.33 |
| rain | ≥2 | production | 2 | 2 | 0 | 10 | 4 | 0.5 | 0 | 0.5 |
| rain | ≥2 | candidate | 4 | 0 | 5 | 6 | 4 | 1 | 0.56 | 0.44 |
