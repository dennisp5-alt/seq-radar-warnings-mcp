# Severe Weather Investigation: Toowoomba

This report is an evidence snapshot assembled from data the SEQ Weather app had already retrieved. It is not a forecast, a warning or a probability, and it does not replace official Bureau of Meteorology warnings, which always take precedence. App classes are the app's own experimental categories, not universal meteorological boundaries. Missing information is not evidence for or against any weather event.

| Snapshot |  |
| --- | --- |
| Place | Toowoomba (Darling Downs; curated area, id toowoomba) |
| Profile | severe (schema inv-1) |
| Snapshot reference time | Sat 26 Dec 2026 10:30 AEST (2026-12-26T00:30:00Z) |
| Export time (UTC) | 2026-12-27T04:11:00Z |
| App version | 0.9.4-test |
| Engine | SEQ Weather Investigation Export Engine 1.0.0 |
| Worker method versions | none stated |
| Evidence hash (SHA-256) | f2246a058ed453004bbe559cc8b7e05a5f3e4bdff5d1305cb466dafddca216aa |

## Data sources and freshness

INCOMPLETE CACHE. Incomplete cache: not cached: Official BOM warnings, Station observations (BOM).

| Feed | Retrieved (AEST) | Age (min) | Freshness | Saved copy | Note |
| --- | --- | --- | --- | --- | --- |
| Official BOM warnings | — | — | not cached | no | — |
| Station observations (BOM) | — | — | not cached | no | — |
| Severe weather ingredients (app assessment) | Sat 26 Dec 2026 10:26 AEST | 4 | fresh (rule: the app shows a saved copy for at most 180 minutes) | no | — |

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

## Severe weather structure

### 1. Potential storm initiation

- CAPE 750 J/kg — ECMWF IFS 0.25° (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (250) for instability.
- CAPE 1020 J/kg — NOAA GFS (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'elevated' class (1000) for instability.
- CAPE 470 J/kg — DWD ICON Global (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (250) for instability.
- CAPE 830 J/kg — UK Met Office Global 10 km (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (250) for instability.
- CAPE 1160 J/kg — NOAA GFS (regional: Gatton, 27.1 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'elevated' class (1000) for instability.
- CAPE 670 J/kg — UK Met Office Global 10 km (regional: Ipswich, 76.1 km away, valid Mon 28 Dec 2026 06:00 AEST): at or above the app's 'some' class (250) for instability.
- CAPE 1160 J/kg — ECMWF IFS 0.25° (regional: Ipswich, 78.8 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'elevated' class (1000) for instability.
- CAPE 900 J/kg — DWD ICON Global (regional: Ipswich, 79.5 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (250) for instability.
- CAPE parcel type is not stated by the provider (surface-based or most-unstable).
- Observation: Observation time unknown: treated as current conditions only.

### 2. Potential organisation if storms form

- Deep-layer shear (0–6 km) 48.7 km/h — ECMWF IFS 0.25° (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Deep-layer shear (0–6 km) 50.9 km/h — NOAA GFS (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Deep-layer shear (0–6 km) 48.4 km/h — DWD ICON Global (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Deep-layer shear (0–6 km) 33.8 km/h — UK Met Office Global 10 km (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 37) for organisation if storms form; the app counts no support from it.
- Deep-layer shear (0–6 km) 38.9 km/h — NOAA GFS (regional: Gatton, 27.1 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Deep-layer shear (0–6 km) 37.2 km/h — UK Met Office Global 10 km (regional: Ipswich, 76.1 km away, valid Mon 28 Dec 2026 06:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Deep-layer shear (0–6 km) 48.4 km/h — ECMWF IFS 0.25° (regional: Ipswich, 78.8 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Deep-layer shear (0–6 km) 38.6 km/h — DWD ICON Global (regional: Ipswich, 79.5 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- 10 m–850 hPa bulk vector shear spans a variable height above ground and is not 0–1 km shear.
- Organisation applies only if storms form; it says nothing about whether they form.

### 3. Available hazard-relevant ingredients

Hail:

- Freezing level 4165 m — ECMWF IFS 0.25° (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's favourable level (4300 m).
- Freezing level 4062 m — NOAA GFS (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's favourable level (4300 m).
- Freezing level 3952 m — DWD ICON Global (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's favourable level (4300 m).
- Freezing level 3999 m — UK Met Office Global 10 km (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's favourable level (4300 m).
- 700–500 hPa lapse rate 5.43 °C/km — ECMWF IFS 0.25° (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700–500 hPa lapse rate 6.36 °C/km — NOAA GFS (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700–500 hPa lapse rate 5.71 °C/km — DWD ICON Global (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700–500 hPa lapse rate 4.89 °C/km — UK Met Office Global 10 km (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700–500 hPa lapse rate 6.22 °C/km — NOAA GFS (regional: Gatton, 27.1 km away, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Freezing level 4580 m — NOAA GFS (regional: Gatton, 27.1 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's favourable level (4300 m) for hail reaching the ground.
- 700–500 hPa lapse rate 5.25 °C/km — UK Met Office Global 10 km (regional: Ipswich, 76.1 km away, valid Mon 28 Dec 2026 06:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Freezing level 4765 m — UK Met Office Global 10 km (regional: Ipswich, 76.1 km away, valid Mon 28 Dec 2026 06:00 AEST): at or above the app's favourable level (4300 m) for hail reaching the ground.
- 700–500 hPa lapse rate 5.65 °C/km — ECMWF IFS 0.25° (regional: Ipswich, 78.8 km away, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Freezing level 4766 m — ECMWF IFS 0.25° (regional: Ipswich, 78.8 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's favourable level (4300 m) for hail reaching the ground.
- 700–500 hPa lapse rate 5.77 °C/km — DWD ICON Global (regional: Ipswich, 79.5 km away, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Freezing level 4631 m — DWD ICON Global (regional: Ipswich, 79.5 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's favourable level (4300 m) for hail reaching the ground.
- Hail-growth-zone parameters: not supplied by the operational feeds in this snapshot.

Heavy rain:

- Precipitable water 32.1 mm — ECMWF IFS 0.25° (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (30) for heavy rain.
- Precipitable water 37.4 mm — NOAA GFS (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (30) for heavy rain.
- Precipitable water 40.4 mm — NOAA GFS (regional: Gatton, 27.1 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'elevated' class (40) for heavy rain.
- Precipitable water 41.4 mm — ECMWF IFS 0.25° (regional: Ipswich, 78.8 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'elevated' class (40) for heavy rain.

Wind:

- No wind-related values.

Ingredients only; not hazard predictions. Official warnings take precedence.

### 4. Factors potentially limiting development

- 700–500 hPa lapse rate 5.43 °C/km — ECMWF IFS 0.25° (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700–500 hPa lapse rate 6.36 °C/km — NOAA GFS (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700–500 hPa lapse rate 5.71 °C/km — DWD ICON Global (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Deep-layer shear (0–6 km) 33.8 km/h — UK Met Office Global 10 km (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 37) for organisation if storms form; the app counts no support from it.
- 700–500 hPa lapse rate 4.89 °C/km — UK Met Office Global 10 km (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700–500 hPa lapse rate 6.22 °C/km — NOAA GFS (regional: Gatton, 27.1 km away, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Freezing level 4580 m — NOAA GFS (regional: Gatton, 27.1 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's favourable level (4300 m) for hail reaching the ground.
- 700–500 hPa lapse rate 5.25 °C/km — UK Met Office Global 10 km (regional: Ipswich, 76.1 km away, valid Mon 28 Dec 2026 06:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Freezing level 4765 m — UK Met Office Global 10 km (regional: Ipswich, 76.1 km away, valid Mon 28 Dec 2026 06:00 AEST): at or above the app's favourable level (4300 m) for hail reaching the ground.
- 700–500 hPa lapse rate 5.65 °C/km — ECMWF IFS 0.25° (regional: Ipswich, 78.8 km away, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Freezing level 4766 m — ECMWF IFS 0.25° (regional: Ipswich, 78.8 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's favourable level (4300 m) for hail reaching the ground.
- 700–500 hPa lapse rate 5.77 °C/km — DWD ICON Global (regional: Ipswich, 79.5 km away, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Freezing level 4631 m — DWD ICON Global (regional: Ipswich, 79.5 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's favourable level (4300 m) for hail reaching the ground.

### 5. Unresolved uncertainty

- Local models valid at the same time fall in different app classes for CAPE: ECMWF IFS 0.25° 750 (some); NOAA GFS 1020 (elevated); DWD ICON Global 470 (some); UK Met Office Global 10 km 830 (some).
- Local models valid at the same time fall in different app classes for Deep-layer shear (0–6 km): ECMWF IFS 0.25° 48.7 (some); NOAA GFS 50.9 (some); DWD ICON Global 48.4 (some); UK Met Office Global 10 km 33.8 (below 'some').
- Official BOM warnings: not in the app's cache.
- Station observations (BOM): not in the app's cache.
- ECMWF IFS 0.25° (local): unavailable — CIN.
- DWD ICON Global (local): unavailable — CIN, Precipitable water.
- UK Met Office Global 10 km (local): unavailable — Precipitable water.
- Hail-growth-zone parameters: not supplied by the operational feeds in this snapshot.
- Missing information is not evidence for or against any weather event.
- Approximate values (as labelled by the source): 10 m–850 hPa bulk vector shear.

## Model evidence (per model)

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

### NOAA GFS — REGIONAL at Gatton

Distance 27.1 km; model terrain 110 m; run Fri 25 Dec 2026 22:00 AEST; valid Mon 28 Dec 2026 09:00 AEST; lead 59 h; selection evidence.

| Parameter | Value | Status | Layer | Method |
| --- | --- | --- | --- | --- |
| CAPE | 1160 J/kg | direct | provider CAPE; parcel type not stated by the provider (surface-based or most-unstable) | — |
| CIN | 12 J/kg | direct | provider CIN; sign as supplied by the provider | — |
| 2 m temperature | 28.5 °C | direct | model, 2 m above ground | — |
| 2 m dew point | 22 °C | direct | model, 2 m above ground | — |
| Precipitable water | 40.4 mm | direct | whole atmospheric column; column moisture, not rainfall | — |
| 700–500 hPa lapse rate | 6.22 °C/km | calculated | between the 700 and 500 hPa levels | — |
| Deep-layer shear (0–6 km) | 38.9 km/h (21 kt) | calculated | 10 m wind vs wind at 6 km above ground | — |
| 10 m–850 hPa bulk vector shear | 7.7 km/h (4.2 kt) | approximate | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear | — |
| Freezing level | 4580 m | direct | height of 0 °C above ground | — |

### UK Met Office Global 10 km — REGIONAL at Ipswich

Distance 76.1 km; model terrain 39 m; run Fri 25 Dec 2026 22:00 AEST; valid Mon 28 Dec 2026 06:00 AEST; lead 56 h; selection evidence.

| Parameter | Value | Status | Layer | Method |
| --- | --- | --- | --- | --- |
| CAPE | 670 J/kg | direct | provider CAPE; parcel type not stated by the provider (surface-based or most-unstable) | — |
| CIN | 0 J/kg | direct | provider CIN; sign as supplied by the provider | — |
| 2 m temperature | 23.5 °C | direct | model, 2 m above ground | — |
| 2 m dew point | 21.6 °C | direct | model, 2 m above ground | — |
| Precipitable water | not available | unavailable | whole atmospheric column; column moisture, not rainfall | — |
| 700–500 hPa lapse rate | 5.25 °C/km | calculated | between the 700 and 500 hPa levels | — |
| Deep-layer shear (0–6 km) | 37.2 km/h (20.1 kt) | calculated | 10 m wind vs wind at 6 km above ground | — |
| 10 m–850 hPa bulk vector shear | 13.9 km/h (7.5 kt) | approximate | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear | — |
| Freezing level | 4765 m | calculated | height of 0 °C above ground | — |

### ECMWF IFS 0.25° — REGIONAL at Ipswich

Distance 78.8 km; model terrain 39 m; run Fri 25 Dec 2026 22:00 AEST; valid Mon 28 Dec 2026 09:00 AEST; lead 59 h; selection evidence.

| Parameter | Value | Status | Layer | Method |
| --- | --- | --- | --- | --- |
| CAPE | 1160 J/kg | direct | provider CAPE; parcel type not stated by the provider (surface-based or most-unstable) | — |
| CIN | not available | unavailable | provider CIN; sign as supplied by the provider | — |
| 2 m temperature | 28.1 °C | direct | model, 2 m above ground | — |
| 2 m dew point | 23.2 °C | direct | model, 2 m above ground | — |
| Precipitable water | 41.4 mm | direct | whole atmospheric column; column moisture, not rainfall | — |
| 700–500 hPa lapse rate | 5.65 °C/km | calculated | between the 700 and 500 hPa levels | — |
| Deep-layer shear (0–6 km) | 48.4 km/h (26.1 kt) | calculated | 10 m wind vs wind at 6 km above ground | — |
| 10 m–850 hPa bulk vector shear | 8.8 km/h (4.8 kt) | approximate | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear | — |
| Freezing level | 4766 m | calculated | height of 0 °C above ground | — |

### DWD ICON Global — REGIONAL at Ipswich

Distance 79.5 km; model terrain 39 m; run Sat 26 Dec 2026 04:00 AEST; valid Mon 28 Dec 2026 09:00 AEST; lead 53 h; selection evidence.

| Parameter | Value | Status | Layer | Method |
| --- | --- | --- | --- | --- |
| CAPE | 900 J/kg | direct | provider CAPE; parcel type not stated by the provider (surface-based or most-unstable) | — |
| CIN | not available | unavailable | provider CIN; sign as supplied by the provider | — |
| 2 m temperature | 28.7 °C | direct | model, 2 m above ground | — |
| 2 m dew point | 23.4 °C | direct | model, 2 m above ground | — |
| Precipitable water | not available | unavailable | whole atmospheric column; column moisture, not rainfall | — |
| 700–500 hPa lapse rate | 5.77 °C/km | calculated | between the 700 and 500 hPa levels | — |
| Deep-layer shear (0–6 km) | 38.6 km/h (20.8 kt) | calculated | 10 m wind vs wind at 6 km above ground | — |
| 10 m–850 hPa bulk vector shear | 7.9 km/h (4.3 kt) | approximate | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear | — |
| Freezing level | 4631 m | direct | height of 0 °C above ground | — |

Distances are from the place centre in the Worker's geography to each model grid point (great-circle, one decimal). Elevations are the provider's terrain height at the grid point. Lead time = valid time − model initialisation, in hours. Deep-layer shear (0–6 km) and 10 m–850 hPa bulk vector shear are different quantities; 10 m–850 hPa shear is never 0–1 km shear.

## Local model spread

Range across local models valid at the same time. A spread is not a probability, and regional models are excluded.

| Parameter | Models | Min | Max | Range | Unit |
| --- | --- | --- | --- | --- | --- |
| CAPE | 4 | 470 | 1020 | 550 | J/kg |
| CIN | 2 | 0 | 30 | 30 | J/kg |
| 2 m temperature | 4 | 24.5 | 26 | 1.5 | °C |
| 2 m dew point | 4 | 17.4 | 20 | 2.6 | °C |
| Precipitable water | 2 | 32.1 | 37.4 | 5.3 | mm |
| 700–500 hPa lapse rate | 4 | 4.89 | 6.36 | 1.47 | °C/km |
| Deep-layer shear (0–6 km) | 4 | 33.8 | 50.9 | 17.1 | km/h |
| 10 m–850 hPa bulk vector shear | 4 | 5.7 | 9.8 | 4.1 | km/h |
| Freezing level | 4 | 3952 | 4165 | 213 | m |

## Forecast time blocks (app)

Most important period (app): Mon morning (6 am–midday). —

| Block | Horizon | App classes |
| --- | --- | --- |

## Wind gust parameters

Observed gust: — km/h at —. Measured at the place's station; current conditions.

Model environmental gusts are grid-cell values for the forecast window, not storm gust forecasts.

## Evidence

Local and regional evidence; each item states its role. Supporting and limiting items compare values with the class definitions the app's Worker publishes (thresholds); they restate the app's own classes and are not new thresholds, probabilities or hazard predictions.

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
- CAPE 1160 J/kg — NOAA GFS (regional: Gatton, 27.1 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'elevated' class (1000) for instability.
- Deep-layer shear (0–6 km) 38.9 km/h — NOAA GFS (regional: Gatton, 27.1 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Precipitable water 40.4 mm — NOAA GFS (regional: Gatton, 27.1 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'elevated' class (40) for heavy rain.
- CAPE 670 J/kg — UK Met Office Global 10 km (regional: Ipswich, 76.1 km away, valid Mon 28 Dec 2026 06:00 AEST): at or above the app's 'some' class (250) for instability.
- Deep-layer shear (0–6 km) 37.2 km/h — UK Met Office Global 10 km (regional: Ipswich, 76.1 km away, valid Mon 28 Dec 2026 06:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- CAPE 1160 J/kg — ECMWF IFS 0.25° (regional: Ipswich, 78.8 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'elevated' class (1000) for instability.
- Deep-layer shear (0–6 km) 48.4 km/h — ECMWF IFS 0.25° (regional: Ipswich, 78.8 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Precipitable water 41.4 mm — ECMWF IFS 0.25° (regional: Ipswich, 78.8 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'elevated' class (40) for heavy rain.
- CAPE 900 J/kg — DWD ICON Global (regional: Ipswich, 79.5 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (250) for instability.
- Deep-layer shear (0–6 km) 38.6 km/h — DWD ICON Global (regional: Ipswich, 79.5 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.

### Limiting evidence

- 700–500 hPa lapse rate 5.43 °C/km — ECMWF IFS 0.25° (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700–500 hPa lapse rate 6.36 °C/km — NOAA GFS (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700–500 hPa lapse rate 5.71 °C/km — DWD ICON Global (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Deep-layer shear (0–6 km) 33.8 km/h — UK Met Office Global 10 km (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 37) for organisation if storms form; the app counts no support from it.
- 700–500 hPa lapse rate 4.89 °C/km — UK Met Office Global 10 km (local, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700–500 hPa lapse rate 6.22 °C/km — NOAA GFS (regional: Gatton, 27.1 km away, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Freezing level 4580 m — NOAA GFS (regional: Gatton, 27.1 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's favourable level (4300 m) for hail reaching the ground.
- 700–500 hPa lapse rate 5.25 °C/km — UK Met Office Global 10 km (regional: Ipswich, 76.1 km away, valid Mon 28 Dec 2026 06:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Freezing level 4765 m — UK Met Office Global 10 km (regional: Ipswich, 76.1 km away, valid Mon 28 Dec 2026 06:00 AEST): at or above the app's favourable level (4300 m) for hail reaching the ground.
- 700–500 hPa lapse rate 5.65 °C/km — ECMWF IFS 0.25° (regional: Ipswich, 78.8 km away, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Freezing level 4766 m — ECMWF IFS 0.25° (regional: Ipswich, 78.8 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's favourable level (4300 m) for hail reaching the ground.
- 700–500 hPa lapse rate 5.77 °C/km — DWD ICON Global (regional: Ipswich, 79.5 km away, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Freezing level 4631 m — DWD ICON Global (regional: Ipswich, 79.5 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's favourable level (4300 m) for hail reaching the ground.

### Conflicting evidence

- Local models valid at the same time fall in different app classes for CAPE: ECMWF IFS 0.25° 750 (some); NOAA GFS 1020 (elevated); DWD ICON Global 470 (some); UK Met Office Global 10 km 830 (some).
- Local models valid at the same time fall in different app classes for Deep-layer shear (0–6 km): ECMWF IFS 0.25° 48.7 (some); NOAA GFS 50.9 (some); DWD ICON Global 48.4 (some); UK Met Office Global 10 km 33.8 (below 'some').

### Missing evidence

- Official BOM warnings: not in the app's cache.
- Station observations (BOM): not in the app's cache.
- ECMWF IFS 0.25° (local): unavailable — CIN.
- DWD ICON Global (local): unavailable — CIN, Precipitable water.
- UK Met Office Global 10 km (local): unavailable — Precipitable water.
- Hail-growth-zone parameters: not supplied by the operational feeds in this snapshot.
- Missing information is not evidence for or against any weather event.

### Data limitations

- Approximate values (as labelled by the source): 10 m–850 hPa bulk vector shear.
- 10 m–850 hPa bulk vector shear spans a variable height above ground and is not 0–1 km shear.
- CAPE parcel type is not stated by the provider (surface-based or most-unstable).

## Research extension

research-0: reserved, not included. Reserved for future research findings after explicit scientific approval. Empty in this production export.

Attribution: Observations, forecasts and warnings © Bureau of Meteorology. Model data © Open-Meteo.com (CC BY 4.0).
