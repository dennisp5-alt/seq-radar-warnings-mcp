# Tropical screen — historical case research programme (Phase 5G)

Status: **designed, not started**. No historical forecast has been retrieved or inspected for any case below. Roles are fixed here, before any outcome is looked at, and this file is append-only (changes are new dated sections).

## Purpose

Find out how the experimental tropical environment screen (`dwie/tropical.js`) behaves across successive model cycles before known Coral Sea tropical cyclones and before cases that did not develop. It is not a validation of a cyclone detection system. No result from this programme may be described as skill until the evaluation cases are assessed once, after all choices are frozen.

## Role rule (fixed 16 Dec 2026, before inspection)

Chronological split by Australian tropical cyclone season (1 Nov – 30 Apr):

| Role | Seasons | Use |
| --- | --- | --- |
| Development | 2021–22, 2022–23 | thresholds, screen wording, persistence rule may be adjusted |
| Evaluation | 2023–24, 2024–25 | assessed once, after the development choices are frozen; no tuning afterwards |
| Excluded | 2025–26 onward and every date from 12 Dec 2026 | the second because it is the sealed DWIE hold-out (Phase 7) |

## Candidate positive cases (box 10–40 °S, 135–165 °E)

Named from general knowledge; formation and decay dates must be taken from the BOM best-track before any forecast is retrieved, and only those dates are read from it at selection time.

| Case | Season | Role |
| --- | --- | --- |
| TC Seth | 2021–22 | development |
| TC Gabrielle | 2022–23 | development |
| TC Jasper | 2023–24 | evaluation |
| TC Kirrily | 2023–24 | evaluation |
| TC Megan | 2023–24 | evaluation |
| TC Alfred | 2024–25 | evaluation |

## Negative cases (no development)

Equal number per season, chosen by rule: the 1st and 15th of each month December–March on which the best-track shows no tropical cyclone in the box and none within the following 10 days. Roles follow the season rule above. Selection reads only the best-track existence test, never a forecast.

## Data required and current blocker

- Original forecasts for each case, several cycles before formation (lead 1–10 days), from at least two independent families. **Reanalysis must not substitute for forecasts.**
- ECMWF open data and NOAA NOMADS keep only recent runs (about 70+ days, checked 16 Dec 2026), so none of these cases is available there. NCEI's GFS archive is blocked by the workspace allowlist and is not worked around.
- Possible routes, each needing approval: an archived-forecast service (e.g. Open-Meteo's historical forecast data, whose lead structure must first be confirmed to be true multi-lead runs, not stitched short-range data); TIGGE (research licence). Resource cost to be estimated against the 1,500/day budget before any request.

## Method once data exists

1. For each case and cycle: `findLows` → `classifyTropical` on the 0.25° crop, unchanged screen thresholds (`TROPICAL_SCREEN`, status exploratory).
2. `tropicalEvolution` across cycles; record first cycle with a persistent signal in ≥ 2 independent families, lead at that cycle, positional drift, missing cycles.
3. Development cases only: adjust wording or thresholds; every change is a new screen version with its own id.
4. Freeze the screen version; run the evaluation cases once; report hits, misses and false alarms with actual sample sizes (6 positives is far too few for skill statistics).

## Limits

The screen uses broad-scale fields only. It does not detect a cyclone, estimate intensity or issue warnings. Official BOM warnings remain the authoritative layer.
