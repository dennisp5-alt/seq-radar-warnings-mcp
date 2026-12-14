# 10 Dec 2026 benchmark: Downs (Toowoomba), noon cut-off, expanded investigation

Exploratory research output. Rules are unvalidated; nothing here is a forecast or a probability of storms.

## Assessments

| Question | Status | Why |
| --- | --- | --- |
| Initiation over the target area | mixed | limited or uncertain: moisture |
| Organisation, if storms form | limited | deep-layer shear group |
| Severity, if storms form | not indicated | hail-growth-zone buoyancy (approximate) 3.4 K; precipitable water (heavy-rain potential) 27.2 mm; freezing level AGL (high levels reduce hail reaching the ground) 3812 m |
| Displacement to another area | signalled | another area out-ranking the target on instability and convergence |
| Suppression | not signalled | no decisive suppressing mechanism |

### Necessary ingredients

| Ingredient | State |
| --- | --- |
| moisture | mixed |
| instability | favourable |
| lift | favourable |

### Correlation groups (each counts once)

| Group | Ingredient | Items | Judgement |
| --- | --- | --- | --- |
| parcel_buoyancy | instability | 6 | supports |
| inhibition | inhibition | 2 | neutral |
| mid_level_moisture | moisture | 4 | mixed |
| shear | organisation | 2 | contradicts |
| regional_lift | lift | 6 | supports |
| displacement | displacement | 2 | supports |
| uncertainty | uncertainty | 8 | neutral |
| surface_moisture | moisture | 2 | neutral |

_Exploratory tally (kept for comparison only): development 8 for / 2 against; organised 0 for / 2 against; displaced 2 for / 0 against; suppressed 2 for / 8 against. The Phase 1 tally counts correlated findings separately and is kept only for comparison: it favoured development on 10 Dec, when local initiation failed._

## Profile diagnostics by model

| Model | Valid | Native step | SB CAPE / CIN | ML CAPE / CIN | MU CAPE | PW (mm) | Freezing level AGL | 0-6 km shear | Missing |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ecmwf | 2026-12-10T06:00Z | yes | 785 / 0 | 316 / -35 | 785 | 27.2 | 3812 m | 5.9 km/h | none |
| gfs | 2026-12-10T06:00Z | yes | 1070 / 0 | 409 / -3 | 1070 | 28.9 | 3938 m | 3.9 km/h | none |

## Model disagreement and its likely causes

| Variable | Models | Values | Difference | Classified as | Explanation |
| --- | --- | --- | --- | --- | --- |
| surface dew point (°C), Toowoomba 4 pm | ecmwf_ifs025 vs gfs_seamless | 13.8 vs 14.1 | 0.2 | within_tolerance | within tolerance |
| ML CAPE (J/kg), 4 pm | ecmwf_ifs025 vs gfs_seamless | 316 vs 409 | 93 | within_tolerance | within tolerance |
| ML CIN (J/kg), 4 pm | ecmwf_ifs025 vs gfs_seamless | -35 vs -3 | 32 | within_tolerance | within tolerance |
| ML CAPE (J/kg): ECMWF 7 am run vs GFS noon run | ecmwf_ifs025 vs gfs_seamless | 1665 vs 409 | -1256 | different_cycles | large, but at least partly explained by cycle, interpolation or terrain differences (runs 6 h apart) |
| precipitable water (mm) | ecmwf_ifs025 vs gfs_seamless | 27.2 vs 28.9 | 1.7 | within_tolerance | within tolerance |
| 0-6 km shear (km/h) | ecmwf_ifs025 vs gfs_seamless | 5.9 vs 3.9 | -2 | within_tolerance | within tolerance |

## Why the newer cycle changed

| Model, place, valid | Parcel | Older run | Newer run | Change | From surface | From 925-700 hPa | From 600 hPa up | Interaction |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ECMWF 12→18 UTC, Toowoomba, 4 pm | SB | 2170 | 785 | -1385 | -1524 | 7 | 153 | -21 |
| ECMWF 12→18 UTC, Toowoomba, 4 pm | ML | 1665 | 316 | -1349 | -254 | -1270 | 153 | 22 |
| GFS 12→18 UTC, Toowoomba, 4 pm | SB | 1479 | 1070 | -409 | -416 | 1 | -4 | 10 |
| GFS 12→18 UTC, Toowoomba, 4 pm | ML | 688 | 409 | -279 | -14 | -295 | 19 | 11 |

_CAPE in J/kg. Each contribution swaps one layer from the newer run into the older profile. A newer run is not assumed to be more accurate._

## Evidence detail (Phase 1 format)

Engine dwie-0.1-phase1. Data cut-off 2026-12-10 12:00 AEST: nothing published after it was used.

Runs used: ecmwf 2026-12-09T18:00Z (afternoon_update); gfs 2026-12-09T18:00Z (afternoon_update). models from different initial-condition families.

Every rule below is **exploratory**: a standard ingredient or a Phase 0 hypothesis, not validated forecast skill. This report lists evidence; it does not forecast.

## Scenarios

| Scenario | Evidence for | Evidence against | Missing |
| --- | --- | --- | --- |
| Storms develop over the target area | 8 | 2 | 7 |
| Storms that develop become organised or severe | 0 | 2 | 0 |
| Storms form elsewhere in the region instead | 2 | 0 | 0 |
| No storms: something prevents development | 2 | 8 | 7 |

## Supporting evidence

| Factor | Scenario | Value | Source | Valid | Rule | Detail |
| --- | --- | --- | --- | --- | --- | --- |
| instability (mixed-layer CAPE) | development | 1696 J/kg | ecmwf_ifs025 | 2026-12-10 13:00 AEST | MLCAPE >= 1000 supports; < 250 contradicts | ecmwf afternoon_update run at toowoomba |
| entrainment (CAPE left after mixing) | development | 536 J/kg | ecmwf_ifs025 | 2026-12-10 13:00 AEST | Entraining CAPE >= 300 supports; < 150 contradicts (Phase 0 hypothesis) | ecmwf afternoon_update run at toowoomba |
| entrainment (CAPE left after mixing) | development | 334 J/kg | gfs_seamless | 2026-12-10 13:00 AEST | Entraining CAPE >= 300 supports; < 150 contradicts (Phase 0 hypothesis) | gfs afternoon_update run at toowoomba |
| moisture at 700 hPa | development | 88.2 % | gfs_seamless | 2026-12-10 16:00 AEST | RH700 >= 60% supports; < 40% contradicts | gfs afternoon_update run at toowoomba |
| moisture-flux convergence | development | 16.1 1e-7 kg/m2/s | ecmwf_ifs025 |  | Strongest value in the window vs the 26-day archive at the same hours: >= 75th percentile supports, <= 25th contradicts | 78th percentile of the archive |
| focus elsewhere in the region | displaced |  | ecmwf_ifs025 |  | Another area has both more CAPE and stronger convergence than the target area | stronger in: lockyer_ipswich, sunshine_coast |
| regional convergence | development | 17.5 1e-5/s | gfs_seamless |  | Strongest value in the window vs the 26-day archive at the same hours: >= 75th percentile supports, <= 25th contradicts | 88th percentile of the archive |
| moisture-flux convergence | development | 22.9 1e-7 kg/m2/s | gfs_seamless |  | Strongest value in the window vs the 26-day archive at the same hours: >= 75th percentile supports, <= 25th contradicts | 95th percentile of the archive |
| ascent at 700 hPa | development | -4.3 Pa/s | gfs_seamless |  | Strongest value in the window vs the 26-day archive at the same hours: >= 75th percentile supports, <= 25th contradicts | 96th percentile of the archive |
| focus elsewhere in the region | displaced |  | gfs_seamless |  | Another area has both more CAPE and stronger convergence than the target area | stronger in: brisbane |

## Contradictory evidence

| Factor | Scenario | Value | Source | Valid | Rule | Detail |
| --- | --- | --- | --- | --- | --- | --- |
| mid-level dry air (RH 500 hPa) | development | 5.4 % | ecmwf_ifs025 | 2026-12-10 13:00 AEST | RH500 >= 40% supports; < 20% contradicts (Phase 0 hypothesis) | ecmwf afternoon_update run at toowoomba |
| deep-layer shear (0-6 km) | organised | 3.2 m/s | ecmwf_ifs025 | 2026-12-10 13:00 AEST | Shear >= 10 m/s supports organisation; < 5 m/s contradicts it | ecmwf afternoon_update run at toowoomba |
| mid-level dry air (RH 500 hPa) | development | 8 % | gfs_seamless | 2026-12-10 16:00 AEST | RH500 >= 40% supports; < 20% contradicts (Phase 0 hypothesis) | gfs afternoon_update run at toowoomba |
| deep-layer shear (0-6 km) | organised | 2.3 m/s | gfs_seamless | 2026-12-10 13:00 AEST | Shear >= 10 m/s supports organisation; < 5 m/s contradicts it | gfs afternoon_update run at toowoomba |

## Missing evidence

| Factor | Scenario | Value | Source | Valid | Rule | Detail |
| --- | --- | --- | --- | --- | --- | --- |
| source not available | development |  | cmc_gem_gdps |  | registry | Canadian GEM Global (GDPS): no data for this investigation |
| source not available | development |  | meteofrance_arpege_world |  | registry | Météo-France ARPEGE World: no data for this investigation |
| source not available | development |  | ecmwf_aifs025_single |  | registry | ECMWF AIFS Single: no data for this investigation |
| source not available | development |  | ncep_aigfs025 |  | registry | NOAA AIGFS: no data for this investigation |
| station observations at the cut-off (not used in archive replays) | development |  |  |  | evidence inventory | not available to this investigation |
| radiosonde (no Brisbane sounding in the archive) | development |  |  |  | evidence inventory | not available to this investigation |
| radar and satellite | development |  |  |  | evidence inventory | not available to this investigation |

## Context

| Factor | Scenario | Value | Source | Valid | Rule | Detail |
| --- | --- | --- | --- | --- | --- | --- |
| inhibition (mixed-layer CIN) | development | -35 J/kg | ecmwf_ifs025 | 2026-12-10 16:00 AEST | MLCIN <= -100 contradicts; weaker inhibition is context only (Phase 0: storm days had MORE inhibition) | ecmwf afternoon_update run at toowoomba |
| moisture at 700 hPa | development | 53.9 % | ecmwf_ifs025 | 2026-12-10 13:00 AEST | RH700 >= 60% supports; < 40% contradicts | ecmwf afternoon_update run at toowoomba |
| hail growth zone buoyancy | organised | 8.5 J/kg | ecmwf_ifs025 | 2026-12-10 13:00 AEST | Approximate diagnostic; context unless large (not validated against hail size) | ecmwf afternoon_update run at toowoomba |
| instability (mixed-layer CAPE) | development | 811 J/kg | gfs_seamless | 2026-12-10 13:00 AEST | MLCAPE >= 1000 supports; < 250 contradicts | gfs afternoon_update run at toowoomba |
| inhibition (mixed-layer CIN) | development | -3 J/kg | gfs_seamless | 2026-12-10 16:00 AEST | MLCIN <= -100 contradicts; weaker inhibition is context only (Phase 0: storm days had MORE inhibition) | gfs afternoon_update run at toowoomba |
| hail growth zone buoyancy | organised | 5.9 J/kg | gfs_seamless | 2026-12-10 13:00 AEST | Approximate diagnostic; context unless large (not validated against hail size) | gfs afternoon_update run at toowoomba |
| regional convergence | development | 11.6 1e-5/s | ecmwf_ifs025 |  | Strongest value in the window vs the 26-day archive at the same hours: >= 75th percentile supports, <= 25th contradicts | 67th percentile of the archive |
| ascent at 700 hPa | development | -0.6 Pa/s | ecmwf_ifs025 |  | Strongest value in the window vs the 26-day archive at the same hours: >= 75th percentile supports, <= 25th contradicts | 59th percentile of the archive |
| model disagreement: MLCAPE | development | 885 J/kg | ecmwf_ifs025, gfs_seamless |  | Spread >= 500 J/kg between models is flagged | ecmwf 1696, gfs 811 (different families) |
| cycle-to-cycle change in surface dew point | development | 3.1 degC | ecmwf_ifs025 | 2026-12-10 13:00 AEST | A change of 2 degC or more between consecutive runs is flagged (drift, not evidence for or against) | 16.7 -> 19.8 degC |
| cycle-to-cycle change in surface dew point | development | -4 degC | ecmwf_ifs025 | 2026-12-10 16:00 AEST | A change of 2 degC or more between consecutive runs is flagged (drift, not evidence for or against) | 17.9 -> 13.8 degC |

## Model disagreement

| Variable | Values | Spread | Flagged | Families |
| --- | --- | --- | --- | --- |
| MLCAPE | ecmwf 1696, gfs 811 | 885 J/kg | yes | different |
| RH 500 hPa | ecmwf 5.4, gfs 8 | 2.6 % | no | different |
| 0-6 km shear | ecmwf 3.2, gfs 2.3 | 0.9 m/s | no | different |

## Changes between forecast cycles

| Model | Variable | Place | Valid | From run | To run | Change |
| --- | --- | --- | --- | --- | --- | --- |
| ecmwf_ifs025 | td2 | toowoomba | 2026-12-10 13:00 AEST | 2026-12-09T00:00Z | 2026-12-09T12:00Z | 16.7 -> 19.8 (+3.1) |
| ecmwf_ifs025 | t2 | toowoomba | 2026-12-10 13:00 AEST | 2026-12-09T00:00Z | 2026-12-09T12:00Z | 31.6 -> 30.5 (-1.1) |
| ecmwf_ifs025 | td2 | toowoomba | 2026-12-10 16:00 AEST | 2026-12-09T00:00Z | 2026-12-09T12:00Z | 16.1 -> 17.9 (+1.8) |
| ecmwf_ifs025 | t2 | toowoomba | 2026-12-10 16:00 AEST | 2026-12-09T00:00Z | 2026-12-09T12:00Z | 30.4 -> 30.6 (+0.2) |
| ecmwf_ifs025 | td2 | toowoomba | 2026-12-10 13:00 AEST | 2026-12-09T12:00Z | 2026-12-09T18:00Z | 19.8 -> 18.2 (-1.6) |
| ecmwf_ifs025 | t2 | toowoomba | 2026-12-10 13:00 AEST | 2026-12-09T12:00Z | 2026-12-09T18:00Z | 30.5 -> 31.1 (+0.6) |
| ecmwf_ifs025 | td2 | toowoomba | 2026-12-10 16:00 AEST | 2026-12-09T12:00Z | 2026-12-09T18:00Z | 17.9 -> 13.8 (-4) |
| ecmwf_ifs025 | t2 | toowoomba | 2026-12-10 16:00 AEST | 2026-12-09T12:00Z | 2026-12-09T18:00Z | 30.6 -> 31.3 (+0.8) |
| gfs_seamless | td2 | toowoomba | 2026-12-10 13:00 AEST | 2026-12-09T12:00Z | 2026-12-09T18:00Z | 17.2 -> 16.4 (-0.8) |
| gfs_seamless | t2 | toowoomba | 2026-12-10 13:00 AEST | 2026-12-09T12:00Z | 2026-12-09T18:00Z | 30.8 -> 31.1 (+0.4) |
| gfs_seamless | td2 | toowoomba | 2026-12-10 16:00 AEST | 2026-12-09T12:00Z | 2026-12-09T18:00Z | 15 -> 14.1 (-0.9) |
| gfs_seamless | t2 | toowoomba | 2026-12-10 16:00 AEST | 2026-12-09T12:00Z | 2026-12-09T18:00Z | 31.9 -> 32.1 (+0.2) |

## Limitations

- Archive replay: no station observations, soundings, radar or satellite were used at the cut-off.
- Assessment rules were written knowing the exploratory set (15 Nov to 10 Dec); they are validated only on the hold-out from 12 Dec (protocol).
- Model ground at Toowoomba is about 170 m below the station (ECMWF derived 473 m, GFS 460 m, BOM station 640.9 m).
- Forecast steps are 3-hourly; changes between steps are not resolved.