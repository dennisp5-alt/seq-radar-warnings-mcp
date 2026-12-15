# Phase 4B — boundary-layer mixed-layer parcel and SB dew-point envelope (exploratory)

Method **blml-1** (`dwie/parcelx.js`, SHA-256 `4b4e866b80a4b08528ab3780e276a2468385d2e9368bc88530519783fc862ec1`), frozen 15 Dec 2026 11:30 UTC, before any Phase 7 use. The validated library (`candidate/parcel.js`, `v2/profile.js`, `v3/initiation.js`) is unchanged; a test proves the wrapper's fixed 100 hPa layer reproduces the library's mixed-layer parcel exactly (CAPE, CIN, LCL).

Data: dwie-p2-v1 afternoon profiles (1 pm and 4 pm AEST), ECMWF IFS and GFS archives, 7 stations, **development period only** (`dwie/periods.js`): 1,806 profiles; 196 excluded-day and 686 hold-out rows were refused, not read for results.

| Comparison (J/kg) | Median | 10th pct | 90th pct |
| --- | --- | --- | --- |
| BL-depth mixed layer − fixed 100 hPa | 0 | −242 | +32 |
| Fixed 50 − fixed 100 hPa | +8 | 0 | +274 |
| BL-depth mixed layer − SB | −117 | −1,005 | 0 |
| Entraining − 100 hPa mixed layer | +15 | −741 | +85 |
| SB, Td −1 °C | −158 | −524 | 0 |
| SB, Td +1 °C | +298 | 0 | +576 |
| SB, Td −2 °C (development-only experiment) | −210 | −991 | 0 |

- **Reproduction of Phase 3:** with 11 Dec now excluded, Td −1 °C crosses 500 J/kg in 202 of 1,806 cases (11 %) and Td −2 °C in 400 (22 %), matching Phase 3 (206 and 409 of 1,862). The finding stands; it remains exploratory, not a correction coefficient.
- **Diagnosed boundary-layer depth** (θv parcel method): median 1,494 m (158 hPa), 10th–90th 663–2,193 m. 188 profiles (10 %) had no reliable depth (153 shallow, 35 implausibly deep) and are reported unavailable.
- **BL-depth parcel vs fixed 100 hPa:** usually close; when the diagnosed layer is deep, mixing drier air lowers CAPE by up to ~240 J/kg (10th pct). This separates boundary-layer-depth uncertainty from surface-moisture uncertainty (the envelope).
- **GFS mixes deeper than IFS** in these diagnoses: median depth at Toowoomba 1,915 m (GFS) vs 1,389 m (IFS), Gatton 1,897 vs 1,557 m, Dalby 2,048 vs 1,719 m; coastal Brisbane is similar (979 vs 944 m). This is consistent with the Phase 3 hypothesis that GFS's daytime dry bias comes from over-deep mixing, but it compares two models with each other, not with observations; causation is unproven.
- No model BLH was available in these archives (IFS does not supply it through Open-Meteo either); the model-BLH parcel path is implemented and tested on synthetic profiles only.

Presentation rule (implemented in `parcelDiagnostics`): mixed-layer CAPE leads when valid, shown with nominal SB CAPE and its Td ±1 °C envelope, MU CAPE, CIN, LCL, LFC, EL, 850–500 and 700–500 hPa lapse rates, boundary-layer depth, moisture depth and entraining CAPE, with the caution that instability is not initiation. The preferred production parcel is not changed.
