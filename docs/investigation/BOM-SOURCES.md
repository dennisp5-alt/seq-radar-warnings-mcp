# Bureau of Meteorology sources, provenance and evidence layers

Owner decision "DWIE — BOM integration and source attribution decision" (29 Dec 2026) and the consolidated
research and development directive of the same day. Draft branch `investigation/bom-provenance`; schema `inv-8`, engine 1.6.0-draft.
Nothing here is merged, deployed or released.

## What changed

- Every Bureau-derived item in an investigation export now has a provenance record (`bom_provenance`).
- The export keeps five evidence layers apart (`evidence_layers`). The official-versus-app comparison has moved out of the official forecast block into `forecasts.official_vs_app` (layer 4).
- In the Deep and Severe profiles, the Investigation screen and export list the Bureau's own chart pages for the place (`bom_viewers`): links only, opened when tapped.
- The person can add notes about a Bureau chart they looked at (`supplied_charts`). The notes are marked as user-supplied, kept with the chart's identity and times, and included in the evidence hash.
- No Worker code, route, feed, schedule or provider request was added. The Android interface gains one collapsed panel inside Investigation; there is no new main screen.

## The five layers

| Layer | Contents | Report parts |
|---|---|---|
| 1. Official Bureau of Meteorology information | Observations, forecasts issued by Bureau meteorologists, warnings, analyses, and ACCESS charts (as model guidance), as published | `official_warnings`, `observations`, `forecasts.official_bom`, `bom_provenance`, `bom_viewers`, `supplied_charts` |
| 2. Other numerical model guidance | ECMWF, GFS, ICON, UKMO and others via Open-Meteo | `models`, `model_evidence`, `principal_ingredients`, `local_series`, `surface_cloud_pressure`, `forecast_evolution`, `local_spread`, `atmosphere`, `forecasts.app_guidance` |
| 3. App calculated diagnostics (DWIE layer 3) | Classes, tendencies, alignments, coverage | `app_assessment`, `time_blocks`, `wind_gusts`, `verification`, `completeness`, `evidence_inventory`, `unavailable_parameters`, `observations.place_station.pressure_tendency_3h`, `observations.timing`, `observations.regional_stations[].model_comparison` |
| 4. App scientific interpretation (DWIE layer 4) | Supporting, limiting and conflicting findings, and official-versus-app comparisons | `evidence`, `severe_structure`, `forecasts.official_vs_app`, `method_notes` |
| 5. External AI interpretation | Never part of the export. The export tells the reader to label any AI answer as layer 5 | none |

The production export says "App" rather than "DWIE", because production must not reference the research engine (`DeterminismTest`, `ProfilePrivacyGoldenTest`).
Validation rule `layer-unassigned` fails any future report section that has not been placed in a layer.

## Source catalogue (`BomSources.CATALOGUE`)

Access classes:
- **retrieved**: a published feed the Worker already reads;
- **viewer link**: the Bureau's own page, opened by the person; the app fetches nothing;
- **not used**: documented, but not collected.

| Resource | Kind | Access | Product ids | Terms |
|---|---|---|---|---|
| Town forecasts (précis) | official forecast | retrieved (`reg.bom.gov.au/fwo/IDQ11295.xml`) | IDQ11295 | Bureau default |
| Public district forecasts | official forecast | retrieved (`IDQ10606.xml`) | IDQ10606 | Bureau default |
| Queensland warnings feed | official warning | retrieved (`IDZ00056.warnings_qld.xml`) | IDZ00056 (each entry has its own id) | Bureau default |
| Station observations | observation | retrieved (`/fwo/IDQ60801/…json`, `/fwo/IDQ60901/…json`) | IDQ60801, IDQ60901 | Bureau default |
| Rainfall bulletins (gauges) | rain and river | retrieved on `main` (`gauges.js`: IDQ60337, IDQ60361) | IDQ60337, IDQ60361 | Bureau default |
| MSLP analysis | analysis (meteorologists) | viewer link | — | viewed on the Bureau's site |
| Official 4-day forecast maps | official forecast | viewer link (Weather Maps page) | — | viewed |
| ACCESS model charts (interactive viewer) | model guidance, no forecaster input | viewer link | — | viewed |
| Analysis chart archive | analysis | viewer link | — | viewed |
| MetEye | official forecast grids | viewer link | — | viewed |
| Radar loops: Marburg, Mt Stapylton, Gympie (128 km) | remote sensing | viewer link, chosen by place | IDR503, IDR663, IDR083 | viewed |
| Satellite viewer | remote sensing | viewer link | — | viewed |
| Queensland observations, 9 am bulletin | observation | viewer link | — | viewed |
| Rainfall and river conditions (Queensland; Brisbane River; Mary, Maroochy and Noosa) | rain and river | viewer link, chosen by place | — | the page states Creative Commons Attribution (Australia); some data come from other agencies |
| Warnings summary, tropical cyclone information | official warning | viewer link | — | viewed |
| ACCESS-G gridded files (IDY25000 series) | model guidance | not used | IDY25000/1/6 | route and terms not established |
| Bureau weather API (`api.weather.bom.gov.au`) | — | not used | — | needs the Bureau's express permission |
| ADFD location bundles | official forecast | not used | IDBZ0026 | paid; not authorised |
| Anonymous FTP radar and satellite images | remote sensing | not used | IDR, IDE | Bureau default; publishing needs Registered User status |

Radar and river links are chosen as follows:
- Darling Downs, Southern Downs and South Burnett: Marburg.
- Greater Brisbane: Mt Stapylton and Marburg.
- Sunshine Coast and Wide Bay: Gympie and Mt Stapylton.
- Anywhere else: Mt Stapylton and Marburg.

Every viewer address was seen on the Bureau's site in 2026. The Bureau is moving to a new website, so some links may redirect.
`BomProvenanceTest.workerFeedsNamedInTheCatalogueAreTheOnesTheWorkerAlreadyReads` checks the retrieved entries against the Worker source.

## Provenance record (`bom_provenance.records[]`)

Each record has these fields:
- `item`, `provider`, `kind`, `layer`;
- `product_id` ("not stated by the source" when absent);
- `source_page` (www.bom.gov.au) and `source_feed`;
- `model`, `level`, `initialisation_utc` and `valid` ("not applicable" where it doesn't apply);
- the observation or publication time (`observed_utc`, `published_local` or `source_checked_utc`);
- `retrieved_utc`, `retrieval_age_minutes` and `freshness`;
- `reuse_terms`, an id into the section's `terms`;
- `shown_in`;
- `derived_from`, for app calculations made from Bureau readings, such as the 3-hour pressure tendency. These are layer 3, not Bureau products.

Any other Bureau address found in a cached payload is listed as "Bureau page referenced in the feed (a link, not data)", so nothing goes unattributed.

## Attribution and the Bureau's brand policy

The brand and trademark display policy (bom.gov.au/data-access/brand-trademark-display-policy.shtml, read 29 Dec 2026) provides an attribution image for third-party developers. It asks that apps attribute through that image, not alter it, not create their own, not add the same or similar text outside it, not suggest sponsorship or endorsement, and link textual references only to www.bom.gov.au.

- **The attribution image is not bundled.** Downloading and using it means accepting its terms, which is the owner's decision. The export says so.
- **No endorsement.** Every export states that the Bureau has not reviewed, approved or endorsed the app, its diagnostics or its interpretation. A test checks that the exports contain no endorsement wording.
- **Links.** All in-app links go to www.bom.gov.au (rule `viewer-link-off-bureau`). `reg.bom.gov.au` appears only as a data field naming the feed.
- **Open question for the Bureau.** The owner requires textual provenance (product, times, URL) for scientific traceability. The brand policy discourages extra attribution text for website or app attribution. The draft treats provenance as factual source records in a personal export. Whether this is acceptable alongside, or instead of, the image should be added to the owner's draft enquiry to webreg@bom.gov.au before any public release.

## Access rules followed

- No new public Worker route, no new feed and no new provider request. Charts that may only be viewed are offered as links to the Bureau's own viewer, or recorded as user-supplied notes.
- Public web access is not treated as permission to scrape, bulk-download or republish. Chart images are never downloaded or stored, and notes are text only.
- No paid product was purchased or requested.

## Known unresolved issue: public Worker endpoints (deferred by the owner)

- **No access control.** The production Worker (`seq-radar-warnings-mcp.dennisp5.workers.dev`) has no authentication on `/api/*`, `/mcp` or its pages (`/dashboard`, `/map`, `/storm-map`, `/accuracy`). The only limit is a per-IP rate limit of 60 requests a minute.
- **Bureau-derived content is reachable by anyone with the URL** through these endpoints:
  - `/api/bom-forecast`: précis and district wording;
  - `/api/warnings`;
  - `/api/observations`;
  - `/api/severe`, `/api/glance` and `/api/briefing`: Bureau-derived parts;
  - `/mcp`.
- **The URL is public.** The root page lists the endpoints, and the URL appears in the public README and in the app.
- **Effect.** Under the Bureau's default terms (personal or in-organisation use only), this can amount to supplying Bureau material to other people.
- **Status.** The redesign is deferred for this round, and this work adds no route.

## Source limitations

- **ACCESS model fields.** ACCESS-G charts are available only for viewing. Gridded ACCESS-G through Open-Meteo has not updated since 26 Jun 2025, and the Bureau's own ACCESS data files were not pursued. So the app holds no ACCESS model values; ACCESS evidence enters only as user notes.
- **MSLP analyses and 4-day maps.** These have no documented free feed the app may automate, so they are link-only.
- **Radar.** Radar in the app stays RainViewer; Bureau radar is link-only.
- **Rain and river pages.** The Queensland pages state Creative Commons Attribution (Australia), but the underlying data partly come from other agencies and are unchecked automatic readings. Mooloolah River catchment coverage on the "Mary, Maroochy and Noosa" page was not confirmed.
- **Chart notes.** Notes are the person's own reading of a chart. The app cannot verify them, they never enter findings or agreement counts, and several charts from one model count as one source.
- **Synoptic handover.** The "DWIE Synoptic Investigation Master Handover" was not found in the repository or the uploads. The resource list came from the owner's message. The synoptic research on `ai-core/v0.4.0-integration` was read, not modified.
- **Gauge reader.** `gauges.js` is on `main` but not on this branch's base (#65). The catalogue cross-check skips it here.

## Tests

`BomProvenanceTest` uses fixtures only. It covers:
- provenance for every Bureau item;
- no unattributed Bureau address;
- the pressure tendency as layer 3;
- an official block free of interpretation;
- five layers with every section assigned;
- Bureau-only links chosen by place;
- Worker cross-check;
- chart-note validation and the evidence hash;
- Compact;
- no endorsement wording;
- product-id parsing.

The app's `InvestigationScreenTest` adds the panel flow (links, add and remove a note, export content) and note-time normalisation. The emulator check opens the panel and confirms it makes no weather request.
