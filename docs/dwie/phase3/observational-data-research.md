# Phase 3 — observational data access research (soundings, radar, satellite, lightning)

Status: research only. No bulk downloads, no scheduled collection, no costs incurred. Checked 14 Dec 2026.

## 1. Soundings — Brisbane Airport (WMO 94578, YBBN)

| Item | Finding | Evidence |
| --- | --- | --- |
| Location / elevation | −27.38, 153.10, 5 m | header of the College of DuPage (COD) decoded soundings |
| Release times | International schedule is 23 and 11 UTC (9 am and 9 pm AEST). Every search-indexed YBBN file we found is an 11 UTC flight; whether the 23 UTC flight still runs daily was **not verified**. | COD file names `YBBN.YYYYMMDD.11.txt` |
| Availability | Decoded text appears at COD shortly after transmission over the GTS; IGRA2 (NOAA NCEI) adds it within about a day ("recent" y2d files) | NCEI IGRA product page |
| Vertical resolution | GTS TEMP/BUFR: mandatory + significant levels (≈ 20–60 levels to 100 hPa). IGRA2 does not hold the 2-second high-resolution data | UCAR Climate Data Guide |
| Quality control | IGRA2 applies QC; it notes jumps from instrument and practice changes. COD text has no documented QC | NCEI |
| Missing levels | Significant-level sets vary flight to flight; layers with no humidity at the top are common | sample files |
| Licensing | IGRA2: NOAA open data, citation requested. COD text: third-party redistribution, no stated licence → research reading only, do not republish values. BOM's own aerological diagrams are on its aviation pages under BOM copyright | NCEI, BOM |
| High-resolution BOM BUFR | Exists for field campaigns via UCAR/EOL (southern stations, 2-second data), not Brisbane | UCAR EOL 552.016 |

**Access from this project.** The NCEI host is not on this workspace's network allowlist (refused, not worked around). WebFetch can only open COD files that a search has returned; the 9–10 Dec 2026 YBBN files were not indexed, so **no observed sounding was retrieved for 10 Dec** and the planned observed-vs-model profile comparison is outstanding. A GitHub Actions run could fetch the IGRA2 y2d file for 94578 (one file, about 1–2 MB) if approved; that is a single small fetch, not a scheduled collection.

**Rule enforced in code:** `dwie/soundings.js` (`labelProfile`) labels every profile. A profile is an `observed_sounding` only with a WMO id, a release time and a radiosonde archive (IGRA2, BOM, UWYO or COD) and no model name; anything else must name its model and is a `model_profile`. Tests cover the refusals.

**Timing problem for convection.** An 11 UTC (9 pm) flight samples the night after the afternoon storms; the useful pre-convective sounding is the 23 UTC (9 am) one. If 23 UTC flights are missing, the morning sounding cannot verify afternoon instability on most days.

## 2. Radar

| Item | Finding |
| --- | --- |
| Relevant radars | Brisbane Mt Stapylton (Doppler, S-band, −27.718, 153.240), Brisbane Marburg (Doppler), Gympie Mt Kanigan, and BOM now lists a Toowoomba radar |
| Real-time images | BOM PNG loops, also via anonymous FTP `ftp.bom.gov.au/anon/gen/radar/`, under BOM copyright and data-feed terms. Images are not measurements; automated retrieval would need to respect the BOM terms and the no-scraping rule |
| Volumetric archive | The Australian Operational Weather Radar Dataset (Level 1b, ~20 years, Bureau/CLEX/NCI) is hosted at NCI. The licence for that collection was **not confirmed** (other NCI collections are CC BY 4.0) |
| Cell tracking | Feasible offline on Level 1b volumes (Py-ART + TINT-style tracking). Compare observed cell motion to Bunkers (southern hemisphere: the left mover is the deviant supercell) and Corfidi upwind/downwind vectors from the model hodograph |

**Small archive feasibility.** One radar, one event day, 6-minute volumes ≈ 240 volumes × 5–15 MB ≈ 1–4 GB per day (estimate, not measured). That is too large for routine collection inside the current 20 GB ceiling, which is committed to model archives. A pilot would need a separate byte budget, e.g. 3 past event days from NCI (≤ 10 GB) after the licence is confirmed.

## 3. Himawari-9 satellite

| Item | Finding |
| --- | --- |
| Access | NOAA Open Data Dissemination on AWS, `noaa-himawari9` bucket, anonymous, no cost to the user; Full Disk every 10 minutes, archive to July 2015 |
| Licence | Produced by JMA; NOAA has rights to distribute it freely and openly |
| Volume | A full disk is 88 tile files per channel (earth2studio docs). A single channel cropped to SEQ needs only the overlapping tiles; estimated 2–6 MB per time step per channel (not measured) → ≈ 0.3–0.9 GB per day for one channel at 10-minute steps |
| Reliability | JMA suspended Himawari-9 operational use after an imaging failure on 11 Oct 2025 (Himawari-8 backup). The satellite in service must be recorded per image |
| Use | Cloud-top cooling (10.4 µm) for initiation timing; overshooting tops; no lightning sensor on Himawari |

## 4. Lightning

| Source | Access | Usable? |
| --- | --- | --- |
| Blitzortung.org | Raw data only for registered station operators; commercial use prohibited; explicitly not to be used for storm warning systems | **No** for this project |
| WWLLN | Licensed archive for research | Paid / agreement; not free |
| GOES GLM | Does not cover Australia | No |
| Himawari | No lightning mapper | No |
| BOM / Weatherzone (GPATS) | Commercial | No |

**Conclusion.** There is no free, licence-compatible Australian lightning archive. Use radar proxies instead (≥ 40 dBZ above the −10 °C level), clearly labelled as proxies.

## 5. What this means for Phase 4

- Soundings: one approved small fetch of IGRA2 94578 (y2d) through a dispatched workflow, then the observed-vs-model profile comparison for 10 Dec.
- Radar: confirm the licence of the NCI Level 1b collection, then a 3-event offline cell-motion study (separate byte budget).
- Satellite: a 1-channel, event-window crop (6 h ≈ 36 frames) for the same events.
- Lightning: none; proxies only.

None of these is started. Each needs its own approval.
