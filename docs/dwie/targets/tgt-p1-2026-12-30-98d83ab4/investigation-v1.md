# P1 2026-12-30 — independent investigation (v1)

Experimental. Frozen before any official forecast or external claim was consulted. Focus day 2026-12-31; lead ≈ 1 days (6–24 hours).

## Mooloolah Valley

**Statement for this lead:** Maximum 0 °C expected.

**Leading scenario (detail):** No ensemble guidance for this place and day.

**Alternatives kept:**
- none above the listing thresholds

**Supporting:** –

**Limiting:** –

**Thunderstorms:** See deterministic CAPE and moisture; no observational support at this lead.

### Ensembles, 2026-12-31 (raw member fractions)

| Model | Cycle | Max °C p10/med/p90 | Min °C med | Rain median / p90 mm | ≥5 mm | ≥25 mm | PM RH % | PM wind | Window |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |

### Deterministic models, 2026-12-31

| Model | Cycle | Max / min °C | Rain mm | Min RH % | Afternoon wind | Gust km/h | MSL min hPa | CAPE J/kg | Missing |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ecmwf_ifs025 | 2026-12-30T00:00Z | 31.7 / 23.7 | 15.9 | 65 | N 14 km/h at 16:00 | 37.4 | 1005.1 | 2860 | – |
| gfs_seamless | 2026-12-30T00:00Z | 36.4 / 22.1 | 10.2 | 37 | NE 14 km/h at 16:00 | 45 | 1004 | 1480 | – |
| ecmwf_aifs025_single | 2026-12-30T00:00Z | 30.9 / 24 | 9.8 | 66 | N 13 km/h at 16:00 | – | 1005.3 | – | wind_gusts_10m, cape |
| ncep_aigfs025 | 2026-12-30T00:00Z | 33.9 / 22.8 | 4.6 | – | NE 11 km/h at 16:00 | – | 1004.2 | – | relative_humidity_2m, dew_point_2m, wind_gusts_10m, cape |

### Context 2026-12-31 to 2027-01-03 (ensemble medians: max °C, rain mm)

| Model | 12-31 | 01-01 | 01-02 | 01-03 | Multi-day rain median / p90 / ≥50 mm |
| --- | --- | --- | --- | --- | --- |

## Toowoomba

**Statement for this lead:** Maximum 0 °C expected.

**Leading scenario (detail):** No ensemble guidance for this place and day.

**Alternatives kept:**
- heavy rain: ecmwf_ifs025 30.7 mm

**Supporting:** –

**Limiting:** –

**Thunderstorms:** See deterministic CAPE and moisture; no observational support at this lead.

### Ensembles, 2026-12-31 (raw member fractions)

| Model | Cycle | Max °C p10/med/p90 | Min °C med | Rain median / p90 mm | ≥5 mm | ≥25 mm | PM RH % | PM wind | Window |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |

### Deterministic models, 2026-12-31

| Model | Cycle | Max / min °C | Rain mm | Min RH % | Afternoon wind | Gust km/h | MSL min hPa | CAPE J/kg | Missing |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ecmwf_ifs025 | 2026-12-30T00:00Z | 31.4 / 19.1 | 30.7 | 53 | N 10 km/h at 16:00 | 36.4 | 1004.7 | 2780 | – |
| gfs_seamless | 2026-12-30T00:00Z | 33.8 / 19.6 | 15.5 | 38 | N 20 km/h at 16:00 | 36.7 | 1001.1 | 1360 | – |
| ecmwf_aifs025_single | 2026-12-30T00:00Z | 29.1 / 20.6 | 13.5 | 57 | NW 9 km/h at 16:00 | – | 1005.7 | – | wind_gusts_10m, cape |
| ncep_aigfs025 | 2026-12-30T00:00Z | 30.5 / 19.8 | 19 | – | N 10 km/h at 16:00 | – | 1003.7 | – | relative_humidity_2m, dew_point_2m, wind_gusts_10m, cape |

### Context 2026-12-31 to 2027-01-03 (ensemble medians: max °C, rain mm)

| Model | 12-31 | 01-01 | 01-02 | 01-03 | Multi-day rain median / p90 / ≥50 mm |
| --- | --- | --- | --- | --- | --- |

## Pressure pattern offshore

| Point | Deterministic MSL minimum (hPa) | Spread | Kind |
| --- | --- | --- | --- |
| coral_sea_north | ecmwf_ifs025 1006.5; gfs_seamless 1007; ecmwf_aifs025_single 1007.5; ncep_aigfs025 1007.1 | 1 | agree |
| coral_sea_central | ecmwf_ifs025 1008.1; gfs_seamless 1008.6; ecmwf_aifs025_single 1009.1; ncep_aigfs025 1008.7 | 1 | agree |
| tasman_north | ecmwf_ifs025 1009.4; gfs_seamless 1009.8; ecmwf_aifs025_single 1010.3; ncep_aigfs025 1010.3 | 0.9 | agree |

## Disagreement

Rain place-days: 0 scenario differences, 5 numerical, 6 agreeing (deterministic models). Rain peaks differ by nothing.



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

Independent model families: 2 (AI models counted with their parent analyses).

## Data-quality warnings

- Lead time about 1 days: detailed atmospheric and regional investigation.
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
| target definition | docs/dwie/targets/tgt-p1-2026-12-30-98d83ab4.json | dc834878676af963… |
| deterministic raw | docs/dwie/live/target-tgt-p1-2026-12-30-98d83ab4-raw-202612301006.json.gz | ec7edc7922e024ae… |
| deterministic summary | docs/dwie/live/target_det-202612301006.json | ffd5471b38353c63… |

## Independence

No BOM forecast, warning or wording, and no external claim, was retrieved or used. Comparisons happen only after this file is frozen.
