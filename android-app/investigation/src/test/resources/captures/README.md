# Frozen real-world captures (regression fixtures)

Genuine Worker responses, stored unmodified, used only as test input for the Investigation Export Engine.

| Folder | Captured (UTC) | How | Contents |
|---|---|---|---|
| `2026-12-27-toowoomba/` | 27 Dec 2026 04:01–04:02 | Read-only GET requests to the production Worker | severe, atmosphere, BOM forecast, outlook, glance, today's forecast, observations (Toowoomba station), warnings |
| `2026-12-27-mooloolah/` | 27 Dec 2026 04:01–04:02 | Same | Same, with the Sunshine Coast Airport station and its warning area |
| `2026-12-27-series-toowoomba/`, `2026-12-27-series-mooloolah/` | 27 Dec 2026 09:23–09:24 | The stage D Worker (`worker/local-hourly-evidence`, ee41bdf) run locally on a CI runner, GET only (capture run 52087549930). `severe.json`'s `local_series` was then re-expressed in `local-series-2` form with the Worker's own metadata tables (tools: /tmp/upgrade-series.mjs in the AR2 corrections work). No value changed, and no provider request was made | All eight feeds, with `local_series` |
| `2026-12-27-pr61-full-toowoomba/`, `2026-12-27-pr61-full-mooloolah/` | 27 Dec 2026 09:19–09:20 | The PR #61 Worker (`worker/local-model-evidence`, e0d4c58) run locally on a CI runner (`wrangler dev --local`), GET requests only (capture branch `capture/investigation`, run 52087118496) | All eight feeds the app caches, production-shaped, with `local_evidence` |
| `2026-12-26-pr61-toowoomba/` | 26 Dec 2026 00:25 | Worker PR #61 branch (`local_evidence`, not deployed), CI runner against the real providers | `/api/severe` with `local_evidence`, trimmed to the fields the experimental snapshot used (recovered from the archived AI branch's test data; no prompts or replies) |

Verification and skill feeds were deliberately **not** captured live, so no recent verification outcomes were read
(the DWIE hold-out period is sealed). Their handling is tested with synthetic records instead.

These files contain public place, station and model-grid coordinates. The engine never copies coordinates into an export,
and the privacy tests check every format.
