# Phase 8 backtest: thunderstorm development, 2024–25 and 2025–26 seasons

Generated 2026-11-16T12:23:29.915Z by `tools/backtest` (GitHub Actions). Nothing in the app was changed by this run.

## What was tested
- **Forecast:** the current severe engine (`severe-core.js`, unchanged thresholds), with ECMWF, GFS and ICON at the six Toowoomba sampling points, for every day from 1 Oct to 31 Mar in both seasons. Window 05:00–24:00 AEST, as for the 05:30 same-day assessment.
- **Model data:** Open-Meteo historical-forecast archive. It joins the first hours of successive model runs, so it is **short-range (near analysis), not a day-ahead forecast**. This tests whether the rules read the storm environment correctly, which is an upper bound on same-day skill, not next-day skill.
- **Observed:** airport reports (METAR) from YBWW, YBOK, YDAY, YAMB, YWCK, YTWB via the Iowa Environmental Mesonet. Automatic stations report **TS** (lightning within about 10 NM) and **VCTS** (10–30 NM). A thunderstorm day = any TS or VCTS in the window. A no-thunderstorm day needs at least two airports reporting for ≥ 80 % of the window; otherwise the day is unknown and skipped.
- **Not tested:** hail (airport sensors cannot detect it) and heavy rain (rain remarks are incomplete).

## Coverage
364 days; observation known on 361; thunderstorm on 93. Engine ran on 364 days (needs ≥ 2 models).

## Thunderstorm development
| Forecast "yes" | Hits | Misses | False alarms | Correct negatives | POD | FAR | CSI | Bias |
|---|---|---|---|---|---|---|---|---|
| ≥ Some ingredients (1) | 91 | 2 | 102 | 166 | 98% | 53% | 0.467 | 2.075 |
| ≥ Elevated potential (2) | 37 | 56 | 4 | 264 | 40% | 10% | 0.381 | 0.441 |
| ≥ Strongly supportive (3) | 2 | 91 | 0 | 268 | 2% | 0% | 0.022 | 0.022 |

**How often thunderstorms were reported, by forecast class:**
| Class | Days | Thunderstorm days | Frequency |
|---|---|---|---|
| 0 | 168 | 2 | 1% |
| 1 | 152 | 54 | 36% |
| 2 | 39 | 35 | 90% |
| 3 | 2 | 2 | 100% |

Per season (≥ Elevated): 2024-10-01..2025-03-31: POD 46%, FAR 15%, CSI 0.426 (180 days); 2025-10-01..2026-03-31: POD 33%, FAR 0%, CSI 0.326 (181 days).

## Timing of the peak period
Days with thunderstorms and a forecast peak: 91. Of these, 55 had **tied** top blocks.

| Peak choice | Inside the peak block | Later | Earlier | Mean signed (h) | Mean absolute (h) |
|---|---|---|---|---|---|
| Current: earliest of tied blocks | 42 | 38 | 11 | 1.3 | 2.3 |
| Candidate: tied block with most supporting point-hours | 55 | 14 | 22 | -0.6 | 1.2 |

First thunderstorm report, hour AEST (days): 5:00 (3), 6:00 (2), 9:00 (1), 10:00 (2), 11:00 (2), 12:00 (6), 13:00 (10), 14:00 (12), 15:00 (14), 16:00 (16), 17:00 (7), 18:00 (6), 19:00 (6), 20:00 (1), 21:00 (2), 23:00 (1).

## UK Met Office 10 km as a fourth model
Same 364 days. ≥ Elevated: current three models POD 40%, FAR 10%, CSI 0.381; with UKMO POD 55%, FAR 15%, CSI 0.5.
On days where they disagree: current right and UKMO version wrong 5; UKMO version right and current wrong 14.

Four-model engine, how often thunderstorms were reported by class (used for the Severe tab's backtest context, classes 2 and 3 pooled):

| Class | Days | Thunderstorm days | Frequency |
|---|---|---|---|
| 0 | 150 | 1 | 1% |
| 1 | 151 | 41 | 27% |
| 2 | 48 | 41 | 85% |
| 3 | 12 | 10 | 83% |

## Single models (each on its own, ≥ Elevated)
- ECMWF: POD 67%, FAR 31%, CSI 0.512 (361 days)
- GFS: POD 34%, FAR 16%, CSI 0.323 (361 days)
- ICON: POD 51%, FAR 6%, CSI 0.49 (361 days)
- UKMO: POD 85%, FAR 33%, CSI 0.598 (361 days)

## Severe gusts (indicative)
Organised-severe ≥ Elevated against an airport gust ≥ 90 km/h: 3 event day(s), POD 67%. Too few events to judge.

## Caveats
- Airports sample points, not the whole area: a thunderstorm between them can be missed, which inflates the false-alarm ratio.
- The forecast is near-analysis. Real same-day and next-day forecasts will score lower, and the Phase 7 archive measures those.
- Results describe the thunderstorm-environment rules, not hail or heavy rain.
