# Radar archive: permissions and feasibility (research only, 1 Jan 2027)

Nothing was downloaded. The cell-tracking prototype (`dwie/cells.js`) is still evaluated on synthetic scans only. There is no operational radar tracking.

| Source | Access | Licence and permission | Fit for DWIE stage H validation |
|---|---|---|---|
| **Australian Unified Radar Archive (AURA), Operational Radar Dataset.** Built by the Bureau, the ARC Centre of Excellence for Climate Extremes (CLEX) and NCI, about 20 years, about 50 radars | Open portal at NCI (THREDDS project `rq0`), updated daily. Level 1 (volumetric) and level 1b (quality-controlled) files, one zip per radar per day | Released for **research and education** use. The licence for the collection is **not confirmed from the primary record**. A derived subset (Rainfields 3 radar QPE under `rq0`) is reported by a third party as CC BY-NC 4.0 | Technically suitable: single radar-days can be fetched, with no need for the whole archive. Level 1b is quality-controlled, which reduces clutter false alarms |
| **Australian Research Radar Archive** (NCI) | NCI | CC BY-NC-SA | Research radars and voyages, not the SEQ operational network. Not needed |
| **Bureau real-time radar data** | Registered User service (paid) | Bureau data licence agreement | Not used. The app keeps linking to the Bureau's public radar pages |
| **Bureau storm archives** (Severe Storms Archive, Storm Confirmation) | Public pages | Bureau copyright | For choosing events by hand after the hold-out is opened under the protocol. Not acquired |

## What a validation would need (if approved)

1. **Confirm the licence** from the NCI catalogue record for the operational dataset, and record it in a `SOURCE.json`.
   - A non-commercial licence fits research-only validation in CI.
   - It does not allow redistributing radar data inside the app.
2. **Scope:** a few radar-days for the SEQ radars (Mt Stapylton, Marburg), chosen from dates on or before 10 Dec 2026 (evidence rule).
   - Each radar-day is one size-capped file.
   - Processing runs in CI only: low-level reflectivity is extracted to a small grid, and only that summary is kept.
   - **Never on the phone.**
3. **Verification truth:** an independent reference is needed, for example the Bureau's storm reports or a published cell-tracking data set.
   - Tracks from the same tracker cannot verify themselves.
   - Report POD, FAR, CSI, centroid error and motion error, with the sample size.
4. **Not produced at any stage:** hail-size estimates (MESH or similar), forecast tracks, arrival times, operational alerts.

## Decision needed

Approve confirming the AURA licence and a bounded, size-capped download of named radar-days (the number of days and the byte cap to be set by the owner). Until then, stage H stays synthetic.

## Update (1 Jan 2027, evening): licence evidence, still no downloads

Several independent peer-reviewed data statements say the AURA collections are **CC BY-NC 4.0** (attribution, non-commercial):
- the operational level 1b data (DOI 10.25914/5f4c85732ee80), as cited by a Zenodo dataset by Brown et al.;
- the level 2 dataset (DOI 10.25914/JJWZ-0F13; Soderholm, Louf, Brook, Protat and Warren 2022), as cited in QJRMS 2025 and JGR 2025.

The NCI catalogue record itself could not be opened from this workspace, so the wording is not yet confirmed from the primary record.

**What this means for DWIE (assuming the primary record says the same):**
- **Research validation in CI:** fits the licence, with attribution to the Bureau, NCI and the dataset authors. The app is free and not sold, but "non-commercial" should still be confirmed against the owner's plans.
- **Redistribution:** radar-derived content must not be redistributed in the app or in public artifacts without checking non-commercial compatibility. The workflow would keep only summary statistics, and would upload nothing public.
- **Technical fit:** level 2 (rain rate and convective classification, 1 km grid, 150 km radius, per radar per day) is small enough for a bounded pilot. Level 1b volumes are larger.

**Still needed before any download:** the owner's separate authorisation, and confirmation of the licence from the NCI record.

## Correction (1 Jan 2027, 20:xx AEST): the licence is NOT confirmed

- **A citation was wrong.** One of the data statements used above (Zenodo, Brown et al.) cites DOI 10.25914/5f4c85732ee80 for AURA level 1b. That DOI's own metadata record (DataCite, harvested by Open Polar) is the **Australian Research Radar Archive** (CPOL, CP2 and OceanPOL research radars), under **CC BY-NC-SA 4.0**. It is not the operational archive. That statement is therefore not evidence for the operational dataset's licence.
- **Remaining secondary evidence:** journal data statements (QJRMS 2025, JGR 2025) give **CC BY-NC 4.0** for the AURA level 2 dataset (DOI 10.25914/JJWZ-0F13).
- **No primary record yet:** the operational level 1 dataset (DOI 10.25914/5cb686a8d9450) has no licence found in any primary record. The NCI catalogue pages could not be opened from this workspace.

**Status:** unconfirmed. **No radar data may be requested** until the NCI catalogue record for the specific collection (level 1b or level 2) is read and recorded.
