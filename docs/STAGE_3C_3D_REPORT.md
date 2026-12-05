# Stage 3C and 3D: development report (for review, not deployed)

Owner approvals of 5 Dec 2026, items 3–8, plus the Social Media Forecast Publishing addendum. Everything here is on the branch `feature/stage3c` and needs the owner's review before production. `ENGINE_MODE` stays `shadow`. No production weighting, bias correction or threshold change. The 30-matched-day and minimum-event requirements are unchanged.

Already deployed (approved): PR #19 (backend 0.19.2, migration 7) and PR #20 (25–26 Nov evidence, migration 8).

## 1. Storm outcomes, version 2: the forecast window (`outcome-v2.js`, migration 9)

**What it does.** Each archived storm forecast is judged only on its own valid period: same day from the 05:30 issue to 24:00, next day the whole day. It keeps four kinds of evidence apart:

- **confirmed observed:** station measurements, or reports timed inside the window;
- **local warning:** official polygon, council area or town named;
- **district warning:** district or possible regional match. This is warning evidence only, never local proof;
- **unknown:** too few stations, too few warning checks, or a report whose time cannot be placed.

It also applies these rules:

- An event before the issue time is excluded and listed. When a qualifying event follows inside the window, that later event is used.
- A missing report never counts as proof that no storm occurred.
- Version 1 outcomes and every archived forecast stay unchanged. Version 2 rows go to a separate `hazard_outcomes_v2` table, insert-once and immutable once the day is final (60 h).
- Only scheduled records are scored; off-schedule records are listed separately.

**Recalculated differences on the live archive (computed by the deployed code, 11:30 AEST 5 Dec).** These are the 31 scheduled records final so far (16 same day, 15 next day, 16 Nov to 1 Dec), as `/api/accuracy` → `severe_v2.differences` reports them. Before deployment I predicted these by hand, and got one wrong: 29 Nov organised becomes *unknown*, not a false alarm, because large hail cannot be ruled out on that day.

| Day | Lead | Hazard | Version 1 | Version 2 | Why |
|---|---|---|---|---|---|
| 16 Nov | d0 | hail | observed (miss) | **unknown** (`local_warning_only`) | The 40 mm hail report has no recorded time, so it cannot be placed inside the 06:00–24:00 window. Untimed reports count only for whole-day (next-day) windows. |
| 25 Nov | d0 | development, organised, hail | unknown | **not observed** | Positive quiet evidence inside the window: at least 2 well-covered stations, no storm signature, no rain of 1 mm or more in an hour, warnings checked with none local. Not based on a missing report. |
| 26 Nov | d0 | development, organised, hail | unknown | **not observed** | As above. The 2.6 mm at Toowoomba fell at about 02:00–05:30, before the window. |
| 29 Nov | d0 | organised | observed (hit) | **unknown** | Warwick's 32.4 mm/h (about 01:00–02:00) and all six warnings came before the issue. Inside the window there was no gust of 90 km/h or more (Oakey peaked at 80) and no 30 mm hour (Oakey peaked at 24.4), but hail cannot be ruled out after Oakey's storm, so organised stays unknown. |
| 29 Nov | d0 | heavy rain | observed (hit) | **not observed (false alarm)** | As above. |

**Contingency, same day (hits/misses/false alarms/correct negatives/skipped):**

| Hazard | Version 1 | Version 2 |
|---|---|---|
| Development | 2/0/0/11/7 | 2/0/0/10/4 |
| Organised | 2/0/0/11/7 | 1/0/0/10/5 |
| Hail | 0/1/0/11/8 | 0/0/0/10/6 |
| Rain | 1/0/0/18/1 | 0/0/1/15/0 |

The next-day lead has no changed outcome, because its window is the whole day. Every hazard on both leads remains *insufficient evidence*, so no published status changes. Version 1 has 4 more same-day records (2–5 Dec) because its finality rule differs.

**Owner item.** If you can recall roughly when the 16 Nov hail fell (for example "early afternoon"), it can be added as a new, dated amendment report. The original stays unchanged, and the hail could then be placed in the same-day window.

## 2. ECMWF Single Runs backtest (`tools/backtest-runs`, GitHub Actions only)

The backtest is labelled "ECMWF only. Not a four-model comparison." Its results stay apart from live verification and never count toward the 30-day threshold. It runs only on GitHub Actions, never in the Worker, so live and scheduled requests are never competed with.

**How it fetches**

- **Runs:** only runs available at the historical issue time (initialised at least 8 h before), and no reanalysis.
- **Budget:** weighted calls are counted before each request. Limits are 300 a day and 150 a run.
- **429 handling:** after 2 consecutive 429s the job stops for the day.
- **Caching:** downloads are cached (actions/cache) and resume without duplicates. Network errors and 5xx are retried twice and never cached.
- **Missing data:** an hour without an observation is missing, never a pass.

**Pilot 1 (24 weighted calls).** This found two defects before any large run:

1. **No observations.** IEM holds no METAR archive for Toowoomba Airport (YTWB). Pilot days now use **Toowoomba Wellcamp (YBWW)**, archived since Nov 2020, with the forecast taken at the same point. Wellcamp is about 13 km west and lower than the live verification station (BOM 95551), so these are **not** the live Toowoomba-station scores.
2. **Network errors cached as permanent.** 8 of 24 requests failed with network errors and were cached as "unavailable". They are now retried and never cached.

**Model availability found by the pilot**

- `ecmwf_ifs` (IFS HRES, about 9 km) is in the archive for 2024–2026.
- `ecmwf_ifs025` (the 0.25° product the app uses) answered "run not available" for 2024 and 2025, and was available for Nov 2026. So the season backtest describes HRES, not the exact operational feed (see `docs/BACKTEST_SINGLE_RUNS.md`, "Differences from the operational model").

**Pilot 2 (36 weighted calls over two runs; 60 in total including pilot 1).** 16 of 24 run-days scored and 8 runs were not in the archive (all `ecmwf_ifs025` before 2026). Two runs that hit repeated network errors were not cached; they downloaded on the next run, which showed that resuming works without duplicates.

| Model, lead | Days | Hours | MAE °C | Bias °C |
|---|---|---|---|---|
| ECMWF HRES (`ecmwf_ifs`), same day | 6 | 114 | 2.02 | −1.46 |
| ECMWF HRES, next day | 6 | 144 | 1.91 | −1.52 |
| ECMWF 0.25° (`ecmwf_ifs025`), same day | 2 | 38 | 1.28 | −1.05 |
| ECMWF 0.25°, next day | 2 | 48 | 1.37 | −1.22 |

These are pilot-sized samples (2 to 6 days) and say nothing yet about skill. The 0.25° rows cover only the two Nov 2026 days, so they cannot be compared with the HRES rows. Points to note:

- **Cold bias.** The forecast was colder than observed on every scored day. The grid elevation (439 m) matches Wellcamp (438 m), so this is not a terrain mismatch. No correction is applied.
- **Network errors.** About a third of first attempts to the Single Runs host failed with network errors. Each retry is counted as weighted calls, so the season may cost up to about 1.4 times the base estimate.
- **Full season.** Oct–Mar 2024–26 is about 1,300 weighted calls before retries. At the 300-a-day cap that is 5–7 days. Switching needs the owner to set `mode: "season"` after reviewing the pilot.

Full rows: `backtest-runs/results.json` and `docs/BACKTEST_SINGLE_RUNS.md`, both written by the workflow.

## 3. Shadow diagnostics (`storm-diagnostics.js`, migration 10)

These fields are computed from data already fetched, with no new requests:

| Field | Status | How |
|---|---|---|
| Wet-bulb zero height | **calculated** when the 0 °C wet-bulb crossing lies between pressure levels | Psychrometric wet bulb from T and RH at each level, interpolated in height |
|  | **approximate** with `lower_bound_agl_m` when it lies below the lowest level | Lower bound only |
|  | **unavailable** when levels are missing | — |
| Hail-growth-zone instability | **approximate** | Surface-parcel buoyancy (Bolton LCL, pseudo-adiabatic ascent) at the pressure levels sampled in the lower hail-growth zone; lists the levels used |
| Hourly ingredient evolution | lapse rate 600–500 hPa **calculated**; CAPE, CIN, freezing level and precipitable water are **model fields** | Per hour of the valid window, per model: CAPE max, CIN min, wet-bulb zero, hail-zone buoyancy, 600–500 hPa lapse rate, freezing level, precipitable water |

**Storage.** About 17.5 KB per assessment for 4 models. That is 2 scheduled records a day, so about 35 KB a day or about 13 MB a year. Recovery records are written only when a record is missing. The live database is 10.9 MB, against the free D1 allowance of 5 GB.

The diagnostics are not used by any score. The freezing-level hail candidate is not activated, and no threshold changes.

## 4. Mooloolah Valley / Nambour: why `observation_unavailable`

| Finding | Cause | Defect? |
|---|---|---|
| 28 storm records unscored | There is no storm observation source outside Toowoomba, by design (warnings are collected per area, but outcomes and reports are verified only for Toowoomba) | No. Now labelled `no_observation_source_by_design` in `not_scored` |
| Rain days 16 and 23 Nov (both leads) | The Nambour gauge sent nulls (16 Nov 04:00–23:00 UTC; 23 Nov 02:30–23:00 UTC). It was a BOM outage, and the rule correctly excludes these days | No. Labelled `station_measurement_missing` |
| Hourly temperature 18–19 Nov (both areas) | Records from before 0.19.1 did not store forecast hours | No (historical). Labelled `pre_0191_forecast_or_station_unrecorded` |
| Station mapping and collection | Nambour 95572 at 13.6 km; 48 readings a day | Correct |

There was no confirmed defect to repair. The repair is the new classification, so the accuracy report says why each record was not scored instead of showing a bare `observation_unavailable`.

## 5. Regional preparation (`regional.js`, off by default)

The prepared locations are:

- Brisbane → Brisbane City
- Ipswich → Amberley
- Mooloolah → Nambour
- Sunshine Coast
- Warwick
- Kingaroy

Each location is kept independent; no result is shared between places. It is activated only with `REGIONAL_POINTS=on`, and Toowoomba is always fetched first.

**Actual weighted cost.** Open-Meteo counts one call per location in a multi-location request, so extra locations are not cheap:

| | Per archive request | Per day (2 requests) |
|---|---|---|
| Now (Toowoomba) | 1.2 | 2.4 |
| With 6 regional points | 8.4 | 16.8 |
| Added | 7.2 | **14.4** |

## 6. Daily Forecast Briefing and social-media publishing (Stage 3D)

**Backend: `/api/briefing` (`briefing.js`)**

- **Formats:** short, detailed, professional bulletin, independent vs BOM, technical.
- **Periods:** today, tomorrow, next 48 h, 7 days.
- **Other options:** independent or BOM-inclusive mode; emoji, hashtag and branding options (SEQ Weather Intelligence, StormDesk, none).
- **Templates:** deterministic, with no AI service. They use data the app already fetches (existing reuse windows); the 7-day outlook is read only for the 7-day period.

**Safeguards built into the templates and tested**

- Storm wording follows the environment class: "not favoured", "cannot be ruled out", "could support", "strongly supports". It is never a probability, and never "likely", "expected" or "severe".
- Chance of rain appears only as BOM's own figure, attributed, in BOM mode.
- Independent mode is labelled operational model guidance (ECMWF, GFS, ICON, UKMO), never the shadow engine.
- Experimental assessments are never called warnings.
- BOM warnings are attributed. "No warning matched" always adds that warnings can be issued at short notice; it is never an all-clear.
- Attribution lines: Open-Meteo CC BY 4.0, © Bureau of Meteorology. The screen reminds the user that the Open-Meteo free tier is non-commercial.
- Graphics: the fields and the 1080×1080, 1080×1350 and 1080×1920 sizes are prepared, but nothing is rendered.

**Android 0.9.1 (staging APK for review)**

- A header button opens "Forecast briefing and sharing", combined with the Daily Forecast Briefing in one screen.
- **Controls:** period, independent/BOM, format, branding, emojis, hashtags.
- **Requests:** one request per press of Generate. Editing, copying, sharing, Reset and Save make no request (tested).
- **Preview:** editable, with Copy, Copy without hashtags, Share (Android share sheet), Reset, and Save copy (timestamped, kept on the phone, up to 50, each can be deleted).
- **Publishing:** nothing is posted automatically.

The same release carries the two owner-requested text corrections:

- The Accuracy screen now says the report is **Toowoomba verification only**, with the backend's scope note.
- The model comparison names **UKMO** with ECMWF, GFS and ICON. The Outlook note correctly stays at three models, because the 7-day outlook uses only ECMWF, GFS and ICON.

## Manual items for the owner

1. Review this branch (PR) and the staging APK. Decide on deploying items 1, 3, 5 and 6. Regional points stay off until separately approved.
2. Review pilot 2, then approve switching the backtest to `mode: "season"`, or not.
3. Accept or reject Wellcamp (YBWW) as the backtest observation site.
4. Before any public or commercial posting, check the redistribution terms: Open-Meteo's free tier is non-commercial, and BOM material is © Commonwealth of Australia.
