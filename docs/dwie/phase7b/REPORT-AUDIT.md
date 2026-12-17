# Phase 7B report quality audit: Toowoomba, Christmas Day 2026, frozen v4

Audited 17 Dec 2026 against `docs/dwie/christmas/investigation-v4.json` and its 8 source-manifest files. All
checksums match. The v4 builder is `tools/dwie/target-investigate.mjs`, sha `1a4f3b15…`, unchanged.

The same checks were run on v1 to v4 for both places.

- **Frozen records:** unchanged. This covers the JSON, the Markdown, FROZEN.json and the manifests.
- **report15-1:** unchanged in `dwie/report15.js`, for reproduction.
- **report15-2:** the new renderer, in `dwie/report15v2.js` and `dwie/summarystats.js`. It corrects presentation only.

## How each v4 headline number is actually derived

| Reported (frozen wording) | Actual derivation | Value |
| --- | --- | --- |
| "Max 25.8 °C (family medians)" | Median of the 5 non-research ensembles' median daily maxima, one vote per ensemble. ECMWF and NOAA each have 2 ensembles, CMC 1. WeatherNext 2 is excluded. | 25.8 (equals the AIFS ENS median by coincidence) |
| "typical member range 22–30.1 °C" / "mostly 22–30 °C across ensemble members" | Median of the 5 ensembles' P10 maxima, and median of their P90 maxima. Not a pooled member range. | 22 / 30.1 |
| "min near 16.6 °C" | Median of the 5 ensemble median minima | 16.6 |
| "10–41 % of members by family" | The minimum and maximum of the **individual ensemble** raw fractions (9.7 to 41.2 %) | Mislabelled |
| Family summaries "ecmwf 32.4 %, noaa 17.8 %, cmc 28.6 %" | Median of each family's ensemble fractions, one vote per ensemble. Not member-weighted. | Range 17.8–32.4 % |
| "median of family medians 0.8 mm" | Median of the 5 ensemble median totals | 0.8 |
| "Mean sea-level pressure (point samples)" | Each model's **minimum** over its native steps on 25 Dec AEST | e.g. IFS 1005.3 hPa |
| Offshore pressures (parts 2 and 11) | **Minimum** over the whole fetch period, 23 Dec 10:00 to about 28 Dec 07:00 AEST, not just 25 Dec | e.g. coral_sea_north IFS 1004.3 hPa |
| "Surface moisture (max dew point): 17 °C" and "CAPE, max of models: 770 J/kg" | Separate daily maxima from ECMWF IFS. Dew point peaks at **01:00** AEST, CAPE at **16:00** AEST. At the CAPE peak the dew point is 16.9 °C. | They do not coincide |

## Confirmed defects (all corrected in report15-2, presentation only)

| # | Defect | Versions affected |
| --- | --- | --- |
| D1 | The individual-ensemble probability range is labelled "by model family" | v2–v4 (v1 has one ensemble per family, so the label was accurate there) |
| D2 | Headline maximum, minimum and rain are called "family medians" but are medians of ensemble medians | v2–v4 (v1 equivalent) |
| D3 | The median of P10 and P90 values is called a "typical member range" | v1–v4 |
| D4 | P10–P90 is not labelled or explained | v1–v4 |
| D5 | Pressure values are not identified as minima; the offshore window is not stated | v1–v4 |
| D6 | AI deterministic values are missing from the model comparison. NOAA AIGFS gave **21.8 mm** and AIFS gave **28.5 °C**; neither appeared anywhere in the report. | v1–v4 |
| D7 | Whether WeatherNext 2 (research) contributes to each statistic is not stated. It is excluded from every summary and included only in the frozen alternatives list. | v2–v4 |
| D8 | Rain windows and native steps are not shown, although a limitation says they are "reported per value". The 6-hourly AI models use 22:00–22:00 AEST windows. | v1–v4 |
| D9 | "ensemble spread: low" reads as a spread size but is a confidence level. The actual max-temperature P10–P90 widths are 5.9 to 8.6 °C. | v1–v4 |
| D10 | Evolution and persistence are missing from the exported report | v1–v4 |
| D11 | Missing evidence is not classified by cause | v1–v4 |
| D12 | Separately occurring CAPE and dew-point maxima appear side by side as "supportive" | v1–v4 |
| D13 | Alternatives have no evidence that would strengthen or weaken them | v1–v4 |

Missing-evidence causes used in report15-2:

| Cause | Examples |
| --- | --- |
| Approval restriction | Gridded convergence, moisture flux and fronts; observed soundings; NCI radar |
| Incomplete implementation | The target investigation requests no pressure-level profiles, so moisture depth, CIN, elevated instability and shear are missing; no terrain-lifting diagnostic |
| Forecast horizon | ICON EPS (7.5 d) and UKMO ensemble (8 d) do not reach 25 Dec; no observations yet |
| Source does not provide the variable | AIFS: no CAPE or gusts; AIGFS: no dew point, RH, CAPE or gusts |
| Sequence rule | The BOM comparison happens only after the freeze |

## What report15-2 changes and what it does not

- **Changes (presentation):**
  - labels and derivations;
  - explicit P10–P90;
  - minima with their time windows;
  - deterministic values side by side;
  - research-only roles;
  - rain windows and native steps;
  - confidence separated from spread magnitude;
  - classification of missing evidence;
  - CAPE and dew-point timing;
  - competing scenarios with strengthen/weaken evidence;
  - Appendix A evolution and persistence, using only versions up to the one reported;
  - Appendix B correction list.
- **Corrected labels in the app and preview:** the overview shows a labelled statement, with the frozen wording kept beneath it.
- **Unchanged (methodology):**
  - acc-align-1, ens-stats-1, evo-1, narr-1;
  - severe thresholds and the family-independence rule;
  - raw probabilities.
  - Every headline value is recomputed with the identical frozen quantile rule. A test checks that it equals the frozen wording for all 8 version and place combinations.
- **Timing annotations:** derived only from manifest-listed raw files, after checksum verification, by `tools/dwie/report-annotations.mjs`. They exist for v4 only, because v1 to v3 have no source manifest. Those reports say they cannot tell whether the maxima coincide.

## Proposed methodology changes (NOT implemented; owner approval required)

These would change numbers, so each needs a new method version and a new candidate version. They would never be
applied to the frozen v1 to v4. For P1, they would apply only after Supplement 1 (or an amendment) is frozen.

| # | Proposal | Effect on Toowoomba v4 (computed from frozen values, for information) |
| --- | --- | --- |
| M1 | Headline statistics weighted equally per independent family instead of per ensemble (ens-stats-2). This matches the family-independence rule; at present ECMWF and NOAA count twice and CMC once. | Max 24.8 °C instead of 25.8 °C (family medians: ecmwf 24.8, noaa 26.6, cmc 22). Rain median 0.8 mm, unchanged. |
| M2 | Family probability summaries member-weighted (pooled member fraction) instead of the median of ensemble fractions | ecmwf 32.4 % (33 of 102), noaa 17.7 % (11 of 62), cmc 28.6 %. Pooled across all 185 non-research members: 27.0 %. |
| M3 | Review the narr-1 "similar raw chances" rule (within 20 percentage points) | The rule currently calls 17.8 % and 32.4 % "similar" |
| M4 | Central ranges from pooled member P10–P90 per family, using member data from the raw files, instead of the median of ensemble P10 and P90 | Needs recomputation from raw member data |
| M5 | A joint diagnostic: CAPE and dew point at the same time step, and moisture at the CAPE peak | IFS: 770 J/kg with a 16.9 °C dew point at 16:00 AEST |
| M6 | Request pressure-level profiles in target investigations, enabling moisture depth, CIN, elevated instability and shear | Adds API weight, so needs resource approval |
| M7 | Offshore minima restricted to the focus-day window, alongside the whole-period minimum | Changes the scenario_comparison inputs |

## Tests

`test/dwie-phase7b-report.test.js` has 16 tests: one or more per defect D1 to D13, plus checks on frozen-record
preservation, report15-1 preservation, the versioning and correction list, the overview, and no fetching.
