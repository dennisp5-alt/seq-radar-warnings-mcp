# Gridded smoke test: completion report

The one-use smoke test ran once, on 17 Dec 2026 at 19:39 AEST. It was authorised by the owner, Dennis Perren, at
19:33 AEST the same day.

**Result:** the gridded request and the DWIE processing chain work end to end. They are technically sound and
physically plausible for this sample.

- No defect was found in the data or the calculations.
- Seven weaknesses were identified (section 5). None of them blocks a pilot, but four should be fixed before one.
- Vertical velocity remains uninterpreted.

## 1. Execution and accounting

| Item | Value |
| --- | --- |
| Authorisation | `docs/dwie/phase7b/smoke-authorisation.json`: single use, expires 14:00 UTC, scope frozen. Now **closed**. |
| Standing switches | All off throughout; `gridded_pilot` was never enabled |
| Request | ECMWF IFS 0.25°; 1 day; 36 points (6 × 6, 0.5°, 26–28.5°S, 151–153.5°E); 29 variables. Manifest SHA-256 `2dc816ba…df280`, checked against the authorisation before reserving. |
| Pre-run checks | Ledger head `7c8e695` (unchanged since 16 Dec); no halt; 0 used today; 0 in the rolling hour; no open reservations; no earlier smoke-test use |
| Ledger reservation | 110 weighted, gridded pool; commit `80c810c` on `dwie-ledger` |
| Requests sent | 1 (plus 2 unweighted model-metadata reads) |
| Actual consumption | **104.4 weighted.** Settled in commit `3c26695`. |
| Production priority | Guard started OK: production usage read, no HTTP 429 rise, no cooldown |
| Hourly limit | 104.4 of 300 used in the rolling hour |
| Daily standard allowance | 0 of 1,500 used on 17 Dec AEST |
| Combined hard stop | 8,000; unaffected |
| After the run | Authorisation closed. The `GRIDDED_DAILY_WEIGHTED` constant was never changed and remains **0**: the 110 limit applied to that one reservation only. Any further gridded reservation is refused. |
| Run | GitHub Actions run 50022811525 (dispatched by hand once) |
| Raw response | `docs/dwie/live/gridded_smoke-raw-202612170939.json.gz`, SHA-256 `60e15372…7f154`, unmodified |
| Run record | `docs/dwie/live/gridded_smoke-202612170939.json` |
| Analysis | `docs/dwie/phase7b/smoke/analysis.json`, from `tools/dwie/smoke-analysis.mjs`. It works offline, re-verifies the raw checksum and sends nothing. |
| Model run | IFS 00 UTC 17 Dec, available 08:02 UTC; the run did not change during the fetch |

**Scope kept:**
- These are forecast fields only. No observation was read.
- Nothing was scored or compared with outcomes.
- No candidate, threshold or weight was changed.
- The fields describe 17 Dec, inside the protected hold-out period. They are kept for technical verification only and
  must not be used in any evaluation, tuning or development dataset.

## 2. Geographic sampling, time and completeness

- **Sampling:**
  - All 36 locations were returned, as 36 distinct model cells, in confirmed row-major order (north to south, west to east).
  - Every 0.5° request point lies exactly on the 0.25° IFS grid, so the offset is 0 km. Each value is a single grid
    point, not an area mean.
  - Model orography runs from 0 to 843 m (mean 268 m). It is smoothed, so the Toowoomba escarpment is not resolved.
- **Time:** 8 steps, every 3 hours, from 00 to 21 UTC on 17 Dec. This matches the 15 Dec audit. Leads are 0–21 h:
  step 0 is the run's analysis time.
- **Completeness:**
  - 26 of 29 variables were returned. The 3 missing ones are exactly those the audit found unsupported for IFS:
    convective inhibition, lifted index and boundary-layer height.
  - No returned field contains a null value (36 × 8 values each).
  - Missing variables stay missing and are never filled from another model.

## 3. Units and physical plausibility

- **Units:** every unit served matches the manifest: hPa, J/kg, °C, km/h, °, %, m, m/s and kg/m².
- **Ranges:**

  | Field | Range |
  | --- | --- |
  | MSLP | 1011.5–1018.4 hPa |
  | 2 m temperature | 18.3–34.3 °C |
  | 2 m dew point | 15.2–23.5 °C |
  | 500 hPa height | 5856–5893 m |
  | 500 hPa temperature | −9.1 to −4.9 °C |
  | Total column water vapour | 25.4–46.3 kg/m² |
  | CAPE | 0–2820 J/kg |

  All of these are inside physical bounds.
- **Relative humidity:** the 500 hPa relative humidity reaches **101 %** in 4 cell-steps (see weakness W1).
- **Internal consistency:**
  - Dew point never exceeds temperature.
  - Temperature falls from 850 to 700 to 500 hPa in all 288 cell-steps.
  - Hydrostatic check: the model's 500 hPa height minus the height integrated from MSLP and layer temperatures is
    +22.9 m on average (range +4 to +41 m). That is consistent with a dry integration that ignores the virtual
    temperature correction. Dimensions and units are therefore consistent.

## 4. Terrain masking and spatial diagnostics

- **925 hPa terrain masking:**
  - The highest cell (843 m) is below ground at 925 hPa in 7 of 8 steps. Its surface pressure falls as daytime
    heating lowers MSLP, to as low as 925.1 hPa.
  - Near-surface flags appear in 0–1 cells per step.
  - Masked values are removed before any 925 hPa derivative. The 925 hPa divergence is then missing in 0–1 cells
    per step, as designed.
- **Pressure and temperature gradients:** MSLP gradient 0–4.9 hPa per 100 km; 850 hPa temperature gradient up to
  3.8 K per 100 km. These are synoptic-scale magnitudes and finite everywhere.
- **Wind convergence:** divergence up to 9.8 × 10⁻⁵ s⁻¹ at 10 m, 6.7 × 10⁻⁵ at 850 hPa and 12.2 × 10⁻⁵ at 925 hPa.
  These are typical magnitudes for 0.5° sampling, with no blow-up or sign errors.
- **Moisture transport:**
  - 850 hPa specific humidity 4.7–13.3 g/kg, derived from temperature and relative humidity with RH clamped to 0–100 %.
  - Moisture flux up to 67 g/kg·m/s.
  - Moisture-flux convergence from −64 to +61 g/kg per day.

  These magnitudes are consistent with q × divergence (about 10 g/kg × 5 × 10⁻⁵ s⁻¹ ≈ 43 g/kg per day).
- **Numerical stability and boundaries:**
  - 20 of 36 cells are on the edge and use first-order one-sided differences; only 16 are interior.
  - Mean |divergence| at the edges is 1.37 times the interior on average across steps (0.8 to 2.0 per step).
- **Vertical velocity:** served in m/s; 850 hPa −0.14 to +0.26, 500 hPa −0.06 to +0.31. It is stored only. The sign
  convention and the omega-to-w conversion are still unverified, so no ascent or subsidence is inferred.

## 5. Weaknesses found

| # | Weakness | Kind | Recommendation |
| --- | --- | --- | --- |
| W1 | The provider serves relative humidity above 100 % (500 hPa, max 101 %) | Source | Keep raw values. Clamp RH everywhere it is used (`specificHumidity` already does). Add a clamp test for every consumer. |
| W2 | 925 hPa values are served for below-ground cells (7 cell-steps), extrapolated below the model terrain | Source | DWIE masks them. Any reuse of raw 925 hPa fields must apply `mask925`; raw files should carry a "mask required" note. |
| W3 | Masking uses surface pressure estimated from MSLP and 2 m temperature, because `surface_pressure` was not requested | Implementation | Add `surface_pressure` to the variable list for the pilot. It costs one variable, so the URL weight must be recomputed before any approval. |
| W4 | No 850 hPa masking exists. Not needed here (maximum 843 m), but required for higher terrain. | Implementation | Generalise `mask925` to any level before the regional box is extended. |
| W5 | 20 of 36 cells are edge cells with one-sided differences, and edge divergence is about 1.4 times the interior | Method | Show edge-cell derivatives as lower-confidence, or pad the box by one ring (8 × 8 = 64 points) so the 6 × 6 core is all centred. Re-cost before approval. |
| W6 | 0.5° sampling of a 0.25° model uses every second grid point. The derivatives are at 55 km spacing. | Method | Acceptable for the broad environment (already labelled "resolution-limited"). Native 0.25° spacing would quadruple the points; only with a re-costed approval. |
| W7 | CIN, lifted index and boundary-layer height are not available from IFS | Source | Already handled (missing stays missing). GFS provides them in the audit; a GFS gridded run would need its own approval. |

**Other limitations of the test itself:**
- One model and one day only. GFS, AIFS and AIGFS gridded responses remain unexercised.
- Vertical velocity is still not interpretable.
- Lead 0 is the analysis time and is labelled as such, not as a forecast.

## 6. What this does and does not establish

**Established:**
- the request manifest, cost (104.4 weighted, exactly as planned), grid order, time axis, units and variable support;
- the parse into 6 × 6 fields, terrain masking and derivative calculations;
- the ledger reservation and settlement for the gridded pool, and the single-use closure.

**Not established:**
- forecast skill or usefulness of any gridded diagnostic;
- vertical-motion sign;
- behaviour of other models;
- multi-day stability.

The full gridded pilot remains separately approval-gated and is not authorised.
