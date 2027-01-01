# /api/deep-profile: contract deep-profile-1 (development branch, not deployed)

An optional, user-initiated deep atmospheric profile for one curated area.

- **When it runs:** only when asked. The app's normal refreshes, the severe assessment, the storm map and the scheduled jobs never call it.
- **Off by default:** it is switched **off** unless the Worker variable `DEEP_PROFILE` is exactly `"on"`. That variable is not set in `wrangler.jsonc`.

## Request

`GET /api/deep-profile?area=<area>[&models=<model,…>]`

- **`area`:** one of the severe-assessment areas (`toowoomba`, `warwick`, `brisbane`, `mooloolah`, `kingaroy`), or `q:<BOM town id>`.
  - The area's centre point is used.
  - Arbitrary coordinates are refused, with no request made.
- **`models`:** an optional subset of `ecmwf_ifs025`, `ncep_gfs_seamless`, `dwd_icon_global`, `ukmo_global_deterministic_10km`.

## Cost controls

| Control | Behaviour |
|---|---|
| One request per model | 1 place × 84 variables × 3 days = **8.4 weighted**; 33.6 for all four models |
| Run identity | Read from the model's `meta.json` (counted, not weighted). No run time → `run_unknown`, no request. Run changed during the request → `run_changed`, the data is neither used nor cached |
| Per-run cache | D1 table `deep_profile_cache` (model, run, place). A repeat request for the same run costs nothing. Older runs are pruned |
| Daily budget | `DEEP_PROFILE_DAILY_WEIGHTED` (default 200), reserved before each request in D1 `deep_profile_budget`. Refusals → `budget_exhausted`; cached runs are still served. Failed requests are refunded |
| Production headroom | No upstream request when the Worker's own Open-Meteo use today (`api_usage`) plus the request would pass `DEEP_PROFILE_PRODUCTION_STOP` (default 6,500) → `refused` |
| Usage tag | `deep_profile` in `/api/usage` |

## Response

`contract`, `status` (`ok`, `partial`, `unavailable`, `disabled`, `invalid_area`, `invalid_models`), `place` (rounded to 0.01°), `budget`, `notes`, `definitions`, and `models[]`.

**Each model entry:**
- `model`, `label`, `product`;
- `run_init_utc`, `run_available_utc`, `native_step_hours`;
- `source` (`cache` or `upstream`), `weighted`;
- `grid` (0.01°, elevation);
- `fields`: surface fields supplied or missing, and pressure levels supplied for each variable;
- `steps[]`: native steps every 3 h for the next 48 h.

**Each step:**
- `levels_above_ground` and `levels_below_ground` (masked, never used);
- `values`: each value is `{status: direct|calculated|assumed|unavailable, value?, reason?, interpolated?}`.
- Units, methods and labels are in `definitions`.

**Values:**
- model CAPE and CIN;
- boundary-layer height;
- model freezing level;
- column water vapour;
- 700 and 500 hPa vertical velocity;
- 850–500 and 700–500 hPa lapse rates;
- freezing level and wet-bulb zero from the levels;
- 0–1, 0–3 and 0–6 km bulk shear;
- storm motion (assumed left mover, assumed right mover, assumed 0–6 km mean wind);
- 0–1 and 0–3 km storm-relative helicity for each assumed motion (0–1 km is unavailable at pressure-level resolution);
- DCAPE;
- LCL height;
- surface dew-point depression;
- 400–200 hPa maximum wind;
- 500 hPa 12 h height change (same run).

**Not included:** hail size, storm arrival times, storm tracks, wind speeds from DCAPE, rotation or tornado forecasts.

## Verification

`test/deep-profile.test.js` checks:
- parity with the DWIE research modules (which are themselves checked against MetPy 1.7.1) on model data captured 1 Jan 2027;
- missing-data states, below-ground masking and steps;
- off by default;
- one request per model, run identity and the per-run cache (in memory and in D1);
- the budget, refunds and the production stop;
- curated areas only;
- isolation.

**Payload (4 models, 17 steps each):** about 194 kB of JSON, about 11.6 kB gzipped. Computation takes about 28 ms.
