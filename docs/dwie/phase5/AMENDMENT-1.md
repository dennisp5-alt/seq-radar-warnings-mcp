# Phase 5 completion report — Amendment 1 (append-only, 16 Dec 2026)

Recorded 16 Dec 2026 ~11:30 UTC at the start of Phase 6. The original report (Claude Doc "DWIE Phase 5 completion report", https://claude.ai/artifact/6LwYVLT4pbWquV1BPH3G7y) is not rewritten; this amendment is appended to it and kept here.

## Sections 10–13

The report was written section by section. Sections 10–13 were held back until Christmas v4 existed and were filled at about 11:15 UTC on 16 Dec, after v4 was frozen (11:11:39 UTC). A copy reviewed before then lacked them. Their content (gridded readiness, outstanding observational integrations, tropical evolution and the historical case programme, Christmas continuation) stands as written in the report and is summarised in the reconciliation below.

## Verified final state of Phase 5

| Item | Value | Evidence |
| --- | --- | --- |
| Final Phase 5 commit | 5cc0c15a664b94e1918961a8bbbd20585c347bac (dwie/phase5 HEAD, 16 Dec 11:13 UTC) | `git rev-parse github/dwie/phase5` |
| Baseline branch | baseline/dwie-phase5-2026-12-16 = 5cc0c15 | pushed 16 Dec |
| Clean-install tests | 485 / 485 pass (`npm ci` from package-lock.json, node v22.23.5, fresh worktree at 5cc0c15) | test run 16 Dec |
| Ledger head | 7c8e695d555c1a2e35c31e6810399e32ff9f22bf ("settle actions:49782884563:target_ens2:1", 11:11:20 UTC) | dwie-ledger branch |
| Open reservations | 0 | 10 of 10 settled |
| Abandoned reservations | 0 | |
| Spending halt | none (no `halt` in the ledger document) | |
| 16 Dec DWIE consumption | 522 weighted actual, 532 reserved, 3 runs | ledger day 2026-12-16 |
| Rolling-hour peak, 16 Dec | 296 reserved / 292 actual (target_ens2 11:11 UTC, alone in its window); window ending at target_ens1 was 234 / 230 | `rollingHourAudit` on the ledger |
| Archive | 9,520,108,393 bytes used of 20 GB; no Phase 5 downloads | ledger archive block |

## Christmas 16 Dec checkpoint

Complete. Christmas v4 exists and was independently frozen before any BOM product was consulted.

- Frozen 2026-12-16T11:11:39Z; investigation-v4.json SHA-256 b6c7dfc117fc92f92f50e008bb7ba84222492d6b79dc867094c6aa781585e414; investigation-v4.md SHA-256 694abeb5d4d1c73baeb5a5e63f0af72c0e76fb2964836c89daedd7717c64d3a9; builder tools/dwie/target-investigate.mjs SHA-256 1a4f3b15e563e30b56f7c271c374815817b4a17ed447133baecf51bf01aefc85; FROZEN.json entry with `bom_retrieved_before_freeze: false` and `external_claims_read_before_freeze: false`.
- AI ensemble retrieval: complete. AIFS ENS, AIGEFS and WeatherNext 2 (research) all returned the 16 Dec 00Z cycle (run actions:49782884563).
- Model cycles: all 16 Dec 00Z except IFS ENS, 15 Dec 18Z (00Z not yet on Open-Meteo at 10:07 UTC). Recorded in v4's warnings.
- BOM comparison: pending (docs/dwie/christmas/bom-comparison-v4.json); no BOM product covering 25 Dec was retrieved.

Input manifest (as recorded inside v4):

| Role | File | SHA-256 | Bytes |
| --- | --- | --- | --- |
| target definition | docs/dwie/targets/tgt-christmas-day-2026-5d7403fc.json | d06b66e7f18b51699b0dc400507452727ce3df70fc582f8f4b94cb9abf77a921 | 761 |
| previous frozen version | docs/dwie/christmas/investigation-v3.json | 3b016ff15a994bfaaa3c7f18ef5f5977311f7166ac5fd26e7af5e1ad23684010 | 203,871 |
| deterministic raw | docs/dwie/live/target-tgt-christmas-day-2026-5d7403fc-raw-202612161001.json.gz | 2060f5eb74d2e2460f8b6f6fcb4437cb23ac9e7d9da4a654efdc18a013f3e8f3 | 13,476 |
| deterministic summary | docs/dwie/live/target_det-202612161001.json | 32583efbb89d5e98ced1a4ec6fbbe916297027bb6521d6d62a2e0f0b6f1af82b | 31,343 |
| ensemble raw (set 1) | docs/dwie/live/target-tgt-christmas-day-2026-5d7403fc-ens-raw-202612161007.json.gz | 9cfb2e12fdb28815f1e3f74650c03262c3bd8a56e5e5dc4a11c9d9ba598820d7 | 63,679 |
| ensemble summary (set 1) | docs/dwie/live/target_ens1-202612161007.json | c1dd3877110f6da2a0374ed6829a6b3c5dd516972e01393cfe7734504895d83d | 86,690 |
| ensemble raw (set 2) | docs/dwie/live/target-tgt-christmas-day-2026-5d7403fc-ens-raw-202612161111.json.gz | b47f02441c519ba9455f41a19a4798303887840588e4aaadec19acb287e7dff7 | 45,043 |
| ensemble summary (set 2) | docs/dwie/live/target_ens2-202612161111.json | 6662d8f7afa9e7dee0e8eb4309e7fe5bf18a84c408c818544295618dceea591e | 86,764 |

## Cost reconciliation (corrections)

| Component | Exact weight from URLs | Reserved | Actual (ledger) |
| --- | --- | --- | --- |
| target_det | 24 | 26 | 24 |
| target_ens1 | 206 | 210 | 206 |
| target_ens2 | 292 | 296 | 292 |
| Total | 522 | 532 | 522 |

Corrections to the report:

1. Section 13 states "534 reserved". The correct figure is **532** (26 + 210 + 296).
2. Section 21 item 7 states "about 526 weighted calls". The exact figure is **522 actual** (equal to the URL weights), with **532 reserved**. 526 was an approximation and is withdrawn.
3. Section 2 states 485 tests; confirmed by the clean install above.
