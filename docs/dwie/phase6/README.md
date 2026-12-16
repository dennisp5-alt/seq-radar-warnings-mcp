# DWIE Phase 6 — experimental investigation interface

Experimental, local only. Nothing here is deployed, bound to production, scheduled or distributed. The production Worker
and the production Android app (`android-app/`) are unchanged.

## Web preview (local)

```
npm ci
node tools/dwie/build-preview.mjs        # builds dwie/preview/data/bundle.json and the Android assets from stored records
node tools/dwie/preview-server.mjs       # http://127.0.0.1:8790/  (read-only; GET only)
```

- The page reads `data/bundle.json`; opening or refreshing it never retrieves model data.
- `DWIE_PREVIEW_HOST=0.0.0.0` exposes the server to an Android emulator (`10.0.2.2:8790`). It is not meant for any public network.
- Read-only API on the same server: `/api/v1/{list,overview,full,evolution,diagnostics,soundings,maps,observations,tropical,claims,bom,report,sources,resources,accuracy}?target=tgt-…&version=vN&place=…`.
- Synthetic fixtures (observations, a sounding, one claim) are labelled SYNTHETIC wherever they appear. The Christmas versions v1–v4 are the real frozen records.

## Experimental Android app

A separate Android project, `dwie/android/` (application id `au.com.seqweather.intelligence.investigate.experimental`), so the
production app is untouched and the two install side by side. It shows the Investigate screen (overview, evolution,
atmosphere, observations, report) from the bundled stored results, or from the local preview API when reachable.

```
cd dwie/android
gradle :app:testDebugUnitTest :app:assembleDebug      # Gradle 8.13, JDK 17, Android SDK 36
# optional: -PdwieApi=http://10.0.2.2:8790
```

CI: `.github/workflows/dwie-android-experimental.yml` compiles and unit-tests it on dwie/* branch pushes that touch
`dwie/android` (never main, no schedule, no published build). Distributing an APK needs separate approval. Adding an
Investigate tab to the production app needs approval too: it would change `android-app/`, which the Phase 4 isolation
test keeps identical to main.

## Contracts

`dwie/contracts.js`, version `dwie-contracts-1`. Every response has `contract`, `version`, `experimental: true`, `label`,
`synthetic`, `source` (target, version, freeze time, JSON SHA-256), `missing`, `data` and `fetch_triggered: false`.
Missing scientific values are `null` and print as "–"; they are never 0.

| Contract | Required data fields |
| --- | --- |
| investigations.list | items, page (cursor, limit ≤ 50, next, total) |
| investigation.overview | official_warnings, status, location, target, version, issue_utc, model_cycles, freshness, summary, supporting, limiting, alternatives, disagreements, confidence, monitoring_areas, actions |
| investigation.full | record (selected parts), manifest, frozen |
| investigation.evolution | target, versions, series, changes, persistence |
| investigation.diagnostics | synoptic, models, ensembles, triggers, severe, confidence |
| investigation.soundings | profiles |
| investigation.maps | layers, legend |
| investigation.observations | stations, user_evidence |
| investigation.tropical | regions, statuses, scenarios |
| investigation.claims | claims, comparisons |
| investigation.bom | sequence, comparison |
| investigation.report | parts, text |
| status.sources | sources, integrations |
| status.resources | limits, consumption, reservations, halt, archive, rolling_hour_peak |
| status.accuracy | dwie, production |

Responses over 256 KiB are refused with a request to select fewer parts.

## MCP tools (prepared and tested locally; not registered anywhere)

| Tool | Purpose | Required |
| --- | --- | --- |
| dwie_list_investigations | List saved investigations and their frozen versions | – |
| dwie_get_overview | Overview for one frozen version | target |
| dwie_get_full | Selected parts of a frozen investigation (bounded) | target |
| dwie_get_evolution | Evolution across versions with cause classification | target |
| dwie_get_diagnostics | Synoptic, models, ensembles, triggers, severe, confidence | target |
| dwie_get_observations | Observational evidence (protected and private items withheld) | – |
| dwie_get_tropical | Tropical investigation | target |
| dwie_get_claims | External claims and comparisons | target |
| dwie_get_source_status | Source health from stored records | target |
| dwie_get_resource_status | Limits, consumption, reservations, halt status | – |

Each tool is read-only with `additionalProperties: false`; MCP calls cannot pass owner authorisation, so private user
evidence is never returned through MCP.

## Full report

`dwie/report15.js` (report15-1) builds the 15-part report deterministically. The original approved part list was not
found in the repository or in reachable conversation history, so the parts are those listed in the Phase 6 brief
(section 18), in that order. The ten-part narrative (narr-1) is kept and mapped into them. Please confirm the list.

## Gridded smoke test cost (not run)

Planned request: IFS 0.25°, 36 locations (0.5° grid), 29 variables, 1 day. Open-Meteo's published rule counts more than
10 variables or more than 7 days as fractional extra calls (15 variables = 1.5 calls), and a multi-location request is
equivalent to one call per location. 36 × 2.9 × 1 = **104.4 weighted**, reserve 110. A 1-day and a 3-day request cost the
same (both under 7 days). The pilot (4 models, 3-day windows) is 4 × 104.4 = 417.6 per investigation, staged hourly
under the unchanged 300/hour limit. Not run: the gridded allowance stays 0 until approved.
