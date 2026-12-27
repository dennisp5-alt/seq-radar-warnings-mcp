# Severe Weather Investigation: Mooloolah Valley

This report is an evidence snapshot assembled from data the SEQ Weather app had already retrieved. It is not a forecast, a warning or a probability, and it does not replace official Bureau of Meteorology warnings, which always take precedence. App classes are the app's own experimental categories, not universal meteorological boundaries. Missing information is not evidence for or against any weather event.

| Snapshot |  |
| --- | --- |
| Place | Mooloolah Valley (Sunshine Coast hinterland; curated area, id mooloolah) |
| Profile | severe (schema inv-1) |
| Snapshot reference time | Sun 27 Dec 2026 14:10 AEST (2026-12-27T04:10:00Z) |
| Export time (UTC) | 2026-12-27T04:11:00Z |
| App version | 0.9.4-test |
| Engine | SEQ Weather Investigation Export Engine 1.0.0 |
| Worker method versions | severe 1.0.0-experimental |
| Evidence hash (SHA-256) | 68e74336742a9bc9f8c970148dea938e607aaf8d95c11dffc2a80a3ccc722096 |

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

No active BOM warning matched Mooloolah Valley in the cached feed. Source: Bureau of Meteorology (official); feed checked 2026-12-27T04:02:02.940Z.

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
| Station | Sunshine Coast Airport (22.6 km from the place) |
| Observed | Sun 27 Dec 2026 13:30 AEST (40 min before the snapshot) |
| Temperature | 28.9 °C |
| Dew point | 23.3 °C |
| Relative humidity | 72 % |
| Wind | E 17 km/h, gust 24 km/h |
| Rain since 9 am | 0 mm |
| MSL pressure | 1014.5 hPa |

Note: rain_since_9am_mm is a running 9 am local total, NOT a per-hour rain rate; resets daily at 9 am

Timing rule: Compared with model values only within 3 h of a local model valid time and with a station within 25 km. The observation describes current conditions; there is no local model valid time to compare it with.

Station readings and the app's model comparison as supplied by the severe feed (model values at the comparison time the Worker chose).

| Station | Observed (UTC) | Temp °C | Dew point °C | Wind | Gust km/h | Rain since 9 am mm | Obs − model dew point °C |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Sunshine Coast Airport | 2026-12-27T03:30:00Z | 28.9 | 23.3 | E 17 km/h | 24 | 0 | ecmwf_ifs025 2.2; ncep_gfs_seamless 2.9; dwd_icon_global 2.2; ukmo_global_deterministic_10km 2.1 |
| Kingaroy | 2026-12-27T03:30:00Z | 31.6 | 14.7 | NNE 7 km/h | 11 | 0 | ecmwf_ifs025 -5.2; ncep_gfs_seamless -3.1; dwd_icon_global -5.5; ukmo_global_deterministic_10km -5.5 |
| Brisbane Airport | 2026-12-27T03:30:00Z | 30.3 | 23.2 | NE 19 km/h | 24 | 0 | ecmwf_ifs025 3.1; ncep_gfs_seamless 4.1; dwd_icon_global 1.9; ukmo_global_deterministic_10km 2.5 |

## App assessment (internally generated; not an official warning)

SEQ Weather app (experimental, internally generated; not an official warning). Method 1.0.0-experimental, checked 2026-12-27T04:01:24.991Z, window 2026-12-27T14:00 to 2026-12-29T14:00 AEST.

What could happen (app): A few storm ingredients are present, but storms may not form.

Period that matters (app): Mon afternoon (midday–6 pm). Where: Similar across the sampled area

| Hazard | App class | By model | Models agreeing |
| --- | --- | --- | --- |
| Thunderstorm development | Some supportive ingredients | ecmwf_ifs025: Elevated potential; ncep_gfs_seamless: Elevated potential; dwd_icon_global: Some supportive ingredients; ukmo_global_deterministic_10km: Some supportive ingredients | 4 |
| Organised severe thunderstorms | Some supportive ingredients | ecmwf_ifs025: Some supportive ingredients; ncep_gfs_seamless: Some supportive ingredients; dwd_icon_global: Some supportive ingredients; ukmo_global_deterministic_10km: Some supportive ingredients | 4 |
| Large hail environment | Limited evidence | ecmwf_ifs025: Limited evidence; ncep_gfs_seamless: Limited evidence; dwd_icon_global: Limited evidence; ukmo_global_deterministic_10km: Limited evidence | 4 |
| Damaging wind environment | Some supportive ingredients | ecmwf_ifs025: Some supportive ingredients; ncep_gfs_seamless: Some supportive ingredients; dwd_icon_global: Some supportive ingredients; ukmo_global_deterministic_10km: Some supportive ingredients | 4 |
| Heavy rain / flash flooding | Some supportive ingredients | ecmwf_ifs025: Elevated potential; ncep_gfs_seamless: Elevated potential; dwd_icon_global: Insufficient information; ukmo_global_deterministic_10km: Insufficient information | 2 |

App confidence label: Moderate (4 models available, models broadly agree). Classes and the confidence label are supplied by the app's Worker exactly as shown in the app. They are not probabilities and are not calibrated.

Experimental assessment of the forecast environment. It is not a warning or a probability, and it does not say storms will occur. BOM warnings always take precedence.

## Severe weather structure

### 1. Potential storm initiation

- CAPE 3190 J/kg — UK Met Office Global 10 km (regional: Nambour, 16.2 km away, valid Mon 28 Dec 2026 15:00 AEST): at or above the app's 'strong' class (2000) for instability.
- CAPE 1700 J/kg — ECMWF IFS 0.25° (regional: Caboolture, 26.4 km away, valid Mon 28 Dec 2026 16:00 AEST): at or above the app's 'elevated' class (1000) for instability.
- CAPE 1160 J/kg — DWD ICON Global (regional: Caboolture, 37.2 km away, valid Mon 28 Dec 2026 16:00 AEST): at or above the app's 'elevated' class (1000) for instability.
- CAPE 1380 J/kg — NOAA GFS (regional: Esk, 72 km away, valid Mon 28 Dec 2026 17:00 AEST): at or above the app's 'elevated' class (1000) for instability.
- CAPE parcel type is not stated by the provider (surface-based or most-unstable).
- Observation: The observation describes current conditions; there is no local model valid time to compare it with.

### 2. Potential organisation if storms form

- Deep-layer shear (0–6 km) 37.8 km/h — UK Met Office Global 10 km (regional: Nambour, 16.2 km away, valid Mon 28 Dec 2026 15:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Deep-layer shear (0–6 km) 41 km/h — ECMWF IFS 0.25° (regional: Caboolture, 26.4 km away, valid Mon 28 Dec 2026 16:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Deep-layer shear (0–6 km) 39 km/h — DWD ICON Global (regional: Caboolture, 37.2 km away, valid Mon 28 Dec 2026 16:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Deep-layer shear (0–6 km) 45.9 km/h — NOAA GFS (regional: Esk, 72 km away, valid Mon 28 Dec 2026 17:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- 10 m–850 hPa bulk vector shear spans a variable height above ground and is not 0–1 km shear.
- The 10 m–500 hPa wind difference is not 0–6 km shear.
- Organisation applies only if storms form; it says nothing about whether they form.

### 3. Available hazard-relevant ingredients

Hail:

- 700–500 hPa lapse rate 5.61 °C/km — UK Met Office Global 10 km (regional: Nambour, 16.2 km away, valid Mon 28 Dec 2026 15:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Freezing level 4816 m — UK Met Office Global 10 km (regional: Nambour, 16.2 km away, valid Mon 28 Dec 2026 15:00 AEST): at or above the app's favourable level (4300 m) for hail reaching the ground.
- 700–500 hPa lapse rate 6.05 °C/km — ECMWF IFS 0.25° (regional: Caboolture, 26.4 km away, valid Mon 28 Dec 2026 16:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Freezing level 4785 m — ECMWF IFS 0.25° (regional: Caboolture, 26.4 km away, valid Mon 28 Dec 2026 16:00 AEST): at or above the app's favourable level (4300 m) for hail reaching the ground.
- 700–500 hPa lapse rate 5.65 °C/km — DWD ICON Global (regional: Caboolture, 37.2 km away, valid Mon 28 Dec 2026 16:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Freezing level 4739 m — DWD ICON Global (regional: Caboolture, 37.2 km away, valid Mon 28 Dec 2026 16:00 AEST): at or above the app's favourable level (4300 m) for hail reaching the ground.
- 700–500 hPa lapse rate 6.03 °C/km — NOAA GFS (regional: Esk, 72 km away, valid Mon 28 Dec 2026 17:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Freezing level 4467 m — NOAA GFS (regional: Esk, 72 km away, valid Mon 28 Dec 2026 17:00 AEST): at or above the app's favourable level (4300 m) for hail reaching the ground.
- Hail-growth-zone parameters: not supplied by the operational feeds in this snapshot.

Heavy rain:

- Precipitable water 40.8 mm — ECMWF IFS 0.25° (regional: Caboolture, 26.4 km away, valid Mon 28 Dec 2026 16:00 AEST): at or above the app's 'elevated' class (40) for heavy rain.
- Precipitable water 47.5 mm — NOAA GFS (regional: Esk, 72 km away, valid Mon 28 Dec 2026 17:00 AEST): at or above the app's 'elevated' class (40) for heavy rain.

Wind:

- 700 hPa wind 14.9 km/h — UK Met Office Global 10 km (regional: Nambour, 16.2 km away, valid Mon 28 Dec 2026 15:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- 700 hPa wind 5.7 km/h — ECMWF IFS 0.25° (regional: Caboolture, 26.4 km away, valid Mon 28 Dec 2026 16:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- 700 hPa wind 18.9 km/h — DWD ICON Global (regional: Caboolture, 37.2 km away, valid Mon 28 Dec 2026 16:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- 700 hPa wind 24.8 km/h — NOAA GFS (regional: Esk, 72 km away, valid Mon 28 Dec 2026 17:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.

Ingredients only; not hazard predictions. Official warnings take precedence.

### 4. Factors potentially limiting development

- 700–500 hPa lapse rate 5.61 °C/km — UK Met Office Global 10 km (regional: Nambour, 16.2 km away, valid Mon 28 Dec 2026 15:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700 hPa wind 14.9 km/h — UK Met Office Global 10 km (regional: Nambour, 16.2 km away, valid Mon 28 Dec 2026 15:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- Freezing level 4816 m — UK Met Office Global 10 km (regional: Nambour, 16.2 km away, valid Mon 28 Dec 2026 15:00 AEST): at or above the app's favourable level (4300 m) for hail reaching the ground.
- 700–500 hPa lapse rate 6.05 °C/km — ECMWF IFS 0.25° (regional: Caboolture, 26.4 km away, valid Mon 28 Dec 2026 16:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700 hPa wind 5.7 km/h — ECMWF IFS 0.25° (regional: Caboolture, 26.4 km away, valid Mon 28 Dec 2026 16:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- Freezing level 4785 m — ECMWF IFS 0.25° (regional: Caboolture, 26.4 km away, valid Mon 28 Dec 2026 16:00 AEST): at or above the app's favourable level (4300 m) for hail reaching the ground.
- 700–500 hPa lapse rate 5.65 °C/km — DWD ICON Global (regional: Caboolture, 37.2 km away, valid Mon 28 Dec 2026 16:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700 hPa wind 18.9 km/h — DWD ICON Global (regional: Caboolture, 37.2 km away, valid Mon 28 Dec 2026 16:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- Freezing level 4739 m — DWD ICON Global (regional: Caboolture, 37.2 km away, valid Mon 28 Dec 2026 16:00 AEST): at or above the app's favourable level (4300 m) for hail reaching the ground.
- 700–500 hPa lapse rate 6.03 °C/km — NOAA GFS (regional: Esk, 72 km away, valid Mon 28 Dec 2026 17:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700 hPa wind 24.8 km/h — NOAA GFS (regional: Esk, 72 km away, valid Mon 28 Dec 2026 17:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- Freezing level 4467 m — NOAA GFS (regional: Esk, 72 km away, valid Mon 28 Dec 2026 17:00 AEST): at or above the app's favourable level (4300 m) for hail reaching the ground.

### 5. Unresolved uncertainty

- The app reports model disagreement for development: timing_or_place, models ecmwf_ifs025, ncep_gfs_seamless.
- The app reports model disagreement for rain: timing_or_place, models ecmwf_ifs025, ncep_gfs_seamless.
- No local model values for Mooloolah Valley in this snapshot.
- Storm-relative helicity: Needs a defensible storm motion and a finely resolved 0–3 km wind profile; pressure levels here are too coarse (only 850 and 700 hPa below 3 km).
- Downdraft CAPE: Not supplied by the providers used.
- Radar-derived storm motion: Radar images are not analysed.
- Surface boundaries and fronts: Not supplied as a field. Only hinted at by regional differences in dew point and wind.
- Lightning: No free lightning feed is used.
- Hail-growth-zone parameters: not supplied by the operational feeds in this snapshot.
- Missing information is not evidence for or against any weather event.
- Regional evidence only: no model values for Mooloolah Valley itself. Regional values describe their own places and are not local model agreement.
- Model values are each model's most supportive hour and point within the sampled area, not one common hour at the place.
- Approximate values (as labelled by the source): 10 m–500 hPa wind difference, 10 m–850 hPa bulk vector shear, Cloud base estimate, Mean wind 850–300 hPa.

## Model evidence (per model)

Selection: evidence: each model's own most supportive hour and point within the sampled area; a model is local only when that point is the place itself. Regional evidence only: no model values for Mooloolah Valley itself. Regional values describe their own places and are not local model agreement.

### UK Met Office Global 10 km — REGIONAL at Nambour

Distance 16.2 km; model terrain 21 m; run Sun 27 Dec 2026 04:00 AEST; valid Mon 28 Dec 2026 15:00 AEST; lead 35 h; selection evidence.

| Parameter | Value | Status | Layer | Method |
| --- | --- | --- | --- | --- |
| CAPE | 3190 J/kg | direct | provider CAPE; parcel type not stated by the provider (surface-based or most-unstable) | — |
| CIN | -1 J/kg | direct | provider CIN; sign as supplied by the provider | signed as supplied by the provider; cap strength uses the magnitude |
| Lifted index | not available | unavailable | provider lifted index | — |
| 2 m temperature | 29.2 °C | direct | model, 2 m above ground | — |
| 2 m dew point | 24.3 °C | direct | model, 2 m above ground | — |
| 850 hPa dew point | 9.9 °C | direct | 850 hPa pressure level | — |
| Precipitable water | not available | unavailable | whole atmospheric column; column moisture, not rainfall | — |
| 700–500 hPa lapse rate | 5.61 °C/km | calculated | between the 700 and 500 hPa levels | (T700 − T500) ÷ (Z500 − Z700) |
| Deep-layer shear (0–6 km) | 37.8 km/h (20.4 kt) | calculated | 10 m wind vs wind at 6 km above ground | 10 m wind vs wind interpolated to 6 km above ground between bracketing pressure levels (geopotential height); coarse vertical resolution |
| 10 m–500 hPa wind difference | 36.6 km/h (19.8 kt) | approximate | 10 m to the 500 hPa level; NOT 0–6 km shear | 10 m to 500 hPa vector difference; NOT 0–6 km shear |
| 10 m–850 hPa bulk vector shear | 28.4 km/h (15.3 kt) | approximate | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear; layer about 1.5 km deep | 10 m to 850 hPa vector difference over 1.5 km above ground |
| Freezing level | 4816 m | calculated | height of 0 °C above ground | 0 °C height interpolated between 850–500 hPa, minus ground height |
| Cloud base estimate | 612 m above ground | approximate | above ground, from 2 m temperature and dew point | ≈125 m × (T − Td) (Espy) |
| Mean wind 850–300 hPa | speed_kmh: 34.7; from_deg: 296 km/h / from° | approximate | mean of the 850, 700, 500 and 300 hPa winds | mean of 850, 700, 500, 300 hPa winds; storms often move near this, deviant storms do not |
| 700 hPa wind | 14.9 km/h (8 kt) | direct | 700 hPa pressure level | — |
| 300 hPa wind | 121.2 km/h (65.4 kt) | direct | 300 hPa pressure level | — |
| 700 hPa vertical velocity | -0.03 m/s | direct | 700 hPa pressure level; positive = upward (provider) | provider vertical velocity; positive = upward (checked against model rain, 15 Nov 2026) |
| Model rain | 0 mm/h | direct | grid-cell rain at this hour; not a storm rain rate | grid-cell rain, not a storm rain rate |

### ECMWF IFS 0.25° — REGIONAL at Caboolture

Distance 26.4 km; model terrain 21 m; run Sun 27 Dec 2026 04:00 AEST; valid Mon 28 Dec 2026 16:00 AEST; lead 36 h; selection evidence.

| Parameter | Value | Status | Layer | Method |
| --- | --- | --- | --- | --- |
| CAPE | 1700 J/kg | direct | provider CAPE; parcel type not stated by the provider (surface-based or most-unstable) | — |
| CIN | not available | unavailable | provider CIN; sign as supplied by the provider | signed as supplied by the provider; cap strength uses the magnitude |
| Lifted index | not available | unavailable | provider lifted index | — |
| 2 m temperature | 29.5 °C | direct | model, 2 m above ground | — |
| 2 m dew point | 23.2 °C | direct | model, 2 m above ground | — |
| 850 hPa dew point | 8.8 °C | direct | 850 hPa pressure level | — |
| Precipitable water | 40.8 mm | direct | whole atmospheric column; column moisture, not rainfall | — |
| 700–500 hPa lapse rate | 6.05 °C/km | calculated | between the 700 and 500 hPa levels | (T700 − T500) ÷ (Z500 − Z700) |
| Deep-layer shear (0–6 km) | 41 km/h (22.1 kt) | calculated | 10 m wind vs wind at 6 km above ground | 10 m wind vs wind interpolated to 6 km above ground between bracketing pressure levels (geopotential height); coarse vertical resolution |
| 10 m–500 hPa wind difference | 39.5 km/h (21.3 kt) | approximate | 10 m to the 500 hPa level; NOT 0–6 km shear | 10 m to 500 hPa vector difference; NOT 0–6 km shear |
| 10 m–850 hPa bulk vector shear | 22.5 km/h (12.1 kt) | approximate | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear; layer about 1.5 km deep | 10 m to 850 hPa vector difference over 1.5 km above ground |
| Freezing level | 4785 m | calculated | height of 0 °C above ground | 0 °C height interpolated between 850–500 hPa, minus ground height |
| Cloud base estimate | 788 m above ground | approximate | above ground, from 2 m temperature and dew point | ≈125 m × (T − Td) (Espy) |
| Mean wind 850–300 hPa | speed_kmh: 31.1; from_deg: 293 km/h / from° | approximate | mean of the 850, 700, 500 and 300 hPa winds | mean of 850, 700, 500, 300 hPa winds; storms often move near this, deviant storms do not |
| 700 hPa wind | 5.7 km/h (3.1 kt) | direct | 700 hPa pressure level | — |
| 300 hPa wind | 103.2 km/h (55.7 kt) | direct | 300 hPa pressure level | — |
| 700 hPa vertical velocity | 0.01 m/s | direct | 700 hPa pressure level; positive = upward (provider) | provider vertical velocity; positive = upward (checked against model rain, 15 Nov 2026) |
| Model rain | 0.03 mm/h | direct | grid-cell rain at this hour; not a storm rain rate | grid-cell rain, not a storm rain rate |

### DWD ICON Global — REGIONAL at Caboolture

Distance 37.2 km; model terrain 21 m; run Sun 27 Dec 2026 04:00 AEST; valid Mon 28 Dec 2026 16:00 AEST; lead 36 h; selection evidence.

| Parameter | Value | Status | Layer | Method |
| --- | --- | --- | --- | --- |
| CAPE | 1160 J/kg | direct | provider CAPE; parcel type not stated by the provider (surface-based or most-unstable) | — |
| CIN | not available | unavailable | provider CIN; sign as supplied by the provider | signed as supplied by the provider; cap strength uses the magnitude |
| Lifted index | not available | unavailable | provider lifted index | — |
| 2 m temperature | 29.9 °C | direct | model, 2 m above ground | — |
| 2 m dew point | 23.9 °C | direct | model, 2 m above ground | — |
| 850 hPa dew point | 6.4 °C | direct | 850 hPa pressure level | — |
| Precipitable water | not available | unavailable | whole atmospheric column; column moisture, not rainfall | — |
| 700–500 hPa lapse rate | 5.65 °C/km | calculated | between the 700 and 500 hPa levels | (T700 − T500) ÷ (Z500 − Z700) |
| Deep-layer shear (0–6 km) | 39 km/h (21.1 kt) | calculated | 10 m wind vs wind at 6 km above ground | 10 m wind vs wind interpolated to 6 km above ground between bracketing pressure levels (geopotential height); coarse vertical resolution |
| 10 m–500 hPa wind difference | 37.5 km/h (20.2 kt) | approximate | 10 m to the 500 hPa level; NOT 0–6 km shear | 10 m to 500 hPa vector difference; NOT 0–6 km shear |
| 10 m–850 hPa bulk vector shear | 21.3 km/h (11.5 kt) | approximate | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear; layer about 1.5 km deep | 10 m to 850 hPa vector difference over 1.5 km above ground |
| Freezing level | 4739 m | direct | height of 0 °C above ground | provider freezing level minus ground height |
| Cloud base estimate | 750 m above ground | approximate | above ground, from 2 m temperature and dew point | ≈125 m × (T − Td) (Espy) |
| Mean wind 850–300 hPa | speed_kmh: 33.4; from_deg: 297 km/h / from° | approximate | mean of the 850, 700, 500 and 300 hPa winds | mean of 850, 700, 500, 300 hPa winds; storms often move near this, deviant storms do not |
| 700 hPa wind | 18.9 km/h (10.2 kt) | direct | 700 hPa pressure level | — |
| 300 hPa wind | 136.9 km/h (73.9 kt) | direct | 300 hPa pressure level | — |
| 700 hPa vertical velocity | not available | unavailable | 700 hPa pressure level; positive = upward (provider) | provider vertical velocity; positive = upward (checked against model rain, 15 Nov 2026) |
| Model rain | 0 mm/h | direct | grid-cell rain at this hour; not a storm rain rate | grid-cell rain, not a storm rain rate |

### NOAA GFS — REGIONAL at Esk

Distance 72 km; model terrain 113 m; run Sun 27 Dec 2026 04:00 AEST; valid Mon 28 Dec 2026 17:00 AEST; lead 37 h; selection evidence.

| Parameter | Value | Status | Layer | Method |
| --- | --- | --- | --- | --- |
| CAPE | 1380 J/kg | direct | provider CAPE; parcel type not stated by the provider (surface-based or most-unstable) | — |
| CIN | 18 J/kg | direct | provider CIN; sign as supplied by the provider | signed as supplied by the provider; cap strength uses the magnitude |
| Lifted index | -6.4 °C | direct | provider lifted index | — |
| 2 m temperature | 31.7 °C | direct | model, 2 m above ground | — |
| 2 m dew point | 21.5 °C | direct | model, 2 m above ground | — |
| 850 hPa dew point | 15.2 °C | direct | 850 hPa pressure level | — |
| Precipitable water | 47.5 mm | direct | whole atmospheric column; column moisture, not rainfall | — |
| 700–500 hPa lapse rate | 6.03 °C/km | calculated | between the 700 and 500 hPa levels | (T700 − T500) ÷ (Z500 − Z700) |
| Deep-layer shear (0–6 km) | 45.9 km/h (24.8 kt) | calculated | 10 m wind vs wind at 6 km above ground | 10 m wind vs wind interpolated to 6 km above ground between bracketing pressure levels (geopotential height); coarse vertical resolution |
| 10 m–500 hPa wind difference | 45 km/h (24.3 kt) | approximate | 10 m to the 500 hPa level; NOT 0–6 km shear | 10 m to 500 hPa vector difference; NOT 0–6 km shear |
| 10 m–850 hPa bulk vector shear | 20.4 km/h (11 kt) | approximate | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear; layer about 1.4 km deep | 10 m to 850 hPa vector difference over 1.4 km above ground |
| Freezing level | 4467 m | direct | height of 0 °C above ground | provider freezing level minus ground height |
| Cloud base estimate | 1275 m above ground | approximate | above ground, from 2 m temperature and dew point | ≈125 m × (T − Td) (Espy) |
| Mean wind 850–300 hPa | speed_kmh: 32.7; from_deg: 292 km/h / from° | approximate | mean of the 850, 700, 500 and 300 hPa winds | mean of 850, 700, 500, 300 hPa winds; storms often move near this, deviant storms do not |
| 700 hPa wind | 24.8 km/h (13.4 kt) | direct | 700 hPa pressure level | — |
| 300 hPa wind | 130.2 km/h (70.3 kt) | direct | 300 hPa pressure level | — |
| 700 hPa vertical velocity | -0.03 m/s | direct | 700 hPa pressure level; positive = upward (provider) | provider vertical velocity; positive = upward (checked against model rain, 15 Nov 2026) |
| Model rain | 0 mm/h | direct | grid-cell rain at this hour; not a storm rain rate | grid-cell rain, not a storm rain rate |

Distances are from the place centre in the Worker's geography to each model grid point (great-circle, one decimal). Elevations are the provider's terrain height at the grid point. Lead time = valid time − model initialisation, in hours. Deep-layer shear (0–6 km) and 10 m–850 hPa bulk vector shear are different quantities; 10 m–850 hPa shear is never 0–1 km shear.

## Local model spread

Not computed: Regional evidence only: no model values for Mooloolah Valley itself. Regional values describe their own places and are not local model agreement.

## Forecast time blocks (app)

Most important period (app): Mon afternoon (midday–6 pm). Six-hour blocks; models commonly misplace storm timing by several hours and location by tens of kilometres.

| Block | Horizon | App classes |
| --- | --- | --- |
| Sun afternoon (midday–6 pm) | 0–12 h | development: Some supportive ingredients; organised: Some supportive ingredients; hail: Limited evidence; wind: Some supportive ingredients; rain: Some supportive ingredients |
| Sun evening (6 pm–midnight) | 0–12 h | development: Some supportive ingredients; organised: Some supportive ingredients; hail: Limited evidence; wind: Some supportive ingredients; rain: Limited evidence |
| Mon overnight (midnight–6 am) | 0–12 h | development: Some supportive ingredients; organised: Some supportive ingredients; hail: Limited evidence; wind: Some supportive ingredients; rain: Some supportive ingredients |
| Mon morning (6 am–midday) | 12–48 h | development: Some supportive ingredients; organised: Some supportive ingredients; hail: Limited evidence; wind: Some supportive ingredients; rain: Some supportive ingredients |
| Mon afternoon (midday–6 pm) | 12–48 h | development: Some supportive ingredients; organised: Some supportive ingredients; hail: Limited evidence; wind: Some supportive ingredients; rain: Some supportive ingredients |
| Mon evening (6 pm–midnight) | 12–48 h | development: Some supportive ingredients; organised: Some supportive ingredients; hail: Limited evidence; wind: Some supportive ingredients; rain: Some supportive ingredients |
| Tue overnight (midnight–6 am) | 12–48 h | development: Some supportive ingredients; organised: Limited evidence; hail: Limited evidence; wind: Limited evidence; rain: Some supportive ingredients |
| Tue morning (6 am–midday) | 12–48 h | development: Some supportive ingredients; organised: Some supportive ingredients; hail: Limited evidence; wind: Some supportive ingredients; rain: Some supportive ingredients |
| Tue afternoon (midday–6 pm) | 12–48 h | development: Some supportive ingredients; organised: Some supportive ingredients; hail: Limited evidence; wind: Some supportive ingredients; rain: Some supportive ingredients |

## Wind gust parameters

Observed gust: 24 km/h at 2026-12-27T03:30:00Z. Measured at the place's station; current conditions.

| Model | Peak environmental gust km/h | Window |
| --- | --- | --- |
| ECMWF IFS 0.25° | 29.2 | 2026-12-27 11:00–20:00 |
| NOAA GFS Seamless | 14 | 2026-12-27 11:00–20:00 |
| DWD ICON Global | 27.4 | 2026-12-27 11:00–20:00 |

Model environmental gusts are grid-cell values for the forecast window, not storm gust forecasts.

## Evidence

Local and regional evidence; each item states its role. Supporting and limiting items compare values with the class definitions the app's Worker publishes (thresholds); they restate the app's own classes and are not new thresholds, probabilities or hazard predictions.

### Supporting evidence

- CAPE 3190 J/kg — UK Met Office Global 10 km (regional: Nambour, 16.2 km away, valid Mon 28 Dec 2026 15:00 AEST): at or above the app's 'strong' class (2000) for instability.
- Deep-layer shear (0–6 km) 37.8 km/h — UK Met Office Global 10 km (regional: Nambour, 16.2 km away, valid Mon 28 Dec 2026 15:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- CAPE 1700 J/kg — ECMWF IFS 0.25° (regional: Caboolture, 26.4 km away, valid Mon 28 Dec 2026 16:00 AEST): at or above the app's 'elevated' class (1000) for instability.
- Deep-layer shear (0–6 km) 41 km/h — ECMWF IFS 0.25° (regional: Caboolture, 26.4 km away, valid Mon 28 Dec 2026 16:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Precipitable water 40.8 mm — ECMWF IFS 0.25° (regional: Caboolture, 26.4 km away, valid Mon 28 Dec 2026 16:00 AEST): at or above the app's 'elevated' class (40) for heavy rain.
- CAPE 1160 J/kg — DWD ICON Global (regional: Caboolture, 37.2 km away, valid Mon 28 Dec 2026 16:00 AEST): at or above the app's 'elevated' class (1000) for instability.
- Deep-layer shear (0–6 km) 39 km/h — DWD ICON Global (regional: Caboolture, 37.2 km away, valid Mon 28 Dec 2026 16:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- CAPE 1380 J/kg — NOAA GFS (regional: Esk, 72 km away, valid Mon 28 Dec 2026 17:00 AEST): at or above the app's 'elevated' class (1000) for instability.
- Deep-layer shear (0–6 km) 45.9 km/h — NOAA GFS (regional: Esk, 72 km away, valid Mon 28 Dec 2026 17:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Precipitable water 47.5 mm — NOAA GFS (regional: Esk, 72 km away, valid Mon 28 Dec 2026 17:00 AEST): at or above the app's 'elevated' class (40) for heavy rain.

### Limiting evidence

- 700–500 hPa lapse rate 5.61 °C/km — UK Met Office Global 10 km (regional: Nambour, 16.2 km away, valid Mon 28 Dec 2026 15:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700 hPa wind 14.9 km/h — UK Met Office Global 10 km (regional: Nambour, 16.2 km away, valid Mon 28 Dec 2026 15:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- Freezing level 4816 m — UK Met Office Global 10 km (regional: Nambour, 16.2 km away, valid Mon 28 Dec 2026 15:00 AEST): at or above the app's favourable level (4300 m) for hail reaching the ground.
- 700–500 hPa lapse rate 6.05 °C/km — ECMWF IFS 0.25° (regional: Caboolture, 26.4 km away, valid Mon 28 Dec 2026 16:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700 hPa wind 5.7 km/h — ECMWF IFS 0.25° (regional: Caboolture, 26.4 km away, valid Mon 28 Dec 2026 16:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- Freezing level 4785 m — ECMWF IFS 0.25° (regional: Caboolture, 26.4 km away, valid Mon 28 Dec 2026 16:00 AEST): at or above the app's favourable level (4300 m) for hail reaching the ground.
- 700–500 hPa lapse rate 5.65 °C/km — DWD ICON Global (regional: Caboolture, 37.2 km away, valid Mon 28 Dec 2026 16:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700 hPa wind 18.9 km/h — DWD ICON Global (regional: Caboolture, 37.2 km away, valid Mon 28 Dec 2026 16:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- Freezing level 4739 m — DWD ICON Global (regional: Caboolture, 37.2 km away, valid Mon 28 Dec 2026 16:00 AEST): at or above the app's favourable level (4300 m) for hail reaching the ground.
- 700–500 hPa lapse rate 6.03 °C/km — NOAA GFS (regional: Esk, 72 km away, valid Mon 28 Dec 2026 17:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700 hPa wind 24.8 km/h — NOAA GFS (regional: Esk, 72 km away, valid Mon 28 Dec 2026 17:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- Freezing level 4467 m — NOAA GFS (regional: Esk, 72 km away, valid Mon 28 Dec 2026 17:00 AEST): at or above the app's favourable level (4300 m) for hail reaching the ground.

### Conflicting evidence

- The app reports model disagreement for development: timing_or_place, models ecmwf_ifs025, ncep_gfs_seamless.
- The app reports model disagreement for rain: timing_or_place, models ecmwf_ifs025, ncep_gfs_seamless.

### Missing evidence

- No local model values for Mooloolah Valley in this snapshot.
- Storm-relative helicity: Needs a defensible storm motion and a finely resolved 0–3 km wind profile; pressure levels here are too coarse (only 850 and 700 hPa below 3 km).
- Downdraft CAPE: Not supplied by the providers used.
- Radar-derived storm motion: Radar images are not analysed.
- Surface boundaries and fronts: Not supplied as a field. Only hinted at by regional differences in dew point and wind.
- Lightning: No free lightning feed is used.
- Hail-growth-zone parameters: not supplied by the operational feeds in this snapshot.
- Missing information is not evidence for or against any weather event.

### Data limitations

- Regional evidence only: no model values for Mooloolah Valley itself. Regional values describe their own places and are not local model agreement.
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
