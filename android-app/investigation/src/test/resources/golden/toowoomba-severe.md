# Severe Weather Investigation: Toowoomba

This report is an evidence snapshot assembled from data the SEQ Weather app had already retrieved. It is not a forecast, a warning or a probability, and it does not replace official warnings from the Bureau of Meteorology or Queensland Government, which always take precedence. App classes are the app's own experimental categories, not universal meteorological boundaries. Missing information is not evidence for or against any weather event.

| Snapshot |  |
| --- | --- |
| Place | Toowoomba (Darling Downs; curated area, id toowoomba) |
| Place centre | -27.56, 151.95 (rounded to 0.01°; orientation only) |
| Profile | severe (schema inv-8) |
| Export option | Full evidence: Every hourly table and all provenance. The Compact investigation export is a summary of this same evidence (same evidence hash). |
| Snapshot reference time | Sun 27 Dec 2026 14:10 AEST (2026-12-27T04:10:00Z) |
| Export time (UTC) | 2026-12-27T04:11:00Z |
| App version | 0.9.4-test |
| Engine | SEQ Weather Investigation Export Engine 1.6.0-draft |
| Worker method versions | severe 1.0.0-experimental |
| Evidence hash (SHA-256) | f3cc19cf2a4910d88c9743428d22f5d2b3218c4def9961ef94943ced757afee1 |

## Data sources, freshness and completeness

Report validation: passed (24 consistency rules checked before rendering).

Feed availability: every feed this profile needs is cached and readable. Freshness: fresh under the app's rules: Severe weather ingredients (app assessment), Atmospheric parameters (models), 7-day model outlook (app), At-a-glance summary (app), Official BOM forecast; age shown only, no freshness rule: Official warnings (BOM and Queensland Government), Station observations (BOM), Today's model forecast (app). Evidence: official warning feed read yes; station observation for the place yes; model evidence yes; local common-hour model evidence (Worker local_evidence) no; model values at the place itself (local or most-supportive pick) yes; nearest-grid-point hourly series (Worker local_series) no.

Complete for this profile: every required feed is cached, readable and not stale under an app rule. It does not mean that every atmospheric parameter is available or that the investigation resolves the meteorological uncertainty; see 'three_concepts' and 'evidence'.

- Feeds retrieved: every feed this profile needs is cached and readable.
- Data age: Retrieval age (when the app fetched a feed), observation age (when the station measured), model initialisation age (when the model run started) and forecast validity are different. A recent retrieval does not make the observation or the model run recent. Observation age: 40 min; model initialisation: ECMWF IFS 0.25° 2026-12-26T18:00:00.000Z (10.2 h before the snapshot); NOAA GFS 2026-12-26T18:00:00.000Z (10.2 h before the snapshot); DWD ICON Global 2026-12-26T18:00:00.000Z (10.2 h before the snapshot); UK Met Office Global 10 km 2026-12-26T18:00:00.000Z (10.2 h before the snapshot).
- Scientific parameters: Missing model fields — ECMWF IFS 0.25°: no convective_inhibition, freezing_level_height, lifted_index; DWD ICON Global: no convective_inhibition, lifted_index, total_column_integrated_water_vapour, vertical_velocity_500hPa, vertical_velocity_700hPa; UK Met Office Global 10 km: no freezing_level_height, lifted_index, total_column_integrated_water_vapour.

| Evidence | Status | Detail |
| --- | --- | --- |
| A. Local severe-assessment profile | present (most-supportive pick at the place) | 2 model(s) whose most-supportive pick fell at Toowoomba: selectively sampled maxima, not representative local conditions. |
| B. Nearest-grid-point hourly atmospheric series | not in this feed | The severe feed has no local hourly series (Worker local_series not deployed). |
| C. Regional selected severe-weather evidence | present | 2 regional most-supportive pick(s) at other sampled points; they describe those points, never local agreement. |
| D. Representative station observations | present | Toowoomba (4.9 km from the place); regional station readings in 'observations.regional_stations'. |
| E. Regional and local daily model forecasts | today's window and 7-day outlook | The app's daily model guidance for Toowoomba (grid-cell values for the place, not storm forecasts); attributed in 'forecasts.app_guidance' in the Deep profile. |

Coordinates: only for curated areas, rounded to 0.01° (see 'coordinates'); never for towns or custom locations. Distances from the place, model identity, run, valid and lead times, selection method, missing fields and per-value provenance are kept.

| Feed | Availability | Retrieved (AEST) | Age (min) | Freshness | Saved copy | Note |
| --- | --- | --- | --- | --- | --- | --- |
| Official warnings (BOM and Queensland Government) | cached | Sun 27 Dec 2026 14:02 AEST | 8 | age only (the app has no freshness rule for this feed) | no | — |
| Station observations (BOM) | cached | Sun 27 Dec 2026 14:02 AEST | 8 | age only (the app has no freshness rule for this feed) | no | — |
| Severe weather ingredients (app assessment) | cached | Sun 27 Dec 2026 14:02 AEST | 8 | fresh (rule: the app shows a saved copy for at most 180 minutes) | no | — |
| Atmospheric parameters (models) | cached | Sun 27 Dec 2026 14:02 AEST | 8 | fresh (rule: the app shows a saved copy for at most 180 minutes) | no | — |
| Today's model forecast (app) | cached | Sun 27 Dec 2026 14:02 AEST | 8 | age only (the app has no freshness rule for this feed) | no | — |
| 7-day model outlook (app) | cached | Sun 27 Dec 2026 14:02 AEST | 8 | fresh (rule: the app shows a saved copy for at most 720 minutes) | no | — |
| At-a-glance summary (app) | cached | Sun 27 Dec 2026 14:02 AEST | 8 | fresh (rule: the app shows a saved copy for at most 120 minutes) | no | — |
| Official BOM forecast | cached | Sun 27 Dec 2026 14:02 AEST | 8 | fresh (rule: the app shows a saved copy for at most 1440 minutes) | no | — |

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

Source: Official warning feed available and read. No matching warning was found for Toowoomba among the entries retrieved (this is not confirmation that no warning exists). Entries by lifecycle: 4 active, local coverage unverified; 1 active elsewhere; 1 final or cancellation notice(s); 2 expired. Warning information as retrieved Sun 27 Dec 2026 14:02 AEST (8 minutes before the snapshot); warnings issued since then are not included. Checked 2026-12-27T04:01:51.148Z; currency judged at the snapshot reference time 2026-12-27T04:10:00Z.

Retrieval by issuer: Bureau of Meteorology: retrieved (6 entries); Queensland Government disaster-warning feed: retrieved (2 entries).

Relevant to this place: no matching entry among those retrieved (not confirmation that no warning exists).

Active per the source; whether it covers this place cannot be established from the feed: 4.

- 27/13:58 EST Tropical Cyclone Forecast Track Map – Qld — Bureau of Meteorology; not matched; currency: not verifiable (no expiry in the feed, so currency cannot be verified (source validity: current_status_not_verified)); issued 2026-12-27T03:58:31.000Z; https://reg.bom.gov.au/products/IDQ65002.shtml The feed gives only a title naming Queensland as a whole or no area, so a text search cannot show whether it covers this place. Check the official warning text.
- 27/13:55 EST Tropical Cyclone Advice — Bureau of Meteorology; not matched; currency: not verifiable (no expiry in the feed, so currency cannot be verified (source validity: current_status_not_verified)); issued 2026-12-27T03:55:13.000Z; https://reg.bom.gov.au/cgi-bin/wrap_fwo.pl?IDQ20023.html The feed gives only a title naming Queensland as a whole or no area, so a text search cannot show whether it covers this place. Check the official warning text.
- 27/11:18 EST Marine Wind Warning Summary for Queensland — Bureau of Meteorology; not matched; currency: not verifiable (no expiry in the feed, so currency cannot be verified (source validity: current_status_not_verified)); issued 2026-12-27T01:18:39.000Z; https://reg.bom.gov.au/qld/warnings/marinewind.shtml The feed gives only a title naming Queensland as a whole or no area, so a text search cannot show whether it covers this place. Check the official warning text.
- 26/13:10 EST Heatwave Warning (QLD) — Bureau of Meteorology; not matched; currency: not verifiable (no expiry in the feed, so currency cannot be verified (source validity: current_status_not_verified)); issued 2026-12-26T03:10:33.000Z; https://reg.bom.gov.au/qld/warnings/heatwave.shtml The feed gives only a title naming Queensland as a whole or no area, so a text search cannot show whether it covers this place. Check the official warning text.

Active per the source, for an area the feed names elsewhere: 1.

- 27/12:06 EST Flood Watch for parts of the Eastern Cape York Peninsula and North Tropical Coast — Bureau of Meteorology; not matched; currency: not verifiable (no expiry in the feed, so currency cannot be verified (source validity: current_status_not_verified)); issued 2026-12-27T02:06:54.000Z; https://reg.bom.gov.au/cgi-bin/wrap_fwo.pl?IDQ20900.html

Final notice or cancellation (ends the named warning; not an all-clear): 1.

- 26/10:24 EST Final Flood Warning for the Mary River — Bureau of Meteorology; not matched; currency: not current (final or cancellation notice (source validity: final_or_cancellation_notice)); issued 2026-12-26T00:24:39.000Z; https://reg.bom.gov.au/qld/warnings/flood/mary-river.shtml A final or cancellation notice from Bureau of Meteorology. It ends the warning it names; it is not an all-clear for other hazards, other areas or later warnings.

Expired: past its stated expiry at the snapshot time: 2.

- WATCH AND ACT - MONITOR CONDITIONS - Burdekin LGA - Flood - Issued at 5:00pm, Saturday 21 February 2026 — Queensland Government disaster-warning feed; not matched; currency: not current (past its stated expiry 2026-02-22T17:00:00+10:00 at the snapshot time); issued 2026-02-21T07:00:00.000Z; expires 2026-02-22T17:00:00+10:00; https://www.disaster.qld.gov.au/ Past its stated expiry at the snapshot time; listed for completeness, not as a current warning.
- ADVICE - DO NOT ENTER FLOOD WATER - Croydon (LGA) - Flood - Issued at 9:45am, Thursday 19 February 2026 — Queensland Government disaster-warning feed; not matched; currency: not current (past its stated expiry 2026-02-20T09:45:00+10:00 at the snapshot time); issued 2026-02-18T23:45:00.000Z; expires 2026-02-20T09:45:00+10:00; https://www.disaster.qld.gov.au/ Past its stated expiry at the snapshot time; listed for completeness, not as a current warning.

Each entry has one lifecycle state, derived from its source validity, stated expiry, relevance and area information (the same fields the app uses). Active means active per the source; BOM entries state no expiry, so their currency is not independently verifiable. Expired, final, superseded and test entries are never counted as current warnings. Source availability is reported separately in 'source'.

Issuers in the feed: Bureau of Meteorology: 6; Queensland Government disaster-warning feed: 2.

Warning currency is not independently verifiable for entries without a stated expiry (BOM RSS entries have none); they are listed, not hidden. Warnings are reproduced as issued, each with its own issuer, relevance and currency. Relevance and currency are separate: a relevant warning whose expiry cannot be verified stays listed with the relevant ones. Currency is judged at the snapshot reference time. Official warnings are separate from the app's own classes. 'no_match_in_retrieved_entries' (true, false, or null when the feed was not read) describes only the entries retrieved; 'confirms_no_warnings_exist' is always false: an export can never confirm that no warning exists. Entries of unknown relevance are listed with the relevant ones. Official pages: https://www.bom.gov.au/qld/warnings/, https://www.disaster.qld.gov.au/current-warnings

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
| Rain since 9 am | 0 mm (since 9 am AEST on 2026-12-27 (9 am today at the reading time); a running total, not an hourly rate) |
| MSL pressure | 1015.1 hPa |

Note: rain_since_9am_mm is a running 9 am local total, NOT a per-hour rain rate; resets daily at 9 am

Station setting: not stated by the source.

Timing rule: Compared with model values only within 3 h of a local model valid time and with a station within 25 km. Current conditions only: the observation is 29.5 h before the nearest model valid time at the place (Mon 28 Dec 2026 19:00 AEST). It describes now, not the forecast time.

Station readings and the Worker's observation-to-model comparison. The comparison's valid time and station-to-point distance are not supplied by the source and are marked so.

| Station | Observed (UTC) | Temp °C | Dew point °C | Wind direction | Wind km/h | Gust km/h | Rain since 9 am mm (running total) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Toowoomba | 2026-12-27T03:30:00Z | 28.9 | 17.4 | ESE | 4 | 9 | 0 |
| Oakey Aero | 2026-12-27T03:30:00Z | 31.5 | 13.7 | ESE | 13 | 20 | 0 |
| Dalby Airport | 2026-12-27T03:30:00Z | 32.7 | 13.8 | N | 15 | 24 | 0 |
| Warwick | 2026-12-27T03:30:00Z | 31 | 13.3 | SW | 6 | 20 | 0 |
| Gatton | 2026-12-27T03:30:00Z | 32.6 | 15.1 | ESE | 6 | 11 | 0 |

Observation-to-model comparison: The Worker compares the reading with each model's value for the current hour at its check time, at the sampled point nearest the station (Worker method, severe.js). Valid time: not supplied by the source. Station-to-point distance: not supplied by the source.

| Station | Compared point | Model | Model run (UTC) | Model temp °C | Model dew point °C | Obs − model dew point °C |
| --- | --- | --- | --- | --- | --- | --- |
| Toowoomba | Toowoomba | ecmwf_ifs025 | 2026-12-26T18:00:00.000Z | 29.4 | 14 | 3.4 |
| Toowoomba | Toowoomba | ncep_gfs_seamless | 2026-12-26T18:00:00.000Z | 31.7 | 11 | 6.4 |
| Toowoomba | Toowoomba | dwd_icon_global | 2026-12-26T18:00:00.000Z | 29.7 | 15.4 | 2 |
| Toowoomba | Toowoomba | ukmo_global_deterministic_10km | 2026-12-26T18:00:00.000Z | 28 | 14.6 | 2.8 |
| Oakey Aero | Toowoomba | ecmwf_ifs025 | 2026-12-26T18:00:00.000Z | 29.4 | 14 | -0.3 |
| Oakey Aero | Toowoomba | ncep_gfs_seamless | 2026-12-26T18:00:00.000Z | 31.7 | 11 | 2.7 |
| Oakey Aero | Toowoomba | dwd_icon_global | 2026-12-26T18:00:00.000Z | 29.7 | 15.4 | -1.7 |
| Oakey Aero | Toowoomba | ukmo_global_deterministic_10km | 2026-12-26T18:00:00.000Z | 28 | 14.6 | -0.9 |
| Dalby Airport | Dalby | ecmwf_ifs025 | 2026-12-26T18:00:00.000Z | 32.2 | 14.8 | -1 |
| Dalby Airport | Dalby | ncep_gfs_seamless | 2026-12-26T18:00:00.000Z | 34.4 | 8.2 | 5.6 |
| Dalby Airport | Dalby | dwd_icon_global | 2026-12-26T18:00:00.000Z | 34.3 | 14.2 | -0.4 |
| Dalby Airport | Dalby | ukmo_global_deterministic_10km | 2026-12-26T18:00:00.000Z | 34.2 | 9.5 | 4.3 |
| Warwick | Warwick | ecmwf_ifs025 | 2026-12-26T18:00:00.000Z | 31.5 | 12.3 | 1 |
| Warwick | Warwick | ncep_gfs_seamless | 2026-12-26T18:00:00.000Z | 33.6 | 9.6 | 3.7 |
| Warwick | Warwick | dwd_icon_global | 2026-12-26T18:00:00.000Z | 31.9 | 13.1 | 0.2 |
| Warwick | Warwick | ukmo_global_deterministic_10km | 2026-12-26T18:00:00.000Z | 30.2 | 13.5 | -0.2 |
| Gatton | Gatton | ecmwf_ifs025 | 2026-12-26T18:00:00.000Z | 32.6 | 14.7 | 0.4 |
| Gatton | Gatton | ncep_gfs_seamless | 2026-12-26T18:00:00.000Z | 33.5 | 14.5 | 0.6 |
| Gatton | Gatton | dwd_icon_global | 2026-12-26T18:00:00.000Z | 32.1 | 17.9 | -2.8 |
| Gatton | Gatton | ukmo_global_deterministic_10km | 2026-12-26T18:00:00.000Z | 32.4 | 15 | 0.1 |

## App assessment (internally generated; not an official warning)

SEQ Weather app (experimental, internally generated; not an official warning). Method 1.0.0-experimental, checked 2026-12-27T04:01:07.647Z, window 2026-12-27T14:00 to 2026-12-29T14:00 AEST.

What could happen (app): A few storm ingredients are present, but storms may not form.

Period that matters (app): Mon evening (6 pm–midnight). Where: Similar across the sampled area

| Hazard | App class | Models requested / responding / classified | Exact class agreement | Reaching at least the class (Worker count) | Class distribution (by_model, regional maximum) | Insufficient information (not counted) |
| --- | --- | --- | --- | --- | --- | --- |
| Thunderstorm development | Some supportive ingredients | 4 / 4 / 4 | 3 of 4 | 4 | Elevated potential ncep_gfs_seamless; Some supportive ingredients dwd_icon_global, ecmwf_ifs025, ukmo_global_deterministic_10km | none |
| Organised severe thunderstorms | Some supportive ingredients | 4 / 4 / 4 | 4 of 4 | 4 | Some supportive ingredients dwd_icon_global, ecmwf_ifs025, ncep_gfs_seamless, ukmo_global_deterministic_10km | none |
| Large hail environment | Limited evidence | 4 / 4 / 4 | 4 of 4 | 4 | Limited evidence dwd_icon_global, ecmwf_ifs025, ncep_gfs_seamless, ukmo_global_deterministic_10km | none |
| Damaging wind environment | Some supportive ingredients | 4 / 4 / 4 | 4 of 4 | 4 | Some supportive ingredients dwd_icon_global, ecmwf_ifs025, ncep_gfs_seamless, ukmo_global_deterministic_10km | none |
| Heavy rain / flash flooding | Some supportive ingredients | 4 / 4 / 2 | 2 of 2 | 2 | Insufficient information dwd_icon_global, ukmo_global_deterministic_10km; Some supportive ingredients ecmwf_ifs025, ncep_gfs_seamless | dwd_icon_global, ukmo_global_deterministic_10km |

Large hail environment: At the lowest class every model with a classification at the point reaches it, so this count equals the number of models classified there: it is not evidence of agreement on any hazard.

Heavy rain / flash flooding: 2 model(s) reach at least 'Some supportive ingredients' at a sampled point where the combined class occurs. Higher classes count as support; this is not exact class agreement. Models providing precipitable water (total_column_integrated_water_vapour): ecmwf_ifs025, ncep_gfs_seamless; not providing: dwd_icon_global, ukmo_global_deterministic_10km. From each model's field coverage. A model that does not supply the ingredient is neither agreement nor disagreement.

Worker support count: Models whose own class reaches AT LEAST the combined class at a sampled point where the combined class occurs. Any sampled point (regional), not necessarily the place; not exact class agreement; not proof of the same hour. Regional class distribution: by_model: each model's highest class across the sampled area and window (regional maximum), not a local or time-aligned class. Local common-hour agreement: not assessed: the Worker gives no per-model class at the local common hour. Time-aligned agreement: not available from the payload.

App confidence label: Moderate (4 models available, models broadly agree). Classes, support counts and the confidence label are supplied by the app's Worker exactly as shown in the app; their scope is stated beside them. Matching regional maximum classes are not exact spatial and temporal model agreement. They are not probabilities and are not calibrated.

Experimental assessment of the forecast environment. It is not a warning or a probability, and it does not say storms will occur. BOM warnings always take precedence.

## Severe weather structure

### 1. Potential storm initiation

- CAPE 1180 J/kg — NOAA GFS (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's 'elevated' class (1000) for instability.
- 700 hPa vertical velocity 0.17 m/s — NOAA GFS (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's ascent value (0.05 m/s).
- Model rain 2.3 mm/h at this hour — NOAA GFS (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's model-rain signal (0.5 mm).
- CAPE 2400 J/kg — UK Met Office Global 10 km (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's 'strong' class (2000) for instability.
- CAPE 2030 J/kg — ECMWF IFS 0.25° (regional pick: Gatton, 30 km away, valid Mon 28 Dec 2026 20:00 AEST): at or above the app's 'strong' class (2000) for instability.
- CAPE 1300 J/kg — DWD ICON Global (regional pick: Gatton, 32.7 km away, valid Mon 28 Dec 2026 18:00 AEST): at or above the app's 'elevated' class (1000) for instability.
- CAPE parcel type is not stated by the provider (surface-based or most-unstable) and may differ between models.
- CIN is shown with the provider's own sign; sign conventions differ between models, so inhibition strength is compared as |CIN|. The parcel definition is not stated.
- Observation: Current conditions only: the observation is 29.5 h before the nearest model valid time at the place (Mon 28 Dec 2026 19:00 AEST). It describes now, not the forecast time.
- Official forecast wording: 2026-12-28: the official town forecast for Toowoomba mentions thunderstorms. The app's development class is 'Some supportive ingredients'. Not a contradiction.
- Official forecast wording: 2026-12-29: The official town forecast for Toowoomba does not explicitly mention thunderstorms; the official Darling Downs and Granite Belt district forecast does ("The chance of a thunderstorm in the afternoon and evening."). The app's development class is 'Some supportive ingredients'. Not a contradiction.

### 2. Potential organisation if storms form

- Deep-layer shear (0–6 km) 49.7 km/h — NOAA GFS (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Deep-layer shear (0–6 km) 37.1 km/h — UK Met Office Global 10 km (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Deep-layer shear (0–6 km) 38 km/h — ECMWF IFS 0.25° (regional pick: Gatton, 30 km away, valid Mon 28 Dec 2026 20:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Deep-layer shear (0–6 km) 40.6 km/h — DWD ICON Global (regional pick: Gatton, 32.7 km away, valid Mon 28 Dec 2026 18:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- 10 m–850 hPa bulk vector shear spans a variable height above ground and is not 0–1 km shear.
- The 10 m–500 hPa wind difference is not 0–6 km shear.
- Organisation applies only if storms form; it says nothing about whether they form.

### 3. Available hazard-relevant ingredients

Hail:

- Freezing level 4102 m above ground — NOAA GFS (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or below the app's favourable limit (4300 m AGL), so less depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.
- Freezing level 4039 m above ground — UK Met Office Global 10 km (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or below the app's favourable limit (4300 m AGL), so less depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.
- 700–500 hPa lapse rate 6.03 °C/km — NOAA GFS (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700–500 hPa lapse rate 5.96 °C/km — UK Met Office Global 10 km (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700–500 hPa lapse rate 6.25 °C/km — ECMWF IFS 0.25° (regional pick: Gatton, 30 km away, valid Mon 28 Dec 2026 20:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Freezing level 4573 m above ground — ECMWF IFS 0.25° (regional pick: Gatton, 30 km away, valid Mon 28 Dec 2026 20:00 AEST): above the app's favourable limit (4300 m AGL), so more depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.
- 700–500 hPa lapse rate 5.95 °C/km — DWD ICON Global (regional pick: Gatton, 32.7 km away, valid Mon 28 Dec 2026 18:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- Freezing level 4540 m above ground — DWD ICON Global (regional pick: Gatton, 32.7 km away, valid Mon 28 Dec 2026 18:00 AEST): above the app's favourable limit (4300 m AGL), so more depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.
- Hail-growth-zone parameters: not supplied by the operational feeds in this snapshot.

Heavy rain:

- Precipitable water 44.8 mm — NOAA GFS (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's 'elevated' class (40) for heavy rain.
- Precipitable water 45.2 mm — ECMWF IFS 0.25° (regional pick: Gatton, 30 km away, valid Mon 28 Dec 2026 20:00 AEST): at or above the app's 'elevated' class (40) for heavy rain.

Wind:

- 700 hPa wind 13.4 km/h — NOAA GFS (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- 700 hPa wind 11.8 km/h — UK Met Office Global 10 km (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- 700 hPa wind 7.2 km/h — ECMWF IFS 0.25° (regional pick: Gatton, 30 km away, valid Mon 28 Dec 2026 20:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- 700 hPa wind 7.5 km/h — DWD ICON Global (regional pick: Gatton, 32.7 km away, valid Mon 28 Dec 2026 18:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.

Ingredients only; not hazard predictions. Official warnings take precedence.

### 4. Factors potentially limiting development

- 700–500 hPa lapse rate 6.03 °C/km — NOAA GFS (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700 hPa wind 13.4 km/h — NOAA GFS (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- 700–500 hPa lapse rate 5.96 °C/km — UK Met Office Global 10 km (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700 hPa wind 11.8 km/h — UK Met Office Global 10 km (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- 700–500 hPa lapse rate 6.25 °C/km — ECMWF IFS 0.25° (regional pick: Gatton, 30 km away, valid Mon 28 Dec 2026 20:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700 hPa wind 7.2 km/h — ECMWF IFS 0.25° (regional pick: Gatton, 30 km away, valid Mon 28 Dec 2026 20:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- Freezing level 4573 m above ground — ECMWF IFS 0.25° (regional pick: Gatton, 30 km away, valid Mon 28 Dec 2026 20:00 AEST): above the app's favourable limit (4300 m AGL), so more depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.
- 700–500 hPa lapse rate 5.95 °C/km — DWD ICON Global (regional pick: Gatton, 32.7 km away, valid Mon 28 Dec 2026 18:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700 hPa wind 7.5 km/h — DWD ICON Global (regional pick: Gatton, 32.7 km away, valid Mon 28 Dec 2026 18:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- Freezing level 4540 m above ground — DWD ICON Global (regional pick: Gatton, 32.7 km away, valid Mon 28 Dec 2026 18:00 AEST): above the app's favourable limit (4300 m AGL), so more depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.

### 5. Unresolved uncertainty

- The app reports model disagreement for development: single_model, models ncep_gfs_seamless.
- Most-supportive picks that coincide at the place and hour (selectively sampled maxima) fall in different app classes for CAPE: NOAA GFS 1180 (elevated); UK Met Office Global 10 km 2400 (strong). Comparability: provider CAPE: the parcel definition (surface-based or most-unstable) is not stated and may differ between models.
- UK Met Office Global 10 km (most-supportive pick at the place): unavailable — Lifted index, Precipitable water.
- Local common-hour model evidence (Worker local_evidence) is not in this feed, so no time-aligned local comparison is available.
- Storm-relative helicity: Needs a defensible storm motion and a finely resolved 0–3 km wind profile; pressure levels here are too coarse (only 850 and 700 hPa below 3 km).
- Downdraft CAPE: Not supplied by the providers used.
- Radar-derived storm motion: Radar images are not analysed.
- Surface boundaries and fronts: Not supplied as a field. Only hinted at by regional differences in dew point and wind.
- Lightning: No free lightning feed is used.
- Hail-growth-zone parameters: not supplied by the operational feeds in this snapshot.
- Missing information is not evidence for or against any weather event.
- Most-supportive picks are each model's own most supportive hour and point in the sampled area. They are selectively sampled maxima: not one common hour, not representative conditions at the place, and they can change between exports without any change in the forecast.
- Approximate values (as labelled by the source): 10 m–500 hPa wind difference, 10 m–850 hPa bulk vector shear, Cloud base estimate (above ground), Mean wind 850–300 hPa.

## Model evidence by category

- Local common hour: not in this feed (Worker local_evidence is not deployed); no time-aligned local comparison is available
- Most-supportive pick at the place: a model's own most supportive hour and point, when that point is the place itself: a selectively sampled maximum, not representative simultaneous local conditions
- Regional pick: a model's own most supportive hour and point elsewhere in the sampled area; describes that place, never local agreement

Alignment: 2 models' most-supportive picks fall at Toowoomba at the same hour (Mon 28 Dec 2026 19:00 AEST). The alignment is factual, but each value is that model's selectively sampled maximum: it does not establish representative conditions at Toowoomba through the forecast period.

### NOAA GFS — most-supportive pick at the place (Toowoomba)

Distance 4.9 km; grid cell centre -27.59, 151.99 (rounded 0.01°); elevation 598 m (90 m DEM, not model terrain); run Sun 27 Dec 2026 04:00 AEST; valid Mon 28 Dec 2026 19:00 AEST; lead 39 h; selection evidence.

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
| 10 m–500 hPa wind difference | 43.5 km/h (23.5 kt) | approximate (source: approximation) | 10 m to the 500 hPa level; NOT 0–6 km shear | 10 m to 500 hPa vector difference; NOT 0–6 km shear |
| 10 m–850 hPa bulk vector shear | 5.3 km/h (2.9 kt) | approximate (source: approximation) | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear; layer about 1 km deep | 10 m to 850 hPa vector difference over 1 km above ground |
| Freezing level (above ground) | 4102 m | derived (source: direct) | height of 0 °C above ground level (AGL) | provider freezing level minus ground height |
| Cloud base estimate (above ground) | 525 m above ground | approximate (source: estimated) | above ground level (AGL), from 2 m temperature and dew point | ≈125 m × (T − Td) (Espy) |
| Mean wind 850–300 hPa | 22.9 km/h from 284° (west-northwest) | approximate (source: estimated) | mean of the 850, 700, 500 and 300 hPa winds | mean of 850, 700, 500, 300 hPa winds; storms often move near this, deviant storms do not |
| 700 hPa wind | 13.4 km/h (7.2 kt) | direct | 700 hPa pressure level | — |
| 300 hPa wind | 90.7 km/h (49 kt) | direct | 300 hPa pressure level | — |
| 700 hPa vertical velocity | 0.17 m/s | direct | 700 hPa pressure level; positive = upward (provider) | provider vertical velocity; positive = upward (checked against model rain, 15 Nov 2026) |
| Model rain | 2.3 mm/h | direct | grid-cell rain at this hour; not a storm rain rate | grid-cell rain, not a storm rain rate |

Comparison key: ncep_gfs_seamless | run 2026-12-26T18:00:00.000Z | valid 2026-12-28T19:00 | Toowoomba

### UK Met Office Global 10 km — most-supportive pick at the place (Toowoomba)

Distance 6.1 km; grid cell centre -27.56, 152.02 (rounded 0.01°); elevation 598 m (90 m DEM, not model terrain); run Sun 27 Dec 2026 04:00 AEST; valid Mon 28 Dec 2026 19:00 AEST; lead 39 h; selection evidence.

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
| 10 m–500 hPa wind difference | 43 km/h (23.2 kt) | approximate (source: approximation) | 10 m to the 500 hPa level; NOT 0–6 km shear | 10 m to 500 hPa vector difference; NOT 0–6 km shear |
| 10 m–850 hPa bulk vector shear | 7.2 km/h (3.9 kt) | approximate (source: approximation) | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear; layer about 1 km deep | 10 m to 850 hPa vector difference over 1 km above ground |
| Freezing level (above ground) | 4039 m | calculated | height of 0 °C above ground level (AGL) | 0 °C height interpolated between 850–500 hPa, minus ground height |
| Cloud base estimate (above ground) | 425 m above ground | approximate (source: estimated) | above ground level (AGL), from 2 m temperature and dew point | ≈125 m × (T − Td) (Espy) |
| Mean wind 850–300 hPa | 25.3 km/h from 277° (west) | approximate (source: estimated) | mean of the 850, 700, 500 and 300 hPa winds | mean of 850, 700, 500, 300 hPa winds; storms often move near this, deviant storms do not |
| 700 hPa wind | 11.8 km/h (6.4 kt) | direct | 700 hPa pressure level | — |
| 300 hPa wind | 81.6 km/h (44.1 kt) | direct | 300 hPa pressure level | — |
| 700 hPa vertical velocity | 0.04 m/s | direct | 700 hPa pressure level; positive = upward (provider) | provider vertical velocity; positive = upward (checked against model rain, 15 Nov 2026) |
| Model rain | 0 mm/h | direct | grid-cell rain at this hour; not a storm rain rate | grid-cell rain, not a storm rain rate |

Comparison key: ukmo_global_deterministic_10km | run 2026-12-26T18:00:00.000Z | valid 2026-12-28T19:00 | Toowoomba

### ECMWF IFS 0.25° — regional most-supportive pick (Gatton)

Distance 30 km; grid cell centre -27.5, 152.25 (rounded 0.01°); elevation 110 m (90 m DEM, not model terrain); run Sun 27 Dec 2026 04:00 AEST; valid Mon 28 Dec 2026 20:00 AEST; lead 40 h; selection evidence.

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
| 10 m–500 hPa wind difference | 37.4 km/h (20.2 kt) | approximate (source: approximation) | 10 m to the 500 hPa level; NOT 0–6 km shear | 10 m to 500 hPa vector difference; NOT 0–6 km shear |
| 10 m–850 hPa bulk vector shear | 9.7 km/h (5.2 kt) | approximate (source: approximation) | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear; layer about 1.4 km deep | 10 m to 850 hPa vector difference over 1.4 km above ground |
| Freezing level (above ground) | 4573 m | calculated | height of 0 °C above ground level (AGL) | 0 °C height interpolated between 850–500 hPa, minus ground height |
| Cloud base estimate (above ground) | 375 m above ground | approximate (source: estimated) | above ground level (AGL), from 2 m temperature and dew point | ≈125 m × (T − Td) (Espy) |
| Mean wind 850–300 hPa | 24.9 km/h from 281° (west) | approximate (source: estimated) | mean of the 850, 700, 500 and 300 hPa winds | mean of 850, 700, 500, 300 hPa winds; storms often move near this, deviant storms do not |
| 700 hPa wind | 7.2 km/h (3.9 kt) | direct | 700 hPa pressure level | — |
| 300 hPa wind | 83.1 km/h (44.9 kt) | direct | 300 hPa pressure level | — |
| 700 hPa vertical velocity | -0.01 m/s | direct | 700 hPa pressure level; positive = upward (provider) | provider vertical velocity; positive = upward (checked against model rain, 15 Nov 2026) |
| Model rain | 0 mm/h | direct | grid-cell rain at this hour; not a storm rain rate | grid-cell rain, not a storm rain rate |

Comparison key: ecmwf_ifs025 | run 2026-12-26T18:00:00.000Z | valid 2026-12-28T20:00 | Gatton

### DWD ICON Global — regional most-supportive pick (Gatton)

Distance 32.7 km; grid cell centre -27.61, 152.28 (rounded 0.01°); elevation 110 m (90 m DEM, not model terrain); run Sun 27 Dec 2026 04:00 AEST; valid Mon 28 Dec 2026 18:00 AEST; lead 38 h; selection evidence.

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
| 10 m–500 hPa wind difference | 40.5 km/h (21.9 kt) | approximate (source: approximation) | 10 m to the 500 hPa level; NOT 0–6 km shear | 10 m to 500 hPa vector difference; NOT 0–6 km shear |
| 10 m–850 hPa bulk vector shear | 6 km/h (3.2 kt) | approximate (source: approximation) | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear; layer about 1.4 km deep | 10 m to 850 hPa vector difference over 1.4 km above ground |
| Freezing level (above ground) | 4540 m | derived (source: direct) | height of 0 °C above ground level (AGL) | provider freezing level minus ground height |
| Cloud base estimate (above ground) | 1013 m above ground | approximate (source: estimated) | above ground level (AGL), from 2 m temperature and dew point | ≈125 m × (T − Td) (Espy) |
| Mean wind 850–300 hPa | 36.5 km/h from 302° (west-northwest) | approximate (source: estimated) | mean of the 850, 700, 500 and 300 hPa winds | mean of 850, 700, 500, 300 hPa winds; storms often move near this, deviant storms do not |
| 700 hPa wind | 7.5 km/h (4 kt) | direct | 700 hPa pressure level | — |
| 300 hPa wind | 135.7 km/h (73.3 kt) | direct | 300 hPa pressure level | — |
| 700 hPa vertical velocity | not available | unavailable | 700 hPa pressure level; positive = upward (provider) | provider vertical velocity; positive = upward (checked against model rain, 15 Nov 2026) |
| Model rain | 0 mm/h | direct | grid-cell rain at this hour; not a storm rain rate | grid-cell rain, not a storm rain rate |

Comparison key: dwd_icon_global | run 2026-12-26T18:00:00.000Z | valid 2026-12-28T18:00 | Gatton

Comparing values between exports or records: (1) same model, initialisation, valid time and point = the same forecast value; (2) same model, point and valid time from a different initialisation = forecast evolution between runs (a legitimate comparison); (3) a different valid time or point = a different selection, not a change in the forecast; (4) different models at the same point and time = an inter-model comparison, subject to each parameter's comparability. Each record's comparison_key gives model, initialisation, valid time and point.

Distances are from the place centre in the Worker's geography to each model grid point (great-circle, one decimal). Elevations are Open-Meteo's 90 m digital elevation model at the requested point (its statistical downscaling target), not the model's own terrain. Lead time = valid time − model initialisation, in hours. Heights are marked above ground level (AGL) or above mean sea level (ASL). Deep-layer shear (0–6 km) and 10 m–850 hPa bulk vector shear are different quantities; 10 m–850 hPa shear is never 0–1 km shear.

## Local hourly series at the place (descriptive model output)

The cached severe response has no local hourly series (Worker local_series is not deployed). No hourly evolution at the place can be shown.

### Cloud cover and pressure (At a Glance request, place grid point)

The cached At a Glance response has no investigation_surface block (Worker change not deployed).

## Snapshot changes between stored and current model evidence (on this device)

No current local hourly series, so no snapshot comparison.

Compared only when model and source, grid identity (provider grid cell and elevation, checked on the device), valid time, parameter definition, unit, temporal accumulation, value type, calculation method and version all match, and the stored snapshot is older. The source does not state which run each value came from (a live series may combine runs), so differences are described as snapshot changes, never as a model-run revision; a run-to-run claim needs per-value run provenance. A changed retrieval time alone is not a revision. Where grid identity is uncertain (a product that combines grids), changes are indicative, not an exact grid-level comparison. Interpolated hours are not independent evidence: each change says how many compared hours were native. Changes are current − previous, descriptive only: not skill, probability or a trend forecast.

## Model spread (time-aligned evidence at the place only)

Range across most-supportive picks that coincide at the place and hour: selectively sampled maxima, not representative local conditions. A spread is not a probability; regional picks are excluded; each item states its comparability.

| Quantity | Models | Min | Max | Range | Unit | Signed values | Comparability |
| --- | --- | --- | --- | --- | --- | --- | --- |
| CAPE | 2 | 1180 | 2400 | 1220 | J/kg | — | no method note from the source; provider CAPE: the parcel definition (surface-based or most-unstable) is not stated and may differ between models |
| \|CIN\| (inhibition magnitude; provider sign conventions differ) | 2 | 32 | 93 | 61 | J/kg | NOAA GFS 32, UK Met Office Global 10 km -93 | same method; provider CIN: sign conventions differ between models (compared as magnitude); the parcel definition is not stated |
| 2 m temperature | 2 | 24.1 | 24.3 | 0.2 | °C | — | no method note from the source |
| 2 m dew point | 2 | 20.1 | 20.7 | 0.6 | °C | — | no method note from the source |
| 850 hPa dew point | 2 | 12.1 | 14.9 | 2.8 | °C | — | no method note from the source |
| 700–500 hPa lapse rate | 2 | 5.96 | 6.03 | 0.07 | °C/km | — | same method; same formula for every model |
| Deep-layer shear (0–6 km) | 2 | 37.1 | 49.7 | 12.6 | km/h | — | same method; same calculation for every model, but from each model's own pressure levels (vertical resolution differs) |
| 10 m–500 hPa wind difference | 2 | 43 | 43.5 | 0.5 | km/h | — | same method; approximation; not 0–6 km shear |
| 10 m–850 hPa bulk vector shear | 2 | 5.3 | 7.2 | 1.9 | km/h | — | same method; approximation; the 10 m–850 hPa layer depth varies with terrain and pressure |
| Freezing level (above ground) | 2 | 4039 | 4102 | 63 | m | — | methods differ: provider freezing level minus ground height \| 0 °C height interpolated between 850–500 hPa, minus ground height |
| Cloud base estimate (above ground) | 2 | 425 | 525 | 100 | m above ground | — | same method; estimate from 2 m temperature and dew point |
| 700 hPa wind | 2 | 11.8 | 13.4 | 1.6 | km/h | — | no method note from the source |
| 300 hPa wind | 2 | 81.6 | 90.7 | 9.1 | km/h | — | no method note from the source |
| 700 hPa vertical velocity | 2 | 0.04 | 0.17 | 0.13 | m/s | — | same method |
| Model rain | 2 | 0 | 2.3 | 2.3 | mm/h | — | same method |

## Forecast time blocks (app)

Most important period (app): Mon evening (6 pm–midnight). Six-hour blocks; models commonly misplace storm timing by several hours and location by tens of kilometres.

Assessment window: 2026-12-27T14:00 to 2026-12-29T14:00 AEST (2026-12-27T04:00:00Z to 2026-12-29T04:00:00Z); hourly values are valid before 'to' (the Worker's window is end-exclusive).

| Block | Covered (AEST) | Covered (UTC) | Hours | Horizon | App classes |
| --- | --- | --- | --- | --- | --- |
| Sun afternoon (midday–6 pm) — partly covered: 14:00–18:00 AEST only | Sun 27 Dec 2026 14:00 AEST – Sun 27 Dec 2026 18:00 AEST | 2026-12-27T04:00:00Z – 2026-12-27T08:00:00Z | 4 (partial) | 0–12 h | development Limited evidence; organised Limited evidence; hail Limited evidence; wind Limited evidence; rain Limited evidence |
| Sun evening (6 pm–midnight) | Sun 27 Dec 2026 18:00 AEST – Mon 28 Dec 2026 00:00 AEST | 2026-12-27T08:00:00Z – 2026-12-27T14:00:00Z | 6 | 0–12 h | development Some supportive ingredients; organised Some supportive ingredients; hail Limited evidence; wind Some supportive ingredients; rain Limited evidence |
| Mon overnight (midnight–6 am) | Mon 28 Dec 2026 00:00 AEST – Mon 28 Dec 2026 06:00 AEST | 2026-12-27T14:00:00Z – 2026-12-27T20:00:00Z | 6 | 0–12 h | development Some supportive ingredients; organised Some supportive ingredients; hail Limited evidence; wind Some supportive ingredients; rain Some supportive ingredients |
| Mon morning (6 am–midday) | Mon 28 Dec 2026 06:00 AEST – Mon 28 Dec 2026 12:00 AEST | 2026-12-27T20:00:00Z – 2026-12-28T02:00:00Z | 6 | 12–48 h | development Some supportive ingredients; organised Some supportive ingredients; hail Limited evidence; wind Some supportive ingredients; rain Some supportive ingredients |
| Mon afternoon (midday–6 pm) | Mon 28 Dec 2026 12:00 AEST – Mon 28 Dec 2026 18:00 AEST | 2026-12-28T02:00:00Z – 2026-12-28T08:00:00Z | 6 | 12–48 h | development Some supportive ingredients; organised Some supportive ingredients; hail Limited evidence; wind Some supportive ingredients; rain Some supportive ingredients |
| Mon evening (6 pm–midnight) | Mon 28 Dec 2026 18:00 AEST – Tue 29 Dec 2026 00:00 AEST | 2026-12-28T08:00:00Z – 2026-12-28T14:00:00Z | 6 | 12–48 h | development Some supportive ingredients; organised Some supportive ingredients; hail Limited evidence; wind Some supportive ingredients; rain Some supportive ingredients |
| Tue overnight (midnight–6 am) | Tue 29 Dec 2026 00:00 AEST – Tue 29 Dec 2026 06:00 AEST | 2026-12-28T14:00:00Z – 2026-12-28T20:00:00Z | 6 | 12–48 h | development Some supportive ingredients; organised Some supportive ingredients; hail Limited evidence; wind Some supportive ingredients; rain Some supportive ingredients |
| Tue morning (6 am–midday) | Tue 29 Dec 2026 06:00 AEST – Tue 29 Dec 2026 12:00 AEST | 2026-12-28T20:00:00Z – 2026-12-29T02:00:00Z | 6 | 12–48 h | development Some supportive ingredients; organised Some supportive ingredients; hail Limited evidence; wind Some supportive ingredients; rain Some supportive ingredients |
| Tue afternoon (midday–6 pm) — partly covered: 12:00–14:00 AEST only | Tue 29 Dec 2026 12:00 AEST – Tue 29 Dec 2026 14:00 AEST | 2026-12-29T02:00:00Z – 2026-12-29T04:00:00Z | 2 (partial) | 12–48 h | development Some supportive ingredients; organised Some supportive ingredients; hail Limited evidence; wind Some supportive ingredients; rain Some supportive ingredients |

A partly covered block's class describes only its covered hours; nothing is extrapolated to hours outside the assessment window.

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

- CAPE 1180 J/kg — NOAA GFS (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's 'elevated' class (1000) for instability.
- Deep-layer shear (0–6 km) 49.7 km/h — NOAA GFS (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Precipitable water 44.8 mm — NOAA GFS (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's 'elevated' class (40) for heavy rain.
- Freezing level 4102 m above ground — NOAA GFS (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or below the app's favourable limit (4300 m AGL), so less depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.
- 700 hPa vertical velocity 0.17 m/s — NOAA GFS (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's ascent value (0.05 m/s).
- Model rain 2.3 mm/h at this hour — NOAA GFS (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's model-rain signal (0.5 mm).
- CAPE 2400 J/kg — UK Met Office Global 10 km (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's 'strong' class (2000) for instability.
- Deep-layer shear (0–6 km) 37.1 km/h — UK Met Office Global 10 km (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Freezing level 4039 m above ground — UK Met Office Global 10 km (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or below the app's favourable limit (4300 m AGL), so less depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.
- CAPE 2030 J/kg — ECMWF IFS 0.25° (regional pick: Gatton, 30 km away, valid Mon 28 Dec 2026 20:00 AEST): at or above the app's 'strong' class (2000) for instability.
- Deep-layer shear (0–6 km) 38 km/h — ECMWF IFS 0.25° (regional pick: Gatton, 30 km away, valid Mon 28 Dec 2026 20:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Precipitable water 45.2 mm — ECMWF IFS 0.25° (regional pick: Gatton, 30 km away, valid Mon 28 Dec 2026 20:00 AEST): at or above the app's 'elevated' class (40) for heavy rain.
- CAPE 1300 J/kg — DWD ICON Global (regional pick: Gatton, 32.7 km away, valid Mon 28 Dec 2026 18:00 AEST): at or above the app's 'elevated' class (1000) for instability.
- Deep-layer shear (0–6 km) 40.6 km/h — DWD ICON Global (regional pick: Gatton, 32.7 km away, valid Mon 28 Dec 2026 18:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.

### Limiting evidence

- 700–500 hPa lapse rate 6.03 °C/km — NOAA GFS (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700 hPa wind 13.4 km/h — NOAA GFS (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- 700–500 hPa lapse rate 5.96 °C/km — UK Met Office Global 10 km (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700 hPa wind 11.8 km/h — UK Met Office Global 10 km (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- 700–500 hPa lapse rate 6.25 °C/km — ECMWF IFS 0.25° (regional pick: Gatton, 30 km away, valid Mon 28 Dec 2026 20:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700 hPa wind 7.2 km/h — ECMWF IFS 0.25° (regional pick: Gatton, 30 km away, valid Mon 28 Dec 2026 20:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- Freezing level 4573 m above ground — ECMWF IFS 0.25° (regional pick: Gatton, 30 km away, valid Mon 28 Dec 2026 20:00 AEST): above the app's favourable limit (4300 m AGL), so more depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.
- 700–500 hPa lapse rate 5.95 °C/km — DWD ICON Global (regional pick: Gatton, 32.7 km away, valid Mon 28 Dec 2026 18:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700 hPa wind 7.5 km/h — DWD ICON Global (regional pick: Gatton, 32.7 km away, valid Mon 28 Dec 2026 18:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- Freezing level 4540 m above ground — DWD ICON Global (regional pick: Gatton, 32.7 km away, valid Mon 28 Dec 2026 18:00 AEST): above the app's favourable limit (4300 m AGL), so more depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.

### Conflicting evidence

- The app reports model disagreement for development: single_model, models ncep_gfs_seamless.
- Most-supportive picks that coincide at the place and hour (selectively sampled maxima) fall in different app classes for CAPE: NOAA GFS 1180 (elevated); UK Met Office Global 10 km 2400 (strong). Comparability: provider CAPE: the parcel definition (surface-based or most-unstable) is not stated and may differ between models.

### Missing evidence

- UK Met Office Global 10 km (most-supportive pick at the place): unavailable — Lifted index, Precipitable water.
- Local common-hour model evidence (Worker local_evidence) is not in this feed, so no time-aligned local comparison is available.
- Storm-relative helicity: Needs a defensible storm motion and a finely resolved 0–3 km wind profile; pressure levels here are too coarse (only 850 and 700 hPa below 3 km).
- Downdraft CAPE: Not supplied by the providers used.
- Radar-derived storm motion: Radar images are not analysed.
- Surface boundaries and fronts: Not supplied as a field. Only hinted at by regional differences in dew point and wind.
- Lightning: No free lightning feed is used.
- Hail-growth-zone parameters: not supplied by the operational feeds in this snapshot.
- Missing information is not evidence for or against any weather event.

### Data limitations

- Most-supportive picks are each model's own most supportive hour and point in the sampled area. They are selectively sampled maxima: not one common hour, not representative conditions at the place, and they can change between exports without any change in the forecast.
- Freezing level methods differ between models: provider freezing level minus ground height | 0 °C height interpolated between 850–500 hPa, minus ground height.
- Approximate values (as labelled by the source): 10 m–500 hPa wind difference, 10 m–850 hPa bulk vector shear, Cloud base estimate (above ground), Mean wind 850–300 hPa.
- 10 m–850 hPa bulk vector shear spans a variable height above ground and is not 0–1 km shear.
- The 10 m–500 hPa wind difference is not 0–6 km shear.
- CAPE parcel type is not stated by the provider (surface-based or most-unstable) and may differ between models.
- CIN is shown with the provider's own sign; sign conventions differ between models, so inhibition strength is compared as |CIN|. The parcel definition is not stated.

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

## Bureau of Meteorology sources (layer 1 provenance)

| Item | Kind | Product | Published or observed | Retrieved (UTC) | Freshness | Source page |
| --- | --- | --- | --- | --- | --- | --- |
| Town forecast précis: Toowoomba | Forecast issued by Bureau meteorologists | IDQ11295 | 2026-12-27T11:18:37+10:00 | 2026-12-27T04:02:00Z | fresh | https://www.bom.gov.au/places/qld/toowoomba/forecast/ |
| Public district forecast: Darling Downs and Granite Belt | Forecast issued by Bureau meteorologists | IDQ10606 | 2026-12-27T11:21:32+10:00 | 2026-12-27T04:02:00Z | fresh | https://www.bom.gov.au/qld/forecasts/index.shtml |
| Queensland warnings feed (6 Bureau entries in this copy; each entry's product id, issue time and address are in 'official_warnings') | Warning or watch issued by the Bureau | IDZ00056 | 2026-12-27T04:01:51.148Z | 2026-12-27T04:02:00Z | age only (the app has no freshness rule for this feed) | https://www.bom.gov.au/qld/warnings.shtml |
| Station observation: Toowoomba | Measured observation (BOM station) | IDQ60901 | 2026-12-27T03:30:00Z | 2026-12-27T04:02:00Z | age only (the app has no freshness rule for this feed) | https://www.bom.gov.au/products/IDQ60901/IDQ60901.95551.shtml |
| Regional station observations in the severe feed (5 stations; each reading's observation time is in 'observations.regional_stations') | Measured observation (BOM station) | not stated by the source | per station | 2026-12-27T04:02:00Z | fresh | https://www.bom.gov.au/qld/observations/index.shtml |
| Bureau page referenced in the 'warnings' feed (a link, not data) | — | not stated by the source | — | 2026-12-27T04:02:00Z | age only (the app has no freshness rule for this feed) | https://www.bom.gov.au/weather-and-climate/warnings-and-alerts |
| Bureau page referenced in the 'severe' feed (a link, not data) | — | not stated by the source | — | 2026-12-27T04:02:00Z | fresh | https://www.bom.gov.au/qld/warnings/ |

- Bureau observations, meteorologist-issued forecasts and warnings, analyses and ACCESS model output are named as such. App classes, tendencies and comparisons are the app's own (layers 3 and 4) and are never presented as Bureau products or warnings.
- Official warnings are reproduced as published and never modified; an app assessment is never shown as, or worded like, a Bureau warning.
- Bureau of Meteorology material is identified for provenance only. The Bureau has not reviewed, approved or endorsed this app, its diagnostics or its interpretation, and no app class, finding or comparison is a Bureau product.
- The Bureau's attribution image is not included in this build. Its brand and trademark display policy (bom.gov.au/data-access/brand-trademark-display-policy.shtml) must be accepted by the owner before use; until then the app adds no BOM logo or artwork.
- Open question for the Bureau: its brand policy asks third-party apps to attribute through the attribution image rather than added text. The provenance fields here are factual source records for scientific traceability in a personal export; whether they are acceptable alongside, or instead of, the image is to be confirmed with the Bureau before any public release.
- Reuse terms: Bureau default copyright terms (bom.gov.au/copyright): personal use or use within your organisation; not to be supplied to any other person or used commercially without the Bureau's permission.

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

Attribution: Model data © Open-Meteo.com (CC BY 4.0) from ECMWF, NOAA and DWD. Observations, forecasts and warnings © Bureau of Meteorology. Radar frames: RainViewer.
