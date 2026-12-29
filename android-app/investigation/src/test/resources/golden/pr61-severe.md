# Severe Weather Investigation: Toowoomba

This report is an evidence snapshot assembled from data the SEQ Weather app had already retrieved. It is not a forecast, a warning or a probability, and it does not replace official warnings from the Bureau of Meteorology or Queensland Government, which always take precedence. App classes are the app's own experimental categories, not universal meteorological boundaries. Missing information is not evidence for or against any weather event.

| Snapshot |  |
| --- | --- |
| Place | Toowoomba (Darling Downs; curated area, id toowoomba) |
| Place centre | -27.56, 151.95 (rounded to 0.01°; orientation only) |
| Profile | severe (schema inv-8) |
| Export option | Full evidence: Every hourly table and all provenance. The Compact investigation export is a summary of this same evidence (same evidence hash). |
| Snapshot reference time | Sat 26 Dec 2026 10:30 AEST (2026-12-26T00:30:00Z) |
| Export time (UTC) | 2026-12-27T04:11:00Z |
| App version | 0.9.4-test |
| Engine | SEQ Weather Investigation Export Engine 1.6.0-draft |
| Worker method versions | none stated |
| Evidence hash (SHA-256) | 42104a9f782cece269ade82ef49cf693216e188a250990476f7340d448a000ca |

## Data sources, freshness and completeness

Report validation: passed (24 consistency rules checked before rendering).

INCOMPLETE CACHE: not cached: Official warnings (BOM and Queensland Government), Station observations (BOM). Freshness: fresh under the app's rules: Severe weather ingredients (app assessment). Evidence: official warning feed read no; station observation for the place no; model evidence yes; local common-hour model evidence (Worker local_evidence) yes; model values at the place itself (local or most-supportive pick) yes; nearest-grid-point hourly series (Worker local_series) no.

Not complete (required feeds missing or unreadable). 'Complete' would require every required feed to be cached, readable and not stale under an app rule. Sections that depend on a missing feed say so.

- Feeds retrieved: not every required feed is cached and readable.
- Data age: Retrieval age (when the app fetched a feed), observation age (when the station measured), model initialisation age (when the model run started) and forecast validity are different. A recent retrieval does not make the observation or the model run recent. Observation age: — min; model initialisation: not in this snapshot.
- Scientific parameters: Not assessable: no model field coverage in this snapshot.

| Evidence | Status | Detail |
| --- | --- | --- |
| A. Local severe-assessment profile | present | 4 models at Toowoomba at one common hour (Worker local_evidence). |
| B. Nearest-grid-point hourly atmospheric series | not in this feed | The severe feed has no local hourly series (Worker local_series not deployed). |
| C. Regional selected severe-weather evidence | present | 4 regional most-supportive pick(s) at other sampled points; they describe those points, never local agreement. |
| D. Representative station observations | not cached | No place station reading; regional station readings in 'observations.regional_stations'. |
| E. Regional and local daily model forecasts | not cached | The app's daily model guidance for Toowoomba (grid-cell values for the place, not storm forecasts); attributed in 'forecasts.app_guidance' in the Deep profile. |

Coordinates: only for curated areas, rounded to 0.01° (see 'coordinates'); never for towns or custom locations. Distances from the place, model identity, run, valid and lead times, selection method, missing fields and per-value provenance are kept.

| Feed | Availability | Retrieved (AEST) | Age (min) | Freshness | Saved copy | Note |
| --- | --- | --- | --- | --- | --- | --- |
| Official warnings (BOM and Queensland Government) | not cached | — | — | not assessed | no | — |
| Station observations (BOM) | not cached | — | — | not assessed | no | — |
| Severe weather ingredients (app assessment) | cached | Sat 26 Dec 2026 10:26 AEST | 4 | fresh (rule: the app shows a saved copy for at most 180 minutes) | no | — |

The report keeps five layers apart. Each section below belongs to one layer; a dotted path is a part inside a section that belongs to another layer. Layer 1 is the Bureau's published information; layers 3 and 4 are the app's own work, which the Bureau has not endorsed.

| Layer | Parts of this report |
| --- | --- |
| 1. Official Bureau of Meteorology information | official_warnings, observations, bom_provenance, bom_viewers, supplied_charts |
| 2. Other numerical weather model guidance | model_evidence, local_series, surface_cloud_pressure, forecast_evolution, local_spread |
| 3. App calculated diagnostics | app_assessment, time_blocks, wind_gusts, completeness, evidence_inventory, unavailable_parameters, observations.place_station.pressure_tendency_3h, observations.timing, observations.regional_stations[].model_comparison |
| 4. App scientific interpretation | evidence, severe_structure, method_notes |
| 5. External AI interpretation | none: not part of this export |

No external AI interpretation is included. If you give this export to an AI system, label its answer as layer 5 (external AI interpretation) and keep it apart from the Bureau's information and from the app's own findings.

## Official warnings (Bureau of Meteorology and Queensland Government)

Source: Official warning feed unavailable; warning summary obtained from the cached severe-weather response. The official warning feed is not in this snapshot. A warning summary was obtained from the cached severe-weather response (checked 2026-12-26T00:25:57.980Z): 0 matched and 0 possibly regional warning(s); its text as supplied: "No active BOM warning matched this area in the feed." It is a summary, not the feed: it omits inactive and unmatched warnings, and it does not show every issuer. Unavailable warning information is not confirmation that no warnings exist. Checked 2026-12-26T00:25:57.980Z; currency judged at the snapshot reference time 2026-12-26T00:30:00Z.

Relevant, other and expired warnings: not assessed, because the warning feed is not in this snapshot.

Warning currency is not independently verifiable: the summary lists only warnings the Worker treated as active, and the warning feed itself is not in this snapshot. Warnings are reproduced as issued, each with its own issuer, relevance and currency. Relevance and currency are separate: a relevant warning whose expiry cannot be verified stays listed with the relevant ones. Currency is judged at the snapshot reference time. Official warnings are separate from the app's own classes. 'no_match_in_retrieved_entries' (true, false, or null when the feed was not read) describes only the entries retrieved; 'confirms_no_warnings_exist' is always false: an export can never confirm that no warning exists. Entries of unknown relevance are listed with the relevant ones. Official pages: https://www.bom.gov.au/qld/warnings/, https://www.disaster.qld.gov.au/current-warnings

## Current observations

Current conditions. Not conditions at a forecast valid time unless the timing rule below allows a comparison.

No cached station observation.

Timing rule: Compared with model values only within 3 h of a local model valid time and with a station within 25 km. Observation time unknown: treated as current conditions only.

## App assessment (internally generated; not an official warning)

The cached severe response contains no app assessment ('assessments' is absent), so no app classes, support counts or confidence label can be shown. This says nothing about the weather.

## Severe weather structure

### 1. Potential storm initiation

- CAPE 750 J/kg — ECMWF IFS 0.25° (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (250) for instability.
- CAPE 1020 J/kg — NOAA GFS (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'elevated' class (1000) for instability.
- CAPE 470 J/kg — DWD ICON Global (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (250) for instability.
- CAPE 830 J/kg — UK Met Office Global 10 km (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (250) for instability.
- CAPE 1160 J/kg — NOAA GFS (regional pick: Gatton, 27.1 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'elevated' class (1000) for instability.
- CAPE 670 J/kg — UK Met Office Global 10 km (regional pick: Ipswich, 76.1 km away, valid Mon 28 Dec 2026 06:00 AEST): at or above the app's 'some' class (250) for instability.
- CAPE 1160 J/kg — ECMWF IFS 0.25° (regional pick: Ipswich, 78.8 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'elevated' class (1000) for instability.
- CAPE 900 J/kg — DWD ICON Global (regional pick: Ipswich, 79.5 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (250) for instability.
- CAPE parcel type is not stated by the provider (surface-based or most-unstable) and may differ between models.
- CIN is shown with the provider's own sign; sign conventions differ between models, so inhibition strength is compared as |CIN|. The parcel definition is not stated.
- Observation: Observation time unknown: treated as current conditions only.

### 2. Potential organisation if storms form

- Deep-layer shear (0–6 km) 48.7 km/h — ECMWF IFS 0.25° (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Deep-layer shear (0–6 km) 50.9 km/h — NOAA GFS (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Deep-layer shear (0–6 km) 48.4 km/h — DWD ICON Global (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Deep-layer shear (0–6 km) 33.8 km/h — UK Met Office Global 10 km (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 37) for organisation if storms form; the app counts no support from it.
- Deep-layer shear (0–6 km) 38.9 km/h — NOAA GFS (regional pick: Gatton, 27.1 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Deep-layer shear (0–6 km) 37.2 km/h — UK Met Office Global 10 km (regional pick: Ipswich, 76.1 km away, valid Mon 28 Dec 2026 06:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Deep-layer shear (0–6 km) 48.4 km/h — ECMWF IFS 0.25° (regional pick: Ipswich, 78.8 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Deep-layer shear (0–6 km) 38.6 km/h — DWD ICON Global (regional pick: Ipswich, 79.5 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- 10 m–850 hPa bulk vector shear spans a variable height above ground and is not 0–1 km shear.
- Organisation applies only if storms form; it says nothing about whether they form.

### 3. Available hazard-relevant ingredients

Hail:

- Freezing level 4165 m above ground — ECMWF IFS 0.25° (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or below the app's favourable limit (4300 m AGL), so less depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.
- Freezing level 4062 m above ground — NOAA GFS (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or below the app's favourable limit (4300 m AGL), so less depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.
- Freezing level 3952 m above ground — DWD ICON Global (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or below the app's favourable limit (4300 m AGL), so less depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.
- Freezing level 3999 m above ground — UK Met Office Global 10 km (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or below the app's favourable limit (4300 m AGL), so less depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.
- 700–500 hPa lapse rate 5.43 °C/km — ECMWF IFS 0.25° (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700–500 hPa lapse rate 6.36 °C/km — NOAA GFS (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700–500 hPa lapse rate 5.71 °C/km — DWD ICON Global (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700–500 hPa lapse rate 4.89 °C/km — UK Met Office Global 10 km (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700–500 hPa lapse rate 6.22 °C/km — NOAA GFS (regional pick: Gatton, 27.1 km away, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Freezing level 4580 m above ground — NOAA GFS (regional pick: Gatton, 27.1 km away, valid Mon 28 Dec 2026 09:00 AEST): above the app's favourable limit (4300 m AGL), so more depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.
- 700–500 hPa lapse rate 5.25 °C/km — UK Met Office Global 10 km (regional pick: Ipswich, 76.1 km away, valid Mon 28 Dec 2026 06:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Freezing level 4765 m above ground — UK Met Office Global 10 km (regional pick: Ipswich, 76.1 km away, valid Mon 28 Dec 2026 06:00 AEST): above the app's favourable limit (4300 m AGL), so more depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.
- 700–500 hPa lapse rate 5.65 °C/km — ECMWF IFS 0.25° (regional pick: Ipswich, 78.8 km away, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Freezing level 4766 m above ground — ECMWF IFS 0.25° (regional pick: Ipswich, 78.8 km away, valid Mon 28 Dec 2026 09:00 AEST): above the app's favourable limit (4300 m AGL), so more depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.
- 700–500 hPa lapse rate 5.77 °C/km — DWD ICON Global (regional pick: Ipswich, 79.5 km away, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Freezing level 4631 m above ground — DWD ICON Global (regional pick: Ipswich, 79.5 km away, valid Mon 28 Dec 2026 09:00 AEST): above the app's favourable limit (4300 m AGL), so more depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.
- Hail-growth-zone parameters: not supplied by the operational feeds in this snapshot.

Heavy rain:

- Precipitable water 32.1 mm — ECMWF IFS 0.25° (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (30) for heavy rain.
- Precipitable water 37.4 mm — NOAA GFS (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (30) for heavy rain.
- Precipitable water 40.4 mm — NOAA GFS (regional pick: Gatton, 27.1 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'elevated' class (40) for heavy rain.
- Precipitable water 41.4 mm — ECMWF IFS 0.25° (regional pick: Ipswich, 78.8 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'elevated' class (40) for heavy rain.

Wind:

- No wind-related values.

Ingredients only; not hazard predictions. Official warnings take precedence.

### 4. Factors potentially limiting development

- 700–500 hPa lapse rate 5.43 °C/km — ECMWF IFS 0.25° (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700–500 hPa lapse rate 6.36 °C/km — NOAA GFS (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700–500 hPa lapse rate 5.71 °C/km — DWD ICON Global (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Deep-layer shear (0–6 km) 33.8 km/h — UK Met Office Global 10 km (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 37) for organisation if storms form; the app counts no support from it.
- 700–500 hPa lapse rate 4.89 °C/km — UK Met Office Global 10 km (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700–500 hPa lapse rate 6.22 °C/km — NOAA GFS (regional pick: Gatton, 27.1 km away, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Freezing level 4580 m above ground — NOAA GFS (regional pick: Gatton, 27.1 km away, valid Mon 28 Dec 2026 09:00 AEST): above the app's favourable limit (4300 m AGL), so more depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.
- 700–500 hPa lapse rate 5.25 °C/km — UK Met Office Global 10 km (regional pick: Ipswich, 76.1 km away, valid Mon 28 Dec 2026 06:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Freezing level 4765 m above ground — UK Met Office Global 10 km (regional pick: Ipswich, 76.1 km away, valid Mon 28 Dec 2026 06:00 AEST): above the app's favourable limit (4300 m AGL), so more depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.
- 700–500 hPa lapse rate 5.65 °C/km — ECMWF IFS 0.25° (regional pick: Ipswich, 78.8 km away, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Freezing level 4766 m above ground — ECMWF IFS 0.25° (regional pick: Ipswich, 78.8 km away, valid Mon 28 Dec 2026 09:00 AEST): above the app's favourable limit (4300 m AGL), so more depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.
- 700–500 hPa lapse rate 5.77 °C/km — DWD ICON Global (regional pick: Ipswich, 79.5 km away, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Freezing level 4631 m above ground — DWD ICON Global (regional pick: Ipswich, 79.5 km away, valid Mon 28 Dec 2026 09:00 AEST): above the app's favourable limit (4300 m AGL), so more depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.

### 5. Unresolved uncertainty

- Local common-hour models (same place and hour) fall in different app classes for CAPE: ECMWF IFS 0.25° 750 (some); NOAA GFS 1020 (elevated); DWD ICON Global 470 (some); UK Met Office Global 10 km 830 (some). Comparability: provider CAPE: the parcel definition (surface-based or most-unstable) is not stated and may differ between models.
- Local common-hour models (same place and hour) fall in different app classes for Deep-layer shear (0–6 km): ECMWF IFS 0.25° 48.7 (some); NOAA GFS 50.9 (some); DWD ICON Global 48.4 (some); UK Met Office Global 10 km 33.8 (below 'some'). Comparability: same calculation for every model, but from each model's own pressure levels (vertical resolution differs).
- Official warnings (BOM and Queensland Government): not in the app's cache.
- Station observations (BOM): not in the app's cache.
- ECMWF IFS 0.25° (local common hour): unavailable — CIN.
- DWD ICON Global (local common hour): unavailable — CIN, Precipitable water.
- UK Met Office Global 10 km (local common hour): unavailable — Precipitable water.
- Hail-growth-zone parameters: not supplied by the operational feeds in this snapshot.
- Missing information is not evidence for or against any weather event.
- Most-supportive picks are each model's own most supportive hour and point in the sampled area. They are selectively sampled maxima: not one common hour, not representative conditions at the place, and they can change between exports without any change in the forecast.
- Approximate values (as labelled by the source): 10 m–850 hPa bulk vector shear.

## Model evidence by category

- Local common hour: present: every model at the place itself at one common valid hour (Worker selection: Hour in the key period (Mon morning (6 am–midday)) with output from the most models at this place; ties go to the strongest mean support.)
- Most-supportive pick at the place: a model's own most supportive hour and point, when that point is the place itself: a selectively sampled maximum, not representative simultaneous local conditions
- Regional pick: a model's own most supportive hour and point elsewhere in the sampled area; describes that place, never local agreement

Alignment: 4 models at Toowoomba itself at one common hour (Mon 28 Dec 2026 09:00 AEST, local evidence): a time-aligned local comparison.

### ECMWF IFS 0.25° — local common hour (Toowoomba)

Distance 8.1 km; grid cell centre -27.5, 152 (rounded 0.01°); elevation 598 m (90 m DEM, not model terrain); run Fri 25 Dec 2026 22:00 AEST; valid Mon 28 Dec 2026 09:00 AEST; lead 59 h; selection local_evidence.

| Parameter | Value | Status | Layer | Method |
| --- | --- | --- | --- | --- |
| CAPE | 750 J/kg | direct | provider CAPE; parcel type not stated by the provider (surface-based or most-unstable) | — |
| CIN | not available | unavailable | provider CIN; sign as supplied by the provider | — |
| 2 m temperature | 24.5 °C | direct | model, 2 m above ground | — |
| 2 m dew point | 19.7 °C | direct | model, 2 m above ground | — |
| Precipitable water | 32.1 mm | direct | whole atmospheric column; column moisture, not rainfall | — |
| 700–500 hPa lapse rate | 5.43 °C/km | calculated | between the 700 and 500 hPa levels | — |
| Deep-layer shear (0–6 km) | 48.7 km/h (26.3 kt) | calculated | 10 m wind vs wind at 6 km above ground | — |
| 10 m–850 hPa bulk vector shear | 9.8 km/h (5.3 kt) | approximate (source: approximation) | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear | — |
| Freezing level (above ground) | 4165 m | calculated | height of 0 °C above ground level (AGL) | — |

Comparison key: ecmwf_ifs025 | run 2026-12-25T12:00:00.000Z | valid 2026-12-28T09:00 | Toowoomba

### NOAA GFS — local common hour (Toowoomba)

Distance 4.9 km; grid cell centre -27.59, 151.99 (rounded 0.01°); elevation 598 m (90 m DEM, not model terrain); run Fri 25 Dec 2026 22:00 AEST; valid Mon 28 Dec 2026 09:00 AEST; lead 59 h; selection local_evidence.

| Parameter | Value | Status | Layer | Method |
| --- | --- | --- | --- | --- |
| CAPE | 1020 J/kg | direct | provider CAPE; parcel type not stated by the provider (surface-based or most-unstable) | — |
| CIN | 30 J/kg | direct | provider CIN; sign as supplied by the provider | — |
| 2 m temperature | 26 °C | direct | model, 2 m above ground | — |
| 2 m dew point | 19.6 °C | direct | model, 2 m above ground | — |
| Precipitable water | 37.4 mm | direct | whole atmospheric column; column moisture, not rainfall | — |
| 700–500 hPa lapse rate | 6.36 °C/km | calculated | between the 700 and 500 hPa levels | — |
| Deep-layer shear (0–6 km) | 50.9 km/h (27.5 kt) | calculated | 10 m wind vs wind at 6 km above ground | — |
| 10 m–850 hPa bulk vector shear | 5.7 km/h (3.1 kt) | approximate (source: approximation) | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear | — |
| Freezing level (above ground) | 4062 m | direct | height of 0 °C above ground level (AGL) | — |

Comparison key: ncep_gfs_seamless | run 2026-12-25T12:00:00.000Z | valid 2026-12-28T09:00 | Toowoomba

### DWD ICON Global — local common hour (Toowoomba)

Distance 4.1 km; grid cell centre -27.53, 151.93 (rounded 0.01°); elevation 598 m (90 m DEM, not model terrain); run Sat 26 Dec 2026 04:00 AEST; valid Mon 28 Dec 2026 09:00 AEST; lead 53 h; selection local_evidence.

| Parameter | Value | Status | Layer | Method |
| --- | --- | --- | --- | --- |
| CAPE | 470 J/kg | direct | provider CAPE; parcel type not stated by the provider (surface-based or most-unstable) | — |
| CIN | not available | unavailable | provider CIN; sign as supplied by the provider | — |
| 2 m temperature | 24.9 °C | direct | model, 2 m above ground | — |
| 2 m dew point | 20 °C | direct | model, 2 m above ground | — |
| Precipitable water | not available | unavailable | whole atmospheric column; column moisture, not rainfall | — |
| 700–500 hPa lapse rate | 5.71 °C/km | calculated | between the 700 and 500 hPa levels | — |
| Deep-layer shear (0–6 km) | 48.4 km/h (26.1 kt) | calculated | 10 m wind vs wind at 6 km above ground | — |
| 10 m–850 hPa bulk vector shear | 8.6 km/h (4.6 kt) | approximate (source: approximation) | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear | — |
| Freezing level (above ground) | 3952 m | direct | height of 0 °C above ground level (AGL) | — |

Comparison key: dwd_icon_global | run 2026-12-25T18:00:00.000Z | valid 2026-12-28T09:00 | Toowoomba

### UK Met Office Global 10 km — local common hour (Toowoomba)

Distance 6.1 km; grid cell centre -27.56, 152.02 (rounded 0.01°); elevation 598 m (90 m DEM, not model terrain); run Fri 25 Dec 2026 22:00 AEST; valid Mon 28 Dec 2026 09:00 AEST; lead 59 h; selection local_evidence.

| Parameter | Value | Status | Layer | Method |
| --- | --- | --- | --- | --- |
| CAPE | 830 J/kg | direct | provider CAPE; parcel type not stated by the provider (surface-based or most-unstable) | — |
| CIN | 0 J/kg | direct | provider CIN; sign as supplied by the provider | — |
| 2 m temperature | 24.7 °C | direct | model, 2 m above ground | — |
| 2 m dew point | 17.4 °C | direct | model, 2 m above ground | — |
| Precipitable water | not available | unavailable | whole atmospheric column; column moisture, not rainfall | — |
| 700–500 hPa lapse rate | 4.89 °C/km | calculated | between the 700 and 500 hPa levels | — |
| Deep-layer shear (0–6 km) | 33.8 km/h (18.3 kt) | calculated | 10 m wind vs wind at 6 km above ground | — |
| 10 m–850 hPa bulk vector shear | 8.1 km/h (4.4 kt) | approximate (source: approximation) | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear | — |
| Freezing level (above ground) | 3999 m | calculated | height of 0 °C above ground level (AGL) | — |

Comparison key: ukmo_global_deterministic_10km | run 2026-12-25T12:00:00.000Z | valid 2026-12-28T09:00 | Toowoomba

### NOAA GFS — regional most-supportive pick (Gatton)

Distance 27.1 km; grid cell centre -27.59, 152.23 (rounded 0.01°); elevation 110 m (90 m DEM, not model terrain); run Fri 25 Dec 2026 22:00 AEST; valid Mon 28 Dec 2026 09:00 AEST; lead 59 h; selection evidence.

| Parameter | Value | Status | Layer | Method |
| --- | --- | --- | --- | --- |
| CAPE | 1160 J/kg | direct | provider CAPE; parcel type not stated by the provider (surface-based or most-unstable) | — |
| CIN | 12 J/kg | direct | provider CIN; sign as supplied by the provider | — |
| 2 m temperature | 28.5 °C | direct | model, 2 m above ground | — |
| 2 m dew point | 22 °C | direct | model, 2 m above ground | — |
| Precipitable water | 40.4 mm | direct | whole atmospheric column; column moisture, not rainfall | — |
| 700–500 hPa lapse rate | 6.22 °C/km | calculated | between the 700 and 500 hPa levels | — |
| Deep-layer shear (0–6 km) | 38.9 km/h (21 kt) | calculated | 10 m wind vs wind at 6 km above ground | — |
| 10 m–850 hPa bulk vector shear | 7.7 km/h (4.2 kt) | approximate (source: approximation) | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear | — |
| Freezing level (above ground) | 4580 m | direct | height of 0 °C above ground level (AGL) | — |

Comparison key: ncep_gfs_seamless | run 2026-12-25T12:00:00.000Z | valid 2026-12-28T09:00 | Gatton

### UK Met Office Global 10 km — regional most-supportive pick (Ipswich)

Distance 76.1 km; grid cell centre -27.66, 152.72 (rounded 0.01°); elevation 39 m (90 m DEM, not model terrain); run Fri 25 Dec 2026 22:00 AEST; valid Mon 28 Dec 2026 06:00 AEST; lead 56 h; selection evidence.

| Parameter | Value | Status | Layer | Method |
| --- | --- | --- | --- | --- |
| CAPE | 670 J/kg | direct | provider CAPE; parcel type not stated by the provider (surface-based or most-unstable) | — |
| CIN | 0 J/kg | direct | provider CIN; sign as supplied by the provider | — |
| 2 m temperature | 23.5 °C | direct | model, 2 m above ground | — |
| 2 m dew point | 21.6 °C | direct | model, 2 m above ground | — |
| Precipitable water | not available | unavailable | whole atmospheric column; column moisture, not rainfall | — |
| 700–500 hPa lapse rate | 5.25 °C/km | calculated | between the 700 and 500 hPa levels | — |
| Deep-layer shear (0–6 km) | 37.2 km/h (20.1 kt) | calculated | 10 m wind vs wind at 6 km above ground | — |
| 10 m–850 hPa bulk vector shear | 13.9 km/h (7.5 kt) | approximate (source: approximation) | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear | — |
| Freezing level (above ground) | 4765 m | calculated | height of 0 °C above ground level (AGL) | — |

Comparison key: ukmo_global_deterministic_10km | run 2026-12-25T12:00:00.000Z | valid 2026-12-28T06:00 | Ipswich

### ECMWF IFS 0.25° — regional most-supportive pick (Ipswich)

Distance 78.8 km; grid cell centre -27.5, 152.75 (rounded 0.01°); elevation 39 m (90 m DEM, not model terrain); run Fri 25 Dec 2026 22:00 AEST; valid Mon 28 Dec 2026 09:00 AEST; lead 59 h; selection evidence.

| Parameter | Value | Status | Layer | Method |
| --- | --- | --- | --- | --- |
| CAPE | 1160 J/kg | direct | provider CAPE; parcel type not stated by the provider (surface-based or most-unstable) | — |
| CIN | not available | unavailable | provider CIN; sign as supplied by the provider | — |
| 2 m temperature | 28.1 °C | direct | model, 2 m above ground | — |
| 2 m dew point | 23.2 °C | direct | model, 2 m above ground | — |
| Precipitable water | 41.4 mm | direct | whole atmospheric column; column moisture, not rainfall | — |
| 700–500 hPa lapse rate | 5.65 °C/km | calculated | between the 700 and 500 hPa levels | — |
| Deep-layer shear (0–6 km) | 48.4 km/h (26.1 kt) | calculated | 10 m wind vs wind at 6 km above ground | — |
| 10 m–850 hPa bulk vector shear | 8.8 km/h (4.8 kt) | approximate (source: approximation) | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear | — |
| Freezing level (above ground) | 4766 m | calculated | height of 0 °C above ground level (AGL) | — |

Comparison key: ecmwf_ifs025 | run 2026-12-25T12:00:00.000Z | valid 2026-12-28T09:00 | Ipswich

### DWD ICON Global — regional most-supportive pick (Ipswich)

Distance 79.5 km; grid cell centre -27.55, 152.76 (rounded 0.01°); elevation 39 m (90 m DEM, not model terrain); run Sat 26 Dec 2026 04:00 AEST; valid Mon 28 Dec 2026 09:00 AEST; lead 53 h; selection evidence.

| Parameter | Value | Status | Layer | Method |
| --- | --- | --- | --- | --- |
| CAPE | 900 J/kg | direct | provider CAPE; parcel type not stated by the provider (surface-based or most-unstable) | — |
| CIN | not available | unavailable | provider CIN; sign as supplied by the provider | — |
| 2 m temperature | 28.7 °C | direct | model, 2 m above ground | — |
| 2 m dew point | 23.4 °C | direct | model, 2 m above ground | — |
| Precipitable water | not available | unavailable | whole atmospheric column; column moisture, not rainfall | — |
| 700–500 hPa lapse rate | 5.77 °C/km | calculated | between the 700 and 500 hPa levels | — |
| Deep-layer shear (0–6 km) | 38.6 km/h (20.8 kt) | calculated | 10 m wind vs wind at 6 km above ground | — |
| 10 m–850 hPa bulk vector shear | 7.9 km/h (4.3 kt) | approximate (source: approximation) | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear | — |
| Freezing level (above ground) | 4631 m | direct | height of 0 °C above ground level (AGL) | — |

Comparison key: dwd_icon_global | run 2026-12-25T18:00:00.000Z | valid 2026-12-28T09:00 | Ipswich

Comparing values between exports or records: (1) same model, initialisation, valid time and point = the same forecast value; (2) same model, point and valid time from a different initialisation = forecast evolution between runs (a legitimate comparison); (3) a different valid time or point = a different selection, not a change in the forecast; (4) different models at the same point and time = an inter-model comparison, subject to each parameter's comparability. Each record's comparison_key gives model, initialisation, valid time and point.

Distances are from the place centre in the Worker's geography to each model grid point (great-circle, one decimal). Elevations are Open-Meteo's 90 m digital elevation model at the requested point (its statistical downscaling target), not the model's own terrain. Lead time = valid time − model initialisation, in hours. Heights are marked above ground level (AGL) or above mean sea level (ASL). Deep-layer shear (0–6 km) and 10 m–850 hPa bulk vector shear are different quantities; 10 m–850 hPa shear is never 0–1 km shear.

## Local hourly series at the place (descriptive model output)

The cached severe response has no local hourly series (Worker local_series is not deployed). No hourly evolution at the place can be shown.

### Cloud cover and pressure (At a Glance request, place grid point)

The At a Glance feed is not cached.

## Snapshot changes between stored and current model evidence (on this device)

No current local hourly series, so no snapshot comparison.

Compared only when model and source, grid identity (provider grid cell and elevation, checked on the device), valid time, parameter definition, unit, temporal accumulation, value type, calculation method and version all match, and the stored snapshot is older. The source does not state which run each value came from (a live series may combine runs), so differences are described as snapshot changes, never as a model-run revision; a run-to-run claim needs per-value run provenance. A changed retrieval time alone is not a revision. Where grid identity is uncertain (a product that combines grids), changes are indicative, not an exact grid-level comparison. Interpolated hours are not independent evidence: each change says how many compared hours were native. Changes are current − previous, descriptive only: not skill, probability or a trend forecast.

## Model spread (time-aligned evidence at the place only)

Range across local common-hour models (same place and hour). A spread is not a probability; regional picks are excluded; each item states its comparability.

| Quantity | Models | Min | Max | Range | Unit | Signed values | Comparability |
| --- | --- | --- | --- | --- | --- | --- | --- |
| CAPE | 4 | 470 | 1020 | 550 | J/kg | — | no method note from the source; provider CAPE: the parcel definition (surface-based or most-unstable) is not stated and may differ between models |
| 2 m temperature | 4 | 24.5 | 26 | 1.5 | °C | — | no method note from the source |
| 2 m dew point | 4 | 17.4 | 20 | 2.6 | °C | — | no method note from the source |
| Precipitable water | 2 | 32.1 | 37.4 | 5.3 | mm | — | no method note from the source; provider column value; broadly comparable |
| 700–500 hPa lapse rate | 4 | 4.89 | 6.36 | 1.47 | °C/km | — | no method note from the source; same formula for every model |
| Deep-layer shear (0–6 km) | 4 | 33.8 | 50.9 | 17.1 | km/h | — | no method note from the source; same calculation for every model, but from each model's own pressure levels (vertical resolution differs) |
| 10 m–850 hPa bulk vector shear | 4 | 5.7 | 9.8 | 4.1 | km/h | — | no method note from the source; approximation; the 10 m–850 hPa layer depth varies with terrain and pressure |
| Freezing level (above ground) | 4 | 3952 | 4165 | 213 | m | — | value types differ: calculated, direct |

## Forecast time blocks (app)

Most important period (app): Mon morning (6 am–midday).

No time blocks in the cached severe response.

## Wind gust parameters

Observed gust: no cached station observation.

Model environmental gusts: today's model forecast is not in this snapshot.

Model environmental gusts are grid-cell values for the forecast window, not storm gust forecasts.

## Evidence

Local and regional evidence; each item states its role. Supporting and limiting items compare values with the class definitions the app's Worker publishes (thresholds); they restate the app's own classes and are not new thresholds, probabilities or hazard predictions.

### Supporting evidence

- CAPE 750 J/kg — ECMWF IFS 0.25° (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (250) for instability.
- Deep-layer shear (0–6 km) 48.7 km/h — ECMWF IFS 0.25° (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Precipitable water 32.1 mm — ECMWF IFS 0.25° (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (30) for heavy rain.
- Freezing level 4165 m above ground — ECMWF IFS 0.25° (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or below the app's favourable limit (4300 m AGL), so less depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.
- CAPE 1020 J/kg — NOAA GFS (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'elevated' class (1000) for instability.
- Deep-layer shear (0–6 km) 50.9 km/h — NOAA GFS (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Precipitable water 37.4 mm — NOAA GFS (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (30) for heavy rain.
- Freezing level 4062 m above ground — NOAA GFS (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or below the app's favourable limit (4300 m AGL), so less depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.
- CAPE 470 J/kg — DWD ICON Global (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (250) for instability.
- Deep-layer shear (0–6 km) 48.4 km/h — DWD ICON Global (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Freezing level 3952 m above ground — DWD ICON Global (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or below the app's favourable limit (4300 m AGL), so less depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.
- CAPE 830 J/kg — UK Met Office Global 10 km (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (250) for instability.
- Freezing level 3999 m above ground — UK Met Office Global 10 km (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): at or below the app's favourable limit (4300 m AGL), so less depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.
- CAPE 1160 J/kg — NOAA GFS (regional pick: Gatton, 27.1 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'elevated' class (1000) for instability.
- Deep-layer shear (0–6 km) 38.9 km/h — NOAA GFS (regional pick: Gatton, 27.1 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Precipitable water 40.4 mm — NOAA GFS (regional pick: Gatton, 27.1 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'elevated' class (40) for heavy rain.
- CAPE 670 J/kg — UK Met Office Global 10 km (regional pick: Ipswich, 76.1 km away, valid Mon 28 Dec 2026 06:00 AEST): at or above the app's 'some' class (250) for instability.
- Deep-layer shear (0–6 km) 37.2 km/h — UK Met Office Global 10 km (regional pick: Ipswich, 76.1 km away, valid Mon 28 Dec 2026 06:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- CAPE 1160 J/kg — ECMWF IFS 0.25° (regional pick: Ipswich, 78.8 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'elevated' class (1000) for instability.
- Deep-layer shear (0–6 km) 48.4 km/h — ECMWF IFS 0.25° (regional pick: Ipswich, 78.8 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Precipitable water 41.4 mm — ECMWF IFS 0.25° (regional pick: Ipswich, 78.8 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'elevated' class (40) for heavy rain.
- CAPE 900 J/kg — DWD ICON Global (regional pick: Ipswich, 79.5 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (250) for instability.
- Deep-layer shear (0–6 km) 38.6 km/h — DWD ICON Global (regional pick: Ipswich, 79.5 km away, valid Mon 28 Dec 2026 09:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.

### Limiting evidence

- 700–500 hPa lapse rate 5.43 °C/km — ECMWF IFS 0.25° (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700–500 hPa lapse rate 6.36 °C/km — NOAA GFS (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700–500 hPa lapse rate 5.71 °C/km — DWD ICON Global (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Deep-layer shear (0–6 km) 33.8 km/h — UK Met Office Global 10 km (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 37) for organisation if storms form; the app counts no support from it.
- 700–500 hPa lapse rate 4.89 °C/km — UK Met Office Global 10 km (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700–500 hPa lapse rate 6.22 °C/km — NOAA GFS (regional pick: Gatton, 27.1 km away, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Freezing level 4580 m above ground — NOAA GFS (regional pick: Gatton, 27.1 km away, valid Mon 28 Dec 2026 09:00 AEST): above the app's favourable limit (4300 m AGL), so more depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.
- 700–500 hPa lapse rate 5.25 °C/km — UK Met Office Global 10 km (regional pick: Ipswich, 76.1 km away, valid Mon 28 Dec 2026 06:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Freezing level 4765 m above ground — UK Met Office Global 10 km (regional pick: Ipswich, 76.1 km away, valid Mon 28 Dec 2026 06:00 AEST): above the app's favourable limit (4300 m AGL), so more depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.
- 700–500 hPa lapse rate 5.65 °C/km — ECMWF IFS 0.25° (regional pick: Ipswich, 78.8 km away, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Freezing level 4766 m above ground — ECMWF IFS 0.25° (regional pick: Ipswich, 78.8 km away, valid Mon 28 Dec 2026 09:00 AEST): above the app's favourable limit (4300 m AGL), so more depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.
- 700–500 hPa lapse rate 5.77 °C/km — DWD ICON Global (regional pick: Ipswich, 79.5 km away, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Freezing level 4631 m above ground — DWD ICON Global (regional pick: Ipswich, 79.5 km away, valid Mon 28 Dec 2026 09:00 AEST): above the app's favourable limit (4300 m AGL), so more depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.

### Conflicting evidence

- Local common-hour models (same place and hour) fall in different app classes for CAPE: ECMWF IFS 0.25° 750 (some); NOAA GFS 1020 (elevated); DWD ICON Global 470 (some); UK Met Office Global 10 km 830 (some). Comparability: provider CAPE: the parcel definition (surface-based or most-unstable) is not stated and may differ between models.
- Local common-hour models (same place and hour) fall in different app classes for Deep-layer shear (0–6 km): ECMWF IFS 0.25° 48.7 (some); NOAA GFS 50.9 (some); DWD ICON Global 48.4 (some); UK Met Office Global 10 km 33.8 (below 'some'). Comparability: same calculation for every model, but from each model's own pressure levels (vertical resolution differs).

### Missing evidence

- Official warnings (BOM and Queensland Government): not in the app's cache.
- Station observations (BOM): not in the app's cache.
- ECMWF IFS 0.25° (local common hour): unavailable — CIN.
- DWD ICON Global (local common hour): unavailable — CIN, Precipitable water.
- UK Met Office Global 10 km (local common hour): unavailable — Precipitable water.
- Hail-growth-zone parameters: not supplied by the operational feeds in this snapshot.
- Missing information is not evidence for or against any weather event.

### Data limitations

- Most-supportive picks are each model's own most supportive hour and point in the sampled area. They are selectively sampled maxima: not one common hour, not representative conditions at the place, and they can change between exports without any change in the forecast.
- Approximate values (as labelled by the source): 10 m–850 hPa bulk vector shear.
- 10 m–850 hPa bulk vector shear spans a variable height above ground and is not 0–1 km shear.
- CAPE parcel type is not stated by the provider (surface-based or most-unstable) and may differ between models.
- CIN is shown with the provider's own sign; sign conventions differ between models, so inhibition strength is compared as |CIN|. The parcel definition is not stated.

## Bureau of Meteorology sources (layer 1 provenance)

No Bureau-derived item in this snapshot.

- Bureau observations, meteorologist-issued forecasts and warnings, analyses and ACCESS model output are named as such. App classes, tendencies and comparisons are the app's own (layers 3 and 4) and are never presented as Bureau products or warnings.
- Official warnings are reproduced as published and never modified; an app assessment is never shown as, or worded like, a Bureau warning.
- Bureau of Meteorology material is identified for provenance only. The Bureau has not reviewed, approved or endorsed this app, its diagnostics or its interpretation, and no app class, finding or comparison is a Bureau product.
- The Bureau's attribution image is not included in this build. Its brand and trademark display policy (bom.gov.au/data-access/brand-trademark-display-policy.shtml) must be accepted by the owner before use; until then the app adds no BOM logo or artwork.
- Open question for the Bureau: its brand policy asks third-party apps to attribute through the attribution image rather than added text. The provenance fields here are factual source records for scientific traceability in a personal export; whether they are acceptable alongside, or instead of, the image is to be confirmed with the Bureau before any public release.

## Bureau charts and imagery (links only, nothing fetched)

Links to the Bureau's own pages for charts and imagery the app does not collect. They open in the browser only when tapped; the app fetches, caches and redistributes none of them. Check each chart's own analysis, base and valid times on the Bureau's page. Each address was seen on the Bureau's site in 2026 (the Bureau is moving to a new website, so a link may redirect). Links open in the user's browser; the app never fetches them.

- Mean sea level pressure (MSLP) analysis, Australian region (Analysis chart prepared by Bureau meteorologists): https://www.bom.gov.au/australia/charts/synoptic_col.shtml. Each chart states its analysis time (UTC).
- Official weather system forecast maps, next 4 days (Forecast issued by Bureau meteorologists): https://www.bom.gov.au/australia/charts/. Each map states its valid date and time.
- ACCESS model charts (Interactive Weather and Wave Forecast Maps) (Computer model guidance (ACCESS): no forecaster input and not an official forecast): https://www.bom.gov.au/australia/charts/. ACCESS-G runs at 00, 06, 12 and 18 UTC; the Bureau lists the 00 UTC run as available about 06:45 UTC and the 12 UTC run about 18:45 UTC. Each chart states its base (initialisation) and valid time. Levels: ACCESS-G, per the Bureau's ACCESS page: wind at 10 m, 850, 700, 500 and 200 hPa; geopotential height, temperature and relative humidity at 850, 700, 500 and 200 hPa; MSLP and rainfall.
- Analysis chart archive (MSLP and upper-level analyses) (Analysis chart prepared by Bureau meteorologists): https://www.bom.gov.au/australia/charts/archive/index.shtml
- MetEye (official 7-day forecast grids and observations) (Forecast issued by Bureau meteorologists): https://www.bom.gov.au/australia/meteye/. Official gridded forecasts, routinely updated twice a day.
- Radar loop: Brisbane (Marburg), 128 km (Radar or satellite imagery (remotely sensed observation), IDR503): https://www.bom.gov.au/products/IDR503.loop.shtml. Each image states its time.
- Satellite images (Himawari, interactive viewer) (Radar or satellite imagery (remotely sensed observation)): https://www.bom.gov.au/australia/satellite/. Latest images for the past 24 hours; each image states its time.
- All Queensland observations and the 9 am daily weather bulletin (Measured observation (BOM station)): https://www.bom.gov.au/qld/observations/index.shtml
- Queensland rainfall and river conditions (Rain-gauge and river-height observations (some supplied to BOM by other agencies; mostly unchecked automatic data)): https://www.bom.gov.au/qld/flood/
- Brisbane River rainfall and river conditions (includes the Lockyer and Bremer) (Rain-gauge and river-height observations (some supplied to BOM by other agencies; mostly unchecked automatic data)): https://www.bom.gov.au/qld/flood/brisbane.shtml
- Queensland warnings summary, including tropical cyclone warnings and outlooks (Warning or watch issued by the Bureau): https://www.bom.gov.au/qld/warnings.shtml

Bureau products the app does not collect:

- ACCESS-G gridded data files (for example IDY25000 pressure-level series): Not collected. The Bureau documents these files for its data services; ACCESS-G through Open-Meteo has not updated since 26 Jun 2025. Access route and terms not established in this round.
- Bureau weather API (api.weather.bom.gov.au): Never used by the app. The Bureau states the API must not be used, copied or shared without its express permission.
- ADFD location forecast bundles (for example IDBZ0026): Not purchased: no paid subscription is authorised. Mooloolah Valley is not a précis location in that bundle. Paid registered-user product.
- Radar and satellite images on the anonymous FTP service (IDR, IDE series): Not collected: the app's radar frames come from RainViewer, and collecting Bureau images through the public Worker would need a permission review first. Anonymous FTP products follow the Bureau's default copyright terms; the Bureau asks users who intend to publish its data to do so as Registered Users.

## Your Bureau chart notes (user-supplied, layer 1 source as you recorded it)

Chart notes are the user's own record of a Bureau chart they viewed on the Bureau's site. The app has not seen the chart, has not verified the note and stores no chart image. Each note keeps the chart's identity and times as the user entered them, which should be read from the chart's own heading (model, level, run, valid time and, for rainfall, the 3- or 6-hour period), not from the viewer's menu or time-zone selector. Notes never enter the app's findings or agreement counts, and several charts from one model (for example ACCESS-G at 850, 700 and 500 hPa) are one model source, not independent agreement.

No chart notes were added to this investigation.

## Research extension

research-0: reserved, not included. Reserved for future research findings after explicit scientific approval. Empty in this production export.

Attribution: Observations, forecasts and warnings © Bureau of Meteorology. Model data © Open-Meteo.com (CC BY 4.0).
