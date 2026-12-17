# Pressure-level profiles in target-date investigations (prof-1, PROPOSAL, inactive)

Status: prepared 17 Dec 2026. Nothing has been fetched, reserved or scheduled. The code is `dwie/profileplan.js`
(inactive) and the tests are in `test/dwie-phase7b-plans.test.js`.

## Why

Christmas v1 to v4 have no model profiles. So these remain "not available — incomplete implementation" in report15-3:
- moisture depth;
- CIN;
- elevated instability;
- wind shear;
- the inland-lift element of the offshore-linkage test.

Two existing validated methods work on profiles, but no target investigation supplies them: blml-1 (mixed-layer parcel)
and mdepth-1 (moisture depth).

## Design

- **A separate task part, `prof`,** sits beside `det`, `ens1` and `ens2`.
  - The frozen deterministic manifest (`DET_VARS`, 15 variables, 24 weighted) is **unchanged**.
  - The frozen investigation builder is **unchanged**.
  - Profiles are stored as their own raw file in the version's source manifest, with checksums.
- **Same places, fetch dates and native steps** as the target. The request adds `surface_pressure`, so terrain masking
  uses the provider's value rather than an estimate (lesson W3 from the smoke test).
- **Support is verified.** The 14 Dec live profile check (`docs/dwie/live/profiles-202612140735.json`) returned every
  pressure-level variable at 10 levels for IFS, GFS, AIFS and AIGFS. The only gaps were at the surface:
  - AIFS: no CAPE;
  - AIGFS: no 2 m dew point, RH or CAPE.
- **Diagnostics:** existing validated methods only (blml-1, mdepth-1, terrain-day-1). They are shown per model, with
  AI models beside their parents and never counted as independent.
- **Joint diagnostics (M5, joint-1):** evaluated per native step, so co-occurrence is shown, never implied.

## Options and exact cost (project weight function; Christmas target, 2 places)

| Option | Models | Levels × variables | Per run | Per day | Per 31 days | Fits one hour |
| --- | --- | --- | --- | --- | --- | --- |
| PR-A minimal | IFS, GFS | 6 × 5 (+3 surface) | 13.2 | 13.2 | 409 | Yes |
| **PR-B standard (recommended)** | IFS, GFS, AIFS, AIGFS | 10 × 6 (+3 surface) | 50.4 | 50.4 | 1,562 | Yes |
| PR-C twice daily | as PR-B | as PR-B, 00 and 12 UTC cycles | 50.4 | 100.8 | 3,125 | Yes |

For a single place, the cost halves: PR-A 6.6, PR-B 25.2, PR-C 50.4 a day.

**Combined with the P1 options** (all within the unchanged limits of 1,500 a day, 300 per rolling hour and the
8,000 hard stop):

| Combination | Per day | With a Christmas checkpoint (522) |
| --- | --- | --- |
| Standard P1 (230) + PR-B | 280.4 | 572.4 |
| Expanded P1 (546) + PR-B | 596.4 | 1,118.4 |

Each run reserves its exact cost plus 1 % plus 1, for example 52 for PR-B.

**Ensemble profiles are not proposed.** One ensemble's profiles (IFS ENS, 51 members) would cost more than 300 per
request.

## What it would enable, and what it would not

| Enables (per model, labelled unvalidated) | Still not available |
| --- | --- |
| Moisture depth (mdepth-1) | Gridded convergence and moisture-flux convergence (gridded pilot not approved) |
| Mixed-layer CAPE/CIN (blml-1) | Observed soundings (IGRA2 not approved) |
| Elevated instability | Vertical-motion interpretation (sign unverified) |
| 0–6 km and 0–1 km shear | |
| Inversions | |
| Same-time CAPE, moisture and shear (joint-1) | |

## Approval and evaluation path

1. Owner approval of one option (PR-B recommended).
2. Add the `prof` task part to `tools/dwie/live.mjs`, gated and reserved like the other target tasks. Tests first.
3. For any evaluative use in P1: a registered protocol amendment before the first collection. Profiles would be
   evidence for the narrative and diagnostics, not a new scored endpoint.
4. No retrospective use on hold-out dates.
