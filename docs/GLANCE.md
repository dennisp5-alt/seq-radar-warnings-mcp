# At a Glance (service 0.18.0, Android 0.8.0)

The Now screen's forecast: today and tomorrow by day part, the next 12 hours, hourly for 48 hours. `glance.js`, `/api/glance`. Guidance, not an official forecast. It is separate from the independent engine (Stage 1–3, `engine*.js`), which keeps its own model list and stays in shadow mode.

## Models

| | Before (≤ 0.17.x) | Now (0.18.0) |
|---|---|---|
| Deterministic | ECMWF IFS 0.25°, GFS (seamless), ICON Global | + **UKMO Global 10 km** (`ukmo_global_deterministic_10km`) |
| Request | One combined Open-Meteo request, 3 models (12 kB) | Same single request, 4 models (16 kB) |
| Ensemble fallback (only if a model fails) | ECMWF ENS, GEFS, ICON-EPS | + `ukmo_global_ensemble_20km` (17 members) |
| "Agree" | at least 2 models | unchanged: at least 2 models |

UKMO field coverage was probed on 21 Nov 2026 (`tools/probe/glance-ukmo.mjs`, CI). It returned 72 of 72 hours for every glance field: temperature, rain, wind speed, direction and gusts, CAPE, humidity, dew point, cloud cover and `precipitation_probability`. The UKMO ensemble carries every fallback field. A field a model lacks stays missing and is never filled with zero or taken from another model.

Status is `ok` with all four models deterministic, `partial` with fewer models or any fallback, and `unavailable` with none. The agreement card names any missing models, for example "Only 3 of 4 models available (ECMWF, GFS, ICON)."

Requests per glance: one combined deterministic request when all models answer. When one model is missing from that answer, it is retried once on its own, then its ensemble once. After a timeout, the host is skipped for a few minutes (unchanged). Edge cache is 15 min and the in-memory copy 10 min (unchanged).

## Thunderstorm wording: what is measured
These are kept apart and never described as the same thing:

1. **Atmospheric instability**: CAPE ≥ 500 J/kg in an hour, at the selected grid point.
2. **Modelled rain**: amounts, and agreement on measurable rain (≥ 0.2 mm in an hour).
3. **The routine storm trigger**: that CAPE together with rain ≥ 0.5 mm in the same hour. The thresholds are unchanged.
4. **Experimental severe assessment** (`/api/severe`): several places across the region, shear, lift and cap. It is a separate, wider check.
5. **Actual thunderstorms**: not forecast here.
6. **Official BOM warnings**: shown separately. They take precedence.

The routine check (`storms.models_check.status`) has four states:
- `ingredients`: at least one model meets the trigger. The wording says whether models agree on the timing.
- `instability_only`: instability without the trigger. Example: "ECMWF and UKMO show some atmospheric instability (up to 1020 J/kg); GFS and ICON show little. The routine storm trigger … is not met in any model, so thunderstorm development remains uncertain."
- `limited`: CAPE stays below 500 J/kg in every model with data. The line reads "Current model guidance shows limited support for thunderstorm development …"
- `insufficient_data`: no model supplied CAPE for at least half the hours. The line reads "Insufficient model data to assess thunderstorm potential."

When the routine check is weak but the experimental assessment finds some supportive conditions, the Now screen opens its thunderstorm section with one reconciling sentence, then BOM's own lines. The routine and experimental lines, why they differ, and the scales involved are optional detail.

## Chance of rain: what the numbers are
- **Model hourly chance**: Open-Meteo's `precipitation_probability` for each model, taken from that model's ensemble (more than 0.1 mm in the hour). A fallback computes the share of members with ≥ 0.1 mm.
- **Hourly row**: the mean across models that supply it.
- **Day part**: for each model, its highest hour in the part. The median across the models that supply one is shown as "Highest hourly ensemble chance of rain: X%" (`pop_max`, `pop_basis`, `pop_models`). It is not a probability for the whole part.
- **BOM's daily chance of rain** is shown as BOM's, for the whole day, and is never mixed with the above.
- **"2 of 4 models"** means agreement on measurable rain, not a probability. Amounts are reported separately.

The method is unchanged in 0.18.0. Only the wording now says what the numbers are.

## Time
Day parts and the next 12 hours start at the current Brisbane hour. Expired hours, such as a morning storm signal seen at 3:45 pm, are not shown as still ahead; they remain in the archives for verification. An experimental period that has already started is labelled "until 6 pm".

## Scales
These sources cover different areas:
- BOM town forecast: the town;
- BOM district forecast: the whole district;
- routine models: one grid point, grids about 10–25 km;
- experimental assessment: several sampled places.

A regional signal is never presented as a forecast for a suburb. Approximate location is rounded to 0.1° on the phone and snapped to a place (unchanged).

## Tests
- `test/glance-four-model.test.js`: four, three, two, one and no models; partial UKMO; UKMO unavailable with its ensemble fallback; mixed CAPE and rain; different storm periods; probabilities; 3:45 pm expiry; midnight; Stage 3 independence. It also covers the 21 Nov 2026 case, using the archived original runs (`test/fixtures/glance/runs-2026-11-21-06aest.json`).
- `test/storm-reporting-21nov.test.js`: BOM town and district thunderstorm wording.
- Android: `GlanceTextTest`, `BomForecastTest`, `SevereTextTest`, `NowScreenshotTest`.
