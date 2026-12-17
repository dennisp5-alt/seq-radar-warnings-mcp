# DWIE Investigate 0.3.0-experimental: Samsung Galaxy S23 Ultra acceptance checklist

| Build | Value |
| --- | --- |
| Commit | `21f9e66` |
| APK SHA-256 | `b7770db1d2ba58b29322a9b449e3a34c3add752448eedcf50f4af85e0f0a44e0` |
| Signing certificate | SHA-256 `80bf464ec350be7324cdd1c272d2b90391e7777103b21b4880e77da0f5132b4e` (CI debug key, APK Signature Scheme v2) |
| File | Delivered privately in chat as `DWIE-Investigate-0.3.0-experimental.apk` |

Record each check as **Pass**, **Fail**, or **N/A** with a screenshot. A **Fail** on any item marked **(M)** blocks
acceptance.

## A. Installation and identity

1. **(M)** Uninstall DWIE 0.2.x first, because the signing key differs. Install the 0.3.0 APK. The production SEQ Weather app stays installed and untouched.
2. **(M)** The launcher shows "DWIE Investigate" with the new icon: navy, cyan swirl, radar sweep, amber dot. It is distinct from the production icon.
3. The icon is recognisable at the smallest home-screen grid size and in the app drawer.
4. With themed icons on (Settings > Wallpaper and style > Themed icons, if available), the monochrome icon shows correctly.
5. **(M)** Cold start shows the navy splash with the icon, then the app. There is no white flash.
6. **(M)** The header shows "DWIE Investigate" and an EXPERIMENTAL chip. Sources & usage shows version 0.3.0-experimental, commit `21f9e66`, and the app id ending `.investigate.experimental`.

## B. Navigation and header

7. **(M)** The bottom bar shows five destinations: Overview, Investigate, Regional, Tropical and Reports. Each opens its first sub-tab.
8. **(M)** Every earlier screen is reachable:

   | Destination | Sub-tabs |
   | --- | --- |
   | Overview | Summary, Confidence, Accuracy |
   | Investigate | Atmosphere, Soundings, Models, Ensembles, Evolution |
   | Regional | Map, Observations |
   | Tropical | Scenarios, Evolution |
   | Reports | Full report, External forecasts, Independent vs BOM, Sources & usage, New investigation |

9. The target date ("Fri 25 Dec 2026") is prominent, with the lead time beside it.
10. The place picker switches between Mooloolah Valley and Toowoomba, and every tab updates.
11. The version picker lists v1–v4 with AEST issue times, and every tab updates, including Tropical.
12. **(M)** The official BOM warnings card appears at the top of every screen, separate from DWIE content.
13. Rotate the phone, then use the back gesture: state is kept and nothing crashes.

## C. Content and corrections

14. **(M)** Labels appear: Stored and Unvalidated on scientific screens; Synthetic (pink) on soundings, observations and the screenshot demo; Unavailable where data is missing. Live never appears.
15. **(M)** Overview > Summary for Toowoomba v4 reads "9.7–41.2 % across individual ensembles; 17.8–32.4 % by family summary", with the frozen wording below it.
16. **(M)** Reports > Full report shows parts 1–15, then Appendix A (evolution) and Appendix B (corrections). The footer reads "report15-2".
17. Copy full investigation pastes the whole report into another app. Export opens the Android share sheet.
18. Ensembles shows each P10–P90 line with "central 80 % of this ensemble's members".

## D. Regional and tropical

19. **(M)** Regional > Map shows the coastline (including K'gari and Moreton Island), latitude labels from 14°S to 30°S, longitude labels from 148°E to 160°E, and readable names. No labels overlap.
20. The SEQ detail map shows Toowoomba and Mooloolah Valley with the synthetic stations as dashed pink squares labelled "(synthetic)".
21. The offshore table shows minimum MSLP in hPa per named model, with the time window (v4) or "window not recorded" (v1–v3).
22. Tropical > Scenarios uses readable sea names. Tropical > Evolution charts each model's offshore minimum across v1–v4, with gaps where a model is absent.

## E. Data sources, offline use and robustness

23. **(M)** In aeroplane mode, relaunch: bundled records load with "Bundled · offline".
24. Choose "Local server · USB" with no server running: a clear message with the `adb reverse` instruction appears. There is no silent fallback.
25. Optional: with a computer, run `node tools/dwie/preview-server.mjs` and `adb reverse tcp:8790 tcp:8790`; the USB source loads.
26. Reports > New investigation: enter a place, latitude, longitude and date, then tap Check draft. Problems or notes appear, and Share draft works. Nothing runs, and the screen says so.
27. Missing values show "–", never 0.

## F. Performance and display

28. First load takes under about 2 seconds. Scrolling the full report and the maps is smooth.
29. Dark theme is readable outdoors at normal brightness. Chart labels are legible at the default and largest font sizes.
30. **(M)** No crash during 10 minutes of normal use across all five destinations.
