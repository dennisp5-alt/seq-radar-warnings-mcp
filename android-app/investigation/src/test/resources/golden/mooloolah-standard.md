# Standard Investigation: Mooloolah Valley

This report is an evidence snapshot assembled from data the SEQ Weather app had already retrieved. It is not a forecast, a warning or a probability, and it does not replace official warnings from the Bureau of Meteorology or Queensland Government, which always take precedence. App classes are the app's own experimental categories, not universal meteorological boundaries. Missing information is not evidence for or against any weather event.

| Snapshot |  |
| --- | --- |
| Place | Mooloolah Valley (Sunshine Coast hinterland; curated area, id mooloolah) |
| Place centre | -26.77, 152.96 (rounded to 0.01°; orientation only) |
| Profile | standard (schema inv-8) |
| Export option | Full evidence: Every hourly table and all provenance. The Compact investigation export is a summary of this same evidence (same evidence hash). |
| Snapshot reference time | Sun 27 Dec 2026 14:10 AEST (2026-12-27T04:10:00Z) |
| Export time (UTC) | 2026-12-27T04:11:00Z |
| App version | 0.9.4-test |
| Engine | SEQ Weather Investigation Export Engine 1.6.0-draft |
| Worker method versions | severe 1.0.0-experimental |
| Evidence hash (SHA-256) | 8988c964f7fedb874ea487fcd70e4404fe298c962f845bb712d2bb9c673983c0 |

## Data sources, freshness and completeness

Report validation: passed (24 consistency rules checked before rendering).

Feed availability: every feed this profile needs is cached and readable. Freshness: fresh under the app's rules: Severe weather ingredients (app assessment), Atmospheric parameters (models), 7-day model outlook (app), At-a-glance summary (app), Official BOM forecast; age shown only, no freshness rule: Official warnings (BOM and Queensland Government), Station observations (BOM), Today's model forecast (app). Evidence: official warning feed read yes; station observation for the place yes; model evidence yes; local common-hour model evidence (Worker local_evidence) no; model values at the place itself (local or most-supportive pick) no; nearest-grid-point hourly series (Worker local_series) no.

Complete for this profile: every required feed is cached, readable and not stale under an app rule. It does not mean that every atmospheric parameter is available or that the investigation resolves the meteorological uncertainty; see 'three_concepts' and 'evidence'.

- Feeds retrieved: every feed this profile needs is cached and readable.
- Data age: Retrieval age (when the app fetched a feed), observation age (when the station measured), model initialisation age (when the model run started) and forecast validity are different. A recent retrieval does not make the observation or the model run recent. Observation age: 40 min; model initialisation: ECMWF IFS 0.25° 2026-12-26T18:00:00.000Z (10.2 h before the snapshot); NOAA GFS 2026-12-26T18:00:00.000Z (10.2 h before the snapshot); DWD ICON Global 2026-12-26T18:00:00.000Z (10.2 h before the snapshot); UK Met Office Global 10 km 2026-12-26T18:00:00.000Z (10.2 h before the snapshot).
- Scientific parameters: Missing model fields — ECMWF IFS 0.25°: no convective_inhibition, freezing_level_height, lifted_index; DWD ICON Global: no convective_inhibition, lifted_index, total_column_integrated_water_vapour, vertical_velocity_500hPa, vertical_velocity_700hPa; UK Met Office Global 10 km: no freezing_level_height, lifted_index, total_column_integrated_water_vapour.

| Evidence | Status | Detail |
| --- | --- | --- |
| A. Local severe-assessment profile | not selected | No local severe-assessment profile was selected at Mooloolah Valley: each model's most-supportive pick is at another sampled point. |
| B. Nearest-grid-point hourly atmospheric series | not in this feed | The severe feed has no local hourly series (Worker local_series not deployed). |
| C. Regional selected severe-weather evidence | present | 4 regional most-supportive pick(s) at other sampled points; they describe those points, never local agreement. |
| D. Representative station observations | present | Sunshine Coast Airport (22.6 km from the place). |
| E. Regional and local daily model forecasts | today's window and 7-day outlook | The app's daily model guidance for Mooloolah Valley (grid-cell values for the place, not storm forecasts); attributed in 'forecasts.app_guidance' in the Deep profile. |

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
| 1. Official Bureau of Meteorology information | official_warnings, observations, forecasts.official_bom, bom_provenance |
| 2. Other numerical weather model guidance | principal_ingredients, forecasts.app_guidance |
| 3. App calculated diagnostics | app_assessment, completeness, evidence_inventory, local_series_available, observations.place_station.pressure_tendency_3h, observations.timing, observations.regional_stations[].model_comparison |
| 4. App scientific interpretation | evidence, forecasts.official_vs_app |
| 5. External AI interpretation | none: not part of this export |

No external AI interpretation is included. If you give this export to an AI system, label its answer as layer 5 (external AI interpretation) and keep it apart from the Bureau's information and from the app's own findings.

## Official warnings (Bureau of Meteorology and Queensland Government)

Source: Official warning feed available and read. No matching warning was found for Mooloolah Valley among the entries retrieved (this is not confirmation that no warning exists). Entries by lifecycle: 4 active, local coverage unverified; 1 active elsewhere; 1 final or cancellation notice(s); 2 expired. Warning information as retrieved Sun 27 Dec 2026 14:02 AEST (8 minutes before the snapshot); warnings issued since then are not included. Checked 2026-12-27T04:02:02.940Z; currency judged at the snapshot reference time 2026-12-27T04:10:00Z.

Retrieval by issuer: Bureau of Meteorology: retrieved (6 entries); Queensland Government disaster-warning feed: retrieved (2 entries).

Relevant to this place: no matching entry among those retrieved (not confirmation that no warning exists).

Active per the source; whether it covers this place cannot be established from the feed: 4.

- 27/13:58 EST Tropical Cyclone Forecast Track Map – Qld — Bureau of Meteorology; not matched; issued 2026-12-27T03:58:31.000Z. The feed gives only a title naming Queensland as a whole or no area, so a text search cannot show whether it covers this place. Check the official warning text.
- 27/13:55 EST Tropical Cyclone Advice — Bureau of Meteorology; not matched; issued 2026-12-27T03:55:13.000Z. The feed gives only a title naming Queensland as a whole or no area, so a text search cannot show whether it covers this place. Check the official warning text.
- 27/11:18 EST Marine Wind Warning Summary for Queensland — Bureau of Meteorology; not matched; issued 2026-12-27T01:18:39.000Z. The feed gives only a title naming Queensland as a whole or no area, so a text search cannot show whether it covers this place. Check the official warning text.
- 26/13:10 EST Heatwave Warning (QLD) — Bureau of Meteorology; not matched; issued 2026-12-26T03:10:33.000Z. The feed gives only a title naming Queensland as a whole or no area, so a text search cannot show whether it covers this place. Check the official warning text.

Active per the source, for an area the feed names elsewhere: 1.

- 27/12:06 EST Flood Watch for parts of the Eastern Cape York Peninsula and North Tropical Coast — Bureau of Meteorology; not matched; issued 2026-12-27T02:06:54.000Z

Final notice or cancellation (ends the named warning; not an all-clear): 1.

- 26/10:24 EST Final Flood Warning for the Mary River — Bureau of Meteorology; not matched; issued 2026-12-26T00:24:39.000Z. A final or cancellation notice from Bureau of Meteorology. It ends the warning it names; it is not an all-clear for other hazards, other areas or later warnings.

Expired: past its stated expiry at the snapshot time: 2.

- WATCH AND ACT - MONITOR CONDITIONS - Burdekin LGA - Flood - Issued at 5:00pm, Saturday 21 February 2026 — Queensland Government disaster-warning feed; not matched; issued 2026-02-21T07:00:00.000Z. Past its stated expiry at the snapshot time; listed for completeness, not as a current warning.
- ADVICE - DO NOT ENTER FLOOD WATER - Croydon (LGA) - Flood - Issued at 9:45am, Thursday 19 February 2026 — Queensland Government disaster-warning feed; not matched; issued 2026-02-18T23:45:00.000Z. Past its stated expiry at the snapshot time; listed for completeness, not as a current warning.

Each entry has one lifecycle state, derived from its source validity, stated expiry, relevance and area information (the same fields the app uses). Active means active per the source; BOM entries state no expiry, so their currency is not independently verifiable. Expired, final, superseded and test entries are never counted as current warnings. Source availability is reported separately in 'source'.

Issuers in the feed: Bureau of Meteorology: 6; Queensland Government disaster-warning feed: 2.

Warning currency is not independently verifiable for entries without a stated expiry (BOM RSS entries have none); they are listed, not hidden. Warnings are reproduced as issued, each with its own issuer, relevance and currency. Relevance and currency are separate: a relevant warning whose expiry cannot be verified stays listed with the relevant ones. Currency is judged at the snapshot reference time. Official warnings are separate from the app's own classes. 'no_match_in_retrieved_entries' (true, false, or null when the feed was not read) describes only the entries retrieved; 'confirms_no_warnings_exist' is always false: an export can never confirm that no warning exists. Entries of unknown relevance are listed with the relevant ones. Official pages: https://www.bom.gov.au/qld/warnings/, https://www.disaster.qld.gov.au/current-warnings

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
| Rain since 9 am | 0 mm (since 9 am AEST on 2026-12-27 (9 am today at the reading time); a running total, not an hourly rate) |
| MSL pressure | 1014.5 hPa |

Note: rain_since_9am_mm is a running 9 am local total, NOT a per-hour rain rate; resets daily at 9 am

Station setting: not stated by the source.

Timing rule: Compared with model values only within 3 h of a local model valid time and with a station within 25 km. The observation describes current conditions; there is no model valid time at the place to compare it with.

## App assessment (internally generated; not an official warning)

SEQ Weather app (experimental, internally generated; not an official warning). Method 1.0.0-experimental, checked 2026-12-27T04:01:24.991Z, window 2026-12-27T14:00 to 2026-12-29T14:00 AEST.

What could happen (app): A few storm ingredients are present, but storms may not form.

Period that matters (app): Mon afternoon (midday–6 pm). Where: Similar across the sampled area

| Hazard | App class | Models requested / responding / classified | Exact class agreement | Reaching at least the class (Worker count) | Class distribution (by_model, regional maximum) | Insufficient information (not counted) |
| --- | --- | --- | --- | --- | --- | --- |
| Thunderstorm development | Some supportive ingredients | 4 / 4 / 4 | 2 of 4 | 4 | Elevated potential ecmwf_ifs025, ncep_gfs_seamless; Some supportive ingredients dwd_icon_global, ukmo_global_deterministic_10km | none |
| Organised severe thunderstorms | Some supportive ingredients | 4 / 4 / 4 | 4 of 4 | 4 | Some supportive ingredients dwd_icon_global, ecmwf_ifs025, ncep_gfs_seamless, ukmo_global_deterministic_10km | none |
| Large hail environment | Limited evidence | 4 / 4 / 4 | 4 of 4 | 4 | Limited evidence dwd_icon_global, ecmwf_ifs025, ncep_gfs_seamless, ukmo_global_deterministic_10km | none |
| Damaging wind environment | Some supportive ingredients | 4 / 4 / 4 | 4 of 4 | 4 | Some supportive ingredients dwd_icon_global, ecmwf_ifs025, ncep_gfs_seamless, ukmo_global_deterministic_10km | none |
| Heavy rain / flash flooding | Some supportive ingredients | 4 / 4 / 2 | 0 of 2 | 2 | Elevated potential ecmwf_ifs025, ncep_gfs_seamless; Insufficient information dwd_icon_global, ukmo_global_deterministic_10km | dwd_icon_global, ukmo_global_deterministic_10km |

Large hail environment: At the lowest class every model with a classification at the point reaches it, so this count equals the number of models classified there: it is not evidence of agreement on any hazard.

Heavy rain / flash flooding: 2 model(s) reach at least 'Some supportive ingredients' at a sampled point where the combined class occurs. Higher classes count as support; this is not exact class agreement. Models providing precipitable water (total_column_integrated_water_vapour): ecmwf_ifs025, ncep_gfs_seamless; not providing: dwd_icon_global, ukmo_global_deterministic_10km. From each model's field coverage. A model that does not supply the ingredient is neither agreement nor disagreement.

Worker support count: Models whose own class reaches AT LEAST the combined class at a sampled point where the combined class occurs. Any sampled point (regional), not necessarily the place; not exact class agreement; not proof of the same hour. Regional class distribution: by_model: each model's highest class across the sampled area and window (regional maximum), not a local or time-aligned class. Local common-hour agreement: not assessed: the Worker gives no per-model class at the local common hour. Time-aligned agreement: not available from the payload.

App confidence label: Moderate (4 models available, models broadly agree). Classes, support counts and the confidence label are supplied by the app's Worker exactly as shown in the app; their scope is stated beside them. Matching regional maximum classes are not exact spatial and temporal model agreement. They are not probabilities and are not calibrated.

Experimental assessment of the forecast environment. It is not a warning or a probability, and it does not say storms will occur. BOM warnings always take precedence.

## Principal model ingredients: Nearest regional most-supportive picks

- Local common hour: not in this feed (Worker local_evidence is not deployed); no time-aligned local comparison is available
- Most-supportive pick at the place: a model's own most supportive hour and point, when that point is the place itself: a selectively sampled maximum, not representative simultaneous local conditions
- Regional pick: a model's own most supportive hour and point elsewhere in the sampled area; describes that place, never local agreement

Alignment: Regional most-supportive picks only: no local severe-assessment profile was selected at Mooloolah Valley. Regional values describe their own places and are not local model agreement.

No local severe-assessment profile was selected at the place: the two nearest regional picks are shown, labelled regional. Other local guidance is listed in 'evidence_inventory'.

### UK Met Office Global 10 km — regional most-supportive pick (Nambour)

Distance 16.2 km; grid cell centre -26.63, 153 (rounded 0.01°); elevation 21 m (90 m DEM, not model terrain); run Sun 27 Dec 2026 04:00 AEST; valid Mon 28 Dec 2026 15:00 AEST; lead 35 h; selection evidence.

| Parameter | Value | Status | Layer | Method |
| --- | --- | --- | --- | --- |
| CAPE | 3190 J/kg | direct | provider CAPE; parcel type not stated by the provider (surface-based or most-unstable) | — |
| CIN | -1 J/kg | direct | provider CIN; sign as supplied by the provider | signed as supplied by the provider; cap strength uses the magnitude |
| 2 m temperature | 29.2 °C | direct | model, 2 m above ground | — |
| 2 m dew point | 24.3 °C | direct | model, 2 m above ground | — |
| Precipitable water | not available | unavailable | whole atmospheric column; column moisture, not rainfall | — |
| 700–500 hPa lapse rate | 5.61 °C/km | calculated | between the 700 and 500 hPa levels | (T700 − T500) ÷ (Z500 − Z700) |
| Deep-layer shear (0–6 km) | 37.8 km/h (20.4 kt) | calculated | 10 m wind vs wind at 6 km above ground | 10 m wind vs wind interpolated to 6 km above ground between bracketing pressure levels (geopotential height); coarse vertical resolution |
| 10 m–850 hPa bulk vector shear | 28.4 km/h (15.3 kt) | approximate (source: approximation) | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear; layer about 1.5 km deep | 10 m to 850 hPa vector difference over 1.5 km above ground |
| Freezing level (above ground) | 4816 m | calculated | height of 0 °C above ground level (AGL) | 0 °C height interpolated between 850–500 hPa, minus ground height |

Comparison key: ukmo_global_deterministic_10km | run 2026-12-26T18:00:00.000Z | valid 2026-12-28T15:00 | Nambour

### ECMWF IFS 0.25° — regional most-supportive pick (Caboolture)

Distance 26.4 km; grid cell centre -27, 153 (rounded 0.01°); elevation 21 m (90 m DEM, not model terrain); run Sun 27 Dec 2026 04:00 AEST; valid Mon 28 Dec 2026 16:00 AEST; lead 36 h; selection evidence.

| Parameter | Value | Status | Layer | Method |
| --- | --- | --- | --- | --- |
| CAPE | 1700 J/kg | direct | provider CAPE; parcel type not stated by the provider (surface-based or most-unstable) | — |
| CIN | not available | unavailable | provider CIN; sign as supplied by the provider | signed as supplied by the provider; cap strength uses the magnitude |
| 2 m temperature | 29.5 °C | direct | model, 2 m above ground | — |
| 2 m dew point | 23.2 °C | direct | model, 2 m above ground | — |
| Precipitable water | 40.8 mm | direct | whole atmospheric column; column moisture, not rainfall | — |
| 700–500 hPa lapse rate | 6.05 °C/km | calculated | between the 700 and 500 hPa levels | (T700 − T500) ÷ (Z500 − Z700) |
| Deep-layer shear (0–6 km) | 41 km/h (22.1 kt) | calculated | 10 m wind vs wind at 6 km above ground | 10 m wind vs wind interpolated to 6 km above ground between bracketing pressure levels (geopotential height); coarse vertical resolution |
| 10 m–850 hPa bulk vector shear | 22.5 km/h (12.1 kt) | approximate (source: approximation) | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear; layer about 1.5 km deep | 10 m to 850 hPa vector difference over 1.5 km above ground |
| Freezing level (above ground) | 4785 m | calculated | height of 0 °C above ground level (AGL) | 0 °C height interpolated between 850–500 hPa, minus ground height |

Comparison key: ecmwf_ifs025 | run 2026-12-26T18:00:00.000Z | valid 2026-12-28T16:00 | Caboolture

Comparing values between exports or records: (1) same model, initialisation, valid time and point = the same forecast value; (2) same model, point and valid time from a different initialisation = forecast evolution between runs (a legitimate comparison); (3) a different valid time or point = a different selection, not a change in the forecast; (4) different models at the same point and time = an inter-model comparison, subject to each parameter's comparability. Each record's comparison_key gives model, initialisation, valid time and point.

Distances are from the place centre in the Worker's geography to each model grid point (great-circle, one decimal). Elevations are Open-Meteo's 90 m digital elevation model at the requested point (its statistical downscaling target), not the model's own terrain. Lead time = valid time − model initialisation, in hours. Heights are marked above ground level (AGL) or above mean sea level (ASL). Deep-layer shear (0–6 km) and 10 m–850 hPa bulk vector shear are different quantities; 10 m–850 hPa shear is never 0–1 km shear.

## Evidence

Local and regional evidence; each item states its role. Supporting and limiting items compare values with the class definitions the app's Worker publishes (thresholds); they restate the app's own classes and are not new thresholds, probabilities or hazard predictions.

### Supporting evidence

- CAPE 3190 J/kg — UK Met Office Global 10 km (regional pick: Nambour, 16.2 km away, valid Mon 28 Dec 2026 15:00 AEST): at or above the app's 'strong' class (2000) for instability.
- Deep-layer shear (0–6 km) 37.8 km/h — UK Met Office Global 10 km (regional pick: Nambour, 16.2 km away, valid Mon 28 Dec 2026 15:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- CAPE 1700 J/kg — ECMWF IFS 0.25° (regional pick: Caboolture, 26.4 km away, valid Mon 28 Dec 2026 16:00 AEST): at or above the app's 'elevated' class (1000) for instability.
- Deep-layer shear (0–6 km) 41 km/h — ECMWF IFS 0.25° (regional pick: Caboolture, 26.4 km away, valid Mon 28 Dec 2026 16:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Precipitable water 40.8 mm — ECMWF IFS 0.25° (regional pick: Caboolture, 26.4 km away, valid Mon 28 Dec 2026 16:00 AEST): at or above the app's 'elevated' class (40) for heavy rain.
- CAPE 1160 J/kg — DWD ICON Global (regional pick: Caboolture, 37.2 km away, valid Mon 28 Dec 2026 16:00 AEST): at or above the app's 'elevated' class (1000) for instability.
- Deep-layer shear (0–6 km) 39 km/h — DWD ICON Global (regional pick: Caboolture, 37.2 km away, valid Mon 28 Dec 2026 16:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- CAPE 1380 J/kg — NOAA GFS (regional pick: Esk, 72 km away, valid Mon 28 Dec 2026 17:00 AEST): at or above the app's 'elevated' class (1000) for instability.
- Deep-layer shear (0–6 km) 45.9 km/h — NOAA GFS (regional pick: Esk, 72 km away, valid Mon 28 Dec 2026 17:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Precipitable water 47.5 mm — NOAA GFS (regional pick: Esk, 72 km away, valid Mon 28 Dec 2026 17:00 AEST): at or above the app's 'elevated' class (40) for heavy rain.

### Limiting evidence

- 700–500 hPa lapse rate 5.61 °C/km — UK Met Office Global 10 km (regional pick: Nambour, 16.2 km away, valid Mon 28 Dec 2026 15:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700 hPa wind 14.9 km/h — UK Met Office Global 10 km (regional pick: Nambour, 16.2 km away, valid Mon 28 Dec 2026 15:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- Freezing level 4816 m above ground — UK Met Office Global 10 km (regional pick: Nambour, 16.2 km away, valid Mon 28 Dec 2026 15:00 AEST): above the app's favourable limit (4300 m AGL), so more depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.
- 700–500 hPa lapse rate 6.05 °C/km — ECMWF IFS 0.25° (regional pick: Caboolture, 26.4 km away, valid Mon 28 Dec 2026 16:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700 hPa wind 5.7 km/h — ECMWF IFS 0.25° (regional pick: Caboolture, 26.4 km away, valid Mon 28 Dec 2026 16:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- Freezing level 4785 m above ground — ECMWF IFS 0.25° (regional pick: Caboolture, 26.4 km away, valid Mon 28 Dec 2026 16:00 AEST): above the app's favourable limit (4300 m AGL), so more depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.
- 700–500 hPa lapse rate 5.65 °C/km — DWD ICON Global (regional pick: Caboolture, 37.2 km away, valid Mon 28 Dec 2026 16:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700 hPa wind 18.9 km/h — DWD ICON Global (regional pick: Caboolture, 37.2 km away, valid Mon 28 Dec 2026 16:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- Freezing level 4739 m above ground — DWD ICON Global (regional pick: Caboolture, 37.2 km away, valid Mon 28 Dec 2026 16:00 AEST): above the app's favourable limit (4300 m AGL), so more depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.
- 700–500 hPa lapse rate 6.03 °C/km — NOAA GFS (regional pick: Esk, 72 km away, valid Mon 28 Dec 2026 17:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700 hPa wind 24.8 km/h — NOAA GFS (regional pick: Esk, 72 km away, valid Mon 28 Dec 2026 17:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- Freezing level 4467 m above ground — NOAA GFS (regional pick: Esk, 72 km away, valid Mon 28 Dec 2026 17:00 AEST): above the app's favourable limit (4300 m AGL), so more depth for hail to melt before reaching the ground. Freezing level alone does not determine hail size or whether severe hail occurs.

### Conflicting evidence

- The app reports model disagreement for development: timing_or_place, models ecmwf_ifs025, ncep_gfs_seamless.
- The app reports model disagreement for rain: timing_or_place, models ecmwf_ifs025, ncep_gfs_seamless.

### Missing evidence

- No local severe-assessment profile was selected at Mooloolah Valley: the app's most-supportive picks are at other sampled points. This does not mean all local model information is unavailable; see 'evidence_inventory' for the nearest-grid-point series and the daily model forecasts.
- Local common-hour model evidence (Worker local_evidence) is not in this feed, so no time-aligned local comparison is available.
- Storm-relative helicity: Needs a defensible storm motion and a finely resolved 0–3 km wind profile; pressure levels here are too coarse (only 850 and 700 hPa below 3 km).
- Downdraft CAPE: Not supplied by the providers used.
- Radar-derived storm motion: Radar images are not analysed.
- Surface boundaries and fronts: Not supplied as a field. Only hinted at by regional differences in dew point and wind.
- Lightning: No free lightning feed is used.
- Missing information is not evidence for or against any weather event.

### Data limitations

- Regional most-supportive picks only: no local severe-assessment profile was selected at Mooloolah Valley. Regional values describe their own places and are not local model agreement.
- Most-supportive picks are each model's own most supportive hour and point in the sampled area. They are selectively sampled maxima: not one common hour, not representative conditions at the place, and they can change between exports without any change in the forecast.
- Freezing level methods differ between models: 0 °C height interpolated between 850–500 hPa, minus ground height | provider freezing level minus ground height.
- Approximate values (as labelled by the source): 10 m–500 hPa wind difference, 10 m–850 hPa bulk vector shear, Cloud base estimate (above ground), Mean wind 850–300 hPa.
- 10 m–850 hPa bulk vector shear spans a variable height above ground and is not 0–1 km shear.
- The 10 m–500 hPa wind difference is not 0–6 km shear.
- CAPE parcel type is not stated by the provider (surface-based or most-unstable) and may differ between models.
- CIN is shown with the provider's own sign; sign conventions differ between models, so inhibition strength is compared as |CIN|. The parcel definition is not stated.

## Forecasts (attributed separately)

- Official local forecast: not retrieved. The app's BOM forecast products (town précis IDQ11295 and district forecast IDQ10606) have no entry for Mooloolah Valley itself. BOM may publish a forecast for Mooloolah Valley on its website; check the official page. The representative town and district forecasts below are attributed as such.
- Official representative town forecast: Nambour (BOM town forecast (IDQ11295): short précis), issued 2026-12-27T11:18:37+10:00. Why this town: No BOM forecast for Mooloolah Valley; Nambour is the nearest listed town.
- Official district forecast: Southeast Coast (BOM public district forecast (IDQ10606): full official wording), status ok, issued 2026-12-27T11:21:32+10:00.
- Official warnings are a separate product, in 'official_warnings'; they take precedence over every forecast.
- The app's experimental environment classes are in 'app_assessment' and are never merged with official wording.

| Date | Précis (short) | Rain chance % | Min °C | Max °C | Précis storm wording | District storm wording |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-12-27 | Mostly sunny. | 20 | — | 31 | not_mentioned | not_mentioned |
| 2026-12-28 | Shower or two. | 50 | 23 | 30 | not_mentioned | mentioned — "The chance of a thunderstorm in the afternoon and evening." |

'mentioned' / 'not_mentioned' describe only whether that product's wording mentions thunderstorms. 'not_mentioned' is never an official prediction that thunderstorms will not occur; a short précis often omits them when the district wording includes them. storm_mentioned is the town précis only (kept for continuity).

App interpretation (layer 4), not part of the official forecast: official forecast wording compared with the app's development class:

- 2026-12-28: The representative town précis (Nambour) does not explicitly mention thunderstorms; the official Southeast Coast district forecast does ("The chance of a thunderstorm in the afternoon and evening."). The app's development class is 'Some supportive ingredients'. Not a contradiction.
- 2026-12-29: The representative town précis (Nambour) does not explicitly mention thunderstorms; the official Southeast Coast district forecast does ("The chance of a thunderstorm in the afternoon and evening."). The app's development class is 'Some supportive ingredients'. Not a contradiction.

SEQ Weather app model guidance (not an official forecast). What could happen (app): A few storm ingredients are present, but storms may not form.

The official BOM forecast and the app's model guidance are attributed separately and are not merged. They are different products: a public forecast text, a model grid-cell value and an ingredient-based class are not like-for-like measurements.

## Bureau of Meteorology sources (layer 1 provenance)

| Item | Kind | Product | Published or observed | Retrieved (UTC) | Freshness | Source page |
| --- | --- | --- | --- | --- | --- | --- |
| Town forecast précis: Nambour | Forecast issued by Bureau meteorologists | IDQ11295 | 2026-12-27T11:18:37+10:00 | 2026-12-27T04:02:00Z | fresh | https://www.bom.gov.au/places/qld/nambour/forecast/ |
| Public district forecast: Southeast Coast | Forecast issued by Bureau meteorologists | IDQ10606 | 2026-12-27T11:21:32+10:00 | 2026-12-27T04:02:00Z | fresh | https://www.bom.gov.au/qld/forecasts/index.shtml |
| Queensland warnings feed (6 Bureau entries in this copy; each entry's product id, issue time and address are in 'official_warnings') | Warning or watch issued by the Bureau | IDZ00056 | 2026-12-27T04:02:02.940Z | 2026-12-27T04:02:00Z | age only (the app has no freshness rule for this feed) | https://www.bom.gov.au/qld/warnings.shtml |
| Station observation: Sunshine Coast Airport | Measured observation (BOM station) | IDQ60901 | 2026-12-27T03:30:00Z | 2026-12-27T04:02:00Z | age only (the app has no freshness rule for this feed) | https://www.bom.gov.au/products/IDQ60901/IDQ60901.94569.shtml |
| Bureau page referenced in the 'warnings' feed (a link, not data) | — | not stated by the source | — | 2026-12-27T04:02:00Z | age only (the app has no freshness rule for this feed) | https://www.bom.gov.au/weather-and-climate/warnings-and-alerts |
| Bureau page referenced in the 'severe' feed (a link, not data) | — | not stated by the source | — | 2026-12-27T04:02:00Z | fresh | https://www.bom.gov.au/qld/warnings/ |
| Bureau page referenced in the 'forecast' feed (a link, not data) | — | not stated by the source | — | 2026-12-27T04:02:00Z | age only (the app has no freshness rule for this feed) | https://www.bom.gov.au/places/qld/toowoomba/forecast/ |

- Bureau observations, meteorologist-issued forecasts and warnings, analyses and ACCESS model output are named as such. App classes, tendencies and comparisons are the app's own (layers 3 and 4) and are never presented as Bureau products or warnings.
- Official warnings are reproduced as published and never modified; an app assessment is never shown as, or worded like, a Bureau warning.
- Bureau of Meteorology material is identified for provenance only. The Bureau has not reviewed, approved or endorsed this app, its diagnostics or its interpretation, and no app class, finding or comparison is a Bureau product.
- The Bureau's attribution image is not included in this build. Its brand and trademark display policy (bom.gov.au/data-access/brand-trademark-display-policy.shtml) must be accepted by the owner before use; until then the app adds no BOM logo or artwork.
- Open question for the Bureau: its brand policy asks third-party apps to attribute through the attribution image rather than added text. The provenance fields here are factual source records for scientific traceability in a personal export; whether they are acceptable alongside, or instead of, the image is to be confirmed with the Bureau before any public release.
- Reuse terms: Bureau default copyright terms (bom.gov.au/copyright): personal use or use within your organisation; not to be supplied to any other person or used commercially without the Bureau's permission.

## Research extension

research-0: reserved, not included. Reserved for future research findings after explicit scientific approval. Empty in this production export.

Attribution: Model data © Open-Meteo.com (CC BY 4.0) from ECMWF, NOAA and DWD. Observations, forecasts and warnings © Bureau of Meteorology. Radar frames: RainViewer.
