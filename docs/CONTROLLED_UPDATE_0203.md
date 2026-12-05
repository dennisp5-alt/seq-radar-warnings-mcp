# Controlled update 0.20.3: regional verification and moisture fields (owner-approved 5 Dec 2026)

This was deployed separately from PR #24 to reduce risk. `ENGINE_MODE` stays `shadow`. There is no production weighting, bias correction or threshold change, and all archives are preserved.

## Regional verification (`REGIONAL_POINTS=on`)

- **Stations:** Brisbane (city station), Ipswich (Amberley), Mooloolah Valley (Nambour), Sunshine Coast (airport), Warwick and Kingaroy.
- **Toowoomba priority.** Toowoomba's request is unchanged and runs first. The regional stations follow in a second request, so a regional failure can never affect Toowoomba. The recovery slot fetches only what is missing, for each part separately.
- **Independence.** Each station has its own forecast rows (station key), its own version 2 point verification and its own observation coverage. Nothing from Toowoomba or any other station is applied.
- **No retrospective matching.** A station's verification starts at its first archived forecast day, so observation-only days before activation can never count as matched verification (tested).
- **Cost.**
  - Estimated at 7.2 weighted calls per archive run, so 14.4 a day at two runs (recovery adds only for missing stations).
  - Measured under the tag `points_regional` in `/api/usage`.

## Moisture fields (shadow diagnostics only)

- **Fields.** `dew_point_600hPa` and `dew_point_500hPa` are added to the severe request.
- **Availability, verified before activation** from GitHub's runners with the full 36-field request at the six Toowoomba points:

  | Model | HTTP | 600 hPa | 500 hPa |
  |---|---|---|---|
  | ECMWF | 200 | 432/432 | 432/432 |
  | GFS | 200 | 432/432 | 432/432 |
  | ICON | 200 | 432/432 | 432/432 |
  | UKMO | 200 | 432/432 | 432/432 |

- **Failure-safe.** A request that rejects the fields is repeated once without them and labelled. An invalid variable name fails a whole Open-Meteo request, so this guard matters.
- **Shadow diagnostics v3.** The wet-bulb zero is resolved up to 500 hPa and is unresolved above that, with its lower bound. A model without the fields falls back to 700 hPa.
- **Engine unchanged.** The shadow engine's request does not take the new fields.
- **Prepared, not requested:** `temperature_400hPa` and `temperature_300hPa`, for a later decision.
- **Cost.** +1.2 weighted calls per uncached severe request per model at the six Toowoomba points (34 → 36 variables), measured under the tag `severe` in `/api/usage`.

## Measured use (`/api/usage`, migration 11)

- **What is counted.** Every Open-Meteo attempt is counted per AEST day and tag, with:
  - its weighted cost (free-tier rule);
  - Cloudflare cache hits, which cost nothing;
  - errors and HTTP 429.
- **Exclusions.** Model-run metadata files are counted but not weighted.
- **When counts start.** Counting starts at deployment; earlier days have no record.
