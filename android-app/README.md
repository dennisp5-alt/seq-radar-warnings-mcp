# DWIE Weather — Native Android

_DWIE Weather · Independent Weather Intelligence. Formerly SEQ Weather Intelligence: the app id (`au.com.seqweather.intelligence`), signing key, icon, colours and data are unchanged, so existing installations update in place. Production forecasts come from the established forecasting system; DWIE (Deep Weather Investigation Engine) investigations are experimental, run separately in shadow mode, and are labelled wherever they appear._

**v0.1.9 (development build)** · Kotlin + Jetpack Compose · Android 16 target / API 36 · min Android 8 / API 26

A premium dark, read-only southeast Queensland weather console with five native tabs and a saved manual location picker. Version 0.1.4 adds numeric chart scales, distinct ensemble-median fallbacks, gaps for missing hourly values, clearer retrieval times and previous-day forecast cache protection:

- **Now** — regional model forecast and a nominated BOM observing station, with easy-read rain, temperatures, gusts, storm uncertainty and warnings.
- **Radar** — interactive animated regional map, initial area selected from the app location where available; Warwick uses the wider Darling Downs radar view. Official BOM fallback.
- **Models** — native, touch-friendly charts for ECMWF/GFS/ICON forecast rainfall, CAPE and environment wind gusts; detailed comparative values.
- **Alerts** — official BOM and Queensland warning entries with timestamps and direct links to official notices; no unverified "all clear".
- **Insights** — Cloudflare D1 model accuracy summaries with insufficient-evidence gating and four-source status health.

## Privacy and security

**Declared app permissions:**

| Permission | Justification |
|---|---|
| `android.permission.INTERNET` | Read HTTPS forecasts, radar, official warning notices |
| `android.permission.ACCESS_NETWORK_STATE` | Flag offline state, label saved data correctly |

No location, notification, background location, SMS, storage, contacts, phone, microphone, camera, Bluetooth or overlay permissions. Select Toowoomba, Brisbane, Mooloolah Valley, Kingaroy or Warwick manually. Each area's weather cache is isolated. Mooloolah Valley uses Sunshine Coast Airport for regional *observations*, not measurements in Mooloolah Valley. GPS is not used. `usesCleartextTraffic=false`; API uses HTTPS; no analytics SDK, advertising SDK, Firebase, access tokens or proprietary paid weather API. Backups disabled; local weather caches are automatically labelled as saved if the source fails. App data is not transmitted except standard requests to the configured weather service and the radar map's data sources. WebView disables file/content access, geolocation, mixed HTTP content and third-party cookies. Main-frame off-domain links are opened externally over HTTPS only.

Future weather notifications are **not implemented**. Adding alerts requires runtime `POST_NOTIFICATIONS` permissions on Android 13+, trustworthy geographic screening, delivery reliability, active source monitoring, and honest disclosure of limitations. Do not ask for this permission before notifications exist.

## Build

### GitHub Actions (recommended)

At the repository root, open **Actions → Android — DWIE Weather (formerly SEQ Weather Intelligence)** and select **Run workflow**. The workflow builds a debug APK with JDK 17, Gradle 8.13, AGP 8.13.2 and Android API 36. Download `SEQ-Weather-Intelligence-v0.1.4-debug.apk` from the repository's GitHub Release tagged `seq-weather-android-v0.1.4` after a successful build. This route avoids the exhausted Actions artifact-storage quota. A fresh build can use a different debug signing key; a new debug build may require uninstalling the old one first.

### Android Studio

Open the `android-app` directory as an Android project. Use JDK 17, Gradle 8.13 and Android SDK Platform 36, sync, and run `:app:assembleDebug`. The built APK is at `app/build/outputs/apk/debug/app-debug.apk`.

The included Gradle wrapper properties are compatible with Gradle 8.13. To avoid committing a binary `gradle-wrapper.jar`, this project uses the setup-gradle GitHub Action or Android Studio's installed Gradle for its automated build. On a machine using only `./gradlew`, first generate the standard Gradle wrapper JAR using a local trusted Gradle installation.

**Debug APK is for personal testing, not a production release.** Before public distribution, implement a versioned release pipeline, permanent signing keystore stored securely, Android 16 UI QA, accessibility/font-scale testing, network and warning failure tests, crash telemetry with opt-in/privacy policy, and a formal Play Store data-safety/privacy review.

## Live service

- Backend: `https://seq-radar-warnings-mcp.dennisp5.workers.dev`
- Weather and warning sources: BOM/Queensland, Open-Meteo, RainViewer
- Regions: Toowoomba, Brisbane, Mooloolah Valley, Kingaroy and Warwick (manual selection; no geolocation permission)
- Map: existing Worker `/map` page

**Warning:** This independent application is NOT the Bureau of Meteorology and cannot replace official BOM warnings or emergency alerts. A green status means a feed responded, not that the local area is safe. CAPE is not a forecast thunderstorm probability. Storm forecasts are guidance, not guarantees.

### Design

Dark storm-console system: ink-navy surfaces, turquoise radar telemetry, restrained amber for caution, high-contrast measured values and a custom high-resolution storm-radar adaptive icon with monochrome layer.

## Multi-location implementation

The location picker is limited to five area identifiers already supported by the Cloudflare forecasting backend. It updates the forecast, observation station, warnings screening, model skill and radar selection. It remembers the last chosen town locally. Warnings remain regional keyword screening, NOT property-specific alerts. Warwick uses the Darling Downs warning group; Mooloolah Valley uses the Sunshine Coast warning group. Provider health remains global/Toowoomba-probe data and is labelled accordingly. No permissions or paid weather providers have been added.

## v0.1.5

- **Installs over the last version.** Builds are signed with one fixed test key (`signing/`), so updates keep your saved location. Coming from v0.1.4 needs one last uninstall, as that build used a throwaway key.
- **Tomorrow from 8 pm.** The easy-read card and storm environment move on to tomorrow's 11 am–8 pm once today's window ends.
- **Next 7 days.** Daily min/max (middle model), model rain range with how many of ECMWF, GFS and ICON give 1 mm or more, and peak gusts, from the new `/api/outlook`.
- **Refreshes on return.** Reopening the app fetches fresh data once the last fetch is over ten minutes old.
- **Warwick warnings** now screen for Southern Downs, Stanthorpe and Killarney.
- Unit tests now cover the forecast-day switch, same-day-only saved forecasts and the outlook summary.

The v0.1.4 code is kept on branch `fallback/v0.1.4`, and its APK stays on the v0.1.4 release.

## v0.1.6

- **At a glance leads with BOM's official forecast:** BOM's wording, chance of rain, rain range and max/min, with the models adding timing and gusts. If BOM is unavailable, the card says it is a model-only estimate.
- **Next 7 days** uses BOM's figures and wording for each day where given; model figures fill gaps, marked with ~.
- A soaking afternoon in all models now reads "Rain likely" rather than "Showers are possible".

## v0.1.7

- A failed outlook or BOM forecast no longer replaces the last good copy; the saved one stays, labelled with its time.
- The outlook says when a model answered only through its ensemble-median fallback.

## v0.1.8

- **Saved copies expire.** A saved BOM forecast lasts 24 hours from fetching, a saved model outlook 12 hours. A BOM forecast issued more than 30 hours ago is refused even when freshly fetched, as it means BOM's feed has stalled.
- **Separate source status.** At a glance and Next 7 days each show a BOM pill (with BOM's issue time) and a models pill, and say plainly when one is working and the other is not.

## v0.1.9 — widgets and background updates

- **Background updates** every 30 minutes (default) or every hour, or off, chosen under **Insights → Background & widgets**. They use WorkManager, so Android may run them a few minutes late, and later overnight. A **Wi-Fi only** switch skips mobile data. Each run fetches observations, BOM's forecast and warnings into the app's own cache.
- **Two home-screen widgets.** *Small*: temperature, rain since 9 am, matched warnings and observation time. *Forecast*: adds BOM's wording, chance of rain and max/min. Both read the same cache as the app, mark observations over 90 minutes old as old, and never show an all-clear.
- **Opt-in warning alerts.** When on, a notification appears if a new BOM warning matches the chosen area at a background check. The first check only records current warnings. It is not a replacement for official alerts.
- **Battery settings button.** On Samsung phones, set the app's battery use to Unrestricted, or background updates may stop.

The v0.1.8 code is kept on branch `fallback/v0.1.8`, and its APK stays on its release.

## Installing v1.0.0 (one-time clean install)

v1.0.0 is signed with the new DWIE Weather production key. Android will not install it over v0.9.2 or earlier, which
used a retired test key, so:

1. Open the GitHub release for v1.0.0 and download the APK. Check its SHA-256 against the release notes.
2. On the phone: Settings → Apps → DWIE Weather (or SEQ Weather Intelligence) → Uninstall.
3. Open the downloaded APK and install it. Allow "install unknown apps" for your browser or Files app if asked.
4. Open the app, choose your place, and allow location and notifications again if you use them.
5. Add the widgets back to the home screen, and set warning alerts and refresh options again.

Saved briefing images stay in Pictures/SEQ Weather. Later releases signed with the same production key install over
v1.0.0 and keep everything.
