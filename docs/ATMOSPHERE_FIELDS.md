# Phase 5A — extra Open-Meteo atmospheric fields

Service 0.10.0 · endpoint `/api/atmosphere?area=<area>` · MCP tool `get_atmospheric_fields` · module `atmosphere.js`

Same Open-Meteo connection, same three models (ECMWF IFS 0.25°, NOAA GFS seamless, DWD ICON Global), no new
provider and no paid service. The fields are **descriptive only**: they are not combined into a risk level, add
no thresholds, and do not change the severe assessment.

## 1. What each model actually supplies (live probe, Toowoomba, 16 Nov 2026)

Probe: each field requested on its own for each model (`tools/probe.sh` on branch `probe/feeds`); raw results
in `test/fixtures/atmos/probe-availability-16-nov-2026.json`, combined response in
`test/fixtures/atmos/combined-16-nov-2026.json`. Open-Meteo returns HTTP 200 with all-null values (unit
"undefined") for a field a model does not have, so availability has to be read from the values. The service
does that on every request; nothing below is hard-coded except the rain/showers split.

| Field (Open-Meteo name) | Unit | ECMWF | GFS | ICON |
|---|---|---|---|---|
| Wet-bulb temperature (`wet_bulb_temperature_2m`) | °C | ✓ | ✓ | ✓ |
| Total column water vapour (`total_column_integrated_water_vapour`) | kg/m² (= mm precipitable water) | ✓ | ✓ | — |
| Convective cloud base (`convective_cloud_base`) | m above sea level* | — | — | ✓ |
| Convective cloud top (`convective_cloud_top`) | m above sea level* | — | — | ✓ |
| Precipitation type (`precipitation_type`) | ECMWF ptype code | ✓ | — | — |
| Freezing level (`freezing_level_height`), supplementary | m above sea level | — | ✓ | ✓ |
| Rain / showers split (`rain`, `showers`) | mm | not split† | ✓ | ✓ |
| Hail (`hail`) | — | — | — | — |

\* Open-Meteo does not state the reference level for ICON's convective cloud heights. DWD defines them above
mean sea level, and the real data agree: in hours with CAPE ≥ 500 J/kg, the bases sit closer to a dew-point
estimate of the cloud base **above sea level** (grid 596 m + 125 m per °C of dew-point depression) than to the
same estimate above ground (regression test `ICON cloud bases are consistent with heights above sea level`).

† ECMWF via Open-Meteo puts all precipitation in `rain`; `showers` stays 0 even in convective hours.

Other facts verified in the probe:
- **ICON −500** means "no convective cloud". It always appears on base and top together. It is reported as
  `convective_cloud: false`, never as a height.
- **ECMWF precipitation type stays "rain" (code 1) in dry hours.** It is reported only for hours with
  ≥ 0.1 mm, otherwise "no precipitation". Codes: 0 none, 1 rain, 3 freezing rain, 5 snow, 6 wet snow,
  7 rain and snow, 8 ice pellets, 12 freezing drizzle. **There is no hail category.**
- **Wet-bulb temperature is derived by Open-Meteo** from each model's 2 m temperature and humidity (Open-Meteo
  DWD API docs, "derived variables"). It is not an independent model field.
- **ECMWF arrives every 3 h** at this resolution (`temporal_resolution_seconds: 10800` in its metadata);
  Open-Meteo interpolates to hourly. GFS and ICON are hourly.
- Ensemble host (not used here): wet-bulb from all three ensembles; TCWV and precipitation type from the ECMWF
  ensemble only; no convective cloud heights or freezing level from any ensemble.

## 2. Source timestamps and units in the response

- Each model: `run.run_init_utc`, `run.age_hours`, `run.available_utc` (Open-Meteo `meta.json`, same function
  the severe assessment uses), `fetched_utc`, grid point and elevation.
- Each hour: `valid_utc` and `valid_aest`. Each day section: `valid_from/to` in UTC and Brisbane time. Today
  runs from the current hour to Brisbane midnight; tomorrow is the full Brisbane calendar day.
- `units` per model as returned; any unit that differs from the expected one is listed in `unit_issues`
  rather than converted.
- `fields` per model: `available`, `partial`, `not_supplied`, or `not_split` (ECMWF showers).

## 3. Meteorological value (evaluation; no new thresholds)

**Heavy rainfall**
- *Total column water vapour* is the most useful of the five for heavy rain: it measures the moisture
  available to the column, and rises and falls with moist and dry air masses (16 Nov: ECMWF 35 → 13 kg/m²
  over a day as drier air arrived). It is a moisture supply, not a rain amount: heavy rain also needs lift and
  slow-moving or repeated storms. Its meaning depends on season and place, and we hold **no SEQ climatology**
  for it, so the app shows values and their change over time, with no grading. Two models supply it (ECMWF,
  GFS), so agreement is limited to two.
- *Convective share* (GFS, ICON) separates convective showers from large-scale rain. That helps judge whether
  modelled rain comes from storms (heavier and patchier) or widespread rain. Rain/showers splits depend on
  each model's own scheme and are not comparable as like-for-like numbers.

**Convective development**
- *ICON convective cloud top and depth* show how deep ICON's convection scheme makes the convection. On
  16 Nov ICON had tops near 12.7 km at 2 pm, when a Severe Thunderstorm Warning was issued for the Toowoomba
  area at 1:10 pm. That is **one case**, not a verification. It comes from one model's parameterisation, so it
  is shown with ICON's name on it and never as agreement.
- *Convective cloud base* is close to the lifting condensation level. Low bases with humid air are
  physically linked to efficient rain, but no base-height threshold is added without local verification.
- *Wet-bulb temperature (2 m)* adds little beyond the temperature and dew point the app already uses, because
  it is derived from them. It mainly helps with heat stress. Kept as a supplied value, not used in any rule.

**Hail-related environments**
- None of the five requested fields measures hail directly, and ECMWF's precipitation type has no hail class.
- *Freezing level* (GFS, ICON) is the most hail-relevant field available. A lower freezing level means less
  melting before hail reaches the ground. The more relevant **wet-bulb zero height** is not offered by
  Open-Meteo for these models; the 2 m wet-bulb temperature is not a substitute. The severe assessment's hail
  class is unchanged.
- *Precipitation type* in SEQ is rain in practically every warm-season case, so its value here is low. It is
  kept for completeness, ECMWF only.

## 4. What is not claimed
- No new risk levels, thresholds or changes to the severe classes.
- No claim of improved accuracy. Any future use of these fields in the assessment needs the pre-event
  verification archive first, so it can be compared with BOM warnings and observations.

## 5. Tests
`test/atmosphere.test.js`, on the real 16 Nov response: per-model availability; the −500 sentinel; the
sea-level check for cloud bases; precipitation type only in wet hours; no ECMWF split; units, run times, 48
aligned hours and dated sections; descriptive wording only; one model missing; upstream timeout with no
second wait; unexpected unit reported; empty windows; invalid area.

## Reliability (v0.16.0)

**What caused "Weather upstream skipped: recently slow (api.open-meteo.com timed out in the last 5 min)"**
- The Worker keeps a per-instance, per-host slow mark. Any app request to `api.open-meteo.com` that opts in and times out sets it for 5 minutes: glance (6 s), the severe multi-point request (7 s, the heaviest) or atmosphere itself.
- While the mark is set, atmosphere skips its request instead of waiting, which is intended. But atmosphere had no fallback: once its 10-minute in-memory copy expired it returned "unavailable" with that message.
- Models kept working because glance falls back to the ensemble API, which is a different host.

**Behaviour now**
| Situation | Result |
|---|---|
| Healthy | Live data, `retrieval.mode: live` with the retrieval time |
| Timeout, or skipped because the host is marked slow | Last good copy if under 3 hours old, `retrieval.mode: last_good` with its age and the reason |
| Repeat requests inside the 5-minute window | Served from the last good copy; no upstream request |
| After the window | The next request tries the upstream again and recovers automatically |
| Some models missing | Missing models filled from the last good copy, marked `from_cache: true`; the rest live |
| Other errors (HTTP 5xx, bad JSON) | Held for 1 minute, then retried; last good copy meanwhile |
| Copy older than 3 hours, or none | `unavailable`, saying when data was last retrieved |
| `?refresh=1` | Accepted once a minute per area, and still respects the slow mark; otherwise `refresh.accepted: false` with `retry_after_s` |

- The last good copy is kept in memory and in the edge cache, so a new Worker instance can still use it.
- **Why 3 hours:** the models update every 3 to 6 hours, and a 3-hour-old 48-hour forecast still has 45 hours ahead. Hourly values are re-based to the current hour; missing values stay null, never zero.
- The slow rule and all timeouts are unchanged, so the upstream load does not increase and Now, Models and Severe are not delayed.
