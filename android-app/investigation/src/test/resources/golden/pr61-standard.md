# Standard Investigation: Toowoomba

This report is an evidence snapshot assembled from data the SEQ Weather app had already retrieved. It is not a forecast, a warning or a probability, and it does not replace official warnings from the Bureau of Meteorology or Queensland Government, which always take precedence. App classes are the app's own experimental categories, not universal meteorological boundaries. Missing information is not evidence for or against any weather event.

| Snapshot |  |
| --- | --- |
| Place | Toowoomba (Darling Downs; curated area, id toowoomba) |
| Place centre | -27.56, 151.95 (rounded to 0.01°; orientation only) |
| Profile | standard (schema inv-8) |
| Export option | Full evidence: Every hourly table and all provenance. The Compact investigation export is a summary of this same evidence (same evidence hash). |
| Snapshot reference time | Sat 26 Dec 2026 10:30 AEST (2026-12-26T00:30:00Z) |
| Export time (UTC) | 2026-12-27T04:11:00Z |
| App version | 0.9.4-test |
| Engine | SEQ Weather Investigation Export Engine 1.6.0-draft |
| Worker method versions | none stated |
| Evidence hash (SHA-256) | 42104a9f782cece269ade82ef49cf693216e188a250990476f7340d448a000ca |

## Data sources, freshness and completeness

Report validation: passed (24 consistency rules checked before rendering).

INCOMPLETE CACHE: not cached: Official warnings (BOM and Queensland Government), Station observations (BOM), Official BOM forecast. Freshness: fresh under the app's rules: Severe weather ingredients (app assessment). Evidence: official warning feed read no; station observation for the place no; model evidence yes; local common-hour model evidence (Worker local_evidence) yes; model values at the place itself (local or most-supportive pick) yes; nearest-grid-point hourly series (Worker local_series) no.

Not complete (required feeds missing or unreadable). 'Complete' would require every required feed to be cached, readable and not stale under an app rule. Sections that depend on a missing feed say so.

- Feeds retrieved: not every required feed is cached and readable.
- Data age: Retrieval age (when the app fetched a feed), observation age (when the station measured), model initialisation age (when the model run started) and forecast validity are different. A recent retrieval does not make the observation or the model run recent. Observation age: — min; model initialisation: not in this snapshot.
- Scientific parameters: Not assessable: no model field coverage in this snapshot.

| Evidence | Status | Detail |
| --- | --- | --- |
| A. Local severe-assessment profile | present | 4 models at Toowoomba at one common hour (Worker local_evidence). |
| B. Nearest-grid-point hourly atmospheric series | not in this feed | The severe feed has no local hourly series (Worker local_series not deployed). |
| C. Regional selected severe-weather evidence | present | 4 regional most-supportive pick(s) at other sampled points; they describe those points, never local agreement. |
| D. Representative station observations | not cached | No place station reading. |
| E. Regional and local daily model forecasts | not cached | The app's daily model guidance for Toowoomba (grid-cell values for the place, not storm forecasts); attributed in 'forecasts.app_guidance' in the Deep profile. |

Coordinates: only for curated areas, rounded to 0.01° (see 'coordinates'); never for towns or custom locations. Distances from the place, model identity, run, valid and lead times, selection method, missing fields and per-value provenance are kept.

| Feed | Availability | Retrieved (AEST) | Age (min) | Freshness | Saved copy | Note |
| --- | --- | --- | --- | --- | --- | --- |
| Official warnings (BOM and Queensland Government) | not cached | — | — | not assessed | no | — |
| Station observations (BOM) | not cached | — | — | not assessed | no | — |
| Severe weather ingredients (app assessment) | cached | Sat 26 Dec 2026 10:26 AEST | 4 | fresh (rule: the app shows a saved copy for at most 180 minutes) | no | — |
| Official BOM forecast | not cached | — | — | not assessed | no | — |

The report keeps five layers apart. Each section below belongs to one layer; a dotted path is a part inside a section that belongs to another layer. Layer 1 is the Bureau's published information; layers 3 and 4 are the app's own work, which the Bureau has not endorsed.

| Layer | Parts of this report |
| --- | --- |
| 1. Official Bureau of Meteorology information | official_warnings, observations, forecasts.official_bom, bom_provenance |
| 2. Other numerical weather model guidance | principal_ingredients, forecasts.app_guidance |
| 3. App calculated diagnostics | app_assessment, completeness, evidence_inventory, local_series_available, observations.place_station.pressure_tendency_3h, observations.timing, observations.regional_stations[].model_comparison |
| 4. App scientific interpretation | evidence, forecasts.official_vs_app |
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

## Principal model ingredients: Local common-hour model evidence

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

Comparing values between exports or records: (1) same model, initialisation, valid time and point = the same forecast value; (2) same model, point and valid time from a different initialisation = forecast evolution between runs (a legitimate comparison); (3) a different valid time or point = a different selection, not a change in the forecast; (4) different models at the same point and time = an inter-model comparison, subject to each parameter's comparability. Each record's comparison_key gives model, initialisation, valid time and point.

Distances are from the place centre in the Worker's geography to each model grid point (great-circle, one decimal). Elevations are Open-Meteo's 90 m digital elevation model at the requested point (its statistical downscaling target), not the model's own terrain. Lead time = valid time − model initialisation, in hours. Heights are marked above ground level (AGL) or above mean sea level (ASL). Deep-layer shear (0–6 km) and 10 m–850 hPa bulk vector shear are different quantities; 10 m–850 hPa shear is never 0–1 km shear.

## Evidence

Model values at the place only (local common hour or most-supportive picks at the place); regional picks are in the Deep and Severe profiles. Supporting and limiting items compare values with the class definitions the app's Worker publishes (thresholds); they restate the app's own classes and are not new thresholds, probabilities or hazard predictions.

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

### Limiting evidence

- 700–500 hPa lapse rate 5.43 °C/km — ECMWF IFS 0.25° (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700–500 hPa lapse rate 6.36 °C/km — NOAA GFS (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700–500 hPa lapse rate 5.71 °C/km — DWD ICON Global (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Deep-layer shear (0–6 km) 33.8 km/h — UK Met Office Global 10 km (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 37) for organisation if storms form; the app counts no support from it.
- 700–500 hPa lapse rate 4.89 °C/km — UK Met Office Global 10 km (local common hour, Toowoomba, valid Mon 28 Dec 2026 09:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.

### Conflicting evidence

- Local common-hour models (same place and hour) fall in different app classes for CAPE: ECMWF IFS 0.25° 750 (some); NOAA GFS 1020 (elevated); DWD ICON Global 470 (some); UK Met Office Global 10 km 830 (some). Comparability: provider CAPE: the parcel definition (surface-based or most-unstable) is not stated and may differ between models.
- Local common-hour models (same place and hour) fall in different app classes for Deep-layer shear (0–6 km): ECMWF IFS 0.25° 48.7 (some); NOAA GFS 50.9 (some); DWD ICON Global 48.4 (some); UK Met Office Global 10 km 33.8 (below 'some'). Comparability: same calculation for every model, but from each model's own pressure levels (vertical resolution differs).

### Missing evidence

- Official warnings (BOM and Queensland Government): not in the app's cache.
- Station observations (BOM): not in the app's cache.
- Official BOM forecast: not in the app's cache.
- ECMWF IFS 0.25° (local common hour): unavailable — CIN.
- DWD ICON Global (local common hour): unavailable — CIN, Precipitable water.
- UK Met Office Global 10 km (local common hour): unavailable — Precipitable water.
- Missing information is not evidence for or against any weather event.

### Data limitations

- Most-supportive picks are each model's own most supportive hour and point in the sampled area. They are selectively sampled maxima: not one common hour, not representative conditions at the place, and they can change between exports without any change in the forecast.
- Approximate values (as labelled by the source): 10 m–850 hPa bulk vector shear.
- 10 m–850 hPa bulk vector shear spans a variable height above ground and is not 0–1 km shear.
- CAPE parcel type is not stated by the provider (surface-based or most-unstable) and may differ between models.
- CIN is shown with the provider's own sign; sign conventions differ between models, so inhibition strength is compared as |CIN|. The parcel definition is not stated.

## Forecasts (attributed separately)

Bureau of Meteorology (official forecast): not in this snapshot.

'mentioned' / 'not_mentioned' describe only whether that product's wording mentions thunderstorms. 'not_mentioned' is never an official prediction that thunderstorms will not occur; a short précis often omits them when the district wording includes them. storm_mentioned is the town précis only (kept for continuity).

SEQ Weather app model guidance (not an official forecast).

The official BOM forecast and the app's model guidance are attributed separately and are not merged. They are different products: a public forecast text, a model grid-cell value and an ingredient-based class are not like-for-like measurements.

## Bureau of Meteorology sources (layer 1 provenance)

No Bureau-derived item in this snapshot.

- Bureau observations, meteorologist-issued forecasts and warnings, analyses and ACCESS model output are named as such. App classes, tendencies and comparisons are the app's own (layers 3 and 4) and are never presented as Bureau products or warnings.
- Official warnings are reproduced as published and never modified; an app assessment is never shown as, or worded like, a Bureau warning.
- Bureau of Meteorology material is identified for provenance only. The Bureau has not reviewed, approved or endorsed this app, its diagnostics or its interpretation, and no app class, finding or comparison is a Bureau product.
- The Bureau's attribution image is not included in this build. Its brand and trademark display policy (bom.gov.au/data-access/brand-trademark-display-policy.shtml) must be accepted by the owner before use; until then the app adds no BOM logo or artwork.
- Open question for the Bureau: its brand policy asks third-party apps to attribute through the attribution image rather than added text. The provenance fields here are factual source records for scientific traceability in a personal export; whether they are acceptable alongside, or instead of, the image is to be confirmed with the Bureau before any public release.

## Research extension

research-0: reserved, not included. Reserved for future research findings after explicit scientific approval. Empty in this production export.

Attribution: Observations, forecasts and warnings © Bureau of Meteorology. Model data © Open-Meteo.com (CC BY 4.0).
