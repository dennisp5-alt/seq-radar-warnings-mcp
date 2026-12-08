# Candidate vs production backtest (Stage 2, shadow)

Generated 2026-12-08T00:31:06.067Z by `tools/backtest-candidate` (GitHub Actions). Identical inputs for both engines: the model runs each archived production record used, from the Open-Meteo Single Runs API.

Issues: 44 (0 with data). Production rules re-run on this data reproduce the archived production classes exactly for 0 of 0 issues (differences come from degraded live inputs on those days or from Single Runs vs live API data).

**Sample size:** far below the app's minimum for a skill claim (30 cases with 5 or more events per hazard). Every figure below is descriptive only.

## Per issue (day class: development / organised / hail / wind / rain)

| Day | Lead | Truth | Production | Candidate | Quality |
|---|---|---|---|---|---|

## Contingency at "Some" or higher (≥1) and "Elevated" or higher (≥2), all issues

| Hazard | Threshold | Engine | Hits | Misses | False alarms | Correct neg. | Events | POD | FAR | CSI |
|---|---|---|---|---|---|---|---|---|---|---|
| development | ≥1 | production | 0 | 0 | 0 | 0 | 0 | – | – | – |
| development | ≥1 | candidate | 0 | 0 | 0 | 0 | 0 | – | – | – |
| organised | ≥1 | production | 0 | 0 | 0 | 0 | 0 | – | – | – |
| organised | ≥1 | candidate | 0 | 0 | 0 | 0 | 0 | – | – | – |
| hail | ≥1 | production | 0 | 0 | 0 | 0 | 0 | – | – | – |
| hail | ≥1 | candidate | 0 | 0 | 0 | 0 | 0 | – | – | – |
| wind | ≥1 | production | 0 | 0 | 0 | 0 | 0 | – | – | – |
| wind | ≥1 | candidate | 0 | 0 | 0 | 0 | 0 | – | – | – |
| rain | ≥1 | production | 0 | 0 | 0 | 0 | 0 | – | – | – |
| rain | ≥1 | candidate | 0 | 0 | 0 | 0 | 0 | – | – | – |
| development | ≥2 | production | 0 | 0 | 0 | 0 | 0 | – | – | – |
| development | ≥2 | candidate | 0 | 0 | 0 | 0 | 0 | – | – | – |
| organised | ≥2 | production | 0 | 0 | 0 | 0 | 0 | – | – | – |
| organised | ≥2 | candidate | 0 | 0 | 0 | 0 | 0 | – | – | – |
| hail | ≥2 | production | 0 | 0 | 0 | 0 | 0 | – | – | – |
| hail | ≥2 | candidate | 0 | 0 | 0 | 0 | 0 | – | – | – |
| wind | ≥2 | production | 0 | 0 | 0 | 0 | 0 | – | – | – |
| wind | ≥2 | candidate | 0 | 0 | 0 | 0 | 0 | – | – | – |
| rain | ≥2 | production | 0 | 0 | 0 | 0 | 0 | – | – | – |
| rain | ≥2 | candidate | 0 | 0 | 0 | 0 | 0 | – | – | – |
