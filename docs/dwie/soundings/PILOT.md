# Model-versus-sounding pilot: pre-registered plan (1 Jan 2027)

This plan was written and committed **before any model request was made**. It was approved by the owner on 1 Jan 2027 (deep-profile acceptance, item 8).

## Dates
Selected by `tools/dwie/sounding-pilot-select.mjs`, which reads only the stored soundings.

**Rule:** for each station, the latest two complete 00Z soundings dated from 2026-04-03 to 2026-12-10, at least 14 days apart.
- The window starts one day after the Single Runs archive start for non-ECMWF models (2 Apr 2026) and ends at the evidence date limit (10 Dec 2026).
- "Complete" means temperature and dew point at 850, 700 and 500 hPa, wind at 850 and 500 hPa, and temperature up to 200 hPa.

| Station | Soundings (nominal) | Model run compared |
|---|---|---|
| Charleville ASM00094510 (305.7 m) | 2026-12-10 00Z, 2026-11-26 00Z | 12Z the previous day |
| Brisbane Aero ASM00094578 (4.0 m) | 2026-07-30 00Z, 2026-07-16 00Z (no Brisbane soundings after 30 Jul) | 12Z the previous day |

**Why 12 h before:** each model run is from 12 hours before the sounding, so it cannot have assimilated that sounding. This is a 12-hour forecast, not an analysis.

## Models and requests
- **Models:** the four production models, requested as `ecmwf_ifs025`, `gfs_global` (GFS over Australia), `icon_global` and `ukmo_global_deterministic_10km`.
- **Source:** the Open-Meteo Single Runs API, which serves an exact run by its initialisation time.
- **Availability first:** each model and run is probed with one variable (1 weighted). A full profile is requested only if that run exists: 1000–200 hPa temperature, dew point, RH, height and wind, plus surface fields, at 6.5 weighted.
- **Upper limit:** 16 probes plus 16 profiles = 120 weighted, reserved in the DWIE ledger.

## Comparison (fixed in advance)
- **Levels:** the model levels above ground. Sounding values at those pressure levels come from the sounding's own mandatory levels (no extrapolation).
- **Per level:** temperature, dew point and wind-vector differences (model minus sounding), and the height difference.
- **Derived quantities:** 700–500 hPa lapse rate, 0–3 and 0–6 km bulk shear on heights above the station elevation, DCAPE and LCL height. All are calculated the same way for model and sounding.
- **What it is:** a description of agreement on 4 cases. **It is not a skill score**, and no threshold, class or method changes because of it.

## Results (added after the run; the plan above is unchanged)

**Run:** dwie-probe 53109807066, on 1 Jan 2027.
- All 16 model runs were available: 4 models × 4 dates, each confirmed by a time axis that starts at the requested initialisation time.
- Usage: 16 probes + 16 profiles = 32 requests, **120 weighted** (130 reserved).
- Comparison: `node tools/dwie/sounding-pilot-compare.mjs 202701010756`, written to `PILOT-RESULTS.json`.

**Model minus sounding, 12 h forecasts, 4 cases per model:**

| Model | Mean abs. T diff, 850/700/500 hPa | Mean abs. Td diff | Mean wind-vector diff | Mean abs. 500 hPa height diff | DCAPE diff range | 0–6 km shear diff range | 700–500 hPa lapse diff range |
|---|---|---|---|---|---|---|---|
| ECMWF IFS 0.25° | 0.4 °C | 3.4 °C | 9.4 km/h | 4 m | −627 to +528 J/kg | −15 to +1 km/h | −0.4 to −0.1 °C/km |
| GFS | 0.7 °C | 3.4 °C | 10.6 km/h | 10 m | +91 to +312 J/kg | −9 to +13 km/h | −1.2 to +0.5 °C/km |
| ICON | 0.7 °C | 4.0 °C | 7.6 km/h | 5 m | −78 to +469 J/kg | −4 to +6 km/h | −0.9 to +0.5 °C/km |
| UKMO 10 km | 0.4 °C | 3.2 °C | 10.0 km/h | 6 m | −67 to +452 J/kg | −7 to +5 km/h | −0.6 to +0.1 °C/km |

**Readings. These are descriptive, not skill:**
- **Close agreement:** temperature and heights aloft agree closely (0.4–0.7 °C, 4–10 m). Lapse rates agree to within about 1 °C/km.
- **Larger differences:** dew point differs by 3–4 °C on average, and winds by 8–11 km/h (vector).
- **DCAPE** depends on the dry layer, so it varies by hundreds of J/kg between models and soundings (one case: sounding 860 J/kg, models 233–1,329 J/kg). This supports the rule that DCAPE is environmental evidence only and never a wind forecast.
- **LCL height** at Charleville on 10 Dec ranged from 1,569 to 3,571 m in the models, against 1,179 m in the sounding. This reflects differences in surface moisture.
- 1000 hPa was below ground at Charleville and was masked in every model. There was nothing to mask at Brisbane.

**Limitations:**
- 4 cases per model; 2 of them at Brisbane in winter (no Brisbane soundings after 30 Jul).
- Both profiles are reduced to the same pressure levels; the sounding's significant levels are not used.
- The models give point values, which Open-Meteo interpolates. The sounding drifts with height and is released about 45 minutes before the valid time.
- The model "2 m" values are compared with the sounding's surface level.
- No hold-out dates were used. **No threshold, class or method changes because of these results.**
