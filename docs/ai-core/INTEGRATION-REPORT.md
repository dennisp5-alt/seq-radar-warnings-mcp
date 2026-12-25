# SEQ Weather × Dennis AI Core v0.4.0 integration report (26 Dec 2026)

For independent review by ChatGPT and Dennis. Nothing is merged, deployed or published.

## Where it is
| | |
|---|---|
| Branch | `ai-core/v0.4.0-integration`, from `release/android-0.9.4` (`e59fe9e`, the tested v0.9.4 candidate, unchanged) |
| App | Kotlin + Jetpack Compose, native (not hybrid) |
| ID and SDK | `au.com.seqweather.intelligence`; minSdk 26, target 36 |
| Weather architecture | `WeatherViewModel` → `WeatherRepository` → Cloudflare Worker (`/api/observations`, `/api/severe`, `/api/atmosphere` and others) |
| Core | Dennis AI Core 0.4.0, protocol 1, package `com.dennis.aicore` |
| Test APK | `SEQ-Weather-AI-TEST-v0.9.4-staging-NOT-A-RELEASE.apk`, Actions run 51801636209, artifact 17854209535 |
| Test APK details | 18,889,517 bytes; SHA-256 `3b67b9870f42f73055a00098ba15bd5cfedc97b4f815e0b5bf6ee9c14c0ec895` |

About the test APK:
- It uses the **staging** application ID `au.com.seqweather.intelligence.staging` and is named **SEQ Weather AI TEST**, so it installs alongside the real app.
- It talks to the live production backend.
- It is signed with a **fresh debug key** made for that run (certificate `8ffd869f…8759`), never the compromised key or a release key.
- It is a test build, not a release. The production signing migration (PR #59) is still waiting for the owner's key.

## What was added
1. **Core client, unchanged.** `com/dennis/aicore/CompanionContract.java` and `client/CoreClient.java` are byte-identical to the handoff:
   - SHA-256 `ed0c8fd0…e6d` and `7dbc1d85…5b7`;
   - package names kept;
   - no Gradle dependency, AI runtime, model file, network inference or Core signing configuration added.
   - The test build checks that the APK contains no `.litertlm`, `.tflite` or `.task` files, no LiteRT or TensorFlow Lite native library, and no file over 50 MB.
2. **Manifest:** `<queries><package android:name="com.dennis.aicore"/></queries>`. Nothing else changes; existing permissions are untouched.
3. **`ai/AiCoreLogic.kt`** (pure logic):
   - `Diagnostics.validate` refuses anything except a flat object with exactly the eight keys, as bare finite numbers within range and Core's precision rules. It also refuses duplicates, quoted numbers, nulls, nesting, dew point above temperature, positive CIN and more than 4,096 characters.
   - `Diagnostics.build` returns null unless all eight values exist. It never zero-fills.
   - `CalcCheck` compares results as parsed JSON.
   - `CoreResult` and `ReadyInfo` parse the replies.
4. **`ai/WeatherSnapshot.kt`** builds a frozen snapshot from data the app already loads (no new feeds):
   - official warnings, quoted as data from the BOM feed with their check time;
   - the latest measured observation, with station, time and age;
   - up to two models from `/api/severe` evidence, each kept separate, with model, run time, valid time, lead, grid point, units, and whether each value is direct, calculated or an approximation;
   - missing values named, never zero.
   - The prompt stays under 2,500 characters. Provider text is a single-line quoted data item.
   - The snapshot id follows the data (place, data time, observation time, model runs), not the clock.
5. **Live data is not sent as typed measurements** (contract §5):
   - The app's low-level shear is 10 m to 850 hPa (about 0–1.5 km), not 0–1 km bulk shear.
   - The provider doesn't state the CAPE/CIN parcel type or the CIN sign.
   - So the live advisory sends labelled values only, and the card says why. Typed calculation runs only on the **TEST / hypothetical** fixture.
6. **`ai/AiCoreViewModel.kt`:**
   - **Lifetime:** activity-scoped, so it survives rotation without duplicate requests; it closes when the activity finishes.
   - **Pairing code:** held in **memory only** (first milestone); never logged, copied, shown or put in the report.
   - **Connecting:** waits up to 10 s for a connection, then sends PING and waits up to 10 s for READY. READY must be protocol 1 with engineering maths. A Core version other than 0.4.0 is accepted but marked untested. If E2B isn't imported, that is reported; there is no switch to E4B.
   - **Requests:** **one at a time**; repeated taps send nothing. Replies with the wrong id are ignored and counted. A result for an older snapshot is labelled **superseded**.
   - **Checks on replies:**
     - the reply profile must match the request (engineering or weather), and a model other than E2B is flagged;
     - the TEST calculator result, and `verified_calculations` from the TEST advisory, are checked against the expected fixture.
   - **Failures and cleanup:**
     - an auth error clears the code and shows guidance;
     - a disconnect retires the request and closes the client, and a new client is made only when you tap **Reconnect** (no automatic loop);
     - a request with no reply stops after 485 s (Core's deadline is 480 s);
     - Cancel sends CANCEL to Core;
     - Android memory pressure (`onTrimMemory`, running low) stops an AI request.
   - **Copy report:** includes provenance, timings and flags, with no secrets.
7. **`ui/AiAnalysisCard.kt` on the Severe screen**, as an optional item **after the official warnings and the assessment** (`SevereScreen(aiSection = …)`). With no section passed, the screen is exactly as before. The card shows:
   - status, a masked code field, and Connect, Reconnect and Unpair;
   - the snapshot summary and why no typed input was sent;
   - **Analyse this snapshot**, which runs E2B on request only, never automatically;
   - progress and Cancel;
   - separately labelled **Independent calculations** and **AI interpretation**, with "Advisory • factual validation not performed" and an incompleteness label;
   - the reply's profile, model and backend, with Core engine time and phone wall time;
   - Copy report;
   - test tools (TEST calculator, TEST advisory), with PASS/FAIL against the expected fixture.
8. **Unchanged:** warnings, notifications, forecasts, radar, maps, caches, background updates, widgets, signing and version. The AI never writes to any of them.

## Tests
| ID | Result | Evidence |
|---|---|---|
| W01 | **PASS, emulator, real CoreClient** | Run 51801636209, API 34, no Core installed. Card shown below the assessment, unpaired; dummy code masked then cleared; Connect → "not installed… Weather functions are unaffected"; Now (live data), Radar, Models and Alerts open; no crash; code not in logcat. JVM: `unpairedCardRendersWithoutCore`, `severeScreenStillRendersTheSameWithoutTheAiSection`, `w01NoCoreInstalled…` |
| W02 | Logic PASS (JVM, fake Core); **device test pending** | `w02ReadyIsCheckedBeforeAnythingElse`: PING sent first, READY v1 and engineering maths required, wrong protocol refused, other Core versions marked untested |
| W03 | Logic PASS; device pending | `w03AuthErrorClearsTheCodeAndShowsGuidance` |
| W04 | Logic PASS (offline comparison with the shipped expected JSON); device pending | `shippedFixtureIsValid…`, `w04CalculatorFixture…`, `w04ComparisonIgnoresOrder…` (order and whitespace ignored; values and booleans checked) |
| W05 | PASS (JVM) | `w05BadInputsAreRefusedBeforeSending`: missing, unexpected, duplicate, dew point above temperature, positive CIN, quoted, negative CAPE, null, NaN, over-precise, nested and too-long inputs all refused before sending |
| W06 | Logic PASS; **device and text review pending** | `w06AdvisoryFixture…` (RUN weather/e2b/256 with the fixture; `verified_calculations` checked); `e4bReplyToAnE2bRequestIsFlagged`; `missingE2bIsReportedNotSwappedForE4b` |
| W07 | PASS (JVM) | `provenanceUnitsAndMissingValuesNoZeroFill`, `liveDataIsNotSentAsTypedMeasurements`, `missingSourcesAreNamed`, `buildNeverZeroFills` |
| W08 | SKIPPED: needs the phone with Core | Report records engine reuse, load, generation, total and phone wall time |
| W09 | Logic PASS; device pending | `w09OneRequestAtATime…`, `w09Disconnect…`; rotation handled by the activity-scoped ViewModel |
| W10 | Logic PASS; device pending | `w10TruncationAndLowMemory` (possiblyTruncated → "may be incomplete"; unknown is not treated as complete; low memory cancels the request) |
| W11 | Logic PASS | `w11ResultForAnOlderSnapshotIsMarkedSuperseded`, `snapshotIdFollowsTheDataNotTheClock` |
| W12 | SKIPPED: needs the phone with Core | Live snapshot built (see W07); every model statement must be checked against the inputs by a reviewer |
| W13 | PASS (build and regression) | Android unit and screen suite **156/156** (132 existing + 24 new), run 51801636224; debug build and R8 release build; release-gate self-test passed. The v0.9.4 candidate it is based on passed 35/35 emulator checks. Application ID and signing of the real app unchanged |

"Logic PASS" means a JVM test with a fake Core. **It is not a device test.** No IPC with the real Core, inference or on-device timing has been run here, because Core isn't available in CI. No AI output has been reviewed meteorologically.

## Device test steps (Dennis, S23 Ultra)
1. Install `SEQ-Weather-AI-TEST-…apk`. It sits alongside the real app; nothing to uninstall.
2. In Dennis AI Core: Companion Access → enable → Show pairing code → copy.
3. In SEQ Weather AI TEST: Severe tab → scroll to **Local AI analysis (optional)** → paste the code → Connect. Expect a READY line with Core 0.4.0 and both slots. That is W02.
4. **Test tools → TEST calculator.** Expect PASS. That is W04.
5. **TEST advisory.** Expect PASS on the independent values; review the text. That is W06.
6. **Analyse this snapshot.** Review the reply against the snapshot. That is W12.
7. Then try:
   - Cancel, rotation, switching place mid-run (expect "superseded");
   - rotating the code in Core (expect the pairing to be refused);
   - turning companion access off.
8. Use **Copy report** for each test (no secrets) and pass the reports to ChatGPT.

## Findings for Core (not changed; for a separate decision)
1. **Model fallback can't be turned off.** `CoreClient.run` always sends `fallback=true`. SEQ Weather requests `e2b`, checks that an E2B reply came back and flags any other model. A `fallback` parameter on the helper (client side only, same protocol) would let companions refuse E4B outright.
2. **0–1 km shear.** The typed contract needs 0–1 km bulk shear. SEQ Weather's backend has 10 m–850 hPa, and CAPE/CIN parcel type and CIN sign are not stated by the provider. Options, for later:
   - (a) the SEQ backend computes true 0–1 km shear from model level winds and labels parcel types;
   - (b) Core accepts an optional labelled low-level shear with its depth.
   - Until then, live typed calculation is not used.
3. **Auth errors.** These are recognised from ERROR text containing "AUTH" or "pair", as the handoff describes (`AUTH_REQUIRED`). A distinct error code in a later protocol would be more robust.
4. **File identity.** READY's import flags don't prove which model file is loaded (as the handoff notes).

## Known limitations
- The pairing code is in memory only, so it must be re-entered after the app process ends. Persistent pairing would need Android Keystore encryption, excluded from backups.
- One model per live analysis (E2B); the analysis covers the models' aligned time from `/api/severe` only.
- No streaming text (protocol 1). Progress is from STATUS replies.
- The test APK uses the staging configuration: debuggable, and allows plain unencrypted connections, though the app only uses HTTPS to production. It is not for distribution.
- Publishing a release with this feature waits for the owner's review and for the signing migration (PR #59).
