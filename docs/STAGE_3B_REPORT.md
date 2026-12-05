# Stage 3B: verification, reliability and accuracy investigation (backend 0.19.2)

Review of the production database and code on 5 December 2026, before any change. Branch `fix/stage3b-verification`, for review: **not merged and not deployed**. Android stays at 0.9.0, because no Android change was needed.

Each item below is labelled as one of four kinds:
- **Confirmed defect**: reproduced from production data and code.
- **Suspected cause**: consistent with the evidence, but not provable from what is stored.
- **Research candidate**: offline or shadow only.
- **Repair**: implemented and tested.

## 1. Repository and deployment status

- **Code:** `main` is at aa63791 (PR #18 merged on 23 Nov).
- **Production:** the worker reports `version 0.19.1`, so production matches `main`. Android is 0.9.0.
- **Database:** migrations 1–6 are applied. `ENGINE_MODE=shadow`.
- **PR #19** does not exist. The latest PR is #18 (merged). Issue #1 (independent meteorological audit) is still open.
- **Baseline tests:** 267 of 267 pass. After installing dependencies, the 15 that failed only for a missing `fast-xml-parser` also pass.

### Live figures checked against the database

| Figure in the brief | Database | Note |
|---|---|---|
| 38 archived forecasts, 34 with outcomes, 4 awaiting | 38 `severe_assessments`, 18 outcome days | Matches. One expected record is missing (2 Dec next-day, see §3). |
| 18 observation days | 18 | Matches |
| 929 warning checks over 21 days, 0 failures | 930 over 21 days, 0 failures | One more check has run since the brief |
| 36 engine runs and 210 verification records | 72 runs and 420 records across both areas | Toowoomba alone: 36 and 210. Matches. |
| Next-day temperature MAE: ICON 0.64, UKMO 0.77, ECMWF 1.37, GFS 1.74 (16 days) | Identical | |
| Next-day gust MAE: 6.46, 7.71, 7.81, 8.86 | Identical | |
| Same-day rainfall MAE: GFS 1.44, ICON 2.33, UKMO 3.02, ECMWF 3.25 (17 days) | Identical | |
| Next-day rainfall MAE: ICON 1.91, GFS 2.01, UKMO 2.10, ECMWF 3.11 | Identical | |

## 2. Outstanding pull requests

None open. This work will be one new PR from `fix/stage3b-verification`.

## 3. Confirmed defects and root causes

### D1. Same-day temperature and gust days could never be scored (Priority 1, confirmed)

`archive.js` `verifyPoints` asks every model for **24** paired hours (`CRITERIA.min_continuous_n=24`, applied to the common sample).

The same-day forecast is archived at 05:30 AEST. `matchHourly` correctly refuses hours at or before the issue time, so the most it can ever pair is the **19** valid hours from 06:00 to 24:00.

Production shows the result: every same-day temperature and gust row is `insufficient_pairs`, with `n=19` and `common_hours=19`. That is 68 of 68 rows, covering 17 of 17 days and all four models. The next-day forecast is issued the day before and has all 24 hours, which is why it worked.

| Possible cause from the brief | Finding |
|---|---|
| Forecast issue time, or a partial-day window | **Root cause:** a correct partial-day window judged against a full-day requirement |
| AEST/UTC conversion, timestamps | Correct. Hours are valid at the end of each hour; the day runs 01:00–24:00 AEST, which is 15:00–14:00 UTC. |
| Missing archived values, retrieval failures | None. All 37 target days have 4 models × 33 hours for both leads. |
| Matching tolerance (±10 min) | Correct. All 19 hours paired on every day. |
| Coverage threshold, expected-hour calculation | The threshold of 24 was fixed for every lead. That is the defect. |

### D2. The scheduled severe archive used the app's live-request policy (Priority 2, confirmed)

`recordSevere` called `severeAssessment` with its interactive defaults:
- a **7 s timeout** with **no retry**;
- `skipIfSlow`, so it gave up immediately if any other request in the same worker had timed out on that model in the last 5 minutes;
- `markSlowOnTimeout`;
- a 10-minute in-memory reuse of the assessment.

All three reduced-coverage records are next-day records issued at 11:00 AEST (01:00:38 UTC), and all are timeouts: "Weather upstream unavailable after **1 attempts**: …aborted due to timeout".

| Valid day | Deterministic models | Fallbacks |
|---|---|---|
| 25 Nov | 0 of 4 | ECMWF and GFS ensemble control (GFS run marked stale); ICON and UKMO unavailable |
| 29 Nov | 1 of 4 | ICON only deterministic; ECMWF and GFS ensemble; UKMO unavailable |
| 1 Dec | 0 of 4 | ECMWF and GFS ensemble; ICON and UKMO unavailable |

The 05:30 same-day job has never lost a model. Since PR #18, the independent engine has used a 15 s timeout with a retry, does not skip slow hosts, and retries again after 90 s; the archive job never got that treatment.

### D3. The 2 Dec next-day record is missing with no trace (Priority 2/3, confirmed missing; cause suspected)

There is no `severe_assessments` row and no `assessment_blocks` rows for (2 Dec, d1). The same invocation's point archive *was* stored at 01:00:38 UTC, and the warning log ran all 48 times that day.

An all-models-failed assessment would still have been stored (checked by experiment: it stores `no_blocks_in_valid_period`), so the job most likely threw or was stopped before its insert.

**Suspected cause:** the invocation hit a platform limit, either subrequests or time. That is more likely on a bad-upstream day, when every model also tries its ensemble fallback and the S3 metadata mirror. Worker logs are not kept in the database, so this cannot be proven now. **No attempt was recorded anywhere.** That is the diagnosable defect.

### D4. A same-day forecast was timed against an event before its issue (methodology, confirmed)

On 29 Nov the first measured severe event was Warwick, 32.4 mm in an hour at about 02:00 AEST. The same-day forecast was issued at 05:30. The timing score counted it as about −10 h. One of the three "scored timing cases" is therefore not a valid case for that lead.

The same calendar-day outcome is credited as a rain and organised **hit** for the 29 Nov same-day forecast. That is a related issue, described below.

### D5. Calendar-day outcomes against a 05:30–24:00 forecast (methodology, confirmed; not rescored)

Both the Phase 7 `hazard_outcomes` and the legacy `severe_outcomes` describe the whole AEST calendar day. The same-day forecast covers only 05:30–24:00. On 29 Nov:
- every severe warning (00:29–02:27 AEST) and the 32.4 mm/h rain came before the issue;
- inside the forecast window there was no severe warning, no gust of 90 km/h or more, and no 30 mm/h rain;
- the Oakey station signature at 17:54 AEST, which is a thunderstorm and not severe, was inside the window.

**Not rescored here:** a windowed outcome needs a new, versioned outcome definition with per-event times. The decision is the owner's (§14). Cases affected are now flagged (`outcome_window_note`).

### D6. The legacy "broader" comparison counts district-wide warnings as Toowoomba events (research finding)

The 18-case comparison quoted in the brief comes from `/api/severe-verification`. It counts any warning screened to the area, including `possible_regional` warnings for the whole Darling Downs and Granite Belt district. The Phase 7 report already excludes these. See the cases in §11 (P5).

## 4. Already implemented (no change needed)

- **Finality and immutability:** 60-hour finality, insert-once engine records, immutable triggers, and the issue-time leakage guard (`matchHourly` and the engine).
- **Engine scheduling:** retries and failure kinds since PR #18. Engine verification runs every day at 12:30 AEST with no gaps.
- **Severe archive tie-breaks:** tied peak blocks are not resolved by "earliest". Since Phase 8, ties go to the block with the most supporting evidence, and earliest is used only when support is also equal. Tied blocks are recorded (`tied_peak_blocks`).
- **Warnings against observations:** Phase 7 keeps warnings and observed hazards separate and excludes `possible_regional` warnings from "warned".
- **Missing data:** missing data is unknown, never zero rain or "no event". Hail without a report is unknown.
- **Ensemble fallbacks:** labelled `ensemble_control_fallback`. Scoring counts deterministic models only (`models_used`), so a fallback is never presented as the deterministic run.
- **Hail candidate:** `hail_fzl_aware` already exists offline (cases/proposals.js) and is not adopted.
- **Regional areas:** observations for the candidate regional stations (Brisbane, Amberley, Sunshine Coast, Nambour, Warwick, Kingaroy) are already archived.

## 5. Repairs completed

| Defect | Repair |
|---|---|
| D1 | **Point verification scoring version 2** (`point-verify.js`, new table `point_verification`, migration 7). See below. |
| D2 | **Scheduled fetch policy** (`SCHEDULED_FETCH`). See below. |
| D3 | **Recovery attempt and attempt log.** See below. |
| D4 | **Timing guard.** `buildCases` returns `event_before_issue` (not scored) when a measured event precedes the issue time. The day is flagged with `outcome_window_note`. Next-day timing is unaffected. |
| Priority 3 | **Freshness diagnostics.** See below. |
| Priority 9 | **Report scope.** `/api/accuracy` now carries `scope`, which says the report is Toowoomba-only and is not a measure for other places. The web page shows it at the top. |

### Point verification version 2 (D1)

- **Window:** each lead is scored on the hours after its issue time. The same-day forecast gets 06:00–24:00 (19 hours); the next-day forecast keeps all 24.
- **Coverage rule:** *every* one of those hours must pair for *every* model, on identical hours. This is the same standard as the next-day 24 of 24. Nothing is lowered: one missing hour still excludes the day.
- **Late issues:** a window shorter than 12 hours is not scored.
- **Per-record detail:** each record carries the window, expected, forecast, observed, matched and common hours, and the reason when excluded:
  - `forecast_incomplete`
  - `observations_incomplete`
  - `common_sample_incomplete`
  - `window_too_short`

  Missing forecasts and missing observations are told apart.
- **Mixed issue times:** if a lead's rows had two issue times, the later one bounds the window.
- **When records are written:** insert-once, with UPDATE/DELETE refused by triggers, and only once a day is final (60 h after it ends, matching the engine rule).
- **Version 1:** `verification_days` is written exactly as before, so old readers are unaffected.
- **Backfill:** the daily 11:30 job scores final days that lack version 2 records, up to 20 a day from the archive. This is database only, with no external requests. All archived days from 17 Nov will be scored on the first run after deploy.
- **Reports:** `/api/accuracy` adds `models_v2` beside `models`. The web page shows both, with the window stated; same-day and next-day errors are labelled as not directly comparable.

### Scheduled fetch policy (D2)

- 15 s timeout.
- One retry with exponential backoff (2 s) and ±25 % jitter, honouring Retry-After up to 20 s.
- Never skips a host because another request found it slow, and never marks hosts slow for the app.
- Always builds a fresh assessment at its own issue time (`useCache:false`).
- Live-request pauses are byte-for-byte the same as before; a test compares them against the old formula.

### Recovery attempt and attempt log (D3)

- One later chance in its own invocation: 12:00 AEST for the next-day record, 07:00 AEST for the same-day record. Neither slot has other jobs.
- It fetches **only if no record exists**. A normal day costs one database read.
- The real issue time is recorded, and the valid period starts from it. The first record always stands (insert-once).
- Point-forecast recovery runs only when *nothing* was stored for that lead, so issue times are never mixed.
- **Never mixed into lead comparisons:** a record issued outside its scheduled slot (05:30 ±15 min for same-day, 11:00 ±15 min the day before for next-day) is labelled `off_schedule`. It is listed separately in the accuracy report and excluded from that lead's scores, because its lead time differs. All records archived so far are on schedule.
- Every attempt (stored, present or error, plus per-model status) goes to a new `archive_log` table. A missing slot can then be explained instead of just being absent.

### Freshness diagnostics (Priority 3)

`/api/engine/skill` now includes `freshness`, a per-day status for the last 7 days:
- `awaiting_normal_finalisation` (not a fault)
- `awaiting_scheduled_scoring`
- `verified`
- `final_observations_unavailable`
- `missing_forecast_archive`
- `overdue_check_scoring_job` (a fault)

### Request coalescing (not adopted)

Request coalescing was tried for the model run-time metadata and **rejected**. A shared run time could label data from a newly published run as the older run during the engine's 90 s retry. An existing test caught this, so issue-time integrity wins.

## 6. Files changed

**New:**
- `point-verify.js`
- `test/stage3b.test.js` (16 tests)
- `cases/2026-11-25-26-toowoomba.js` (approved 5 Dec; seeded by migration 8)
- `docs/STAGE_3B_REPORT.md`

**Changed:**
- `archive.js`: migration 7, point recovery, v2 finalisation in the daily job
- `severe-history.js`: scheduled policy, recovery, `archive_log`
- `severe.js` and `severe-models.js`: request policy passed through; forecast logic untouched
- `resilience.js`: `retryPause`; defaults unchanged
- `index.js`: recovery slots, log text, version
- `accuracy.js`: v2 and scope in the report, timing guard
- `accuracy-page.js`: v2 table and scope label
- `engine-skill.js`: freshness
- `package.json` and `README.md`
- Two tests whose migration count goes from 6 to 7

## 7. Database implications

- **Additive only:**
  - migration 7 creates `point_verification`, its index and its immutable triggers;
  - `ensureSevereTables` creates `archive_log`.
- **Nothing existing is altered or deleted.** `verification_days`, `severe_assessments`, `engine_*` and `bom_forecasts` are untouched.
- **Size:**
  - point v2 adds 32 rows a day;
  - the backfill adds about 500 rows once;
  - `archive_log` adds 2–4 rows a day.
- **Reads:** the backfill reads about 5,000 forecast rows and 3,000 observation rows once; after that, a few hundred a day. This is well inside D1's free limits.
- **Rollback:** revert the code. The new tables can stay, because nothing else reads them.

## 8. Test results

| | Before | After |
|---|---|---|
| Backend `npm test` | 267/267 | **284/284** (17 new) |
| `npm run check` | pass | pass |
| Android | not run | no Android change; no build needed |

### Read-only production comparison

The version 2 rules were computed in SQL against the live archive (17 Nov–2 Dec; final days only once deployed). SQL was first checked against stored version 1 values for 28 Nov: identical for all 16 rows.

| Same-day (06:00–24:00) | Days scored, v1 → v2 | Temperature MAE °C | Gust MAE km/h |
|---|---|---|---|
| UKMO | 0 → 16 | 0.71 | 6.68 |
| ICON | 0 → 16 | 0.76 | 7.11 |
| ECMWF | 0 → 16 | 1.24 | 6.90 |
| GFS | 0 → 16 | 1.55 | 9.22 |

Next-day version 2 reproduces version 1 exactly on complete days (test D1-4). These are provisional figures from 16 days and are **not** a ranking: the minimum is 7 days for a provisional ranking and 30 days for formal rankings.

## 9. Verification coverage improvements

- **Same day:** temperature and gust go from 0 of 17 candidate days to all final days scoreable (16 of 16 in the live check).
- **Every exclusion has a reason.** Before, every same-day exclusion read "insufficient_pairs".
- **Severe archive:** fewer partial 11:00 records expected (retry and no false skips). A missing slot gets one recovery attempt and is always logged.

## 10. API usage and Cloudflare implications

- **Normal days:** no new Open-Meteo requests.
- **On upstream failure:** at most one retry per model for the 11:00 and 05:30 severe archive (≤ 4 extra requests). The recovery attempt fetches only when a slot stored nothing.
- **Backfill and freshness:** database only.
- **Subrequests:** the recovery runs in its own invocation, so it does not add to the 01:00 UTC invocation's subrequest count.
- **Our own volume** (estimated from code; Open-Meteo counts calls by locations × variables ÷ 10):

  | Source | Calls a day |
  |---|---|
  | Storm map (56 grid points, 34 fields, 4 chunks per new run, 3 models) | ~2,000–2,500 |
  | Severe archive | ~160 |
  | Engine runs | ~350 |
  | App use | on top of these |

  This is under 10,000 a day and 600 a minute in normal use.

**Suspected cause of the HTTP 429s:** the 429s (for example the engine on 26 Nov at 18:00, ECMWF first attempt) are more likely shared limits than our own volume. Open-Meteo's free limits apply per IP, and Workers share egress IPs. The other contributor is load right after new runs publish: the failing 11:00 and 18:00 slots coincide with ECMWF runs becoming available, at about 01:05 and 08:00 UTC. Not confirmable without upstream logs.

**Owner note:** Open-Meteo's free tier is for non-commercial use only. Check this before any public StormDesk release.

## 11. Research findings (no production change)

### P4: 25–26 Nov evidence

The report is **absent** from `local_reports`. A qualified record was prepared and, after owner approval on 5 Dec, is seeded by migration 8 from `cases/2026-11-25-26-toowoomba.js`, with eyewitness, third-party, instrument and unknown kept separate.

| Evidence | Finding |
|---|---|
| Toowoomba station | 2.6 mm between about 02:00 and 05:30 AEST on 26 Nov; nothing after 09:00 |
| Wellcamp and Oakey | No rain |
| Warnings | No warning (48 of 48 checks) |
| Radar | Not archived |

The "about 5 mm" is kept as an unconfirmed third-party report, not a measurement. One location seeing no thunder is recorded as exactly that.

### P5: same-day severe misses, case by case (broader legacy definition)

| Day | Experimental (organised/development) | Basis of the "event" | Finding |
|---|---|---|---|
| 24 Nov | 1/1, a miss | One `possible_regional` warning for the whole district (16:50); highest gust 39 km/h, 3.2 mm/h | No local evidence. District-wide warning only. **Weak positive.** |
| 28 Nov | 1/1, a miss | District warnings from 14:41; **Toowoomba named** at 23:02, 23:33 and 23:43 | **Genuine** late-evening event. The forecast had storms possible (development 1, organised 1) with a peak at 12:00–18:00. A timing and intensity miss. |
| 29 Nov | 2/3, a hit | All warnings 00:29–02:27, and Warwick 32.4 mm/h at about 02:00: **before the 05:30 issue** | Inside the window: no severe criterion met (Oakey 80 km/h at 18:04). Under a window-respecting definition this is a **false alarm**, not a hit (D5). |
| 3 Dec | 0/0, a miss | Two `possible_regional` warnings (Central West, Maranoa, Darling Downs); highest gust 28 km/h, no rain anywhere | **Almost certainly not a Toowoomba event.** |

So of the 5 "positives", 1 (16 Nov) is a clean hit and 1 (28 Nov) is a genuine miss. Of the rest, 2 are district-wide warnings with no local evidence and 1 is pre-issue.

- **Why 28 Nov was missed:** CAPE was high (up to 3,450 J/kg), but 0–6 km shear peaked at 67 km/h and the lift was weak. Development stayed at "Possible". This fits *timing* (a late, organised system arriving from the west) more than *missing CAPE*.
- **What can't be checked:** with no hourly storm-field archive and only 2 clean events, nothing can be attributed to CIN, lift or sampling geometry.

**Recommendation:** a versioned outcome definition that uses only locally relevant warnings and events inside the forecast's valid window, before re-assessing whether the engine is too conservative. **No threshold changes.**

### P6: hail candidate (`hail_fzl_aware`)

Screened against every archived assessment, using the stored peak-time evidence (freezing level above ground, lapse rate, CAPE, shear).

- **Freezing level has no discriminating power here.** It is at or below 4,300 m on **every** archived storm-possible day except 30 Nov (4,445 m), between 3,089 and 3,949 m. Toowoomba sits at about 700 m, so the criterion is almost always met in late spring.
- **In effect the candidate copies the organised class.** Hail would become Elevated on 16 Nov (eyewitness 40–45 mm: a hit) and on 29 Nov (both leads; no hail report, so unknown). It would become Possible on every organised-1 day.
- **Sensitivity:**
  - at 3,500 m it still flags 16 Nov, 17 Nov (d1), 21 Nov (d0), 24 Nov (d1) and 29 Nov (d1);
  - at 3,200 m it flags only 16 Nov, which is fitting to one case.
- **Non-hail days:** with no hail observation network, false alarms cannot be counted (hail without a report is unknown). This is the binding limitation.
- **Missing fields:** CAPE in the −10 to −30 °C layer and wet-bulb zero height are not archived. Wet-bulb zero could be derived from the 850, 700, 600 and 500 hPa temperature and dew point, which the model requests already fetch.

**Not adopted.** The next step is to archive those derived fields in shadow mode and test them against BOM hail warnings (which mention hail size), kept separate from observed hail.

### P7: storm timing

There are three scored timing cases:
- **16 Nov:** event 3.9 h after a 06:00–12:00 peak block. Block levels were not archived yet.
- **29 Nov, next day:** event 10 h before a 12:00–18:00 peak. A unique top block, not a tie.
- **29 Nov, same day:** invalid (pre-issue, D4). Now excluded.

The "earliest of equal periods" premise does not apply: ties go to the most supporting evidence, and none of these cases was a tie.

Alternatives to evaluate in shadow mode:
- multiple supportive periods;
- a broader development window;
- splitting initiation from peak.

Each needs a precision cost (window length) alongside coverage. Two valid cases cannot separate them.

### P8: historical backtesting feasibility (free sources)

| Source | What it is | Usable for |
|---|---|---|
| Open-Meteo **Single Runs API** | Any past run by initialisation time (`run=`), full horizon, original run structure. ECMWF IFS HRES from March 2024; other models only from **2 April 2026**. | Genuine issue-time backtests, if we use runs available before each event's issue time (run time plus availability delay). Best option. |
| Open-Meteo **Previous Runs API** | Fixed lead offsets (day 1–7). From Jan 2024 (GFS from Mar 2021). | Lead-time skill. Not exact issue-time forecasts (stitched by offset). |
| Open-Meteo **Historical Forecast API** | Runs stitched into one series (first hours of each run). From 2022. | **Not** an operational forecast for verification. Case studies only. |
| ERA5 reanalysis (Historical Weather API) | Reanalysis | Atmospheric case studies only, never as a forecast. |
| BOM station observations | We archive about 72 h at a time; older data needs BOM Climate Data Online (daily) | Daily rain and max/min only for older periods |

**Plan:**
- Request volume:
  - a Toowoomba-only backtest of ECMWF IFS from Single Runs at 05:30 and 11:00 issue equivalents, 2 per day × 1 location × 34 fields, is about 7 calls a day of history;
  - a season (Oct–Mar) is about 1,300 calls, spread over several days.
- **Keep apart:** results go in a separate table and are never counted toward the live 30-day threshold.
- **Not launched:** owner approval needed (§14).

### P9: regional verification

- **Current state:** the Accuracy screen always loads `area=toowoomba` (WeatherRepository.kt). The backend now labels the report Toowoomba-only, but the Android app shows that label only after its next update.
- **Android text needs updating (later Android release):** it still says "ECMWF, GFS and ICON" although UKMO is included.

| Location | Station (already archived) | Representativeness |
|---|---|---|
| Brisbane | Brisbane (040913) | Good for the city |
| Ipswich | Amberley, about 8 km | Good |
| Mooloolah Valley / Nambour | Nambour, 13.6 km (engine already uses it) | Approximate: valley vs ridge, coastal rain gradient |
| Sunshine Coast | Sunshine Coast Airport | Good for the coast strip |
| Warwick | Warwick | Good |
| Kingaroy | Kingaroy Airport | Good |

**Staged plan:**
1. Add these stations as extra locations in the existing two daily point-archive requests. One request each, multi-location, so the extra cost is negligible.
2. Score them with version 2 per location. Never reuse Toowoomba weights or biases.
3. Add severe archives per area only later. They are about 80 calls each per issue.

## 12. Remaining limitations

- **No hourly storm-field archive:** severe and hail research can only use peak-time evidence.
- **2 Dec next-day:** the cause can't be proven (no logs). `archive_log` makes future cases diagnosable.
- **Windowed outcomes (D5)** need an owner decision and a versioned outcome table. Until then, 29 Nov same-day is flagged, not rescored.
- **429 attribution** to shared IPs is a suspicion.
- **Gust verification** compares a model's hourly gust with the station's 10-minute maximum. This is a known representativeness difference, consistent across models, so rankings stay fair.
- **Mooloolah:** engine records for Nambour show `observation_unavailable` for some variables every day. Worth a separate check.

## 13. Stage 4 readiness

Prepared, not activated: version 2 records give same-day and next-day per-model errors with exclusion reasons, which is the input to lead-time-specific weighting and bias correction. Nothing reads them for weighting.

Earliest dates the counts allow:

| Comparison | 30 matched days at the earliest |
|---|---|
| Next-day point comparisons | about 17 Dec |
| Same-day (v2) | about 16 Dec |
| Engine Toowoomba | about 17 Dec |

Those dates hold only if no day is excluded. Thirty days of late-spring weather are still one season and one regime, so calibration still needs walk-forward, out-of-sample tests with intervals. Severe event metrics remain far from the 5-event and 30-case minimums once the definition is cleaned (§11, P5).

## 14. Needs the owner's approval or action

1. Review and merge the PR, then deploy (`wrangler deploy`). Migration 7 runs automatically, and the backfill completes on the next 11:30 AEST job.
2. Approve, edit or reject the proposed 25–26 Nov evidence record.
3. Decide on a versioned, window-respecting outcome definition (D5/D6): locally relevant warnings and events inside each forecast's valid period.
4. Approve a small Single Runs backtest (about 1,300 calls over several days), kept separate from live verification.
5. Later Android release: show the report scope, and correct "ECMWF, GFS and ICON" to include UKMO.
6. Check Open-Meteo's non-commercial terms before any public release.
