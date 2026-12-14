# Extended validation: analysis plan

This plan follows the brief "Phase 2 acceptance and extended validation" from 11 Dec. Phase 3 is not approved, and nothing here feeds production.

## Data in hand (13 Dec)

- **Model archive:** release `synoptic-validation-archive`, 127 runs, complete, with no missing or partial runs. It holds the original forecasts, not analyses or reanalyses.
  - **ECMWF:** every run for all three issuances: previous day (6 pm), morning (7 am) and afternoon update (noon).
  - **GFS:** morning and afternoon update for 17 Nov–10 Dec. For 15–16 Nov it also has previous-day runs and 19 pressure levels (a superset of the 14 used elsewhere).
- **Download allowance:** 31.75 GB of the 40 GB one-off allowance used (ledger `validation-ledger.json`). No further downloads are planned.
- **Observations:** the app's own archive (D1 `obs_records` / `station_days`), 17 stations, 15 Nov onwards. Observations are read locally, and only error statistics are published.
- **Storm outcomes:** the verified outcome days (15 Nov–10 Dec, 4 confirmed local storms) and the radar record. 11 Dec stays pending.

## Steps (each committed separately, with its own checks)

1. **Verification table.** For each day, issuance, valid time and model, record the forecast against the observations:
   - surface temperature, dew point, mean sea level pressure, wind and gusts;
   - a terrain correction from model terrain to station height (the Toowoomba warm bias was traced to model terrain about 230 m too low).

   Issuance-aware throughout: no forecast is scored on a time before it was issued, and the night-time valid times are included.
2. **Partitions.** Development and validation sets are split by event, not by hour, so one storm day never sits on both sides.
3. **Feature detection.**
   - An inland trough counts only with supporting wind, moisture or temperature evidence.
   - Movement is kept apart from growth or decay.
   - Results are reported per feature with confidence intervals.
4. **Storm environment.**
   - Parcel buoyancy is reported in kelvin, kept apart from acceleration and integrated energy.
   - Hail-growth indicators are descriptive only. No thresholds are set from four storm days.
5. **Storm motion.** Both Bunkers solutions, the steering flow and Corfidi are kept separate, and checked against radar tracks where the radar record allows.
6. **Skill.**
   - POD, FAR, CSI, bias, timing and displacement, by issuance, model and terrain class, with bootstrap confidence intervals.
   - Feature ablation: remove one feature group at a time.
7. **Report.**
   - The extended-validation report, with the storage figures reconciled.
   - A section on what 25 days and 4 storms can and cannot support.
   - A comparison with BOM charts only where they were obtained legitimately or by hand.

## Compute

The analysis runs in GitHub Actions next to the release archive, so the 31.75 GB is not moved again. Only aggregate statistics and figures are committed.
