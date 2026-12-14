# Proposal: live regional gridded-data allowance (for separate approval)

Status: **proposal only.** The gridded allowance stays at zero until the owner approves this separately. Nothing here is switched on.

## Why gridded fields

Point sampling at Toowoomba, Gatton, Ipswich, Brisbane and Mooloolah cannot show where a trough, sea-breeze front, convergence line or low-level jet *is*, only what it does at a point. The Phase 3 brief lists convergence, moisture flux, low-level jets, pressure gradients, vertical motion, troughs and fronts, sea breeze, southerly changes, instability, terrain lifting, upstream convection, and initiation and displacement. All of these need a field.

| Field | Point data today | Needs a grid |
| --- | --- | --- |
| Convergence (∇·V at 10 m, 925 hPa) | no | yes (finite differences) |
| Moisture flux and its convergence (q·V at 925/850) | magnitude only | yes |
| Low-level jet position and strength | speed at points | yes (axis location) |
| Pressure gradient, trough axis, southerly change position | MSL at points | yes |
| Vertical motion (ω 850/500) | not fetched | yes, model-dependent |
| Sea-breeze front inland reach | wind shift timing at points | yes (2 km+ models only; 0.25° global models smear it) |
| Instability (CAPE/CIN/LI) pattern, upstream gradients | at points | yes |
| Terrain lifting (upslope component V·∇h) | no | yes, with elevation grid |
| Upstream convection / initiation | no | partial: precipitation and CAPE fields; real initiation needs radar/satellite |

**Missing evidence even with grids:** 0.25° global models (~25 km) cannot resolve the Great Dividing Range escarpment, the Lockyer Valley or sea-breeze fronts properly; only a convection-permitting model (ACCESS-C, not openly available point-by-point here) would. Grids from global models are therefore for synoptic and mesoscale-α structure only.

## Domain

26.0–28.5 °S, 151.0–153.5 °E: covers Darling Downs/Toowoomba, Lockyer Valley/Ipswich, Brisbane, and the Sunshine Coast and hinterland, plus about 50 km upstream to the west.

## Variables (29)

MSL pressure, CAPE, CIN, lifted index, boundary-layer height, total column water vapour, 2 m T and Td, 10 m u/v; u, v, RH and T at 925, 850, 700 and 500 hPa; ω at 850 and 500 hPa; 500 hPa height.

## Options, measured with the project's own weight function (`weightOfUrl`)

| Option | Points | Weight per model, 3 days | 4 models | Notes |
| --- | --- | --- | --- | --- |
| A. 0.25° grid | 121 | 350.9 | 1,403.6 | native resolution; one refresh nearly fills a day |
| **B. 0.5° grid** | **36** | **104.4** | **417.6** | resolves troughs, jets, gradients; not sea breezes |
| C. 4×4 core | 16 | 46.4 | 185.6 | too coarse for derivatives at the region edges |
| D. Direct GRIB (ECMWF open data, NOAA GFS on AWS) | full 0.25° | 0 API weight | — | bytes instead: ~29 MB/step ECMWF, ~70 MB/step GFS (measured in the archive batches) |

Models: IFS 0.25, GFS 0.25, AIFS, AIGFS (the AI models lack some variables, e.g. ω, CAPE; recorded as missing, never filled from another model).

## Recommendation

**Option B, on demand only, as a 30-day pilot:**

- Request count: one request per model per investigation (4 requests, combined weight 417.6 for a 3-day window).
- Cap: **at most 2 gridded investigations per day → ≤ 840 weighted/day**, drawn from a **separate gridded allowance of 900/day**, reserved in the durable ledger like every other call (kind `api`, env `gridded`). The existing 1,500/day experimental cap and the 8,000 combined and 6,500 production-priority limits stay as they are; gridded use would count toward the 8,000 combined stop and the 300/hour limit.
- No schedule: dispatch-only, like every DWIE workflow.
- Storage: a 36-point × 29-variable × 72-step float grid is about 0.3 MB raw (gzipped JSON ≈ 0.2 MB) per model, so ≈ 1 MB per investigation and ≤ 60 MB for the whole pilot, kept outside the 20 GB archive ceiling (which is committed) and outside the public repo unless it is model data (model data is publishable; observations are not).
- Cost: $0. Open-Meteo free tier for non-commercial use (CC BY 4.0; under 10,000 calls/day, 5,000/hour, 600/minute). GitHub Actions on a public repo is free. No Cloudflare resources.
- Licensing: Open-Meteo CC BY 4.0 (attribution in reports); underlying ECMWF open data CC BY 4.0; NOAA public domain. If the app ever becomes commercial, Open-Meteo requires a paid plan; ensemble data is not in the Standard plan, so the Professional plan would apply.

Option D (raw GRIB) is cheaper in API weight but costs ~0.8 GB per investigation in transfer and needs its own byte budget; not recommended for the pilot.

## Pass/fail for the pilot

The pilot succeeds only if, on hold-out-independent development days, the gridded diagnostics (convergence, moisture flux convergence, trough position) add information the point diagnostics lack, judged by a pre-registered comparison written before the pilot starts. No accuracy claim is made from the pilot itself.

## Approval needed

1. A gridded allowance (proposed 900 weighted/day, on demand, no schedule).
2. Option B grid and variable list as above.
3. A 30-day pilot window.
