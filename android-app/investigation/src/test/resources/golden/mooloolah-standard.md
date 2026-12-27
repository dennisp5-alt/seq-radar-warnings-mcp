# Standard Investigation: Mooloolah Valley

This report is an evidence snapshot assembled from data the SEQ Weather app had already retrieved. It is not a forecast, a warning or a probability, and it does not replace official Bureau of Meteorology warnings, which always take precedence. App classes are the app's own experimental categories, not universal meteorological boundaries. Missing information is not evidence for or against any weather event.

| Snapshot |  |
| --- | --- |
| Place | Mooloolah Valley (Sunshine Coast hinterland; curated area, id mooloolah) |
| Profile | standard (schema inv-1) |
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

## Principal model ingredients

Selection: evidence: each model's own most supportive hour and point within the sampled area; a model is local only when that point is the place itself. Regional evidence only: no model values for Mooloolah Valley itself. Regional values describe their own places and are not local model agreement.

No local model: the two nearest regional models are shown, labelled regional.

### UK Met Office Global 10 km — REGIONAL at Nambour

Distance 16.2 km; model terrain 21 m; run Sun 27 Dec 2026 04:00 AEST; valid Mon 28 Dec 2026 15:00 AEST; lead 35 h; selection evidence.

| Parameter | Value | Status | Layer | Method |
| --- | --- | --- | --- | --- |
| CAPE | 3190 J/kg | direct | provider CAPE; parcel type not stated by the provider (surface-based or most-unstable) | — |
| CIN | -1 J/kg | direct | provider CIN; sign as supplied by the provider | signed as supplied by the provider; cap strength uses the magnitude |
| 2 m temperature | 29.2 °C | direct | model, 2 m above ground | — |
| 2 m dew point | 24.3 °C | direct | model, 2 m above ground | — |
| Precipitable water | not available | unavailable | whole atmospheric column; column moisture, not rainfall | — |
| 700–500 hPa lapse rate | 5.61 °C/km | calculated | between the 700 and 500 hPa levels | (T700 − T500) ÷ (Z500 − Z700) |
| Deep-layer shear (0–6 km) | 37.8 km/h (20.4 kt) | calculated | 10 m wind vs wind at 6 km above ground | 10 m wind vs wind interpolated to 6 km above ground between bracketing pressure levels (geopotential height); coarse vertical resolution |
| 10 m–850 hPa bulk vector shear | 28.4 km/h (15.3 kt) | approximate | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear; layer about 1.5 km deep | 10 m to 850 hPa vector difference over 1.5 km above ground |
| Freezing level | 4816 m | calculated | height of 0 °C above ground | 0 °C height interpolated between 850–500 hPa, minus ground height |

### ECMWF IFS 0.25° — REGIONAL at Caboolture

Distance 26.4 km; model terrain 21 m; run Sun 27 Dec 2026 04:00 AEST; valid Mon 28 Dec 2026 16:00 AEST; lead 36 h; selection evidence.

| Parameter | Value | Status | Layer | Method |
| --- | --- | --- | --- | --- |
| CAPE | 1700 J/kg | direct | provider CAPE; parcel type not stated by the provider (surface-based or most-unstable) | — |
| CIN | not available | unavailable | provider CIN; sign as supplied by the provider | signed as supplied by the provider; cap strength uses the magnitude |
| 2 m temperature | 29.5 °C | direct | model, 2 m above ground | — |
| 2 m dew point | 23.2 °C | direct | model, 2 m above ground | — |
| Precipitable water | 40.8 mm | direct | whole atmospheric column; column moisture, not rainfall | — |
| 700–500 hPa lapse rate | 6.05 °C/km | calculated | between the 700 and 500 hPa levels | (T700 − T500) ÷ (Z500 − Z700) |
| Deep-layer shear (0–6 km) | 41 km/h (22.1 kt) | calculated | 10 m wind vs wind at 6 km above ground | 10 m wind vs wind interpolated to 6 km above ground between bracketing pressure levels (geopotential height); coarse vertical resolution |
| 10 m–850 hPa bulk vector shear | 22.5 km/h (12.1 kt) | approximate | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear; layer about 1.5 km deep | 10 m to 850 hPa vector difference over 1.5 km above ground |
| Freezing level | 4785 m | calculated | height of 0 °C above ground | 0 °C height interpolated between 850–500 hPa, minus ground height |

Distances are from the place centre in the Worker's geography to each model grid point (great-circle, one decimal). Elevations are the provider's terrain height at the grid point. Lead time = valid time − model initialisation, in hours. Deep-layer shear (0–6 km) and 10 m–850 hPa bulk vector shear are different quantities; 10 m–850 hPa shear is never 0–1 km shear.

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
- Missing information is not evidence for or against any weather event.

### Data limitations

- Regional evidence only: no model values for Mooloolah Valley itself. Regional values describe their own places and are not local model agreement.
- Model values are each model's most supportive hour and point within the sampled area, not one common hour at the place.
- Approximate values (as labelled by the source): 10 m–500 hPa wind difference, 10 m–850 hPa bulk vector shear, Cloud base estimate, Mean wind 850–300 hPa.
- 10 m–850 hPa bulk vector shear spans a variable height above ground and is not 0–1 km shear.
- The 10 m–500 hPa wind difference is not 0–6 km shear.
- CAPE parcel type is not stated by the provider (surface-based or most-unstable).

## Forecasts (attributed separately)

Bureau of Meteorology (official forecast): Nambour, issued 2026-12-27T11:18:37+10:00; status ok.

| Date | Précis | Rain chance % | Min °C | Max °C | Storms mentioned |
| --- | --- | --- | --- | --- | --- |
| 2026-12-27 | Mostly sunny. | 20 | — | 31 | no |
| 2026-12-28 | Shower or two. | 50 | 23 | 30 | no |

SEQ Weather app model guidance (not an official forecast). What could happen (app): A few storm ingredients are present, but storms may not form.

The official BOM forecast and the app's model guidance are attributed separately and are not merged.

## Research extension

research-0: reserved, not included. Reserved for future research findings after explicit scientific approval. Empty in this production export.

Attribution: Model data © Open-Meteo.com (CC BY 4.0) from ECMWF, NOAA and DWD. Observations, forecasts and warnings © Bureau of Meteorology. Radar frames: RainViewer.
