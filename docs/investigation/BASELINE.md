# Clean baseline verification: `release/android-0.9.4` at e59fe9e

Verified on 27 Dec 2026, before any change on `feature/investigation-export`.

## Branch and commit integrity

| Check | Result |
|---|---|
| Branch head | `release/android-0.9.4` = `e59fe9eb6df728111f363fa9b2178be7077fa4f0` (22 Dec 2026), "Android 0.9.4 (code 30): combined maintenance release candidate, existing branding" |
| Object store | `git fsck` reports no errors; the commit object resolves |
| Signature | The commit is not GPG/SSH-signed (as with the rest of this repository); integrity rests on the SHA-1 commit id above |
| Feature branch | `feature/investigation-export` starts exactly at e59fe9e; CI checks that e59fe9e is an ancestor of every pushed head |

## Maintenance and security changes in the baseline

The baseline is the PR stack #53 → #57 → #58 → #59 (13 commits ahead of `main`):
- attributed alternative rain and the reporting-station label on the Now screen (0.9.3);
- station distance and setting;
- the Brisbane city station;
- the signing migration: release key from a protected environment, encrypted delivery, actions pinned to commit SHAs, and `tools/android/release-gate.sh`.

**Compromised test keystore:** `android-app/signing/seq-weather-test.jks` is removed in the baseline. It still exists on `main`, so any future merge must keep the removal.

This branch adds a CI guard (`tools/investigation/ai-absence-check.sh`) that fails if any `.jks`, `.keystore`, `.p12` or `.pfx` file is tracked.

## Regression results at e59fe9e

CI at e59fe9e, all passed:
- "Android — SEQ Weather Intelligence" (run 50962700879): 132 unit tests passed.
- Functional check (run 50962700912): 132 unit tests, plus emulator checks.
- Install/update test (run 50962700807).

## Dependencies (direct, `app/build.gradle.kts`)

- **Runtime:**
  - Compose BOM 2026.02.00: material3, material-icons-extended, ui, ui-tooling-preview, foundation;
  - activity-compose 1.13.0;
  - core-ktx 1.13.1;
  - lifecycle-viewmodel-compose 2.10.0;
  - kotlinx-coroutines-android 1.10.2;
  - work-runtime-ktx 2.10.1.
- **Debug only:** ui-tooling, ui-test-manifest.
- **Tests:** JUnit 4.13.2, Compose ui-test-junit4, Robolectric 4.14.1.

## Manifest

- **Permissions:**
  - `INTERNET`, `ACCESS_NETWORK_STATE`, `POST_NOTIFICATIONS`, `ACCESS_COARSE_LOCATION`.
- **Components:**
  - `MainActivity`;
  - two widget receivers (`SmallWeatherWidget`, `MediumWeatherWidget`, not exported);
  - one FileProvider (`${applicationId}.share`, cache `shared/` only).
- **AI declarations:** no `<queries>` element, and no reference to Dennis AI Core.

## Operational functionality in the baseline

- **Screens:** Now, Radar, Severe, Models, Alerts and Accuracy (bottom bar), plus Briefing (from the header).
- **Data and display:** curated areas and Queensland towns; observations; BOM forecast; outlook; warnings and notifications; radar and storm maps; widgets; background updates (WorkManager); per-feed saved-copy rules; verification views; the existing diagnostic report.

## Differences to other branches

| Comparison | Summary |
|---|---|
| Baseline vs `main` | 13 commits ahead (PRs #53, #57–#59), 5 behind (PRs #54 and #55, both Worker-side: outlook cache, Mooloolah gauge study). Android differences come only from the PR stack, including the keystore removal |
| Baseline vs `ai-core/v0.4.0-integration` | The AI branch is exactly the baseline plus 27 commits (38 files, +4,678 lines): the Core client and contract, the AI package, the AI card, `<queries>` for `com.dennis.aicore`, AI tests and prompts, and the AI test-build workflow. The baseline contains **none** of it (`aicore` occurs 0 times in `android-app/`) |

## "Air" section

**Not present** in the baseline, on `main`, or on the AI and DWIE branches. The searches covered:
- screen and navigation names: Now, Radar, Severe, Models, Alerts, Accuracy, Briefing;
- the sub-tab labels;
- every Kotlin, XML and JS string matching `Air` or `AIR` (excluding "Airport");
- any `/api/air` route.

There was therefore nothing to remove. No Air cleanup commit was made, and the Worker is untouched.

The nearest feature is the **Atmosphere** cards (extra model fields on the Models screen: wet-bulb temperature, column water vapour, convective cloud, precipitation type, freezing level). These are atmospheric parameters used by the app, the Investigation export and scientific review, so they were left in place, as instructed.
