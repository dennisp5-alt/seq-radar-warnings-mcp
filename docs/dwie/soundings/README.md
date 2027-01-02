# IGRA2 soundings: one bounded acquisition, 1 Jan 2027

**Approval:** the owner, in the 1 Jan 2027 acceptance review (item 3).

**Run:** dwie-probe run 53083641722, task `igra2`.
- Requests: 3 (the y2d directory listing plus one file per station).
- Downloaded: 1.11 MB zipped (about 1.2 MB with the listing), booked in the archive ledger.
- The approval switch was turned off again straight after the run.

**Storage:** the files are kept unmodified in `igra2-20270101T0341Z/`, together with:
- the HTTP headers (`Last-Modified`, `ETag`);
- the source URLs;
- SHA-256 checksums;
- `SOURCE.json`, which records the citation (Durre et al. 2016, NOAA NCEI), the licence (NOAA open data) and the approval.

**Verification:** `node tools/dwie/igra2-verify.mjs docs/dwie/soundings/igra2-20270101T0341Z` writes `VERIFICATION.json`.
- No network is used.
- Only soundings with nominal dates on or before 10 Dec 2026 are read. Later soundings (the sealed hold-out period) are counted from their header lines only; their values are not read.

## Findings

| | Brisbane Airport (ASM00094578) | Charleville (ASM00094510) |
|---|---|---|
| Soundings examined (≤ 10 Dec) | 422: 1 Jan – **30 Jul 2026 only** | 344: 1 Jan – 10 Dec 2026 |
| Flights (nominal) | 00Z and 12Z (about 09:15 and 21:15 AEST releases) | 00Z only (about 09:14 AEST) |
| Release known | 99.3 % | 98.8 % |
| Release − nominal | median −45 min (range −45 to +27) | median −46 min |
| Reaches 200 hPa | 99.5 % | 99.4 % |
| Station elevation (hypsometric check) | 5 m (5–95 %: 1–9 m) | 305 m (300–309 m) |
| 1000 hPa present | 99.8 % | 0 % (below ground, correctly absent) |
| Below-ground levels with data | 0 | 0 |
| Header NUMLEV = parsed levels | all | all |

1. **Parser defect, now fixed.** IGRA2 records the *nominal* date. A 00Z flight released at 23:14–23:18 UTC belongs to the **previous** day, but the parser used to put it on the nominal day, 24 hours late.
   - It affected 337 of 344 Charleville soundings and 210 of 422 Brisbane soundings.
   - Any match between a sounding and a model time would have been off by a day.
   - `releaseUtc()` now places the release within 12 hours of the nominal hour. This is tested on a real excerpt.
2. **Header metadata is now kept:** the raw header line, NUMLEV, data source codes, level types (standard, surface, tropopause) and elapsed time.
3. **Height reference.** IGRA2 gives geopotential height above mean sea level (ASL).
   - The surface level almost never has a height (Brisbane 0 %, Charleville 0.9 %).
   - Heights above ground (AGL) therefore need the station elevation, which is not in the data files.
   - The hypsometric estimates (5 m and 305 m) are consistent with an ASL reference. Use the IGRA2 station list for the authoritative elevation.
4. **Brisbane has a gap.** The Brisbane y2d file (last modified 28 Dec 2026) contains **no soundings after 30 Jul 2026**. Charleville runs to 27 Dec. Possible causes are a data-transmission gap or a station identifier change; this cannot be settled without the IGRA2 station list (about 3 MB, not fetched). Until it is, Brisbane soundings cannot check model profiles from August 2026 onwards.
5. **File names change each year:** `beg2021` until 2025, `beg2026` now. The fetch reads the directory listing first, so the name is never guessed.

## Brisbane gap after 30 Jul 2026: UNRESOLVED (1 Jan 2027)

- **Cause unknown.** The IGRA2 station list (28 Dec 2026) still lists BRISBANE AERO ASM00094578, with a last year of 2026 and no replacement identifier (`STATIONS.json`). The y2d file stops at 30 Jul 2026.
- **Possible explanation, not verified.** NCEI says IGRA 2.2 added real-time BUFR streams to fill gaps for stations that switched to BUFR reporting, and it archives the raw NWSTG Global Upper Air BUFR stream (2017 to present, updated daily). A reporting-format change is one possibility. Only the raw BUFR archive or the Bureau could confirm it.

### Free alternatives found in documentation (nothing retrieved)

| Source | What it is | Status |
|---|---|---|
| NOAA NCEI raw upper-air BUFR streams | The original messages behind IGRA 2.2 | NOAA open data. Would need a BUFR decoder and a new, separately approved bounded fetch |
| College of DuPage (weather.cod.edu) YBBN text soundings | Third-party decoded GTS soundings | No data licence stated. Pages found date from 2025 to Jan 2026 only; whether it holds post-July data is unknown. **Not suitable as an evidence source without terms** |
| NOAA aircraft (AMDAR) profiles at YBBN | Aircraft ascents and descents | Access to AMDAR data is generally restricted. Not pursued |
| The Bureau | The operator of the station | Would have to be asked. No paid service started |
