# DWIE database isolation: what Phase 1 enforces, and what live deployment needs

Owner clarification, 14 Dec 2026: software-enforced read-only access must not be described as equivalent to database-level access control. Stronger isolation must be investigated before any live DWIE deployment. No new credentials or live infrastructure are authorised at this stage.

## What Phase 1 enforces (local development and tests)

| Control | How | Strength |
| --- | --- | --- |
| Predefined, parameterised queries only | `dwie/evidence.js`: a frozen table of named queries; callers pass a name and validated parameters, never SQL | Software |
| Allowlist of datasets and fields | Each query declares its tables and fields; rows come back with only those fields, frozen; a load-time audit rejects any query that is not a single `SELECT` on an allowlisted table | Software |
| No outcome or conclusion leakage | Independent mode cannot read production forecasts, assessments, BOM forecasts and warnings, local reports or outcomes, or anything timed after the data cut-off | Software |
| Writes only to the DWIE database | `dwie/store.js` holds fixed statements that target `dwie_*` tables only, and refuses a handle marked as production | Software |
| Frozen investigations stay frozen | Database triggers in the shadow schema: no edits or new evidence after freezing; comparisons only after freezing | Database (shadow DB) |
| Interpretations never independent | A `CHECK` constraint in the shadow schema | Database (shadow DB) |
| Production cannot be written in tests | The local production fixture is opened with a read-only SQLite handle; tests prove bypass attempts fail and the file is byte-for-byte unchanged | Database (local SQLite only) |
| Import boundary | Tests: production never imports `dwie/`; `dwie/` imports nothing outside itself | Static check |

**Limit.** In Cloudflare, a Worker's D1 binding can read and write. Any code that holds the production binding could bypass `dwie/evidence.js`. Phase 1's read-only access is therefore software-enforced and is not database-level access control.

## Options for live deployment (investigated, not built)

1. **Separate DWIE execution environment.** DWIE runs in its own Worker (or as a manual job outside Cloudflare) whose configuration binds only the `dwie-shadow` database. With no binding to the production database, DWIE has no path to write it. A CI test would fail any DWIE configuration that names the production database. *Strongest practical control; recommended.*
2. **Restricted read-only evidence interface.** The production Worker exposes the predefined queries as a private RPC entrypoint reachable only through a Cloudflare service binding (not from the internet). The DWIE Worker receives that service binding and nothing else of production's. The queries run inside production code, so the read-only guarantee is still software on production's side, but DWIE itself holds no write-capable handle. Needs a production code change and deployment: owner approval required.
3. **Scoped read-only credentials, where supported.** Cloudflare's read-only D1 API tokens reject write queries (fixed by Cloudflare in Feb 2025). This suits analysis run outside the Worker, such as GitHub Actions. The token would be created by the owner, never by Claude; whether it can be limited to one database, rather than all D1 databases in the account, must be checked when it is created. Not authorised now.
4. **Allowlist of datasets and fields.** Already implemented in the query table. In option 2 it moves to the production side, so DWIE cannot widen it.
5. **No direct access to write-capable production bindings.** Follows from option 1; enforced by configuration review and a CI check.

**Recommendation for the live phase:** options 1 and 2 together, with the existing query allowlist, plus option 3 only if offline analysis needs direct reads. None of this is provisioned in Phase 1.

## Tests

`test/dwie-phase1.test.js` covers read isolation (modes, cut-off, field allowlist, outcome and conclusion exclusion), write isolation, and bypass attempts:

- raw SQL passed as a query name;
- prototype keys (`__proto__`, `constructor`);
- SQL injection through parameters;
- extra parameters;
- prototype-polluted parameter objects;
- adding properties to the reader or query table;
- mutating returned rows;
- inventing a mode;
- writing through the raw read-only handle.

It also checks that every statement reaching the database was a single `SELECT`.
