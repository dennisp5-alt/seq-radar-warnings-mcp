# Christmas checkpoint, 22 Dec 2026: not run (suspended by the budget guard)

- Owner-approved checkpoint (21 Dec 08:24 AEST: "22 Dec run"), started 22 Dec 2026 20:05 AEST.
- Ledger check before dispatch: no open reservation; DWIE use on 22 Dec (AEST) 0 weighted; planned
  target_det (~26) + target_ens1 (~210), then target_ens2 (~296) an hour later.
- target_det (Actions run 51028901378) stopped itself before any request: `dwie/budget.js` refused because
  production's Open-Meteo use that day was 7,257 weighted, above PRODUCTION_HEADROOM_STOP (6,500). Weighted used 0;
  ledger unchanged. target_ens1 and target_ens2 were not dispatched.
- No new version was built or frozen (v4 remains the latest frozen version). No BOM forecast or outcome was
  retrieved. The guard and its limits were not changed or bypassed.
- Production use by tag on 22 Dec: severe 6,379, other 323, glance 236, candidate 197, outlook 53. Production's daily
  use has risen from about 3,600-4,700 (12-18 Dec) to 5,600-7,300 (19-22 Dec), almost all in `severe`.
- Next: the owner decides whether to skip this checkpoint or run it after the guard allows (the 22 Dec 00Z cycles
  will no longer be the latest by then). The 24 Dec checkpoint is subject to the same guard.
