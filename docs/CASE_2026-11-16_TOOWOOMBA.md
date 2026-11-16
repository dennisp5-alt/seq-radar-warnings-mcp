# Case study: Toowoomba thunderstorms, Monday 16 November 2026

**Label: local reported event.** Measured facts (BOM stations), third-party readings (WeatherMation),
eyewitness reports (the app owner) and BOM warnings are kept separate. Data file:
`cases/2026-11-16-toowoomba.js`. Fixtures: `test/fixtures/cases/`.

## The forecast, as archived before the event
Same-day assessment, issued 05:30 AEST (archived 2026-11-15T19:30:32Z). It used ECMWF's 06 UTC run and the
GFS and ICON 12 UTC runs from 15 Nov.

| Hazard | Class |
|---|---|
| Thunderstorm development | 2/3 Elevated potential |
| Organised severe storms | 2/3 Elevated potential |
| Large hail | 0/3 Limited evidence |
| Damaging wind | 2/3 Elevated potential |
| Heavy rain | 1/3 Some supportive ingredients |
| Confidence | Moderate |
| Archived peak block | 06:00–12:00 AEST |

There was no next-day record, because the archive started on 15 Nov after the 11:00 slot had passed.

**Replay.** The engine was re-run on those exact runs (Open-Meteo single-runs API) and reproduces the
archived classes exactly. It therefore shows the classes of each block in that forecast:

| Block (AEST) | Development | Organised | Hail | Wind | Rain |
|---|---|---|---|---|---|
| 05–06 | 0 | 0 | 0 | 0 | 0 |
| 06–12 | 2 | 2 | 0 | 2 | 1 |
| 12–18 | 2 | 2 | 0 | 2 | 1 |
| 18–24 | 1 | 1 | 0 | 1 | 1 |

## What happened
**Measured** (BOM stations, feed issued 18:21 AEST, readings to 18:00):
- **Wellcamp Airport:** gust **91 km/h at 15:52**, which meets BOM's 90 km/h severe-wind threshold. A 5 °C fall and rain onset came with it.
- **Toowoomba:**
  - wind change and a 2.8 °C fall at 14:46;
  - main storm from 16:03, with gusts to 72 km/h and **10.8 mm between 16:00 and 16:10**;
  - 11.0 mm since 9 am by 16:15.
- **Gatton:** 14.8 mm in an hour (15:00–16:00).
- **No station** reached 30 mm in an hour. No station measures hail.
- **Convective signatures** (a fall of at least 4 °C with a gust of at least 50 km/h): Wellcamp 15:56, Toowoomba 16:05.

**Third-party station:** WeatherMation USQ Toowoomba at 16:16:24 recorded 10.6 mm since 9 am, 17.9 °C and 81.8 % humidity. Its 933.9 hPa is station-level pressure. This is consistent with BOM Toowoomba's 11.0 mm. The screenshot's −20 °C soil reading is flagged as implausible.

**Eyewitness** (times not given, so none is used for timing):
- **First storm:** frequent thunder and hail estimated at 40–45 mm, sparse, lasting several minutes. The strongest activity passed to the south.
- **Second storm:** very heavy rain with strong driveway runoff, no water entering the house, and smaller hail. Apparent east-to-north-east movement, not radar-verified.

**Warnings** (warning evidence, not proof): BOM Severe Thunderstorm Warnings naming Toowoomba from 13:10 AEST, updated through 16:52.

## Assessment
| Hazard | Forecast | Observed | Result |
|---|---|---|---|
| Thunderstorms | Elevated | Eyewitness, plus station signatures | **Hit** |
| Severe storms | Elevated | Measured 91 km/h; eyewitness 40–45 mm hail | **Hit** |
| Damaging wind | Elevated | Measured 91 km/h at Wellcamp | **Hit (measured)** |
| Large hail | Limited evidence (0) | Eyewitness 40–45 mm | **Miss** (eyewitness-based) |
| Heavy rain | Some ingredients (1) | No station ≥ 30 mm/h; a 10.8 mm 10-minute burst | Consistent with the measured criterion; short bursts are not captured |
| Timing | Peak 06–12 | First measured severe gust 15:52 | **Late by 3.9 h** after the peak period ends |

## Why
1. **The peak period was a tie-break.** The 06–12 and 12–18 blocks were equal at Elevated potential. The archive kept the earliest. *Fixed going forward:* every block is now stored, and ties are shown.
2. **The hail class was held at 0 by the lapse-rate gate.**
   - The afternoon freezing level was favourable everywhere: 3.1–4.3 km above ground.
   - The 700–500 hPa lapse rates were 5.1–6.9 °C/km. When a lapse rate exists, it alone sets the hail-growth class, and a low freezing level can only lower it.
   - Only GFS crossed 6.5 °C/km (hail class 1), so the second-highest consensus was 0.
3. **The heavy-rain class rested on two models.** ICON supplies no precipitable water. The ECMWF (2) and GFS (1) consensus was 1.
4. **Measured rain was a short, intense burst.** The one-hour proxy was not met. Model point rain 09–18 AEST was ECMWF 10.3, GFS 1.9 and ICON 15.8 mm, against 11.0 mm observed. That comparison is provisional: the rainfall day closes 09:00 on 17 Nov and is scored then.

## Proposal tested, not adopted
"Hail environment uses the better of the lapse-rate and freezing-level classes" would give hail 2 on 16 Nov, a hit. It also raises the morning block, which had no observed hail. One case cannot show the false-alarm cost, so it is recorded and will be re-evaluated as cases accumulate. No threshold was changed.

## Not scored
- The Phase 6 storm-environment map was built after these storms.
- Eyewitness times are not used for timing.
- One case cannot establish skill.
