# Phase 6: storm-environment outlook map (experimental)

Service 0.11.0 · page `/storm-map?area=<area>` · data `/api/storm-map` · MCP tool `get_storm_environment_map`
· Android 0.4.0: Severe tab → **Map**

## What it shows
For each 6-hour block over the next 48 hours, and for today and tomorrow, the map shades the
**thunderstorm-environment class** for one hazard:
- organised severe storms (default)
- storm development
- large hail
- damaging wind
- heavy rain

The classes are the same four the Severe tab uses: Limited evidence (no shading), Some supportive ingredients,
Elevated potential, Strongly supportive environment.

The map is experimental guidance from model ingredients. It is **not a forecast that storms will occur, not
a probability, and not a warning**. Official BOM warnings in the feed appear above the map and take
precedence. Warning polygons are drawn when the feed supplies them; BOM's current CAP feed has none.

## How the data is aligned
- **Grid:** 0.5° from 29.0°S to 25.5°S and 150.5°E to 153.5°E (7 × 8 = 56 points, about 55 km apart).
  Every point is an exact ECMWF 0.25° grid point, and also falls on ICON's 0.125° grid as Open-Meteo serves it
  (measured offset 0 km in staging). GFS is used as the Severe tab uses it, "GFS seamless", which blends in
  a finer GFS grid (about 0.13°) that does not line up with 0.5°. GFS therefore uses its nearest cell
  (measured offset up to 8.3 km). Requests use `cell_selection=nearest`, because Open-Meteo's default may swap
  in a neighbouring land cell with a closer elevation; in the first staging run that moved ECMWF points
  by up to 28 km. The largest offset is reported for each model; CI checks ECMWF ≤ 1 km and GFS and
  ICON ≤ 10 km.
- **Same engine as the Severe tab.** At each point, every hour goes through the same `severe-core`
  ingredients, thresholds and hazard rules. There are no map-only thresholds; a test checks that map
  levels equal the engine's levels at that point.
- **Same valid hour.** Models are combined only at the same grid point and valid hour, using the
  existing consensus (second-highest of the models that have that hour). A period's class then needs the
  same 2-hour persistence as the Severe tab.
- **Model runs.** Each model's run time is shown. A run older than 18 hours is left out and named. A new
  run replaces the old one only when all four bands are stored, so a model is never half old, half new.
- **Agreement.** Tapping a point shows each model's own class and how many models reach the shaded class.

## How it is drawn
Values are interpolated bilinearly between grid points. Band edges sit halfway between classes, so a
boundary falls midway between differing points; missing points are skipped, never treated as zero. Rows
are placed in Web Mercator, matching Leaflet, so shading sits at its true latitude. The interpolation
code is exported and tested; the page runs the same function.

Grid points are about 55 km apart, so the map **does not resolve** local detail such as the escarpment,
sea breezes or individual storms. This is stated on the page.

## Cost and limits (free services only)
- **Open-Meteo:** each model's grid is fetched once per new model run, and no more often than every
  6 hours. That is about 56 locations × ~4.5 call units (45 variables) × 4 runs × 3 models ≈ **3,000
  of the 10,000 free daily calls**. Grid size and refresh interval are constants in `stormmap.js`
  (`GRID`, `MAP_REFRESH_MIN_HOURS`) if this needs to come down.
- **Cloudflare:** a separate 10-minute trigger (`5-55/10 * * * *`) does one small step per run: fetch
  one band of 14 points for one model, or rebuild the combined map once an hour. Page and API requests
  read the stored map. They build it themselves only if the stored copy is more than 2 hours old.
- **D1:** two tables, `storm_map_chunks` (the latest complete run per model, plus any run being fetched)
  and `storm_map_built` (one row). Older runs are deleted once a newer one is complete.

## First deployment
After deploying, the scheduled job needs about 2 hours to fetch all three models (12 bands, one per
10 minutes), then builds the map. It shows a partial map as soon as one model is complete (about 40
minutes). Until then the page and API say the map is being built.

## Tests
- `test/stormmap.test.js` (12 tests):
  - grid alignment and chunk coverage
  - engine equality at a point
  - measured grid offsets
  - consensus and agreement
  - periods with Brisbane and UTC bounds
  - stale or missing models left out and named
  - half-fetched runs never used
  - refresh order and the 6-hour gate
  - wrong-grid data ignored
  - the scheduled job end to end against a D1 stand-in
  - the interpolation and band edges
  - the page embeds the tested code
- Staging end-to-end: the real Worker runs its scheduled job against **live Open-Meteo** until the map
  is built. CI then checks grid offsets, today's date and UTC bounds, and screenshots the real page at
  412 × 892 (`storm-map-*.png` on the e2e release).
- Android: map URL, which links stay in the app, and the tab order (Simple, Technical, Map, Verification).
