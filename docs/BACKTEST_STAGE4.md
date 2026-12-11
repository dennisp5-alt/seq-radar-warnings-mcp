# Stage 4 backtest: production, Stage 3 (v1) and Stage 4 (v2) on identical inputs

Generated 2026-12-11T02:18:59.024Z. 48 of 48 issues with data; 46 scored (8 Dec excluded: second storm period crosses midnight). Truth: outcome v2 per forecast window (per lead); 7–9 Dec provisional from the evidence records. Each table uses only issues where every engine shown has a forecast and the truth is known, so all engines are scored on the same cases.

Cells: hits/misses/false alarms/correct negatives, CSI, bias (forecasts ÷ events). **No hazard reaches 5 event issues and 30 cases unless marked; nothing here is an accuracy claim.**

| Question | Thr | Split | n (days) | Event issues (days) | production_archived | production | v1 | v2 | v3 | v2_top |
|---|---|---|---|---|---|---|---|---|---|---|
| development | ≥1 | all | 36 (20) | 9 (5) ✔ | 9/0/12/15 CSI 0.43 b 2.33 | 9/0/11/16 CSI 0.45 b 2.22 | 9/0/15/12 CSI 0.38 b 2.67 | 9/0/15/12 CSI 0.38 b 2.67 | 9/0/13/14 CSI 0.41 b 2.44 | 9/0/17/10 CSI 0.35 b 2.89 |
| development | ≥2 | all | 36 (20) | 9 (5) ✔ | 9/0/2/25 CSI 0.82 b 1.22 | 9/0/2/25 CSI 0.82 b 1.22 | 9/0/3/24 CSI 0.75 b 1.33 | 9/0/3/24 CSI 0.75 b 1.33 | 9/0/3/24 CSI 0.75 b 1.33 | 9/0/4/23 CSI 0.69 b 1.44 |
| organised | ≥1 | all | 31 (18) | 4 (3) | 4/0/4/23 CSI 0.5 b 2 | 4/0/3/24 CSI 0.57 b 1.75 | 4/0/8/19 CSI 0.33 b 3 | 4/0/8/19 CSI 0.33 b 3 | 4/0/6/21 CSI 0.4 b 2.5 | 4/0/12/15 CSI 0.25 b 4 |
| large hail ≥ 20 mm (v2: severe-hail class) | ≥1 | all | 28 (16) | 1 (1) | 0/1/0/27 CSI 0 b 0 | 0/1/0/27 CSI 0 b 0 | 1/0/12/15 CSI 0.08 b 13 | 0/1/3/24 CSI 0 b 3 | 0/1/1/26 CSI 0 b 1 | 1/0/5/22 CSI 0.17 b 6 |
| any hail reported (v2: ordinary-hail class) | ≥1 | all | 32 (18) | 5 (3) ✔ | 0/5/0/27 CSI 0 b 0 | 0/5/0/27 CSI 0 b 0 | 5/0/12/15 CSI 0.29 b 3.4 | 5/0/12/15 CSI 0.29 b 3.4 | 5/0/11/16 CSI 0.31 b 3.2 | 5/0/15/12 CSI 0.25 b 4 |
| rain | ≥1 | all | 43 (24) | 2 (1) | 2/0/21/20 CSI 0.09 b 11.5 | 2/0/22/19 CSI 0.08 b 12 | 2/0/27/14 CSI 0.07 b 14.5 | 2/0/23/18 CSI 0.08 b 12.5 | 2/0/22/19 CSI 0.08 b 12 | 2/0/26/15 CSI 0.07 b 14 |
| rain | ≥2 | all | 43 (24) | 2 (1) | 0/2/2/39 CSI 0 b 1 | 0/2/2/39 CSI 0 b 1 | 2/0/13/28 CSI 0.13 b 7.5 | 0/2/6/35 CSI 0 b 3 | 0/2/6/35 CSI 0 b 3 | 2/0/10/31 CSI 0.17 b 6 |
| wind class vs 90 km/h (Stage 3 definition, kept) | ≥1 | all | 46 (24) | 1 (1) | 1/0/22/23 CSI 0.04 b 23 | 1/0/21/24 CSI 0.05 b 22 | 1/0/28/17 CSI 0.03 b 29 | 1/0/28/17 CSI 0.03 b 29 | 1/0/25/20 CSI 0.04 b 26 | 1/0/34/11 CSI 0.03 b 35 |
| strong convective gust ≥ 60 km/h (thunderstorm-attributable) | ≥1 | all | 46 (24) | 9 (5) ✔ | 9/0/14/23 CSI 0.39 b 2.56 | 9/0/13/24 CSI 0.41 b 2.44 | 9/0/20/17 CSI 0.31 b 3.22 | 9/0/20/17 CSI 0.31 b 3.22 | 9/0/17/20 CSI 0.35 b 2.89 | 9/0/26/11 CSI 0.26 b 3.89 |
| severe damaging gust ≥ 90 km/h (thunderstorm-attributable) | ≥2 | all | 46 (24) | 1 (1) | 1/0/2/43 CSI 0.33 b 3 | 1/0/3/42 CSI 0.25 b 4 | 1/0/3/42 CSI 0.25 b 4 | 1/0/2/43 CSI 0.33 b 3 | 1/0/2/43 CSI 0.33 b 3 | 1/0/11/34 CSI 0.08 b 12 |
| development | ≥1 | d0 | 20 (20) | 5 (5) | 5/0/6/9 CSI 0.45 b 2.2 | 5/0/6/9 CSI 0.45 b 2.2 | 5/0/8/7 CSI 0.38 b 2.6 | 5/0/8/7 CSI 0.38 b 2.6 | 5/0/7/8 CSI 0.42 b 2.4 | 5/0/9/6 CSI 0.36 b 2.8 |
| development | ≥2 | d0 | 20 (20) | 5 (5) | 5/0/1/14 CSI 0.83 b 1.2 | 5/0/1/14 CSI 0.83 b 1.2 | 5/0/2/13 CSI 0.71 b 1.4 | 5/0/2/13 CSI 0.71 b 1.4 | 5/0/2/13 CSI 0.71 b 1.4 | 5/0/2/13 CSI 0.71 b 1.4 |
| organised | ≥1 | d0 | 17 (17) | 2 (2) | 2/0/2/13 CSI 0.5 b 2 | 2/0/2/13 CSI 0.5 b 2 | 2/0/4/11 CSI 0.33 b 3 | 2/0/4/11 CSI 0.33 b 3 | 2/0/3/12 CSI 0.4 b 2.5 | 2/0/6/9 CSI 0.25 b 4 |
| large hail ≥ 20 mm (v2: severe-hail class) | ≥1 | d0 | 15 (15) | 0 (0) | 0/0/0/15 | 0/0/0/15 | 0/0/6/9 CSI 0 | 0/0/1/14 CSI 0 | 0/0/1/14 CSI 0 | 0/0/2/13 CSI 0 |
| any hail reported (v2: ordinary-hail class) | ≥1 | d0 | 18 (18) | 3 (3) | 0/3/0/15 CSI 0 b 0 | 0/3/0/15 CSI 0 b 0 | 3/0/6/9 CSI 0.33 b 3 | 3/0/6/9 CSI 0.33 b 3 | 3/0/6/9 CSI 0.33 b 3 | 3/0/8/7 CSI 0.27 b 3.67 |
| rain | ≥1 | d0 | 24 (24) | 1 (1) | 1/0/12/11 CSI 0.08 b 13 | 1/0/13/10 CSI 0.07 b 14 | 1/0/15/8 CSI 0.06 b 16 | 1/0/13/10 CSI 0.07 b 14 | 1/0/13/10 CSI 0.07 b 14 | 1/0/14/9 CSI 0.07 b 15 |
| rain | ≥2 | d0 | 24 (24) | 1 (1) | 0/1/1/22 CSI 0 b 1 | 0/1/1/22 CSI 0 b 1 | 1/0/8/15 CSI 0.11 b 9 | 0/1/3/20 CSI 0 b 3 | 0/1/3/20 CSI 0 b 3 | 1/0/6/17 CSI 0.14 b 7 |
| wind class vs 90 km/h (Stage 3 definition, kept) | ≥1 | d0 | 24 (24) | 1 (1) | 1/0/11/12 CSI 0.08 b 12 | 1/0/11/12 CSI 0.08 b 12 | 1/0/14/9 CSI 0.07 b 15 | 1/0/14/9 CSI 0.07 b 15 | 1/0/12/11 CSI 0.08 b 13 | 1/0/17/6 CSI 0.06 b 18 |
| strong convective gust ≥ 60 km/h (thunderstorm-attributable) | ≥1 | d0 | 24 (24) | 5 (5) | 5/0/7/12 CSI 0.42 b 2.4 | 5/0/7/12 CSI 0.42 b 2.4 | 5/0/10/9 CSI 0.33 b 3 | 5/0/10/9 CSI 0.33 b 3 | 5/0/8/11 CSI 0.38 b 2.6 | 5/0/13/6 CSI 0.28 b 3.6 |
| severe damaging gust ≥ 90 km/h (thunderstorm-attributable) | ≥2 | d0 | 24 (24) | 1 (1) | 1/0/1/22 CSI 0.5 b 2 | 1/0/2/21 CSI 0.33 b 3 | 1/0/2/21 CSI 0.33 b 3 | 1/0/1/22 CSI 0.5 b 2 | 1/0/1/22 CSI 0.5 b 2 | 1/0/6/17 CSI 0.14 b 7 |
| development | ≥1 | d1 | 16 (16) | 4 (4) | 4/0/6/6 CSI 0.4 b 2.5 | 4/0/5/7 CSI 0.44 b 2.25 | 4/0/7/5 CSI 0.36 b 2.75 | 4/0/7/5 CSI 0.36 b 2.75 | 4/0/6/6 CSI 0.4 b 2.5 | 4/0/8/4 CSI 0.33 b 3 |
| development | ≥2 | d1 | 16 (16) | 4 (4) | 4/0/1/11 CSI 0.8 b 1.25 | 4/0/1/11 CSI 0.8 b 1.25 | 4/0/1/11 CSI 0.8 b 1.25 | 4/0/1/11 CSI 0.8 b 1.25 | 4/0/1/11 CSI 0.8 b 1.25 | 4/0/2/10 CSI 0.67 b 1.5 |
| organised | ≥1 | d1 | 14 (14) | 2 (2) | 2/0/2/10 CSI 0.5 b 2 | 2/0/1/11 CSI 0.67 b 1.5 | 2/0/4/8 CSI 0.33 b 3 | 2/0/4/8 CSI 0.33 b 3 | 2/0/3/9 CSI 0.4 b 2.5 | 2/0/6/6 CSI 0.25 b 4 |
| large hail ≥ 20 mm (v2: severe-hail class) | ≥1 | d1 | 13 (13) | 1 (1) | 0/1/0/12 CSI 0 b 0 | 0/1/0/12 CSI 0 b 0 | 1/0/6/6 CSI 0.14 b 7 | 0/1/2/10 CSI 0 b 2 | 0/1/0/12 CSI 0 b 0 | 1/0/3/9 CSI 0.25 b 4 |
| any hail reported (v2: ordinary-hail class) | ≥1 | d1 | 14 (14) | 2 (2) | 0/2/0/12 CSI 0 b 0 | 0/2/0/12 CSI 0 b 0 | 2/0/6/6 CSI 0.25 b 4 | 2/0/6/6 CSI 0.25 b 4 | 2/0/5/7 CSI 0.29 b 3.5 | 2/0/7/5 CSI 0.22 b 4.5 |
| rain | ≥1 | d1 | 19 (19) | 1 (1) | 1/0/9/9 CSI 0.1 b 10 | 1/0/9/9 CSI 0.1 b 10 | 1/0/12/6 CSI 0.08 b 13 | 1/0/10/8 CSI 0.09 b 11 | 1/0/9/9 CSI 0.1 b 10 | 1/0/12/6 CSI 0.08 b 13 |
| rain | ≥2 | d1 | 19 (19) | 1 (1) | 0/1/1/17 CSI 0 b 1 | 0/1/1/17 CSI 0 b 1 | 1/0/5/13 CSI 0.17 b 6 | 0/1/3/15 CSI 0 b 3 | 0/1/3/15 CSI 0 b 3 | 1/0/4/14 CSI 0.2 b 5 |
| wind class vs 90 km/h (Stage 3 definition, kept) | ≥1 | d1 | 22 (22) | 0 (0) | 0/0/11/11 CSI 0 | 0/0/10/12 CSI 0 | 0/0/14/8 CSI 0 | 0/0/14/8 CSI 0 | 0/0/13/9 CSI 0 | 0/0/17/5 CSI 0 |
| strong convective gust ≥ 60 km/h (thunderstorm-attributable) | ≥1 | d1 | 22 (22) | 4 (4) | 4/0/7/11 CSI 0.36 b 2.75 | 4/0/6/12 CSI 0.4 b 2.5 | 4/0/10/8 CSI 0.29 b 3.5 | 4/0/10/8 CSI 0.29 b 3.5 | 4/0/9/9 CSI 0.31 b 3.25 | 4/0/13/5 CSI 0.24 b 4.25 |
| severe damaging gust ≥ 90 km/h (thunderstorm-attributable) | ≥2 | d1 | 22 (22) | 0 (0) | 0/0/1/21 CSI 0 | 0/0/1/21 CSI 0 | 0/0/1/21 CSI 0 | 0/0/1/21 CSI 0 | 0/0/1/21 CSI 0 | 0/0/5/17 CSI 0 |
| development | ≥1 | november | 19 (11) | 3 (2) | 3/0/5/11 CSI 0.38 b 2.67 | 3/0/4/12 CSI 0.43 b 2.33 | 3/0/7/9 CSI 0.3 b 3.33 | 3/0/7/9 CSI 0.3 b 3.33 | 3/0/5/11 CSI 0.38 b 2.67 | 3/0/9/7 CSI 0.25 b 4 |
| development | ≥2 | november | 19 (11) | 3 (2) | 3/0/0/16 CSI 1 b 1 | 3/0/0/16 CSI 1 b 1 | 3/0/1/15 CSI 0.75 b 1.33 | 3/0/1/15 CSI 0.75 b 1.33 | 3/0/1/15 CSI 0.75 b 1.33 | 3/0/1/15 CSI 0.75 b 1.33 |
| organised | ≥1 | november | 18 (11) | 2 (2) | 2/0/2/14 CSI 0.5 b 2 | 2/0/1/15 CSI 0.67 b 1.5 | 2/0/6/10 CSI 0.25 b 4 | 2/0/6/10 CSI 0.25 b 4 | 2/0/4/12 CSI 0.33 b 3 | 2/0/9/7 CSI 0.18 b 5.5 |
| large hail ≥ 20 mm (v2: severe-hail class) | ≥1 | november | 16 (9) | 0 (0) | 0/0/0/16 | 0/0/0/16 | 0/0/4/12 CSI 0 | 0/0/0/16 | 0/0/0/16 | 0/0/1/15 CSI 0 |
| any hail reported (v2: ordinary-hail class) | ≥1 | november | 17 (10) | 1 (1) | 0/1/0/16 CSI 0 b 0 | 0/1/0/16 CSI 0 b 0 | 1/0/4/12 CSI 0.2 b 5 | 1/0/4/12 CSI 0.2 b 5 | 1/0/3/13 CSI 0.25 b 4 | 1/0/7/9 CSI 0.13 b 8 |
| rain | ≥1 | november | 27 (15) | 0 (0) | 0/0/11/16 CSI 0 | 0/0/12/15 CSI 0 | 0/0/15/12 CSI 0 | 0/0/14/13 CSI 0 | 0/0/13/14 CSI 0 | 0/0/16/11 CSI 0 |
| rain | ≥2 | november | 27 (15) | 0 (0) | 0/0/1/26 CSI 0 | 0/0/1/26 CSI 0 | 0/0/7/20 CSI 0 | 0/0/5/22 CSI 0 | 0/0/5/22 CSI 0 | 0/0/6/21 CSI 0 |
| wind class vs 90 km/h (Stage 3 definition, kept) | ≥1 | november | 29 (15) | 1 (1) | 1/0/10/18 CSI 0.09 b 11 | 1/0/9/19 CSI 0.1 b 10 | 1/0/16/12 CSI 0.06 b 17 | 1/0/16/12 CSI 0.06 b 17 | 1/0/13/15 CSI 0.07 b 14 | 1/0/20/8 CSI 0.05 b 21 |
| strong convective gust ≥ 60 km/h (thunderstorm-attributable) | ≥1 | november | 29 (15) | 3 (2) | 3/0/8/18 CSI 0.27 b 3.67 | 3/0/7/19 CSI 0.3 b 3.33 | 3/0/14/12 CSI 0.18 b 5.67 | 3/0/14/12 CSI 0.18 b 5.67 | 3/0/11/15 CSI 0.21 b 4.67 | 3/0/18/8 CSI 0.14 b 7 |
| severe damaging gust ≥ 90 km/h (thunderstorm-attributable) | ≥2 | november | 29 (15) | 1 (1) | 1/0/2/26 CSI 0.33 b 3 | 1/0/2/26 CSI 0.33 b 3 | 1/0/2/26 CSI 0.33 b 3 | 1/0/2/26 CSI 0.33 b 3 | 1/0/2/26 CSI 0.33 b 3 | 1/0/3/25 CSI 0.25 b 4 |
| development | ≥1 | december | 17 (9) | 6 (3) | 6/0/7/4 CSI 0.46 b 2.17 | 6/0/7/4 CSI 0.46 b 2.17 | 6/0/8/3 CSI 0.43 b 2.33 | 6/0/8/3 CSI 0.43 b 2.33 | 6/0/8/3 CSI 0.43 b 2.33 | 6/0/8/3 CSI 0.43 b 2.33 |
| development | ≥2 | december | 17 (9) | 6 (3) | 6/0/2/9 CSI 0.75 b 1.33 | 6/0/2/9 CSI 0.75 b 1.33 | 6/0/2/9 CSI 0.75 b 1.33 | 6/0/2/9 CSI 0.75 b 1.33 | 6/0/2/9 CSI 0.75 b 1.33 | 6/0/3/8 CSI 0.67 b 1.5 |
| organised | ≥1 | december | 13 (7) | 2 (1) | 2/0/2/9 CSI 0.5 b 2 | 2/0/2/9 CSI 0.5 b 2 | 2/0/2/9 CSI 0.5 b 2 | 2/0/2/9 CSI 0.5 b 2 | 2/0/2/9 CSI 0.5 b 2 | 2/0/3/8 CSI 0.4 b 2.5 |
| large hail ≥ 20 mm (v2: severe-hail class) | ≥1 | december | 12 (7) | 1 (1) | 0/1/0/11 CSI 0 b 0 | 0/1/0/11 CSI 0 b 0 | 1/0/8/3 CSI 0.11 b 9 | 0/1/3/8 CSI 0 b 3 | 0/1/1/10 CSI 0 b 1 | 1/0/4/7 CSI 0.2 b 5 |
| any hail reported (v2: ordinary-hail class) | ≥1 | december | 15 (8) | 4 (2) | 0/4/0/11 CSI 0 b 0 | 0/4/0/11 CSI 0 b 0 | 4/0/8/3 CSI 0.33 b 3 | 4/0/8/3 CSI 0.33 b 3 | 4/0/8/3 CSI 0.33 b 3 | 4/0/8/3 CSI 0.33 b 3 |
| rain | ≥1 | december | 16 (9) | 2 (1) | 2/0/10/4 CSI 0.17 b 6 | 2/0/10/4 CSI 0.17 b 6 | 2/0/12/2 CSI 0.14 b 7 | 2/0/9/5 CSI 0.18 b 5.5 | 2/0/9/5 CSI 0.18 b 5.5 | 2/0/10/4 CSI 0.17 b 6 |
| rain | ≥2 | december | 16 (9) | 2 (1) | 0/2/1/13 CSI 0 b 0.5 | 0/2/1/13 CSI 0 b 0.5 | 2/0/6/8 CSI 0.25 b 4 | 0/2/1/13 CSI 0 b 0.5 | 0/2/1/13 CSI 0 b 0.5 | 2/0/4/10 CSI 0.33 b 3 |
| wind class vs 90 km/h (Stage 3 definition, kept) | ≥1 | december | 17 (9) | 0 (0) | 0/0/12/5 CSI 0 | 0/0/12/5 CSI 0 | 0/0/12/5 CSI 0 | 0/0/12/5 CSI 0 | 0/0/12/5 CSI 0 | 0/0/14/3 CSI 0 |
| strong convective gust ≥ 60 km/h (thunderstorm-attributable) | ≥1 | december | 17 (9) | 6 (3) | 6/0/6/5 CSI 0.5 b 2 | 6/0/6/5 CSI 0.5 b 2 | 6/0/6/5 CSI 0.5 b 2 | 6/0/6/5 CSI 0.5 b 2 | 6/0/6/5 CSI 0.5 b 2 | 6/0/8/3 CSI 0.43 b 2.33 |
| severe damaging gust ≥ 90 km/h (thunderstorm-attributable) | ≥2 | december | 17 (9) | 0 (0) | 0/0/0/17 | 0/0/1/16 CSI 0 | 0/0/1/16 CSI 0 | 0/0/0/17 | 0/0/0/17 | 0/0/8/9 CSI 0 |
| development | ≥1 | independent_from_9dec | 4 (2) | 2 (1) | 2/0/2/0 CSI 0.5 b 2 | 2/0/2/0 CSI 0.5 b 2 | 2/0/2/0 CSI 0.5 b 2 | 2/0/2/0 CSI 0.5 b 2 | 2/0/2/0 CSI 0.5 b 2 | 2/0/2/0 CSI 0.5 b 2 |
| development | ≥2 | independent_from_9dec | 4 (2) | 2 (1) | 2/0/2/0 CSI 0.5 b 2 | 2/0/2/0 CSI 0.5 b 2 | 2/0/2/0 CSI 0.5 b 2 | 2/0/2/0 CSI 0.5 b 2 | 2/0/2/0 CSI 0.5 b 2 | 2/0/2/0 CSI 0.5 b 2 |
| organised | ≥1 | independent_from_9dec | 2 (1) | 0 (0) | 0/0/0/2 | 0/0/0/2 | 0/0/0/2 | 0/0/0/2 | 0/0/0/2 | 0/0/1/1 CSI 0 |
| large hail ≥ 20 mm (v2: severe-hail class) | ≥1 | independent_from_9dec | 2 (1) | 0 (0) | 0/0/0/2 | 0/0/0/2 | 0/0/2/0 CSI 0 | 0/0/1/1 CSI 0 | 0/0/0/2 | 0/0/1/1 CSI 0 |
| any hail reported (v2: ordinary-hail class) | ≥1 | independent_from_9dec | 4 (2) | 2 (1) | 0/2/0/2 CSI 0 b 0 | 0/2/0/2 CSI 0 b 0 | 2/0/2/0 CSI 0.5 b 2 | 2/0/2/0 CSI 0.5 b 2 | 2/0/2/0 CSI 0.5 b 2 | 2/0/2/0 CSI 0.5 b 2 |
| rain | ≥1 | independent_from_9dec | 4 (2) | 0 (0) | 0/0/4/0 CSI 0 | 0/0/4/0 CSI 0 | 0/0/4/0 CSI 0 | 0/0/4/0 CSI 0 | 0/0/4/0 CSI 0 | 0/0/4/0 CSI 0 |
| rain | ≥2 | independent_from_9dec | 4 (2) | 0 (0) | 0/0/1/3 CSI 0 | 0/0/1/3 CSI 0 | 0/0/4/0 CSI 0 | 0/0/1/3 CSI 0 | 0/0/1/3 CSI 0 | 0/0/3/1 CSI 0 |
| wind class vs 90 km/h (Stage 3 definition, kept) | ≥1 | independent_from_9dec | 4 (2) | 0 (0) | 0/0/4/0 CSI 0 | 0/0/4/0 CSI 0 | 0/0/4/0 CSI 0 | 0/0/4/0 CSI 0 | 0/0/4/0 CSI 0 | 0/0/4/0 CSI 0 |
| strong convective gust ≥ 60 km/h (thunderstorm-attributable) | ≥1 | independent_from_9dec | 4 (2) | 2 (1) | 2/0/2/0 CSI 0.5 b 2 | 2/0/2/0 CSI 0.5 b 2 | 2/0/2/0 CSI 0.5 b 2 | 2/0/2/0 CSI 0.5 b 2 | 2/0/2/0 CSI 0.5 b 2 | 2/0/2/0 CSI 0.5 b 2 |
| severe damaging gust ≥ 90 km/h (thunderstorm-attributable) | ≥2 | independent_from_9dec | 4 (2) | 0 (0) | 0/0/0/4 | 0/0/1/3 CSI 0 | 0/0/1/3 CSI 0 | 0/0/0/4 | 0/0/0/4 | 0/0/4/0 CSI 0 |
| development | ≥1 | capped | 8 (5) | 0 (0) | 0/0/8/0 CSI 0 | 0/0/8/0 CSI 0 | 0/0/8/0 CSI 0 | 0/0/8/0 CSI 0 | 0/0/8/0 CSI 0 | 0/0/8/0 CSI 0 |
| development | ≥2 | capped | 8 (5) | 0 (0) | 0/0/2/6 CSI 0 | 0/0/2/6 CSI 0 | 0/0/3/5 CSI 0 | 0/0/3/5 CSI 0 | 0/0/3/5 CSI 0 | 0/0/4/4 CSI 0 |
| organised | ≥1 | capped | 8 (5) | 0 (0) | 0/0/3/5 CSI 0 | 0/0/3/5 CSI 0 | 0/0/4/4 CSI 0 | 0/0/4/4 CSI 0 | 0/0/4/4 CSI 0 | 0/0/5/3 CSI 0 |
| large hail ≥ 20 mm (v2: severe-hail class) | ≥1 | capped | 8 (5) | 0 (0) | 0/0/0/8 | 0/0/0/8 | 0/0/8/0 CSI 0 | 0/0/3/5 CSI 0 | 0/0/1/7 CSI 0 | 0/0/4/4 CSI 0 |
| any hail reported (v2: ordinary-hail class) | ≥1 | capped | 8 (5) | 0 (0) | 0/0/0/8 | 0/0/0/8 | 0/0/8/0 CSI 0 | 0/0/8/0 CSI 0 | 0/0/8/0 CSI 0 | 0/0/8/0 CSI 0 |
| rain | ≥1 | capped | 8 (5) | 0 (0) | 0/0/7/1 CSI 0 | 0/0/8/0 CSI 0 | 0/0/8/0 CSI 0 | 0/0/7/1 CSI 0 | 0/0/7/1 CSI 0 | 0/0/8/0 CSI 0 |
| rain | ≥2 | capped | 8 (5) | 0 (0) | 0/0/0/8 | 0/0/0/8 | 0/0/3/5 CSI 0 | 0/0/0/8 | 0/0/0/8 | 0/0/2/6 CSI 0 |
| wind class vs 90 km/h (Stage 3 definition, kept) | ≥1 | capped | 8 (5) | 0 (0) | 0/0/7/1 CSI 0 | 0/0/7/1 CSI 0 | 0/0/8/0 CSI 0 | 0/0/8/0 CSI 0 | 0/0/8/0 CSI 0 | 0/0/8/0 CSI 0 |
| strong convective gust ≥ 60 km/h (thunderstorm-attributable) | ≥1 | capped | 8 (5) | 0 (0) | 0/0/7/1 CSI 0 | 0/0/7/1 CSI 0 | 0/0/8/0 CSI 0 | 0/0/8/0 CSI 0 | 0/0/8/0 CSI 0 | 0/0/8/0 CSI 0 |
| severe damaging gust ≥ 90 km/h (thunderstorm-attributable) | ≥2 | capped | 8 (5) | 0 (0) | 0/0/0/8 | 0/0/0/8 | 0/0/0/8 | 0/0/0/8 | 0/0/0/8 | 0/0/2/6 CSI 0 |
| development | ≥1 | fewer_models | 5 (5) | 1 (1) | 1/0/3/1 CSI 0.25 b 4 | 1/0/2/2 CSI 0.33 b 3 | 1/0/3/1 CSI 0.25 b 4 | 1/0/3/1 CSI 0.25 b 4 | 1/0/2/2 CSI 0.33 b 3 | 1/0/3/1 CSI 0.25 b 4 |
| development | ≥2 | fewer_models | 5 (5) | 1 (1) | 1/0/1/3 CSI 0.5 b 2 | 1/0/1/3 CSI 0.5 b 2 | 1/0/1/3 CSI 0.5 b 2 | 1/0/1/3 CSI 0.5 b 2 | 1/0/1/3 CSI 0.5 b 2 | 1/0/1/3 CSI 0.5 b 2 |
| organised | ≥1 | fewer_models | 5 (5) | 1 (1) | 1/0/2/2 CSI 0.33 b 3 | 1/0/1/3 CSI 0.5 b 2 | 1/0/2/2 CSI 0.33 b 3 | 1/0/2/2 CSI 0.33 b 3 | 1/0/1/3 CSI 0.5 b 2 | 1/0/3/1 CSI 0.25 b 4 |
| large hail ≥ 20 mm (v2: severe-hail class) | ≥1 | fewer_models | 4 (4) | 0 (0) | 0/0/0/4 | 0/0/0/4 | 0/0/3/1 CSI 0 | 0/0/1/3 CSI 0 | 0/0/0/4 | 0/0/2/2 CSI 0 |
| any hail reported (v2: ordinary-hail class) | ≥1 | fewer_models | 5 (5) | 1 (1) | 0/1/0/4 CSI 0 b 0 | 0/1/0/4 CSI 0 b 0 | 1/0/3/1 CSI 0.25 b 4 | 1/0/3/1 CSI 0.25 b 4 | 1/0/2/2 CSI 0.33 b 3 | 1/0/3/1 CSI 0.25 b 4 |
| rain | ≥1 | fewer_models | 5 (5) | 0 (0) | 0/0/2/3 CSI 0 | 0/0/3/2 CSI 0 | 0/0/3/2 CSI 0 | 0/0/3/2 CSI 0 | 0/0/3/2 CSI 0 | 0/0/4/1 CSI 0 |
| rain | ≥2 | fewer_models | 5 (5) | 0 (0) | 0/0/0/5 | 0/0/0/5 | 0/0/2/3 CSI 0 | 0/0/0/5 | 0/0/0/5 | 0/0/1/4 CSI 0 |
| wind class vs 90 km/h (Stage 3 definition, kept) | ≥1 | fewer_models | 5 (5) | 1 (1) | 1/0/3/1 CSI 0.25 b 4 | 1/0/2/2 CSI 0.33 b 3 | 1/0/3/1 CSI 0.25 b 4 | 1/0/3/1 CSI 0.25 b 4 | 1/0/2/2 CSI 0.33 b 3 | 1/0/3/1 CSI 0.25 b 4 |
| strong convective gust ≥ 60 km/h (thunderstorm-attributable) | ≥1 | fewer_models | 5 (5) | 1 (1) | 1/0/3/1 CSI 0.25 b 4 | 1/0/2/2 CSI 0.33 b 3 | 1/0/3/1 CSI 0.25 b 4 | 1/0/3/1 CSI 0.25 b 4 | 1/0/2/2 CSI 0.33 b 3 | 1/0/3/1 CSI 0.25 b 4 |
| severe damaging gust ≥ 90 km/h (thunderstorm-attributable) | ≥2 | fewer_models | 5 (5) | 1 (1) | 1/0/0/4 CSI 1 b 1 | 1/0/0/4 CSI 1 b 1 | 1/0/0/4 CSI 1 b 1 | 1/0/0/4 CSI 1 b 1 | 1/0/0/4 CSI 1 b 1 | 1/0/1/3 CSI 0.5 b 2 |

## Quiet issues (no storms observed)

27 issues on 15 days.

| Engine | Any class ≥1 | Hail, wind or rain ≥1 | Development ≥2 |
|---|---|---|---|
| production_archived | 12 | 9 | 2 |
| production | 11 | 8 | 2 |
| v1 | 15 | 15 | 3 |
| v2 | 15 | 15 | 3 |
| v3 | 13 | 13 | 3 |
| v2_top | 17 | 17 | 4 |
| v2_weighted | 15 | 15 | 4 |
| v2_stage3_hail | 15 | 15 | 3 |
| v2_stage3_rain | 15 | 15 | 3 |
| v2_stage3_rules | 15 | 15 | 3 |

## Six-hour block timing (event days)

| Day | Lead | Event block | Production (class in block; peak) | v1 | v2 |
|---|---|---|---|---|---|
| 2026-11-16 | d0 | 12:00 | 2; 06,12 | 2; 06,12 | 3; 12 |
| 2026-11-29 | d0 | 12:00 | 3; 12 | 3; 12 | 3; 06,12 |
| 2026-11-29 | d1 | 12:00 | 2; 06,12 | 3; 12 | 3; 12 |
| 2026-12-05 | d0 | 12:00 | 3; 12 | 3; 12 | 3; 12 |
| 2026-12-05 | d1 | 12:00 | 2; 12 | 2; 12 | 2; 12 |
| 2026-12-07 | d0 | 18:00 | 2; 18 | 2; 18 | 2; 18 |
| 2026-12-07 | d1 | 18:00 | 2; 18 | 2; 18 | 2; 18 |
| 2026-12-09 | d0 | 12:00 | 2; 12,18 | 2; 06,12,18 | 3; 12 |
| 2026-12-09 | d1 | 12:00 | 2; 18 | 3; 12,18 | 3; 12,18 |

## Per issue

| Day | Lead | Prod. archived | Prod. re-run | v1 | v2 (dev/org/hail/wind/rain/severe hail) | v2 top model | Stage 4 fields |
|---|---|---|---|---|---|---|---|
| 2026-11-16 | d0 | 2/2/0/2/1 | 2/2/0/2/1 | 2/2/2/2/2 | 3/3/2/3/1/1 | 3/3/2/3/1/2 | complete |
| 2026-11-17 | d0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0/0 | 1/1/1/1/0/0 | complete |
| 2026-11-17 | d1 | 1/1/0/1/0 | 0/0/0/0/0 | 1/1/1/1/0 | 1/1/1/1/0/0 | 1/1/1/1/1/1 | complete |
| 2026-11-18 | d0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0/0 | 0/0/0/0/0/0 | complete |
| 2026-11-18 | d1 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0/0 | 1/1/0/1/0/0 | complete |
| 2026-11-19 | d0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0/0 | 0/0/0/0/0/0 | complete |
| 2026-11-19 | d1 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0/0 | 0/0/0/0/0/0 | complete |
| 2026-11-20 | d0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0/0 | 0/0/0/0/0/0 | complete |
| 2026-11-20 | d1 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0/0 | 0/0/0/0/0/0 | complete |
| 2026-11-21 | d0 | 1/1/0/1/1 | 1/1/0/1/1 | 1/1/1/1/1 | 1/1/1/1/1/0 | 2/1/2/1/1/1 | complete |
| 2026-11-21 | d1 | 1/1/0/1/1 | 1/1/0/1/1 | 1/1/1/1/1 | 1/1/1/1/1/0 | 1/1/1/1/1/0 | complete |
| 2026-11-22 | d0 | 0/0/0/0/0 | 0/0/0/0/0 | 1/1/0/1/0 | 1/1/0/1/0/0 | 1/1/0/1/0/0 | complete |
| 2026-11-22 | d1 | 0/0/0/0/0 | 0/0/0/0/0 | 1/1/0/1/0 | 1/1/0/1/0/0 | 1/1/1/1/0/0 | complete |
| 2026-11-23 | d0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0/0 | 0/0/0/0/0/0 | complete |
| 2026-11-23 | d1 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0/0 | 0/0/0/0/0/0 | complete |
| 2026-11-24 | d0 | 1/1/0/1/1 | 1/1/0/1/1 | 1/1/1/1/1 | 1/1/1/1/1/0 | 3/2/2/2/1/1 | complete |
| 2026-11-24 | d1 | 1/1/0/1/1 | 1/1/0/1/1 | 1/1/0/1/1 | 1/1/1/1/1/0 | 2/1/1/1/1/1 | complete |
| 2026-11-25 | d0 | 1/0/0/0/1 | 1/0/0/0/1 | 2/1/1/1/2 | 2/1/2/1/1/0 | 3/1/2/1/2/0 | complete |
| 2026-11-25 | d1 | 0/0/0/0/– | 1/0/0/0/0 | 2/1/1/1/2 | 2/1/1/1/2/0 | 2/1/2/1/2/0 | complete |
| 2026-11-26 | d0 | 1/0/0/0/0 | 1/0/0/0/0 | 1/0/0/1/1 | 1/0/0/1/1/0 | 1/1/1/1/1/0 | complete |
| 2026-11-26 | d1 | 0/0/0/0/0 | 0/0/0/0/0 | 1/0/0/0/1 | 1/0/0/0/0/0 | 1/0/0/0/1/0 | complete |
| 2026-11-27 | d0 | 2/0/0/0/1 | 2/0/0/0/1 | 2/0/1/0/2 | 2/0/2/0/2/0 | 2/1/2/1/2/0 | complete |
| 2026-11-27 | d1 | 1/0/0/0/1 | 1/0/0/0/1 | 2/0/1/0/2 | 2/0/2/0/2/0 | 2/0/2/1/2/0 | complete |
| 2026-11-28 | d0 | 1/1/0/1/1 | 1/1/0/1/1 | 2/1/1/1/2 | 2/1/1/1/2/0 | 3/1/2/1/2/1 | complete |
| 2026-11-28 | d1 | 2/1/0/1/1 | 2/1/0/1/1 | 2/1/1/1/2 | 2/1/2/1/2/0 | 3/1/2/1/2/1 | complete |
| 2026-11-29 | d0 | 3/2/0/2/2 | 3/2/0/2/2 | 3/2/2/2/2 | 3/2/2/2/2/1 | 3/2/2/2/2/1 | complete |
| 2026-11-29 | d1 | 2/2/0/2/– | 2/2/0/2/2 | 3/2/2/2/2 | 3/2/2/2/2/1 | 3/3/3/3/3/1 | complete |
| 2026-11-30 | d0 | 1/1/0/1/0 | 1/1/0/1/1 | 1/1/1/1/1 | 1/1/1/1/1/0 | 1/1/1/1/1/0 | complete |
| 2026-11-30 | d1 | 1/0/0/0/0 | 1/0/0/0/0 | 1/1/1/1/1 | 1/1/1/1/1/0 | 1/1/1/1/1/0 | complete |
| 2026-12-01 | d0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0/0 | 0/0/0/0/0/0 | complete |
| 2026-12-01 | d1 | 0/0/0/0/– | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0/0 | 0/0/0/0/0/0 | complete |
| 2026-12-02 | d0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0/0 | 0/0/0/0/0/0 | complete |
| 2026-12-03 | d0 | 0/0/0/0/0 | 0/0/0/0/0 | 1/0/1/0/1 | 1/0/1/0/0/0 | 1/0/1/1/0/0 | complete |
| 2026-12-03 | d1 | 1/0/0/0/0 | 1/0/0/0/0 | 1/0/1/0/1 | 1/0/1/0/0/0 | 1/0/1/1/0/0 | complete |
| 2026-12-04 | d0 | 1/0/0/1/1 | 1/0/0/1/1 | 1/0/1/1/1 | 1/0/1/1/0/0 | 1/0/1/1/1/1 | complete |
| 2026-12-04 | d1 | 1/0/0/1/1 | 1/0/0/1/1 | 1/0/1/1/1 | 1/0/1/1/1/0 | 3/0/2/1/1/0 | complete |
| 2026-12-05 | d0 | 3/0/0/1/1 | 3/0/0/1/1 | 3/0/1/1/2 | 3/1/2/1/1/0 | 3/1/2/2/2/1 | complete |
| 2026-12-05 | d1 | 2/0/0/1/1 | 2/0/0/1/1 | 2/1/1/1/2 | 2/1/2/1/1/0 | 3/1/2/2/1/1 | complete |
| 2026-12-06 | d0 | 1/1/0/1/1 | 1/1/0/1/1 | 1/1/1/1/1 | 1/1/1/1/1/1 | 1/1/1/1/1/1 | complete |
| 2026-12-06 | d1 | 1/1/0/1/1 | 1/1/0/1/1 | 1/1/1/1/1 | 1/1/1/1/1/1 | 1/1/1/1/1/1 | complete |
| 2026-12-07 | d0 | 2/1/0/1/1 | 2/1/0/1/1 | 2/1/1/1/2 | 2/1/1/1/1/0 | 3/1/2/2/2/1 | complete |
| 2026-12-07 | d1 | 2/1/0/1/1 | 2/1/0/1/1 | 2/1/1/1/2 | 2/1/2/1/1/0 | 3/2/2/2/2/1 | complete |
| 2026-12-08 | d0 | 1/1/0/1/0 | 1/1/0/1/0 | 1/1/1/1/1 | 1/1/1/1/1/0 | 1/1/1/1/1/0 | complete |
| 2026-12-08 | d1 | 1/1/0/1/0 | 1/1/0/1/0 | 1/1/1/1/1 | 1/1/1/1/1/0 | 1/1/1/1/1/0 | complete |
| 2026-12-09 | d0 | 2/1/0/1/1 | 2/1/0/2/1 | 2/1/2/2/2 | 3/1/2/1/1/1 | 3/2/2/2/2/1 | complete |
| 2026-12-09 | d1 | 3/1/0/1/2 | 3/1/0/1/2 | 3/1/2/1/2 | 3/1/2/1/2/1 | 3/2/2/2/2/1 | complete |
| 2026-12-10 | d0 | 2/0/0/1/1 | 2/0/0/1/1 | 2/0/1/1/2 | 2/0/2/1/1/0 | 3/0/2/2/1/0 | complete |
| 2026-12-10 | d1 | 3/0/0/1/1 | 3/0/0/1/1 | 3/0/1/1/2 | 3/0/2/1/1/1 | 3/1/2/2/2/1 | complete |
