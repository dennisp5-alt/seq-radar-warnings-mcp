# Stage 4 backtest: production, Stage 3 (v1) and Stage 4 (v2) on identical inputs

Generated 2026-12-10T08:04:37.461Z. 45 of 46 issues with data; 43 scored (8 Dec excluded: second storm period crosses midnight). Truth: outcome v2 per forecast window (per lead); 7–9 Dec provisional from the evidence records. Each table uses only issues where every engine shown has a forecast and the truth is known, so all engines are scored on the same cases.

Cells: hits/misses/false alarms/correct negatives, CSI, bias (forecasts ÷ events). **No hazard reaches 5 event issues and 30 cases unless marked; nothing here is an accuracy claim.**

| Question | Thr | Split | n (days) | Event issues (days) | production_archived | production | v1 | v2 | v2_top | v2_weighted |
|---|---|---|---|---|---|---|---|---|---|---|
| development | ≥1 | all | 33 (19) | 9 (5) ✔ | 9/0/9/15 CSI 0.5 b 2 | 9/0/8/16 CSI 0.53 b 1.89 | 9/0/12/12 CSI 0.43 b 2.33 | 9/0/12/12 CSI 0.43 b 2.33 | 9/0/14/10 CSI 0.39 b 2.56 | 9/0/12/12 CSI 0.43 b 2.33 |
| development | ≥2 | all | 33 (19) | 9 (5) ✔ | 9/0/0/24 CSI 1 b 1 | 9/0/0/24 CSI 1 b 1 | 9/0/1/23 CSI 0.9 b 1.11 | 9/0/1/23 CSI 0.9 b 1.11 | 9/0/2/22 CSI 0.82 b 1.22 | 9/0/1/23 CSI 0.9 b 1.11 |
| organised | ≥1 | all | 28 (17) | 4 (3) | 4/0/3/21 CSI 0.57 b 1.75 | 4/0/2/22 CSI 0.67 b 1.5 | 4/0/7/17 CSI 0.36 b 2.75 | 4/0/7/17 CSI 0.36 b 2.75 | 4/0/10/14 CSI 0.29 b 3.5 | 4/0/7/17 CSI 0.36 b 2.75 |
| large hail ≥ 20 mm (v2: severe-hail class) | ≥1 | all | 25 (15) | 1 (1) | 0/1/0/24 CSI 0 b 0 | 0/1/0/24 CSI 0 b 0 | 1/0/9/15 CSI 0.1 b 10 | 0/1/1/23 CSI 0 b 1 | 1/0/2/22 CSI 0.33 b 3 | 0/1/1/23 CSI 0 b 1 |
| any hail reported (v2: ordinary-hail class) | ≥1 | all | 29 (17) | 5 (3) | 0/5/0/24 CSI 0 b 0 | 0/5/0/24 CSI 0 b 0 | 5/0/9/15 CSI 0.36 b 2.8 | 5/0/9/15 CSI 0.36 b 2.8 | 5/0/12/12 CSI 0.29 b 3.4 | 5/0/9/15 CSI 0.36 b 2.8 |
| rain | ≥1 | all | 40 (23) | 2 (1) | 2/0/18/20 CSI 0.1 b 10 | 2/0/19/19 CSI 0.1 b 10.5 | 2/0/24/14 CSI 0.08 b 13 | 2/0/20/18 CSI 0.09 b 11 | 2/0/23/15 CSI 0.08 b 12.5 | 2/0/20/18 CSI 0.09 b 11 |
| rain | ≥2 | all | 40 (23) | 2 (1) | 0/2/2/36 CSI 0 b 1 | 0/2/2/36 CSI 0 b 1 | 2/0/11/27 CSI 0.15 b 6.5 | 0/2/6/32 CSI 0 b 3 | 2/0/9/29 CSI 0.18 b 5.5 | 0/2/6/32 CSI 0 b 3 |
| wind class vs 90 km/h (Stage 3 definition, kept) | ≥1 | all | 43 (23) | 1 (1) | 1/0/19/23 CSI 0.05 b 20 | 1/0/18/24 CSI 0.05 b 19 | 1/0/25/17 CSI 0.04 b 26 | 1/0/25/17 CSI 0.04 b 26 | 1/0/32/10 CSI 0.03 b 33 | 1/0/25/17 CSI 0.04 b 26 |
| strong convective gust ≥ 60 km/h (thunderstorm-attributable) | ≥1 | all | 43 (23) | 9 (5) ✔ | 9/0/11/23 CSI 0.45 b 2.22 | 9/0/10/24 CSI 0.47 b 2.11 | 9/0/17/17 CSI 0.35 b 2.89 | 9/0/17/17 CSI 0.35 b 2.89 | 9/0/24/10 CSI 0.27 b 3.67 | 9/0/17/17 CSI 0.35 b 2.89 |
| severe damaging gust ≥ 90 km/h (thunderstorm-attributable) | ≥2 | all | 43 (23) | 1 (1) | 1/0/2/40 CSI 0.33 b 3 | 1/0/3/39 CSI 0.25 b 4 | 1/0/3/39 CSI 0.25 b 4 | 1/0/2/40 CSI 0.33 b 3 | 1/0/9/33 CSI 0.1 b 10 | 1/0/2/40 CSI 0.33 b 3 |
| development | ≥1 | d0 | 19 (19) | 5 (5) | 5/0/5/9 CSI 0.5 b 2 | 5/0/5/9 CSI 0.5 b 2 | 5/0/7/7 CSI 0.42 b 2.4 | 5/0/7/7 CSI 0.42 b 2.4 | 5/0/8/6 CSI 0.38 b 2.6 | 5/0/7/7 CSI 0.42 b 2.4 |
| development | ≥2 | d0 | 19 (19) | 5 (5) | 5/0/0/14 CSI 1 b 1 | 5/0/0/14 CSI 1 b 1 | 5/0/1/13 CSI 0.83 b 1.2 | 5/0/1/13 CSI 0.83 b 1.2 | 5/0/1/13 CSI 0.83 b 1.2 | 5/0/1/13 CSI 0.83 b 1.2 |
| organised | ≥1 | d0 | 16 (16) | 2 (2) | 2/0/2/12 CSI 0.5 b 2 | 2/0/2/12 CSI 0.5 b 2 | 2/0/4/10 CSI 0.33 b 3 | 2/0/4/10 CSI 0.33 b 3 | 2/0/6/8 CSI 0.25 b 4 | 2/0/4/10 CSI 0.33 b 3 |
| large hail ≥ 20 mm (v2: severe-hail class) | ≥1 | d0 | 14 (14) | 0 (0) | 0/0/0/14 | 0/0/0/14 | 0/0/5/9 CSI 0 | 0/0/1/13 CSI 0 | 0/0/1/13 CSI 0 | 0/0/1/13 CSI 0 |
| any hail reported (v2: ordinary-hail class) | ≥1 | d0 | 17 (17) | 3 (3) | 0/3/0/14 CSI 0 b 0 | 0/3/0/14 CSI 0 b 0 | 3/0/5/9 CSI 0.38 b 2.67 | 3/0/5/9 CSI 0.38 b 2.67 | 3/0/7/7 CSI 0.3 b 3.33 | 3/0/5/9 CSI 0.38 b 2.67 |
| rain | ≥1 | d0 | 23 (23) | 1 (1) | 1/0/11/11 CSI 0.08 b 12 | 1/0/12/10 CSI 0.08 b 13 | 1/0/14/8 CSI 0.07 b 15 | 1/0/12/10 CSI 0.08 b 13 | 1/0/13/9 CSI 0.07 b 14 | 1/0/12/10 CSI 0.08 b 13 |
| rain | ≥2 | d0 | 23 (23) | 1 (1) | 0/1/1/21 CSI 0 b 1 | 0/1/1/21 CSI 0 b 1 | 1/0/7/15 CSI 0.13 b 8 | 0/1/3/19 CSI 0 b 3 | 1/0/6/16 CSI 0.14 b 7 | 0/1/3/19 CSI 0 b 3 |
| wind class vs 90 km/h (Stage 3 definition, kept) | ≥1 | d0 | 23 (23) | 1 (1) | 1/0/10/12 CSI 0.09 b 11 | 1/0/10/12 CSI 0.09 b 11 | 1/0/13/9 CSI 0.07 b 14 | 1/0/13/9 CSI 0.07 b 14 | 1/0/16/6 CSI 0.06 b 17 | 1/0/13/9 CSI 0.07 b 14 |
| strong convective gust ≥ 60 km/h (thunderstorm-attributable) | ≥1 | d0 | 23 (23) | 5 (5) | 5/0/6/12 CSI 0.45 b 2.2 | 5/0/6/12 CSI 0.45 b 2.2 | 5/0/9/9 CSI 0.36 b 2.8 | 5/0/9/9 CSI 0.36 b 2.8 | 5/0/12/6 CSI 0.29 b 3.4 | 5/0/9/9 CSI 0.36 b 2.8 |
| severe damaging gust ≥ 90 km/h (thunderstorm-attributable) | ≥2 | d0 | 23 (23) | 1 (1) | 1/0/1/21 CSI 0.5 b 2 | 1/0/2/20 CSI 0.33 b 3 | 1/0/2/20 CSI 0.33 b 3 | 1/0/1/21 CSI 0.5 b 2 | 1/0/5/17 CSI 0.17 b 6 | 1/0/1/21 CSI 0.5 b 2 |
| development | ≥1 | d1 | 14 (14) | 4 (4) | 4/0/4/6 CSI 0.5 b 2 | 4/0/3/7 CSI 0.57 b 1.75 | 4/0/5/5 CSI 0.44 b 2.25 | 4/0/5/5 CSI 0.44 b 2.25 | 4/0/6/4 CSI 0.4 b 2.5 | 4/0/5/5 CSI 0.44 b 2.25 |
| development | ≥2 | d1 | 14 (14) | 4 (4) | 4/0/0/10 CSI 1 b 1 | 4/0/0/10 CSI 1 b 1 | 4/0/0/10 CSI 1 b 1 | 4/0/0/10 CSI 1 b 1 | 4/0/1/9 CSI 0.8 b 1.25 | 4/0/0/10 CSI 1 b 1 |
| organised | ≥1 | d1 | 12 (12) | 2 (2) | 2/0/1/9 CSI 0.67 b 1.5 | 2/0/0/10 CSI 1 b 1 | 2/0/3/7 CSI 0.4 b 2.5 | 2/0/3/7 CSI 0.4 b 2.5 | 2/0/4/6 CSI 0.33 b 3 | 2/0/3/7 CSI 0.4 b 2.5 |
| large hail ≥ 20 mm (v2: severe-hail class) | ≥1 | d1 | 11 (11) | 1 (1) | 0/1/0/10 CSI 0 b 0 | 0/1/0/10 CSI 0 b 0 | 1/0/4/6 CSI 0.2 b 5 | 0/1/0/10 CSI 0 b 0 | 1/0/1/9 CSI 0.5 b 2 | 0/1/0/10 CSI 0 b 0 |
| any hail reported (v2: ordinary-hail class) | ≥1 | d1 | 12 (12) | 2 (2) | 0/2/0/10 CSI 0 b 0 | 0/2/0/10 CSI 0 b 0 | 2/0/4/6 CSI 0.33 b 3 | 2/0/4/6 CSI 0.33 b 3 | 2/0/5/5 CSI 0.29 b 3.5 | 2/0/4/6 CSI 0.33 b 3 |
| rain | ≥1 | d1 | 17 (17) | 1 (1) | 1/0/7/9 CSI 0.13 b 8 | 1/0/7/9 CSI 0.13 b 8 | 1/0/10/6 CSI 0.09 b 11 | 1/0/8/8 CSI 0.11 b 9 | 1/0/10/6 CSI 0.09 b 11 | 1/0/8/8 CSI 0.11 b 9 |
| rain | ≥2 | d1 | 17 (17) | 1 (1) | 0/1/1/15 CSI 0 b 1 | 0/1/1/15 CSI 0 b 1 | 1/0/4/12 CSI 0.2 b 5 | 0/1/3/13 CSI 0 b 3 | 1/0/3/13 CSI 0.25 b 4 | 0/1/3/13 CSI 0 b 3 |
| wind class vs 90 km/h (Stage 3 definition, kept) | ≥1 | d1 | 20 (20) | 0 (0) | 0/0/9/11 CSI 0 | 0/0/8/12 CSI 0 | 0/0/12/8 CSI 0 | 0/0/12/8 CSI 0 | 0/0/16/4 CSI 0 | 0/0/12/8 CSI 0 |
| strong convective gust ≥ 60 km/h (thunderstorm-attributable) | ≥1 | d1 | 20 (20) | 4 (4) | 4/0/5/11 CSI 0.44 b 2.25 | 4/0/4/12 CSI 0.5 b 2 | 4/0/8/8 CSI 0.33 b 3 | 4/0/8/8 CSI 0.33 b 3 | 4/0/12/4 CSI 0.25 b 4 | 4/0/8/8 CSI 0.33 b 3 |
| severe damaging gust ≥ 90 km/h (thunderstorm-attributable) | ≥2 | d1 | 20 (20) | 0 (0) | 0/0/1/19 CSI 0 | 0/0/1/19 CSI 0 | 0/0/1/19 CSI 0 | 0/0/1/19 CSI 0 | 0/0/4/16 CSI 0 | 0/0/1/19 CSI 0 |
| development | ≥1 | november | 19 (11) | 3 (2) | 3/0/5/11 CSI 0.38 b 2.67 | 3/0/4/12 CSI 0.43 b 2.33 | 3/0/7/9 CSI 0.3 b 3.33 | 3/0/7/9 CSI 0.3 b 3.33 | 3/0/9/7 CSI 0.25 b 4 | 3/0/7/9 CSI 0.3 b 3.33 |
| development | ≥2 | november | 19 (11) | 3 (2) | 3/0/0/16 CSI 1 b 1 | 3/0/0/16 CSI 1 b 1 | 3/0/1/15 CSI 0.75 b 1.33 | 3/0/1/15 CSI 0.75 b 1.33 | 3/0/1/15 CSI 0.75 b 1.33 | 3/0/1/15 CSI 0.75 b 1.33 |
| organised | ≥1 | november | 18 (11) | 2 (2) | 2/0/2/14 CSI 0.5 b 2 | 2/0/1/15 CSI 0.67 b 1.5 | 2/0/6/10 CSI 0.25 b 4 | 2/0/6/10 CSI 0.25 b 4 | 2/0/9/7 CSI 0.18 b 5.5 | 2/0/6/10 CSI 0.25 b 4 |
| large hail ≥ 20 mm (v2: severe-hail class) | ≥1 | november | 16 (9) | 0 (0) | 0/0/0/16 | 0/0/0/16 | 0/0/4/12 CSI 0 | 0/0/0/16 | 0/0/1/15 CSI 0 | 0/0/0/16 |
| any hail reported (v2: ordinary-hail class) | ≥1 | november | 17 (10) | 1 (1) | 0/1/0/16 CSI 0 b 0 | 0/1/0/16 CSI 0 b 0 | 1/0/4/12 CSI 0.2 b 5 | 1/0/4/12 CSI 0.2 b 5 | 1/0/7/9 CSI 0.13 b 8 | 1/0/4/12 CSI 0.2 b 5 |
| rain | ≥1 | november | 27 (15) | 0 (0) | 0/0/11/16 CSI 0 | 0/0/12/15 CSI 0 | 0/0/15/12 CSI 0 | 0/0/14/13 CSI 0 | 0/0/16/11 CSI 0 | 0/0/14/13 CSI 0 |
| rain | ≥2 | november | 27 (15) | 0 (0) | 0/0/1/26 CSI 0 | 0/0/1/26 CSI 0 | 0/0/7/20 CSI 0 | 0/0/5/22 CSI 0 | 0/0/6/21 CSI 0 | 0/0/5/22 CSI 0 |
| wind class vs 90 km/h (Stage 3 definition, kept) | ≥1 | november | 29 (15) | 1 (1) | 1/0/10/18 CSI 0.09 b 11 | 1/0/9/19 CSI 0.1 b 10 | 1/0/16/12 CSI 0.06 b 17 | 1/0/16/12 CSI 0.06 b 17 | 1/0/21/7 CSI 0.05 b 22 | 1/0/16/12 CSI 0.06 b 17 |
| strong convective gust ≥ 60 km/h (thunderstorm-attributable) | ≥1 | november | 29 (15) | 3 (2) | 3/0/8/18 CSI 0.27 b 3.67 | 3/0/7/19 CSI 0.3 b 3.33 | 3/0/14/12 CSI 0.18 b 5.67 | 3/0/14/12 CSI 0.18 b 5.67 | 3/0/19/7 CSI 0.14 b 7.33 | 3/0/14/12 CSI 0.18 b 5.67 |
| severe damaging gust ≥ 90 km/h (thunderstorm-attributable) | ≥2 | november | 29 (15) | 1 (1) | 1/0/2/26 CSI 0.33 b 3 | 1/0/2/26 CSI 0.33 b 3 | 1/0/2/26 CSI 0.33 b 3 | 1/0/2/26 CSI 0.33 b 3 | 1/0/3/25 CSI 0.25 b 4 | 1/0/2/26 CSI 0.33 b 3 |
| development | ≥1 | december | 14 (8) | 6 (3) | 6/0/4/4 CSI 0.6 b 1.67 | 6/0/4/4 CSI 0.6 b 1.67 | 6/0/5/3 CSI 0.55 b 1.83 | 6/0/5/3 CSI 0.55 b 1.83 | 6/0/5/3 CSI 0.55 b 1.83 | 6/0/5/3 CSI 0.55 b 1.83 |
| development | ≥2 | december | 14 (8) | 6 (3) | 6/0/0/8 CSI 1 b 1 | 6/0/0/8 CSI 1 b 1 | 6/0/0/8 CSI 1 b 1 | 6/0/0/8 CSI 1 b 1 | 6/0/1/7 CSI 0.86 b 1.17 | 6/0/0/8 CSI 1 b 1 |
| organised | ≥1 | december | 10 (6) | 2 (1) | 2/0/1/7 CSI 0.67 b 1.5 | 2/0/1/7 CSI 0.67 b 1.5 | 2/0/1/7 CSI 0.67 b 1.5 | 2/0/1/7 CSI 0.67 b 1.5 | 2/0/1/7 CSI 0.67 b 1.5 | 2/0/1/7 CSI 0.67 b 1.5 |
| large hail ≥ 20 mm (v2: severe-hail class) | ≥1 | december | 9 (6) | 1 (1) | 0/1/0/8 CSI 0 b 0 | 0/1/0/8 CSI 0 b 0 | 1/0/5/3 CSI 0.17 b 6 | 0/1/1/7 CSI 0 b 1 | 1/0/1/7 CSI 0.5 b 2 | 0/1/1/7 CSI 0 b 1 |
| any hail reported (v2: ordinary-hail class) | ≥1 | december | 12 (7) | 4 (2) | 0/4/0/8 CSI 0 b 0 | 0/4/0/8 CSI 0 b 0 | 4/0/5/3 CSI 0.44 b 2.25 | 4/0/5/3 CSI 0.44 b 2.25 | 4/0/5/3 CSI 0.44 b 2.25 | 4/0/5/3 CSI 0.44 b 2.25 |
| rain | ≥1 | december | 13 (8) | 2 (1) | 2/0/7/4 CSI 0.22 b 4.5 | 2/0/7/4 CSI 0.22 b 4.5 | 2/0/9/2 CSI 0.18 b 5.5 | 2/0/6/5 CSI 0.25 b 4 | 2/0/7/4 CSI 0.22 b 4.5 | 2/0/6/5 CSI 0.25 b 4 |
| rain | ≥2 | december | 13 (8) | 2 (1) | 0/2/1/10 CSI 0 b 0.5 | 0/2/1/10 CSI 0 b 0.5 | 2/0/4/7 CSI 0.33 b 3 | 0/2/1/10 CSI 0 b 0.5 | 2/0/3/8 CSI 0.4 b 2.5 | 0/2/1/10 CSI 0 b 0.5 |
| wind class vs 90 km/h (Stage 3 definition, kept) | ≥1 | december | 14 (8) | 0 (0) | 0/0/9/5 CSI 0 | 0/0/9/5 CSI 0 | 0/0/9/5 CSI 0 | 0/0/9/5 CSI 0 | 0/0/11/3 CSI 0 | 0/0/9/5 CSI 0 |
| strong convective gust ≥ 60 km/h (thunderstorm-attributable) | ≥1 | december | 14 (8) | 6 (3) | 6/0/3/5 CSI 0.67 b 1.5 | 6/0/3/5 CSI 0.67 b 1.5 | 6/0/3/5 CSI 0.67 b 1.5 | 6/0/3/5 CSI 0.67 b 1.5 | 6/0/5/3 CSI 0.55 b 1.83 | 6/0/3/5 CSI 0.67 b 1.5 |
| severe damaging gust ≥ 90 km/h (thunderstorm-attributable) | ≥2 | december | 14 (8) | 0 (0) | 0/0/0/14 | 0/0/1/13 CSI 0 | 0/0/1/13 CSI 0 | 0/0/0/14 | 0/0/6/8 CSI 0 | 0/0/0/14 |
| development | ≥1 | independent_from_9dec | 2 (1) | 2 (1) | 2/0/0/0 CSI 1 b 1 | 2/0/0/0 CSI 1 b 1 | 2/0/0/0 CSI 1 b 1 | 2/0/0/0 CSI 1 b 1 | 2/0/0/0 CSI 1 b 1 | 2/0/0/0 CSI 1 b 1 |
| development | ≥2 | independent_from_9dec | 2 (1) | 2 (1) | 2/0/0/0 CSI 1 b 1 | 2/0/0/0 CSI 1 b 1 | 2/0/0/0 CSI 1 b 1 | 2/0/0/0 CSI 1 b 1 | 2/0/0/0 CSI 1 b 1 | 2/0/0/0 CSI 1 b 1 |
| any hail reported (v2: ordinary-hail class) | ≥1 | independent_from_9dec | 2 (1) | 2 (1) | 0/2/0/0 CSI 0 b 0 | 0/2/0/0 CSI 0 b 0 | 2/0/0/0 CSI 1 b 1 | 2/0/0/0 CSI 1 b 1 | 2/0/0/0 CSI 1 b 1 | 2/0/0/0 CSI 1 b 1 |
| rain | ≥1 | independent_from_9dec | 2 (1) | 0 (0) | 0/0/2/0 CSI 0 | 0/0/2/0 CSI 0 | 0/0/2/0 CSI 0 | 0/0/2/0 CSI 0 | 0/0/2/0 CSI 0 | 0/0/2/0 CSI 0 |
| rain | ≥2 | independent_from_9dec | 2 (1) | 0 (0) | 0/0/1/1 CSI 0 | 0/0/1/1 CSI 0 | 0/0/2/0 CSI 0 | 0/0/1/1 CSI 0 | 0/0/2/0 CSI 0 | 0/0/1/1 CSI 0 |
| wind class vs 90 km/h (Stage 3 definition, kept) | ≥1 | independent_from_9dec | 2 (1) | 0 (0) | 0/0/2/0 CSI 0 | 0/0/2/0 CSI 0 | 0/0/2/0 CSI 0 | 0/0/2/0 CSI 0 | 0/0/2/0 CSI 0 | 0/0/2/0 CSI 0 |
| strong convective gust ≥ 60 km/h (thunderstorm-attributable) | ≥1 | independent_from_9dec | 2 (1) | 2 (1) | 2/0/0/0 CSI 1 b 1 | 2/0/0/0 CSI 1 b 1 | 2/0/0/0 CSI 1 b 1 | 2/0/0/0 CSI 1 b 1 | 2/0/0/0 CSI 1 b 1 | 2/0/0/0 CSI 1 b 1 |
| severe damaging gust ≥ 90 km/h (thunderstorm-attributable) | ≥2 | independent_from_9dec | 2 (1) | 0 (0) | 0/0/0/2 | 0/0/1/1 CSI 0 | 0/0/1/1 CSI 0 | 0/0/0/2 | 0/0/2/0 CSI 0 | 0/0/0/2 |
| development | ≥1 | fewer_models | 4 (4) | 1 (1) | 1/0/2/1 CSI 0.33 b 3 | 1/0/1/2 CSI 0.5 b 2 | 1/0/2/1 CSI 0.33 b 3 | 1/0/2/1 CSI 0.33 b 3 | 1/0/2/1 CSI 0.33 b 3 | 1/0/2/1 CSI 0.33 b 3 |
| development | ≥2 | fewer_models | 4 (4) | 1 (1) | 1/0/0/3 CSI 1 b 1 | 1/0/0/3 CSI 1 b 1 | 1/0/0/3 CSI 1 b 1 | 1/0/0/3 CSI 1 b 1 | 1/0/0/3 CSI 1 b 1 | 1/0/0/3 CSI 1 b 1 |
| organised | ≥1 | fewer_models | 4 (4) | 1 (1) | 1/0/2/1 CSI 0.33 b 3 | 1/0/1/2 CSI 0.5 b 2 | 1/0/2/1 CSI 0.33 b 3 | 1/0/2/1 CSI 0.33 b 3 | 1/0/2/1 CSI 0.33 b 3 | 1/0/2/1 CSI 0.33 b 3 |
| large hail ≥ 20 mm (v2: severe-hail class) | ≥1 | fewer_models | 3 (3) | 0 (0) | 0/0/0/3 | 0/0/0/3 | 0/0/2/1 CSI 0 | 0/0/0/3 | 0/0/1/2 CSI 0 | 0/0/0/3 |
| any hail reported (v2: ordinary-hail class) | ≥1 | fewer_models | 4 (4) | 1 (1) | 0/1/0/3 CSI 0 b 0 | 0/1/0/3 CSI 0 b 0 | 1/0/2/1 CSI 0.33 b 3 | 1/0/2/1 CSI 0.33 b 3 | 1/0/2/1 CSI 0.33 b 3 | 1/0/2/1 CSI 0.33 b 3 |
| rain | ≥1 | fewer_models | 4 (4) | 0 (0) | 0/0/1/3 CSI 0 | 0/0/2/2 CSI 0 | 0/0/2/2 CSI 0 | 0/0/2/2 CSI 0 | 0/0/3/1 CSI 0 | 0/0/2/2 CSI 0 |
| rain | ≥2 | fewer_models | 4 (4) | 0 (0) | 0/0/0/4 | 0/0/0/4 | 0/0/1/3 CSI 0 | 0/0/0/4 | 0/0/0/4 | 0/0/0/4 |
| wind class vs 90 km/h (Stage 3 definition, kept) | ≥1 | fewer_models | 4 (4) | 1 (1) | 1/0/2/1 CSI 0.33 b 3 | 1/0/1/2 CSI 0.5 b 2 | 1/0/2/1 CSI 0.33 b 3 | 1/0/2/1 CSI 0.33 b 3 | 1/0/2/1 CSI 0.33 b 3 | 1/0/2/1 CSI 0.33 b 3 |
| strong convective gust ≥ 60 km/h (thunderstorm-attributable) | ≥1 | fewer_models | 4 (4) | 1 (1) | 1/0/2/1 CSI 0.33 b 3 | 1/0/1/2 CSI 0.5 b 2 | 1/0/2/1 CSI 0.33 b 3 | 1/0/2/1 CSI 0.33 b 3 | 1/0/2/1 CSI 0.33 b 3 | 1/0/2/1 CSI 0.33 b 3 |
| severe damaging gust ≥ 90 km/h (thunderstorm-attributable) | ≥2 | fewer_models | 4 (4) | 1 (1) | 1/0/0/3 CSI 1 b 1 | 1/0/0/3 CSI 1 b 1 | 1/0/0/3 CSI 1 b 1 | 1/0/0/3 CSI 1 b 1 | 1/0/0/3 CSI 1 b 1 | 1/0/0/3 CSI 1 b 1 |

## Quiet issues (no storms observed)

24 issues on 14 days.

| Engine | Any class ≥1 | Hail, wind or rain ≥1 | Development ≥2 |
|---|---|---|---|
| production_archived | 9 | 6 | 0 |
| production | 8 | 5 | 0 |
| v1 | 12 | 12 | 1 |
| v2 | 12 | 12 | 1 |
| v2_top | 14 | 14 | 2 |
| v2_weighted | 12 | 12 | 1 |
| v2_stage3_hail | 12 | 12 | 1 |
| v2_stage3_rain | 12 | 12 | 1 |
| v2_stage3_rules | 12 | 12 | 1 |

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
| 2026-11-17 | d0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0/0 | 1/1/1/1/0/0 | ecmwf_ifs025: stage4 fields not downloaded; ncep_gfs_seamless: stage4 fields not downloaded; dwd_icon_global: stage4 fields not downloaded; ukmo_global_deterministic_10km: stage4 fields not downloaded |
| 2026-11-17 | d1 | 1/1/0/1/0 | 0/0/0/0/0 | 1/1/1/1/0 | 1/1/1/1/0/0 | 1/1/1/1/1/1 | ecmwf_ifs025: stage4 fields not downloaded; ncep_gfs_seamless: stage4 fields not downloaded; dwd_icon_global: stage4 fields not downloaded |
| 2026-11-18 | d0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0/0 | 0/0/0/0/0/0 | ecmwf_ifs025: stage4 fields not downloaded; ncep_gfs_seamless: stage4 fields not downloaded; dwd_icon_global: stage4 fields not downloaded; ukmo_global_deterministic_10km: stage4 fields not downloaded |
| 2026-11-18 | d1 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0/0 | 1/1/0/1/0/0 | ecmwf_ifs025: stage4 fields not downloaded; ncep_gfs_seamless: stage4 fields not downloaded; dwd_icon_global: stage4 fields not downloaded; ukmo_global_deterministic_10km: stage4 fields not downloaded |
| 2026-11-19 | d0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0/0 | 0/0/0/0/0/0 | ecmwf_ifs025: stage4 fields not downloaded; ncep_gfs_seamless: stage4 fields not downloaded; dwd_icon_global: stage4 fields not downloaded; ukmo_global_deterministic_10km: stage4 fields not downloaded |
| 2026-11-19 | d1 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0/0 | 0/0/0/0/0/0 | ecmwf_ifs025: stage4 fields not downloaded; ncep_gfs_seamless: stage4 fields not downloaded; dwd_icon_global: stage4 fields not downloaded; ukmo_global_deterministic_10km: stage4 fields not downloaded |
| 2026-11-20 | d0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0/0 | 0/0/0/0/0/0 | ecmwf_ifs025: stage4 fields not downloaded; ncep_gfs_seamless: stage4 fields not downloaded; dwd_icon_global: stage4 fields not downloaded; ukmo_global_deterministic_10km: stage4 fields not downloaded |
| 2026-11-20 | d1 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0/0 | 0/0/0/0/0/0 | ecmwf_ifs025: stage4 fields not downloaded; ncep_gfs_seamless: stage4 fields not downloaded; dwd_icon_global: stage4 fields not downloaded; ukmo_global_deterministic_10km: stage4 fields not downloaded |
| 2026-11-21 | d0 | 1/1/0/1/1 | 1/1/0/1/1 | 1/1/1/1/1 | 1/1/1/1/1/0 | 2/1/2/1/1/1 | ecmwf_ifs025: stage4 fields not downloaded; ncep_gfs_seamless: stage4 fields not downloaded; dwd_icon_global: stage4 fields not downloaded; ukmo_global_deterministic_10km: stage4 fields not downloaded |
| 2026-11-21 | d1 | 1/1/0/1/1 | 1/1/0/1/1 | 1/1/1/1/1 | 1/1/1/1/1/0 | 1/1/1/1/1/0 | ecmwf_ifs025: stage4 fields not downloaded; ncep_gfs_seamless: stage4 fields not downloaded; dwd_icon_global: stage4 fields not downloaded; ukmo_global_deterministic_10km: stage4 fields not downloaded |
| 2026-11-22 | d0 | 0/0/0/0/0 | 0/0/0/0/0 | 1/1/0/1/0 | 1/1/0/1/0/0 | 1/1/0/1/0/0 | ecmwf_ifs025: stage4 fields not downloaded; ncep_gfs_seamless: stage4 fields not downloaded; dwd_icon_global: stage4 fields not downloaded; ukmo_global_deterministic_10km: stage4 fields not downloaded |
| 2026-11-22 | d1 | 0/0/0/0/0 | 0/0/0/0/0 | 1/1/0/1/0 | 1/1/0/1/0/0 | 1/1/1/1/0/0 | ecmwf_ifs025: stage4 fields not downloaded; ncep_gfs_seamless: stage4 fields not downloaded; dwd_icon_global: stage4 fields not downloaded; ukmo_global_deterministic_10km: stage4 fields not downloaded |
| 2026-11-23 | d0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0/0 | 0/0/0/0/0/0 | ecmwf_ifs025: stage4 fields not downloaded; dwd_icon_global: stage4 fields not downloaded; ukmo_global_deterministic_10km: stage4 fields not downloaded |
| 2026-11-23 | d1 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0/0 | 0/0/0/0/0/0 | ecmwf_ifs025: stage4 fields not downloaded; ncep_gfs_seamless: stage4 fields not downloaded; dwd_icon_global: stage4 fields not downloaded; ukmo_global_deterministic_10km: stage4 fields not downloaded |
| 2026-11-24 | d0 | 1/1/0/1/1 | 1/1/0/1/1 | 1/1/1/1/1 | 1/1/1/1/1/0 | 3/2/2/2/1/1 | complete |
| 2026-11-24 | d1 | 1/1/0/1/1 | 1/1/0/1/1 | 1/1/0/1/1 | 1/1/1/1/1/0 | 2/1/1/1/1/0 | ukmo_global_deterministic_10km: stage4 fields not downloaded |
| 2026-11-25 | d0 | 1/0/0/0/1 | 1/0/0/0/1 | 2/1/1/1/2 | 2/1/2/1/1/0 | 3/1/2/1/2/0 | ecmwf_ifs025: stage4 fields not downloaded; ncep_gfs_seamless: stage4 fields not downloaded; dwd_icon_global: stage4 fields not downloaded; ukmo_global_deterministic_10km: stage4 fields not downloaded |
| 2026-11-25 | d1 | 0/0/0/0/– | 1/0/0/0/0 | 2/1/1/1/2 | 2/1/1/1/2/0 | 2/1/2/1/2/0 | ecmwf_ifs025: stage4 fields not downloaded; dwd_icon_global: stage4 fields not downloaded |
| 2026-11-26 | d0 | 1/0/0/0/0 | 1/0/0/0/0 | 1/0/0/1/1 | 1/0/0/1/1/0 | 1/1/1/1/1/0 | ecmwf_ifs025: stage4 fields not downloaded; ncep_gfs_seamless: stage4 fields not downloaded; dwd_icon_global: stage4 fields not downloaded; ukmo_global_deterministic_10km: stage4 fields not downloaded |
| 2026-11-26 | d1 | 0/0/0/0/0 | 0/0/0/0/0 | 1/0/0/0/1 | 1/0/0/0/0/0 | 1/0/1/1/1/0 | ecmwf_ifs025: stage4 fields not downloaded; ncep_gfs_seamless: stage4 fields not downloaded; dwd_icon_global: stage4 fields not downloaded; ukmo_global_deterministic_10km: stage4 fields not downloaded |
| 2026-11-27 | d0 | 2/0/0/0/1 | 2/0/0/0/1 | 2/0/1/0/2 | 2/0/2/0/2/0 | 2/1/2/1/2/0 | ecmwf_ifs025: stage4 fields not downloaded; ncep_gfs_seamless: stage4 fields not downloaded; dwd_icon_global: stage4 fields not downloaded; ukmo_global_deterministic_10km: stage4 fields not downloaded |
| 2026-11-27 | d1 | 1/0/0/0/1 | 1/0/0/0/1 | 2/0/1/0/2 | 2/0/2/0/2/0 | 2/0/2/1/2/0 | ecmwf_ifs025: stage4 fields not downloaded; ncep_gfs_seamless: stage4 fields not downloaded; dwd_icon_global: stage4 fields not downloaded; ukmo_global_deterministic_10km: stage4 fields not downloaded |
| 2026-11-28 | d0 | 1/1/0/1/1 | 1/1/0/1/1 | 2/1/1/1/2 | 2/1/1/1/2/0 | 3/1/2/1/2/1 | complete |
| 2026-11-28 | d1 | 2/1/0/1/1 | 2/1/0/1/1 | 2/1/1/1/2 | 2/1/2/1/2/0 | 3/1/2/1/2/1 | complete |
| 2026-11-29 | d0 | 3/2/0/2/2 | 3/2/0/2/2 | 3/2/2/2/2 | 3/2/2/2/2/1 | 3/2/2/2/2/1 | complete |
| 2026-11-29 | d1 | 2/2/0/2/– | 2/2/0/2/2 | 3/2/2/2/2 | 3/2/2/2/2/1 | 3/3/3/3/3/1 | complete |
| 2026-11-30 | d0 | 1/1/0/1/0 | 1/1/0/1/1 | 1/1/1/1/1 | 1/1/1/1/1/0 | 1/1/1/1/1/0 | ecmwf_ifs025: stage4 fields not downloaded; dwd_icon_global: stage4 fields not downloaded; ukmo_global_deterministic_10km: stage4 fields not downloaded |
| 2026-11-30 | d1 | 1/0/0/0/0 | 1/0/0/0/0 | 1/1/1/1/1 | 1/1/1/1/1/0 | 1/1/1/1/1/0 | ecmwf_ifs025: stage4 fields not downloaded; ncep_gfs_seamless: stage4 fields not downloaded; dwd_icon_global: stage4 fields not downloaded; ukmo_global_deterministic_10km: stage4 fields not downloaded |
| 2026-12-01 | d0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0/0 | 0/0/0/0/0/0 | ecmwf_ifs025: stage4 fields not downloaded; dwd_icon_global: stage4 fields not downloaded; ukmo_global_deterministic_10km: stage4 fields not downloaded |
| 2026-12-01 | d1 | 0/0/0/0/– | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0/0 | 0/0/0/0/0/0 | ecmwf_ifs025: stage4 fields not downloaded; ncep_gfs_seamless: stage4 fields not downloaded; dwd_icon_global: stage4 fields not downloaded; ukmo_global_deterministic_10km: stage4 fields not downloaded |
| 2026-12-02 | d0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0 | 0/0/0/0/0/0 | 0/0/0/0/0/0 | ecmwf_ifs025: stage4 fields not downloaded; ncep_gfs_seamless: stage4 fields not downloaded; dwd_icon_global: stage4 fields not downloaded; ukmo_global_deterministic_10km: stage4 fields not downloaded |
| 2026-12-03 | d0 | 0/0/0/0/0 | 0/0/0/0/0 | 1/0/1/0/1 | 1/0/1/0/0/0 | 1/0/1/1/0/0 | ecmwf_ifs025: stage4 fields not downloaded; ncep_gfs_seamless: stage4 fields not downloaded; dwd_icon_global: stage4 fields not downloaded; ukmo_global_deterministic_10km: stage4 fields not downloaded |
| 2026-12-03 | d1 | 1/0/0/0/0 | 1/0/0/0/0 | 1/0/1/0/1 | 1/0/1/0/0/0 | 1/0/1/1/0/0 | ecmwf_ifs025: stage4 fields not downloaded; ncep_gfs_seamless: stage4 fields not downloaded; dwd_icon_global: stage4 fields not downloaded; ukmo_global_deterministic_10km: stage4 fields not downloaded |
| 2026-12-04 | d0 | 1/0/0/1/1 | 1/0/0/1/1 | 1/0/1/1/1 | 1/0/1/1/0/0 | 1/0/1/1/1/0 | ecmwf_ifs025: stage4 fields not downloaded; ncep_gfs_seamless: stage4 fields not downloaded; dwd_icon_global: stage4 fields not downloaded; ukmo_global_deterministic_10km: stage4 fields not downloaded |
| 2026-12-04 | d1 | 1/0/0/1/1 | 1/0/0/1/1 | 1/0/1/1/1 | 1/0/1/1/1/0 | 2/0/2/1/1/0 | ecmwf_ifs025: stage4 fields not downloaded; ncep_gfs_seamless: stage4 fields not downloaded; dwd_icon_global: stage4 fields not downloaded; ukmo_global_deterministic_10km: stage4 fields not downloaded |
| 2026-12-05 | d0 | 3/0/0/1/1 | 3/0/0/1/1 | 3/0/1/1/2 | 3/1/2/1/1/0 | 3/1/2/2/2/1 | complete |
| 2026-12-05 | d1 | 2/0/0/1/1 | 2/0/0/1/1 | 2/1/1/1/2 | 2/1/2/1/1/0 | 3/1/2/2/1/1 | complete |
| 2026-12-06 | d0 | 1/1/0/1/1 | 1/1/0/1/1 | 1/1/1/1/1 | 1/1/1/1/1/1 | 1/1/1/1/1/1 | ecmwf_ifs025: stage4 fields not downloaded; ncep_gfs_seamless: stage4 fields not downloaded; dwd_icon_global: stage4 fields not downloaded |
| 2026-12-07 | d0 | 2/1/0/1/1 | 2/1/0/1/1 | 2/1/1/1/2 | 2/1/1/1/1/0 | 3/1/2/2/2/1 | complete |
| 2026-12-07 | d1 | 2/1/0/1/1 | 2/1/0/1/1 | 2/1/1/1/2 | 2/1/2/1/1/0 | 3/2/2/2/2/1 | complete |
| 2026-12-08 | d0 | 1/1/0/1/0 | 1/1/0/1/0 | 1/1/1/1/1 | 1/1/1/1/1/0 | 1/1/1/1/1/0 | complete |
| 2026-12-08 | d1 | 1/1/0/1/0 | 1/1/0/1/0 | 1/1/1/1/1 | 1/1/1/1/1/0 | 1/1/1/1/1/0 | complete |
| 2026-12-09 | d0 | 2/1/0/1/1 | 2/1/0/2/1 | 2/1/2/2/2 | 3/1/2/1/1/1 | 3/2/2/2/2/1 | complete |
| 2026-12-09 | d1 | 3/1/0/1/2 | 3/1/0/1/2 | 3/1/2/1/2 | 3/1/2/1/2/1 | 3/2/2/2/2/1 | complete |
