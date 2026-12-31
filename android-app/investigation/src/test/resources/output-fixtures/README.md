# Output-level fixtures (Acceptance Review 1)

Exports made by engine 1.0.0 (schema `inv-1`), before the C1–C10 corrections. They are **outputs**, not raw feeds: the cached
Worker payloads behind them cannot be reconstructed from them, and the tests never try to. They are used to prove that the
export audit (`ExportAudit` in the tests) detects the defects found in review, and that the corrected engine's output of the
same 14:10 raw capture passes the same audit.

| File | Made | Snapshot reference |
|---|---|---|
| `2026-12-27T0410Z-toowoomba-deep-engine-1.0.0.json` | CI golden file from the frozen raw capture `captures/2026-12-27-toowoomba/` | 2026-12-27T04:10:00Z (14:10 AEST) |
| `2026-12-27T0724Z-toowoomba-deep-phone-engine-1.0.0.json` | Exported by the owner from the staging app on the phone | 2026-12-27T07:24:32Z (17:24 AEST) |

The phone export contains no coordinates, device or account data (checked by the privacy test).
