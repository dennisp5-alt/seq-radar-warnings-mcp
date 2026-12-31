# Severe Weather Intelligence — method (service 0.9.0, Android 0.2.0)

Experimental. It assesses how supportive the **forecast environment** is for thunderstorm hazards. It is not a warning or a probability, and it does not forecast that storms will occur. BOM warnings always take precedence.

Code: `severe-core.js` (pure calculations), `severe.js` (data and assessment), `severe-history.js` (D1 archive and verification). Tests: `test/` (`node --test test/*.test.js`).

## 1. Data sources and field availability

Audited against returned values (not provider documentation) at Toowoomba on 15 Nov 2026, 48 hourly steps. The service reports this per request in `models[].field_coverage`, so it reflects changes over time.

| Field | ECMWF IFS 0.25° | GFS (seamless) | ICON Global | Use |
|---|---|---|---|---|
| CAPE | ✔ | ✔ | ✔ | instability |
| CIN | ✘ | ✔ (positive values) | ✘ | cap |
| Lifted index | ✘ | ✔ | ✘ | instability when CAPE is missing |
| Freezing level | ✘ (calculated from T/Z profile) | ✔ | ✔ | hail |
| Precipitable water (TCWV) | ✔ | ✔ | ✘ | heavy rain |
| T, Td 2 m; 10 m wind | ✔ | ✔ | ✔ | moisture, cloud base, shear |
| T, Z at 850/700/600/500/400 hPa | ✔ | ✔ | ✔ | lapse rate, freezing level, AGL heights |
| Wind at 850/700/500/400/300 hPa | ✔ | ✔ | ✔ | shear, mean wind |
| Vertical velocity 700/500 hPa | ✔ | ✔ | ✘ | ascent |
| Updraft, boundary-layer height | ✘ | partial | ✘ | not used |

Ensemble fallbacks (used only when a deterministic run fails, centre point only, **control member**, labelled `ensemble_control_fallback`): ECMWF ENS and GEFS carry CAPE and pressure-level fields; **ICON EPS carries neither, so ICON has no fallback**. BOM's ACCESS-G via Open-Meteo returned no values and is not used.

Model run times come from Open-Meteo's `/data/<model>/static/meta.json`, with the S3 mirror as a fallback (the API host returned 404 intermittently on 15 Nov). The GFS seamless run time is taken from GFS 0.25°.

Vertical velocity sign: correlated with model rain over 7 days and 4 points, r = 0.30 (ECMWF) and 0.33 (GFS). Positive values mean upward motion.

**Never mixed:** each model is analysed on its own profile. A field one model lacks stays unavailable for that model; it is never filled from another model.

## 2. Sampling

| Area | Points (Open-Meteo/GeoNames coordinates) |
|---|---|
| Toowoomba | Toowoomba, Dalby (W), Millmerran (SW), Warwick (S), Gatton (E, Lockyer), Ipswich (E, towards Brisbane) |
| Warwick | Warwick, Inglewood (W), Stanthorpe (S), Killarney (E), Toowoomba (N) |
| Brisbane | Brisbane, Ipswich, Gatton, Beaudesert, Caboolture |
| Mooloolah | Mooloolah Valley, Nambour, Gympie, Esk, Caboolture |
| Kingaroy | Kingaroy, Murgon, Nanango, Jandowae, Crows Nest |

There is one multi-point request per model, covering the next 48 h from the current hour (Australia/Brisbane). The window crosses morning, evening and overnight periods. Responses are cached 30 min at the edge and 10 min in memory.

## 3. Calculated diagnostics

All are computed **per model, per grid point, per hour**. Peaks at different times are never combined.

| Diagnostic | Type | Method |
|---|---|---|
| 0–6 km bulk shear | calculated | Vector difference between the 10 m wind and the wind at (ground + 6000 m). That wind is linearly interpolated in u/v between the two pressure levels whose geopotential heights bracket it. Ground height is the Open-Meteo elevation for the point. It is null if heights or winds are missing. Resolution is coarse: 500 and 400 hPa only near 6 km. |
| 10 m–500 hPa wind difference | **approximation** | Shown separately, labelled "NOT 0–6 km shear". Used for classing only when true 0–6 km shear can't be computed, and recorded as `shear_basis`. |
| Low-level shear | approximation | 10 m to 850 hPa, with the layer depth above ground reported. The depth varies with terrain: about 0.9 km at Toowoomba and 1.4 km at Gatton. |
| 700–500 hPa lapse rate | calculated | (T700 − T500) ÷ (Z500 − Z700), in °C/km. Matches the reviewer's hand check (5.91). |
| Freezing level above ground | direct or calculated | Provider value where supplied. Otherwise the 0 °C height is interpolated between 850, 700, 600 and 500 hPa. Ground height is subtracted in both cases. |
| Cloud base | estimated | ≈125 m × (T − Td) (Espy). |
| Mean 850–300 hPa wind | estimated | Mean of the 850/700/500/300 hPa vectors. A guide to how non-deviant storms may move; not a track. |
| 500 hPa height and temperature change | calculated | Change over the next 24 h at the centre. Falling heights suggest an approaching trough. |
| CIN | direct, signed | Reported as supplied. Cap strength uses the magnitude, so both sign conventions work. The strongest and weakest caps are reported separately. CIN = 0 is valid output and never raises a class. |
| Storm-relative helicity | **unavailable** | Needs a defensible storm motion and a resolved 0–3 km hodograph. Only 850 and 700 hPa lie below 3 km. |
| DCAPE, lightning, radar-derived motion, surface boundaries | unavailable | Not supplied or not analysed. |

## 4. Classes

The scale is 0 Limited evidence, 1 Some supportive ingredients, 2 Elevated potential, 3 Strongly supportive environment, plus Insufficient information when required inputs are missing. Missing data is never treated as low risk.

Ingredient thresholds live in one table, `THRESHOLDS` in `severe-core.js`, and are returned in every response. Bands are [some, elevated, strong]:

| Ingredient | Some | Elevated | Strong | Note |
|---|---|---|---|---|
| CAPE (J/kg) | 250 | 1000 | 2000 | |
| Lifted index (°C) | −1 | −3 | −6 | Used only without CAPE |
| 0–6 km shear (km/h) | 37 | 56 | 74 | ≈20/30/40 kt |
| 700–500 hPa lapse rate (°C/km) | 6.5 | 7.0 | 7.5 | |
| Precipitable water (mm) | 30 | 40 | 50 | |
| 700 hPa wind (km/h) | 40 | 55 | 75 | |

Single-value rules:
- A cap of |CIN| > 100 lowers development by one class.
- Surface Td < 10 °C limits development to class 1.
- A freezing level above ground ≤ 4300 m is favourable for hail.
- Surface T − Td ≥ 15 °C counts as a dry sub-cloud layer.
- A mean wind ≤ 20 km/h counts as slow storm motion.
- Model rain ≥ 0.5 mm within ±1 h, or 700 hPa ascent ≥ 0.05 m/s, counts as a lift signal.

Hourly rules at one point:
- **Development** = instability class, limited to class 1 without a lift signal. Then −1 for a strong cap, and limited to class 1 if the air is too dry.
- **Organised severe** = min(development, shear).
- **Large hail** = min(development, shear, hail environment). The hail environment is the lapse-rate class, limited to class 1 if the freezing level is high.
- **Damaging wind** = min(development, max(shear, 700 hPa wind, dry sub-cloud → 2)).
- **Heavy rain** = min(development, precipitable-water class + 1 if storms would move slowly).

Aggregation:
- A class counts only if it holds for **at least 2 hours** at a point.
- Region class = highest point class.
- Across models: the class **at least two models reach** (the second highest), so one model alone cannot raise it.
- Periods are 6-hour blocks. The period that matters is the block with the highest organised class, then development; adjacent equal blocks are merged.

**Confidence** (High / Moderate / Low) reflects the evidence:
- How many models responded, and whether any fallbacks were used.
- Spread between models.
- Lead time, and missing core fields.
- Stale or unknown run times.

It is **capped at Moderate until local verification supports more**.

## 5. Verification (D1)

Pre-event records are written with `INSERT OR IGNORE`, so a record is never rewritten later:
- `d0`: same day, issued 05:30 AEST.
- `d1`: next day, issued 11:00 AEST.

Each stores:
- Issue time, valid window, and classes per hazard.
- Peak block and confidence.
- Model identity, source kind, run time, staleness and failures.
- Aligned evidence values.
- The baseline values: the existing app rule and the BOM précis storm mention.

Outcomes:
- BOM thunderstorm warnings screened to the area, logged every 30 min as they appear. The number of checks per day is kept.
- BOM station gusts ≥ 90 km/h and ≥ 30 mm in one hour (a proxy; not a BOM criterion) at Toowoomba, Oakey, Dalby, Warwick and Gatton.

A day is "unknown" rather than "no event" when no station data was retrieved and fewer than 24 warning checks were made.

Scores:
- Hits, misses, false alarms and correct negatives; POD, FAR, CSI and bias.
- Calibration by class, and timing error between the peak block and the first event.

All methods are compared **on the same days**:
- Experimental organised ≥ 2.
- Experimental development ≥ 2.
- Existing app rule (any hour 11–20 with CAPE ≥ 1000 and rain ≥ 0.3 mm).
- BOM précis mentions storms (official reference).

Scores are labelled `insufficient_sample` below 30 days or 5 events. No success rate is claimed.

## 6. Known limitations

- Thresholds are generic starting points, not tuned or validated for south-east Queensland.
- The grids are about 25 km (ECMWF/GFS) and 13 km (ICON). Escarpment and sea-breeze effects are poorly resolved.
- Model CAPE definitions differ by provider (surface-based or most-unstable). ECMWF has no CIN or LI.
- The 0–6 km shear uses only 500 and 400 hPa near 6 km. Low-level shear depth varies with terrain.
- No hodograph, SRH, DCAPE, lightning or radar tracking. Surface boundaries are not diagnosed.
- Hail and tornadoes can only be verified through BOM warnings. Warning matching is keyword screening, not warning polygons.
- Warnings are logged every 30 min, so one that is issued and cancelled in between can be missed.
- Verification covers Toowoomba only, and needs a season of data before scores mean anything.

## 7. Items for independent meteorological review

1. Threshold values in `THRESHOLDS`, especially the shear bands (km/h), the lapse-rate bands for the subtropics, and the 4300 m freezing-level cut-off.
2. The hazard rules in `hazards()`, in particular the damaging-wind rule. Strong deep-layer flow alone lifts it to Elevated whenever development is Elevated.
3. Use of the second-highest model class, and the 2-hour persistence requirement.
4. AGL 0–6 km interpolation from pressure levels, and the use of DEM elevation as ground height.
5. CAPE type differences between ECMWF, GFS and ICON, and whether GFS lifted index should be preferred where CAPE types differ.
6. The 30 mm/h rain proxy, and whether the warning keyword screen is adequate as an outcome source.
7. Whether same-day (`d0`) and next-day (`d1`) leads and the 6-hour blocks are the right verification units.
8. Damaging-wind and heavy-rain wording in the Simple view.
9. Whether a general Severe Weather Warning (damaging winds / heavy rain) issued during thunderstorms should count as a verifying event.
10. First live case, 15 Nov 2026: the 20:55 AEST assessment rated Sunday evening only "Some supportive ingredients" and put the main period on Monday 6 am–6 pm; BOM issued a Severe Weather Warning (21:21) and a severe thunderstorm warning for parts of Toowoomba and Western Downs (21:26). The environment call was directionally right but the timing was late. This case was not archived (the archive starts after deployment) and is recorded here only as a review example.

## 8. Changes in service 0.9.1

- **Aligned consensus:** for each sampled town and valid hour, the class at least two models reach there and then. The regional, 6-hour block and daily classes all come from these aligned values. Maxima from different towns or times are never combined into "agreement". `by_model` is a single-model view only.
- **Daily entries:** each local date in the window has its own entry with explicit `valid_from`/`valid_to` (AEST and UTC), hours covered, classes and its own main period. The app picks an entry by its validity interval, never by its label.
- **Warnings:** official CAP polygons decide when present and valid (closed ring, at least 4 points, inside Australian bounds). Without them, a town named in the text counts as `town_named`, and keyword matches count only as `possible_regional`. Superseded issues (same product, newer issue) and final or cancelled notices are inactive. Missing issue times stay missing.


## 9. Verification (Phase 7)
- Archived forecasts are verified against measurements and reports in `hazard_outcomes`, kept separate from BOM warnings. The earlier `severe_outcomes` table counted a warning as an event and is kept only as a legacy record.
- Every block's classes are now archived, and ties for the peak period are reported rather than resolved silently to the earliest block.
- Known weaknesses from the first case (16 Nov 2026):
  - the hail-growth class is gated by the 700–500 hPa lapse rate even when the freezing level is low;
  - the heavy-rain class rests on two models because ICON has no precipitable water.
- A candidate hail rule is under evaluation on archived cases. No threshold has been changed. See docs/VERIFICATION.md and docs/CASE_2026-11-16_TOOWOOMBA.md.

## Local model evidence (`local_evidence`, proposed 26 Dec 2026)
- **What:** every model at the requested place (the area's centre point), at one common valid hour.
- **How the hour is chosen:** the hour in the key period (or the whole window when no period stands out) with output from the most models. Ties go to the strongest mean support (organised class, then development class, then CAPE). A complete tie goes to the earliest hour, so the choice is deterministic.
- **No filling:** a model without output at that hour is listed with `aligned: null` and a note. It is never filled from another hour or point.
- **`evidence[]` is unchanged:** it still holds each model's own maximum-support hour and point across the sampled area.
- **Purpose:** local comparison and regional maximum support stay separate. The Android AI snapshot uses `local_evidence` for local model comparison when present, and shows `evidence[]` entries from other places only as regional supporting evidence.
- **Not changed:** the comparison hour is not a storm-timing forecast or a probability. Classes, thresholds and weights are unchanged.
- **Cost:** no extra provider requests. The field reuses the centre-point rows already fetched for each model. It adds about 9 KB to an `/api/severe` response (about 50 KB today). It is not written to D1: archives keep their own fields.
- **Rollback:** use Cloudflare dashboard → Workers → seq-radar-warnings-mcp → Deployments → roll back to the previous version, or `wrangler rollback`. Alternatively, `git revert -m 1 <merge commit>` on main redeploys without the field. Apps that read `local_evidence` fall back to `evidence[]` when it is absent.
