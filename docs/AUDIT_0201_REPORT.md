# Post-release audit of backend 0.20.1 / Android 0.9.2: correction stage (backend 0.20.2, for review)

This responds to the ChatGPT audit of 5 Dec 2026. It is backend-only: no Android build was needed. The work is on branch `fix/post-release-audit` and is not merged or deployed. Regression tests for every finding are in `test/audit-020.test.js`, `test/briefing.test.js` and `test/storm-diagnostics.test.js` (333 Worker tests pass; 340 with the 0.20.3 controlled update).

Nothing in this stage changes production weighting, bias correction, severe thresholds or `ENGINE_MODE` (still `shadow`). Archives, verification history, social sharing and image cards are preserved.

## 1. Independent forecasts no longer take anything from BOM

**Finding confirmed.**
- `briefing.js` used `day.explanation`.
- That explanation comes from `glance.headlineExplanation`, which mixes in BOM's storm status ("Although BOM does not mention storms…") and BOM's own wording.
- The bulletin format printed it in independent mode.

**Fix.**
- `glance.js` now also builds `explanation_independent` using `independentExplanation(parts)`. It uses only the four models' hourly values; no BOM argument exists.
- In independent mode, the briefing uses only that explanation, the model temperatures, the model rain wording and the experimental storm environment. The storm environment is computed from models only; severe.js uses BOM for display alone.
- The Now screen's comparison explanation is unchanged.
- Official warnings remain, as separately attributed safety information.

**Tests.**
- Changing every BOM input changes neither the independent text nor the card fields, in every non-comparison format and period. The BOM inputs changed were the précis, figures, chance of rain, storm status, the explanation and the seven-day forecast.
- The glance-level independent explanation is identical with BOM absent, stormy or fine.

## 2. Complete technical briefings (`technical-briefing.js`)

There are three variants, through `/api/briefing` and the new connector tool:
- `format=technical&mode=independent`;
- `format=technical&mode=bom` (standard);
- `format=technical_comparison` (BOM and models side by side, with differences).

Each includes:

- **Observations:** the station's latest reading (T, Td, RH, wind, gust, MSLP, rain since 9 am) and its age. There is a 3-hour trend in temperature, dew point, pressure and wind, and every regional station's latest reading with its status.
- **Models:** source type (deterministic or ensemble fallback, with the reason), run initialisation time and age (stale flag), and retrieval time for ECMWF, GFS, ICON and UKMO.
- **Hourly by model:** temperature, rain, humidity, dew point, wind and gust. The text shows every 3 hours; the JSON `technical.per_model_hours` has all 48 hours.
- **Ingredients by model at the centre point, hourly:**
  - CAPE, CIN and lifted index;
  - freezing level and precipitable water;
  - bulk shear (10 m–500 hPa and 850–300 hPa);
  - 700–500 hPa lapse rate;
  - vertical velocity at 700 and 500 hPa.
- **Missing fields per model:** for example, Open-Meteo gives no CIN for ECMWF or ICON, and no LI, FZL or PW for UKMO. These are listed, never shown as zero.
- **Disagreements:** temperature spread of 3° or more, wet against dry models, and CAPE of 1000 or more against under 250 J/kg, plus the glance agreement lines.
- **Storm environment:** experimental classes and confidence.
- **Local verification:** the public version 2 accuracy report, labelled Toowoomba-only.
- **Radar:** newest frame age (past frames only).
- **Warnings:** feed state, check time and active matches with their relevance.
- **Freshness** of every source.

**No new upstream requests.**
- Per-model hours come from the At a Glance fetch.
- Ingredients come from the severe assessment's request, asked with the identical URL, which Cloudflare's edge cache answers (`cf.cacheEverything`, 30 min).
- Observations, warnings and radar use their existing reuse windows.

**Excluded, and stated in the text:** independent-engine predictions (private) and the shadow diagnostics (shadow mode).

### Final review corrections

- **Validity follows the period.**
  - Today runs from now to midnight; tomorrow is the full day; rolling covers 48 hours.
  - Seven days runs to day 7. A LIMITATION line states that hourly values and diagnostics cover only the first 48 hours, followed by a daily outlook section (ECMWF, GFS, ICON).
  - The storm environment says it covers 48 hours.
- **Comparable windows.**
  - Temperature, rain and CAPE are compared only on hours where every compared model has a value.
  - A model with values for less than 80% of the window is left out and named.
  - Rain totals never treat missing hours as zero, so a model with missing rain is never called dry.
  - With fewer than two comparable models the briefing says agreement could not be assessed, and never says "no large disagreement".
- **Full hourly copy (`detail=full`).** It lists every hour: temperature, rain, ensemble rain chance, RH, dew point, cloud, wind speed and direction, gust and CAPE. Ingredients are also every hour: CAPE, CIN, LI, FZL, PW, both shears, lapse rate, and ω at 700 and 500 hPa. Compact remains every 3 hours.
- **Provenance per source.**
  - Surface hourly values (At a Glance) show their own source kind, fallback and retrieval time. At a Glance requests no run times, and none are inferred.
  - Ingredients (severe assessment) show their own source kind, fallback, and run time with its age.
  - The two can differ, and each is labelled.
- **Cache reuse audited, not assumed.**
  - The technical briefing now reads the severe assessment's own data from memory (same computation), which makes no request.
  - Only if that is absent does it ask the identical URL again. It then reports Cloudflare's `cf-cache-status`: HIT means no upstream request; MISS counts as one.
  - Every upstream response now records its cache status.
  - The local run used memory for all four models.
- **48-hour image card.** The card's label line reads "today and tomorrow only (not the full rolling 48 hours)", so the existing Android renderer shows this with no rebuild. The fields also carry `period_coverage`.

## 3. ChatGPT read-only connector

- **Android version.** `ANDROID_VERSION='0.9.0'` is replaced by `ANDROID_LATEST_RELEASE='0.9.2'`. A test keeps it equal to `versionName` in build.gradle.kts. `get_app_status` and snapshots now return `android: {latest_release, latest_release_url, installed_version: null, installed_note}`. The server cannot know the installed version: the app does not send it, and it appears in the app's Accuracy tab → Share diagnostic report.
- **Accuracy.** The accuracy section now exposes `scope`, `models_v2` and `severe_v2` alongside the existing fields. These come from the same public report as `/api/accuracy`; no records or credentials.
- **New tool `get_daily_briefing`** (read-only annotations): any format, period and mode. It defaults to the technical independent briefing with no hashtags or branding.
- **Connector workflow test.**
  - `tools/e2e/check-mcp.mjs`, the MCP client used in the staging end-to-end run, speaks Streamable HTTP as ChatGPT does.
  - It now checks the version split, the accuracy fields, and all three technical briefings plus a short one: their sections, no private engine or shadow data, and no BOM content in independent mode.
  - Run locally against the Worker with live upstream data, every check passed.

## 4. Social media

**Short posts now carry:**
- the validity, either "Saturday 5 December, rest of the day from 10 am" or "Sunday 6 December, full day";
- temperature, with "highest remaining" for the rest of today;
- concise model rain wording with model amounts;
- the storm environment with qualified timing ("mainly in the afternoon (midday–6 pm; timing uncertain)");
- the place-named warning line with its check time;
- attribution naming the models actually used.

**Minimum temperature in independent mode** is the lowest of the model medians from midnight to 9 am. It is shown only when all ten hours are present; otherwise it is left out, never invented. The ensemble chance of rain is never quoted; chance of rain comes from BOM only, in BOM mode.

## 5. Periods

- **`next48`** reports its actual coverage. For example: "Model data covers 1 of 48 hours (Sat 3 pm). Nothing is inferred for the 47 hours without data." Figures are labelled "in the covered hours", hours with only one model are counted ("agreement cannot be judged there"), and missing hours are never described as dry or as disagreement.
- **`next48`** is now a true rolling 48 hours from the hourly guidance: the window, highest and lowest with times, peak modelled gust, rain periods where models agree, and storm-ingredient periods. Day detail follows. The Android chip label "Next 48 h" is therefore accurate, so no app change was needed.
- **Seven days.**
  - It names the models that actually contribute: the outlook uses ECMWF, GFS and ICON, not UKMO.
  - In BOM-inclusive mode it adds BOM's genuine seven-day town forecast (précis, min, max, chance of rain) per day; it is fetched only then.
  - Ranges use only values that exist, so Infinity, NaN and invented zeros cannot appear (tested with a model missing its max or rain).

## 6. Warnings and failures

- **Feed failures.** A warning feed that threw, returned `unavailable` or `unavailable_not_all_clear`, or lacks `feed_ok:true` now gives "BOM warnings could not be checked just now". Previously an exception produced "No BOM warning matched".
- **Other cases:**
  - a partial feed says so;
  - every line names the place and the check time;
  - a check older than 15 minutes shows its age.
- **Several facts at once (owner's case).** Take a partial feed with no confirmed local warning and one possible regional match. The short post, every text format, the technical briefing's warnings summary and the share card all keep both facts: "Some BOM warning sources couldn’t be checked. A regional warning may apply to Toowoomba; check BOM for the official area."
- **Confirmed local warning.** It always comes first, with any failed-source note and regional match after it. This holds even when the feed as a whole reports unavailable but a local warning was retrieved.
- **Technical briefing.** The warnings section also shows PARTLY CHECKED with the failed source names, plus the counts of confirmed local and possible regional matches.
- **Image cards** use the same line.
- **No forecast data** (glance unavailable) returns `no_forecast_data` with a plain statement and no image card, and no generic weather wording.
- **Missing storm environment** says "Storm environment assessment unavailable."

## 7. Additional diagnostics (still shadow mode; `DIAG_VERSION` 2)

- **Wet-bulb zero above 700 hPa** is now type `unresolved`, with `lower_bound_agl_m` from the highest level that has a dew point (even when 700 hPa itself is missing). Aggregation keeps the bound: `wbz_points` counts and `wbz_unresolved_lower_bound_min_agl_m`.
- **Provenance.** Every hour keeps each point's own values (`p`, columns listed in the fields) and which point gave each extreme (`*_at`).
- **Hail zone.** The field is renamed `hgz_max_sampled_buoyancy_c`, described as the largest parcel excess at the sampled 700/600/500 hPa levels between −10 and −30 °C. It is explicitly not integrated hail-growth-zone CAPE, and the level is kept.
- **Storage.** About 69 KB per archived assessment (two a day), roughly 50 MB a year, against 5 GB free. Version 1 rows stay as archived.
- **Extra moisture levels, investigated and not added.**
  - The severe request has 34 hourly variables at 6 points, which is 20.4 weighted calls per model per uncached request.
  - Adding `dew_point_600hPa` and `dew_point_500hPa` (wet-bulb zero above 700 hPa) makes 36 variables: +1.2 per model, +4.8 per four-model assessment (+6%).
  - Also adding `temperature_400hPa` and `temperature_300hPa` (the −30 °C top of the hail zone) makes 38 variables: +2.4 per model, +9.6 per assessment (+12%).
  - The cost falls on every uncached live request. A separate archive-only request would instead cost about 91 per archive run, because a different URL misses the cache.
  - If wanted, the 36-variable option in the shared request is the cheaper path. It needs your approval.

## 8. Historical backtest (continuing, unchanged limits)

The limits are unchanged: 300 weighted calls a day and 150 a run, on GitHub's runners, on branch `backtest/season`.

**Progress as of the last run, 5 Dec:**

| | |
|---|---|
| Weighted calls used | 360 (pilots 60, season 300) |
| Run-days scored | 213 of 728 (both leads: 106 days; at least one lead: 107 days) |
| Excluded for incomplete observations | 10 (not counted as valid) |
| Still to download | 505 |
| ECMWF HRES, same day | MAE 1.54 °C, bias −1.05 °C (107 days) |
| ECMWF HRES, next day | MAE 1.56 °C, bias −1.02 °C (106 days) |

**How it differs from the live verification:**
- **Model:** ECMWF IFS HRES (about 9 km), not the 0.25° product the app uses. The 0.25° runs exist in the archive only from 2026.
- **Station:** Toowoomba Wellcamp (YBWW, 438 m, about 13 km west), with the forecast taken at the same point, not the BOM Toowoomba station (95551).
- **Observations:** whole-degree METARs, not 0.1 °C BOM readings.

The Wellcamp cold bias is **not** applied to any operational forecast, and no bias correction exists in production.

## 9. Regional verification readiness (still off)

| Location | Verification station | Archive coverage, last 15 days |
|---|---|---|
| Brisbane | Brisbane (city) | 15/15 days, 675 readings |
| Ipswich | Amberley (about 8 km SW) | 15/15, 749 |
| Mooloolah Valley | Nambour (about 14 km N; approximate) | 15/15, 675 (40 rain readings null: the 23 Nov BOM gauge outage) |
| Sunshine Coast | Sunshine Coast Airport | 15/15, 749 |
| Warwick | Warwick | 15/15, 682 |
| Kingaroy | Kingaroy | 15/15, 792 |

All six were reporting at the time of this report.

**Weighted cost:**
- Each archive request costs 1.2 now and 8.4 with the six regional points (one call per location).
- Per day, that is 2.4 now and 16.8 with them: **+14.4 weighted calls a day**.

The code is ready (`REGIONAL_POINTS=on`, with each location independent), but it stays off until you approve.

## Manual items for the owner

1. Review this PR; approve deployment, or not.
2. Decide on the extra moisture levels (section 7), if wanted.
3. Approve regional points (section 9), when wanted.
4. Check data terms before public posting (Open-Meteo free tier is non-commercial; BOM copyright).
