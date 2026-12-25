# P1 2026-12-25 — independent investigation (v1)

Experimental. Frozen before any official forecast or external claim was consulted. Focus day 2026-12-26; lead ≈ 1 days (6–24 hours).

## Mooloolah Valley

**Statement for this lead:** Maximum 0 °C expected.

**Leading scenario (detail):** No ensemble guidance for this place and day.

**Alternatives kept:**
- none above the listing thresholds

**Supporting:** –

**Limiting:** –

**Thunderstorms:** See deterministic CAPE and moisture; no observational support at this lead.

### Ensembles, 2026-12-26 (raw member fractions)

| Model | Cycle | Max °C p10/med/p90 | Min °C med | Rain median / p90 mm | ≥5 mm | ≥25 mm | PM RH % | PM wind | Window |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |

### Deterministic models, 2026-12-26

| Model | Cycle | Max / min °C | Rain mm | Min RH % | Afternoon wind | Gust km/h | MSL min hPa | CAPE J/kg | Missing |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ecmwf_ifs025 | 2026-12-25T00:00Z | 29.4 / 17.4 | 0 | 44 | NE 13 km/h at 16:00 | 35.3 | 1009.1 | 250 | – |
| gfs_seamless | 2026-12-25T00:00Z | 31.2 / 17.4 | 0 | 32 | NE 14 km/h at 16:00 | 24.8 | 1008.6 | 80 | – |
| ecmwf_aifs025_single | 2026-12-25T00:00Z | 28.2 / 17.9 | 0.1 | 55 | NE 16 km/h at 16:00 | – | 1009.1 | – | wind_gusts_10m, cape |
| ncep_aigfs025 | 2026-12-25T00:00Z | 30 / 17.2 | 0.2 | – | E 12 km/h at 16:00 | – | 1009.1 | – | relative_humidity_2m, dew_point_2m, wind_gusts_10m, cape |

### Context 2026-12-26 to 2026-12-29 (ensemble medians: max °C, rain mm)

| Model | 12-26 | 12-27 | 12-28 | 12-29 | Multi-day rain median / p90 / ≥50 mm |
| --- | --- | --- | --- | --- | --- |

## Toowoomba

**Statement for this lead:** Maximum 0 °C expected.

**Leading scenario (detail):** No ensemble guidance for this place and day.

**Alternatives kept:**
- none above the listing thresholds

**Supporting:** –

**Limiting:** –

**Thunderstorms:** See deterministic CAPE and moisture; no observational support at this lead.

### Ensembles, 2026-12-26 (raw member fractions)

| Model | Cycle | Max °C p10/med/p90 | Min °C med | Rain median / p90 mm | ≥5 mm | ≥25 mm | PM RH % | PM wind | Window |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |

### Deterministic models, 2026-12-26

| Model | Cycle | Max / min °C | Rain mm | Min RH % | Afternoon wind | Gust km/h | MSL min hPa | CAPE J/kg | Missing |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ecmwf_ifs025 | 2026-12-25T00:00Z | 27.1 / 11.4 | 0 | 33 | W 2 km/h at 16:00 | 27 | 1009.4 | 60 | – |
| gfs_seamless | 2026-12-25T00:00Z | 28.1 / 13.5 | 0 | 26 | NW 19 km/h at 16:00 | 23 | 1007.2 | 50 | – |
| ecmwf_aifs025_single | 2026-12-25T00:00Z | 29.2 / 13.1 | 0 | 28 | NW 8 km/h at 16:00 | – | 1009.6 | – | wind_gusts_10m, cape |
| ncep_aigfs025 | 2026-12-25T00:00Z | 29 / 12.7 | 0.4 | – | NW 11 km/h at 16:00 | – | 1009.3 | – | relative_humidity_2m, dew_point_2m, wind_gusts_10m, cape |

### Context 2026-12-26 to 2026-12-29 (ensemble medians: max °C, rain mm)

| Model | 12-26 | 12-27 | 12-28 | 12-29 | Multi-day rain median / p90 / ≥50 mm |
| --- | --- | --- | --- | --- | --- |

## Pressure pattern offshore

| Point | Deterministic MSL minimum (hPa) | Spread | Kind |
| --- | --- | --- | --- |
| coral_sea_north | ecmwf_ifs025 1004.5; gfs_seamless 1004.6; ecmwf_aifs025_single 1004.9; ncep_aigfs025 1004.8 | 0.4 | agree |
| coral_sea_central | ecmwf_ifs025 1005.7; gfs_seamless 1005.4; ecmwf_aifs025_single 1005.6; ncep_aigfs025 1005.5 | 0.3 | agree |
| tasman_north | ecmwf_ifs025 1005.5; gfs_seamless 1004.9; ecmwf_aifs025_single 1005.5; ncep_aigfs025 1005.2 | 0.6 | agree |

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
| target definition | docs/dwie/targets/tgt-p1-2026-12-25-b0c6b90d.json | 4b0b85e990d82411… |
| deterministic raw | docs/dwie/live/target-tgt-p1-2026-12-25-b0c6b90d-raw-202612251006.json.gz | 6789372eec56ec55… |
| deterministic summary | docs/dwie/live/target_det-202612251006.json | e18bbef1d24c3379… |

## Independence

No BOM forecast, warning or wording, and no external claim, was retrieved or used. Comparisons happen only after this file is frozen.
