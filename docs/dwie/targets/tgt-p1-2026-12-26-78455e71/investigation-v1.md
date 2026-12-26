# P1 2026-12-26 — independent investigation (v1)

Experimental. Frozen before any official forecast or external claim was consulted. Focus day 2026-12-27; lead ≈ 1 days (6–24 hours).

## Mooloolah Valley

**Statement for this lead:** Maximum 0 °C expected.

**Leading scenario (detail):** No ensemble guidance for this place and day.

**Alternatives kept:**
- none above the listing thresholds

**Supporting:** –

**Limiting:** –

**Thunderstorms:** See deterministic CAPE and moisture; no observational support at this lead.

### Ensembles, 2026-12-27 (raw member fractions)

| Model | Cycle | Max °C p10/med/p90 | Min °C med | Rain median / p90 mm | ≥5 mm | ≥25 mm | PM RH % | PM wind | Window |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |

### Deterministic models, 2026-12-27

| Model | Cycle | Max / min °C | Rain mm | Min RH % | Afternoon wind | Gust km/h | MSL min hPa | CAPE J/kg | Missing |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ecmwf_ifs025 | 2026-12-26T00:00Z | 29.8 / 18.4 | 0.3 | 60 | E 10 km/h at 16:00 | 30.6 | 1013.5 | 850 | – |
| gfs_seamless | 2026-12-26T00:00Z | 32.1 / 18.1 | 0 | 45 | E 10 km/h at 16:00 | 26.6 | 1013.6 | 970 | – |
| ecmwf_aifs025_single | 2026-12-26T00:00Z | 29.3 / 19.5 | 0.3 | 64 | E 10 km/h at 16:00 | – | 1013.4 | – | wind_gusts_10m, cape |
| ncep_aigfs025 | 2026-12-26T00:00Z | 28.8 / 18.3 | 0 | – | E 8 km/h at 16:00 | – | 1014.5 | – | relative_humidity_2m, dew_point_2m, wind_gusts_10m, cape |

### Context 2026-12-27 to 2026-12-30 (ensemble medians: max °C, rain mm)

| Model | 12-27 | 12-28 | 12-29 | 12-30 | Multi-day rain median / p90 / ≥50 mm |
| --- | --- | --- | --- | --- | --- |

## Toowoomba

**Statement for this lead:** Maximum 0 °C expected.

**Leading scenario (detail):** No ensemble guidance for this place and day.

**Alternatives kept:**
- none above the listing thresholds

**Supporting:** –

**Limiting:** –

**Thunderstorms:** See deterministic CAPE and moisture; no observational support at this lead.

### Ensembles, 2026-12-27 (raw member fractions)

| Model | Cycle | Max °C p10/med/p90 | Min °C med | Rain median / p90 mm | ≥5 mm | ≥25 mm | PM RH % | PM wind | Window |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |

### Deterministic models, 2026-12-27

| Model | Cycle | Max / min °C | Rain mm | Min RH % | Afternoon wind | Gust km/h | MSL min hPa | CAPE J/kg | Missing |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ecmwf_ifs025 | 2026-12-26T00:00Z | 28.5 / 14.6 | 0.5 | 42 | SE 12 km/h at 16:00 | 34.2 | 1013.4 | 660 | – |
| gfs_seamless | 2026-12-26T00:00Z | 31.3 / 15.2 | 0 | 28 | E 16 km/h at 16:00 | 31.3 | 1011.2 | 620 | – |
| ecmwf_aifs025_single | 2026-12-26T00:00Z | 31 / 16.7 | 0 | 35 | E 6 km/h at 16:00 | – | 1012.7 | – | wind_gusts_10m, cape |
| ncep_aigfs025 | 2026-12-26T00:00Z | 28.4 / 14.9 | 0 | – | E 14 km/h at 16:00 | – | 1013.8 | – | relative_humidity_2m, dew_point_2m, wind_gusts_10m, cape |

### Context 2026-12-27 to 2026-12-30 (ensemble medians: max °C, rain mm)

| Model | 12-27 | 12-28 | 12-29 | 12-30 | Multi-day rain median / p90 / ≥50 mm |
| --- | --- | --- | --- | --- | --- |

## Pressure pattern offshore

| Point | Deterministic MSL minimum (hPa) | Spread | Kind |
| --- | --- | --- | --- |
| coral_sea_north | ecmwf_ifs025 1006.6; gfs_seamless 1006.1; ecmwf_aifs025_single 1007; ncep_aigfs025 1006.9 | 0.9 | agree |
| coral_sea_central | ecmwf_ifs025 1008.1; gfs_seamless 1007.7; ecmwf_aifs025_single 1009.3; ncep_aigfs025 1008.3 | 1.6 | agree |
| tasman_north | ecmwf_ifs025 1009.8; gfs_seamless 1009.2; ecmwf_aifs025_single 1010.6; ncep_aigfs025 1010.1 | 1.4 | agree |

## Disagreement

Rain place-days: 3 scenario differences, 3 numerical, 5 agreeing (deterministic models). Rain peaks differ by place and timing.

- ecmwf_ifs025: toowoomba 2026-12-29 7 mm vs gfs_seamless: mooloolah_valley 2026-12-30 7 mm (place and timing)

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
| target definition | docs/dwie/targets/tgt-p1-2026-12-26-78455e71.json | 19def1620bd27cc9… |
| deterministic raw | docs/dwie/live/target-tgt-p1-2026-12-26-78455e71-raw-202612261006.json.gz | 3686006fe18cfc2d… |
| deterministic summary | docs/dwie/live/target_det-202612261006.json | 953c7ac5c6b5f359… |

## Independence

No BOM forecast, warning or wording, and no external claim, was retrieved or used. Comparisons happen only after this file is frozen.
