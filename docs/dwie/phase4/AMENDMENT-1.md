# Phase 4 completion report — amendment 1 (append-only)

Date: 16 Dec 2026. The original Phase 4 report is not edited; this amendment corrects one figure.

**Correction.** The report's resource section said "Hourly peak: 241.6 of 300". That figure is the rolling hour ending at the `christmas_ens1` reservation (11:07:50 UTC), not the day's peak. The peak was the `christmas_ens2` run.

Reconstructed from the durable ledger (`dwie-ledger` at 4bb7011) with `dwie/ledgeraudit.js` (test-locked in `test/dwie-phase5.test.js`):

| Reservation (UTC, 15 Dec) | Run | Reserved | Actual | Runs in the 60 minutes ending here | Hour total at reservation | Hour total actual |
| --- | --- | --- | --- | --- | --- | --- |
| 10:44:23 | grid_audit | 12 | 11.6 | grid_audit | 12 | 11.6 |
| 11:07:08 | christmas | 40 | 24 | grid_audit, christmas | 51.6 | 35.6 |
| 11:07:50 | christmas_ens1 | 210 | 206 | grid_audit, christmas, christmas_ens1 | 245.6 | 241.6 |
| 12:11:14 | christmas_ens2 | 295 | 292 | christmas_ens2 only (the others left the window at 12:07:50) | **295** | **292** |

Each run's requests happened between its reservation and its settlement (7–12 seconds later), so request timing does not change the windows. **Neither reservations (peak 295) nor actual use (peak 292) exceeded the 300-per-hour limit.** The daily total (533.6 of 1,500) and every other figure in the report stand.
