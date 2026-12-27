# Standard Investigation: Toowoomba

This report is an evidence snapshot assembled from data the SEQ Weather app had already retrieved. It is not a forecast, a warning or a probability, and it does not replace official Bureau of Meteorology warnings, which always take precedence. App classes are the app's own experimental categories, not universal meteorological boundaries. Missing information is not evidence for or against any weather event.

| Snapshot |  |
| --- | --- |
| Place | Toowoomba (Darling Downs; curated area, id toowoomba) |
| Profile | standard (schema inv-1) |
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

## Principal model ingredients

Selection: evidence: each model's own most supportive hour and point within the sampled area; a model is local only when that point is the place itself. 2 local models at Toowoomba, all valid Mon 28 Dec 2026 19:00 AEST: directly comparable.

### NOAA GFS — LOCAL at Toowoomba

Distance 4.9 km; model terrain 598 m; run Sun 27 Dec 2026 04:00 AEST; valid Mon 28 Dec 2026 19:00 AEST; lead 39 h; selection evidence.

| Parameter | Value | Status | Layer | Method |
| --- | --- | --- | --- | --- |
| CAPE | 1180 J/kg | direct | provider CAPE; parcel type not stated by the provider (surface-based or most-unstable) | — |
| CIN | 32 J/kg | direct | provider CIN; sign as supplied by the provider | signed as supplied by the provider; cap strength uses the magnitude |
| 2 m temperature | 24.3 °C | direct | model, 2 m above ground | — |
| 2 m dew point | 20.1 °C | direct | model, 2 m above ground | — |
| Precipitable water | 44.8 mm | direct | whole atmospheric column; column moisture, not rainfall | — |
| 700–500 hPa lapse rate | 6.03 °C/km | calculated | between the 700 and 500 hPa levels | (T700 − T500) ÷ (Z500 − Z700) |
| Deep-layer shear (0–6 km) | 49.7 km/h (26.8 kt) | calculated | 10 m wind vs wind at 6 km above ground | 10 m wind vs wind interpolated to 6 km above ground between bracketing pressure levels (geopotential height); coarse vertical resolution |
| 10 m–850 hPa bulk vector shear | 5.3 km/h (2.9 kt) | approximate | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear; layer about 1 km deep | 10 m to 850 hPa vector difference over 1 km above ground |
| Freezing level | 4102 m | direct | height of 0 °C above ground | provider freezing level minus ground height |

### UK Met Office Global 10 km — LOCAL at Toowoomba

Distance 6.1 km; model terrain 598 m; run Sun 27 Dec 2026 04:00 AEST; valid Mon 28 Dec 2026 19:00 AEST; lead 39 h; selection evidence.

| Parameter | Value | Status | Layer | Method |
| --- | --- | --- | --- | --- |
| CAPE | 2400 J/kg | direct | provider CAPE; parcel type not stated by the provider (surface-based or most-unstable) | — |
| CIN | -93 J/kg | direct | provider CIN; sign as supplied by the provider | signed as supplied by the provider; cap strength uses the magnitude |
| 2 m temperature | 24.1 °C | direct | model, 2 m above ground | — |
| 2 m dew point | 20.7 °C | direct | model, 2 m above ground | — |
| Precipitable water | not available | unavailable | whole atmospheric column; column moisture, not rainfall | — |
| 700–500 hPa lapse rate | 5.96 °C/km | calculated | between the 700 and 500 hPa levels | (T700 − T500) ÷ (Z500 − Z700) |
| Deep-layer shear (0–6 km) | 37.1 km/h (20 kt) | calculated | 10 m wind vs wind at 6 km above ground | 10 m wind vs wind interpolated to 6 km above ground between bracketing pressure levels (geopotential height); coarse vertical resolution |
| 10 m–850 hPa bulk vector shear | 7.2 km/h (3.9 kt) | approximate | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear; layer about 1 km deep | 10 m to 850 hPa vector difference over 1 km above ground |
| Freezing level | 4039 m | calculated | height of 0 °C above ground | 0 °C height interpolated between 850–500 hPa, minus ground height |

Distances are from the place centre in the Worker's geography to each model grid point (great-circle, one decimal). Elevations are the provider's terrain height at the grid point. Lead time = valid time − model initialisation, in hours. Deep-layer shear (0–6 km) and 10 m–850 hPa bulk vector shear are different quantities; 10 m–850 hPa shear is never 0–1 km shear.

## Evidence

Local models only (regional evidence is in the Deep and Severe profiles). Supporting and limiting items compare values with the class definitions the app's Worker publishes (thresholds); they restate the app's own classes and are not new thresholds, probabilities or hazard predictions.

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

### Limiting evidence

- 700–500 hPa lapse rate 6.03 °C/km — NOAA GFS (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700 hPa wind 13.4 km/h — NOAA GFS (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- 700–500 hPa lapse rate 5.96 °C/km — UK Met Office Global 10 km (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700 hPa wind 11.8 km/h — UK Met Office Global 10 km (local, Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.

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
- Missing information is not evidence for or against any weather event.

### Data limitations

- Model values are each model's most supportive hour and point within the sampled area, not one common hour at the place.
- Approximate values (as labelled by the source): 10 m–500 hPa wind difference, 10 m–850 hPa bulk vector shear, Cloud base estimate, Mean wind 850–300 hPa.
- 10 m–850 hPa bulk vector shear spans a variable height above ground and is not 0–1 km shear.
- The 10 m–500 hPa wind difference is not 0–6 km shear.
- CAPE parcel type is not stated by the provider (surface-based or most-unstable).

## Forecasts (attributed separately)

Bureau of Meteorology (official forecast): Toowoomba, issued 2026-12-27T11:18:37+10:00; status ok.

| Date | Précis | Rain chance % | Min °C | Max °C | Storms mentioned |
| --- | --- | --- | --- | --- | --- |
| 2026-12-27 | Sunny. | 5 | — | 30 | no |
| 2026-12-28 | Possible storm. | 20 | 19 | 31 | yes |

SEQ Weather app model guidance (not an official forecast). What could happen (app): A few storm ingredients are present, but storms may not form.

The official BOM forecast and the app's model guidance are attributed separately and are not merged.

## Research extension

research-0: reserved, not included. Reserved for future research findings after explicit scientific approval. Empty in this production export.

Attribution: Model data © Open-Meteo.com (CC BY 4.0) from ECMWF, NOAA and DWD. Observations, forecasts and warnings © Bureau of Meteorology. Radar frames: RainViewer.
