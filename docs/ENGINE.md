# Independent forecast engine: Stages 1–3 (shadow mode)

Service 0.15.0 · engine `0.1.0-shadow` · Android unchanged (0.7.0)

## What it does
- Twice a day per area, it combines the four existing models (ECMWF IFS 0.25°, NOAA GFS, DWD ICON, UK Met Office 10 km) into its own 48-hour forecast.
- Each snapshot is stored once and never changed.
- Nothing in the app or the existing API changes. The output is experimental and not an official forecast.

| Area | Issue times (AEST) | Model points | Observation stored at issue |
|---|---|---|---|
| Toowoomba | 06:00, 18:00 | The severe engine's 6 Toowoomba points | Toowoomba 95551 (4 km) |
| Mooloolah Valley | 06:30, 18:30 | The severe engine's 5 hinterland points | Nambour 95572 (14 km; no station in the valley) |

## Method (v0)
- **Hourly values:**
  - **What is combined:** temperature, humidity, dew point, wind speed, gusts, cloud and rain, at the area's centre point.
  - **Combined value:** the **median** of the models that have a value. It needs at least 2 models, otherwise the hour stays empty.
  - **Spread:** the lowest and highest model values, and how many models contributed.
- **Wind direction:** circular median, plus the largest angle between models.
- **Rain:**
  - Per hour: how many models give 0.2 mm or more.
  - Per day: how many give 1 mm or more, plus the median total and its range.
  - These are counts of models, **not probabilities**.
- **Thunderstorm environment:**
  - Uses the severe engine's own rules (`severe-core.js`): alignment, two-model agreement and persistence, over the engine's window.
  - No new thresholds.
  - The same classes as the Severe tab, labelled experimental.
- **Delayed data:** scheduled model requests use a 15 s timeout and one immediate retry, and they don't skip a host that app requests recently found slow. Models that still fail get one more try after 90 s. A run published after the issue time is never used.
- **Missing data:**
  - Each model is recorded as used or not, with the reason: unavailable, published after issue, or missing fields (for example UKMO has no lifted index).
  - Fewer than 2 usable models stores a visible `insufficient_models` record with no hours.
- **Plain-English text:** built by fixed rules from the stored numbers. The text points out model disagreement when the top temperature range is 3 °C or more, or when the models split on rain.
- **No local adjustments yet.** Bias correction and local rules come only after verification (Stage 4).

## Independence from BOM forecasts
- `engine.js` imports only `severe-core.js`, `severe-models.js`, `observations.js`, `archive.js` and `engine-core.js`.
  - The BOM forecast module is unreachable from it. A test walks the import graph.
  - A second test runs the engine against mocked upstreams and checks it never requests a BOM forecast product, and that its output is identical whatever a BOM forecast says.
- BOM **observations** are stored as "observed at issue" context only. v0 does not use them in any calculation.
- Official warnings are unaffected.
- To make this possible, the severe engine's inputs moved to `severe-models.js`: sampling points, models, fields, fetch, run lookup and per-model analysis. The code is unchanged, and `severe.js` re-exports the same names.

## Archive (D1 migration 4, new tables only)
- **`engine_runs`:** one row per area and issue slot. It holds:
  - the issue slot and the actual issue time (UTC);
  - the engine version and mode;
  - per model: run initialisation time, run availability time, data fetch time, staleness, missing fields and grid point;
  - the observation at issue; daily summaries; text; thunderstorm blocks.
- **`engine_hours`:** one row per valid hour (lead 0–48 h). It holds:
  - the median, low and high of each variable;
  - the number of models and the thunderstorm class;
  - **each model's own values** (`per_model_json`), so later comparisons against each model and their plain average use exactly the same issue time, runs and valid hours.
- **Immutability:**
  - Database triggers refuse any UPDATE or DELETE on both tables.
  - Writes use `INSERT OR IGNORE`.
  - A run and its hours are written in one transaction. The hours are written only if that call's run row was the one stored (a nonce), so overlapping runs cannot mix.
- **No leakage:**
  - A snapshot uses only data fetched during its own run.
  - A model whose run was published after the issue time is excluded.
  - An observation newer than the issue time is dropped.
  - Hours start strictly after issue.

## Matching rules for Stage 3 (recorded now, applied then)
- **Lead time:** valid time minus the snapshot's actual issue time (UTC).
- **Engine vs individual models and the model average:** from the same snapshot only, so issue time, model runs and valid hours are identical by construction.
- **Engine vs the existing Phase 7 archive** (05:30 same-day and 11:00 next-day, Toowoomba only):
  - Compare only hours where both forecasts used the same model run (`run_init_utc` per model), with leads compared in bands (0–12, 12–24, 24–48 h).
  - Never compare a 06:00 engine issue against a 05:30 archive issue as if they had the same lead.
- **Engine vs BOM:** daily maximum and minimum temperature, and calendar-day rain, using the BOM forecast that was current at the engine's issue time (Stage 2, below).
- **Observation definitions:**
  - **Temperature and humidity:** the hourly value at the valid time against the station reading nearest that time, within ±10 min.
  - **Gusts:** the highest reading in the hour ending at the valid time.
  - **Rain:** hourly values are the total for the hour ending at the valid time, compared with increments of the station's running 9 am total.
  - Each score names its station. Mooloolah scores use Nambour, which is labelled as approximate.
- Daily windows are defined in Stage 2 below and are identical for every source.

## Stage 2: official BOM forecasts and observations archived for fair comparison (v0.16.0)
Nothing in Stage 2 feeds the engine, and nothing is scored yet.

**What is archived**
| Record | Table | Kind | Source |
|---|---|---|---|
| Independent engine snapshot | `engine_runs`, `engine_hours` (Stage 1) | `independent_engine` | Median of the four models, as issued |
| Each model's values | `engine_hours.per_model_json` (Stage 1) | `model_forecast` | ECMWF, GFS, ICON, UKMO, from the same snapshot |
| Official BOM forecast | `bom_forecasts` (new) | `official_forecast` | BOM town forecast IDQ11295 and public district forecast IDQ10606 (IDQ11290 before v0.17.0, which held no district wording), as issued |
| Station readings | `obs_records` (Phase 7, reused) | `measured_observation` | BOM station feed IDQ60801 |
| Station used for each area | `verification_stations` (new) | reference | Toowoomba 95551, 4.5 km; Nambour 95572, 13.6 km from Mooloolah Valley |
| Capture attempts | `baseline_log` (new) | log | Every attempt, including failures |

- **BOM forecasts** (D1 migration 5, new tables only):
  - Captured in the engine's own slots: Toowoomba at 06:00 and 18:00 AEST, Mooloolah Valley (BOM town Nambour) at 06:30 and 18:30. BOM issues routinely at about 04:20 and 16:20 AEST, so each engine slot captures the issue that was current when the engine ran.
  - The capture runs only after the engine has stored its snapshot, in a separate module (`baseline.js`) that `engine.js` cannot reach. Tests check the import graph.
  - Each row keeps the BOM issue time (local and UTC), next routine issue, capture time and slot, the day and its period, minimum and maximum, chance of rain, the rain range as text and as numbers, the town wording, the district wording and the icon code. Values BOM did not give stay null.
  - Rows are keyed by BOM issue time and day. A repeated capture of the same issue adds nothing; a new issue adds new rows. Triggers refuse UPDATE and DELETE.
  - Three days are kept per issue (today, tomorrow, the day after).
- **Observations:** the Phase 7 archive is reused, not duplicated. Nambour (95572) was added to its station list, now 17 stations. Readings keep source, observation time, fetch time and quality flags. Units are recorded in `verification_stations`: °C, %, km/h, mm since 09:00 AEST and hPa.
- **Mooloolah Valley:** BOM has no town forecast or station there. Nambour is both the nearest BOM forecast town and the nearest station, about 14 km north. Every Mooloolah record says so, and its scores will be labelled approximate.

**Daily windows (identical for every source and the observations)**
- **Daytime maximum for day D:** highest value from 06:00 to 21:00 AEST.
- **Overnight minimum for day D:** lowest value from 21:00 the evening before to 09:00 AEST.
- **Rain for day D:** 00:00 to 24:00 AEST, the period of BOM's chance of rain and rain range. A rain day is 0.2 mm or more.
- These replace the Stage 1 note that daily rain would use the 9 am day: BOM's forecast rain refers to the calendar day, so all sources are compared on that.
- BOM's minimum and maximum are compared with these windows. BOM's own definitions differ slightly (its maximum is for the day, its minimum for the night before), which is the reason for using the same fixed windows for every source.

**Matching rules**
- A forecast enters a comparison only if it was issued before the period starts (`issued_too_late` otherwise) and covers every hour of it (`not_covered` otherwise).
- BOM is the latest BOM issue at or before the engine's issue time, so both had the same information time.
- The four-model mean exists only for hours where all four models have a value. A three-model average is not called a four-model mean.
- Observations: readings with quality flags are excluded. Temperature needs at least 80% of the half-hours in the window; rain needs increments covering at least 90% of the day. Otherwise the value is null with the reason (`insufficient`, or `pending` before the window closes). Missing data is never zero.
- Hourly temperature pairs: forecast hour against a station reading within 10 minutes, for forecasts issued before the valid time.

**API:** `GET /api/engine/matched?area=toowoomba|mooloolah&day=YYYY-MM-DD` (read-only) returns, for each engine snapshot covering that day: lead in days, the daily values for the engine, each model and the four-model mean, the BOM forecast current at that issue, hourly temperature pairs, and the observed values with their status. It computes no scores.

**Scoring** is Stage 3 (below). No bias correction, weighting or calibration is part of Stage 2.

**Resources:** per engine slot, one BOM forecast request (cached 15 min at the edge) plus the district product: 8 BOM requests a day. D1: 3 rows per capture plus one log row, about 16 rows a day.

## Stage 3: verification and skill measurement (v0.17.0)
Stage 3 measures performance. It changes no forecast, weight or threshold, and nothing it computes reaches the engine (`engine.js` cannot import `engine-score.js` or `engine-skill.js`; tested).

**Records** (`engine_verification`, D1 migration 6, insert-once, UPDATE and DELETE refused):
- One record per area, day, variable, lead and scoring version, built by a scheduled job at 12:30 AEST (after the 11:30 observation capture).
- **Records are stored only once a day is final:** 60 hours after it ends, so day D is scored by the 12:30 run on D+3 (with two retries). BOM's station feeds keep about 72 hours and the archive captures them at 11:30 and 23:30, so the last capture that can add a reading from day D is 23:30 on D+2. A day that already meets the coverage minimum is **not** stored earlier: a late reading could still change a maximum, minimum, gust, rain total or hourly pair, and records cannot be changed afterwards. (v0.17.0 stored a record as soon as coverage passed. v0.17.1 corrects this as scoring version 2: any version-1 rows that v0.17.0 may store before the fix is deployed stay untouched in the table but are never read.)
- Each record keeps an ingestion audit: the latest archive capture time and the number of readings used.
- A new scoring method gets a new `score_version`; stored records are never rewritten.

**Leads are fixed issue slots, so no forecast is chosen after the weather:**
| Lead | Issue | Variables |
|---|---|---|
| `prev_evening` | 18:00 the day before (Mooloolah 18:30) | maximum, minimum, rain, gust, storms |
| `prev_morning` | 06:00 the day before (Mooloolah 06:30) | maximum, minimum, rain, gust, storms |
| `two_evenings` | 18:00 two days before | minimum only (the 48-hour run does not cover the next day's maximum window or the full rain day) |
| `h01_12` … `h37_48` | the one scheduled run whose lead for that hour falls in the band | hourly temperature |

- The 06:00 run of the same day is never scored for that day's maximum, minimum or rain: it is issued after those windows begin.
- Runs at other times (staging) are ignored and listed; a second record for the same slot is ignored.
- Each day counts once per variable and lead.

**What is scored**
| Variable | Sources | Measure |
|---|---|---|
| Daytime maximum, overnight minimum | engine, ECMWF, GFS, ICON, UKMO, four-model mean, BOM | MAE, signed bias, RMSE |
| Hourly temperature | engine, four models, mean | MAE, bias, RMSE; summed per day |
| Rain amount | engine, four models, mean | MAE, bias (BOM gives a range, not an amount) |
| Rain occurrence (≥ 0.2 mm) | engine, four models, mean | hits, misses, false alarms; POD, FAR, CSI, frequency bias |
| BOM chance of rain | BOM | Brier score; Brier skill against the sample's rain-day frequency |
| BOM rain range | BOM | count of days the measured total fell within, below or above the range |
| Engine against BOM, rain | engine, BOM | Brier score on identical days (the engine's yes/no scores 0 or 1 a day). The rain-day and dry-day minimums are counted on those paired days. No probability is made from model counts. |
| Strongest gust | engine, four models, mean | MAE, bias. The station reports the strongest gust in the 10 minutes before each reading, so the measured daily maximum is a lower bound and a positive forecast bias is expected. |
| Storm environment (Toowoomba area) | engine classes; BOM storm wording | contingency per hazard (thunderstorms, severe storms, large hail, damaging wind, heavy rain) at Elevated or higher, against the Phase 7 observed outcomes; timing against the first measured event |

- Observed storm outcomes exist only for the Toowoomba area (several stations plus reports). Mooloolah Valley has no storm observation source, so its storm records say so.
- Unknown outcomes are not negatives. Warnings are not events (a warned day with no measurement or report stays unknown). Each storm record keeps the evidence behind each outcome: gusts and heavy rain are station measurements; large hail is known only from eyewitness or third-party reports (no instrument measures hail) and is labelled so.

**Model values are excluded, never estimated, when:** the engine did not use the model; the model run was published after the issue time; or the model's grid point is more than 35 km from the area centre. The four-model mean exists only when all four are present.

**Observations:** readings flagged by the archive (implausible values, a decreasing rain counter, a moved station) or failing the same range checks now are excluded and counted; duplicates count once. Temperature windows need 80% of their half-hours; a day of hourly temperature counts when at least 18 of its 24 hours pair with a reading within 10 minutes.

**Statistics**
- **Unit of evidence:** the weather day. Hourly pairs are summed per day, so hundreds of hours from two days are still two days.
- **Minimum:** 30 complete matched days per area, variable and lead before any comparison or ranking is published. Rain occurrence, Brier scores and storm scores also need at least 5 events (and 5 non-events where relevant); storm timing needs 5 timed cases.
- **Same sample:** every comparison uses only days where both sources and the observation exist; the ranking uses only days where every model source exists.
- **Uncertainty:** 95% interval of the difference in mean error from a non-overlapping block bootstrap (blocks of 3 consecutive scored days, 400 resamples, fixed seed). "Lower error" is stated only when the whole interval is below zero; otherwise "no clear difference". A skill score is shown only alongside a comparison that has enough days.
- **Below the minimum:** the report says "Collecting verification data — insufficient evidence for a reliable model ranking." A source's own error figures are published only once that source has 30 days itself; comparisons, hit and miss counts, range counts and timing counts below their minimums are withheld from the public report. Provisional figures and diagnostics appear only in the authorised view, labelled as not for publication.
- **Diagnostics** (warm or cool bias, missed rain, false rain, excessive rain, storm timing, model disagreement, missing data) are recorded for Stage 4 review. Nothing changes automatically.
- Only forecasts archived in real time before the weather are scored. The historical backtest (near-analysis data) is never mixed in. The 16 November 2026 storm predates the engine and is not an engine verification.

**Access (v0.17.1).** Raw engine forecasts are private until verification supports publication:
- `/api/engine`, `/api/engine/matched`, `/api/engine/day` and `/api/engine/issue` need `Authorization: Bearer <token>`, where the token is the Worker secret `ENGINE_API_TOKEN` (at least 32 characters; set in Cloudflare, never in the repository). Without it they return 401 `restricted`. With no secret set, they are closed to everyone.
- Tokens are never accepted in the URL, compared in constant time, and never revealed; responses do not say whether a secret is configured.
- `/api/engine/skill` stays public, without provisional figures. With the token it also returns the internal diagnostics (not cached).
- No MCP tool and no Android screen reads engine data. Official BOM forecasts and every Android feature are unchanged.
- Set the secret: Cloudflare dashboard → Workers & Pages → seq-radar-warnings-mcp → Settings → Variables and Secrets → Add → type Secret, name `ENGINE_API_TOKEN`. Secrets persist across Workers Builds deployments.
- A read-only check of the live public API: `.github/workflows/production-check.yml` (run it manually from Actions).

**API (read-only)**
- `GET /api/engine/skill?area=toowoomba|mooloolah` with optional `days` (default 90, up to 365) or `from`/`to`, `lead`, `variable` (tmax, tmin, rain, gust, storm, hourly_temp), `model` (comma list of sources) and `min_coverage` (0.8–1). Coverage, results, comparisons, diagnostics and data quality. Cached at the edge for an hour.
- `GET /api/engine/day?area=&day=YYYY-MM-DD` (private): the stored records for one day, with links to the forecasts as issued.
- `GET /api/engine/issue?run_id=toowoomba|2026-11-17T18:00` (private): one snapshot exactly as stored at its issue time.

**Resources:** the job uses about 10 database queries per area and one insert statement (all rows through `json_each`), no external requests, and about 3–7 ms of CPU per day scored (measured in Node 22). It writes about 15 records per area per day (roughly 20 KB). A full 90-day skill report takes about 30–40 ms of CPU once 90 days exist (measured; less with filters or fewer days); it is computed at most once an hour per Cloudflare location because of the edge cache, the same tolerance the severe endpoint already relies on.

**Stage 4 can begin when:** at least 30 complete matched days exist for the variable and lead in question in both areas (about mid-to-late December 2026 for temperature: the first scored day is 18 November, stored on 21 November), with the BOM baseline captured on most of those days; rain and storm work needs more, because events are rarer (likely 60–90 days, through the storm season).

## Schedule and free-plan resources
- **Cron:** no new cron trigger. The engine uses four slots of the existing half-hourly trigger: 20:00, 20:30, 08:00 and 08:30 UTC.
  - None of these is used by the existing archive or severe jobs.
  - Each invocation handles one area.
  - The engine starts only after that half hour's warning log has finished and been stored.
- **External requests per engine run:** 4 model requests, 4 run lookups (cached 15 min; 8 if the API host fails and the S3 mirror is used) and 1–2 observation requests. With the warning log that is about 10–17, against a limit of 50.
- **D1 per run:** about 4 queries and 49 rows written. Per day that is about 200 rows (about 400 with indexes), against the free limit of 100,000. Storage is about 31 KB per run (measured), roughly 45 MB a year. The free plan allows 500 MB per database, and this one is about 1.2 MB today.
- **Open-Meteo:** 16 requests a day. Weighted by locations and variables, that is about 500 call-equivalents a day, against the free limit of 10,000.
- **CPU:**
  - Measured in Node 22: about 3 ms JSON parsing, plus 17–28 ms (warm) to about 45 ms (cold) for the thunderstorm analysis per area. The hourly combination itself takes about 2 ms.
  - That is above the free plan's nominal 10 ms. It is the same work as the existing 05:30 severe job, which has completed every day (stored 15 Nov 19:30, 16 Nov 01:00 and 16 Nov 19:30 UTC). This relies on Cloudflare's stated tolerance for occasional overruns.
  - If a run were ever stopped, it stores nothing (one transaction) and shows as a gap in `/api/engine`. The warning log for that half hour is already saved.

## Feature switch and rollback
- `ENGINE_MODE` in `wrangler.jsonc`:
  - `shadow`: runs and archives. This is the Stage 1 setting.
  - `off`: no runs, and `/api/engine` reports disabled. This is also the result when the value is missing or unknown.
  - `visible`: reserved, and runs as shadow in Stage 1.
- **Rollback:** set `ENGINE_MODE` to `"off"` and push, or change the variable in the Cloudflare dashboard until the next deploy. Stored snapshots stay. The app never depended on them.
- `ENGINE_TEST_ANY_SLOT=1` is for staging only. It runs both areas on any half hour, and production never sets it.

## API
`GET /api/engine?area=toowoomba|mooloolah&limit=1..4` is read-only. It returns the latest snapshots, labelled "Experimental independent forecast in shadow mode. Not an official forecast, not shown in the app, not yet verified." The app does not call it.
