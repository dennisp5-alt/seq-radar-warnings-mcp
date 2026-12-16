# DWIE validation protocol (pre-registered)

Committed 14 Dec 2026 (AEST), before any outcome from the hold-out period has been examined. The commit that adds this file is the registration timestamp. Changes after this point go in a dated amendment section below and never rewrite the original text.

## 1. Data sets

| Set | Days (AEST) | Status | Use |
| --- | --- | --- | --- |
| Exploratory | 15 Nov – 10 Dec 2026 (26 days) | Already examined in Phases 0–2 | Hypothesis generation only. Nothing measured on it counts as validation |
| Hold-out 1 | 11 Dec 2026 onwards | **Sealed.** Model data is archived (11–14 Dec so far); outcomes have not been examined | Prospective testing of the hypotheses below, in Phase 7 |

The archive is versioned: the 127 original runs (`val_*`, Phase 0), night supplements (`valn_*`, Phase 1) and forward runs are listed with checksums in `docs/synoptic/validation/` and `docs/dwie/archive/SHA256SUMS.txt`. Any later re-extraction records the extractor commit.

## 2. Candidate hypotheses (all from the exploratory set; none validated)

- **H1.** Among high-instability days, storm days have stronger regional convergence over the Downs than days without storms.
- **H2.** Among high-instability days, very dry air at 500 hPa (RH below 20%) goes with failed initiation.
- **H3.** Entraining CAPE separates storm days from failures better than undiluted MLCAPE.
- **H4.** Stronger 700 hPa ascent over the Downs goes with storm days.
- **H5.** Stronger moisture-flux convergence goes with storm days.
- **H6.** Convective inhibition does NOT explain failures (storm days had more CIN in the exploratory set).
- **H7.** GFS's daytime 2 m dew point on the Downs is at least 1.5 °C too dry on average (terrain-adjusted and raw both reported).
- **H8.** The noon (18 UTC) ECMWF update is not more accurate than the 7 am (12 UTC) run for afternoon surface dew point.
- **H9.** Storms continuing after midnight occur with elevated instability (MUCAPE from a parcel above a stable surface layer) and a strengthening 850 hPa jet.
- **H10.** In the Southern Hemisphere, the Bunkers left-moving supercell vector agrees with observed storm motion on organised storm days better than the right-moving vector.

## 3. Definitions (fixed now)

- **High-instability day:** ECMWF 7 am issuance (12 UTC run, day before) mixed-layer CAPE at least 1,000 J/kg at Toowoomba at 13:00 or 16:00 AEST.
- **Diagnostics:** the MetPy-validated parcel code at the registration commit (`tools/synoptic/parcels.mjs`, `candidate/v2/profile.js`). Phase 2's `dwie/diagnostics.js` wraps that same code; where the two ever differ, these written definitions govern. Parcel definitions: surface-based (lowest model level above ground with a surface dew point), mixed layer (lowest 100 hPa above ground), most unstable (highest equivalent potential temperature in the lowest 300 hPa above ground). Entraining CAPE uses the existing entrainment rate. Shear is 0–6 km above ground. Lapse rate is 700–500 hPa. RH at 850, 700 and 500 hPa.
- **Regions** (latitude, longitude):
  - Downs: 26.8–28.3 °S, 151.0–152.3 °E.
  - Lockyer–Ipswich: 27.3–27.9 °S, 152.2–152.9 °E.
  - Brisbane: 27.2–27.7 °S, 152.8–153.2 °E.
  - Sunshine Coast: 26.4–26.9 °S, 152.8–153.2 °E.
- **Time windows:** peak heating 13:00 and 16:00 AEST; evening 19:00 and 22:00; night 01:00 and 04:00 on D+1. An event that starts before midnight and continues after it belongs to the day it started: it is counted once, never on both days.
- **Thresholds for categorical scoring** (frozen; never re-optimised on the hold-out): those listed in `dwie/investigation.js` at the registration commit. Exploratory continuous diagnostics are scored with AUC, so they need no threshold.

## 4. Event classification

Outcome evidence, strongest first:

1. BOM station measurements: rain rate, gusts, temperature drop with pressure rise.
2. Eyewitness or media reports, each with its stated confidence.
3. Radar and lightning, only if an archived source becomes available (none at registration).

| Class | Rule |
| --- | --- |
| Local storm | A station signature in the target area (gust at least 60 km/h with a rain burst or a sudden temperature drop, or at least 10 mm in an hour with a pressure jump), OR a medium- or high-confidence report of thunder, hail or a damaging wind in the area |
| Displaced | No local signature or report, but a signature or report in another listed region the same day |
| Failed initiation | No signature or report anywhere in the regions, and a report of towering cumulus or a cumulus field over the target area |
| Quiet | No signature, report or towering-cumulus report, AND every target-area station reporting at least 90% of the half-hours in the window |
| Uncertain | Anything else, including any day where a station is missing in the window |

**Never evidence.** An official warning is never outcome evidence: warnings are forecasts. The absence of a report is not evidence of quiet weather, and neither is an unavailable station.

## 5. Missing data

- Nothing is imputed.
- A missing station is excluded from that window and makes the day "uncertain" unless the other stations meet the quiet-day coverage rule.
- A missing model step makes the diagnostics that need it "unavailable", and the day is scored without that diagnostic, not with a filled value.
- Interpolated (non-native) model times are not scored as model output.

## 6. Feature ablation

The baseline is the production severe engine's same-day storm-development level, read after the fact through the verification evidence query.

1. Add one hypothesis group at a time: lift (H1, H4, H5), mid-level dryness (H2), entrainment (H3), inhibition (H6).
2. Score each addition on the hold-out with AUC, plus hit rate, false-alarm ratio and CSI at the frozen thresholds.
3. Then remove one group at a time from the full set.

A group is credited only if adding it improves AUC by at least 0.05 and does not raise the false-alarm ratio, with a bootstrap (by day) 90% interval that excludes no improvement.

## 7. Metrics and sample size

- **Measures:** AUC with 2,000 bootstrap resamples by day; hit rate, false-alarm ratio and CSI; mean bias and MAE for continuous variables, by stratum.
- **Minimum sample:** no skill claim is made with fewer than 10 events and 10 non-events in the hold-out. Below that, results are described, not scored.
- **Interval:** every statistic carries its interval.

## 8. Leakage controls

- **Data cut-off:** features use only runs published before the issuance cut-off. Publication time is the measured `Last-Modified` time, or the documented delay when that is unavailable.
- **Observations:** none from after the issuance enters a feature. Observation-adjusted profiles use only observations at or before the issuance time.
- **Thresholds:** no threshold is chosen or changed after looking at hold-out outcomes.
- **Times:** forecast issuance, model initialisation, publication, retrieval and observation times are stored separately, never merged.

## 9. What validation does not mean

A diagnostic validated against MetPy is a correct calculation, not a skilful forecast. Skill is claimed only from the hold-out, under the rules above.

## Amendments

### Amendment 1 (14 Dec 2026, about 4:30 pm AEST)

Made before any hold-out outcome was analysed. One accidental exposure is recorded below.

1. **Signature thresholds, previously unquantified.** All are judged within the same clock hour at one station:
    - a rain burst is at least 2 mm in the hour;
    - a sudden temperature drop is at least 3 °C between consecutive readings at most 35 minutes apart;
    - a pressure jump is a rise of at least 1.0 hPa between such readings.

   Hourly rain comes from the running 9 am total, excluding the 9 am reset hour.
2. **Heavy rain without a signature.** At least 10 mm in an hour at a target-area station, without a pressure jump, makes the day "uncertain", not "quiet". It is heavy rain whose convective nature is unconfirmed.
3. **Leakage incident.** A query used to reclassify exploratory days ran one day too far (to 12 Dec 00:00 AEST). It returned one hold-out record: a Brisbane Airport gust in the first hour of 11 Dec AEST, continuing a 10 Dec event. To keep the hold-out clean, **11 Dec is removed from hold-out 1, which now starts 12 Dec 2026**. 11 Dec is reported with the exploratory days, marked as exposed.
4. **Live observation checks** (Phase 2) summarised only freshness, coverage and QC counts for the 72 hours before 14 Dec. No weather values were inspected.

### Amendment 2 (17 Dec 2026) — pointer only

Phase 7A drafted `docs/dwie/phase7/PROTOCOL-SUPPLEMENT-1.md` (proposed additions, marked [P]; hashes in `docs/dwie/phase7/FREEZE.json`). It changes nothing above. It takes effect only on owner approval, before any hold-out outcome is examined. No hold-out outcome had been examined when it was written.
