# Investigation export schema `inv-8` (previously `inv-7`, `inv-6`, `inv-5`, `inv-4`, `inv-3`, `inv-2`, `inv-1`)

One structured report per export, built from one immutable snapshot of the app's cached evidence. The JSON export is this report, pretty-printed. Markdown and plain text are rendered **from** it, so they never contain evidence the JSON lacks.

## Determinism and the evidence hash

- **No clock in the engine:** the engine never reads a clock. `snapshot_reference_utc` is passed in by the app, and every age and freshness label is computed from it.
- **Export time:** `export_utc` is the only field that may differ between two exports of the same snapshot, profile and format. It is excluded from the hash.
- **Stable output:** ordering is stable, numbers use `.` and no exponent, dates use fixed English labels in Australia/Brisbane (no daylight saving), and all trigonometry uses `StrictMath`, so output does not depend on locale, time zone or JVM.
- **`evidence_hash.value`:** SHA-256 (lower-case hex) of the UTF-8 canonical JSON of the input snapshot:
  - **object shape:**
    ```
    {"schema":"inv-1-input",
     "place":{"id","label","region","kind"},
     "snapshot_reference_utc": "...",
     "observation_old_minutes": n|null,
     "feeds":[{"feed","retrieved_utc","saved_copy","error","stale_after_minutes","payload"} ...]}
    ```
  - **feed order:** feeds are sorted by feed id;
  - **payloads:** each payload is parsed and re-written canonically. It is `null` when not cached, or kept as a raw string when it is not valid JSON;
  - **canonical writing rules:** object members sorted by key (Java string order), no insignificant whitespace, numbers in shortest plain decimal form (no exponent, no trailing zeros, `-0` → `0`), and minimal string escapes (`\u00XX` for other control characters).
- **What the hash identifies:** the evidence, not the rendering. It is identical across profiles, formats and export times, and unaffected by payload whitespace or key order.

## Top-level members (in export order)

| Member | Profiles | Content |
|---|---|---|
| `schema` | all | `"inv-1"` |
| `profile`, `title` | all | `standard` / `deep` / `severe` and a readable title |
| `notice` | all | A neutral statement that this is an evidence snapshot, not a forecast, warning or probability, and that official BOM warnings take precedence |
| `generator` | all | Engine name and `engine_version` |
| `app_version` | all | App `versionName` |
| `place` | all | `id`, `label`, `region`, `kind` (curated area / town). **No coordinates** |
| `snapshot_reference_utc`, `snapshot_reference_aest` | all | The reference time passed by the app |
| `export_utc` | all | The time the person exported (not hashed) |
| `evidence_hash` | all | `algorithm`, `canonical_form` (`inv-1-input`), `value` |
| `worker_methods` | all | Method or version strings the cached payloads state (for example `severe: 1.0.0-experimental`) |
| `sources[]` | all | Per feed: `feed`, `label`, `status`, `retrieved_utc` and `_aest`, `source_checked_utc`, `age_minutes`, `freshness` (fresh / stale / no app freshness rule / not cached / unreadable / unknown), `freshness_rule` (the app's own saved-copy rule), `saved_copy`, `note` |
| `completeness` | all | `complete`, `required_feeds`, `missing_feeds`, `unreadable_feeds`, `stale_or_saved_feeds`, `summary` |
| `official_warnings` | all, first in the weather content | BOM source, feed status and check time, `matched[]` (the app's local relevance set), `possible[]` (district or regional), `other_count`, `other[]` (Deep and Severe), `official_page` |
| `observations` | all | `place_station`: measured values, observation time, age, `old` per the app's 90-minute rule, and distance from the place. Also `timing_rule`, `timing` (comparable or current-only, with reasons) and `regional_stations[]` (Deep and Severe; the Worker's own model comparison) |
| `app_assessment` | all | The Worker's classes verbatim: hazards with `level`, `label`, `by_model`, `models_agreeing`, `basis`; the period, the app confidence label and reasons, the level scale and the disclaimer. Always marked internally generated, not an official warning |
| `principal_ingredients` | Standard | Local model values for nine key parameters (or the two nearest regional models, labelled regional, when there is no local model) |
| `models[]` | Deep | Run metadata: initialisation time, age, staleness at source, fetch time, field coverage |
| `model_evidence` | Deep, Severe | `local_source`, `regional_only`, `alignment` and `records[]` (see below) |
| `local_spread` | Deep, Severe | Min, max and range per parameter, across **local** models valid at the **same** time only. Never regional; not a probability |
| `time_blocks` | Deep, Severe | The Worker's six-hour blocks and labels, the most important period, and the uncertainty note |
| `wind_gusts` | Severe | The observed gust, and model environmental gusts for today's window |
| `severe_structure` | Severe | `initiation`, `organisation_if_initiation`, `hazard_ingredients` (`hail`, `heavy_rain`, `wind`), `limiting_factors`, `unresolved_uncertainty` |
| `evidence` | all | `supporting[]`, `limiting[]`, `conflicting[]`, `missing[]`, `limitation[]`, plus `scope` and `rule_note` (Standard shows local items only when local models exist) |
| `forecasts` | all (brief in Standard) | `official_bom` (days: précis, rain chance, min/max, storms mentioned) and `app_guidance` (outlook, today's window, glance), attributed separately |
| `atmosphere` | Deep | Descriptive model fields with field information and notes |
| `verification` | Deep | The Worker's top-level summary fields for severe verification and skill (scalars only, no coordinates) |
| `unavailable_parameters[]`, `method_notes[]` | Deep, Severe | The Worker's own lists |
| `research` | all | `version: "research-0"`, `status: "reserved"`, `included: false`, `findings: []`. Empty in production |
| `attribution` | all | Data attribution |

### `model_evidence.records[]`

`ref`, `model`, `label`, `source_kind`, `role` (`local` / `regional`), `point`, `distance_from_place_km`, `model_terrain_elevation_m`, `run_init_utc` and `_aest`, `valid_time_aest`, `lead_hours`, `selection` (`local_evidence` or `evidence`), `note`, `provenance_missing[]` and `values[]`.

Each value has these fields:
- `parameter`, `name`;
- `value`: exactly as supplied, with the original decimal value; `null` when unavailable, never zero;
- `unit`;
- `status`: direct / calculated / approximate / unavailable / not stated;
- `source_type`: the source's own word;
- `layer`: catalogue definition;
- `layer_depth_km`: only for 10 m–850 hPa shear when the method states it;
- `method`;
- `converted`: knots for km/h speeds, km/h ÷ 1.852 to one decimal;
- `retrieved_utc`;
- `provenance_missing[]`.

### Evidence items

`aspect` (initiation / organisation / hail / rain / wind / general), `role`, `text`, `refs[]` (to records) and `rule`.

`rule` quotes the Worker `thresholds` entry used, verbatim, for example `thresholds.cape_jkg: some 250, elevated 1000, strong 2000 — …`.

## Rules the engine applies (no new thresholds)

- **Supporting or limiting:** decided only by comparison with the Worker's own published `thresholds` (CAPE; deep-layer shear; lapse rate; precipitable water; 700 hPa wind; CIN strong cap; minimum dew point; freezing level; dry sub-cloud spread; slow storm motion; ascent; model-rain signal). Lifted index is used only when CAPE is unavailable, as the Worker does. Without Worker thresholds nothing is classified.
- **Conflicting:**
  - the Worker's own `model_disagreement`;
  - local models valid at the same time that fall in different app classes;
  - the official BOM forecast not mentioning storms on a day the app's development class is "Elevated" or higher, or mentioning storms on a day the class is "Limited evidence".
- **Local and regional:** with `local_evidence`, every model at the place is local. Otherwise a model is local only when its evidence point is the place centre. Regional values never enter spread, agreement or class differences.
- **Observation timing:** an observation is compared with model values only within 3 h of a local valid time, and only from a station within 25 km. Otherwise it is current conditions only.
- **Absence:** a missing value is never treated as evidence against an event, and never filled with zero.


## Changes in `inv-2` (Acceptance Review 1, corrections C1–C10)

Engine 1.1.0. The evidence hash is unchanged: the canonical input form is still `inv-1-input`, so the same snapshot keeps the same hash.

| Change | Members |
|---|---|
| **C1 Warnings** | `official_warnings` now has `title`; `relevant[]` (matched or possibly relevant, whatever their currency); `other_current_or_unverifiable[]`; `not_current[]`; `issuers`; `evaluated_at` (the snapshot reference time). Each item carries `issuer` (taken from its own source address), `relevance`, `currency` (current / not verifiable / not current), `currency_basis`, plus the source's `source_active`, `source_validity`, `source_status`, issue and expiry times as published. The `matched`, `possible` and `other` members are replaced |
| **C2 Evidence categories** | Record `role` is one of `local_common_hour` (Worker `local_evidence`), `pick_at_place` or `regional_pick`, with a readable `category`. `model_evidence` gains `heading`, `categories` and `alignment.basis` (`local_common_hour`, `coincident_picks` or `none`) |
| **C3 Continuity** | Each record has a `comparison_key` (model, run, valid time, point). `model_evidence.continuity` gives the four comparison rules |
| **C4 Agreement** | Each hazard keeps the Worker's `models_agreeing` inside `worker_support_count`, with its definition. Added: `regional_class_distribution`, `regional_class_scope`, `exact_label_matches`, `insufficient_information`, `local_common_hour_agreement`, `time_aligned_agreement`, and `app_assessment.missing_models` |
| **C5 CIN** | Spread items have `quantity`. CIN uses `|CIN|` when the source states that cap strength uses the magnitude, with `signed_values` preserved. No CIN spread is given otherwise |
| **C6 Comparability** | Spread items have `comparability`. Values have `height_reference` (AGL / ASL) and `status_note`. Atmosphere field information has `height_reference`, plus a `height_note` |
| **C7 Product types** | The forecasts note and BOM-versus-app conflict items state that these are different products, not like-for-like measurements |
| **C8 Observation comparison** | `regional_stations[].model_comparison` holds `point`; `valid_time` and `station_to_point_distance_km` marked "not supplied by the source"; the Worker `method`; and per model `model_run_init_utc`, taken from the same feed's `models[]` entry |
| **C9 Presentation** | Regional stations give `wind_direction` and `wind_kmh`, with `wind_as_supplied` kept. Sources give `availability`, `age_minutes` and `freshness` (fresh / stale / "age only …" / not assessed). `completeness` adds `feeds_available`, `fresh_feeds`, `freshness_not_assessed_feeds`, `evidence` and `complete_means`. A `direct` value whose method describes an adjustment is reported as `derived`, with `source_type` kept verbatim |


## Changes in `inv-3` (Acceptance Review 2, stage A)

Engine 1.2.0. The evidence hash form is unchanged (`inv-1-input`).

| Change | Members |
|---|---|
| **Warning source state** | `official_warnings.source`: `state` is one of `feed_read`, `feed_partial`, `feed_not_read`, `feed_unreadable`, `summary_from_severe_feed`, `unavailable`. It also carries `label`, `warning_feed_read`, `summary_from_other_endpoint`, `other_endpoint`, `failed_source_count`, `stale_or_saved_copy`, `retrieved_minutes_before_snapshot`, `currency_independently_verifiable`, `currency_note`, and `absence_confirmed`, which is always false |
| **Counts when the feed was not read** | `other_current_or_unverifiable_count` and `not_current_count` are `null` (not 0) when the warning feed was not read. In that state, `relevant[]` holds only warnings named in the severe response's summary |
| **Summary wording** | Every state other than a cleanly read feed includes "Unavailable warning information is not confirmation that no warnings exist." |
| **Completeness** | Adds `completeness.status` (`complete`, `incomplete` or `stale`). `complete_means` now states this snapshot's result, and no longer gives an unconditional definition. The summary starts with "STALE CACHE:" when a required feed is stale |
| **App assessment** | Adds `app_assessment.assessments_present` and `absent_note` |
| **Rendering** | No section shows an empty table or "—" placeholders. Each missing section says why it is empty |


## Changes in `inv-4` (AR2 corrections, stage A)

Engine 1.2.1. The evidence hash form is unchanged.

| Change | Members |
|---|---|
| **Absence fields** | `official_warnings.source.absence_confirmed` is removed. In its place: `no_match_in_retrieved_entries` (true or false when the feed was read, `null` otherwise; it describes only the entries retrieved) and `confirms_no_warnings_exist`, which is always false |
| **Per-issuer retrieval** | `source.issuer_retrieval[]`: issuer, `state` (retrieved, retrieved with errors, failed, or not reported by the source), entries and error, taken from the Worker's `sources_retrieved` and `errors` |
| **Quality counts** | `source.malformed_entry_count`, `source.contradictory_status_count`, `source.unknown_relevance_count`. Each entry has `malformed_fields[]` |
| **Relevance** | New value "relevance unknown" for any value the Worker does not define, including a missing one. These entries are listed with the relevant ones |
| **Currency** | "not verifiable" with basis "contradictory source status: …" when the source's own active flag contradicts its validity or expiry at the time it checked. The same applies when the stated expiry is unreadable. A blank expiry counts as no expiry |
| **Source states** | `feed_not_read` also covers status `unavailable_not_all_clear`, `feed_error` or `unavailable`, and an empty `sources_retrieved`. `feed_unreadable` also covers a warning list that is not a list |
| **Summary** | Always states when the warning information was retrieved. A stale copy is marked "STALE:". A partial feed names the failed issuer |
| **Elevation** | In model evidence records, `model_terrain_elevation_m` is renamed `elevation_m` and gains `elevation_source`. Open-Meteo documents the returned elevation as its 90 m digital elevation model at the requested point, not the model's own terrain |
| **Validation** | New `validation` member: `checked_before_rendering`, `rules_checked`, `passed`, `problems[]`. These come from `Validation.validate` on the structured report before any format is rendered. Every format shows the result at the top |

## Changes in `inv-5` (draft; Acceptance Review 2, stages D and E, with the AR2 corrections)

Engine 1.3.0-draft, on branch `investigation/local-series`. It depends on the Worker draft PR that adds `local_series`.

| Change | Members |
|---|---|
| **Local hourly series** (Deep and Severe) | `local_series`: `available`, `schema`, `point`, `hours`, `valid_utc[]`, `valid_aest[]`, `resolution_legend`, `dictionary` (name, unit, type, method, layer and height reference per parameter), and `models[]`. Each model carries `run_init_utc`, `run_stale_at_source`, `grid_distance_from_place_km`, `model_terrain_elevation_m`, `lead_hours[]`, `resolution` (one N/I/U code per hour), `resolution_counts`, `types`, `missing`, and `values` (one array per parameter, `null` when unavailable). The section also has `summary[]` (min and max with valid time and resolution) and `structure_problems[]`. Grid coordinates are never exported |
| **Standard profile** | `local_series_available` (boolean) |
| **Forecast evolution** (Deep and Severe) | `forecast_evolution`: `available`, `previous_retrieved_utc`, `previous_checked_utc`, `current_checked_utc`, `rules`, and `models[]`. Each model carries `relation` (one of "new forecast run", "same run", "same run, fetched again …" or "not comparable"), both run initialisations, `common_valid_hours`, `reason`, `changes[]` and `not_comparable{}` |
| **New input feed** | `previous_model_evidence`: a bounded on-device copy of an earlier severe response's model evidence. It is part of the evidence hash input |


### `inv-5` additions from the AR2 corrections (stages D and E)

| Change | Members |
|---|---|
| **Local series dictionary** | Each parameter adds `levels` (surface, pressure, mixed or column), `derivation` and `temporal` (instantaneous, or the accumulation interval) |
| **Local series metadata** | `run_provenance` states that the reported run is the latest one at fetch time, not the verified origin of every value |
| **Local series models** | `model_terrain_elevation_m` is replaced by `elevation_m` and `elevation_source` (Open-Meteo 90 m DEM). New `grid` description and `grid_identity` (`verifiable`, `uncertain` or `unavailable`, with basis). Grid coordinates are never exported |
| **Forecast evolution: summary** | Adds `run_to_run_claims` (disabled unless both snapshots state per-value run provenance) |
| **Forecast evolution: per model** | `category` is one of `verified_new_run`, `same_verified_run_unchanged`, `refetched_identical`, `changed_uncertain_cause`, `uncertain_run_provenance` or `not_comparable`, with `category_label`. Also new: `values_changed`, `grid_identity` (status: `verified`, `uncertain`, `different` or `unavailable`). The run fields are renamed `previous_reported_run_utc` and `current_reported_run_utc` |
| **Forecast evolution: per change** | Adds `native_hours_compared`, `largest_change_resolution`, `grid_identity` and `exactness` |
| **Comparison rules** | A comparison also requires matching temporal meaning, derivation, levels and calculation method version, and the stored snapshot must be older than the current one |
## Changes in `inv-6` (Acceptance Review 3, engine 1.3.0)

- **`evidence_inventory`** (all profiles): five kinds of evidence named separately: A local severe-assessment profile, B nearest-grid-point hourly series, C regional selected severe evidence, D representative station observations, E daily model forecasts. "No local profile was selected" is never written as "no local model values". Coordinates stay out of the export (privacy rule).
- **`forecasts.official_bom.products`**: the official local forecast (retrieved only when the BOM town is the place itself), the representative town précis (with the reason for that town), the district forecast (full wording) and pointers to warnings and the app assessment, each attributed separately. Each day gives `town_precis_thunderstorm_wording`, `district_thunderstorm_wording` and the district's storm sentences verbatim.
- **`forecasts.official_bom.comparison_with_app`** and `severe_structure.initiation.official_forecast_comparison`: one entry per day. `contradiction` is true only for `explicit_contradiction` (official wording rules storms out, app class elevated or higher) and `official_storm_wording_app_lowest`. A précis without storm wording is never a contradiction (`consistent`, `no_explicit_storm_wording`, `district_or_local_wording_needed`).
- **Warning lifecycle**: every entry has `lifecycle` (`active_relevant`, `status_unresolved`, `coverage_unverified`, `active_elsewhere`, `final_or_cancelled`, `expired`, `superseded`, `not_live`), `lifecycle_label` and `lifecycle_note`; `official_warnings.lifecycle_groups` counts and lists them. The states are derived from the existing currency and relevance (the same source fields as the app's `SevereText.activeLocal`). Superseded issues are no longer reported as contradictory, and title-only statewide entries are `coverage_unverified`, not "elsewhere".
- **Model agreement** (`app_assessment.hazards[]`): `models_requested`, `models_responding`, `models_classified`, `models_with_insufficient_information`, `exact_class_agreement`, `worker_support_count.reading` (explains the Worker's "at least" count, including that it is trivial at the lowest class) and `hazard_ingredient` (heavy rain: which models supply precipitable water). The Worker's calculation is unchanged.
- **Freezing level**: favourable means at or below the Worker's limit (`fzl_agl_m <= favourable_below`, as in severe-core.js); the earlier `<` disagreed at exactly the limit. Wording states the melting-depth direction and that freezing level alone does not decide hail size. AGL values carry `source_value` (derived from the provider's ASL height minus the point elevation).
- **Vector values**: `speed_kmh`, `from_deg`, `from_compass` and `display` ("30.8 km/h from 229° (southwest)").
- **`time_blocks`**: `window_aest` (with UTC and the end-exclusive rule), and per block `covered_from/to_aest`, `covered_from/to_utc`, `covered_hours`, `partial` and `display_label`.
- **`observations`**: `place_station.setting`, `nearby_stations` (other stations the observation feed supplies, each as measured, with setting, distance and whether it is contemporaneous) and an explicit running-total rain note.
- **`completeness.three_concepts`**: feeds retrieved; data age (observation age and each model's initialisation age, separate from retrieval age); scientific parameter completeness (each model's unavailable fields).
- **Validation**: 17 rules (adds lifecycle counts, ended warnings shown as current, absence treated as contradiction, freezing-level direction, unlabelled partial blocks and unformatted vectors).

## `inv-6` revision for the AR3 decisions (29 Dec 2026, engine 1.4.0)

The schema identifier stays `inv-6` (unreleased draft); these fields are added or changed:

- **Product differences**: `forecasts.official_bom.comparison_with_app[].contradiction` is always false. A difference between official wording and the app's class has `product_difference: true` and a relation starting `difference_` (`difference_official_rules_out_storms_app_ingredients_supportive`, `difference_official_storm_wording_app_lowest`). Such differences never appear in `evidence.conflicting`. `app_assessment.interpretation_rule` and `comparison_rule` state that supportive ingredients are not a prediction that storms will occur.
- **`coordinates`** (owner-approved exception): curated areas only. `place_centre` and each model record's `grid_cell_centre_rounded` are rounded to 0.01°. Town places (chosen from the device's approximate location) get `exported: false`. Grid identity is never decided from rounded values.
- **`export_detail`**: `option` `full` or `compact`. The Compact investigation export is `Compact.view` of the same report: same evidence hash and validation, with `summarised` naming each shortened part (other and not-current warning entries, which stay listed in `lifecycle_groups`; full district text, whose storm sentences stay verbatim).
- **Repetition**: pretty JSON writes arrays of plain values on one line; vector parts (`speed_kmh`, `from_deg`, `from_compass`, `display`) and `source_value` appear only on the values they apply to.
- **Validation**: 19 rules (adds forecast/app-class differences reported as contradictions, and coordinates for towns or more precise than 0.01°).

## Changes in `inv-7` (Acceptance Review 3 on the local-series draft, engine 1.4.0-draft)

- Everything in `inv-6`, plus the local hourly series (`inv-5`).
- **`local_series.evolution`**: per model, parameter and local day, the first value, maximum, minimum and last value in time order, with "rising" or "falling" between them (CIN as |CIN|; interpolated hours marked). Descriptive only: no threshold, class or probability, and never described as storm development. 10 m wind is described by its first and last speed and direction of the day.
- **`local_series.common_valid_times`**: states that every model's values share one valid-time list, so no value is a maximum taken from another hour.
- **local-series-3 fields** (Worker PR #64): 10 m, 850, 700 and 500 hPa wind speed and direction, 700 hPa dew point and `freezing_level_asl` (the source height before ground elevation is subtracted), named in the catalogue; the readable formats add an hourly 10 m wind table.
- **Series-aware terminology**: when the series is present, the export never says that no time-aligned local comparison is available; `evidence_inventory` item B and `completeness.evidence` say it is present.
- The app requests `/api/observations?…&nearby=1`, so the export can show the configured nearby station(s) as measured.

## `inv-7` additions for the AR3 decisions (engine 1.5.0-draft)

- **`surface_cloud_pressure`** (Deep, Severe): per-model hourly cloud cover at the place's grid point from the At a Glance request (Worker `investigation_surface`, schema `surface-1`). It has total cloud cover always; low, mid and high cloud, MSL and surface pressure, and the derived 3-hour MSL tendency (same model, same run) only when the Worker requested them (`layered_cloud_and_pressure_requested`). It also gives per-hour N/I/U resolution, a dictionary with source, units and derivation, descriptive evolution, and the station's own 3-hour pressure change (`station_pressure_tendency_3h`). It is a separate source from the local series and is never combined with it. No class, rule or threshold reads it.
- `observations.place_station.pressure_tendency_3h`: the station's 3-hour MSL pressure change from its own readings (derived).
- `local_series.models[].grid_cell_centre_rounded`: curated places only, 0.01°. Grid identity uses the unrounded values.
- **Compact view**: `local_series.models[].values`, `lead_hours` and `surface_cloud_pressure.models[].values` are summarised by each parameter's peaks, the evolution and the model metadata. The readable formats then show no hourly tables.
- **Compact rendering**: Compact JSON is written without indentation (`JsonWriter.dense`, same keys in the same order). In Compact Markdown and text, a finding already listed under the severe structure is not repeated in the evidence buckets (each bucket gives its full count), and model evidence is one provenance table plus one parameter × model value table per category, with each parameter's layer and methods stated once. A value's `retrieved_utc` is dropped only where it equals the section's own.

## Changes in `inv-8` (BOM integration and source attribution, engine 1.6.0-draft)

Owner decision of 29 Dec 2026. Full rationale, the source catalogue and its limitations are in [BOM-SOURCES.md](BOM-SOURCES.md).

- **`bom_provenance`** (every profile): one record per Bureau-derived item, with `provider`, `kind` (observation, official forecast, official warning, analysis, model guidance, rain and river, remote sensing), `layer`, `product_id` (or "not stated by the source"), `source_page` (www.bom.gov.au), `source_feed` (the feed the Worker reads), `model`, `level`, `initialisation_utc`, `valid`, the observation or publication time (`observed_utc`, `published_local` or `source_checked_utc`), `retrieved_utc`, `retrieval_age_minutes`, `freshness`, `reuse_terms` (an id into the section's `terms`), `shown_in`, and `derived_from` for app calculations from Bureau readings (layer 3). The section's `kinds` and `terms` are stated once. Any other Bureau address in a cached payload is listed too, so nothing is unattributed. Fixed statements: separation, `no_endorsement`, `attribution_image` (not used yet), `open_question` (text attribution under the Bureau's brand policy), `official_warnings_rule`.
- **`official_warnings.*[].product_id`**: each Bureau entry's product id from its own address.
- **`forecasts.official_vs_app`** (layer 4): the official-versus-app comparison (`comparisons`, `rule`) moved out of `forecasts.official_bom`, so the official block holds only the Bureau's own products and wording. Previously `forecasts.official_bom.comparison_with_app` and `comparison_rule`.
- **`bom_viewers`** (Deep, Severe): links to the Bureau's own chart and imagery pages chosen for the place (MSLP analysis, official 4-day forecast maps, ACCESS model charts, chart archive, MetEye, radar loops, satellite, observations, rainfall and river pages, warnings). Each link has kind, product ids, model, levels, timing and terms. `not_collected` lists documented Bureau products the app does not collect, with the reason. Nothing is fetched.
- **`supplied_charts`** (Deep and Severe always; Standard when present): the user's notes about Bureau charts they viewed. Each note has the chart's catalogue id, title, kind, what it showed, level, base and valid time, viewed time, the note, `status` ("user-supplied, not verified by the app" or "user-supplied, incomplete") and `problems`. Notes are part of the evidence hash only when present, so a snapshot without notes keeps its earlier hash.
- **`evidence_layers`** (every profile): the five layers (official Bureau information; other model guidance; app calculated diagnostics; app scientific interpretation; external AI interpretation, never included) and the report parts in each. Dotted paths name parts inside a section that belong to another layer (for example `observations.place_station.pressure_tendency_3h` is layer 3).
- **Compact view**: `bom_viewers.links[].note` and `bom_viewers.not_collected` are summarised; provenance is kept whole.
- **Validation** (24 rules): `bom-provenance-incomplete`, `viewer-link-off-bureau`, `supplied-note-unflagged`, `external-ai-included`, `layer-unassigned`.
### Consolidation additions (31 Dec 2026, same schema)
- `observations.place_station.rain_period`: the Bureau 9 am period the rain total belongs to at the reading time (a reading at or before 09:00 AEST still belongs to the period from 9 am the previous day).
- `observations.place_station.rain_alternative`: the Worker's attributed field fallback (`field_fallbacks.rain_since_9am_mm`) when the place station reports no rain: the other station's name, BOM number, value, period, reading time, age, reason and rule. It is never written into the place station's own `rain_since_9am_mm`, which stays missing.

## inv-9: optional user-requested deep atmospheric profile (1 Jan 2027, development branch)

inv-9 is inv-8 plus one optional section. **When the user has not requested a deep profile, the report is inv-8, byte for byte.** That covers:
- the same `schema` value (`inv-8`);
- the same sections;
- the same evidence hash (the `deep_profile` key is not written to the canonical form at all);
- `validation.rules_checked` = 24.

All 140 existing engine tests and goldens pass unchanged.

**Input:** `InvestigationInput.deepProfile: DeepProfileSnapshot?`, holding the Worker `/api/deep-profile` response text (contract `deep-profile-1`) and its retrieval time. Only an explicit user action supplies it; normal refreshes never fetch it.

**When present:**
- `schema` becomes `inv-9`.
- The canonical input gains `deep_profile: {retrieved_utc, payload}`, so the evidence hash changes.
- `atmospheric_profile` is added in every profile:
  - `status`, `requested`, `provider`, `retrieved_utc`, `age_minutes`, `rule`, `contract`, `response_status`;
  - `place` (id and name; latitude and longitude only for curated areas, rounded to 0.01°);
  - `independence`, `notes`, `definitions` (units, methods, storm-motion labels, interpretation notes);
  - `models[]`: model, label, product, status, reason, **run_init_utc**, run_available_utc, native_step_hours, source, grid (elevation; rounded coordinates only for curated areas), `fields` (what the model supplied or did not supply), and `steps[]`.
  - Each step has `valid_utc`, `valid_aest`, `levels_above_ground`, `levels_below_ground` (masked) and `values`.
  - Each value is copied unchanged: `status` (`direct`, `calculated`, `assumed`, `observed`, `unavailable`), `value`, `reason`, interpolation and other provenance.
- The section is not used by `app_assessment`, `severe_structure`, `evidence`, the time blocks or the warnings. A test asserts they are byte-identical with and without it.
- **Layers:** `atmospheric_profile` belongs to layer 2 (model guidance); its calculated and assumed values are a layer 3 part.
- **Validation:** `rules_checked` becomes 28, with four added rules:

| Rule | Fails when |
|---|---|
| `profile-mixes-runs` | A model appears twice, or has steps without a single run identity |
| `helicity-without-motion` | Helicity is given for an unlabelled storm motion or without a stated motion, or a motion is not labelled assumed or observed |
| `shear-layer-mislabelled` | A value has no definition, a 0–N km bulk shear is not defined as 10 m to N,000 m above ground, or a 10 m to 500 hPa difference is described |
| `missing-as-zero` | An unavailable value carries a value or no reason, a direct or calculated value is not numeric, or a status is not recognised |

- **Compact:** keeps every second step (6-hourly) with all values, statuses and reasons, and drops the interpolation lists. This is named in `export_detail.summarised`; the evidence hash is the same as the Full export.
- **Unreadable or foreign payload:** `status: "unreadable"` with the reason. Nothing is guessed.
