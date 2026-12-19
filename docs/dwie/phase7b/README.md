# DWIE Phase 7B: evidence acquisition, prospective validation preparation and experimental app delivery

Status on 17 Dec 2026, about 10:40 AEST. Branch `dwie/phase7b`, starting from the Phase 7A head `eca70e3`
(preserved as `baseline/dwie-phase7a-2026-12-17`). The hold-out stays sealed. No protected outcome was opened.
Phase 7C has not started. Nothing below claims that DWIE is better than anything.

## 1. APK delivery status

| Item | Value |
| --- | --- |
| Project | `dwie/android`, a separate Gradle project. The production `android-app` is untouched. |
| App id | `au.com.seqweather.intelligence.investigate.experimental` (production is `au.com.seqweather.intelligence`) |
| Version | 0.2.1-experimental (versionCode 3), with the report15-2 corrected report |
| Commit | `c5faf647b3b488ef5a7dad3588e3a3e8c30c5a4f` |
| Build | GitHub Actions run 49943192266, finished 2026-12-17 00:40:12 UTC (10:40 AEST) |
| APK | `app-debug.apk`, about 10.7 MB zipped, SHA-256 `79156ce087afeea570472f7ca78c669b891229fd90be8b1f05302e1604698d80` |
| Signing | The CI runner's temporary debug key, never stored. No production signing credentials were used or exposed. |
| Distribution | A workflow artifact kept for 1 day (expires 2026-12-18 00:40 UTC). The superseded 0.2.0 artifacts were deleted. Uploaded only for commits marked `[package-apk]`. Never a GitHub release. |
| Delivery | **Not yet delivered.** This session's network allowlist blocks GitHub's artifact storage host, so the APK could not be downloaded here to send privately. The owner can download it from the run page, or allow the host so it can be sent in chat. The artifact is deleted once the owner has it. |

Earlier phases never produced an APK: the Phase 6 workflow only compiled the code. That is why no app reached you.

### Install

1. Download the artifact zip and extract it. Check that `sha256sum app-debug.apk` matches the value above.
2. Open the APK on the phone and allow "Install unknown apps" for the app you opened it from.
3. It installs beside the production SEQ Weather app, under the name "Investigate (experimental)".
4. Each CI build is signed with a new temporary key. To install a later build, uninstall this one first.
5. **Local server (optional, USB only):** on a computer with the repository:
   - run `node tools/dwie/preview-server.mjs`;
   - connect the phone with USB debugging on, then run `adb reverse tcp:8790 tcp:8790`;
   - in the app, tap Change and choose the USB source.

   Nothing is exposed to a network. The 10.0.2.2 option works from an emulator only, not from a phone.

### Screens

The app has 15 tabs:

| Tab | What it shows |
| --- | --- |
| Investigate | Overview, with copy buttons |
| Atmosphere | Atmospheric analysis |
| Soundings | Skew-T and hodograph |
| Models | Conventional and AI model tables |
| Ensembles | Ensemble summaries |
| Evolution | Version charts and changes, with export |
| Observations | Station observations and the screenshot intake demo |
| Map layers | Schematic position plot |
| Tropical | Tropical status and offshore scenarios |
| External forecasts | Outside claims and comparisons |
| Independent vs BOM | Comparison with BOM |
| Confidence | Confidence by dimension |
| Sources & usage | Data sources and resource use |
| Full report | The 15-part report, with copy and share-sheet export |
| Accuracy | "Awaiting Phase 7 validation" |

Layout on every screen:
- The official BOM warnings card stays at the top.
- A source line shows which data is in use: bundled records or the local server.
- You can choose the place (Mooloolah Valley or Toowoomba) and the frozen version (v1 to v4).

### Known limitations

- It has been compiled and unit-tested in CI only. It has **not been run on a phone or an emulator.** Layout, dark
  mode, chart readability and performance on the S23 Ultra have not been checked (see section 3).
- It shows stored records only: the four frozen Christmas Day investigations, for two places. It cannot start a new
  investigation or fetch weather data.
- Soundings, station observations and the screenshot intake are **synthetic fixtures**. They carry a SYNTHETIC
  banner. Investigations, evolution, models, ensembles, claims and the report are real stored records.
- The map is a schematic position plot with no basemap. Resource figures are a stored snapshot, not live.

## 2. Android capability matrix

Status key:
- **Android**: implemented in the app.
- **Stored**: shows stored records, not live data.
- **Synthetic**: fixture data only.
- **Partial**: some parts missing.
- **Web only**: available in the web preview but not the app.
- **Approval**: needs your approval.

| Capability (Phase 6) | Status | Notes |
| --- | --- | --- |
| Overview with supporting, limiting and alternative evidence | Android, stored | Copy summary and copy full investigation |
| Location or target selection | Partial | Only the 2 bundled target places. Arbitrary locations need a live investigation (Approval). |
| Frozen version selection | Android, stored | v1 to v4; applies to every screen |
| Conventional and AI models | Android, stored | Table per model, with registry status and independence |
| Ensembles | Android, stored | Raw, uncalibrated fractions, labelled as such |
| Evolution | Android, stored | Two charts with gaps kept, plus change lists and export |
| Atmospheric diagnostics | Android, stored | Synoptic features, triggers and severe environment |
| Soundings | Android, synthetic | Skew-T, hodograph and parcel table |
| Observations | Android, synthetic | Stations, quality flags and screenshot intake demo |
| Regional map | Partial | Schematic plot only, no basemap |
| Tropical | Partial, stored | Statuses and scenarios. The case programme is blocked (Approval). |
| External claims | Android, stored | Claims, provenance gaps and comparison export |
| Independent vs BOM | Partial, stored | Shows the order of steps and the comparison status |
| Confidence | Android, stored | By dimension, never combined into one percentage |
| 15-part report | Android, stored | Copy and share-sheet export |
| Source status | Android, stored | Snapshot |
| Resource usage | Android, stored | Ledger snapshot, not live |
| Offline use | Android | Bundled records are the default source |
| Local server connection | Android (not device-tested) | USB `adb reverse` to 127.0.0.1:8790 |
| Live investigation or new forecasts | Not available | Needs deployment approval. Not authorised. |
| Accuracy | Android | Shows "Awaiting Phase 7 validation" only |

## 3. S23 Ultra usability checklist (to be done on the phone)

None of these checks has been done. CI compilation is not proof that the app works on a device.

- Installation and launch:
  - installs beside production;
  - opens to Investigate;
  - the header shows the version and commit.
- Navigation:
  - all 15 tabs scroll horizontally;
  - the back gesture works;
  - state survives rotation.
- Display:
  - dark theme is readable;
  - chart labels are legible at the default font size and at the largest font size;
  - nothing is clipped on the narrow width.
- Selection: switching place and version updates every tab.
- Copy and export:
  - copy places text on the clipboard;
  - Export opens the share sheet.
- Offline: aeroplane mode, then relaunch; the bundled data still loads.
- Missing data:
  - shows "–", never 0;
  - choosing the USB source with no server shows the adb instruction, with no silent fallback.
- Performance and memory:
  - first load takes under about 2 seconds;
  - no jank while scrolling the report;
  - no crash after 10 minutes of use.

## 4. Supplement 1

Supplement 1 is **not frozen.** `FREEZE.json` stays "draft (awaiting owner approval)", with `approval: null`.

Two items are prepared as a proposed amendment for you to review, in
[SUPPLEMENT-1-AMENDMENT-A-PROPOSED.md](SUPPLEMENT-1-AMENDMENT-A-PROPOSED.md):
- the cohort rule;
- the statement on known human exposure.

The original protocol (f35789e, amendment 1) is preserved verbatim, and a test checks this.

## 5. Evaluation windows

- **E1 (12 to 24 Dec)** cannot reach the minimum of 10 events and 10 non-events for most endpoints. Its results will be
  descriptive only, and no skill score will be calculated where the minimum is not met.
- **P1** runs from 25 Dec AEST and has no set end.
- **Cohort rule (proposed; implemented in `dwie/prospective.js`):** a forecast is in P1 only if both its issue time
  and its target date fall on or after 25 Dec AEST.
  - The Christmas v1 to v4 series was issued before P1 for a P1 target day. It forms its own cohort, **X-XMAS**, with
    its issue and freeze times preserved, and is reported separately.
  - A record is assigned to a cohort once and is never reclassified retrospectively.
  - A record whose BOM forecast was retrieved before its freeze is not eligible for any cohort.

## 6. P1 prospective programme proposal (no schedule created)

All options reuse records production already stores at no extra DWIE cost:
- engine_runs (C-SHADOW-0.1.0);
- severe_assessments (C-PROD-SEVERE);
- severe_candidate_assessments v1 and v2;
- bom_forecasts (retrieved only after each freeze);
- run_availability.

They also reuse the model archive.

DWIE's own retrievals use the measured task weights from the 16 Dec ledger:
- deterministic 24;
- ensemble set 1: 206;
- ensemble set 2: 292.

These weights are for the Christmas target configuration: 2 places plus offshore points.

| Option | DWIE retrievals | Weighted per day | Per 31-day month | Peak day |
| --- | --- | --- | --- | --- |
| Low cost | Deterministic daily; ensemble set 1 on Mon and Thu (fixed in advance) | 82.9 | 2,569 | 230 |
| Standard | Deterministic and ensemble set 1 daily, 00 UTC cycle | 230 | 7,130 | 230 |
| Expanded | Full investigation daily (00 UTC) plus a 12 UTC deterministic update | 546 | 16,926 | 546 |

Limits and safeguards:
- Every option fits the unchanged limits: 1,500 per day and 300 per rolling hour.
- Tasks are staged one per hour where needed. Even with a Christmas checkpoint on the same day (522), the expanded
  option peaks at 1,068.
- No archive bytes are used. Gridded data stays at 0 and would need its own approval.
- Days are never chosen by forecast signal, so every event type arises from the fixed schedule:
  - quiet days, failed initiation, displaced and local storms;
  - regional events, severe hail, damaging wind, heavy rain, elevated nocturnal storms;
  - tropical lows, tropical development and non-development.
- Events are classified afterwards only with the registered outcome classes.
- **No schedule exists.** Each run would be dispatched manually until you approve otherwise.

## 7. Known human exposure

The owner and outside human investigators have seen and discussed real weather during protected dates. This includes:
- the 16 Dec event;
- screenshots;
- forecaster posts.

So no claim is made that every human participant is blind.

The computational dataset stays sealed:
- outcome tables for hold-out dates have not been queried;
- no method has been tuned on protected outcomes.

The proposed amendment records this formally.

## 8. Calibration and ablation

Unchanged from 7A:
- Raw probabilities are kept, with no operational calibration; the calibration infrastructure stays in place.
- There are 4 primary ablation groups. The Holm adjustment is subject to your approval.
- The registered credit rule is unchanged: AUC +0.05, no increase in false-alarm rate, and a 90% interval that
  excludes no improvement.

## 9. Gridded smoke test (prepared, not authorised)

The plan is `smokeTestPlan()` in `dwie/gridmask.js`:
- IFS 0.25°, 36 points, 29 variables, 1 day;
- Open-Meteo weighting of 36 × 2.9 = **104.4 weighted**, with a reserve of 110.

Safeguards:
- `runSmokeTest()` refuses to run while `gridded_pilot` is off.
- The gridded allowance is 0.
- Vertical velocity stays stored but uninterpreted, because the provider states no sign convention.

A smoke-test report will be written only after an authorised run and before any pilot.

## 10. Final archive batch (prepared, not authorised)

The procedure in `docs/dwie/archive/FINAL-BATCH.md` is unchanged. It is runnable from about 10:30 AEST on 24 Dec:
1. a header-only retention recheck;
2. a dry run;
3. the real batch;
4. a ledger check.

| Item | Value |
| --- | --- |
| Projected size | About 35 runs, about 9.2 GB, against 10.48 GB remaining |
| Archive use | 9.52 GB of 20 GB |
| Ledger head | `7c8e695`, with no open reservation |
| 14 Nov GFS | Not recovered |

## 11. Christmas checkpoints

Approved: 18, 20, 22 and 24 Dec, at 20:00 AEST each day, as one-off reminders to this session. Each checkpoint:
- checks the ledger;
- runs the three target tasks within 300 per hour (522 actual, 532 reserved);
- freezes the next version before any BOM retrieval;
- records the actual cost.

No outcome evaluation is done, and no automatic schedule exists.

## 12. Production isolation evidence (17 Dec 2026, read-only)

| Check | Result |
| --- | --- |
| Production D1 `016f9f49…` | 32 tables, 14 migrations, 0 DWIE or investigation objects. Read-only queries only; no rows changed. |
| Worker `seq-radar-warnings-mcp` | Last modified 2026-12-14 02:42 UTC. No deployment since then. |
| `android-app`, Worker source, migrations | No difference from `main`, checked by a test |
| ENGINE_MODE | Shadow. Unchanged. |
| Stored-record bundle | SHA-256 `4a7362ef6b887de0b3d553680381705015255042eae9a6641b0b31fbc5e1fdd6`. The web preview copy and the APK copy are identical. |
| Cloudflare, schedules, MCP registration, RPC patch | None created or changed |
| PR #33 and #34 | Not merged |

## 13. Tests

The new tests are in `test/dwie-phase7b.test.js` (11 tests). They cover:
- APK packaging;
- app identity;
- production separation;
- physical-device connection;
- bundled records;
- protocol freezing (still a draft);
- prospective cohorts;
- dataset eligibility;
- resource accounting;
- hold-out protection;
- smoke-test controls.

The Phase 6 workflow assertion was changed, not weakened. It used to forbid any artifact upload. It now allows only the
gated, 1-day upload, and still forbids releases, schedules, production paths, weather hosts and the ledger. The
Android unit tests gained 3 tests for source configuration, bundle completeness and missing values. The full
regression results are in the readiness report.

## 14. Report quality audit

See [REPORT-AUDIT.md](REPORT-AUDIT.md). In summary:

- 13 presentation defects were confirmed and corrected in the new renderer report15-2.
- report15-1 and the frozen v1 to v4 records are unchanged.
- 7 methodology changes are proposed and await approval; none is implemented.
- 16 regression tests cover the corrections.

## 15. DWIE Investigate 0.3.0-experimental (17 Dec 2026)

### Build

| Item | Value |
| --- | --- |
| App | DWIE Investigate. Full name: SEQ Weather Intelligence — Deep Weather Investigation Engine. |
| App id | `au.com.seqweather.intelligence.investigate.experimental` (unchanged) |
| Version | 0.3.0-experimental (versionCode 4) |
| SDK | minSdk 26, target and compile SDK 36; Compose BOM 2026.02.00; debug build type |
| Commit | `1ed0c278010963ccae5f168e491ad5750dd7ab3c` |
| CI | Run 49947999082, finished 01:11 UTC (11:11 AEST). Unit tests and assembly passed. |
| APK SHA-256 | `71f7aee9f228f1546815cd47765febd2add494aa3dfd341b41b846a3798d8425` (logged only) |
| Signing | The CI runner's temporary debug key; not persistent. No production credentials. |
| Distribution | **Not distributed; no artifact kept.** Distribution needs your approval. |

Because the debug key is temporary, a later approved packaging run produces a new APK with a new checksum. The
persistent-key plan is in [OPERATIONAL-READINESS.md](OPERATIONAL-READINESS.md).

### What changed from 0.2

- **Identity:**
  - an original adaptive icon: midnight navy, cyan clockwise circulation (Southern Hemisphere), a radar sweep with
    sample points, and an amber experimental sample marker;
  - a monochrome themed icon;
  - legacy PNGs at five densities;
  - a splash screen on Android 12+ and earlier versions;
  - launcher name "DWIE Investigate", with an EXPERIMENTAL chip in the header.
- **Navigation:** five destinations, with every 0.2 screen kept as a secondary tab:

  | Destination | Secondary tabs |
  | --- | --- |
  | Overview | Summary, Confidence, Accuracy |
  | Investigate | Atmosphere, Soundings, Models, Ensembles, Evolution |
  | Regional | Map, Observations |
  | Tropical | Scenarios, Evolution (new) |
  | Reports | Full report, External forecasts, Independent vs BOM, Sources & usage, New investigation (draft, new) |

- **Header:** one compact panel holding:
  - the target date, prominent, with the lead time;
  - place and frozen-version pickers showing issue times in AEST;
  - the data source picker.

  The official BOM warnings card stays separate at the top of every screen.
- **Information labels** on every screen and layer: Stored, Synthetic, Unavailable, Unvalidated. Live is defined but
  never shown, because no live source is connected.
- **Regional map:**
  - an offline Natural Earth 1:10m coastline (public domain);
  - a latitude and longitude graticule with labels;
  - labels placed so they never overlap each other or the markers;
  - readable names;
  - offshore minimum pressure ranges;
  - a second map for south-east Queensland detail;
  - synthetic stations drawn as dashed pink squares, kept off the overview map.
- **Tropical:**
  - readable names;
  - minimum MSLP in hPa, with its window (v4: whole fetched period, by model; v1 to v3: window not recorded);
  - models named;
  - the scenarios follow the selected frozen version;
  - a new evolution tab charts each model's offshore minimum across v1 to v4.
- **Report:** report15-2, the audit corrections; frozen records unchanged.
- **Readiness (prepared only):** a draft form for any place and date, which never runs anything, plus the signing-key
  and live-connection plans.

### Capability matrix (0.3.0)

| Capability | Status |
| --- | --- |
| Overview, models, ensembles, evolution, diagnostics, confidence, claims, report (report15-2), copy and export, source status, resources | In app, stored, unvalidated |
| Soundings, station observations, screenshot intake | In app, synthetic |
| Regional map | In app: offline coastline, graticule, SEQ detail. Schematic only, with no street-level precision. |
| Tropical scenarios and tropical evolution | In app, stored. The case programme is unavailable (needs approval). |
| Independent vs BOM | Partial, stored |
| Place and version selection | In app: 2 places, v1 to v4 |
| Any place or date | Draft only. Running needs live-data approval. |
| Live data | Not available. Options are prepared, none activated. |
| Offline use | In app (default) |
| Persistent signing | Prepared, not created |

### Known limitations

- Only CI has compiled and unit-tested it. The 0.3.0 layout has **not** been run on a device yet.
- The temporary debug signature means you must uninstall 0.2.x before installing 0.3.0.
- The coastline is generalised to about 1–2 km. Points come from 0.25–0.5° model grids.
- In the south-east Queensland detail map, the synthetic stations sit within about 1 km of the sampling places.
  Their markers differ and their labels are separated, but they visually touch.
- The tropical evolution compares minima whose fetch windows differ between versions. The chart says so.

## 16. Owner-authorised execution, 17 Dec 2026, 19:33 AEST

### APK versions

| Version | Code | Commit | CI run | APK SHA-256 | Delivery |
| --- | --- | --- | --- | --- | --- |
| 0.2.0-experimental | 2 | `9bd9a39` | 49939173463 | `e1e5d7f3…4926` | 1-day public artifact (since deleted). The owner installed it and confirmed it on the S23 Ultra. |
| 0.2.1-experimental | 3 | `c5faf64` | 49943192266 | `79156ce0…8d80` | 1-day artifact, expires 2026-12-18 00:40 UTC. Not confirmed downloaded. |
| 0.3.0-experimental (compile check) | 4 | `1ed0c27` | 49947999082 | `71f7aee9…8425` | Not retained |
| **0.3.0-experimental (delivered)** | 4 | `21f9e66` | 50022384890 | **`b7770db1d2ba58b29322a9b449e3a34c3add752448eedcf50f4af85e0f0a44e0`** | **Private, in chat** |

The delivered 0.3.0 build has the same app source as `1ed0c27`. Only the delivery workflow and tests changed.

**Delivered build details:**
- Signing certificate: SHA-256 `80bf464ec350be7324cdd1c272d2b90391e7777103b21b4880e77da0f5132b4e`, SHA-1
  `60942bf446699ac82e11bffc9e24d41e8c9865fa`; CN=Android Debug, v2 scheme.
- The certificate was verified by `apksigner` in CI and again here by parsing the signing block.

**Delivery method:**
1. The plaintext APK was never uploaded.
2. CI encrypted it to a single-use RSA-4096 / AES-256 transport key (public half:
   `dwie/android/delivery/transport-pub.pem`) and wrote only ciphertext to the job log.
3. The ciphertext was decrypted in the owner's private session, and its SHA-256 was matched to the CI checksum.
4. The APK was sent in the private chat.

**Two clean-up steps were blocked by an automatic safety check, and neither has been done:**
- deleting that job log, which holds only ciphertext;
- destroying the private transport key in the session workspace.

The checklist is in [ACCEPTANCE-S23.md](ACCEPTANCE-S23.md).

### Gridded smoke test

The smoke test was used once and its authorisation is closed: 104.4 actual of 110 reserved, and the gridded constant
is still 0. See [smoke/SMOKE-TEST-REPORT.md](smoke/SMOKE-TEST-REPORT.md).

### Tests

566 Node tests pass, plus 10 Android unit tests in CI.

## 17. Report refinements and preparation (17 Dec 2026, evening)

- **report15-3:** seven refinements on the accepted report15-2 baseline:
  1. within-family disagreement kept separate from agreement across independent families;
  2. scenario changes attributed to new information, source composition, threshold crossing or relative classification;
  3. display rounding (no more 6.199999999999999);
  4. narr-1 thresholds named, with narr-2 proposed separately;
  5. no forecast-skill claims;
  6. daily accumulation distinguished from rainfall intensity;
  7. no offshore-to-inland rainfall attribution without physical linkage evidence.

  report15-1 and report15-2 are preserved verbatim, and every number is unchanged.
- **gridqc-1:** the post-smoke-test fixes:
  - RH clamped for derived use;
  - a notice attached to raw gridded files;
  - terrain masking at any level, using the provider's surface pressure when available;
  - a confidence label for edge-cell derivatives;
  - inactive, costed grid manifests: +surface_pressure 108, padded 8 × 8 192, native 0.25° 363.
- **Prepared, inactive:**
  - prof-1 profile plan (PR-A 13.2, PR-B 50.4, PR-C 100.8 weighted a day for 2 places);
  - joint-1 simultaneous diagnostics;
  - liveflow-1 live-investigation state machine;
  - M1–M7 proposals;
  - narr-2 proposal;
  - signing options for an owner who mainly uses Android.
- **Tests:** 577 Node tests pass.

## 18. DWIE Investigate 0.4.0-experimental (19 Dec 2026)

| Item | Value |
| --- | --- |
| Version | 0.4.0-experimental (versionCode 5); app id unchanged (`au.com.seqweather.intelligence.investigate.experimental`) |
| Source commit | `b299e60` (app source unchanged after it; later commits change only the emulator test) |
| Delivered APK | `DWIE-Investigate-0.4.0-experimental.apk`, SHA-256 `7e8a2ad867abd0824e913d3d381913815b0447e6023248111fd38f906bf1bd72`, build run 50431739426 |
| Signing | CI runner's temporary debug key, certificate SHA-256 `e33f30db9668f11b4b33304f2ce904026f66f879c18b36f9145f6c87f5189029` (v2). Not persistent: uninstall 0.3.0 first. No production key involved. |
| Delivery | Encrypted in CI to a new single-use transport key (public half in `dwie/android/delivery/transport-pub.pem`), ciphertext only in the job log (ciphertext SHA-256 `c1502597…9320f`), decrypted in the owner's private session, checksum matched, sent in the private chat. Never uploaded in plaintext, never a release. |

**Change:** sub-tabs wrap onto a second line, so every screen is visible (Investigate and Reports previously hid
Evolution and New investigation off the right edge). Everything else is unchanged: stored records, frozen v1–v4,
information labels, the official-warnings card, and the separation from production.

**Verification (first run on a device image):** emulator walk-through on Android 14 (Pixel 7 profile, 1080×2400,
420 dpi), workflow `dwie-android-emulator.yml`, run 50432402838: installed, launched, all 5 destinations and all 17
sub-tabs opened, place switched (Mooloolah Valley → Toowoomba), version switched (v4 → v1), rotated to landscape, no
crash or ANR in logcat. Screenshots reviewed. The emulator build (run 50431739421, same source) is signed by a
different temporary key, so its checksum differs from the delivered APK.

**Known limitations:** stored Christmas Day records only (two places, v1–v4) — it cannot run a new investigation
until live retrieval is authorised; soundings, station observations and screenshot intake remain synthetic
fixtures; landscape works but the fixed header leaves little room, so portrait is recommended; uninstall 0.3.0
before installing (temporary signing key).
