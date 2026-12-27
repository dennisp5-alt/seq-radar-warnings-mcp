# Standard Investigation: Toowoomba

This report is an evidence snapshot assembled from data the SEQ Weather app had already retrieved. It is not a forecast, a warning or a probability, and it does not replace official Bureau of Meteorology warnings, which always take precedence. App classes are the app's own experimental categories, not universal meteorological boundaries. Missing information is not evidence for or against any weather event.

| Snapshot |  |
| --- | --- |
| Place | Toowoomba (Darling Downs; curated area, id toowoomba) |
| Profile | standard (schema inv-1) |
| Snapshot reference time | Sat 26 Dec 2026 10:30 AEST (2026-12-26T00:30:00Z) |
| Export time (UTC) | 2026-12-27T04:11:00Z |
| App version | 0.9.4-test |
| Engine | SEQ Weather Investigation Export Engine 1.0.0 |
| Worker method versions | none stated |
| Evidence hash (SHA-256) | f2246a058ed453004bbe559cc8b7e05a5f3e4bdff5d1305cb466dafddca216aa |

## Data sources and freshness

INCOMPLETE CACHE. Incomplete cache: not cached: Official BOM warnings, Station observations (BOM), Official BOM forecast.

| Feed | Retrieved (AEST) | Age (min) | Freshness | Saved copy | Note |
| --- | --- | --- | --- | --- | --- |
| Official BOM warnings | — | — | not cached | no | — |
| Station observations (BOM) | — | — | not cached | no | — |
| Severe weather ingredients (app assessment) | Sat 26 Dec 2026 10:26 AEST | 4 | fresh (rule: the app shows a saved copy for at most 180 minutes) | no | — |
| Official BOM forecast | — | — | not cached | no | — |

## Official BOM warnings

No active BOM warning matched this area in the feed. Source: Bureau of Meteorology (official); feed checked 2026-12-26T00:25:57.980Z.

Other Queensland warnings not matched to this place: 0.

Official warnings are reproduced from the BOM feed and are separate from the app's own classes. Official page: https://www.bom.gov.au/qld/warnings/

## Current observations

Current conditions. Not conditions at a forecast valid time unless the timing rule below allows a comparison.

No cached station observation.

Timing rule: Compared with model values only within 3 h of a local model valid time and with a station within 25 km. Observation time unknown: treated as current conditions only.

## App assessment (internally generated; not an official warning)

SEQ Weather app (experimental, internally generated; not an official warning). Method —, checked 2026-12-26T00:25:57.925Z, window — to — AEST.

| Hazard | App class | By model | Models agreeing |
| --- | --- | --- | --- |

App confidence label: — (). Classes and the confidence label are supplied by the app's Worker exactly as shown in the app. They are not probabilities and are not calibrated.

## Principal model ingredients

Selection: local_evidence: every model at the place itself at one common valid hour (Worker selection: Hour in the key period (Mon morning (6 am–midday)) with output from the most models at this place; ties go to the strongest mean support.). 4 local models at Toowoomba, all valid Mon 28 Dec 2026 09:00 AEST: directly comparable.

### ECMWF IFS 0.25° — LOCAL at Toowoomba

Distance 8.1 km; model terrain 598 m; run Fri 25 Dec 2026 22:00 AEST; valid Mon 28 Dec 2026 09:00 AEST; lead 59 h; selection local_evidence.

| Parameter | Value | Status | Layer | Method |
| --- | --- | --- | --- | --- |
| CAPE | 750 J/kg | direct | provider CAPE; parcel type not stated by the provider (surface-based or most-unstable) | — |
| CIN | not available | unavailable | provider CIN; sign as supplied by the provider | — |
| 2 m temperature | 24.5 °C | direct | model, 2 m above ground | — |
| 2 m dew point | 19.7 °C | direct | model, 2 m above ground | — |
| Precipitable water | 32.1 mm | direct | whole atmospheric column; column moisture, not rainfall | — |
| 700–500 hPa lapse rate | 5.43 °C/km | calculated | between the 700 and 500 hPa levels | — |
| Deep-layer shear (0–6 km) | 48.7 km/h (26.3 kt) | calculated | 10 m wind vs wind at 6 km above ground | — |
| 10 m–850 hPa bulk vector shear | 9.8 km/h (5.3 kt) | approximate | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear | — |
| Freezing level | 4165 m | calculated | height of 0 °C above ground | — |

### NOAA GFS — LOCAL at Toowoomba

Distance 4.9 km; model terrain 598 m; run Fri 25 Dec 2026 22:00 AEST; valid Mon 28 Dec 2026 09:00 AEST; lead 59 h; selection local_evidence.

| Parameter | Value | Status | Layer | Method |
| --- | --- | --- | --- | --- |
| CAPE | 1020 J/kg | direct | provider CAPE; parcel type not stated by the provider (surface-based or most-unstable) | — |
| CIN | 30 J/kg | direct | provider CIN; sign as supplied by the provider | — |
| 2 m temperature | 26 °C | direct | model, 2 m above ground | — |
| 2 m dew point | 19.6 °C | direct | model, 2 m above ground | — |
| Precipitable water | 37.4 mm | direct | whole atmospheric column; column moisture, not rainfall | — |
| 700–500 hPa lapse rate | 6.36 °C/km | calculated | between the 700 and 500 hPa levels | — |
| Deep-layer shear (0–6 km) | 50.9 km/h (27.5 kt) | calculated | 10 m wind vs wind at 6 km above ground | — |
| 10 m–850 hPa bulk vector shear | 5.7 km/h (3.1 kt) | approximate | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear | — |
| Freezing level | 4062 m | direct | height of 0 °C above ground | — |

### DWD ICON Global — LOCAL at Toowoomba

Distance 4.1 km; model terrain 598 m; run Sat 26 Dec 2026 04:00 AEST; valid Mon 28 Dec 2026 09:00 AEST; lead 53 h; selection local_evidence.

| Parameter | Value | Status | Layer | Method |
| --- | --- | --- | --- | --- |
| CAPE | 470 J/kg | direct | provider CAPE; parcel type not stated by the provider (surface-based or most-unstable) | — |
| CIN | not available | unavailable | provider CIN; sign as supplied by the provider | — |
| 2 m temperature | 24.9 °C | direct | model, 2 m above ground | — |
| 2 m dew point | 20 °C | direct | model, 2 m above ground | — |
| Precipitable water | not available | unavailable | whole atmospheric column; column moisture, not rainfall | — |
| 700–500 hPa lapse rate | 5.71 °C/km | calculated | between the 700 and 500 hPa levels | — |
| Deep-layer shear (0–6 km) | 48.4 km/h (26.1 kt) | calculated | 10 m wind vs wind at 6 km above ground | — |
| 10 m–850 hPa bulk vector shear | 8.6 km/h (4.6 kt) | approximate | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear | — |
| Freezing level | 3952 m | direct | height of 0 °C above ground | — |

### UK Met Office Global 10 km — LOCAL at Toowoomba

Distance 6.1 km; model terrain 598 m; run Fri 25 Dec 2026 22:00 AEST; valid Mon 28 Dec 2026 09:00 AEST; lead 59 h; selection local_evidence.

| Parameter | Value | Status | Layer | Method |
| --- | --- | --- | --- | --- |
| CAPE | 830 J/kg | direct | provider CAPE; parcel type not stated by the provider (surface-based or most-unstable) | — |
| CIN | 0 J/kg | direct | provider CIN; sign as supplied by the provider | — |
| 2 m temperature | 24.7 °C | direct | model, 2 m above ground | — |
| 2 m dew point | 17.4 °C | direct | model, 2 m above ground | — |
| Precipitable water | not available | unavailable | whole atmospheric column; column moisture, not rainfall | — |
| 700–500 hPa lapse rate | 4.89 °C/km | calculated | between the 700 and 500 hPa levels | — |
| Deep-layer shear (0–6 km) | 33.8 km/h (18.3 kt) | calculated | 10 m wind vs wind at 6 km above ground | — |
| 10 m–850 hPa bulk vector shear | 8.1 km/h (4.4 kt) | approximate | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear | — |
| Freezing level | 3999 m | calculated | height of 0 °C above ground | — |

Distances are from the place centre in the Worker's geography to each model grid point (great-circle, one decimal). Elevations are the provider's terrain height at the grid point. Lead time = valid time − model initialisation, in hours. Deep-layer shear (0–6 km) and 10 m–850 hPa bulk vector shear are different quantities; 10 m–850 hPa shear is never 0–1 km shear.

## Evidence

Local models only (regional evidence is in the Deep and Severe profiles). Supporting and limiting items compare values with the class definitions the app's Worker publishes (thresholds); they restate the app's own classes and are not new thresholds, probabilities or hazard predictions.

### Supporting evidence

- CAPE 750 J/kg — ECMWF IFS 0.25° (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (250) for instability.
- Deep-layer shear (0–6 km) 48.7 km/h — ECMWF IFS 0.25° (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Precipitable water 32.1 mm — ECMWF IFS 0.25° (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (30) for heavy rain.
- Freezing level 4165 m — ECMWF IFS 0.25° (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's favourable level (4300 m).
- CAPE 1020 J/kg — NOAA GFS (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'elevated' class (1000) for instability.
- Deep-layer shear (0–6 km) 50.9 km/h — NOAA GFS (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Precipitable water 37.4 mm — NOAA GFS (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (30) for heavy rain.
- Freezing level 4062 m — NOAA GFS (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's favourable level (4300 m).
- CAPE 470 J/kg — DWD ICON Global (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (250) for instability.
- Deep-layer shear (0–6 km) 48.4 km/h — DWD ICON Global (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Freezing level 3952 m — DWD ICON Global (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's favourable level (4300 m).
- CAPE 830 J/kg — UK Met Office Global 10 km (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (250) for instability.
- Freezing level 3999 m — UK Met Office Global 10 km (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's favourable level (4300 m).

### Limiting evidence

- 700–500 hPa lapse rate 5.43 °C/km — ECMWF IFS 0.25° (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700–500 hPa lapse rate 6.36 °C/km — NOAA GFS (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700–500 hPa lapse rate 5.71 °C/km — DWD ICON Global (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Deep-layer shear (0–6 km) 33.8 km/h — UK Met Office Global 10 km (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 37) for organisation if storms form; the app counts no support from it.
- 700–500 hPa lapse rate 4.89 °C/km — UK Met Office Global 10 km (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.

### Conflicting evidence

- Local models valid at the same time fall in different app classes for CAPE: ECMWF IFS 0.25° 750 (some); NOAA GFS 1020 (elevated); DWD ICON Global 470 (some); UK Met Office Global 10 km 830 (some).
- Local models valid at the same time fall in different app classes for Deep-layer shear (0–6 km): ECMWF IFS 0.25° 48.7 (some); NOAA GFS 50.9 (some); DWD ICON Global 48.4 (some); UK Met Office Global 10 km 33.8 (below 'some').

### Missing evidence

- Official BOM warnings: not in the app's cache.
- Station observations (BOM): not in the app's cache.
- Official BOM forecast: not in the app's cache.
- ECMWF IFS 0.25° (local): unavailable — CIN.
- DWD ICON Global (local): unavailable — CIN, Precipitable water.
- UK Met Office Global 10 km (local): unavailable — Precipitable water.
- Missing information is not evidence for or against any weather event.

### Data limitations

- Approximate values (as labelled by the source): 10 m–850 hPa bulk vector shear.
- 10 m–850 hPa bulk vector shear spans a variable height above ground and is not 0–1 km shear.
- CAPE parcel type is not stated by the provider (surface-based or most-unstable).

## Forecasts (attributed separately)

Bureau of Meteorology (official forecast): —, issued —; status not cached.

SEQ Weather app model guidance (not an official forecast).

The official BOM forecast and the app's model guidance are attributed separately and are not merged.

## Research extension

research-0: reserved, not included. Reserved for future research findings after explicit scientific approval. Empty in this production export.

Attribution: Observations, forecasts and warnings © Bureau of Meteorology. Model data © Open-Meteo.com (CC BY 4.0).
