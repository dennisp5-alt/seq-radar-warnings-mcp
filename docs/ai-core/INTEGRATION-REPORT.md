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

---

# Revision 3 (26 Dec 2026): corrective fixes after the Toowoomba run (ce6d2405)

Requested by Dennis on 26 Dec at 09:30. App: branch `ai-core/v0.4.0-integration`, draft PR #60, commits 33f19c0 to 97b1802. Worker: separate draft PR #61. Dennis AI Core 0.4.0 is unchanged.

## What changed
1. **Observation comparison.** A direct observation-to-model comparison is requested only when the observation is within 3 h of a local model's valid time. 3 h is a configurable starting value (`OBS_MATCH_HOURS`, or `obsMatchHours` per build), not proof of equivalence. The station must also be within 25 km of the place when its location is known; it comes from `station_location`.
   - Otherwise the prompt says, for example, "CURRENT conditions only: the observation is 41 h before the local forecast valid time …".
   - The rule given is "Treat the observation as current conditions only; never use it to judge a forecast. You may describe how conditions are forecast to change."
   - The checker flags a judgement such as "the forecast is too moist" (`OBSERVATION_MISUSED`, conflict). A plain contrast is only a note (`OBSERVATION_FORECAST_CONTRAST`).
2. **Geographical model selection.**
   - Local models are only models whose values are for the place itself. Those come from the Worker's `local_evidence` when it exists (PR #61, not deployed); until then, from `evidence[]` entries whose point is the place.
   - With one local model, one model is sent, and the prompt says there is no local multi-model comparison.
   - Models at other places go into a separately labelled "REGIONAL SUPPORTING EVIDENCE (other places; NOT values for <place> and NOT local model agreement)" section. Each keeps its distance, grid, elevation and valid time.
   - Every regional model stays in the app's evidence section. Only those that fit go into the prompt (nearest first), dropped before any local model.
   - Toowoomba: GFS (Toowoomba) is local; ECMWF (Ipswich, 79 km away, 39 m against 598 m) is regional.
   - W12: ECMWF (Mooloolah Valley) is local; GFS (Caboolture, 40 km) is regional.
3. **Prompt.**
   - "Interpret what the values mean for storms; do not just list or repeat them. Quote only numbers that support a point …"
   - Sections: Supporting factors, Limiting factors, Conditional organisation, Conditional hazards, Uncertainty. The Uncertainty section must cover missing information and conflicting guidance.
   - "Treat each indicator (e.g. freezing level) as one factor, never a decisive threshold."
   - Layer definitions are given once. Each value keeps its short layer label, units and method.
   - At most 120 words. The prompt is capped at 3,600 characters, about 1,000 tokens.
4. **Output checks**, in four separately reported groups plus content rules:
   - **Numbers and labels:** as in revision 2.
   - **Evidence attribution:** `REGIONAL_AS_LOCAL` (a regional value given without its place), `CONSENSUS_CLAIM` ("models agree" with fewer than two local models), `MISATTRIBUTED`, `OBSERVATION_MISUSED`.
   - **Interpretation completeness:**
     - missing sections;
     - sections without interpretation;
     - an Uncertainty section without missing information or conflicting guidance;
     - observation not compared (only when a comparison was requested; the word "Measured" alone no longer counts);
     - length.
   - **Reasoning quality (heuristic, not scientific validation):**
     - `LIST_ONLY`: mostly repeats numbers. Fewer than two statements say what the values mean, or most numeric statements only restate them;
     - `NO_CONDITIONAL`: no if / could / may / unless;
     - `WORDING` against the app's classes;
     - freezing-level wording is a note only ("one indicator among several").
5. **Dennis AI Core:** not modified. `UNKNOWN_NO_STATS` and the cautious completeness label stay. The Toowoomba report confirmed that Core 0.4.0's reply has no token count, stop reason or context status.
6. **Worker:** PR #61 (below).
7. **256/512 output option:** in the test tools, for snapshot and scenario runs. The report shows `RUN weather / e2b / 512`.

## Future requirement for Dennis AI Core (documented only)
The RESULT reply should carry:
- the input (prompt) token count;
- the output token count;
- the generation stop reason (end of text, token limit, cancelled, error);
- context-limit status (whether the prompt and output fitted in the context, and whether anything was cut).

With these, the app could replace `UNKNOWN_NO_STATS` with a confirmed state.

## Worker PR #61 (draft, not deployed)
- **What it adds:** `local_evidence` in `/api/severe`, holding every model at the requested place (the area's centre point) at one common valid hour:
  - the hour in the key period with output from the most models, ties to the strongest mean support;
  - per model: run, grid and elevation, valid time and the usual `aligned` fields;
  - `aligned: null` and a note when a model has no output at that hour, never filled.
- **Not changed:** `evidence[]` (each model's own maximum-support hour and point); classes, thresholds and weights.
- **Tests:** 450/450, 3 unit tests and 1 integration test new. Worker CI run 51864899215 passed.
- **Deploy:** merging deploys production. **Waiting for Dennis's explicit approval.**
- When deployed, the app picks it up automatically (`localSource = local_evidence`). That is covered by the unit test `localEvidenceFromTheWorkerIsPreferredWhenPresent`.

## Tests run
- **Android unit tests:** 184/184 pass (run 51867007362; the first attempt hit a Maven Central rate limit and was re-run). 52 of them are local-AI tests.
  - **Toowoomba ce6d2405 replay** (identical frozen GFS/ECMWF evidence and observation; ICON and UKMO values were not in the report, so they are omitted):
    - one local model (GFS), Ipswich regional;
    - the observation, 41 h before the valid time, is current context only.
    - The actual Toowoomba reply gives "Needs review": `REGIONAL_AS_LOCAL` for 21.8 °C, 24 kt, 1040 J/kg and 4795 m (all ECMWF at Ipswich); `LIST_ONLY` (0 of 9 statements interpret); `NO_CONDITIONAL`; two sections not interpreted; two headings missing.
    - All 10 numbers match their labels.
  - **W12 ff98c4b6 replay:**
    - ECMWF is local; GFS at Caboolture is regional; the observation, 36 h before, is context only.
    - The W12 reply gives 7 conflicts: two shear mislabels, "significant", "both models" (consensus), and three regional values given as local.
  - **Single local model:** Toowoomba and W12.
  - **Several aligned local models:** ff98c4b6 with all four models gives ECMWF + ICON, both at Mooloolah Valley 20:00. GFS and UKMO are regional, kept in the evidence; there was no room in the prompt.
  - **Different valid times:** two local models 3 h apart; stated in the prompt and the summary.
  - **Unsuitable fallback:** Ipswich for Toowoomba is regional only. With Ipswich alone, no local model is sent and "none of the models has values for Toowoomba itself" is stated.
  - **Observation matching the valid time:** 1 h apart at the same place, so a comparison is requested. "Measured dew point 16.0 °C." alone gives `OBSERVATION_NOT_COMPARED`; a real comparison passes. With a tolerance of 0.5 h, or a station 66 km away, no comparison is requested.
  - **Observation well before the valid time:** "shows the GFS forecast is too moist" gives `OBSERVATION_MISUSED`. A contrast is a note only.
  - **Reply that only repeats numbers:** the Toowoomba reply gives `LIST_ONLY`.
  - **Reply with real conditional interpretation:** an interpreted Toowoomba reply verifies 8 of 8 numbers with no conflicts or notes. The same holds for an interpreted W12 reply (6 of 6).
  - **Earlier cases:** strong deep / weak low shear, weak deep / strong low, high CAPE with a strong cap, stable with a warning, invented parameters, completeness states, typed rejection for every scenario.
- **AI TEST build** (run 51867007403): W01 emulator check PASSED (14/14).
  - APK `SEQ-Weather-AI-TEST-v0.9.4-staging-NOT-A-RELEASE.apk`, artifact 17880421683, 18,987,821 bytes.
  - SHA-256 152401bf07df59ac8305707c8dfe115f6264a3a966e3291210bbde7a03c44646.
  - New debug certificate d741f769156dda078d3f79f645c81558c7d3a0d413cfd0f264c0b47bc7074384. Uninstall the previous "SEQ Weather AI TEST" first.
- **Not run (needs the S23 Ultra with Core):**
  - on-device replies to the new prompt;
  - the 256 vs 512 comparison on the same evidence (the option and scenarios are ready).

## Remaining limitations
- **Local means the same named point.** A model is local only if its evidence point is the place. Until PR #61 is deployed, local values are each model's own most supportive hour at the place, so local models can differ in time; this is stated.
- **Regional models can drop out of the prompt.** Two full local models plus regional lines can exceed the cap. Regional lines go first; they stay in the evidence.
- **Prompt size.** About 1,000 tokens at most. With a 512-token reply, the margin inside Core's 2048-token context depends on Core's own system prompt, which isn't reported.
- **Station checks.** Station representativeness uses distance only. Elevation isn't in the observation feed.
- **Heuristics.** Reasoning and interpretation checks are keyword and structure heuristics. They can miss poor reasoning or flag good phrasing; they are not scientific validation.
- **Completeness.** Core 0.4.0 has no token statistics, so completeness stays "may be incomplete" unless Core changes.
- **Release.** Nothing is merged, deployed or published. The release work stays paused for the signing keys.

---

# Revision 4 (26 Dec 2026): attribution, evidence support, regional-only mode, comparisons

Requested by Dennis on 26 Dec at 10:16. App: branch `ai-core/v0.4.0-integration` (draft PR #60), commits 8e7789d to 0caa175. Worker: PR #61, reviewed separately in `Worker-PR61-pre-deployment-review.md`. Dennis AI Core 0.4.0 is unchanged, and `UNKNOWN_NO_STATS` stays.

## Changes
**A. Attribution.**
- Models are identified by model id with whole-word aliases:
  - ECMWF: "ecmwf ifs", "ecmwf", "ifs";
  - GFS: "noaa gfs", "gfs";
  - ICON: "dwd icon global", "dwd icon", "icon global", "icon";
  - UKMO: "uk met office global", "uk met office", "met office", "ukmo", "uk met".
- Models without an entry are recognised by their full label only.
- "gfs" never matches GEFS, AIGFS or AIGEFS, and a bare "NOAA" is not GFS.
- A model named next to an ensemble word (ensemble, EPS, GEFS, member, control, mean, spread) is not the deterministic model.
- How a number is attributed: a model and/or place anywhere inside the brackets right after the number, or else named earlier in the same clause (clauses split at `;`, while, whereas, but) with no other number in between.
- Each number is checked against that model, at that place, for that measurement.
- A confident mismatch is `MISATTRIBUTED` (conflict). Two models named, or a model not in the data, gives `ATTRIBUTION_AMBIGUOUS` (note).

**B. Reasoning review notes** (heuristics, never conflicts or validated conclusions):
- `SHEAR_INITIATION`: shear said to inhibit or prevent development. Initiation and organisation/longevity are kept distinct.
- `LOW_SHEAR_ORGANISATION`: organisation tied to low-level shear alone ("weak … may allow organisation", "will organise").
- `STORM_MODE_FROM_SHEAR`: storm type inferred from shear without any other ingredient in the clause.
- No numeric thresholds were added for these.
- New interpretation vocabulary: suggest*, indicat*, sufficient, buoyan*. Matching words is not taken as proof of meaningful reasoning.

**C. Regional-only mode.**
- With no local model, the card, the evidence section and the report all show "Regional context only — no model values for <place>.".
- The prompt says regional values describe their own places, never a forecast for the place or model agreement.
- Checks: `LOCAL_FORECAST_CLAIM` (for example "Toowoomba will see storms"), `REGIONAL_AS_LOCAL` (a regional value applied to the place) and `CONSENSUS_CLAIM`.
- Regional investigation stays available: up to 4 regional points when there is no local model, as many as fit.

**D. Evidence actually transmitted.** The checker now separates four things:
- the app's complete dataset (evidence section);
- what was transmitted to the AI (a new "Transmitted to the AI (its DATA block)" block, per model);
- omitted parameters;
- the AI's claims.

Numbers are checked only against transmitted values. A value found only in the complete data is `NOT_TRANSMITTED` (conflict). Level words (high, low, strong, weak …) and trend words (increasing, rising, falling …) need transmitted evidence:
- `UNSUPPORTED_CHARACTERISATION`: no value for that parameter was sent.
- `UNSUPPORTED_TREND`: one valid time per model gives no trend. The one supported trend is the current observation followed by a local forecast of the same quantity.

These are reported under a new group, "Support in the evidence sent to the AI".

**E. Evidence selection.**
- One compact line per model, in a fixed order: CAPE, CIN, 2 m temperature, 2 m dew point, precipitable water, deep-layer shear (0–6 km), low-level shear (approx.), freezing level, 700–500 hPa lapse rate.
- Each line also carries run, valid time, lead, point, grid, elevation and distance.
- Regional lines now carry all nine ingredients, not four.
- Definitions and limitations are stated once: CAPE parcel not stated, CIN sign as supplied, precipitable water is not rainfall, shear layers, approximation, not 0–1 km, heights above ground, elevation = the provider's terrain height.
- Missing values are named, never estimated.
- Aligned local models share one "point, valid time" line.
- Priority when space is short: regional lines are dropped first, then local models, never values.
- **Budget finding:**
  - Prompts are 3,067–3,547 characters (about 900–1,000 tokens at about 3.5 characters per token; 3,600-character cap).
  - That fits all nine ingredients for 2 models (3 when aligned at one place and time), not 4.
  - Core's context is 2048 tokens and its own system prompt size is not reported, so a 512-token reply leaves an unknown margin.
  - More models would need a terser table format, which risks the label confusion we are guarding against, or a larger Core context, which would be a Core change.

**G. Controlled comparisons.**
- Test tools have an E2B/E4B choice and a 256/512 choice.
- "Compare runs" sends the same frozen snapshot through E2B/256, E2B/512 and E4B/512 (if E4B is imported), one request at a time.
- "Copy comparison report" then gives: model, output allowance, wall time, load and generation time, reuse, characters, words, completeness, every check group, the findings, each reply verbatim, and the identical prompt.

## Frozen evidence packages (TEST scenarios in the app)
1. **Toowoomba snapshot 7368f5ab:** regional only, the exact 10:09 data, sent with the revision 4 prompt. The unit tests also replay the exact revision 3 transmission (2 regional lines; CAPE, shears and dew point only).
2. **Toowoomba overnight ce6d2405:** GFS local, Ipswich regional.
3. **W12 Mooloolah Valley ff98c4b6.**
4. **Aligned local Toowoomba:** real Worker PR #61 output captured before deployment (26 Dec 00:25 UTC). All four models at Toowoomba, Mon 09:00; 3 fit in the prompt.

Plus the hypothetical scenarios from revisions 2 and 3.

## Tests run
- **Android unit tests:** 194/194 (run 51871902469), 62 of them local-AI.
- **7368f5ab regression** (exact reply, exact transmitted evidence):
  - no `MISATTRIBUTED` (the revision 3 false positives are gone);
  - all 5 numbers verified with model and place;
  - `UNSUPPORTED_CHARACTERISATION` for "High freezing level" (no freezing level was sent; the complete data had 4580–4766 m);
  - review notes `SHEAR_INITIATION` and `LOW_SHEAR_ORGANISATION`;
  - Supporting factors now count as interpreted.
- **Attribution:**
  - a bracketed wrong model is a conflict;
  - two models named for a value neither has is an ambiguity note;
  - GEFS, AIGFS, bare NOAA and "ECMWF ensemble mean" are not treated as GFS or ECMWF;
  - "NOAA GFS" is.
- **Evidence:** a value only in the complete data gives `NOT_TRANSMITTED`. "CAPE is increasing" gives `UNSUPPORTED_TREND`. "Forecast to rise from 14.6 °C now to 20.0 °C" (observation + local GFS) is supported.
- **Reasoning notes:**
  - shear "will suppress initiation" gives a note; CIN inhibiting initiation does not;
  - "weak low-level shear will allow storms to organise" gives a note; "little support for rotation" does not;
  - "54 kt means supercells" gives a note; with CAPE in the clause it does not.
- **Regional-only:** "Toowoomba will see storms" gives `LOCAL_FORECAST_CLAIM`. "Toowoomba has CAPE of 1160 J/kg" gives `REGIONAL_AS_LOCAL`. "The models agree" gives `CONSENSUS_CLAIM`. A correctly placed regional statement passes.
- **Comparison:** E2B/256, E2B/512 and E4B/512 sent in order with identical evidence; the report contains all three and the banner.
- **Budgets:** every scenario prompt is within the cap; per-scenario sizes are in the CI log.
- **Earlier regressions** (revisions 2 and 3) still pass.
- **AI TEST build** (run 51871902458): W01 emulator check PASSED 14/14 on re-run. The first attempt's UI dumps returned nothing (an emulator problem, with no crash and no app change between attempts).
  - APK artifact 17882524326, 19,020,589 bytes.
  - SHA-256 44b1b2ee9c8cb742a91d395b9abc5ef6b5614b98acc72f12c9ee55be492d6616.
  - New debug certificate 56c89893af386f5fff88717baad9402b2c711e11e76aa2e88edf268f7d885d3c. Uninstall the previous "SEQ Weather AI TEST" first.
- **Not run (needs the S23 Ultra with Core):** the on-device comparisons (E2B/256, E2B/512, E4B/512) on the four frozen packages.

## Remaining limitations
- **Heuristics.** Reasoning and interpretation checks are keyword and clause heuristics. A one-sentence reply always counts as "mostly repeats values". Vocabulary is not proof of reasoning.
- **Attribution.** Only names in brackets or earlier in the same clause are used. "Respectively" lists are not attributed. Models without an alias entry are recognised by their full label only.
- **Trends.** A trend counts as supported only for dew point and temperature (current observation plus a local forecast). The app supplies one valid time per model.
- **Elevation.** The feed's elevation is the provider's terrain height at the sampled point, not model orography. The place's own elevation is not in the data when there is no local model.
- **Prompt budget.** It limits how many models carry all nine ingredients (see E).
- **Until PR #61 is deployed:** live snapshots often have no local model (as at 10:09). The aligned package is a pre-deployment capture.
- **Completeness.** Core 0.4.0 reports no token counts, so completeness stays `UNKNOWN_NO_STATS`.

---

# Revision 5 (27 Dec 2026): comparisons, descriptors, roles, regional naming, shear terminology

Requested by Dennis on 27 Dec at 09:42, after the 336a3fd0 run. App: branch `ai-core/v0.4.0-integration` (draft PR #60), commits f4cb38e to b95d44c (final). Dennis AI Core 0.4.0 is unchanged, and `UNKNOWN_NO_STATS` stays. No release; no class, threshold or weight changes; DWIE P1 untouched. Every report header now reads "AI revision 5", and the test app's name is "SEQ Weather AI TEST r5".

## Changes
**1. Comparative validation.** Phrases such as "higher CAPE", "weaker deep-layer shear than GFS at Toowoomba" or "dew point lower than the 20.1 °C forecast" are checked only against the values transmitted to the AI.
- What is compared:
  - the parameter just before the comparative ("CAPE is higher") or listed after it ("higher CAPE (1950 J/kg) and shear (21 kt)");
  - the subject: the numbers attached to it, or else the model or place named before the comparative;
  - the reference: whatever follows "than" (a number or a named model or place); with no "than" and a regional subject, the local model(s).
- Matching is by model, place, variable and unit, with conversion (km/h to kt, km to m) and rounding tolerance.
- Outcomes:
  - **direction clearly false** (beyond tolerance, same valid time): `COMPARISON_FALSE`, a REVIEW conflict;
  - **valid times differ:** `COMPARISON_AMBIGUOUS` (note);
  - **equal within rounding:** `COMPARISON_WITHIN_ROUNDING` (note);
  - **no clear reference, or mixed values:** `COMPARISON_AMBIGUOUS` (note);
  - **deep-layer vs 10 m–850 hPa shear:** `SHEAR_LAYERS_COMPARED` (note); never compared as one quantity.
- Phrases like "less likely" are not treated as comparisons of a parameter.

**2. Descriptors after values.** "…27 kt, which is significant", "of 27 kt is strong" and "(27 kt) that is weak" are now caught.
- Every wording check is now a heuristic note, compared with the app's own classes (CAPE, deep-layer shear, precipitable water, lapse rate). CIN now uses the app's own capping class from the feed (`cin_strong_cap_jkg`). The note says these are not universal meteorological boundaries.
- The 10 m–850 hPa wording bands I had added (10 and 20 kt) were removed: the app has no class for that measure.
- Freezing level stays an "indicator" note.
- Comparatives are not treated as level words.

**3. Role notes** (heuristic, by section):
- `CIN_AS_SUPPORT`: CIN under Supporting factors, unless the sentence calls it weak, low, small, little, decreasing, eroding and so on. The note keeps the CIN sign and parcel-definition caveat.
- `SHEAR_AS_LIMIT`: shear under Limiting factors without saying it limits organisation, longevity or structure.
- `SECTION_NOT_CONDITIONAL`: the Conditional organisation or hazards section has no if / could / may.
- These sit alongside the existing `SHEAR_INITIATION`, `LOW_SHEAR_ORGANISATION` and `STORM_MODE_FROM_SHEAR` notes. Weak shear limiting organisation is not flagged.

**4. Regional attribution.**
- A regional value given only generically ("elsewhere", "regional") without its place gives `REGIONAL_PLACE_NOT_NAMED`, an attribution-completeness note.
- A regional value given as if it applied to the selected place stays a `REGIONAL_AS_LOCAL` conflict.
- So does a regional value with no place and no regional wording.

**5. Shear terminology.** The measure is now "10 m–850 hPa bulk vector shear — variable height above ground", shown as `10 m–850 hPa SHEAR` in the prompt.
- Definitions: "bulk vector shear from 10 m to the 850 hPa level, variable height above ground, never true 0-1 km shear".
- When the provider's method note gives the depth from geopotential heights (for example "over 1.4 km above ground"), the prompt adds "(layer about 1.4 km deep)".
- It is never labelled 0–1 km. The checker recognises "10 m–850 hPa (bulk) (vector) shear".

**6. Prompt.** It keeps the five sections and the advisory rules, and adds:
- "Keep initiation (whether storms start) separate from organisation (how they behave if they form); state organisation and hazards as conditional on storms forming."
- "Explain what the strongest ingredients mean; mention precipitable water and lapse rates when relevant."
- "Say whether evidence is missing or unfavourable; they differ."
- "name the place each time" for regional values.

It still does not require every number. Prompts are 3,252–3,532 characters (about 930–1,010 tokens). That leaves room for 2 local models, or 1 local plus 1 regional, with all nine ingredients.

**7. Preserved evidence.**
- The original replies for W12 ff98c4b6, Toowoomba ce6d2405, 7368f5ab and 336a3fd0 are test fixtures.
- The four original prompts, exactly as transmitted, are now fixtures too.
- A test confirms that every value the replays treat as transmitted appears in the original prompt (20, 20, 11 and 20 values).

## Tests run
- **Android unit tests** (run 52028865476, final commit b95d44c): 203/203, 71 of them local-AI. The final commit stops comparatives such as "stronger" from counting as level words.
- **336a3fd0 regression** (exact reply, exact evidence): "Needs review: 1 conflict".
  - `COMPARISON_FALSE`: the reply says ECMWF at Gatton has higher deep-layer shear (21 kt) than GFS at Toowoomba (27 kt); the transmitted values show the opposite. Higher CAPE (1950 vs 1280) passes.
  - Notes: `WORDING` ("significant" for 27 kt, below the app's elevated class); `CIN_AS_SUPPORT`; `SHEAR_AS_LIMIT`; `REGIONAL_PLACE_NOT_NAMED` ("elsewhere"); `SHEAR_LAYER_NOT_NAMED`; `NO_CONDITIONAL`; `SECTION_NOT_INTERPRETED`; `SECTION_NOT_CONDITIONAL`.
  - All 9 numbers verified.
- **Comparisons:**
  - a correct "higher CAPE but weaker deep-layer shear than GFS at Toowoomba" passes;
  - 40 km/h vs 27 kt converts correctly;
  - "GFS stronger 10 m–850 hPa shear than ECMWF" (2 vs 8 kt) gives `COMPARISON_FALSE`;
  - deep-layer vs 10 m–850 hPa shear gives `SHEAR_LAYERS_COMPARED` (note only);
  - "ECMWF shows higher CAPE" with no reference gives `COMPARISON_AMBIGUOUS` (note);
  - UKMO 20 kt vs GFS 21 kt gives `COMPARISON_WITHIN_ROUNDING` (note);
  - "less likely" is not a comparison;
  - "current dew point 19.1 °C lower than the 20.1 °C forecast" passes.
- **Descriptors:** "27 kt, which is significant" gives a `WORDING` note, not a conflict; "which is moderate" gives nothing.
- **Roles:**
  - CAPE and CIN listed as support gives `CIN_AS_SUPPORT`; "CIN is weak, little inhibition" gives nothing;
  - "modest shear may limit organisation and longevity" gives no note; "shear limits storms" gives `SHEAR_AS_LIMIT`.
- **Regional:** "elsewhere" gives `REGIONAL_PLACE_NOT_NAMED` (note); "Toowoomba has CAPE of 1950 J/kg" gives `REGIONAL_AS_LOCAL` (conflict); "ECMWF at Gatton … 30 km away" passes.
- **Interpretation:** a conditional, interpreted 336a3fd0 reply verifies 8 of 8 numbers with no conflicts and no notes.
- **Terminology:** prompts use `10 m–850 hPa SHEAR`, never "LOW-LEVEL SHEAR" or 0–1 km values. A provider depth note produces "(layer about 0.9 km deep)".
- **Earlier work:** all earlier frozen snapshots and regressions (revisions 2–4) pass.
- **AI TEST build** (run 52028865464, commit b95d44c): W01 emulator check PASSED (14/14).
  - APK `SEQ-Weather-AI-TEST-v0.9.4-staging-NOT-A-RELEASE.apk` (launcher name "SEQ Weather AI TEST r5"), artifact 17942978276, 19,036,977 bytes.
  - SHA-256 9c31e0b84c12080e44d9dc3ab9576a5bbc51a1093bde92be4d95aed741044a33.
  - New debug certificate 9cd6b8e17d5b434919e0ff20743e3d792b5afd687103ad51407e3c2c2374a792. Uninstall the previous test app first.

## Controlled E2B/E4B tests (prepared, need the S23 Ultra)
Test tools → choose a scenario → "Compare runs on this scenario". That runs E2B/256, E2B/512 and E4B/512 (if E4B is imported) on identical frozen input. "Copy comparison report" gives timing, every check group, findings and each reply.

Packages:
- 336a3fd0 (Toowoomba, GFS local);
- 7368f5ab (regional only);
- ce6d2405 (Toowoomba overnight);
- ff98c4b6 (W12 Mooloolah Valley);
- aligned Toowoomba (Worker PR #61 capture).

## Worker PR #61: deployment checklist and monitoring (no deployment without Dennis's approval)
The pre-deployment review (WORKER-PR61-REVIEW.md) confirmed:
- backward compatibility;
- the common-hour rule;
- missing-data behaviour;
- no extra provider requests;
- unchanged classes;
- rollback readiness.

If Dennis approves, the plan is a separate controlled deployment:
1. merge PR #61 alone, and confirm the Workers Build deploys;
2. check `/api/severe` for the five areas: `local_evidence` present, the centre point, the common hour, models with output;
3. monitor for 48 hours:
   - latency (response time per area);
   - payload size (expected about +9 KB);
   - HTTP 429 and errors by tag, from `/api/usage` against the days before. 23 HTTP 429s were already logged on 26 Dec, before any change;
   - model coverage (`models_with_output` and models down);
   - provider errors;
4. roll back if latency, 429s or errors rise materially, or the evidence is wrong (dashboard → Deployments → roll back, or revert the merge).

## Remaining limitations
- **Heuristics.** Comparison scope, role and interpretation checks are clause and keyword heuristics. Unusual grammar falls to "ambiguous" notes, and some errors will still be missed. None of these checks is scientific validation.
- **Comparisons need values or names.** A comparison is checked only when its subject and reference resolve to transmitted values. Vague comparisons are not checked.
- **Prompt budget.** It allows only 2 models with all nine ingredients. Core's own system prompt size, and so the 512-token margin, is unknown.
- **Until PR #61 is deployed:** live snapshots often have only one local model, or none.
- **Completeness.** Core 0.4.0 reports no token counts or stop reason, so completeness stays `UNKNOWN_NO_STATS`.
