# Weather Recon Australia: rebrand for owner review

Prepared 18 Dec 2026 on two isolated branches. Nothing has been merged, deployed or released.

| Branch | Base | What it contains |
| --- | --- | --- |
| `rebrand/weather-recon-australia` | `main` (`0a2655d`) | Production web, website, Android app and readmes |
| `dwie/rebrand-weather-recon` | `dwie/phase7b` (`05c76f6`) | DWIE experimental app, preview and future reports |

## Identity

| Item | Value |
| --- | --- |
| Product | Weather Recon Australia |
| Short name | Weather Recon |
| Abbreviation | WRA |
| Tagline | Independent Weather Intelligence |
| Engine | DWIE — Deep Weather Investigation Engine |
| Attribution | Powered by DWIE (on DWIE outputs only; see the open decisions) |
| Formerly | SEQ Weather Intelligence |

**Symbol:** a radar scope with a cyan sweep and echoes, on midnight navy (#0A1930), with atmospheric-blue rings (#3A86E0) and a cyan sweep (#38D6EA / #7CF4FF). It is recognisable at 24 px. Sources: `android-app/design/weather-recon-icon-*.svg`.

## Changes on `rebrand/weather-recon-australia` (production code, not deployed)

| Area | Files | Change |
| --- | --- | --- |
| Android app name and labels | `res/values/strings.xml`, `AndroidManifest.xml` (widget labels), `Screens.kt` (header), `BackgroundCard.kt`, `BriefingScreen.kt`, `BriefingCard.kt`, `DiagnosticReport.kt` | "Weather Recon" / "Weather Recon Australia" |
| Android icon | `drawable/ic_launcher_foreground.xml` (new vector, replaces the webp), `ic_launcher_background.xml`, `ic_launcher_monochrome.xml`, `mipmap-*/ic_launcher*.webp` | New radar symbol: adaptive, monochrome and legacy. Same resource names, so the manifest is unchanged. |
| Android launch screen | `res/values-v31/styles.xml` (new) | Android 12+ splash in navy with the symbol. The theme name `Theme.SEQWeather` is unchanged. |
| Web pages (Worker) | `dashboard.js`, `map.js`, `accuracy-page.js`, `stormmap-page.js` | Titles and headers, an inline SVG favicon (no new route), `application-name` and `apple-mobile-web-app-title` |
| MCP tool descriptions | `index.js` | Descriptive text only; tool names and the `service` field are unchanged |
| Briefing brand option | `briefing.js` | Label "Weather Recon Australia"; the stored option key `seq` is unchanged |
| Public website (StormDesk Worker) | `stormdesk/src/render.js`, `stormdesk/src/index.js`, `stormdesk/README.md`, `stormdesk/package.json` (description) | Header, logo, favicon, titles, footer ("formerly SEQ Weather Intelligence"), `og:site_name` |
| Release notes (future) | `.github/workflows/android-build.yml` | Workflow and release titles, APK asset filename `Weather-Recon-v…apk`. Release tags (`seq-weather-android-v…`) are unchanged. |
| Documentation | `README.md`, `android-app/README.md`, `docs/CHATGPT_ACCESS.md` | New name, with a "formerly" note |
| Tests | `test/rebrand-wra.test.js` (new) | Identifiers unchanged, names updated, branding-only diff, historical records untouched |

**Unchanged on purpose:**
- the app id `au.com.seqweather.intelligence` and its namespace;
- the test signing key and alias;
- `settings.gradle.kts`;
- `wrangler.jsonc` for both Workers, and the Worker names and addresses;
- D1 databases, migrations and schemas;
- API routes, endpoint paths and the `service` value in the status response;
- the user-agent strings sent to data providers;
- release tags;
- `stormdesk/original` (historical) and test fixtures, which are recorded outputs;
- historical reports and stage reports.

## Results

| Check | Result |
| --- | --- |
| Worker tests | **388/388** (382 existing + 6 rebrand), the same 382 as `main` |
| StormDesk website tests | **16/16** |
| Production Android CI (run 50287702380) | Plain-language forecast tests and debug APK compile passed. Both release-publishing steps were **skipped**, because the branch is neither main, feature/ nor fix/. |
| DWIE branch tests | **580/580**, including 3 new rebrand tests |
| DWIE experimental Android CI (run 50288109865) | Passed |
| Forecast outputs | No change. Every changed code line is a name, label, title, comment, metadata or icon line (enforced by a test). The forecasting, diagnostics, ensembles, tropical, severe, validation, calibration, ledger and approval code is untouched. |
| Existing installations | The same app id and signing key, so it updates in place. Widgets keep their provider classes, so they stay on home screens with new labels. Saved settings keep their keys. |
| Historical archives | Unchanged and accessible: archive, christmas, live, phase and stage reports |

## Name availability (preliminary; NOT legal clearance)

Searched 18 Dec 2026 with public web search.

| Where | Finding | Risk |
| --- | --- | --- |
| Google Play / Apple App Store | **"Recon Weather"** (US): a radar, storm-research and alerts app on [Google Play](https://play.google.com/store/apps/details?id=app.wxeye.android) and the [App Store](https://apps.apple.com/us/app/recon-weather/id6762109547), described as "live radar and weather intelligence". Website [reconwx.org](https://reconwx.org/), X account @reconwx. | **High:** the same words reversed, the same category, overlapping "weather intelligence" wording, active in late 2026 |
| App Store | "Hurricane Recon" (US), describing itself as "ultimate weather intelligence" | Medium |
| Social media | ["TX Weather Recon"](https://www.facebook.com/Txweatherrecon/) Facebook page (about 5,300 likes, US) | Low–medium |
| General use | "Weather recon" is a common descriptive term (military weather reconnaissance squadrons, hurricane hunters) | Weakens distinctiveness and registrability |
| Australian trade marks (IP Australia) | **Not checked.** The register search could not be reached from this session. | Unknown |
| Australian business names (ASIC / ABN Lookup) | **Not checked** for "Weather Recon". The ABN Lookup search could not be run from this session. | Unknown |
| Domains (`weatherrecon.com.au`, `.com`, `.au`) | **Not checked.** No registry or WHOIS access from this session. | Unknown |
| Existing Australian weather services | None found named "Weather Recon" in web results | — |

**Recommended before any public use:**
1. Search the IP Australia trade mark register (classes 9 and 42, and 38 or 45 as relevant) for "WEATHER RECON", "RECON WEATHER" and "RECON".
2. Search ASIC Connect and ABN Lookup for business names.
3. Check `.com.au`, `.au` and `.com` availability.
4. Consider professional advice, given the "Recon Weather" app.

A distinctive full name in store listings ("Weather Recon Australia") and the WRA mark may reduce the confusion risk,
but that is a judgement for you or an adviser.

## Open decisions for the owner

1. **"Powered by DWIE" on production surfaces.**
   - Production forecasts are not produced by DWIE: DWIE is still experimental and in shadow mode.
   - The attribution is therefore applied only to DWIE outputs (the experimental app, preview and DWIE reports).
   - Adding it to the production app or website would describe the forecasts inaccurately until DWIE is promoted.
2. **PWA manifest.**
   - None exists today. Adding one needs a new route on the Worker, which is a new endpoint and needs separate approval.
   - Display names are set through HTML metadata instead.
3. **Photos folder for saved briefing images.**
   - New saves go to `Pictures/Weather Recon`; earlier images stay in `Pictures/SEQ Weather`.
   - Keep the old folder if you prefer.
4. **Release asset filename.** Future APKs would be named `Weather-Recon-v…`; tags are unchanged.
5. **The DWIE experimental app** keeps its launcher name "DWIE Investigate" and its own icon, so it stays clearly separate from production.
6. **Merging and deployment** need your separate approval. That includes the StormDesk website (a separate Worker) and the production Worker pages.
