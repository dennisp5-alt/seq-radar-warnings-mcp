# Method proposals M1 to M7: development and evaluation plans (PROPOSALS; frozen methods unchanged)

Status: 17 Dec 2026. None of these replaces a frozen method. The following are all unchanged:
- acc-align-1, ens-stats-1, evo-1, narr-1;
- report15-1, report15-2 and report15-3;
- candidate manifests;
- severe thresholds.

Each proposal would become a new method version, used only after owner approval. Any evaluative use would also need a
protocol amendment registered before P1 collection. Development uses only the development period, 15 Nov to 10 Dec. No
protected-period outcome is used to choose or tune anything.

Priority, as instructed: **M5 joint diagnostics → M6 profiles → M1 family weighting → M7 offshore comparison**, then
M2, M3 and M4.

| # | Proposal | New version | Kind | Prototype | Data cost |
| --- | --- | --- | --- | --- | --- |
| M5 | Simultaneous atmospheric diagnostics: CAPE, moisture (and shear, with profiles) at the same native step | joint-1 | Diagnostic presentation | `dwie/joint.js` (inactive) | 0 (frozen raw data) |
| M6 | Pressure-level profiles in target investigations | prof-1 | Data acquisition | `dwie/profileplan.js` (inactive) | PR-B 50.4/day for 2 places |
| M1 | Headline statistics weighted equally per independent family | ens-stats-2 | Aggregation (changes numbers) | Numbers in REPORT-AUDIT.md | 0 |
| M7 | Offshore pressure comparison: focus-day window plus whole period; linkage test before any inland attribution | offshore-2 | Diagnostic presentation and method | `offshoreAttribution` in report15v3 | 0 |
| M2 | Member-weighted family probabilities (pooled fraction) | ens-stats-2b | Aggregation (changes numbers) | Numbers in REPORT-AUDIT.md | 0 |
| M3 | Narrative agreement thresholds | narr-2 | Wording | NARR-2-PROPOSAL.md | 0 |
| M4 | Pooled member P10–P90 per family, from raw member data | ens-stats-2c | Aggregation (changes numbers) | none yet | 0 (raw already archived) |

## M5: joint-1 (highest priority)

- **Development:**
  - Per native step, co-located CAPE and 2 m dew point, plus 0–6 km shear and moisture depth once profiles exist.
  - Uses the **unchanged** severe thresholds (CAPE 250 J/kg, dew point 10 °C).
  - Reports:
    - the steps where both are supportive;
    - the co-occurrence share;
    - CAPE at its maximum together with the same-time dew point.
  - Missing values stay missing.
- **Prototype result** (frozen v4 raw data, Toowoomba, 25 Dec):
  - IFS: 7 of 8 steps both supportive; CAPE maximum 770 J/kg at 16:00 AEST with a dew point of 16.9 °C.
  - GFS: CAPE never reaches 250 J/kg.
  - AIFS and AIGFS: not evaluable, because the variables are not provided.

  This replaces the misleading "max of models" pairing removed in report15-3.
- **Evaluation:** presentation only, with no skill endpoint. Registered checks:
  1. a consistency test that joint values reproduce the separate daily maxima;
  2. an owner readability review.
- **Risks:** the frozen thresholds are generous (dew point 10 °C), so co-occurrence will often be high. The thresholds
  are not tuned here.

## M6: prof-1

See PROFILE-INTEGRATION-PROPOSAL.md. In short:
- costed options PR-A, PR-B (recommended) and PR-C;
- a separate `prof` task part, with the frozen det manifest unchanged;
- existing validated methods applied (blml-1, mdepth-1).

Evaluation: diagnostics as evidence only. Any scored use, for example a moisture-depth component, would need its own
amendment and the registered credit rule.

## M1: ens-stats-2, equal weight per independent family

- **Development:**
  - Headline maximum, minimum and rain median become the median of family medians, where each family's median comes
    from its own ensembles.
  - Effect on Toowoomba v4: maximum 24.8 °C instead of 25.8 °C; rain median 0.8 mm (unchanged).
- **Evaluation (would change numbers, so it is skill-relevant):**
  - A paired comparison of ens-stats-1 against ens-stats-2 on P1 only, with the registered endpoints (MAE for maximum
    and minimum temperature; Brier and AUC for 5 mm or more).
  - The registered credit rule applies unchanged: AUC +0.05, no increase in false-alarm rate, and a 90 % interval that
    excludes no improvement. The Holm adjustment applies if approved.
  - The minimum sample of 10 events and 10 non-events applies.
  - No E1 or hold-out use.

## M7: offshore-2

- **Development:**
  1. For each point and model, report the focus-day-window minimum beside the whole-period minimum, with both windows stated.
  2. Align by model cycle.
  3. Keep the scenario-level versus numerical classification.
  4. Never attribute inland rainfall to offshore pressure changes unless all four linkage items are present:
     - onshore moisture transport;
     - deep moisture;
     - inland lift;
     - a consistent trajectory.

     This is already enforced in report15-3. The items become assessable with profiles (M6) and gridded data (pilot,
     not approved).
- **Evaluation:** presentation and method consistency only, with no skill endpoint. The tropical evaluation seasons stay
  as registered.

## M2, M3, M4

- **M2** pooled member fraction: ecmwf 32.4 % (33 of 102), noaa 17.7 % (11 of 62), cmc 28.6 %. It is evaluated
  together with M1 under the same rule.
- **M3** narr-2: see NARR-2-PROPOSAL.md. Wording only.
- **M4** pooled P10–P90: needs member-level recomputation from archived raw data. It is evaluated by a reliability
  diagram and spread–error on P1 only.

## What is needed from you

For each proposal, one of:
- approve for development;
- approve for P1 registration;
- defer.

No proposal is active today.
