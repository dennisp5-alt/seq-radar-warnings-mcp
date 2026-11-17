# Independent forecast engine: Stage 1 (shadow mode)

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
- **Engine vs BOM** (Stage 2 stores BOM's forecast at its issue time): daily maximum and minimum temperature, and rain occurrence, for the BOM forecast day.
- **Observation definitions:**
  - **Temperature and humidity:** the hourly value at the valid time against the station reading nearest that time, within ±15 min.
  - **Gusts:** the highest reading in the hour ending at the valid time.
  - **Rain:** hourly values are the total for the hour ending at the valid time, compared with increments of the station's running 9 am total. Daily rain uses the 9 am to 9 am day, as in Phase 7.
  - Each score names its station. Mooloolah scores use Nambour, which is labelled as approximate.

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
