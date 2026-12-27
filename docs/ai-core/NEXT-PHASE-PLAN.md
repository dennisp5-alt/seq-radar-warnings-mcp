# SEQ Weather × Dennis AI Core: testing capabilities and next-phase plan (27 Dec 2026)

This answers section 11 of the review instructions. It is a plan: nothing has been changed, merged, deployed or released.

The only new work is a small feasibility probe on a review-only branch, `review/host-inference-probe`, which will not be merged. It ran Gemma 4 E2B and E4B on a GitHub runner's CPU against one frozen prompt. It touched no weather APIs, no Worker, no secrets, no DWIE and no production system.

Revision 5 remains the experimental baseline (branch `ai-core/v0.4.0-integration`, commit b95d44c).

---

## 1. Available automated testing capabilities

| Capability | Where | Status |
|---|---|---|
| Android compile, lint, packaging, JVM unit tests (fake Core over a simulated Messenger) | GitHub Actions, free for this public repo | In use: 203 tests |
| Android emulator: x86_64, API 30 and 34, hardware-accelerated, headless | GitHub Actions (`android-emulator-runner`) | In use: W01 install/launch/no-Core check |
| Instrumentation and UI tests on the emulator (Espresso/UI Automator, rotation, lifecycle) | GitHub Actions | Available, not yet written for the AI screens |
| A **test-only mock Core app** on the emulator (same package and service name as Core, scripted replies) for real cross-process tests | GitHub Actions | Proposed; never distributed |
| Worker unit and integration tests (Node) | GitHub Actions | In use: 450 tests on PR #61 |
| An isolated Worker on Cloudflare's runtime (`wrangler dev --local`) with live upstream model data, no Cloudflare account and no production traffic | GitHub Actions (pattern already used by staging-e2e, StormDesk and radar checks) | Available |
| Staging app on the emulator pointed at that isolated Worker (end-to-end) | GitHub Actions (staging-e2e pattern) | Available |
| **Host LLM inference:** Gemma 4 E2B/E4B `.litertlm` through Google's LiteRT-LM on the runner's CPU | GitHub Actions | **Proven today** (section 4) |
| Running the deterministic checker (ClaimCheck) on host-generated replies | GitHub Actions (JVM) | Proposed; small addition |

### What my own workspace can't do

- It can't reach Android SDK hosts, Maven Central or Hugging Face, so builds, emulators and model downloads all run in GitHub Actions.
- It has 2 cores and 7 GB of memory.
- Your computer wasn't connected to this session when I checked, so I couldn't look for ADB.

## 2. Tests I can run without you

All of these run in CI. Results from the mock Core are labelled **SIMULATED** and never count as evidence of what a model can do.

### Android app

- **Build and packaging:** compilation, packaging, unit tests, staging label and app ID checks.
- **Prompt and evidence:** prompt construction, context budgeting, trimming order, evidence attribution, numerical checks, regional versus local evidence, missing observations and model values, observation timing, and comparison-direction errors. Every frozen regression case stays.
- **Core connection, on the emulator with the mock Core:**
  - connect and disconnect, Core missing, Core killed mid-run;
  - wrong protocol, missing or malformed READY;
  - malformed, incomplete and oversized RUN replies, unknown keys;
  - model-load failure, the E2B-not-imported case, ERROR replies;
  - timeouts, cancellation (CANCEL sent, late replies ignored).
- **Lifecycle:** rotation during a run, process death and restore, app in the background during a run.
- **Reports:** report generation, clipboard (including large reports) and share/export.
- **API compatibility:** the app parses current production `/api/severe` and PR #61's `local_evidence`, and copes with the field being absent.

### Worker

- PR #61 unit and integration tests, plus mocked equivalence.
- An isolated live run on workerd, and app-to-Worker end-to-end on the emulator.

### Model behaviour on host CPU

- E2B/E4B × 256/512 × every frozen case × repeats, with exact token counts.
- The checker runs on every reply.
- These are labelled **HOST CPU, not Samsung GPU, not Dennis AI Core**.

## 3. Tests that genuinely need your phone

- **Real inference through Dennis AI Core:** Core's own system prompt, sampler settings, model file, accelerator and output handling. Host runs can only approximate these.
- **Performance:** Adreno GPU speed, cold versus warm load, model reuse.
- **Memory and thermal behaviour** on the S23 Ultra over a long benchmark batch.
- **Pairing with the real Core,** and checking which version identifier it actually reports (see Finding A).
- **Anything Samsung-specific** that the emulator doesn't reproduce.
- **Final verification before any release.**

The plan is **one** phone session for the next milestone: install a benchmark-capable test APK, tap "Run all benchmarks", then export one report.

### ADB on your computer

If your computer is connected to this session through the Claude desktop app, with ADB installed and your phone paired over USB or wireless debugging, I could install test APKs, start the benchmark run and pull the report myself. You would only unlock the phone.

This needs your explicit approval, and I'd confirm each install. Until then I won't assume access to your phone or computer. No paid device farms will be used.

## 4. Host-based AI inference: feasibility probe results

Run 52033811164, branch `review/host-inference-probe`. The log is attached as host-ai-probe-log.txt.

**Setup**
- **Runtime:** LiteRT-LM 0.21.0 (Python), CPU backend.
- **Host:** 4-core Intel Xeon 6975P-C, 16 GB memory.
- **Context:** 2,048 tokens, matching Core's reported context.
- **Prompt:** the exact revision 5 prompt for 336a3fd0, 3,250 characters, sent as a single user message (no Core system prompt).
- **Sampling:** model defaults, seed 1.

**Results**

| Model file (Hugging Face `litert-community`, Apache-2.0) | Size | SHA-256 | Prompt tokens | Output tokens | Prefill | Decode | First token | Wall time |
|---|---|---|---|---|---|---|---|---|
| `gemma-4-E2B-it.litertlm` | 2,481,831,936 | 3bbd6af6…7415 | 1,002 | 235 | ~890 tok/s | ~47 tok/s | 1.2 s | 6 s |
| `gemma-4-E4B-it.litertlm` | 3,486,040,064 | 5fe10535…bd1d | 1,002 | 227 | ~280 tok/s | ~18 tok/s | 3.6 s | 16 s |

**What this shows**
- **Exact numbers are available on the host.** We get exact token counts, whether the output limit was reached, and timings: everything Core 0.4.0 does not report.
- **The prompt is about 1,000 tokens.** That leaves about 1,000 tokens of the 2,048 context; Core's own system prompt size is still unknown.
- **256 versus 512 made no difference here.** Both models stopped naturally at about 230 tokens under the 120-word instruction. The output limit only matters if a reply runs long.
- **A full matrix is cheap.** 10 cases × 4 configurations × 3 repeats is about 120 runs, roughly 30 minutes of free CI time.

**Single-sample observations (no conclusions; one run each)**
- **E2B on the host repeated the phone's pattern:**
  - values listed without interpretation;
  - precipitable water put under Limiting factors;
  - regional ECMWF at Gatton compared with local GFS as "model disagreement";
  - hazards and organisation not stated as conditional.
- **E4B:**
  - interpreted more;
  - put CIN correctly as limiting;
  - stated hazards conditionally ("If storms develop…");
  - named the regional place.
  - It still said "low-level shear" instead of the 10 m–850 hPa term, and called 1280 J/kg "high".

**Caveats**
- **The phone's file may differ.** The repository also has a `-gpu` build (2,386,877,044 bytes, SHA-256 3128b3d7…1396) and device-specific NPU builds. **Please confirm which file you imported into Core** (file name and size is enough). Host results only count for the same file.
- **Differences from the phone** are runtime version, backend (CPU vs GPU), the missing Core system prompt, sampler settings and hardware. Every host result must carry these caveats.
- **Host numbers say nothing about phone speed.**

**This answers the key review question cheaply.** We can test whether E2B and E4B can do the task at all, using frozen evidence, before adding more prompt rules or heuristics.

## 5. Proposed batch benchmark runner

One shared benchmark definition (a versioned JSON) drives both runners: the **host runner** in CI and the **phone runner** in the app. That way host and phone results line up case by case.

### Phone workflow

1. Test tools → **Run all benchmarks**.
2. Pick a preset:
   - **Quick:** 1 repeat per configuration;
   - **Full:** 3 repeats;
   - **Custom.**
3. The app runs everything one at a time. It groups runs by model so E2B and E4B aren't reloaded repeatedly, and the first run after each load is recorded as **cold**.
4. Each result is saved to app storage the moment it finishes (one JSON line), so a crash, process death or reboot loses at most the run in progress. **Resume** picks up from the next run.
5. While it runs:
   - progress and estimated time remaining;
   - **Cancel**, which sends CANCEL to Core and keeps everything finished so far;
   - one run failing or timing out is recorded and the batch continues;
   - an optional cooldown between runs that waits while thermal status is SEVERE or worse.
6. At the end, one consolidated report:
   - a summary table plus every run in full (prompt, reply, checker output);
   - **Copy**, plus **Share/Export file** (Markdown and JSON), because the clipboard is unreliable for very large text.

### Test matrix

| Configuration | | |
|---|---|---|
| E2B / 256 | E2B / 512 | |
| E4B / 256 | E4B / 512 | (E4B skipped with a note if not imported) |

### Proposed cases

Each case is labelled as a **real frozen capture** or a **constructed (hypothetical) test**.

| Requirement | Case | Type |
|---|---|---|
| Aligned local multimodel | Toowoomba aligned (PR #61 capture) | real |
| Conflicting model guidance | New: built from the PR #61 capture with local models disagreeing on CAPE and shear | constructed |
| One local plus regional | 336a3fd0, ce6d2405 | real |
| Zero local models | 7368f5ab | real |
| Missing CAPE or CIN | New: 336a3fd0 with CAPE and CIN removed | constructed |
| Weak vs stronger instability | Stable warning; high CAPE with strong cap | constructed |
| Contrasting shear | Strong deep / weak 10 m–850 hPa; weak deep / strong 10 m–850 hPa | constructed |
| Heavy rain and hail | New: high precipitable water and slow-moving setup; new: low freezing level, steep lapse rates, strong shear | constructed |
| Tempting comparisons | 336a3fd0 (regional values higher in one variable, lower in another) | real |
| Observation much earlier than forecast | W12 ff98c4b6 | real |

### Recorded per run

| Field | Source on the phone | Status with Core 0.4.0 |
|---|---|---|
| App version, AI revision, benchmark set version | app | available |
| Core version | READY reply, plus the installed Core package's versionName and versionCode (Finding A) | to fix |
| Model identity | Core `model` and `profile` | available |
| Model format and quantisation | not reported | **unavailable**; host records file name and SHA-256 |
| Backend and accelerator | Core `backend`, `fallbackUsed` | available |
| Context size | Core `context` | available |
| Input and output tokens | not reported | **unavailable on the phone**; host has exact counts |
| Requested output limit | app (`max`) | available |
| Stop reason | not reported; only `possiblyTruncated` | **unavailable**; the hint is labelled as a hint |
| Cold and warm times | Core `loadMs`, `ttftMs`, `generationMs`, `totalMs`, `reused` | available |
| Memory | Android system available memory before and after each run | partial: Core's own process memory isn't visible to the app |
| Thermal | Android thermal status and headroom, battery temperature | available |
| Full prompt and response, snapshot ID, checker results, errors | app | available |

Anything marked unavailable is reported as **"not reported by Dennis AI Core 0.4.0"** and never estimated.

## 6. Scientific evaluation

- **Rubric:** one manually reviewed rubric per frozen case.
  - Key points a sound interpretation must make, such as "CIN 30 J/kg is modest inhibition; initiation needs a trigger not in the data".
  - Errors that must not appear.
  - What counts as acceptable uncertainty.
  - Each dimension is scored 0–2: numerical accuracy, attribution, local/regional separation, meteorological understanding, initiation versus organisation, hazards, conditional reasoning, uncertainty, instruction following, completeness and hallucination. Consistency and performance are reported per configuration.
- **Who writes it:** I draft it; you and the independent reviewer correct and approve it before any scoring. Passing the checker is reported separately and never as accuracy.
- **Development and hold-out sets:**
  - All cases above are **development cases**: they have been used to tune prompts.
  - A **hold-out set** would be frozen later, for example from aligned PR #61 captures. It would be sealed (hash recorded) and used only for scoring, never for tuning.
  - It involves no storm outcomes, so it doesn't touch the DWIE hold-out or protected dates.
- **Claims:** no claim that one model is better without repeated runs, the rubric and the hold-out. Host and phone results are reported separately.

## 7. Test APK consolidation

### A consistent test signing identity, so updates install without uninstalling

1. You create a **test-only** keystore on your own computer, separate from production. I'd give you the exact `keytool` command; I never see the key or its password.
2. You store it as a secret in a protected GitHub **environment** (for example `ai-test-signing`) that only the test-build workflow on this repo's own branches can use. GitHub doesn't pass environment secrets to pull requests from forks.
3. The test workflow signs with it and sets versionCode from the run number, so each build installs as an update. Android refuses downgrades and changes of signing key.
4. The key is named and documented as test-only, never used for production, and its certificate fingerprint goes in the build record. The compromised old key is never reused. If the test key is ever exposed, it is replaced, not restored.

### Fewer builds

- A test APK only at milestones:
  1. the benchmark runner (next);
  2. after PR #61 is deployed, to re-benchmark with aligned evidence;
  3. pre-release verification.
- Everything in between is verified in CI only.

### Build records

`docs/ai-core/TEST-BUILDS.md` holds one line per test APK:
- revision, commit, workflow run, versionCode;
- APK SHA-256 and signing certificate SHA-256;
- the tests that passed and the CI log link.

Actions, SDK and Gradle versions stay pinned so builds can be reproduced.

## 8. Worker PR #61 readiness

- **Review done:** 450/450 tests; 25/25 mocked equivalence; live check showed 4/4 models at the place for all 5 areas at a common hour. No extra provider requests, about +9 KB per response, no D1 writes. Rollback is documented.
- **Recommended next check before you decide (free, no approval needed):** run PR #61 on Cloudflare's runtime in CI (`wrangler dev --local`) with live upstream data, and point the staging app on the emulator at it. That covers app-to-Worker end-to-end with `local_evidence`, with no Cloudflare account and no production traffic.
- **Cloudflare preview URL (optional):** a hosted preview of the PR branch on Cloudflare would need you to enable preview builds for non-production branches in the Workers Builds dashboard. I can't do that, and it isn't required.
- **Deployment:** unchanged. Only when you name PR #61, followed by the 48-hour monitoring plan (latency, payload, 429s against the 26 Dec baseline of 23, model coverage, provider errors) and the rollback criteria. After that, the benchmark is repeated with aligned local evidence.

## 9. Proposed deterministic interpretation layer (design only)

> **Superseded (27 Dec 2026).** This new layer is withdrawn. The deterministic science already exists in DWIE (`dwie/phase7b`) and the candidate engines; see [DWIE-SCIENCE-STATUS.md](DWIE-SCIENCE-STATUS.md). Any AI integration reuses that work.

**Goal:** the science is computed and tested; the AI only puts findings into words.

```
WeatherSnapshot (normalised values, units, model, place, time, local/regional)
  → Ingredient assessors      CAPE/instability · CIN · moisture (dew point, PW) · lapse rates
                              · deep-layer shear · 10 m–850 hPa shear · freezing level
  → Agreement analyser        spread across local models, disagreement, local vs regional contrast
  → Initiation assessor       CIN versus CAPE; trigger "not in the data"; terrain context as text only
  → Conditional organisation  shear → "if storms form, organisation is …" (app classes only)
  → Hazard ingredients        rain: PW, moisture; hail: CAPE, freezing level, lapse rates, shear (descriptive)
  → Uncertainty               missing evidence, conflicts, lead time, observation timing
  → FindingSet (versioned JSON: finding, basis values with provenance, caveats, completeness)
  → AI prompt: findings plus a compact evidence table; the AI writes the five sections
  → Checker: every claim must map to a finding or a transmitted value
```

**Rules**
- Uses only the app's **existing approved classes** (CAPE, deep-layer shear and the other classes already in `/api/severe`), labelled as app classes.
- Where no class exists (10 m–850 hPa shear, freezing level), findings are descriptive: value, model spread, missing. No new thresholds, probabilities or hazard classes without scientific justification, testing and your approval.
- It runs in the app's AI path only, as advisory text. It does not feed warnings, classifications, DWIE scoring or the P1 validation.

**Benefits**
- Shorter prompts.
- E2B no longer has to derive the science from raw numbers.
- Every statement traces back to a deterministic finding.

**Testing**
- Unit tests per assessor.
- The benchmark run with and without findings, on the same cases and rubric.

## 10. Findings to fix in the next batch

**A. Missing Core version.**
- The app reads the version from a READY key named `coreVersion`. The contract supplied with Core 0.4.0 defines no READY keys, and the 336a3fd0 report showed "Core ?". So Core 0.4.0 evidently sends no such key, or uses another name.
- Fix, with no Core change:
  - list every READY key and its value in the diagnostic report;
  - read the installed Core package's versionName and versionCode through PackageManager (the app already declares package visibility for `com.dennis.aicore`);
  - also record Core's signing-certificate fingerprint.
- This can be tested in CI with the mock Core. If Core should report its version in READY, that is a documented suggestion for a future Core version, not a change now.

**B. Regional attribution.**
- Today an unnamed regional value without regional wording is a REGIONAL_AS_LOCAL conflict. Proposed split:
  - **explicitly false** (a regional value stated as at the selected place or as a local model): conflict;
  - **place omitted but unambiguous** (the model has no local value, or the sentence or section is already about regional evidence): note;
  - **omitted and genuinely ambiguous:** a review item, not a conflict.

## 11. Limitations, costs and approvals

**Costs**
- GitHub Actions standard runners are free for this public repo.
- Hugging Face model downloads are free (Apache-2.0).
- An isolated Worker in CI makes only a few upstream calls from runner IPs. It doesn't touch the production Worker's provider budget or the DWIE limits.
- No paid services.

**Limitations**
- Emulators are not a Samsung phone, and host CPU is not the Adreno GPU.
- Core's system prompt and sampler settings are unknown, so host runs approximate Core.
- Core 0.4.0 reports no token counts, stop reason or quantisation.
- The rubric needs human meteorological judgement.
- Small samples can't support claims that one model is better.

**Approvals needed from you**

| Item | Needed for |
|---|---|
| Confirm the E2B/E4B model files imported into Core (name and size) | Host results to match the phone |
| Go-ahead for the next implementation batch: mock-Core emulator tests, host benchmark workflow, benchmark runner, Findings A and B, PR #61 isolated end-to-end | Starting the work (CI only; no APK until the runner is done) |
| Create the test-only signing key and protected environment (optional) | Update-installable test APKs |
| Connect your computer with ADB and phone access (optional) | Fewer manual installs |
| Review the scientific rubric | Scoring |
| Name PR #61 for deployment | Production Worker change |
| Design approval before any interpretation-layer code | Section 9 |
