# Supplement 1, amendment A: PROPOSED (not frozen; awaiting owner approval)

This amendment does not change PROTOCOL-SUPPLEMENT-1.md or supplement-1.json. Their draft hashes in FREEZE.json stay
as recorded. If it is approved, it is frozen together with Supplement 1, and the record holds:
- the document hashes;
- the owner's approval;
- a timestamp.

## A1. Cohort eligibility (replaces the open question in S9)

- A forecast is in **P1** only if both conditions hold:
  - it was issued on or after 25 Dec 2026 00:00 AEST (24 Dec 14:00 UTC);
  - its target date is on or after 25 Dec 2026.
- A forecast is in **E1** if:
  - its target date is between 12 and 24 Dec 2026;
  - it was issued no later than 24 Dec.
- **X-XMAS cohort.** A forecast issued on or before 24 Dec for a target on or after 25 Dec belongs to the bridging
  cohort X-XMAS. The Christmas v1 to v4 series is in this cohort.
  - It is reported separately, with its issue and freeze times.
  - It is never pooled with E1 or P1.
- Assignment rules:
  - Cohort assignment uses only the issue time and the target date, never an outcome.
  - A record is assigned once. A later different answer is refused, not applied.
  - A record whose BOM forecast or warning text was retrieved before its freeze is ineligible.
- The rule is implemented in `dwie/prospective.js` and tested in `test/dwie-phase7b.test.js`.

## A2. Known human exposure

The owner and outside human investigators saw and discussed real weather during protected dates. This includes:
- the 16 Dec event;
- screenshots;
- forecaster posts, including Higgins Storm Chasing.

Accordingly:
- No claim is made that human participants are blind to hold-out weather.
- Blinding applies to the computational dataset:
  - protected outcome tables are not queried before Phase 7C authorisation;
  - candidate manifests are frozen (any change means a new candidate version);
  - no method, weight or threshold is tuned on protected outcomes, the 16 Dec event or screenshots.
- Any 7C report states this limitation next to the E1 results.
