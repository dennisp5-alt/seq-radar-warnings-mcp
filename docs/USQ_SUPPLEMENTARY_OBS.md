# USQ Toowoomba Ag Plot (WeatherMation Live) as a supplementary observation source: investigation

> **CLOSED, DEFERRED (owner decision, 6 Dec 2026).** The automated WeatherMation/USQ integration is cancelled to keep development simple and to avoid third-party permission requests. There is:
> - no automated WeatherMation collection;
> - no USQ forecast point;
> - no database or Android change for USQ;
> - no outstanding owner action, and no permission request will be sent.
>
> USQ readings may still be used as supplementary evidence from owner-supplied screenshots (`third_party_station`), kept separate from BOM. One example is the 1.0 mm reading at 05:18 AEST on 6 Dec in the 5 Dec event record. The findings below are kept for reference, in case this is revisited.

Status at closure: investigation only. Nothing was collected or deployed. This is a separate development task, kept apart from the approved 0.20.3 work. There is no forecast weighting, threshold or engine change, and no Android build.

## 1. Data access and permission (investigated 6 Dec 2026)

*(Superseded by the closure above. The architecture was approved in principle earlier on 6 Dec, then cancelled.)*

| Question | Finding |
|---|---|
| Platform and station | WeatherMation (Environdata), `https://www.weathermation.net.au/MobileCurrentReadings.aspx`, station "USQ Toowoomba Ag Plot" (listed with USQ Waverley and USQ Yargullen). |
| Access gate | Since 17 Sep 2024 ("upgraded security policies"), every browser must accept Environdata's Terms and Conditions before using the site. Both the readings page and `TermsConditions.aspx` show only this gate. |
| Detailed terms | Behind a "View Detailed Terms & Conditions" link. The text was not retrievable here: neither the gate pages nor search show it. **No published clause permits automated access, scraping or redistribution, and none was found allowing it.** |
| Ownership | Station owners retain ownership of their data (Environdata). The data therefore belongs to UniSQ. Public no-login viewing is an owner setting, and it is not a licence to collect or republish. |
| Update frequency | Live readings typically every minute on cellular or LAN links (every 2 hours by satellite). Historical data updates within minutes of the station saving its summary. |
| API | None documented. |
| Sanctioned export | WeatherMation offers scheduled **Email, SMS, FTP and SFTP data notifications** that the station owner configures, sending the data where they choose on a set schedule. This is the clean integration route: UniSQ would send readings to us by permission, with no scraping and no click-through acceptance by software. |
| Site | Relocated to the Flume Compound on 1 Feb 2023. Coordinates and elevation are **not confirmed**: they are to come from UniSQ or the station metadata. |

**Decision.** The Worker will not accept the click-through terms, and it will not request or parse the readings page, unless one of these is in place:
- (a) written permission from UniSQ, the data owner, and Environdata's terms or written confirmation allowing automated access; or
- (b) a scheduled export configured by UniSQ to an address or SFTP location we control.

Route (b) is preferred. Until then, USQ readings enter only as owner-supplied screenshots (`third_party_station`).

**Permission request (not sent; cancelled with the integration).** It would have asked for:
- permission for non-commercial verification use, with attribution;
- whether readings may be shown in the app or in public posts;
- a scheduled export (SFTP or email, 30-minute summaries) as the preferred method;
- the station's coordinates, elevation and sensor list;
- the logging interval and a maintenance contact.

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

- **Export route (preferred):** inbound files only, with no requests to WeatherMation.
- **Permitted polling (if allowed instead):** one request every 30 minutes inside the existing half-hourly job, which is 48 a day.
- **Either way:** no Open-Meteo use, and about 48 database rows a day (about 0.5 MB a year). The forecast point adds +2.4 weighted Open-Meteo calls a day.

## 5. Proposed implementation, once access and terms are confirmed

1. A WeatherMation adapter with the quality checks above, tested against recorded sample readings.
2. A new station `usq_agplot` in the observation archive (migration), with `pressure_station_hpa` and `solar_wm2` columns.
3. A forecast point and version 2 point verification for USQ, on its own.
4. A USQ line in the technical briefing.
5. Attribution: "USQ Toowoomba Ag Plot via WeatherMation (Environdata)", or whatever the terms require.
6. A review PR first; deployment only after your approval.

## 6. Evidence use now

Until collection is approved, USQ readings enter only as reported readings from owner screenshots, the same as on 16 Nov (`third_party_station`, kept separate from BOM). The 5 Dec event record (`cases/pending/2026-12-05-toowoomba.js`) does this for the 1.0 mm reading.
