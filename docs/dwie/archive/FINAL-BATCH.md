# Final archive batch: manual procedure (not scheduled)

Approved plan (owner, 14 Dec 2026): ECMWF through 24 Dec (all issuances, night steps, native steps) and GFS 7 am on
15, 17, 19, 21 and 23 Dec. The 14 Nov GFS runs are NOT recovered. The batch itself needs a separate go-ahead.

1. **Wait for the runs.** The last run needed is ECMWF 18 UTC 23 Dec, published about 10:30 am AEST on 24 Dec.
   The workflow skips any run less than (publication delay + 1 h) old.
2. **Recheck retention** (header-only): dispatch `dwie-probe.yml` with task `retention` and confirm 200s back to
   at least 11 Dec for both ECMWF and GFS.
3. **Dry run** (downloads nothing, reads the durable ledger):
   `gh api -X POST repos/dennisp5-alt/seq-radar-warnings-mcp/actions/workflows/dwie-archive.yml/dispatches -f ref=dwie/phase3 -f inputs[batch]=final-dry -f inputs[parts]=B,C -f inputs[c_days]=2026-12-15,2026-12-17,2026-12-19,2026-12-21,2026-12-23 -f inputs[max_batch_gb]=9.5 -f inputs[dry_run]=true`
   Check the projection: about 35 runs, about 9.2 GB, against the remaining allowance.
4. **Real batch**: the same with `inputs[batch]=final` and `inputs[dry_run]=false`. The workflow then:
   - reserves the cap in the `dwie-ledger` branch first (fail closed);
   - reserves bytes before every request, never overwrites an asset, records checksums;
   - settles the actual bytes.
5. **Afterwards**: check `node tools/dwie/ledger-cli.mjs status` (or `ledger.json` on `dwie-ledger`) shows no open
   reservation, and that total use is at or below 20 GB. The contingency (about 1.26 GB) is not to be used for
   anything else.
