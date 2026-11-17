# Phase 7: forecast verification and accuracy

Service 0.12.0 · Android 0.5.0 (Accuracy tab) · web `/accuracy` · API `/api/accuracy`, `/api/accuracy/day?date=`,
`/api/accuracy/case?id=` · MCP tool `get_forecast_accuracy`

The aim is to find out, by defensible methods, how accurate the forecasts are. It is not to make them look
accurate. Until enough cases exist, every score reads **Insufficient evidence**.

## 1. Review of what existed (and what was wrong)
| Piece | Status before Phase 7 | Action |
|---|---|---|
| `severe_assessments` (05:30 d0, 11:00 d1), insert-once | Sound, but only daily maximum classes and the earliest peak block were stored | Kept unchanged. New `assessment_blocks` stores every block's classes (insert-once) |
| `severe_events` warning log every 30 min | Sound as warning evidence. **Cancellation notices were logged as warnings** (15 Nov) | Cancellation and final notices are now skipped when logging and excluded when verifying |
| `severe_outcomes` | **Counted a BOM warning as an observed severe event** | Kept as a legacy table. Phase 7 uses `hazard_outcomes`, which keeps warnings and observations apart |
| `verified_daily` (model runs from the Open-Meteo single-runs API vs BOM) | Useful. Rain compared only 9 am to an evening hour, not the whole rainfall day | Kept. Phase 7 adds its own pre-event model archive and full 9 am rainfall days |
| BOM observations | Read live only (about 72 h), never stored | Now archived twice daily with quality flags |
| Peak-period choice | Ties resolved to the **earliest** block | Ties are now recorded and shown |

## 2. Data and tables (D1, additive migrations)
`schema_migrations` records versions. All tables are new, and existing tables and rows are never altered.

| Table | Kind | Content |
|---|---|---|
| `forecast_points` | forecast, insert-once | ECMWF/GFS/ICON hourly temperature, gust and rain at the Toowoomba station point, captured at 05:30 (same day) and 11:00 (next day). Includes run time, availability time, issue time, valid time, lead hours and grid point |
| `assessment_blocks` | forecast, insert-once | Every 6-hour block's classes from each archived severe assessment |
| `obs_records` | observation | BOM readings from 17 automatic weather stations, with source, fetch time and quality flags. Eight stations within about 80 km count for Toowoomba: Toowoomba, Wellcamp, Oakey, Gatton, Anduramba (portable), Warwick, Amberley and Dalby. The others (Kingaroy, Archerfield, Brisbane, Greenbank, Beaudesert, Brisbane Airport, Applethorpe, Sunshine Coast and Nambour) are archived for future areas. Nambour (95572) is the verification station for Mooloolah Valley in the independent engine, about 14 km away ([ENGINE.md](ENGINE.md)). A station whose feed position is more than 15 km from its registered one, such as a moved portable station, is flagged and excluded |
| `station_days` | derived | Daily readings, half-hour coverage and flagged count per station, so the report never scans raw readings |
| `local_reports` | observation | Eyewitness and third-party reports with provenance, verification and confidence. Added only from reviewed files in the repository, so there is no public write endpoint |
| `hazard_outcomes` | derived | Per hazard: **warned** (BOM warning evidence) and **observed** (measurements and reports), each true, false or unknown |
| `verification_days` | derived | Per day, lead, model and variable: n, MAE, bias, RMSE, rainfall totals and status |

Scheduled jobs:
- **05:30 and 11:00:** forecast points, captured with the severe archive.
- **11:30:** observation capture, then verification of yesterday.
- **23:30:** a second observation capture.

The added cost is about 17 BOM requests twice a day, plus 1 Open-Meteo request (3 models, 1 point) twice a day. That is well within free limits.

## 3. Rules
- **Time alignment.** A forecast is used only if it was issued before its valid period. Hourly pairs need a reading within 10 minutes of the valid hour.
- **Rainfall day.** The day runs 09:00 to 09:00 AEST. BOM's 09:00 reading still holds the closing day's total, with the reset at the next reading; this was checked on the 13–16 Nov feeds of four stations. A day is scored only when:
  - it has closed;
  - a clean reading exists within 45 minutes of its end;
  - the forecast covers all 24 hours;
  - the forecast was issued before 9 am.

  Otherwise the day is open, incomplete, questionable (counter fault) or missing, never zero.
- **Interval rain** is derived only between consecutive readings at most 35 minutes apart, in the same rainfall day, and only when not decreasing. It is never derived across gaps or resets.
- **Quality flags** cover implausible temperature, gust, humidity or pressure; dew point above temperature; gust below the mean wind; rain counter decreases; and a stale newest reading. Flagged values are excluded, not corrected.
- **Observed hazards:**
  - wind: a measured gust of at least 90 km/h;
  - heavy rain: at least 30 mm in 60 minutes at a station. This is a flash-flood proxy, not a BOM criterion. Reported runoff is not a measurement;
  - large hail: a report of at least 20 mm, because no station measures hail;
  - thunderstorm: a hail, thunder or lightning report, or a station convective signature (a fall of at least 4 °C in 30 minutes with a gust of at least 50 km/h).

  "Not observed" needs good coverage at two or more stations. For hail and thunderstorms it also needs a day with no storms at all. Otherwise the outcome is unknown.
- **Warnings** count only those naming the area. A day with fewer than 24 feed checks has warned = unknown.
- **Scores:**
  - severe hazards: hits, misses, false alarms, correct negatives, POD, FAR, CSI and bias. Shown only with at least 30 cases and 5 observed events;
  - continuous variables: MAE, bias and RMSE, with at least 24 pairs per model-day;
  - model rankings: only on days when every model has identical samples, with at least 7 such days (14 for rainfall);
  - timing: averages need at least 5 measured events. Eyewitness or approximate times are never scored.
- Same-day and next-day forecasts are scored separately.

## 4. Diagnostics and proposals
The report lists recurring errors:
- storms later than the forecast peak;
- large hail with a low hail class;
- heavy rain with a low rain class;
- forecasts made with fewer than three models.

Each comes with its cases and likely cause. A pattern is called "repeated" only from three cases.

Proposed rule changes are replayed on stored engine inputs from archived cases, using `cases/replay-engine.js` and `evaluateCandidate`, and compared with the current rule on the same cases. **Nothing is adopted automatically**, and historical forecasts are never rewritten.

## 5. Limitations
- The archive began on 15 Nov 2026. Most scores will read insufficient evidence for months, by design.
- Hail and thunder have no free automatic observations, so they depend on reports and are often unknown.
- Station points cannot see storms between stations. Eight BOM stations cover the Toowoomba area. BOM flood-warning rain gauges are denser but are published only as HTML bulletins, so they are not used yet.
- WeatherMation data is used only as a reported reading (screenshot), not ingested. Its licence and data access have not been established.
- Forecast points are archived for Toowoomba only.

## 6. Tests
`test/accuracy.test.js` has 25 tests on real 16 Nov BOM feeds and a real SQLite database, through a D1-compatible adapter. It covers every rule above, plus:
- migrations: idempotent, with existing records untouched;
- duplicate and idempotent scheduled runs;
- insert-once forecasts;
- the replay matching the archive;
- the proposal summary;
- the read-only report.

Android `AccuracyTest` uses the report the real pipeline produces and checks the Accuracy tab at 360 dp and 130% font.
