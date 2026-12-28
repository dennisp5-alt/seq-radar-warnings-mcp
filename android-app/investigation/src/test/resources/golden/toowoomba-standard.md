# Standard Investigation: Toowoomba

This report is an evidence snapshot assembled from data the SEQ Weather app had already retrieved. It is not a forecast, a warning or a probability, and it does not replace official warnings from the Bureau of Meteorology or Queensland Government, which always take precedence. App classes are the app's own experimental categories, not universal meteorological boundaries. Missing information is not evidence for or against any weather event.

| Snapshot |  |
| --- | --- |
| Place | Toowoomba (Darling Downs; curated area, id toowoomba) |
| Profile | standard (schema inv-5) |
| Snapshot reference time | Sun 27 Dec 2026 14:10 AEST (2026-12-27T04:10:00Z) |
| Export time (UTC) | 2026-12-27T04:11:00Z |
| App version | 0.9.4-test |
| Engine | SEQ Weather Investigation Export Engine 1.3.0-draft |
| Worker method versions | severe 1.0.0-experimental |
| Evidence hash (SHA-256) | a09bae43423ace239482c71ccc146b2928d1f7aba38ee6ef46453158e1c69a9f |

## Data sources, freshness and completeness

Report validation: passed (11 consistency rules checked before rendering).

Feed availability: every feed this profile needs is cached and readable. Freshness: fresh under the app's rules: Severe weather ingredients (app assessment), Atmospheric parameters (models), 7-day model outlook (app), At-a-glance summary (app), Official BOM forecast; age shown only, no freshness rule: Official warnings (BOM and Queensland Government), Station observations (BOM), Today's model forecast (app). Evidence: official warning feed read yes; station observation for the place yes; model evidence yes; local common-hour model evidence (Worker local_evidence) no; model values at the place itself (local or most-supportive pick) yes.

Complete: every required feed is cached, readable and not stale under an app rule. This does not mean the scientific evidence is complete; see 'evidence'.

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

## Official warnings (Bureau of Meteorology and Queensland Government)

Source: Official warning feed available and read. No matching warning was found for Toowoomba among the entries retrieved (this is not confirmation that no warning exists). Warning information as retrieved Sun 27 Dec 2026 14:02 AEST (8 minutes before the snapshot); warnings issued since then are not included. Checked 2026-12-27T04:01:51.148Z; currency judged at the snapshot reference time 2026-12-27T04:10:00Z.

Retrieval by issuer: Bureau of Meteorology: retrieved (6 entries); Queensland Government disaster-warning feed: retrieved (2 entries).

Relevant to this place: no matching entry among those retrieved (not confirmation that no warning exists).

Other warnings, current or with unverifiable expiry, not matched to this place: 5.

Not currently active and not matched (past stated expiry, final or cancelled): 3.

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
| Rain since 9 am | 0 mm |
| MSL pressure | 1015.1 hPa |

Note: rain_since_9am_mm is a running 9 am local total, NOT a per-hour rain rate; resets daily at 9 am

Timing rule: Compared with model values only within 3 h of a local model valid time and with a station within 25 km. Current conditions only: the observation is 29.5 h before the nearest model valid time at the place (Mon 28 Dec 2026 19:00 AEST). It describes now, not the forecast time.

## App assessment (internally generated; not an official warning)

SEQ Weather app (experimental, internally generated; not an official warning). Method 1.0.0-experimental, checked 2026-12-27T04:01:07.647Z, window 2026-12-27T14:00 to 2026-12-29T14:00 AEST.

What could happen (app): A few storm ingredients are present, but storms may not form.

Period that matters (app): Mon evening (6 pm–midnight). Where: Similar across the sampled area

| Hazard | App class | Worker support count | Regional class distribution (by_model) | Exact matches | Insufficient information |
| --- | --- | --- | --- | --- | --- |
| Thunderstorm development | Some supportive ingredients | 4 | Elevated potential: ncep_gfs_seamless; Some supportive ingredients: dwd_icon_global, ecmwf_ifs025, ukmo_global_deterministic_10km | 3 of 4 classified models show exactly the combined class 'Some supportive ingredients' | none |
| Organised severe thunderstorms | Some supportive ingredients | 4 | Some supportive ingredients: dwd_icon_global, ecmwf_ifs025, ncep_gfs_seamless, ukmo_global_deterministic_10km | 4 of 4 classified models show exactly the combined class 'Some supportive ingredients' | none |
| Large hail environment | Limited evidence | 4 | Limited evidence: dwd_icon_global, ecmwf_ifs025, ncep_gfs_seamless, ukmo_global_deterministic_10km | 4 of 4 classified models show exactly the combined class 'Limited evidence' | none |
| Damaging wind environment | Some supportive ingredients | 4 | Some supportive ingredients: dwd_icon_global, ecmwf_ifs025, ncep_gfs_seamless, ukmo_global_deterministic_10km | 4 of 4 classified models show exactly the combined class 'Some supportive ingredients' | none |
| Heavy rain / flash flooding | Some supportive ingredients | 2 | Insufficient information: dwd_icon_global, ukmo_global_deterministic_10km; Some supportive ingredients: ecmwf_ifs025, ncep_gfs_seamless | 2 of 2 classified models show exactly the combined class 'Some supportive ingredients' | dwd_icon_global, ukmo_global_deterministic_10km |

Worker support count: Models whose own class reaches AT LEAST the combined class at a sampled point where the combined class occurs. Any sampled point (regional), not necessarily the place; not exact class agreement; not proof of the same hour. Regional class distribution: by_model: each model's highest class across the sampled area and window (regional maximum), not a local or time-aligned class. Local common-hour agreement: not assessed: the Worker gives no per-model class at the local common hour. Time-aligned agreement: not available from the payload.

App confidence label: Moderate (4 models available, models broadly agree). Classes, support counts and the confidence label are supplied by the app's Worker exactly as shown in the app; their scope is stated beside them. Matching regional maximum classes are not exact spatial and temporal model agreement. They are not probabilities and are not calibrated.

Experimental assessment of the forecast environment. It is not a warning or a probability, and it does not say storms will occur. BOM warnings always take precedence.

## Principal model ingredients: Most-supportive model picks at Toowoomba

- Local common hour: not in this feed (Worker local_evidence is not deployed); no time-aligned local comparison is available
- Most-supportive pick at the place: a model's own most supportive hour and point, when that point is the place itself: a selectively sampled maximum, not representative simultaneous local conditions
- Regional pick: a model's own most supportive hour and point elsewhere in the sampled area; describes that place, never local agreement

Alignment: 2 models' most-supportive picks fall at Toowoomba at the same hour (Mon 28 Dec 2026 19:00 AEST). The alignment is factual, but each value is that model's selectively sampled maximum: it does not establish representative conditions at Toowoomba through the forecast period.

### NOAA GFS — most-supportive pick at the place (Toowoomba)

Distance 4.9 km; elevation 598 m (90 m DEM, not model terrain); run Sun 27 Dec 2026 04:00 AEST; valid Mon 28 Dec 2026 19:00 AEST; lead 39 h; selection evidence.

| Parameter | Value | Status | Layer | Method |
| --- | --- | --- | --- | --- |
| CAPE | 1180 J/kg | direct | provider CAPE; parcel type not stated by the provider (surface-based or most-unstable) | — |
| CIN | 32 J/kg | direct | provider CIN; sign as supplied by the provider | signed as supplied by the provider; cap strength uses the magnitude |
| 2 m temperature | 24.3 °C | direct | model, 2 m above ground | — |
| 2 m dew point | 20.1 °C | direct | model, 2 m above ground | — |
| Precipitable water | 44.8 mm | direct | whole atmospheric column; column moisture, not rainfall | — |
| 700–500 hPa lapse rate | 6.03 °C/km | calculated | between the 700 and 500 hPa levels | (T700 − T500) ÷ (Z500 − Z700) |
| Deep-layer shear (0–6 km) | 49.7 km/h (26.8 kt) | calculated | 10 m wind vs wind at 6 km above ground | 10 m wind vs wind interpolated to 6 km above ground between bracketing pressure levels (geopotential height); coarse vertical resolution |
| 10 m–850 hPa bulk vector shear | 5.3 km/h (2.9 kt) | approximate (source: approximation) | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear; layer about 1 km deep | 10 m to 850 hPa vector difference over 1 km above ground |
| Freezing level (above ground) | 4102 m | derived (source: direct) | height of 0 °C above ground level (AGL) | provider freezing level minus ground height |

Comparison key: ncep_gfs_seamless | run 2026-12-26T18:00:00.000Z | valid 2026-12-28T19:00 | Toowoomba

### UK Met Office Global 10 km — most-supportive pick at the place (Toowoomba)

Distance 6.1 km; elevation 598 m (90 m DEM, not model terrain); run Sun 27 Dec 2026 04:00 AEST; valid Mon 28 Dec 2026 19:00 AEST; lead 39 h; selection evidence.

| Parameter | Value | Status | Layer | Method |
| --- | --- | --- | --- | --- |
| CAPE | 2400 J/kg | direct | provider CAPE; parcel type not stated by the provider (surface-based or most-unstable) | — |
| CIN | -93 J/kg | direct | provider CIN; sign as supplied by the provider | signed as supplied by the provider; cap strength uses the magnitude |
| 2 m temperature | 24.1 °C | direct | model, 2 m above ground | — |
| 2 m dew point | 20.7 °C | direct | model, 2 m above ground | — |
| Precipitable water | not available | unavailable | whole atmospheric column; column moisture, not rainfall | — |
| 700–500 hPa lapse rate | 5.96 °C/km | calculated | between the 700 and 500 hPa levels | (T700 − T500) ÷ (Z500 − Z700) |
| Deep-layer shear (0–6 km) | 37.1 km/h (20 kt) | calculated | 10 m wind vs wind at 6 km above ground | 10 m wind vs wind interpolated to 6 km above ground between bracketing pressure levels (geopotential height); coarse vertical resolution |
| 10 m–850 hPa bulk vector shear | 7.2 km/h (3.9 kt) | approximate (source: approximation) | 10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear; layer about 1 km deep | 10 m to 850 hPa vector difference over 1 km above ground |
| Freezing level (above ground) | 4039 m | calculated | height of 0 °C above ground level (AGL) | 0 °C height interpolated between 850–500 hPa, minus ground height |

Comparison key: ukmo_global_deterministic_10km | run 2026-12-26T18:00:00.000Z | valid 2026-12-28T19:00 | Toowoomba

Comparing values between exports or records: (1) same model, initialisation, valid time and point = the same forecast value; (2) same model, point and valid time from a different initialisation = forecast evolution between runs (a legitimate comparison); (3) a different valid time or point = a different selection, not a change in the forecast; (4) different models at the same point and time = an inter-model comparison, subject to each parameter's comparability. Each record's comparison_key gives model, initialisation, valid time and point.

Distances are from the place centre in the Worker's geography to each model grid point (great-circle, one decimal). Elevations are Open-Meteo's 90 m digital elevation model at the requested point (its statistical downscaling target), not the model's own terrain. Lead time = valid time − model initialisation, in hours. Heights are marked above ground level (AGL) or above mean sea level (ASL). Deep-layer shear (0–6 km) and 10 m–850 hPa bulk vector shear are different quantities; 10 m–850 hPa shear is never 0–1 km shear.

## Evidence

Model values at the place only (local common hour or most-supportive picks at the place); regional picks are in the Deep and Severe profiles. Supporting and limiting items compare values with the class definitions the app's Worker publishes (thresholds); they restate the app's own classes and are not new thresholds, probabilities or hazard predictions.

### Supporting evidence

- CAPE 1180 J/kg — NOAA GFS (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's 'elevated' class (1000) for instability.
- Deep-layer shear (0–6 km) 49.7 km/h — NOAA GFS (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Precipitable water 44.8 mm — NOAA GFS (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's 'elevated' class (40) for heavy rain.
- Freezing level 4102 m — NOAA GFS (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's favourable level (4300 m).
- 700 hPa vertical velocity 0.17 m/s — NOAA GFS (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's ascent value (0.05 m/s).
- Model rain 2.3 mm/h at this hour — NOAA GFS (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's model-rain signal (0.5 mm).
- CAPE 2400 J/kg — UK Met Office Global 10 km (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's 'strong' class (2000) for instability.
- Deep-layer shear (0–6 km) 37.1 km/h — UK Met Office Global 10 km (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): at or above the app's 'some' class (37) for organisation if storms form.
- Freezing level 4039 m — UK Met Office Global 10 km (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's favourable level (4300 m).

### Limiting evidence

- 700–500 hPa lapse rate 6.03 °C/km — NOAA GFS (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700 hPa wind 13.4 km/h — NOAA GFS (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.
- 700–500 hPa lapse rate 5.96 °C/km — UK Met Office Global 10 km (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's lowest class ('some', 6.5) for hail growth; the app counts no support from it.
- 700 hPa wind 11.8 km/h — UK Met Office Global 10 km (most-supportive pick at Toowoomba, valid Mon 28 Dec 2026 19:00 AEST): below the app's lowest class ('some', 40) for damaging wind; the app counts no support from it.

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
- Missing information is not evidence for or against any weather event.

### Data limitations

- Most-supportive picks are each model's own most supportive hour and point in the sampled area. They are selectively sampled maxima: not one common hour, not representative conditions at the place, and they can change between exports without any change in the forecast.
- Freezing level methods differ between models: provider freezing level minus ground height | 0 °C height interpolated between 850–500 hPa, minus ground height.
- Approximate values (as labelled by the source): 10 m–500 hPa wind difference, 10 m–850 hPa bulk vector shear, Cloud base estimate (above ground), Mean wind 850–300 hPa.
- 10 m–850 hPa bulk vector shear spans a variable height above ground and is not 0–1 km shear.
- The 10 m–500 hPa wind difference is not 0–6 km shear.
- CAPE parcel type is not stated by the provider (surface-based or most-unstable) and may differ between models.
- CIN is shown with the provider's own sign; sign conventions differ between models, so inhibition strength is compared as |CIN|. The parcel definition is not stated.

## Forecasts (attributed separately)

Bureau of Meteorology (official forecast): Toowoomba, issued 2026-12-27T11:18:37+10:00; status ok.

| Date | Précis | Rain chance % | Min °C | Max °C | Storms mentioned |
| --- | --- | --- | --- | --- | --- |
| 2026-12-27 | Sunny. | 5 | — | 30 | no |
| 2026-12-28 | Possible storm. | 20 | 19 | 31 | yes |

SEQ Weather app model guidance (not an official forecast). What could happen (app): A few storm ingredients are present, but storms may not form.

The official BOM forecast and the app's model guidance are attributed separately and are not merged. They are different products: a public forecast text, a model grid-cell value and an ingredient-based class are not like-for-like measurements.

## Research extension

research-0: reserved, not included. Reserved for future research findings after explicit scientific approval. Empty in this production export.

Attribution: Model data © Open-Meteo.com (CC BY 4.0) from ECMWF, NOAA and DWD. Observations, forecasts and warnings © Bureau of Meteorology. Radar frames: RainViewer.
