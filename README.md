# DWIE Weather — Cloudflare Workers MCP

_Independent Weather Intelligence. DWIE Weather (proposed name, pending owner confirmation) was formerly SEQ Weather Intelligence; the repository, Worker names and addresses, database identifiers, API endpoints, app id, signing keys, logo, icons and colours are unchanged. Historical reports and records keep their original names. Production forecasts come from the established forecasting system; DWIE (Deep Weather Investigation Engine) investigations are experimental, run separately in shadow mode, and are labelled wherever they appear._

Cloudflare-native read-only prototype. **The GitHub repository is source code: it does not mean the MCP is deployed or connected to ChatGPT yet.**

## What the server provides

**New regional radar map:** [Open the SEQ map](https://seq-radar-warnings-mcp.dennisp5.workers.dev/map). On mobile, select Toowoomba / Darling Downs, Brisbane / Moreton Bay, Sunshine Coast, Kingaroy / South Burnett or all SEQ. Slide through or play recent RainViewer radar frames, and inspect Queensland warning-feed entries. The map uses OpenStreetMap tiles with a RainViewer radar overlay and source attribution. The browser needs internet access to load Leaflet from unpkg.com.

- `get_radar_map`: returns a link to the regional map for a selected area (new in 0.3.0).

- `get_app_status`, `get_app_snapshot`, `get_app_section`, `get_app_model_comparison`, `get_app_diagnostics`: read-only view of everything the Android app shows ([docs/CHATGPT_ACCESS.md](docs/CHATGPT_ACCESS.md)).
- `get_radar_frames`: RainViewer past radar image timestamps and freshness checks.
- `get_radar_tile`: a coordinate-centred RainViewer radar image URL. Toowoomba example: latitude `-27.56056`, longitude `151.95386`, zoom `6`.
- `get_queensland_warnings`: Queensland Government CAP-AU warnings and BOM Queensland warnings RSS, with explicit failure/unknown states and issue/expiry/cancellation indicators. These do not prove a warning is currently active.

**Read-only public routes:** `/map` displays the map, `/api/radar` returns radar frame metadata, `/api/warnings` returns parsed warning entries, `/mcp` serves the Streamable HTTP MCP tools, and `/health` returns Worker health. A healthy Worker does not imply every upstream feed is working.

## Deploy from this GitHub repository to Cloudflare

1. Open [Cloudflare Dashboard](https://dash.cloudflare.com/) and sign in.
2. Choose **Workers & Pages → Create application → Workers → Connect to Git / Import a repository**. Select the private GitHub repository `dennisp5-alt/seq-radar-warnings-mcp`. Choose **Workers**, not Pages.
3. Use repository root as the project directory. If prompted, leave the build command empty and set the deploy command to `npx wrangler deploy`.
4. Deploy. Cloudflare should issue a URL in the form `https://<your-subdomain>.workers.dev`.
5. Visit the **actual** Worker root URL to confirm its health response. The JSON should say `"status":"online"` and `"mcp_path":"/mcp"`.
6. Add `/mcp` to the actual Worker URL when configuring a **custom MCP server** in ChatGPT, then test tool discovery and tool calls.

**Do not use the earlier Python/Render ZIP for this Cloudflare project.** The Cloudflare source files are `index.js`, `feeds.js`, `package.json`, `wrangler.jsonc`, and this `README.md`.

## Technical notes

- Runtime: Cloudflare Workers with `nodejs_compat`, stateless MCP SDK v2 handler.
- `npm run dev` runs Wrangler locally if you have Node.js; `npm run deploy` deploys.
- `npm run check` checks JavaScript syntax, **not** live integrations.
- The health endpoint is `/` or `/health`; the MCP endpoint is `/mcp`. The public interactive map is `/map`.
- The map displays recent historical radar frames only (no forecast/nowcast). The RainViewer 7-level native zoom limit remains in place, even when the basemap zooms further.
- Weather warning lists may contain recent cancelled notices or items without explicit expiry/geometry. Always open official BOM/Queensland warnings before issuing a public weather bulletin.

## Important safety and reliability limitations

- **Authentication is not yet configured.** Anybody who discovers the deployed Worker URL could access this read-only endpoint. A private GitHub repository does not secure the Worker. Set access control and request limits before relying on it long-term.
- The live upstream APIs and ChatGPT connection must still be tested after deployment.
- RainViewer provides **past radar frames**, not future radar nowcasts or lightning strikes. Its free API has a limited zoom range.
- Queensland CAP and BOM warning feeds can change or fail. The integration reports source failures as **unknown**, never as an all-clear.
- Some warning feed items may be expired, superseded or outside Toowoomba/your chosen district. Verify the region, issuing authority, issue time and expiry.
- This tool is supplementary. Follow official BOM forecasts and Queensland emergency warnings during severe weather.
- Respect provider attribution and redistribution terms before publishing images or maps.

## Sources and reference documentation

- [RainViewer Weather Maps API](https://www.rainviewer.com/api/weather-maps-api.html)
- [Queensland current warnings](https://www.disaster.qld.gov.au/current-warnings)
- [BOM warnings](https://www.bom.gov.au/weather-and-climate/warnings-and-alerts)
- [Cloudflare MCP handler documentation](https://developers.cloudflare.com/agents/model-context-protocol/apis/handler-api/)
- [Cloudflare Workers Git integration](https://developers.cloudflare.com/workers/ci-cd/builds/git-integration/)


## Android v1.0.0 — DWIE Weather, production signing (for review; not released until the owner approves at Gate C)

- First release signed with the DWIE Weather production key, held by the owner outside this repository. The old test key
  is compromised and retired; v1.0.0 does not install over v0.9.2 or earlier. Uninstall the old app first, install
  v1.0.0, then set your place, alerts and widgets again.
- Production builds are release builds (not debuggable). Every publication passes tools/android/release-gate.sh and
  needs the owner's approval in the protected android-release environment.
- Product name: DWIE Weather (formerly SEQ Weather Intelligence). Original icon, colours, layouts and widgets unchanged.
- Warning safety: the widget shows "Warnings unknown" when the warning feed failed or its data is over 90 minutes old;
  the Now screen says a saved "none found" over 90 minutes old is not current. Never an all-clear.
- Same app id (au.com.seqweather.intelligence). Version code 100. The version number marks the secure distribution
  milestone only; it is not a scientific production approval for DWIE.

## v0.20.2 — post-release audit corrections (for review)
- Independent briefings take nothing from BOM (model-only explanation; tested against changed BOM inputs).
- Full technical briefings (independent, standard, comparison) from cached data; new read-only connector tool `get_daily_briefing`.
- Connector: latest Android release kept in sync and separated from the installed version; accuracy exposes scope, models_v2, severe_v2.
- Short posts: validity, rain, qualified storm timing, place-named warning line; rolling 48 hours; seven days name their models and add BOM only when included; no Infinity/NaN.
- A failed warnings feed is never "no warning"; no generic text without forecast data.
- Shadow diagnostics v2: per-point provenance, unresolved wet-bulb zero with its lower bound, honest hail-zone naming.
- Details: `docs/AUDIT_0201_REPORT.md`.

## v0.20.0 — Stage 3C/3D (for review; not deployed until approved)
- Storm outcomes version 2 judged on each forecast's own window (migration 9); version 1 unchanged.
- Shadow storm diagnostics: wet-bulb zero, hail-growth-zone buoyancy, hourly ingredients (migration 10); not scored.
- Regional point archive prepared, off by default (`REGIONAL_POINTS=on`); +14.4 weighted calls a day if enabled.
- `/api/briefing`: Daily Forecast Briefing and social-media text (deterministic templates; nothing posted).
- ECMWF Single Runs backtest tooling (GitHub Actions only, separate from live verification).
- Android 0.9.1: Briefing & sharing screen; Accuracy says Toowoomba verification only and names UKMO.
- Details: `docs/STAGE_3C_3D_REPORT.md`.

## v0.19.2 — Stage 3B: verification repairs and reliability (Android unchanged)

Full report: [docs/STAGE_3B_REPORT.md](docs/STAGE_3B_REPORT.md). No forecast maths, model weights, severe thresholds or `ENGINE_MODE` changed.

- **Same-day verification pairs.** Version 1 asked the 05:30 same-day forecast for all 24 hours of the day. It correctly never scores hours that had already passed, so it could only ever have 19 (06:00–24:00), and every same-day temperature and gust day was excluded (17 of 17, all four models). Scoring version 2 (`point_verification`, migration 7) scores each forecast on the hours after its issue time. Every one of those hours must still be paired for every model. Each record carries expected, forecast, observed, matched and common hours, plus the reason when a day is excluded. Records are insert-once and immutable, and are written once a day is final (60 h). Version 1 is unchanged and still written. Days already archived are scored from the archive automatically; this is database only, with no new requests.
- **Scheduled severe archive.** It used the app's live-request policy: 7 s timeout, no retry, and it skipped a host another request had just found slow. That is how the 11:00 records for 25 Nov, 29 Nov and 1 Dec lost models. It now uses 15 s, one retry with backoff, jitter and Retry-After (up to 20 s), never skips a host for someone else, never marks hosts slow for the app, and always builds a fresh assessment.
- **Missing issue slots.** If an issue slot stores nothing (the 2 Dec next-day record is missing), a recovery attempt runs at 12:00 AEST for the next-day record or 07:00 AEST for the same-day record. It only fetches when no record exists, and records its real issue time. Every attempt is logged in `archive_log`.
- **Timing.** A same-day forecast is no longer timed against an event that happened before it was issued (29 Nov).
- **Engine skill report.** A new `freshness` field separates the normal 60-hour finalisation wait from missing forecasts and overdue scoring.
- **Accuracy report.** It states that it covers Toowoomba only (`scope`) and shows version 2 beside version 1.

## v0.19.1 — Live reliability and diagnostics (Android unchanged)

- A timeout no longer marks all of Open-Meteo slow. The five-minute skip now applies only to the request type that timed out (glance combined, one glance model or one severe model), so one slow request no longer pushes every other model onto its ensemble fallback.
- A degraded At a Glance result (any model missing or on its ensemble) is reused for 2 minutes, not the full 10-minute window. A complete result is still reused for 10 minutes.
- Radar frames, Queensland warnings and station observations are reused for 60 seconds within one isolate, so the snapshot's health checks do not fetch them a second time. A cold default snapshot uses 36 subrequests (39 before).
  - Only fully successful reads are reused (`ok`, or `feed_retrieved` for warnings).
  - Partial (`partial_feed_failure`), stale, unavailable and failed reads are dropped as soon as they resolve, so the next request reads again.
  - Concurrent requests share one in-flight read.
- Recovery timing, per isolate:
  - After a request type times out, it is skipped for 5 minutes and is asked again at exactly 5 minutes.
  - At a Glance uses labelled ensemble fallbacks meanwhile, reused for up to 2 minutes, so deterministic data returns at most 7 minutes after the timeout.
  - An HTTP 429 starts no hold, and is reported as `rate_limited_429`.
- Diagnostics:
  - warnings reported as `feed_retrieved` are no longer listed as an error, while partial feeds stay visible;
  - radar age is reported;
  - each failure carries a kind (`timeout`, `rate_limited_429`, `server_error_5xx`, `skipped_after_recent_timeout`, and so on);
  - a new `upstream` summary counts the failures by kind and source;
  - ensemble fallbacks say why the deterministic run was not used.
- Engine runs keep the first attempt's failure (`first_attempt_reason`, `first_attempt_kind`, `attempts`, `retry_elapsed_ms`) when a model recovers on retry. These fields are diagnostics only; the forecast calculation is unchanged.
- New hourly verification records use `forecast_incomplete` when fewer than 18 hours of the day had an engine forecast in that lead band. The threshold, the values and the day counting are unchanged, and existing records are not rewritten (insert-or-ignore).
- Unchanged: `ENGINE_MODE=shadow`, model weights, severe thresholds, scoring version 2 and access controls. Tests now document the single-model, unknown-CIN and wind-environment severe behaviours without changing them.

## v0.19.0 — Read-only app access for ChatGPT (Android 0.9.0)

- Five read-only MCP tools on the existing `/mcp` server: `get_app_status`, `get_app_snapshot`, `get_app_section`, `get_app_model_comparison` and `get_app_diagnostics`. They give ChatGPT the data behind every app screen, using the same functions as the app's routes, with no second forecast. Each model is shown on its own, and freshness and errors are reported for every source.
- The phone's own wording is reproduced by `presentation.js`, held to the same test vectors as the Android code.
- Android adds **Share diagnostic report** (Accuracy → Settings): only when tapped, the Now screen's own text and feed ages, with no coordinates or device details.
- Security:
  - the tools are marked read-only and carry no write, deploy or admin tool;
  - they return only the public data the app already reads;
  - raw engine records stay private, and no new tokens are added.
- Now screen: a part under way keeps its own name with when it ends. At 5:54 am it reads "Early morning · until 6 am", not "Rest of tonight".
- Engine, Stage 3, D1 and `ENGINE_MODE=shadow` are unchanged. Details and ChatGPT steps: [docs/CHATGPT_ACCESS.md](docs/CHATGPT_ACCESS.md).

## v0.18.0 — Four-model At a Glance (Android 0.8.0)

- At a Glance adds **UKMO Global 10 km** in the same single combined Open-Meteo request (probed: every glance field, including the hourly chance of rain). Its ensemble (`ukmo_global_ensemble_20km`) is the fallback, used only if UKMO fails. Wording, counts, status and fallbacks work for any number of models. "Agree" still means two models.
- Storm wording separates instability, the routine CAPE-plus-rain trigger and missing data (`storms.models_check.status`: `ingredients`, `instability_only`, `limited`, `insufficient_data`). It names the models behind each signal and never says ingredients are absent when one model shows instability.
- Model disagreement is named (for example "Two models (ECMWF and UKMO) show showers; two remain mostly dry", or the coolest and warmest model). The chance of rain is described as the highest hourly ensemble chance, not a whole-period probability; the numbers are unchanged.
- Android 0.8.0, Now screen:
  - a one-line thunderstorm outlook when the routine and experimental checks differ;
  - BOM's town and district lines;
  - optional detail: the routine and experimental lines, why they differ, and the geographic scale of each source;
  - an experimental period that has started reads "until 6 pm".
- The engine, its model list, Stage 3, D1 archives and `ENGINE_MODE=shadow` are unchanged. Details: [docs/GLANCE.md](docs/GLANCE.md).

## v0.17.2 — Storm reporting repair, 21 Nov 2026 case (Android 0.7.2)

- BOM thunderstorm wording comes from the **town forecast and the district forecast separately**, each quoted as BOM wrote it with its own issue time (`/api/bom` `days[].storm_sources`, `/api/glance` `storms.bom_lines` and `storms.bom_status`: `town`, `district_only`, `none` or `unknown`). Before, "BOM does not mention thunderstorms" came from the town précis alone while the district forecast in the same payload said "The chance of a thunderstorm during this afternoon and evening". "Not mentioned" is reported as BOM's wording, never as "cannot occur"; a district forecast that could not be read makes BOM's outlook "incomplete", not "none".
- The routine model check no longer says "No storm ingredients in the models". It is a narrow test (same-hour CAPE ≥ 500 J/kg and rain at one grid point in ECMWF, GFS and ICON), now worded as limited support that does not rule out storms. Models without instability data are named, and no instability data at all gives "Insufficient model data" (`storms.models_check`).
- The archived BOM baseline (`bom_forecasts.storm_mentioned`, `severe_assessments.baseline_bom`) is unchanged: still the town précis, so Stage 3 and severe verification keep their meaning. `ENGINE_MODE` stays `shadow`; no thresholds, weights or rules changed.
- Android 0.7.2, Now screen: town and district lines with issue times and ages, the routine check, the experimental severe assessment (with where it is most supportive), a line explaining why those two can differ, and an official-warnings line that says when no warning was found and that this is not an all-clear. Findings: [docs/CASE_2026-11-21_STORM_REPORTING.md](docs/CASE_2026-11-21_STORM_REPORTING.md).

## v0.17.1 — Stage 3 post-merge review

- Raw engine forecasts (`/api/engine`, `/matched`, `/day`, `/issue`) are private: `Authorization: Bearer` with the Worker secret `ENGINE_API_TOKEN`; closed to everyone until the secret is set. The aggregate `/api/engine/skill` stays public without provisional figures.
- Verification records are stored only once a day is final (60 hours after it ends), so late readings are never lost from immutable records.
- The engine-against-BOM Brier comparison counts its rain-day and dry-day minimums on the paired days; per-source figures are published only with 30 days of their own; storm records keep the evidence behind each outcome (hail: reports only).
- Read-only production check: `.github/workflows/production-check.yml`.

## v0.17.0 — Independent engine Stage 3: verification and skill measurement (Android unchanged)

- A daily job (12:30 AEST) builds verification records for closed days from the archive only: daytime maximum, overnight minimum, hourly temperature, calendar-day rain (amount and occurrence), strongest gust and storm environment, for the engine, ECMWF, GFS, ICON, UKMO, the four-model mean and BOM where comparable. D1 migration 6 adds `engine_verification` (insert-once, immutable).
- Fair matching: fixed issue slots per lead, the same snapshot for engine and models, BOM as available at the engine's issue time, identical windows and identical days for every comparison. Missing stays missing.
- Rain totals now come from the station's 9 am counter across its reset (also used by `/api/engine/matched`).
- `GET /api/engine/skill`, `/api/engine/day` and `/api/engine/issue`. No result or ranking is published before 30 matched days; until then: "Collecting verification data — insufficient evidence for a reliable model ranking."
- `ENGINE_MODE` stays `shadow`. Nothing is calibrated, re-weighted or shown in the app. Details: [docs/ENGINE.md](docs/ENGINE.md#stage-3-verification-and-skill-measurement-v0170).

## v0.16.0 — Engine Stage 2 baselines and Atmosphere reliability (Android 0.7.1)

- **Stage 2 (shadow mode, nothing scored yet):**
  - Official BOM town and district forecasts are archived as issued for Toowoomba and for Nambour (the BOM town for Mooloolah Valley), in the engine's slots and only after the engine has stored its snapshot. D1 migration 5 adds `bom_forecasts`, `baseline_log` and `verification_stations`; BOM forecast rows are immutable.
  - Nambour station (95572) joins the observation archive (17 stations), labelled as about 14 km from Mooloolah Valley.
  - `GET /api/engine/matched?area=&day=` lines up the engine, each model, the four-model mean and the BOM forecast current at the engine's issue time with the same observations over identical windows. Details: [docs/ENGINE.md](docs/ENGINE.md).
- **Atmosphere reliability:**
  - Cause of "Weather upstream skipped: recently slow": any app request to api.open-meteo.com that timed out (usually the heavier severe or glance request) marked the host slow for 5 minutes in that Worker instance. Atmosphere then skipped its request, as designed, but had no copy to fall back on, so the section went blank while Models still worked from the ensemble host.
  - Now the last good response is kept (in memory and in the edge cache) and shown for up to 3 hours with its retrieval time and the reason the update failed. Models missing from a partial response are filled from that copy and labelled. The 5-minute slow rule is unchanged. Other failures are held for 1 minute, so a refresh does not hammer the upstream. `?refresh=1` is accepted once a minute per area.
  - Android 0.7.1 shows the retrieval time, a notice when the copy is older, and a "Try again" button (throttled to once a minute).

## v0.15.0 — Independent forecast engine, Stage 1 (shadow mode; Android unchanged)

- New `engine-core.js` and `engine.js`. Twice a day, for Toowoomba (06:00 and 18:00 AEST) and Mooloolah Valley (06:30 and 18:30), the engine combines ECMWF, GFS, ICON and UKMO into a 48-hour forecast:
  - each hour is the median of the models, with the model range and the models used;
  - thunderstorm classes come from the severe engine's own rules.
- Snapshots are immutable (D1 migration 4: new tables, with triggers refusing UPDATE and DELETE). Each stores its issue time, valid times, every model's run and fetch times and its own values, and the engine version.
- It never reads BOM forecasts; tests check the import graph and the requests made. It is not shown in the app, and `GET /api/engine` is read-only and labelled experimental.
- `ENGINE_MODE` in `wrangler.jsonc`: `shadow` in Stage 1; set it to `off` to roll back.
- The severe engine's inputs moved unchanged to `severe-models.js`, and `severe.js` re-exports them.
- Details, matching rules for later verification and resource use: [docs/ENGINE.md](docs/ENGINE.md).

## v0.14.0 — Phase 9: your location, anywhere in Queensland (Android 0.7.0)

- **Use my location** in the place menu. The app uses approximate location only, rounds it to about 10 km on the phone, and never uses it in the background.
- `/api/place?lat=&lon=` returns a curated area (within 25 km) or the nearest Queensland BOM forecast town (`q:<town>`). `/api/places` lists all places.
- Forecasts, BOM forecast, warnings, nearest observations, radar and the severe assessment work for every town.
- Outside the curated areas, the severe card says it is not verified for that region. Backtest numbers are shown for Toowoomba only. The storm map and Accuracy tab stay SEQ-only.
- Details: [docs/LOCATION.md](docs/LOCATION.md).

## v0.13.0 — Phase 8: evidence-backed severe-assessment changes (Android 0.6.0)

Every change is backed by the backtest in [docs/BACKTEST.md](docs/BACKTEST.md) (364 storm-season days, 2024–26, airport lightning reports). No thresholds changed.
- **Peak period:** among blocks of equal class, the one with the most supporting model point-hours is the main period (was: the earliest). Backtest: storms inside the chosen block on 55 of 91 days, mean miss 1.2 h, versus 42 and 2.3 h. Other equal blocks are listed as "equally supportive", no longer merged into one long period.
- **UK Met Office Global 10 km** is a fourth model in the severe assessment (two-of-four agreement). Backtest at ≥ Elevated: CSI 0.381 → 0.5, POD 40% → 55%, FAR 10% → 15%. It is also archived in the Phase 7 forecast points so its temperature and rain skill can be measured before it enters the daily forecast. Not added to the glance forecast or storm map yet (free-tier quota).
- **Backtest context:** each day in the severe assessment carries `backtest` — how often thunder was reported on past days with the same class, e.g. "about 1 day in 4 (41 of 151)". Shown in the Severe tab. Labelled as a backtest, not a probability.
- Backtest tooling: `tools/backtest/` with the `backtest` GitHub workflow (cached downloads, results committed to `backtest/`).

## v0.12.0 — Phase 7: forecast verification and accuracy (Android 0.5.0)

- Archives:
  - pre-event model forecasts (ECMWF, GFS and ICON at Toowoomba) and every severe-assessment block;
  - BOM station observations with quality flags;
  - eyewitness and third-party reports with provenance.
- Scores archived forecasts against BOM measurements and reports. Warnings and observed hazards are kept separate.
- Covers severe-weather scores (POD, FAR, CSI, bias), timing, model errors on identical samples and 9 am rainfall days.
- Every score reads "Insufficient evidence" until the sample allows.
- Web page `/accuracy`. Android: the Accuracy tab (formerly Insights).
- Documentation:
  - method and rules: [docs/VERIFICATION.md](docs/VERIFICATION.md);
  - first case study: [docs/CASE_2026-11-16_TOOWOOMBA.md](docs/CASE_2026-11-16_TOOWOOMBA.md).

## v0.11.0 — Phase 6: storm-environment outlook map (Android 0.4.0)

`/storm-map` (Android: Severe tab → Map) shades the Severe tab's thunderstorm-environment classes across
south-east Queensland and the Darling Downs on a 0.5° grid aligned with the ECMWF and GFS grids. It covers
each 6-hour block and day over 48 h, for organised severe, development, hail, wind and heavy rain. It uses the
same engine and consensus as the Severe tab, with models combined at the same point and valid hour. Model
runs are refreshed by a separate 10-minute scheduled job and stored in D1. Experimental; BOM warnings take
precedence. Details, limits and cost: [docs/STORM_MAP.md](docs/STORM_MAP.md).

## v0.10.0 — Phase 5A: extra atmospheric fields (Android 0.3.0)

New endpoint `/api/atmosphere?area=<area>` and MCP tool `get_atmospheric_fields`, from the existing Open-Meteo
connection: wet-bulb temperature, total column water vapour (precipitable water), ICON convective cloud base
and top, ECMWF precipitation type, freezing level and the convective share of precipitation. Each model shows
only what it supplies ("not supplied" is never shown as zero), with units, model run times and Brisbane and UTC
valid times. Descriptive only: no new thresholds, and the severe assessment is unchanged. The Android Models tab
has a new "Atmosphere" section. Verified availability, units and the meteorological evaluation:
[docs/ATMOSPHERE_FIELDS.md](docs/ATMOSPHERE_FIELDS.md).

## v0.4 — free data and verification upgrade

We retain the existing `/mcp`, RainViewer radar, Queensland CAP-AU/BOM warning feeds, and interactive `/map`. New tools and routes:

| MCP tool | Free capability | Notes |
|---|---|---|
| `get_bom_station_observations` | Latest station measurements | Toowoomba, Wellcamp, Oakey, Warwick, Brisbane Airport, Sunshine Coast Airport, Kingaroy, Dalby and Gatton; station may be unavailable or stale |
| `get_regional_bom_observations` | Compare nine station observations | Uses actual BOM readings, not model estimates |
| `get_storm_diagnostics` | ECMWF/GFS/ICON CAPE, CIN, lifted index, freezing level, gusts, model rain, 850–500 hPa shear | Reports unsupported model variables as null; cannot alone predict severe storms |
| `verify_recent_model_run` | Retrieve archived individual model initializations and compare temperature/gusts against BOM station measurements | Only recent available 72-hour observations; rainfall verified only for properly aligned 9am cumulative periods |
| `get_area_warning_screen` | Highlight region keywords in official warning-feed entries | Preserves unmatched warnings and does not claim official geographic overlap |
| `get_weather_system_health` | Test radar, warnings and Toowoomba observations separately | A healthy Worker is not an all-clear |

**Browser links**

- [Radar + measured observations](https://seq-radar-warnings-mcp.dennisp5.workers.dev/map) — mobile-friendly map and BOM latest readings.
- [Toowoomba observations API](https://seq-radar-warnings-mcp.dennisp5.workers.dev/api/observations?station=toowoomba).
- [All five station statuses](https://seq-radar-warnings-mcp.dennisp5.workers.dev/api/observations?station=all).
- [Storm diagnostics: Toowoomba](https://seq-radar-warnings-mcp.dennisp5.workers.dev/api/storm?area=toowoomba).
- [Warning relevance: Toowoomba](https://seq-radar-warnings-mcp.dennisp5.workers.dev/api/warnings?area=toowoomba).
- [Source-health check](https://seq-radar-warnings-mcp.dennisp5.workers.dev/api/system-health).

### Example ChatGPT questions after refreshing this custom MCP's tools

- "Use SEQ Radar & Warnings to get real Toowoomba, Wellcamp and Oakey observations. Show their timestamps, rainfall since 9am and wind gusts."
- "Compare ECMWF, GFS and ICON storm diagnostics for Toowoomba tomorrow afternoon, with CAPE, available CIN and 850–500 hPa shear. Do not invent missing values."
- "Check all Queensland warning entries potentially relevant to Toowoomba, including cancelled, final and unknown-area entries."
- "Verify the ECMWF 2026-11-14T00:00 UTC model run against Toowoomba station observations for 2026-11-14. Report actual temperature and gust errors, not assumed rainfall totals."

### Free tier and operational limitations

1. **Open-Meteo public API is free for non-commercial use** (subject to its usage limits). It is a fallback/extra diagnostics source alongside our separate SEQ Weather Models MCP. Attribute Open-Meteo and the underlying meteorological centres. Do not use the free public API commercially without appropriate licensing.
2. **BOM stations are not a substitute for suburb-specific gauges**. Rain accumulation is measured since 9 am and resets at 9 am, not hourly. Automatic observations can contain errors; the endpoint clearly marks stale data, missing measurements and source failures.
3. **Storm shear calculations:** 850–500 hPa pressure-level vector difference and approximate 10-m-to-500-hPa vector difference are **not** true measured 0–6 km bulk shear. CAPE, CIN, freezing level and lifted index may be missing for some model/location/time combinations; missing values are never assumed to be zero.
4. **Archived run verification** uses [Open-Meteo Single Runs](https://open-meteo.com/en/docs/single-runs-api) and recent BOM observations. It computes signed and absolute errors in temperature/gusts at matching hours; aligned 9am rainfall periods can also be compared. It can also compare a model's complete 9am-to-hour rainfall accumulation with a matching BOM rain-since-9am reading, when possible; otherwise rainfall is left unverified. It does *not* verify local storm tracks, hail or hourly rainfall. Old runs may be unavailable; a run's nominal UTC initialization is not its public availability time. There is no persistent accuracy database yet.
5. **Warnings:** Keyword screening can miss affected places or include irrelevant headlines. A feed entry may be expired, superseded or a final notice. Always cross-check official [BOM](https://www.bom.gov.au/weather-and-climate/warnings-and-alerts) and [Queensland warnings](https://www.disaster.qld.gov.au/current-warnings).
6. **Security:** These routes are currently publicly readable and unauthenticated, with only read-only upstream calls. Private GitHub source does not secure a public Worker. Consider Cloudflare WAF rate limiting and proper MCP authentication before broad distribution. Automatic alerts, paid live lightning, registered high-resolution ACCESS-C, Cloudflare storage bindings and sensitive data are **not enabled**.
7. **Testing:** Cloudflare build success verifies bundling, not live upstream data. New MCP tool discovery may require refreshing the connection in ChatGPT settings. Test each source's status and timestamp before a public forecast.

### Provider links

- [BOM latest observations product](https://www.bom.gov.au/products/IDQ60901/IDQ60901.95551.shtml)
- [BOM observational data feeds](https://www.bom.gov.au/catalogue/data-feeds.shtml)
- [Open-Meteo API](https://open-meteo.com/en/docs)
- [Open-Meteo Single Runs API](https://open-meteo.com/en/docs/single-runs-api)

**Build note:** Cloudflare's free tier permits one concurrent build. When several GitHub commits arrive close together, an intermediate or final build can fail or be superseded. Check the latest commit's Cloudflare check before assuming changes are live. Upstream APIs are rate-limited; refresh only as needed.

## v0.5 — free accuracy, reliability and dashboard upgrade

**Main dashboard:** [DWIE Weather](https://seq-radar-warnings-mcp.dennisp5.workers.dev/dashboard) — mobile-friendly, no paid third-party frontend packages.

- **Model charts:** ECMWF, NOAA GFS and DWD ICON are compared hourly for CAPE, rainfall, pressure-layer vector wind difference and environmental gust estimates. Missing models and missing forecast fields remain visibly unavailable; no zero substitution.
- **Live observations:** select any of nine BOM weather stations, display measurement age and direct station source.
- **Official warnings:** Queensland/BOM warning-feed entries shown with regional screening, explicit expiry/final-notice caution, and links back to official sources.
- **Model verification:** `/api/verification-summary?station=toowoomba&day=YYYY-MM-DD` compares individually archived model runs with actual recent BOM readings. It includes sample size, average absolute error, matched-hour coverage and optional matching-period 9 am rainfall comparisons. The comparison only declares the lowest sample MAE if **at least eight exact common observation hours** exist.
- **Local history and CSV:** the dashboard saves up to 60 manually requested comparison summaries to **this browser only** (localStorage). Export a CSV directly from the dashboard. It does not silently collect forecasts, run background tasks or create any Cloudflare database.
- **Reliability:** source requests have bounded timeouts, at most one retry, exponential-style short backoff and recorded attempts/latency, with explicit partial/unavailable states instead of fabricated data.
- **Source health:** `/api/system-health` checks radar, Queensland warning feeds and Toowoomba station readings independently.

New MCP tools (refresh the existing plugin's tool discovery after deploying):
- `compare_recent_model_accuracy` — recent fair same-hour comparison, observation-backed and conservative.
- `open_weather_dashboard` — returns the dashboard URL.

### Costs and future expansion

No API key, payment, third-party subscription or database binding is added for v0.5. Open-Meteo public access is subject to non-commercial use and usage limits. The Worker remains a personal/hobby project. Avoid polling aggressively: forecast provider requests are cached in their respective source fetches and user-facing dashboard refresh is manual.

An **optional later upgrade**, if you want permanent, multi-device, continuously accumulated forecast accuracy, is one Cloudflare D1 database on the [Workers Free tier](https://developers.cloudflare.com/d1/platform/limits/) plus an intentionally low-frequency Cron Trigger. Neither is created or enabled by v0.5, and it requires one-time Cloudflare configuration before use. D1 Free imposes daily query and storage limits. No accuracy data is yet stored server-side.

### Release test checklist

1. Open `/health` and confirm v0.5.0 is deployed.
2. Open `/dashboard` in Chrome; check CAPE chart, model table, observation timestamps and warning source links.
3. Switch to Forecast accuracy & health, choose yesterday, and select Run verification. Compare the individual model statuses; archived model runs or BOM observations may be temporarily unavailable.
4. On the same tab, select Check source health. Confirm actual source status and timestamps, not just the Worker health page.
5. Refresh ChatGPT's custom **SEQ Radar & Warnings** MCP tool list and confirm the two new tools are available.
6. If any upstream request fails, do not treat the missing weather as no storm risk. Continue relying on BOM forecasts, radar and warnings.

## v0.6 — evidence-based forecast and source reliability

**Deployed capabilities:**
- Bounded retries now cover radar, warning feeds, BOM station observations, real-time Open-Meteo forecasts, and archived single model runs.
- Source health now includes an Open-Meteo API-reachability check, separately from model completeness and real observation freshness.
- Manual verification CSV now includes actual forecast rain, measured BOM rain, rainfall error, rainfall accumulation window, forecast bias and model sample counts.
- The dashboard includes a multi-day model-skill and sampled provider-reliability panel.
- New read-only MCP tools: get_long_term_model_skill and get_long_term_source_reliability.

**Prepared but not activated:** The optional free Cloudflare D1 daily history requires a real database UUID and a Cron Trigger. Nothing is automatically stored server-side until that one-time setup is completed. See [D1_SETUP.md](D1_SETUP.md) for exact dashboard steps. New history API endpoints report not_configured until D1 is bound.

**Important limitations:** Improved functionality does not prove improved forecast accuracy. A stable ranking needs at least seven days with valid common observation samples. Daily sampled source status is not a continuous uptime measure; an accessible model API does not prove individual model completeness. Follow BOM's official warnings for severe weather decisions.

**Free usage:** No paid subscription or API key required for v0.6; Open-Meteo public endpoint use remains subject to non-commercial terms and rate limits.
## v0.7 — fixes from review

- **Southern Downs:** warning screening for Toowoomba now includes Southern Downs, and a new `warwick` area covers Warwick, Southern Downs, Stanthorpe, Killarney and the Granite Belt.
- **7-day outlook:** `/api/outlook?area=toowoomba` and the MCP tool `get_daily_outlook` give daily max/min, rain total and peak gust per model (ECMWF, GFS, ICON) side by side.
- **Rate limit:** `/api/*` and `/mcp` allow 60 requests a minute per address through Cloudflare's free rate-limiting binding (`LIMITER` in `wrangler.jsonc`), so one visitor cannot exhaust the free upstream limits.
- **Identifying header:** upstream requests now send a User-Agent, as BOM may refuse anonymous automated requests.
- **Pinned dependency:** `agents` is pinned to `0.33.0` instead of `latest`, so a rebuild cannot pull in a breaking change.

**Fallback:** the v0.6.0 Worker and v0.1.4 app are kept on branch `fallback/v0.1.4`. To go back, roll back in the Worker's Cloudflare **Deployments** tab, or reset `main` to that branch.

## v0.8 — BOM's own forecast, and the warning feed fixed

- **BOM warnings feed restored.** `www.bom.gov.au` now answers automated requests with 403, so the Queensland warnings RSS comes from BOM's `reg.bom.gov.au` mirror of the same feed.
- **Official BOM forecast:** `/api/bom-forecast?area=toowoomba` and the MCP tool `get_bom_forecast` read BOM's Queensland town forecasts (IDQ11295) and public district wording (IDQ10606) from the same mirror: each day's précis, chance of rain, rain range and min/max. Mooloolah Valley uses Nambour, the nearest listed town. BOM's app API is not used, as its terms forbid it.
- The 7-day model outlook waits up to 12 s for Open-Meteo, which was timing out at 8 s.

## v0.8.1 — outlook resilience and rainfall check

- **Outlook fallbacks:** if the combined Open-Meteo request fails, each model is tried on its own, and any still missing uses daily figures from its ensemble median, labelled `ensemble_median_fallback`.
- **Rainfall intervals checked:** the ECMWF and GFS ensembles run in 3-hour steps. Open-Meteo returns each 3-hour total as equal hourly shares (tested against `temporal_resolution=native`: 5.1 vs 4.9 mm and 37.6 vs 38.9 mm over three days), so summing the hours gives the right total and does not overstate it. Timing is only to the nearest 3 hours, which the storm diagnostics now say on those fallbacks.

## v0.8.2

- **Ensemble daily figures per member:** each member's own daily rain total, max, min and peak gust are found first, then the median across members. Summing hourly medians could give 0 mm on a day when most members forecast rain at different hours. A member's day only counts when all 24 hours are present.

## v0.9.0 — Severe Weather Intelligence (experimental, under review)

- `/api/severe?area=toowoomba` (also `warwick`, `brisbane`, `mooloolah`, `kingaroy`) and MCP tool `get_severe_weather_assessment`. Gives classes for development, organised severe storms, large hail, damaging wind and heavy rain over the next 48 h. Inputs: ECMWF/GFS/ICON at 5–6 sampled towns, valid-time aligned evidence, value types, model run times, field coverage, BOM observations and BOM warnings. Not a probability; BOM warnings take precedence.
- `/api/severe-verification?area=toowoomba` and MCP tool `get_severe_weather_verification`: pre-event records checked against BOM warnings and station gusts and rain, compared with the existing app rule and the BOM forecast on the same days.
- The schedule is now one half-hourly trigger (`*/30 * * * *`). Every run logs warnings. The daily archive runs at 10:30 AEST, and severe records are written at 05:30 and 11:00 AEST.
- Method, field availability, limitations and review items: [SEVERE_METHOD.md](SEVERE_METHOD.md). Tests: `npm test`.
- `/api/glance?area=` and MCP tool `get_forecast_at_a_glance`: next few hours, rest of today and tonight, and the day ahead by morning, afternoon, evening and overnight. Built from one combined ECMWF/GFS/ICON request plus the BOM town forecast. The day ahead switches at 6 am, not 8 pm, so evening and overnight are always covered.

## v0.9.2 — faster when Open-Meteo is slow

- One short attempt at the Open-Meteo forecast host (6–7 s). A timeout marks the host slow for 5 minutes in that Worker instance, and requests go straight to the labelled ensemble fallbacks. Forecast and storm responses stay near 10–15 s when Open-Meteo is struggling, instead of about 26 s.
- Model run-time lookups now run alongside the model requests.
- Warning titles from the feeds have line breaks and repeated spaces collapsed.
