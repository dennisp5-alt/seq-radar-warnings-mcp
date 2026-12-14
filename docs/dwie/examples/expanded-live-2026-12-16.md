# Live investigation example: Downs (Toowoomba), 2026-12-16 4 pm

Exploratory research output. Rules are unvalidated; nothing here is a forecast or a probability of storms.

## Assessments

| Question | Status | Why |
| --- | --- | --- |
| Initiation over the target area | mixed | limited or uncertain: instability, lift |
| Organisation, if storms form | mixed | deep-layer shear group |
| Severity, if storms form | possible | precipitable water (heavy-rain potential) 45.4 mm; hail-growth-zone buoyancy (approximate) 5.1 K |
| Displacement to another area | not signalled | another area out-ranking the target on instability and convergence |
| Suppression | signalled | inhibition |

### Necessary ingredients

| Ingredient | State |
| --- | --- |
| moisture | favourable |
| instability | mixed |
| lift | unknown |

### Correlation groups (each counts once)

| Group | Ingredient | Items | Judgement |
| --- | --- | --- | --- |
| parcel_buoyancy | instability | 6 | mixed |
| inhibition | inhibition | 2 | contradicts |
| mid_level_moisture | moisture | 4 | supports |
| shear | organisation | 3 | mixed |
| regional_lift | lift | 7 | unknown |
| displacement | displacement | 2 | neutral |
| uncertainty | uncertainty | 5 | neutral |

_Exploratory tally (kept for comparison only): development 5 for / 4 against; organised 1 for / 1 against; displaced 0 for / 0 against; suppressed 4 for / 5 against. The Phase 1 tally counts correlated findings separately and is kept only for comparison: it favoured development on 10 Dec, when local initiation failed._

## Profile diagnostics by model

| Model | Valid | Native step | SB CAPE / CIN | ML CAPE / CIN | MU CAPE | PW (mm) | Freezing level AGL | 0-6 km shear | Missing |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ecmwf_aifs025_single | 2026-12-16T06:00Z | yes | 849 / 0 | 178 / -116 | 849 | 42.2 | 4049 m | 29.8 km/h | none |
| ncep_aigfs025 | 2026-12-16T06:00Z | yes | unavailable | unavailable | 67 (levels only) | 36.1 (lower bound) | 3948 m | 37.7 km/h | sb, ml, entraining_cape, elevated_instability, hail_growth_zone, effective_shear |
| ecmwf_ifs025 | 2026-12-16T06:00Z | yes | 1729 / -19 | 270 / -116 | 1729 | 45.4 | 4067 m | 45.4 km/h | none |
| gfs_seamless | 2026-12-16T06:00Z | yes | 180 / -50 | 57 / -107 | 180 | 38 | 3945 m | 15.5 km/h | none |

## Model disagreement and its likely causes

| Variable | Models | Values | Difference | Classified as | Explanation |
| --- | --- | --- | --- | --- | --- |
| SB CAPE (J/kg) | ecmwf_ifs025 vs ecmwf_aifs025_single | 1729 vs 849 | -880 | different_cycles, different_resolution, shared_ancestry | large, but at least partly explained by cycle, interpolation or terrain differences (runs 6 h apart; native steps 3 h and 6 h; both start from ecmwf analyses: agreement is not independent, and disagreement reflects model physics or AI emulation) |
| SB CAPE (J/kg) | ecmwf_ifs025 vs gfs_seamless | 1729 vs 180 | -1549 | different_cycles, different_resolution | large, but at least partly explained by cycle, interpolation or terrain differences (runs 6 h apart; native steps 3 h and 1 h) |
| MU CAPE (J/kg) | ecmwf_aifs025_single vs ncep_aigfs025 | 849 vs 67 |  | missing_fields | ncep_aigfs025 offers it from pressure levels only (no surface data): not the same quantity |
| precipitable water (mm) | ecmwf_ifs025 vs ncep_aigfs025 | 45.4 vs 36.1 | -9.3 | different_cycles, different_resolution | large, but at least partly explained by cycle, interpolation or terrain differences (runs 6 h apart; native steps 3 h and 6 h) |
| 0-6 km shear (km/h) | gfs_seamless vs ncep_aigfs025 | 15.5 vs 37.7 | 22.2 | genuine, different_resolution, shared_ancestry | large and not explained by cycle, resolution, terrain or missing fields: a genuine disagreement (native steps 1 h and 6 h; both start from noaa analyses: agreement is not independent, and disagreement reflects model physics or AI emulation) |
| freezing level AGL (m) | ecmwf_ifs025 vs gfs_seamless | 4067 vs 3945 | -122 | within_tolerance, different_cycles, different_resolution | within tolerance (runs 6 h apart; native steps 3 h and 1 h) |

## Ensembles (raw member statistics, uncalibrated)

| Ensemble | Run | Members | Rain day | Median (mm) | P90 (mm) | Raw % ≥ 5 mm | Raw % ≥ 25 mm |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ecmwf_ifs025_ensemble | 2026-12-13T18:00Z | 51/51 | 24 h to 2026-12-17 10:00 AEST | 7.2 | 14.6 | 60.8 | 2 |
| ncep_gefs025 | 2026-12-14T00:00Z | 31/31 | 24 h to 2026-12-17 10:00 AEST | 1.1 | 5.2 | 12.9 | 3.2 |
| dwd_icon_global_eps | 2026-12-14T00:00Z | 40/40 | 24 h to 2026-12-17 10:00 AEST | 0.6 | 3.6 | 7.5 | 0 |
| ukmo_global_ensemble_20km | 2026-12-13T18:00Z | 18/18 | 24 h to 2026-12-17 10:00 AEST | 0.6 | 4.9 | 11.1 | 0 |
| cmc_gem_global_ensemble | 2026-12-14T00:00Z | 21/21 | 24 h to 2026-12-17 10:00 AEST | 0.9 | 8.2 | 23.8 | 0 |
| ecmwf_aifs025_ensemble | 2026-12-13T18:00Z | 51/51 | 24 h to 2026-12-17 10:00 AEST | 1.3 | 6.6 | 15.7 | 0 |
| ncep_aigefs025 | 2026-12-13T18:00Z | 31/31 | 24 h to 2026-12-17 10:00 AEST | 1.1 | 7.1 | 12.9 | 0 |
| google_weathernext2_ensemble (research) | 2026-12-13T12:00Z | 64/64 | 24 h to 2026-12-17 10:00 AEST | 1.7 | 8.6 | 21.9 | 0 |

Family agreement for that rain day (≥ 5 mm): ecmwf (ecmwf_ifs025_ensemble + ecmwf_aifs025_ensemble): 38.2% of 102 pooled members; noaa (ncep_gefs025 + ncep_aigefs025): 12.9% of 62 pooled members; dwd (dwd_icon_global_eps): 7.5% of 40 pooled members; ukmo (ukmo_global_ensemble_20km): 11.1% of 18 pooled members; cmc (cmc_gem_global_ensemble): 23.8% of 21 pooled members. Related ensembles count once.

## Evidence detail (Phase 1 format)

Engine dwie-0.1-phase1. Data cut-off 2026-12-14 18:36 AEST: nothing published after it was used.

Runs used: ecmwf 2026-12-13T18:00Z (live); gfs 2026-12-14T00:00Z (live). models from different initial-condition families.

Every rule below is **exploratory**: a standard ingredient or a Phase 0 hypothesis, not validated forecast skill. This report lists evidence; it does not forecast.

## Scenarios

| Scenario | Evidence for | Evidence against | Missing |
| --- | --- | --- | --- |
| Storms develop over the target area | 5 | 4 | 11 |
| Storms that develop become organised or severe | 1 | 1 | 0 |
| Storms form elsewhere in the region instead | 0 | 0 | 0 |
| No storms: something prevents development | 4 | 5 | 11 |

## Supporting evidence

| Factor | Scenario | Value | Source | Valid | Rule | Detail |
| --- | --- | --- | --- | --- | --- | --- |
| entrainment (CAPE left after mixing) | development | 393 J/kg | ecmwf_ifs025 | 2026-12-16 16:00 AEST | Entraining CAPE >= 300 supports; < 150 contradicts (Phase 0 hypothesis) | ecmwf live run at toowoomba |
| mid-level dry air (RH 500 hPa) | development | 86 % | ecmwf_ifs025 | 2026-12-16 16:00 AEST | RH500 >= 40% supports; < 20% contradicts (Phase 0 hypothesis) | ecmwf live run at toowoomba |
| moisture at 700 hPa | development | 88 % | ecmwf_ifs025 | 2026-12-16 16:00 AEST | RH700 >= 60% supports; < 40% contradicts | ecmwf live run at toowoomba |
| deep-layer shear (0-6 km) | organised | 12.6 m/s | ecmwf_ifs025 | 2026-12-16 16:00 AEST | Shear >= 10 m/s supports organisation; < 5 m/s contradicts it | ecmwf live run at toowoomba |
| mid-level dry air (RH 500 hPa) | development | 57 % | gfs_seamless | 2026-12-16 16:00 AEST | RH500 >= 40% supports; < 20% contradicts (Phase 0 hypothesis) | gfs live run at toowoomba |
| moisture at 700 hPa | development | 77 % | gfs_seamless | 2026-12-16 16:00 AEST | RH700 >= 60% supports; < 40% contradicts | gfs live run at toowoomba |

## Contradictory evidence

| Factor | Scenario | Value | Source | Valid | Rule | Detail |
| --- | --- | --- | --- | --- | --- | --- |
| inhibition (mixed-layer CIN) | development | -116 J/kg | ecmwf_ifs025 | 2026-12-16 16:00 AEST | MLCIN <= -100 contradicts; weaker inhibition is context only (Phase 0: storm days had MORE inhibition) | ecmwf live run at toowoomba |
| instability (mixed-layer CAPE) | development | 57 J/kg | gfs_seamless | 2026-12-16 16:00 AEST | MLCAPE >= 1000 supports; < 250 contradicts | gfs live run at toowoomba |
| inhibition (mixed-layer CIN) | development | -107 J/kg | gfs_seamless | 2026-12-16 16:00 AEST | MLCIN <= -100 contradicts; weaker inhibition is context only (Phase 0: storm days had MORE inhibition) | gfs live run at toowoomba |
| entrainment (CAPE left after mixing) | development | 37 J/kg | gfs_seamless | 2026-12-16 16:00 AEST | Entraining CAPE >= 300 supports; < 150 contradicts (Phase 0 hypothesis) | gfs live run at toowoomba |
| deep-layer shear (0-6 km) | organised | 4.3 m/s | gfs_seamless | 2026-12-16 16:00 AEST | Shear >= 10 m/s supports organisation; < 5 m/s contradicts it | gfs live run at toowoomba |

## Missing evidence

| Factor | Scenario | Value | Source | Valid | Rule | Detail |
| --- | --- | --- | --- | --- | --- | --- |
| regional convergence | development |  | ecmwf_ifs025 |  | archive percentile | not available |
| moisture-flux convergence | development |  | ecmwf_ifs025 |  | archive percentile | not available |
| ascent at 700 hPa | development |  | ecmwf_ifs025 |  | archive percentile | not available |
| regional convergence | development |  | gfs_seamless |  | archive percentile | not available |
| moisture-flux convergence | development |  | gfs_seamless |  | archive percentile | not available |
| ascent at 700 hPa | development |  | gfs_seamless |  | archive percentile | not available |
| source not available | development |  | cmc_gem_gdps |  | registry | Canadian GEM Global (GDPS): no data for this investigation |
| source not available | development |  | meteofrance_arpege_world |  | registry | Météo-France ARPEGE World: no data for this investigation |
| regional lift fields (point data only in live checks) | development |  |  |  | evidence inventory | not available to this investigation |
| station observations at the cut-off (live check kept separate) | development |  |  |  | evidence inventory | not available to this investigation |
| radar and satellite | development |  |  |  | evidence inventory | not available to this investigation |

## Context

| Factor | Scenario | Value | Source | Valid | Rule | Detail |
| --- | --- | --- | --- | --- | --- | --- |
| instability (mixed-layer CAPE) | development | 270 J/kg | ecmwf_ifs025 | 2026-12-16 16:00 AEST | MLCAPE >= 1000 supports; < 250 contradicts | ecmwf live run at toowoomba |
| hail growth zone buoyancy | organised | 5.1 J/kg | ecmwf_ifs025 | 2026-12-16 16:00 AEST | Approximate diagnostic; context unless large (not validated against hail size) | ecmwf live run at toowoomba |
| hail growth zone buoyancy | organised | 0.7 J/kg | gfs_seamless | 2026-12-16 16:00 AEST | Approximate diagnostic; context unless large (not validated against hail size) | gfs live run at toowoomba |
| focus elsewhere in the region | displaced |  | ecmwf_ifs025 |  | Another area has both more CAPE and stronger convergence than the target area | target area is not out-ranked |
| focus elsewhere in the region | displaced |  | gfs_seamless |  | Another area has both more CAPE and stronger convergence than the target area | target area is not out-ranked |
| model disagreement: RH 500 hPa | development | 29 % | ecmwf_ifs025, gfs_seamless |  | Spread >= 15 % between models is flagged | ecmwf 86, gfs 57 (different families) |
| model disagreement: 0-6 km shear | development | 8.3 m/s | ecmwf_ifs025, gfs_seamless |  | Spread >= 5 m/s between models is flagged | ecmwf 13, gfs 4 (different families) |

## Model disagreement

| Variable | Values | Spread | Flagged | Families |
| --- | --- | --- | --- | --- |
| MLCAPE | ecmwf 270, gfs 57 | 213 J/kg | no | different |
| RH 500 hPa | ecmwf 86, gfs 57 | 29 % | yes | different |
| 0-6 km shear | ecmwf 12.6, gfs 4.3 | 8.3 m/s | yes | different |

## Changes between forecast cycles

No earlier run of the same model was available.

## Limitations

- Live point data: regional convergence and ascent are not available, so lift is reported as missing, not as absent.
- AI models are 6-hourly; 4 pm AEST is a native step for all four models used here.
- AIGFS has no 2 m dew point or humidity: its surface-based parcels are unavailable and its MU parcel uses pressure levels only.
- Ensemble percentages are raw member fractions, not calibrated probabilities.
- Model runs differ: ecmwf_aifs025_single 2026-12-14T00:00Z; ncep_aigfs025 2026-12-14T00:00Z; ecmwf_ifs025 2026-12-13T18:00Z; gfs_seamless 2026-12-14T00:00Z.