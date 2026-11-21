# Case: storm reporting on the Now screen, Saturday 21 November 2026 (repair 0.17.2 / Android 0.7.2)

**Label: reporting defect review.** This is about what the app said, not about whether a storm occurred. No
outcome is claimed and no forecast rule, threshold or weight was changed.

## What the app showed (about 2:44 pm AEST)
Toowoomba: "Possible shower", BOM forecast issued 11:43, max 24°, 40% chance of rain.
- "BOM does not mention thunderstorms."
- "No storm ingredients in the models for this period."
- "Experimental assessment: some ingredients for organised storms, but not a strong setup."

## Source of each statement (traced in code and the D1 archive)
| Statement | Produced by | Inputs |
|---|---|---|
| Possible shower, 24°, 40% | `bomforecast.js` `parsePrecis` → `glance.js` `bomLine` | BOM town forecast IDQ11295, area QLD_PT021 (Toowoomba): `precis`, `air_temperature_maximum`, `probability_of_precipitation` |
| Issued 11:43 | `glance.js` `bom_issued_local` → `GlanceCards.kt` | IDQ11295 product `issue-time-local`. It belongs to the town product. The district product's issue time was not read. |
| "BOM does not mention thunderstorms." | `glance.js` `bomLine` | `storm_mentioned = /storm/i.test(precis)`: the **town précis only** |
| "No storm ingredients in the models for this period." | `glance.js` `describePart` (whole of today, from the current hour) | ECMWF, GFS, ICON at the **Toowoomba grid point only**: any hour with CAPE ≥ 500 J/kg **and** rain ≥ 0.5 mm |
| "Experimental assessment: some ingredients…" | `/api/severe` `daily[].levels.organised = 1` → `GlanceText.stormLines` | ECMWF, GFS, ICON **and UKMO**, six points (Toowoomba, Dalby, Millmerran, Warwick, Gatton, Ipswich), CAPE ≥ 250 J/kg for class 1, shear, lift (rain or 700 hPa ascent), cap, two models must agree at the same point and hour |

## Evidence
**BOM, archived** (`bom_forecasts`, issue 03:10 AEST 21 Nov, captured at 06:00). The town forecast and the district forecast came from the same request:
- Town (Toowoomba): "Possible shower." 24°, 40%. `storm_mentioned = 0`.
- District (Darling Downs and Granite Belt, QLD_PW013): "Partly cloudy. High chance of showers over the Granite Belt, medium chance elsewhere. **The chance of a thunderstorm during this afternoon and evening.** …"

The 11:43 issue was not archived, because captures are at 06:00 and 18:00 AEST. **Live confirmation:** the staging end-to-end run on this branch (live BOM data through the local Worker, about 3:16 pm AEST) read the district forecast **issued 11:43:38 AEST**, the issue current when the screenshots were taken. It said: "The chance of a thunderstorm in the afternoon and evening." With this repair, the Now screen in that run showed:
- "BOM Toowoomba town forecast (issued 3:10 pm): “Mostly clear.” Thunderstorms not mentioned."
- "BOM Darling Downs and Granite Belt district forecast (issued 3:15 pm): “The chance of a thunderstorm.”"
- the town/district explanation, the routine check ("limited storm support at this grid point … does not rule out storms") and the experimental assessment (class 1, most support near Toowoomba, Dalby, Millmerran, Warwick, Gatton), followed by "Why these differ" and "Official warnings: none found for Toowoomba in the BOM feeds checked at 3:26 pm …".

**Experimental assessment, archived** (`severe_assessments`, d0 issued 05:30 AEST):
- Classes: development 1, organised 1. Peak block 12:00–18:00. Confidence Moderate.
- Strongest evidence per model: UKMO 1020 J/kg at Toowoomba (15:00), ECMWF 800 at Millmerran (14:00), GFS 600 at Warwick (17:00), ICON 40 at Dalby.
- The old app rule baseline (CAPE ≥ 1000 with rain, 11:00–20:00 at the centre) was met (`baseline_app = 1`).

## Findings

**Confirmed defects**
1. **District thunderstorm wording discarded from the storm statement.** The district text was retrieved and passed to the app (`district_text`), but the storm line used the town précis alone. The app said "BOM does not mention thunderstorms" while the district forecast in the same payload said "The chance of a thunderstorm during this afternoon and evening". *Fix:* `storm_sources` reports the town and district separately, quoting BOM's own sentences with each product's issue time. Example: "town does not mention, district does; the district forecast covers the whole district".
2. **"No storm ingredients in the models" overstated a narrow test.** It meant "no hour at one grid point where ECMWF, GFS or ICON had both CAPE ≥ 500 J/kg and ≥ 0.5 mm rain". UKMO, which had 1020 J/kg at Toowoomba, is not part of this check. Neighbouring points are not sampled either. *Fix:* the wording is now "limited storm support at this grid point … does not rule out storms", and the models checked are listed.
3. **Partial instability data counted as full coverage.** One CAPE value from any model in the period made the "no ingredients" statement possible, even when other models had none. *Fix:* a model counts only when CAPE covers at least half the hours (the same rule as rain). Models without CAPE are named. With none, the line reads "Insufficient model data".
4. **Issue time shown without its day or age** ("issued 11:43"). *Fix:* "BOM Toowoomba town forecast · issued 11:43 am · 3 h ago", with the weekday when it is not today. The district line carries the district product's own issue time.
5. **No warnings line in the storm section.** The Now screen showed nothing when no warning matched, so a reader could not tell "checked, none found" from "not checked". *Fix:* "Official warnings: none found for Toowoomba in the BOM feeds checked at 2:40 pm. A general chance of thunderstorms is not a warning, and no warning does not mean storms cannot develop." If the feed could not be checked, the line says so.

**Legitimate differences, now explained (not defects in the algorithms)**
- The routine check and the experimental assessment measure different things: models, places, ingredients and thresholds all differ (table above). They can disagree without either being wrong. On the screen, a "Why these differ" line follows whenever the routine check is limited and the experimental class is 1 or more.

**Checked and found correct**
- Cache combination: the town and district products are fetched separately (edge cache 15 min). The glance is memoised for 10 min per area. No stale record is merged into a new one. Each line now shows its own product's time.
- Severe model combination: `combineModels` ignores null, so a missing model cannot pull the class down. One model alone cannot raise it. `insufficient_environmental_data` and `insufficient_hours` are reported, not treated as class 0.
- Model run and valid-hour alignment in the archive: run times present, none stale, all four models deterministic.
- Location: Kearneys Spring and Highfields resolve to the Toowoomba area (approximate location, rounded to 0.1°) and use BOM's Toowoomba town forecast. Oakey has its own BOM forecast. No suburb-level precision is claimed, and Samsung's suburb notification has no equivalent in BOM's products.
- AEST dates: today and tomorrow follow Brisbane time across the UTC date boundary, and BOM days are matched by their own dates.

**Not changed (by design)**
- `storm_mentioned` (town précis) stays the archived BOM baseline in `bom_forecasts` and `severe_assessments.baseline_bom`. Stage 3 and severe verification keep their meaning.
- No threshold, rule or weight changed. `ENGINE_MODE=shadow`. No BOM data reaches the engine.
- StormDesk was not modified. It reads `storm_mentioned` and the model text and keeps working, and its tests pass.

## Tests
`test/storm-reporting-21nov.test.js` (cases 1–15; 11 and 12 are on the phone in `SevereTextTest`). The phone tests are in `GlanceTextTest`, `BomForecastTest` and `NowScreenshotTest`. The staging end-to-end run checks the live BOM lines through the local Worker.
