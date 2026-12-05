# USQ Toowoomba Ag Plot (WeatherMation Live) as a supplementary observation source: investigation

Status: **investigation only; nothing is collected or deployed.** This is a separate development task, kept apart from the approved 0.20.3 work. There is no forecast weighting, threshold or engine change, and no Android build.

## 1. Data access: what is established and what is not

| Question | Finding |
|---|---|
| Platform | WeatherMation is Environdata's weather-station platform, offered hosted or self-hosted. Its standard pages include Current Readings, Historical Readings, Download Data, Disclaimer, Terms & Conditions and About/Licencing. |
| Is the station public? | Yes for current readings. "USQ Toowoomba Ag Plot" appears, with "USQ Waverley" and "USQ Yargullen", in the station list of a WeatherMation Current Readings page viewed while "Not logged in". |
| Public API | **Not established.** No documented public API was found. Historical readings and Download Data are menu items, but whether they work without a login for this station is unknown. |
| Terms of automated access and reuse | **Not established.** The platform's Terms & Conditions and About/Licencing pages could not be retrieved from this workspace. Without them there is no permission for automated collection. The data belongs to the University (UniSQ), so republishing it in the app or in public posts needs their permission as well. |
| Update frequency | **Not established.** The owner's screenshots imply readings timestamped to the second (16:16:24 on 16 Nov; 5:18 on 6 Dec). The logging interval needs the station's own readings to confirm. |
| Site | Relocated to the Flume Compound on 1 February 2023 (owner information). Exact coordinates and elevation are not yet confirmed; the UniSQ Toowoomba campus is about 7 km south of the BOM Toowoomba station. The old USQ Physics station pages (27.605 S, 151.919 E, 693 m, last updated 2013) are a different, retired station and must not be used for this site. |

The missing piece is the station's WeatherMation address. With it, the next step is to read the platform's terms and check the readings endpoint and its update interval by hand: a handful of requests, no scraping.

## 2. Fields and their handling (proposed)

| Field | Use | Notes |
|---|---|---|
| Observation time | Yes | Kept exactly as published, in its own time zone. Never replaced by the fetch time. |
| Air temperature | Yes | Range check −10 to 50 °C; step check (more than 8 °C in 10 min is flagged, not dropped). |
| Relative humidity | Yes | 1–100 %. |
| Dew point | Calculated | From temperature and RH (Magnus), labelled calculated. |
| Rain since 9 am | Yes | Must reset at 09:00. A missing value stays missing, never zero. A drop without a reset is flagged. |
| Wind speed and direction | Yes | Persistent 0 km/h is flagged `wind_stuck_zero` when 0 has held for 3 hours or more while BOM Toowoomba reads 10 km/h or more. Only flagged, never corrected. |
| Peak gust | Yes | 0–250 km/h. A gust below the mean wind is flagged. |
| Station pressure | Yes, labelled | **Station-level pressure** (about 930 hPa at this height; 933.9 hPa on 16 Nov), stored as `pressure_station_hpa`. It is never compared with or written as MSL pressure, and no MSL reduction is attempted without a confirmed elevation. |
| Solar radiation | Yes | 0–1400 W/m²; must be near 0 at night. |
| Soil temperature | **No** | The −20 °C soil reading is physically implausible. The existing third-party check already flags it (`soil_temperature_implausible`). Not used without separate validation. |

**Stale data.** A reading older than 30 minutes is shown as stale. Once the real interval is known, the threshold becomes three times that interval. Sensor outages appear as gaps with their start and end times, never filled.

## 3. Verification (proposed)

- **BOM Toowoomba (95551) stays the primary reference.** USQ becomes its own station key (`usq_agplot`), with source `weathermation` on every row, so BOM and USQ are always separately identifiable.
- **Compared separately.** Forecasts are verified against each station on its own and reported side by side. Readings are never averaged into one verification result.
- **Forecast point.** USQ would need its own forecast point at the Flume Compound coordinates, added to the existing regional request. That costs +1.2 weighted Open-Meteo calls per archive run, +2.4 a day.
- **Geography.** The site is about 7 km south of the BOM station, toward Kearneys Spring and the southern escarpment. The elevation difference is to be confirmed once the site's elevation is known.
- **Briefing.** The technical Daily Forecast Briefing would list the latest USQ reading under OBSERVATIONS, labelled as a third-party station, with its age and any flags.

## 4. Resource use (proposed)

Collection would use one request to the WeatherMation readings endpoint every 30 minutes, inside the existing half-hourly job: 48 requests a day, no Open-Meteo use, and about 48 database rows a day (about 0.5 MB a year). If the terms ask for less, the interval follows them.

## 5. Proposed implementation, once access and terms are confirmed

1. A WeatherMation adapter with the quality checks above, tested against recorded sample readings.
2. A new station `usq_agplot` in the observation archive (migration), with `pressure_station_hpa` and `solar_wm2` columns.
3. A forecast point and version 2 point verification for USQ, on its own.
4. A USQ line in the technical briefing.
5. Attribution: "USQ Toowoomba Ag Plot via WeatherMation (Environdata)", or whatever the terms require.
6. A review PR first; deployment only after your approval.

## 6. Evidence use now

Until collection is approved, USQ readings enter only as reported readings from owner screenshots, the same as on 16 Nov (`third_party_station`, kept separate from BOM). The 5 Dec event record (`cases/pending/2026-12-05-toowoomba.js`) does this for the 1.0 mm reading.
