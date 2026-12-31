# P1 2026-12-31 — independent investigation (v1)

Experimental. Frozen before any official forecast or external claim was consulted. Focus day 2027-01-01; lead ≈ 1 days (6–24 hours).

## Mooloolah Valley

**Statement for this lead:** Maximum 32.4 °C expected.

**Leading scenario (detail):** Max 32.4 °C (family medians; typical member range 30.2–33.5 °C), min near 22.6 °C; rain uncertain: showers possible (10–57 % of members by family give ≥ 5 mm) (median of family medians 1.7 mm).

**Alternatives kept:**
- hotter, drier scenario: gfs_seamless 35.0 °C, 2.1 mm
- cooler scenario: ecmwf_aifs025_single 28.9 °C

**Supporting:** 3 independent families agree on maximum temperature within 2 °C (ecmwf 32.7 °C, noaa 30.8 °C, cmc 32.4 °C)

**Limiting:** families disagree on the chance of ≥ 5 mm (ecmwf 56.9 %, noaa 9.7 %, cmc 23.8 %)

**Thunderstorms:** See deterministic CAPE and moisture; no observational support at this lead.

### Ensembles, 2027-01-01 (raw member fractions)

| Model | Cycle | Max °C p10/med/p90 | Min °C med | Rain median / p90 mm | ≥5 mm | ≥25 mm | PM RH % | PM wind | Window |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ecmwf_ifs025_ensemble | 2026-12-30T18:00Z | 30.8 / 32.7 / 34.2 | 22.9 | 5.6 / 17 | 56.9 % | 3.9 % | 67 | 17 km/h SE 51 | 2027-01-01 01:00 → 2027-01-02 01:00 |
| ncep_gefs05 | 2026-12-31T00:00Z | 29.4 / 30.8 / 32.2 | 21.9 | 1 / 3.9 | 9.7 % | 0 % | 74 | 23.4 km/h SE 30, E 1 | 2027-01-01 01:00 → 2027-01-02 01:00 |
| cmc_gem_global_ensemble | 2026-12-31T00:00Z | 30.2 / 32.4 / 33.5 | 22.6 | 1.7 / 6 | 23.8 % | 0 % | 73 | 16.6 km/h SE 16, E 5 | 2027-01-01 01:00 → 2027-01-02 01:00 |

### Deterministic models, 2027-01-01

| Model | Cycle | Max / min °C | Rain mm | Min RH % | Afternoon wind | Gust km/h | MSL min hPa | CAPE J/kg | Missing |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ecmwf_ifs025 | 2026-12-31T00:00Z | 31 / 23.3 | 4.1 | 56 | SE 17 km/h at 16:00 | 43.6 | 1008.3 | 1490 | – |
| gfs_seamless | 2026-12-31T00:00Z | 35 / 21.8 | 2.1 | 30 | SE 12 km/h at 16:00 | 32.8 | 1008 | 660 | – |
| ecmwf_aifs025_single | 2026-12-31T00:00Z | 28.9 / 23.3 | 12.4 | 56 | SE 21 km/h at 16:00 | – | 1008.1 | – | wind_gusts_10m, cape |
| ncep_aigfs025 | 2026-12-31T00:00Z | 30.9 / 22.3 | 13.3 | – | SE 13 km/h at 16:00 | – | 1008 | – | relative_humidity_2m, dew_point_2m, wind_gusts_10m, cape |

### Context 2027-01-01 to 2027-01-04 (ensemble medians: max °C, rain mm)

| Model | 01-01 | 01-02 | 01-03 | 01-04 | Multi-day rain median / p90 / ≥50 mm |
| --- | --- | --- | --- | --- | --- |
| ecmwf_ifs025_ensemble | 32.7, 5.6 | 27.5, 1.6 | 27.7, 0.7 | 27.3, 0 | 8.5 / 19.6 / 0 % |
| ncep_gefs05 | 30.8, 1 | 25.8, 0.6 | 26.6, 0.4 | 26.3, 0 | 2.6 / 6.4 / 0 % |
| cmc_gem_global_ensemble | 32.4, 1.7 | 27.6, 0 | 28.3, 0 | 27.9, 0 | 2.2 / 7.8 / 0 % |

## Toowoomba

**Statement for this lead:** Maximum 28.7 °C expected.

**Leading scenario (detail):** Max 28.7 °C (family medians; typical member range 27.4–29.5 °C), min near 17.8 °C; rain mostly dry (median of family medians 0.2 mm).

**Alternatives kept:**
- cooler family: cmc_gem_global_ensemble median max 25.4 °C vs 28.7 °C

**Supporting:** families give similar raw chances of ≥ 5 mm (ecmwf 0 %, noaa 0 %, cmc 0 %)

**Limiting:** families differ on maximum temperature: ecmwf 28.7 °C, noaa 29.7 °C, cmc 25.4 °C

**Thunderstorms:** See deterministic CAPE and moisture; no observational support at this lead.

### Ensembles, 2027-01-01 (raw member fractions)

| Model | Cycle | Max °C p10/med/p90 | Min °C med | Rain median / p90 mm | ≥5 mm | ≥25 mm | PM RH % | PM wind | Window |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ecmwf_ifs025_ensemble | 2026-12-30T18:00Z | 28.2 / 28.7 / 29.5 | 17.8 | 0.2 / 1.2 | 0 % | 0 % | 25 | 9.9 km/h SW 49, S 1, W 1 | 2027-01-01 01:00 → 2027-01-02 01:00 |
| ncep_gefs05 | 2026-12-31T00:00Z | 27.4 / 29.7 / 31.6 | 17.3 | 0 / 0.4 | 0 % | 0 % | 18 | 11.9 km/h SW 20, W 5, S 5 | 2027-01-01 01:00 → 2027-01-02 01:00 |
| cmc_gem_global_ensemble | 2026-12-31T00:00Z | 23.8 / 25.4 / 26.2 | 17.9 | 0.5 / 1.9 | 0 % | 0 % | 52 | 8.6 km/h SW 20, W 1 | 2027-01-01 01:00 → 2027-01-02 01:00 |

### Deterministic models, 2027-01-01

| Model | Cycle | Max / min °C | Rain mm | Min RH % | Afternoon wind | Gust km/h | MSL min hPa | CAPE J/kg | Missing |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ecmwf_ifs025 | 2026-12-31T00:00Z | 28.7 / 17.9 | 0.1 | 25 | SW 10 km/h at 16:00 | 38.2 | 1009.3 | 460 | – |
| gfs_seamless | 2026-12-31T00:00Z | 29.1 / 16.5 | 0 | 20 | SW 13 km/h at 16:00 | 42.5 | 1007.6 | 220 | – |
| ecmwf_aifs025_single | 2026-12-31T00:00Z | 29.1 / 18.2 | 2.9 | 22 | SW 11 km/h at 16:00 | – | 1009.4 | – | wind_gusts_10m, cape |
| ncep_aigfs025 | 2026-12-31T00:00Z | 28.7 / 17.4 | 0.1 | – | SW 13 km/h at 16:00 | – | 1008.8 | – | relative_humidity_2m, dew_point_2m, wind_gusts_10m, cape |

### Context 2027-01-01 to 2027-01-04 (ensemble medians: max °C, rain mm)

| Model | 01-01 | 01-02 | 01-03 | 01-04 | Multi-day rain median / p90 / ≥50 mm |
| --- | --- | --- | --- | --- | --- |
| ecmwf_ifs025_ensemble | 28.7, 0.2 | 25.5, 0.1 | 25.6, 0.2 | 25.5, 0 | 0.9 / 2.3 / 0 % |
| ncep_gefs05 | 29.7, 0 | 26.1, 0.1 | 27.9, 0 | 28.3, 0 | 0.2 / 1 / 0 % |
| cmc_gem_global_ensemble | 25.4, 0.5 | 24.9, 0 | 25.6, 0 | 26, 0 | 0.8 / 3.3 / 0 % |

## Pressure pattern offshore

| Point | Deterministic MSL minimum (hPa) | Spread | Kind |
| --- | --- | --- | --- |
| coral_sea_north | ecmwf_ifs025 999.1; gfs_seamless 1006.6; ecmwf_aifs025_single 1007.2; ncep_aigfs025 1006.8 | 8.1 | scenario |
| coral_sea_central | ecmwf_ifs025 1009; gfs_seamless 1008.9; ecmwf_aifs025_single 1009; ncep_aigfs025 1008.9 | 0.1 | agree |
| tasman_north | ecmwf_ifs025 1009.8; gfs_seamless 1009.8; ecmwf_aifs025_single 1009.9; ncep_aigfs025 1009.8 | 0.1 | agree |

## Disagreement

Rain place-days: 1 scenario differences, 4 numerical, 6 agreeing (deterministic models). Rain peaks differ by nothing.



## Confidence by dimension (qualitative)

| Dimension | Level | Why |
| --- | --- | --- |
| synoptic pattern | moderate | from model agreement, spread and missing evidence |
| initiation | low | from model agreement, spread and missing evidence |
| storm location | low | capped by lead time (6–24 hours) |
| storm timing | low | from model agreement, spread and missing evidence |
| severity | low | from model agreement, spread and missing evidence |
| rainfall distribution | low | from model agreement, spread and missing evidence |
| temperature | moderate | from model agreement, spread and missing evidence |
| tropical development | low | from model agreement, spread and missing evidence |
| established scientific performance | insufficient evidence | no validated performance until Phase 7 |

Independent model families: 3 (AI models counted with their parent analyses).

## Data-quality warnings

- Lead time about 1 days: detailed atmospheric and regional investigation.
- Models come from different cycles (2026-12-31T00:00Z, 2026-12-30T18:00Z); differences partly reflect timing, not only the atmosphere.
- Calendar-day rain totals use native 3- or 6-hourly steps; the actual window is shifted to the nearest native boundary and reported per value.
- ecmwf_aifs025_single lacks wind_gusts_10m, cape (shown as missing, never filled from another model).
- ncep_aigfs025 lacks relative_humidity_2m, dew_point_2m, wind_gusts_10m, cape (shown as missing, never filled from another model).
- AI ensembles (AIFS ENS, AIGEFS) and WeatherNext 2 not included in this version.
- Ensemble probabilities are raw member fractions, uncalibrated.
- Offshore pressure is from deterministic models at three points only; no gridded fields.

## Missing resources

- Observed soundings (none retrieved)
- Gridded regional fields (no allowance)
- Radar/satellite (not integrated)
- Official forecast (comparison only after freeze)

## Source manifest

| Role | File | SHA-256 |
| --- | --- | --- |
| target definition | docs/dwie/targets/tgt-p1-2026-12-31-fa3fe048.json | ac40161f51ac87b1… |
| deterministic raw | docs/dwie/live/target-tgt-p1-2026-12-31-fa3fe048-raw-202612311006.json.gz | 602fae8e73cb2e41… |
| deterministic summary | docs/dwie/live/target_det-202612311006.json | ac0b142cb5fcfbe2… |
| ensemble raw | docs/dwie/live/target-tgt-p1-2026-12-31-fa3fe048-ens-raw-202612311006.json.gz | 34091716cbcc69c7… |
| ensemble summary | docs/dwie/live/target_ens1-202612311006.json | 585fbca83c413e67… |

## Independence

No BOM forecast, warning or wording, and no external claim, was retrieved or used. Comparisons happen only after this file is frozen.
