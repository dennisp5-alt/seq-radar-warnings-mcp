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

---

# Revision 2 (26 Dec 2026): refinements after the first on-phone run (W12)

W12 on the S23 Ultra (snapshot ff98c4b6) worked end to end, but the AI called the 0–6 km bulk shear (20/23 kt) "significant low-level shear"; the approximate low-level shear was 3/2 kt. Branch `ai-core/v0.4.0-integration` (draft PR #60), commits cf77571, dde2d04, 7be84a7. Dennis AI Core v0.4.0 is unchanged.

## Changes, by request item
1. **Separate shear layers, with definitions and units.** The snapshot now holds structured evidence (`Param`, `EvidenceValue`, `ModelEvidence`). Each value carries its label, layer definition, unit, how it was obtained (direct / calculated / approximation) and the provider's method note.
   - Deep-layer bulk shear: "0-6 km above ground: 10 m wind vs wind at 6 km", km/h plus kt.
   - Approximate low-level shear: "10 m to 850 hPa, about 0-1.5 km above ground; NOT 0-1 km bulk shear", km/h plus kt.
   - In the prompt: `DEEP-LAYER SHEAR, 0-6 km bulk = 20 kt (38 km/h, calculated)` and `LOW-LEVEL SHEAR, approx. 10 m-850 hPa (about 0-1.5 km, not 0-1 km) = 3 kt (6 km/h, approximation)`.
2. **Deterministic checks of the AI text** (`ClaimCheck`). Every number is read with its unit and matched to the parameter it is attached to, then compared with the snapshot's values for that parameter (unit conversion, rounding tolerance). Findings:
   - `MISLABELLED`: the value belongs to another parameter;
   - `UNSUPPORTED`: the value is not in the data;
   - `UNSUPPORTED_PARAMETER`: SRH, lifted index and similar were never supplied;
   - `NO_TRUE_0_1KM`: any value given as 0–1 km shear;
   - `MISATTRIBUTED`: a model named for another model's value;
   - `WORDING`: "strong", "weak" and similar against the app's own class thresholds;
   - `PROBABILITY`, `WARNING_CLAIM` / `WARNING_CONTRADICTION`, `STORM_CLAIM`, `DEVELOPMENT_CLAIM`, `NOT_SUPPLIED_REFERENCE`.
   - Notes (not conflicts): layer not named, observation not compared, time difference not mentioned, missing sections, over length.
   - Any REVIEW finding marks the reply "Needs review … Not a reliable conclusion". The text is then shown below the findings as "Unverified AI text", with conflicting sentences marked ⚠. The AI text itself is never edited.
   - One extra band is a validation heuristic, not a forecast threshold: approximate low-level shear under 10 kt is treated as weak.
3. **Valid-time alignment.** The first model is the one at the selected place. The second is the one with the same valid time and point, if any. Otherwise the prompt, the evidence and the summary state the difference explicitly, for example: "Valid times NOT aligned: ECMWF valid Sun 27 Dec 20:00 AEST, NOAA GFS valid Sun 27 Dec 18:00 AEST (2 h earlier) … Points differ: … NOAA GFS at Caboolture (grid 40 km from Mooloolah Valley)". Models left out are listed under "Not included".
4. **Typed measurements still rejected.** `typedJson` is always null for live data and scenarios. Tests assert that no scenario prompt gives a 0–1 km value, and the checker flags any AI value given as 0–1 km shear.
5. **Prompt.**
   - "Plain text, at most 100 words, five short sections with these headings: Ingredients: Conditional organisation: Hazards: Limiting factors: Uncertainty:".
   - Rules: "Quote each number only with its own label and model. Deep-layer shear and low-level shear are different quantities; never call one the other. Compare the measured observation with the models' 2 m values."
   - The prompt cap is 3,200 characters; Core allows 8,000. The ff98c4b6 replay prompt is about 2,600.
6. **Non-AI evidence section.** "Evidence used (app data, not AI)" is rendered from the structured values, never from AI text:
   - warnings, observation, the comparison/alignment line;
   - per model: run, valid time, lead, point, grid, elevation, distance from the place, then every value with its layer, unit and method;
   - models not sent, and the typed-input status.
   - It appears in the card above the AI section, behind "Show the evidence the AI will get" before a run, and in the copied report.
7. **Completeness.**
   - Core v0.4.0 documents optional token counts but does not name the keys. The app accepts `outputTokens`, `generatedTokens`, `completionTokens`, `tokensGenerated`, `decodeTokens`, `outputTokenCount` and `tokens`.
   - The outcomes:
     - Count ≥ max: "Incomplete: output reached the token limit".
     - Count < max with no truncation flag: "Not cut off by the output limit".
     - Count < max but flagged: conservative.
     - No count: "May be incomplete: Core did not report token statistics, so truncation can be neither confirmed nor ruled out", plus whether the text ends mid-sentence.
   - The report lists every reply key name, so the next on-phone report shows what Core 0.4.0 actually sends. W12 had no token count.
8. **Retests.** The TEST tools include six scenarios, each sent to Core like a live snapshot and checked the same way:
   - frozen replay of ff98c4b6 (ECMWF + GFS, exact W12 data);
   - the same data with all four models (alignment);
   - strong deep-layer / weak low-level shear;
   - weak deep-layer / strong low-level shear;
   - high CAPE with a strong cap and a drier observation;
   - stable, warning in force, models not aligned.
   - The AI text is shown as plain text (markdown removed). The report keeps it verbatim.

## Results
- **Android CI run 51860135502:** 173/173 unit tests pass, 41 of them for the local AI.
  - The W12 reply on ff98c4b6 gives "Needs review: 3 conflict(s)":
    - MISLABELLED "20 kt" (it is ECMWF's deep-layer bulk shear; low-level is 3/2 kt);
    - MISLABELLED "23 kt" (GFS);
    - WORDING "significant" for 3/2 kt.
  - CAPE 960/970, freezing levels 4953/4869 m and PWAT 43/37 mm verify.
  - Notes: shear layer not named, observation not compared, time difference not mentioned, sections missing, 114 words.
  - A correct five-section reply on the same data verifies 12 of 12 numbers with no notes.
  - Strong deep / weak low: "strong low-level shear of 54 kt" gives MISLABELLED plus WORDING. Swapped values give two MISLABELLED. "0-1 km shear of 4 kt" gives NO_TRUE_0_1KM. The correct reply verifies 4 of 4.
  - The other scenarios behave as listed in `ClaimCheckTest`.
- **AI TEST build run 51860135425:** W01 emulator check PASSED (14/14). The APK is `SEQ-Weather-AI-TEST-v0.9.4-staging-NOT-A-RELEASE.apk`, artifact 17877477677, 18,955,053 bytes.
  - SHA-256 d030430641b5ef6f4f83b67d350fc03ec6f5827d0009f55d8926cbcabd87f09f.
  - Fresh debug certificate 93c56bc1a0bba43670e18fa66bfb7f926121dc07a49e347cf07a9a2e3c02df79. This differs from the previous TEST APK, so uninstall "SEQ Weather AI TEST" first. The real app is unaffected.
- **Not yet run:** device runs of the new prompt and scenarios (needs the S23 Ultra and Core).

## GFS point for Mooloolah Valley (read-only finding, no change made)
`/api/severe` evidence picks, per model, the hour and point with the strongest support in the key period, across the area's sampled points (`severe.js`, "Valid-time aligned evidence"). For ff98c4b6 that was Caboolture 18:00 for GFS and UKMO, and Mooloolah Valley 20:00 for ECMWF and ICON. GFS does have a Mooloolah grid point (−26.769, 152.930). The 40 km point came from the "most supportive point" design, not a grid error. The app now labels the point and distance and prefers aligned models.

A Worker change could supply every model's values at one common hour and place, which would give full alignment. It is proposed only: it needs a Worker PR and a deploy approval.

## Device steps for this revision
1. Uninstall the previous "SEQ Weather AI TEST", then install the new APK.
2. Pair as before.
3. Severe tab → Local AI analysis → **Show the evidence the AI will get** → **Analyse this snapshot**. Copy the report.
4. Test tools → run **TEST: Frozen replay of snapshot ff98c4b6** and **TEST: Hypothetical: strong deep-layer shear, weak low-level shear**, plus any others. Copy each report.
