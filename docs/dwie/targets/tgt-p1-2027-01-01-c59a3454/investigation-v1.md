# P1 2027-01-01 — independent investigation (v1)

Experimental. Frozen before any official forecast or external claim was consulted. Focus day 2027-01-02; lead ≈ 1 days (6–24 hours).

## Mooloolah Valley

**Statement for this lead:** Maximum 0 °C expected.

**Leading scenario (detail):** No ensemble guidance for this place and day.

**Alternatives kept:**
- none above the listing thresholds

**Supporting:** –

**Limiting:** –

**Thunderstorms:** See deterministic CAPE and moisture; no observational support at this lead.

### Ensembles, 2027-01-02 (raw member fractions)

| Model | Cycle | Max °C p10/med/p90 | Min °C med | Rain median / p90 mm | ≥5 mm | ≥25 mm | PM RH % | PM wind | Window |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |

### Deterministic models, 2027-01-02

| Model | Cycle | Max / min °C | Rain mm | Min RH % | Afternoon wind | Gust km/h | MSL min hPa | CAPE J/kg | Missing |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ecmwf_ifs025 | 2027-01-01T00:00Z | 26.5 / 20.1 | 3.8 | 62 | SE 14 km/h at 16:00 | 36.4 | 1018 | 50 | – |
| gfs_seamless | 2027-01-01T00:00Z | 26.2 / 18.9 | 1.1 | 54 | SE 12 km/h at 16:00 | 34.9 | 1017.5 | 60 | – |
| ecmwf_aifs025_single | 2027-01-01T00:00Z | 27.8 / 22.1 | 1.2 | 53 | SE 15 km/h at 16:00 | – | 1018.1 | – | wind_gusts_10m, cape |
| ncep_aigfs025 | 2027-01-01T00:00Z | 26.1 / 20.9 | 1.4 | – | SE 9 km/h at 16:00 | – | 1018.4 | – | relative_humidity_2m, dew_point_2m, wind_gusts_10m, cape |

### Context 2027-01-02 to 2027-01-05 (ensemble medians: max °C, rain mm)

| Model | 01-02 | 01-03 | 01-04 | 01-05 | Multi-day rain median / p90 / ≥50 mm |
| --- | --- | --- | --- | --- | --- |

## Toowoomba

**Statement for this lead:** Maximum 0 °C expected.

**Leading scenario (detail):** No ensemble guidance for this place and day.

**Alternatives kept:**
- none above the listing thresholds

**Supporting:** –

**Limiting:** –

**Thunderstorms:** See deterministic CAPE and moisture; no observational support at this lead.

### Ensembles, 2027-01-02 (raw member fractions)

| Model | Cycle | Max °C p10/med/p90 | Min °C med | Rain median / p90 mm | ≥5 mm | ≥25 mm | PM RH % | PM wind | Window |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |

### Deterministic models, 2027-01-02

| Model | Cycle | Max / min °C | Rain mm | Min RH % | Afternoon wind | Gust km/h | MSL min hPa | CAPE J/kg | Missing |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ecmwf_ifs025 | 2027-01-01T00:00Z | 25.9 / 15.3 | 0 | 43 | E 13 km/h at 16:00 | 39.6 | 1018 | 40 | – |
| gfs_seamless | 2027-01-01T00:00Z | 27.9 / 14.5 | 0 | 31 | E 20 km/h at 16:00 | 43.6 | 1016.2 | 0 | – |
| ecmwf_aifs025_single | 2027-01-01T00:00Z | 27.3 / 16 | 0.1 | 37 | E 14 km/h at 16:00 | – | 1017.8 | – | wind_gusts_10m, cape |
| ncep_aigfs025 | 2027-01-01T00:00Z | 27.8 / 15.5 | 0 | – | E 15 km/h at 16:00 | – | 1017 | – | relative_humidity_2m, dew_point_2m, wind_gusts_10m, cape |

### Context 2027-01-02 to 2027-01-05 (ensemble medians: max °C, rain mm)

| Model | 01-02 | 01-03 | 01-04 | 01-05 | Multi-day rain median / p90 / ≥50 mm |
| --- | --- | --- | --- | --- | --- |

## Pressure pattern offshore

| Point | Deterministic MSL minimum (hPa) | Spread | Kind |
| --- | --- | --- | --- |
| coral_sea_north | ecmwf_ifs025 999; gfs_seamless 999.4; ecmwf_aifs025_single 1004.2; ncep_aigfs025 1004.7 | 5.7 | numerical |
| coral_sea_central | ecmwf_ifs025 999.9; gfs_seamless 1003.4; ecmwf_aifs025_single 1000.7; ncep_aigfs025 1005.5 | 5.6 | numerical |
| tasman_north | ecmwf_ifs025 1010.4; gfs_seamless 1010; ecmwf_aifs025_single 1010.5; ncep_aigfs025 1010.5 | 0.5 | agree |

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
| target definition | docs/dwie/targets/tgt-p1-2027-01-01-c59a3454.json | fe7c49eb110fc1bd… |
| deterministic raw | docs/dwie/live/target-tgt-p1-2027-01-01-c59a3454-raw-202701011012.json.gz | 1482290d1bf1751c… |
| deterministic summary | docs/dwie/live/target_det-202701011012.json | 00e96f039e809aa9… |

## Independence

No BOM forecast, warning or wording, and no external claim, was retrieved or used. Comparisons happen only after this file is frozen.
