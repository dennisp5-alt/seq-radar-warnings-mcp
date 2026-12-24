# P1 low-cost programme: daily dispatch runbook

Owner approval 19 Dec 2026 13:00 AEST (`docs/dwie/phase7b/approvals.json`, key `p1_low_cost`): parallel research that must not delay the production app. Low-cost option only. Every run is dispatched by hand; there is no automatic schedule.

## What runs
- **Every day:** `target_det` (deterministic models, 00 UTC cycle), 24 weighted.
- **Mondays and Thursdays only:** `target_ens1` as well (ensemble set 1), 206 weighted. The weekdays are fixed in advance and are never chosen by forecast signal.
- **Average cost:** 82.9 weighted per day; peak day 230. Limits are unchanged: 1,500 per day, 300 per rolling hour, gridded 0, no paid services.

## The daily target (`tools/dwie/p1-target.mjs <issue day>`)
- Places: Mooloolah Valley and Toowoomba (registry coordinates), plus the three offshore points.
- Window: the four AEST days after the issue day. The fetch starts on the issue day.
- Hazards: general, heat, heavy rain, thunderstorms, tropical.
- This is the same configuration as the Christmas target the programme was costed on, so the measured weights apply. A test checks this.
- Cohort: P1 (issued on or after 25 Dec and targeting days on or after 25 Dec; `dwie/prospective.js`), assigned from the issue and target dates only.

## Each day (about 20:00 AEST, once the 00 UTC cycles are out)
1. **Checks:**
   - ledger: no open reservation, enough allowance left today;
   - production use below the guard (6,500 weighted). If the guard stops a run, record it; never bypass it.
2. **Save the target:** `node tools/dwie/p1-target.mjs <issue day>`, then commit the target file.
3. **Dispatch** `dwie-probe.yml` (ref `dwie/phase7b`) with `task=target_det` and `target=docs/dwie/targets/<id>.json`. On Mondays and Thursdays also dispatch `target_ens1`. Both together are 230, within the hourly limit.
4. **Freeze:** `node tools/dwie/target-investigate.mjs --target docs/dwie/targets/<id>.json --version v1 --det <raw>:<summary> [--ens <raw>:<summary>]`. This writes `docs/dwie/targets/<id>/` and its `FROZEN.json` (hash and time). Commit at once.
5. **Close:**
   - check the ledger shows the runs settled with no open reservation;
   - add one line to `LOG.md`.

## Never
- open the hold-out (Phase 7C is not authorised);
- read outcomes for protected dates, or classify anything except with the registered outcome classes later;
- retrieve a BOM forecast before a freeze;
- reconstruct a missed day retrospectively (a missed day stays missed);
- change frozen files;
- create an automatic schedule.

Production SEQ Weather work takes priority.
