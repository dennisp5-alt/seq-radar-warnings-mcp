# P1 2027-01-02 — independent investigation (v1)

Experimental. Frozen before any official forecast or external claim was consulted. Focus day 2027-01-03; lead ≈ 1 days (6–24 hours).

## Mooloolah Valley

**Statement for this lead:** Maximum 0 °C expected.

**Leading scenario (detail):** No ensemble guidance for this place and day.

**Alternatives kept:**
- none above the listing thresholds

**Supporting:** –

**Limiting:** –

**Thunderstorms:** See deterministic CAPE and moisture; no observational support at this lead.

### Ensembles, 2027-01-03 (raw member fractions)

| Model | Cycle | Max °C p10/med/p90 | Min °C med | Rain median / p90 mm | ≥5 mm | ≥25 mm | PM RH % | PM wind | Window |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |

### Deterministic models, 2027-01-03

| Model | Cycle | Max / min °C | Rain mm | Min RH % | Afternoon wind | Gust km/h | MSL min hPa | CAPE J/kg | Missing |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ecmwf_ifs025 | 2027-01-02T00:00Z | 27.3 / 19.3 | 0.6 | 58 | E 11 km/h at 16:00 | 32 | 1017.4 | 90 | – |
| gfs_seamless | 2027-01-02T00:00Z | 28.6 / 18.7 | 0.3 | 47 | E 11 km/h at 16:00 | 16.9 | 1017 | 60 | – |
| ecmwf_aifs025_single | 2027-01-02T00:00Z | 28.1 / 20.9 | 1.6 | 53 | E 11 km/h at 16:00 | – | 1017.7 | – | wind_gusts_10m, cape |
| ncep_aigfs025 | 2027-01-02T00:00Z | 27.1 / 20.2 | 2.5 | – | E 11 km/h at 16:00 | – | 1017.4 | – | relative_humidity_2m, dew_point_2m, wind_gusts_10m, cape |

### Context 2027-01-03 to 2027-01-06 (ensemble medians: max °C, rain mm)

| Model | 01-03 | 01-04 | 01-05 | 01-06 | Multi-day rain median / p90 / ≥50 mm |
| --- | --- | --- | --- | --- | --- |

## Toowoomba

**Statement for this lead:** Maximum 0 °C expected.

**Leading scenario (detail):** No ensemble guidance for this place and day.

**Alternatives kept:**
- none above the listing thresholds

**Supporting:** –

**Limiting:** –

**Thunderstorms:** See deterministic CAPE and moisture; no observational support at this lead.

### Ensembles, 2027-01-03 (raw member fractions)

| Model | Cycle | Max °C p10/med/p90 | Min °C med | Rain median / p90 mm | ≥5 mm | ≥25 mm | PM RH % | PM wind | Window |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |

### Deterministic models, 2027-01-03

| Model | Cycle | Max / min °C | Rain mm | Min RH % | Afternoon wind | Gust km/h | MSL min hPa | CAPE J/kg | Missing |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ecmwf_ifs025 | 2027-01-02T00:00Z | 25 / 15.2 | 2.2 | 51 | E 11 km/h at 16:00 | 33.1 | 1017.3 | 120 | – |
| gfs_seamless | 2027-01-02T00:00Z | 29.5 / 16.1 | 0 | 32 | E 22 km/h at 16:00 | 41.8 | 1014 | 80 | – |
| ecmwf_aifs025_single | 2027-01-02T00:00Z | 27.5 / 16.6 | 0.5 | 42 | E 12 km/h at 16:00 | – | 1016.9 | – | wind_gusts_10m, cape |
| ncep_aigfs025 | 2027-01-02T00:00Z | 26.4 / 15.6 | 0 | – | E 18 km/h at 16:00 | – | 1015.9 | – | relative_humidity_2m, dew_point_2m, wind_gusts_10m, cape |

### Context 2027-01-03 to 2027-01-06 (ensemble medians: max °C, rain mm)

| Model | 01-03 | 01-04 | 01-05 | 01-06 | Multi-day rain median / p90 / ≥50 mm |
| --- | --- | --- | --- | --- | --- |

## Pressure pattern offshore

| Point | Deterministic MSL minimum (hPa) | Spread | Kind |
| --- | --- | --- | --- |
| coral_sea_north | ecmwf_ifs025 1002; gfs_seamless 1000.5; ecmwf_aifs025_single 1000.9; ncep_aigfs025 1004.5 | 4 | numerical |
| coral_sea_central | ecmwf_ifs025 998.4; gfs_seamless 1001.8; ecmwf_aifs025_single 999.6; ncep_aigfs025 1003.4 | 5 | numerical |
| tasman_north | ecmwf_ifs025 1008.3; gfs_seamless 1008.8; ecmwf_aifs025_single 1007.9; ncep_aigfs025 1010 | 2.1 | agree |

## Disagreement

Rain place-days: 0 scenario differences, 4 numerical, 7 agreeing (deterministic models). Rain peaks differ by nothing.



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
| target definition | docs/dwie/targets/tgt-p1-2027-01-02-6ec952e5.json | 5b5c0aa2026a3e3f… |
| deterministic raw | docs/dwie/live/target-tgt-p1-2027-01-02-6ec952e5-raw-202701021006.json.gz | 5de58ef22620c568… |
| deterministic summary | docs/dwie/live/target_det-202701021006.json | feac67bbf7e68517… |

## Independence

No BOM forecast, warning or wording, and no external claim, was retrieved or used. Comparisons happen only after this file is frozen.
