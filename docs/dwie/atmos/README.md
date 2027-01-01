# DWIE atmospheric expansion, 1 Jan 2027 (branch `dwie/atmos-expansion`)

Research and isolated prototypes for the owner's 1 Jan 2027 directive. Nothing here is imported by production. Nothing here changes a production class, threshold, weight or hazard score. The P1 protocol, the sealed hold-out and the `dwie/phase7b` branch are untouched.

## Stage A: parameter-by-model inventory

Sources:
- **Production:** what production requests, from `severe-models.js` on `main`;
- **Returned:** what each model actually returned in the one live check, run 53058423807 (`docs/dwie/live/profiles4-202612312355.json`; runs ECMWF 12Z, GFS 12Z, ICON 18Z, UKMO 12Z on 31 Dec).

Key: **P** = production already requests it; **R** = returned by the model; **–** = not returned (reported as unavailable, never zero).

| Field | ECMWF IFS 0.25° | GFS | ICON Global | UKMO 10 km |
|---|---|---|---|---|
| T at 1000–200 hPa (10 levels) | R (P at 850/700/600/500) | R (same P) | R (same P) | R (same P) |
| RH / Td at 1000–200 hPa | R (P Td 850/700; shadow 600/500) | R | R | R |
| Geopotential height at 1000–200 hPa | R (P 850–400) | R | R | R |
| Wind at 1000–200 hPa | R (P 850/700/500/400/300) | R | R | R |
| Vertical velocity at 1000–200 hPa | R (P 700/500) | R | **–** at every level | R |
| Boundary-layer height | – | R | – | – |
| CAPE | P, R | P, R | P, R | P, R |
| CIN | P, **–** | P, R | P, – | P, R |
| Lifted index | P, – | P, R | P, – | P, – |
| Freezing-level height | P, – | P, R | P, R | P, – |
| Total column water vapour | P, R | P, R | P, – | P, – |
| Native step (first 54 h) | 3 h | 1 h | 1 h | 1 h |

Notes:
- **Direct vs derived:** level T, RH, Z, wind and vertical velocity are model fields. Td at levels is derived from RH by Open-Meteo. Wet bulb, lapse rates, freezing level and wet-bulb zero from levels, shear, storm motion, DCAPE and SRH are calculated by DWIE. Each carries its method.
- **Below ground:** 1000 hPa is below ground at Toowoomba (634 m) at every step, and is excluded automatically.
- **Native steps:** only native steps are analysed. ECMWF is 3-hourly through Open-Meteo, so 19 steps against 55.
- **CIN, LI and FZL:** production asks every model for these, and ECMWF (and others) return nothing for some of them. That is an existing production fact, not a new one. It is reported here only.
- **Reuse:** `profiles4` reuses the existing Worker field names and the DWIE inventory code. It fetched each model once (4 requests, 67.2 weighted against a 70 reservation). The earlier 14 Dec `profiles` capture was reused for the MetPy checks; nothing was fetched twice.

Stages B–F already existed in DWIE (`candidate/*`, `dwie/diagnostics.js`, `parcelx.js`, `moisture.js`, `spatial.js`, `soundings.js`, `igra2.js`). Existing, unchanged:
- SB/ML/MU parcels;
- 850–500, 700–500 and 0–3 km lapse rates;
- freezing level and wet-bulb zero;
- true 0–1, 0–3 and 0–6 km bulk shear on heights;
- hail growth zone; effective shear;
- Bunkers and Corfidi motion;
- boundary-layer depth and moisture depth;
- gridded divergence, moisture flux, trough, front, low-level jet and dry intrusion (resolution-limited).

## What this branch adds

- **`dwie/atmos.js`** (stages D–F):
  - **DCAPE:** MetPy method.
  - **SRH 0–1 / 0–3 km:** MetPy formula, with the Bunkers left mover stated as an assumption. Refused when fewer than 3 winds lie inside the layer. From pressure levels, 0–1 km is therefore *always unavailable* (only 1–2 levels fall inside it).
  - **Hodograph points.**
  - **Subcloud dryness:** LCL and dew-point depression below it.
  - **500 hPa height tendency:** within one run, native steps only.
  - **400–200 hPa wind maxima.**
  - **Coast–hinterland observation contrast:** descriptive; never a boundary position, never initiation.
- **Check against MetPy 1.7.1:** `tools/dwie/atmos_reference.py` on identical inputs (`cases.json`). DCAPE is within 2 J/kg, LCL within 0.6 hPa, wet bulb within 0.02 °C, and SRH is identical.
- **`dwie/cells.js`** (stage H prototype): reflectivity cell detection (8-connected, size filter), greedy gated tracking, least-squares observed motion, and intensity and area trend. Scored with POD, FAR, CSI and centroid error on synthetic scans, including noise and clutter. There are no forecast tracks or arrival times, lightning stays deferred, and there is no real radar data (licence unconfirmed, see SOURCES.md).
- **`profiles4`** live task and the offline re-analysis `tools/dwie/atmos-summary.mjs` (no network).

## Integration architecture (proposed, not built)

```
Open-Meteo (4 models, 1 request each, 2 places) ──► Worker endpoint /api/deep-profile   ◄── NEW, needs approval + deploy
      │  (cached per model run; reuses the severe fetch when the same run and fields are already cached)
      ▼
dwie/atmos.js + diagnostics.js run in the Worker (≈0.5 ms per step)  ──►  compact JSON (~15 kB per place)
      ▼
Android: only when the user taps "Deep acquisition" in the investigation export sheet (no new screen)
      ▼
investigation engine → optional inv-9 member `atmospheric_profile` (absent unless the user asked)
```

### inv-9 design (optional member; inv-8 reports are byte-identical when it is absent)

- **`atmospheric_profile`** (Deep and Severe, only after user-initiated acquisition): `acquired_utc`, `request` (models, places, weighted cost) and `models[]`. Each model entry has `model`, `product`, `run_init_utc`, `native_step_hours` and `grid` (rounded to 0.01°, curated places only), plus:
  - `levels_supplied`, `levels_below_ground`;
  - per valid time, the D–F values, each with `value|null`, `unit`, `status` (direct / calculated / unavailable), `method`, and `reason` when unavailable.
- **Hash:** a new feed `deep_profile` joins the `inv-1-input` feeds only when acquired. Existing hashes do not change, because the feed is omitted rather than null.
- **Compact view:** per-model values at the most important period only. Full view: all native steps.
- **Validation rules to add:**
  - `profile-mixes-runs`: refuse a profile whose levels carry more than one run;
  - `helicity-without-motion`;
  - `shear-layer-mislabelled`: a 10 m–500 hPa difference can never be labelled 0–6 km;
  - `missing-as-zero`.
- **Not changed:** hazard classes, thresholds, the app assessment and `research` (stays empty).

### Bandwidth and Worker impact (estimates from the live check)

- **Cost per acquisition:** one acquisition for 2 places × 4 models is 4 Open-Meteo requests (67 weighted). For one place it is about 34 weighted. Raw response: about 58 kB gzipped for 2 places.
- **Against the headroom:** production daily headroom is 6,500 weighted (stop), and DWIE's cap is 1,500 a day. At about 34 weighted per user acquisition, 50 acquisitions a day would use 1,700 weighted. A per-day cap and per-run caching in the Worker are therefore required before release.
- **To the phone:** about 15 kB of summary per place, never GRIB, satellite or radar volumes.
- **Android performance:** diagnostics cost about 0.5 ms per step in Node. Done in the Worker, the phone does no extra work. Cell detection takes 0.7 ms per 256×256 grid in Node; it is a research prototype, not for the phone.
