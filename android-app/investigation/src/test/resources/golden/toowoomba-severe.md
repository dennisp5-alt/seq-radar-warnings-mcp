# Severe Weather Investigation: Toowoomba

This report is an evidence snapshot assembled from data the SEQ Weather app had already retrieved. It is not a forecast, a warning or a probability, and it does not replace official Bureau of Meteorology warnings, which always take precedence. App classes are the app's own experimental categories, not universal meteorological boundaries. Missing information is not evidence for or against any weather event.

| Snapshot |  |
| --- | --- |
| Place | Toowoomba (Darling Downs; curated area, id toowoomba) |
| Profile | severe (schema inv-1) |
| Snapshot reference time | Sun 27 Dec 2026 14:10 AEST (2026-12-27T04:10:00Z) |
| Export time (UTC) | 2026-12-27T04:11:00Z |
| App version | 0.9.4-test |
| Engine | SEQ Weather Investigation Export Engine 1.0.0 |
| Worker method versions | severe 1.0.0-experimental |
| Evidence hash (SHA-256) | a09bae43423ace239482c71ccc146b2928d1f7aba38ee6ef46453158e1c69a9f |

## Data sources and freshness

Complete for this profile. All feeds this profile needs were in the app's cache and within the app's freshness rules.

| Feed | Retrieved (AEST) | Age (min) | Freshness | Saved copy | Note |
| --- | --- | --- | --- | --- | --- |
| Official BOM warnings | Sun 27 Dec 2026 14:02 AEST | 8 | no app freshness rule | no | — |
| Station observations (BOM) | Sun 27 Dec 2026 14:02 AEST | 8 | no app freshness rule | no | — |
| Severe weather ingredients (app assessment) | Sun 27 Dec 2026 14:02 AEST | 8 | fresh (rule: the app shows a saved copy for at most 180 minutes) | no | — |
| Atmospheric parameters (models) | Sun 27 Dec 2026 14:02 AEST | 8 | fresh (rule: the app shows a saved copy for at most 180 minutes) | no | — |
| Today's model forecast (app) | Sun 27 Dec 2026 14:02 AEST | 8 | no app freshness rule | no | — |
| 7-day model outlook (app) | Sun 27 Dec 2026 14:02 AEST | 8 | fresh (rule: the app shows a saved copy for at most 720 minutes) | no | — |
| At-a-glance summary (app) | Sun 27 Dec 2026 14:02 AEST | 8 | fresh (rule: the app shows a saved copy for at most 120 minutes) | no | — |
| Official BOM forecast | Sun 27 Dec 2026 14:02 AEST | 8 | fresh (rule: the app shows a saved copy for at most 1440 minutes) | no | — |

## Official BOM warnings

No active BOM warning matched Toowoomba in the cached feed. Source: Bureau of Meteorology (official); feed checked 2026-12-27T04:01:51.148Z.

Other Queensland warnings not matched to this place: 8.

- 27/13:58 EST Tropical Cyclone Forecast Track Map – Qld — not_matched; issued 2026-12-27T03:58:31.000Z; https://reg.bom.gov.au/products/IDQ65002.shtml
- 27/13:55 EST Tropical Cyclone Advice — not_matched; issued 2026-12-27T03:55:13.000Z; https://reg.bom.gov.au/cgi-bin/wrap_fwo.pl?IDQ20023.html
- 27/12:06 EST Flood Watch for parts of the Eastern Cape York Peninsula and North Tropical Coast — not_matched; issued 2026-12-27T02:06:54.000Z; https://reg.bom.gov.au/cgi-bin/wrap_fwo.pl?IDQ20900.html
- 27/11:18 EST Marine Wind Warning Summary for Queensland — not_matched; issued 2026-12-27T01:18:39.000Z; https://reg.bom.gov.au/qld/warnings/marinewind.shtml
- 26/13:10 EST Heatwave Warning (QLD) — not_matched; issued 2026-12-26T03:10:33.000Z; https://reg.bom.gov.au/qld/warnings/heatwave.shtml
- WATCH AND ACT - MONITOR CONDITIONS - Burdekin LGA - Flood - Issued at 5:00pm, Saturday 21 February 2026 — outside_official_polygon; issued 2026-02-21T07:00:00.000Z; expires 2026-02-22T17:00:00+10:00; https://www.disaster.qld.gov.au/
- ADVICE - DO NOT ENTER FLOOD WATER - Croydon (LGA) - Flood - Issued at 9:45am, Thursday 19 February 2026 — outside_official_polygon; issued 2026-02-18T23:45:00.000Z; expires 2026-02-20T09:45:00+10:00; https://www.disaster.qld.gov.au/
- 26/10:24 EST Final Flood Warning for the Mary River — not_matched; issued 2026-12-26T00:24:39.000Z; https://reg.bom.gov.au/qld/warnings/flood/mary-river.shtml

Official warnings are reproduced from the BOM feed and are separate from the app's own classes. Official page: https://www.bom.gov.au/qld/warnings/

## Current observations

Current conditions. Not conditions at a forecast valid time unless the timing rule below allows a comparison.

| Station reading |  |
| --- | --- |
| Station | Toowoomba (4.9 km from the place) |
| Observed | Sun 27 Dec 2026 13:30 AEST (40 min before the snapshot) |
| Temperature | 28.9 °C |
| Dew point | 17.4 °C |
| Relative humidity | 49 % |
| Wind | ESE 4 km/h, gust 9 km/h |
| Rain since 9 am | 0 mm |
| MSL pressure | 1015.1 hPa |

Note: rain_since_9am_mm is a running 9 am local total, NOT a per-hour rain rate; resets daily at 9 am

Timing rule: Compared with model values only within 3 h of a local model valid time and with a station within 25 km. Current conditions only: the observation is 29.5 h before the local model valid time (Mon 28 Dec 2026 19:00 AEST). It describes now, not the forecast time.

Station readings and the app's model comparison as supplied by the severe feed (model values at the comparison time the Worker chose).

| Station | Observed (UTC) | Temp °C | Dew point °C | Wind | Gust km/h | Rain since 9 am mm | Obs − model dew point °C |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Toowoomba | 2026-12-27T03:30:00Z | 28.9 | 17.4 | ESE 4 km/h | 9 | 0 | ecmwf_ifs025 3.4; ncep_gfs_seamless 6.4; dwd_icon_global 2; ukmo_global_deterministic_10km 2.8 |
| Oakey Aero | 2026-12-27T03:30:00Z | 31.5 | 13.7 | ESE 13 km/h | 20 | 0 | ecmwf_ifs025 -0.3; ncep_gfs_seamless 2.7; dwd_icon_global -1.7; ukmo_global_deterministic_10km -0.9 |
| Dalby Airport | 2026-12-27T03:30:00Z | 32.7 | 13.8 | N 15 km/h | 24 | 0 | ecmwf_ifs025 -1; ncep_gfs_seamless 5.6; dwd_icon_global -0.4; ukmo_global_deterministic_10km 4.3 |
| Warwick | 2026-12-27T03:30:00Z | 31 | 13.3 | SW 6 km/h | 20 | 0 | ecmwf_ifs025 1; ncep_gfs_seamless 3.7; dwd_icon_global 0.2; ukmo_global_deterministic_10km -0.2 |
| Gatton | 2026-12-27T03:30:00Z | 32.6 | 15.1 | ESE 6 km/h | 11 | 0 | ecmwf_ifs025 0.4; ncep_gfs_seamless 0.6; dwd_icon_global -2.8; ukmo_global_deterministic_10km 0.1 |

## App assessment (internally generated; not an official warning)

SEQ Weather app (experimental, internally generated; not an official warning). Method 1.0.0-experimental, checked 2026-12-27T04:01:07.647Z, window 2026-12-27T14:00 to 2026-12-29T14:00 AEST.

What could happen (app): A few storm ingredients are present, but storms may not form.

Period that matters (app): Mon evening (6 pm–midnight). Where: Similar across the sampled area

| Hazard | App class | By model | Models agreeing |
| --- | --- | --- | --- |
| Thunderstorm development | Some supportive ingredients | ecmwf_ifs025: Some supportive ingredients; ncep_gfs_seamless: Elevated potential; dwd_icon_global: Some supportive ingredients; ukmo_global_deterministic_10km: Some supportive ingredients | 4 |
| Organised severe thunderstorms | Some supportive ingredients | ecmwf_ifs025: Some supportive ingredients; ncep_gfs_seamless: Some supportive ingredients; dwd_icon_global: Some supportive ingredients; ukmo_global_deterministic_10km: Some supportive ingredients | 4 |
| Large hail environment | Limited evidence | ecmwf_ifs025: Limited evidence; ncep_gfs_seamless: Limited evidence; dwd_icon_global: Limited evidence; ukmo_global_deterministic_10km: Limited evidence | 4 |
| Damaging wind environment | Some supportive ingredients | ecmwf_ifs025: Some supportive ingredients; ncep_gfs_seamless: Some supportive ingredients; dwd_icon_global: Some supportive ingredients; ukmo_global_deterministic_10km: Some supportive ingredients | 4 |
| Heavy rain / flash flooding | Some supportive ingredients | ecmwf_ifs025: Some supportive ingredients; ncep_gfs_seamless: Some supportive ingredients; dwd_icon_global: Insufficient information; ukmo_global_deterministic_10km: Insufficient information | 2 |

App confidence label: Moderate (4 models available, models broadly agree). Classes and the confidence label are supplied by the app's Worker exactly as shown in the app. They are not probabilities and are not calibrated.

Experimental assessment of the forecast environment. It is not a warning or a probability, and it does not say storms will occur. BOM warnings always take precedence.

## Severe weather structure

### 1. Potential storm initiation

- CAPE 1180 J/kg — NOAA GFS (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's 'elevated' class (1000) for instability.
- 700 hPa vertical velocity 0.17 m/s — NOAA GFS (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's ascent value (0.05 m/s).
- Model rain 2.3 mm/h at this hour — NOAA GFS (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's model-rain signal (0.5 mm).
- CAPE 2400 J/kg — UK Met Office Global 10 km (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's 'strong' class (2000) for instability.
- CAPE 2030 J/kg — ECMWF IFS 0.25° (regional: Gatton, 30 km away, valid Mon 28 Dec 2026 20:00 AEST): at or above the app's 'strong' class (2000) for instability.
- CAPE 1300 J/kg — DWD ICON Global (regional: Gatton, 32.7 km away, valid Mon 28 Dec 2026 18:00 AEST): at or above the app's 'elevated' class (1000) for instability.
- CAPE parcel type is not stated by the provider (surface-based or most-unstable).
- Observation: Current conditions only: the observation is 29.5 h before the local model valid time (Mon 28 Dec 2026 19:00 AEST). It describes now, not the forecast time.

### 2. Potential organisation if storms form

- Deep-layer shear (0–6 km) 49.7 km/h — NOAA GFS (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Deep-layer shear (0–6 km) 37.1 km/h — UK Met Office Global 10 km (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Deep-layer shear (0–6 km) 38 km/h — ECMWF IFS 0.25° (regional: Gatton, 30 km away, valid Mon 28 Dec 2026 20:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Deep-layer shear (0–6 km) 40.6 km/h — DWD ICON Global (regional: Gatton, 32.7 km away, valid Mon 28 Dec 2026 18:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- 10 m–850 hPa bulk vector shear spans a variable height above ground and is not 0–1 km shear.
- The 10 m–500 hPa wind difference is not 0–6 km shear.
- Organisation applies only if storms form; it says nothing about whether they form.

### 3. Available hazard-relevant ingredients

Hail:

- Freezing level 4102 m — NOAA GFS (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's favourable level (4300 m).
- Freezing level 4039 m — UK Met Office Global 10 km (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's favourable level (4300 m).
- 700–500 hPa lapse rate 6.03 °C/km — NOAA GFS (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700–500 hPa lapse rate 5.96 °C/km — UK Met Office Global 10 km (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700–500 hPa lapse rate 6.25 °C/km — ECMWF IFS 0.25° (regional: Gatton, 30 km away, valid Mon 28 Dec 2026 20:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Freezing level 4573 m — ECMWF IFS 0.25° (regional: Gatton, 30 km away, valid Mon 28 Dec 2026 20:00 AEST): at or above the app's favourable level (4300 m) for hail reaching the ground.
- 700–500 hPa lapse rate 5.95 °C/km — DWD ICON Global (regional: Gatton, 32.7 km away, valid Mon 28 Dec 2026 18:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Freezing level 4540 m — DWD ICON Global (regional: Gatton, 32.7 km away, valid Mon 28 Dec 2026 18:00 AEST): at or above the app's favourable level (4300 m) for hail reaching the ground.
- Hail-growth-zone parameters: not supplied by the operational feeds in this snapshot.

Heavy rain:

- Precipitable water 44.8 mm — NOAA GFS (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's 'elevated' class (40) for heavy rain.
- Precipitable water 45.2 mm — ECMWF IFS 0.25° (regional: Gatton, 30 km away, valid Mon 28 Dec 2026 20:00 AEST): at or above the app's 'elevated' class (40) for heavy rain.

Wind:

- 700 hPa wind 13.4 km/h — NOAA GFS (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- 700 hPa wind 11.8 km/h — UK Met Office Global 10 km (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- 700 hPa wind 7.2 km/h — ECMWF IFS 0.25° (regional: Gatton, 30 km away, valid Mon 28 Dec 2026 20:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- 700 hPa wind 7.5 km/h — DWD ICON Global (regional: Gatton, 32.7 km away, valid Mon 28 Dec 2026 18:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.

Ingredients only; not hazard predictions. Official warnings take precedence.

### 4. Factors potentially limiting development

- 700–500 hPa lapse rate 6.03 °C/km — NOAA GFS (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700 hPa wind 13.4 km/h — NOAA GFS (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- 700–500 hPa lapse rate 5.96 °C/km — UK Met Office Global 10 km (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700 hPa wind 11.8 km/h — UK Met Office Global 10 km (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- 700–500 hPa lapse rate 6.25 °C/km — ECMWF IFS 0.25° (regional: Gatton, 30 km away, valid Mon 28 Dec 2026 20:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700 hPa wind 7.2 km/h — ECMWF IFS 0.25° (regional: Gatton, 30 km away, valid Mon 28 Dec 2026 20:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- Freezing level 4573 m — ECMWF IFS 0.25° (regional: Gatton, 30 km away, valid Mon 28 Dec 2026 20:00 AEST): at or above the app's favourable level (4300 m) for hail reaching the ground.
- 700–500 hPa lapse rate 5.95 °C/km — DWD ICON Global (regional: Gatton, 32.7 km away, valid Mon 28 Dec 2026 18:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700 hPa wind 7.5 km/h — DWD ICON Global (regional: Gatton, 32.7 km away, valid Mon 28 Dec 2026 18:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- Freezing level 4540 m — DWD ICON Global (regional: Gatton, 32.7 km away, valid Mon 28 Dec 2026 18:00 AEST): at or above the app's favourable level (4300 m) for hail reaching the ground.

### 5. Unresolved uncertainty

- The app reports model disagreement for development: single_model, models ncep_gfs_seamless.
- Local models valid at the same time fall in different app classes for CAPE: NOAA GFS 1180 (elevated); UK Met Office Global 10 km 2400 (strong).
- UK Met Office Global 10 km (local): unavailable — Lifted index, Precipitable water.
- Storm-relative helicity: Needs a defensible storm motion and a finely resolved 0–3 km wind profile; pressure levels here are too coarse (only 850 and 700 hPa below 3 km).
- Downdraft CAPE: Not supplied by the providers used.
- Radar-derived storm motion: Radar images are not analysed.
- Surface boundaries and fronts: Not supplied as a field. Only hinted at by regional differences in dew point and wind.
- Lightning: No free lightning feed is used.
- Hail-growth-zone parameters: not supplied by the operational feeds in this snapshot.
- Missing information is not evidence for or against any weather event.
- Model values are each model's most supportive hour and point within the sampled area, not one common hour at the place.
- Approximate values (as labelled by the source): 10 m–500 hPa wind difference, 10 m–850 hPa bulk vector shear, Cloud base estimate, Mean wind 850–300 hPa.

## Model evidence (per model)

Selection: evidence: each model's own most supportive hour and point within the sampled area; a model is local only when that point is the place itself. 2 local models at Toowoomba, all valid Mon 28 Dec 2026 19:00 AEST: directly comparable.

### NOAA GFS — LOCAL at Toowoomba

Distance 4.9 km; model terrain 598 m; run Sun 27 Dec 2026 04:00 AEST; valid Mon 28 Dec 2026 19:00 AEST; lead 39 h; selection evidence.

| Parameter | Value | Status | Layer | Method |
| --- | --- | --- | --- | --- |
| CAPE | 1180 J/kg | direct | provider CAPE; parcel type not stated by the provider (surface-based or most-unstable) | — |
| CIN | 32 J/kg | direct | provider CIN; sign as supplied by the provider | signed as supplied by the provider; cap strength uses the magnitude |
| Lifted index | -4.5 °C | direct | provider lifted index | — |
| 2 m temperature | 24.3 °C | direct | model, 2 m above ground | — |
| 2 m dew point | 20.1 °C | direct | model, 2 m above ground | — |
| 850 hPa dew point | 14.9 °C | direct | 850 hPa pressure level | — |
| Precipitable water | 44.8 mm | direct | whole atmospheric column; column moisture, not rainfall | — |
| 700–500 hPa lapse rate | 6.03 °C/km | calculated | between the 700 and 500 hPa levels | (T700 − T500) ÷ (Z500 − Z700) |
| Deep-layer shear (0–6 km) | 49.7 km/h (26.8 kt) | calculated | 10 m wind vs wind at 6 km above ground | 10 m wind vs wind interpolated to 6 km above ground between bracketing pressure levels (geopotential height); coarse vertical resolution |
| 10 m–500 hPa wind difference | 43.5 km/h (23.5 kt) | approximate | 10 m to the 500 hPa level; NOT 0–6 km shear | 10 m to 500 hPa vector difference; NOT 0–6 km shear |
| 10 m–850 hPa bulk vector shear | 5.3 km/h (2.9 kt) | approximate | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear; layer about 1 km deep | 10 m to 850 hPa vector difference over 1 km above ground |
| Freezing level | 4102 m | direct | height of 0 °C above ground | provider freezing level minus ground height |
| Cloud base estimate | 525 m above ground | approximate | above ground, from 2 m temperature and dew point | ≈125 m × (T − Td) (Espy) |
| Mean wind 850–300 hPa | speed_kmh: 22.9; from_deg: 284 km/h / from° | approximate | mean of the 850, 700, 500 and 300 hPa winds | mean of 850, 700, 500, 300 hPa winds; storms often move near this, deviant storms do not |
| 700 hPa wind | 13.4 km/h (7.2 kt) | direct | 700 hPa pressure level | — |
| 300 hPa wind | 90.7 km/h (49 kt) | direct | 300 hPa pressure level | — |
| 700 hPa vertical velocity | 0.17 m/s | direct | 700 hPa pressure level; positive = upward (provider) | provider vertical velocity; positive = upward (checked against model rain, 15 Nov 2026) |
| Model rain | 2.3 mm/h | direct | grid-cell rain at this hour; not a storm rain rate | grid-cell rain, not a storm rain rate |

### UK Met Office Global 10 km — LOCAL at Toowoomba

Distance 6.1 km; model terrain 598 m; run Sun 27 Dec 2026 04:00 AEST; valid Mon 28 Dec 2026 19:00 AEST; lead 39 h; selection evidence.

| Parameter | Value | Status | Layer | Method |
| --- | --- | --- | --- | --- |
| CAPE | 2400 J/kg | direct | provider CAPE; parcel type not stated by the provider (surface-based or most-unstable) | — |
| CIN | -93 J/kg | direct | provider CIN; sign as supplied by the provider | signed as supplied by the provider; cap strength uses the magnitude |
| Lifted index | not available | unavailable | provider lifted index | — |
| 2 m temperature | 24.1 °C | direct | model, 2 m above ground | — |
| 2 m dew point | 20.7 °C | direct | model, 2 m above ground | — |
| 850 hPa dew point | 12.1 °C | direct | 850 hPa pressure level | — |
| Precipitable water | not available | unavailable | whole atmospheric column; column moisture, not rainfall | — |
| 700–500 hPa lapse rate | 5.96 °C/km | calculated | between the 700 and 500 hPa levels | (T700 − T500) ÷ (Z500 − Z700) |
| Deep-layer shear (0–6 km) | 37.1 km/h (20 kt) | calculated | 10 m wind vs wind at 6 km above ground | 10 m wind vs wind interpolated to 6 km above ground between bracketing pressure levels (geopotential height); coarse vertical resolution |
| 10 m–500 hPa wind difference | 43 km/h (23.2 kt) | approximate | 10 m to the 500 hPa level; NOT 0–6 km shear | 10 m to 500 hPa vector difference; NOT 0–6 km shear |
| 10 m–850 hPa bulk vector shear | 7.2 km/h (3.9 kt) | approximate | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear; layer about 1 km deep | 10 m to 850 hPa vector difference over 1 km above ground |
| Freezing level | 4039 m | calculated | height of 0 °C above ground | 0 °C height interpolated between 850–500 hPa, minus ground height |
| Cloud base estimate | 425 m above ground | approximate | above ground, from 2 m temperature and dew point | ≈125 m × (T − Td) (Espy) |
| Mean wind 850–300 hPa | speed_kmh: 25.3; from_deg: 277 km/h / from° | approximate | mean of the 850, 700, 500 and 300 hPa winds | mean of 850, 700, 500, 300 hPa winds; storms often move near this, deviant storms do not |
| 700 hPa wind | 11.8 km/h (6.4 kt) | direct | 700 hPa pressure level | — |
| 300 hPa wind | 81.6 km/h (44.1 kt) | direct | 300 hPa pressure level | — |
| 700 hPa vertical velocity | 0.04 m/s | direct | 700 hPa pressure level; positive = upward (provider) | provider vertical velocity; positive = upward (checked against model rain, 15 Nov 2026) |
| Model rain | 0 mm/h | direct | grid-cell rain at this hour; not a storm rain rate | grid-cell rain, not a storm rain rate |

### ECMWF IFS 0.25° — REGIONAL at Gatton

Distance 30 km; model terrain 110 m; run Sun 27 Dec 2026 04:00 AEST; valid Mon 28 Dec 2026 20:00 AEST; lead 40 h; selection evidence.

| Parameter | Value | Status | Layer | Method |
| --- | --- | --- | --- | --- |
| CAPE | 2030 J/kg | direct | provider CAPE; parcel type not stated by the provider (surface-based or most-unstable) | — |
| CIN | not available | unavailable | provider CIN; sign as supplied by the provider | signed as supplied by the provider; cap strength uses the magnitude |
| Lifted index | not available | unavailable | provider lifted index | — |
| 2 m temperature | 26.5 °C | direct | model, 2 m above ground | — |
| 2 m dew point | 23.5 °C | direct | model, 2 m above ground | — |
| 850 hPa dew point | 12.9 °C | direct | 850 hPa pressure level | — |
| Precipitable water | 45.2 mm | direct | whole atmospheric column; column moisture, not rainfall | — |
| 700–500 hPa lapse rate | 6.25 °C/km | calculated | between the 700 and 500 hPa levels | (T700 − T500) ÷ (Z500 − Z700) |
| Deep-layer shear (0–6 km) | 38 km/h (20.5 kt) | calculated | 10 m wind vs wind at 6 km above ground | 10 m wind vs wind interpolated to 6 km above ground between bracketing pressure levels (geopotential height); coarse vertical resolution |
| 10 m–500 hPa wind difference | 37.4 km/h (20.2 kt) | approximate | 10 m to the 500 hPa level; NOT 0–6 km shear | 10 m to 500 hPa vector difference; NOT 0–6 km shear |
| 10 m–850 hPa bulk vector shear | 9.7 km/h (5.2 kt) | approximate | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear; layer about 1.4 km deep | 10 m to 850 hPa vector difference over 1.4 km above ground |
| Freezing level | 4573 m | calculated | height of 0 °C above ground | 0 °C height interpolated between 850–500 hPa, minus ground height |
| Cloud base estimate | 375 m above ground | approximate | above ground, from 2 m temperature and dew point | ≈125 m × (T − Td) (Espy) |
| Mean wind 850–300 hPa | speed_kmh: 24.9; from_deg: 281 km/h / from° | approximate | mean of the 850, 700, 500 and 300 hPa winds | mean of 850, 700, 500, 300 hPa winds; storms often move near this, deviant storms do not |
| 700 hPa wind | 7.2 km/h (3.9 kt) | direct | 700 hPa pressure level | — |
| 300 hPa wind | 83.1 km/h (44.9 kt) | direct | 300 hPa pressure level | — |
| 700 hPa vertical velocity | -0.01 m/s | direct | 700 hPa pressure level; positive = upward (provider) | provider vertical velocity; positive = upward (checked against model rain, 15 Nov 2026) |
| Model rain | 0 mm/h | direct | grid-cell rain at this hour; not a storm rain rate | grid-cell rain, not a storm rain rate |

### DWD ICON Global — REGIONAL at Gatton

Distance 32.7 km; model terrain 110 m; run Sun 27 Dec 2026 04:00 AEST; valid Mon 28 Dec 2026 18:00 AEST; lead 38 h; selection evidence.

| Parameter | Value | Status | Layer | Method |
| --- | --- | --- | --- | --- |
| CAPE | 1300 J/kg | direct | provider CAPE; parcel type not stated by the provider (surface-based or most-unstable) | — |
| CIN | not available | unavailable | provider CIN; sign as supplied by the provider | signed as supplied by the provider; cap strength uses the magnitude |
| Lifted index | not available | unavailable | provider lifted index | — |
| 2 m temperature | 30.6 °C | direct | model, 2 m above ground | — |
| 2 m dew point | 22.5 °C | direct | model, 2 m above ground | — |
| 850 hPa dew point | 13 °C | direct | 850 hPa pressure level | — |
| Precipitable water | not available | unavailable | whole atmospheric column; column moisture, not rainfall | — |
| 700–500 hPa lapse rate | 5.95 °C/km | calculated | between the 700 and 500 hPa levels | (T700 − T500) ÷ (Z500 − Z700) |
| Deep-layer shear (0–6 km) | 40.6 km/h (21.9 kt) | calculated | 10 m wind vs wind at 6 km above ground | 10 m wind vs wind interpolated to 6 km above ground between bracketing pressure levels (geopotential height); coarse vertical resolution |
| 10 m–500 hPa wind difference | 40.5 km/h (21.9 kt) | approximate | 10 m to the 500 hPa level; NOT 0–6 km shear | 10 m to 500 hPa vector difference; NOT 0–6 km shear |
| 10 m–850 hPa bulk vector shear | 6 km/h (3.2 kt) | approximate | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear; layer about 1.4 km deep | 10 m to 850 hPa vector difference over 1.4 km above ground |
| Freezing level | 4540 m | direct | height of 0 °C above ground | provider freezing level minus ground height |
| Cloud base estimate | 1013 m above ground | approximate | above ground, from 2 m temperature and dew point | ≈125 m × (T − Td) (Espy) |
| Mean wind 850–300 hPa | speed_kmh: 36.5; from_deg: 302 km/h / from° | approximate | mean of the 850, 700, 500 and 300 hPa winds | mean of 850, 700, 500, 300 hPa winds; storms often move near this, deviant storms do not |
| 700 hPa wind | 7.5 km/h (4 kt) | direct | 700 hPa pressure level | — |
| 300 hPa wind | 135.7 km/h (73.3 kt) | direct | 300 hPa pressure level | — |
| 700 hPa vertical velocity | not available | unavailable | 700 hPa pressure level; positive = upward (provider) | provider vertical velocity; positive = upward (checked against model rain, 15 Nov 2026) |
| Model rain | 0 mm/h | direct | grid-cell rain at this hour; not a storm rain rate | grid-cell rain, not a storm rain rate |

Distances are from the place centre in the Worker's geography to each model grid point (great-circle, one decimal). Elevations are the provider's terrain height at the grid point. Lead time = valid time − model initialisation, in hours. Deep-layer shear (0–6 km) and 10 m–850 hPa bulk vector shear are different quantities; 10 m–850 hPa shear is never 0–1 km shear.

## Local model spread

Range across local models valid at the same time. A spread is not a probability, and regional models are excluded.

| Parameter | Models | Min | Max | Range | Unit |
| --- | --- | --- | --- | --- | --- |
| CAPE | 2 | 1180 | 2400 | 1220 | J/kg |
| CIN | 2 | -93 | 32 | 125 | J/kg |
| 2 m temperature | 2 | 24.1 | 24.3 | 0.2 | °C |
| 2 m dew point | 2 | 20.1 | 20.7 | 0.6 | °C |
| 850 hPa dew point | 2 | 12.1 | 14.9 | 2.8 | °C |
| 700–500 hPa lapse rate | 2 | 5.96 | 6.03 | 0.07 | °C/km |
| Deep-layer shear (0–6 km) | 2 | 37.1 | 49.7 | 12.6 | km/h |
| 10 m–500 hPa wind difference | 2 | 43 | 43.5 | 0.5 | km/h |
| 10 m–850 hPa bulk vector shear | 2 | 5.3 | 7.2 | 1.9 | km/h |
| Freezing level | 2 | 4039 | 4102 | 63 | m |
| Cloud base estimate | 2 | 425 | 525 | 100 | m above ground |
| 700 hPa wind | 2 | 11.8 | 13.4 | 1.6 | km/h |
| 300 hPa wind | 2 | 81.6 | 90.7 | 9.1 | km/h |
| 700 hPa vertical velocity | 2 | 0.04 | 0.17 | 0.13 | m/s |
| Model rain | 2 | 0 | 2.3 | 2.3 | mm/h |

## Forecast time blocks (app)

Most important period (app): Mon evening (6 pm–midnight). Six-hour blocks; models commonly misplace storm timing by several hours and location by tens of kilometres.

| Block | Horizon | App classes |
| --- | --- | --- |
| Sun afternoon (midday–6 pm) | 0–12 h | development: Limited evidence; organised: Limited evidence; hail: Limited evidence; wind: Limited evidence; rain: Limited evidence |
| Sun evening (6 pm–midnight) | 0–12 h | development: Some supportive ingredients; organised: Some supportive ingredients; hail: Limited evidence; wind: Some supportive ingredients; rain: Limited evidence |
| Mon overnight (midnight–6 am) | 0–12 h | development: Some supportive ingredients; organised: Some supportive ingredients; hail: Limited evidence; wind: Some supportive ingredients; rain: Some supportive ingredients |
| Mon morning (6 am–midday) | 12–48 h | development: Some supportive ingredients; organised: Some supportive ingredients; hail: Limited evidence; wind: Some supportive ingredients; rain: Some supportive ingredients |
| Mon afternoon (midday–6 pm) | 12–48 h | development: Some supportive ingredients; organised: Some supportive ingredients; hail: Limited evidence; wind: Some supportive ingredients; rain: Some supportive ingredients |
| Mon evening (6 pm–midnight) | 12–48 h | development: Some supportive ingredients; organised: Some supportive ingredients; hail: Limited evidence; wind: Some supportive ingredients; rain: Some supportive ingredients |
| Tue overnight (midnight–6 am) | 12–48 h | development: Some supportive ingredients; organised: Some supportive ingredients; hail: Limited evidence; wind: Some supportive ingredients; rain: Some supportive ingredients |
| Tue morning (6 am–midday) | 12–48 h | development: Some supportive ingredients; organised: Some supportive ingredients; hail: Limited evidence; wind: Some supportive ingredients; rain: Some supportive ingredients |
| Tue afternoon (midday–6 pm) | 12–48 h | development: Some supportive ingredients; organised: Some supportive ingredients; hail: Limited evidence; wind: Some supportive ingredients; rain: Some supportive ingredients |

## Wind gust parameters

Observed gust: 9 km/h at 2026-12-27T03:30:00Z. Measured at the place's station; current conditions.

| Model | Peak environmental gust km/h | Window |
| --- | --- | --- |
| ECMWF IFS 0.25° | 30.6 | 2026-12-27 11:00–20:00 |
| NOAA GFS Seamless | 26.3 | 2026-12-27 11:00–20:00 |
| DWD ICON Global | 27 | 2026-12-27 11:00–20:00 |

Model environmental gusts are grid-cell values for the forecast window, not storm gust forecasts.

## Evidence

Local and regional evidence; each item states its role. Supporting and limiting items compare values with the class definitions the app's Worker publishes (thresholds); they restate the app's own classes and are not new thresholds, probabilities or hazard predictions.

### Supporting evidence

- CAPE 1180 J/kg — NOAA GFS (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's 'elevated' class (1000) for instability.
- Deep-layer shear (0–6 km) 49.7 km/h — NOAA GFS (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Precipitable water 44.8 mm — NOAA GFS (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's 'elevated' class (40) for heavy rain.
- Freezing level 4102 m — NOAA GFS (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's favourable level (4300 m).
- 700 hPa vertical velocity 0.17 m/s — NOAA GFS (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's ascent value (0.05 m/s).
- Model rain 2.3 mm/h at this hour — NOAA GFS (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's model-rain signal (0.5 mm).
- CAPE 2400 J/kg — UK Met Office Global 10 km (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's 'strong' class (2000) for instability.
- Deep-layer shear (0–6 km) 37.1 km/h — UK Met Office Global 10 km (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Freezing level 4039 m — UK Met Office Global 10 km (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's favourable level (4300 m).
- CAPE 2030 J/kg — ECMWF IFS 0.25° (regional: Gatton, 30 km away, valid Mon 28 Dec 2026 20:00 AEST): at or above the app's 'strong' class (2000) for instability.
- Deep-layer shear (0–6 km) 38 km/h — ECMWF IFS 0.25° (regional: Gatton, 30 km away, valid Mon 28 Dec 2026 20:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Precipitable water 45.2 mm — ECMWF IFS 0.25° (regional: Gatton, 30 km away, valid Mon 28 Dec 2026 20:00 AEST): at or above the app's 'elevated' class (40) for heavy rain.
- CAPE 1300 J/kg — DWD ICON Global (regional: Gatton, 32.7 km away, valid Mon 28 Dec 2026 18:00 AEST): at or above the app's 'elevated' class (1000) for instability.
- Deep-layer shear (0–6 km) 40.6 km/h — DWD ICON Global (regional: Gatton, 32.7 km away, valid Mon 28 Dec 2026 18:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.

### Limiting evidence

- 700–500 hPa lapse rate 6.03 °C/km — NOAA GFS (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700 hPa wind 13.4 km/h — NOAA GFS (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- 700–500 hPa lapse rate 5.96 °C/km — UK Met Office Global 10 km (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700 hPa wind 11.8 km/h — UK Met Office Global 10 km (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- 700–500 hPa lapse rate 6.25 °C/km — ECMWF IFS 0.25° (regional: Gatton, 30 km away, valid Mon 28 Dec 2026 20:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700 hPa wind 7.2 km/h — ECMWF IFS 0.25° (regional: Gatton, 30 km away, valid Mon 28 Dec 2026 20:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- Freezing level 4573 m — ECMWF IFS 0.25° (regional: Gatton, 30 km away, valid Mon 28 Dec 2026 20:00 AEST): at or above the app's favourable level (4300 m) for hail reaching the ground.
- 700–500 hPa lapse rate 5.95 °C/km — DWD ICON Global (regional: Gatton, 32.7 km away, valid Mon 28 Dec 2026 18:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700 hPa wind 7.5 km/h — DWD ICON Global (regional: Gatton, 32.7 km away, valid Mon 28 Dec 2026 18:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- Freezing level 4540 m — DWD ICON Global (regional: Gatton, 32.7 km away, valid Mon 28 Dec 2026 18:00 AEST): at or above the app's favourable level (4300 m) for hail reaching the ground.

### Conflicting evidence

- The app reports model disagreement for development: single_model, models ncep_gfs_seamless.
- Local models valid at the same time fall in different app classes for CAPE: NOAA GFS 1180 (elevated); UK Met Office Global 10 km 2400 (strong).

### Missing evidence

- UK Met Office Global 10 km (local): unavailable — Lifted index, Precipitable water.
- Storm-relative helicity: Needs a defensible storm motion and a finely resolved 0–3 km wind profile; pressure levels here are too coarse (only 850 and 700 hPa below 3 km).
- Downdraft CAPE: Not supplied by the providers used.
- Radar-derived storm motion: Radar images are not analysed.
- Surface boundaries and fronts: Not supplied as a field. Only hinted at by regional differences in dew point and wind.
- Lightning: No free lightning feed is used.
- Hail-growth-zone parameters: not supplied by the operational feeds in this snapshot.
- Missing information is not evidence for or against any weather event.

### Data limitations

- Model values are each model's most supportive hour and point within the sampled area, not one common hour at the place.
- Approximate values (as labelled by the source): 10 m–500 hPa wind difference, 10 m–850 hPa bulk vector shear, Cloud base estimate, Mean wind 850–300 hPa.
- 10 m–850 hPa bulk vector shear spans a variable height above ground and is not 0–1 km shear.
- The 10 m–500 hPa wind difference is not 0–6 km shear.
- CAPE parcel type is not stated by the provider (surface-based or most-unstable).

## Parameters the operational feeds do not supply

- Storm-relative helicity: Needs a defensible storm motion and a finely resolved 0–3 km wind profile; pressure levels here are too coarse (only 850 and 700 hPa below 3 km).
- Downdraft CAPE: Not supplied by the providers used.
- Radar-derived storm motion: Radar images are not analysed.
- Surface boundaries and fronts: Not supplied as a field. Only hinted at by regional differences in dew point and wind.
- Lightning: No free lightning feed is used.

## Method notes (app Worker)

- Each model is analysed on its own profile. Fields are never mixed between models; a field one model lacks stays unavailable for that model.
- Every class is judged hour by hour at one grid point, so peaks at different times are never combined.
- CIN of 0 is accepted as valid model output (no cap that hour). It never raises a class on its own; only a strong cap lowers one.
- Classes describe how supportive the environment is, not a probability, and are not calibrated yet.

## Research extension

research-0: reserved, not included. Reserved for future research findings after explicit scientific approval. Empty in this production export.

Attribution: Model data © Open-Meteo.com (CC BY 4.0) from ECMWF, NOAA and DWD. Observations, forecasts and warnings © Bureau of Meteorology. Radar frames: RainViewer.
