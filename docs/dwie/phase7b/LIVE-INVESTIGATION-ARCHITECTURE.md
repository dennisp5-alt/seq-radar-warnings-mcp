# Isolated live investigations from the experimental app (liveflow-1, PREPARED, nothing deployed)

Status: prepared 17 Dec 2026. Nothing has been deployed or provisioned, no route is open and no schedule exists. The
state machine is `dwie/liveflow.js` (pure functions, tested in `test/dwie-phase7b-plans.test.js`).

## Two different things the app can ask for

| | Remote retrieval of stored records (`read`) | New model-data acquisition (`acquire`) |
| --- | --- | --- |
| What | Download frozen investigations and the bundle | Run a new investigation for a place and target date |
| Weather-API cost | 0 | Exact planned cost (e.g. det 24 + PR-B profiles 50.4 for 2 places) |
| Approval per use | None beyond access control | Owner approval of each request |
| State change | None | A request record moves through guarded states |
| Today | Bundled offline, or local server over USB | Not available (drafts only, in the app) |

## Acquisition flow and guards

draft → submitted → approved → planned → reserved → acquired → frozen → (bom_retrieved → compared) → published.
A request can also end as **cancelled** (before reservation) or **failed** (settled at actual use).

| Transition | Guard (enforced in `advance`) |
| --- | --- |
| submitted | A place and a focus date are given. Past dates are refused; they take the archive path under hold-out rules. |
| approved | Only the owner, with a time, naming this request |
| planned | An exact URL-hash plan with a weighted total; no single request over 300; within the remaining daily allowance |
| reserved | A durable-ledger reservation (`dwie-ledger`, compare-and-swap) covering the plan |
| acquired | Raw files with SHA-256; **no BOM data before the freeze** |
| frozen | The frozen record hash; the frozen time is stamped |
| bom_retrieved | Only after the freeze, with a strictly later time |
| published | Only frozen records |
| failed | Actual consumption still settled |

## Proposed components (separate approvals; none exist today)

1. **App request inbox.**
   - The app writes a request (the draft target JSON plus `kind`) to a private, owner-authenticated inbox.
   - Option A (no new infrastructure): a GitHub issue in a **private** repository, created from the app with the owner's own GitHub sign-in.
   - Option B: a DWIE-only Worker behind Cloudflare Access (needs Cloudflare provisioning approval).
2. **Owner approval.**
   - An explicit, per-request approval by the owner, for example a label or comment in the private inbox.
   - The approval carries the request id and is recorded in the request history.
3. **Execution.**
   - The existing hand-dispatched `dwie-probe` workflow runs the target tasks: `det`, `ens1`, `ens2` and, if approved, `prof`.
   - Every run is reserved and settled in the durable ledger, with production priority and the existing guard (429
     policy, hourly limit, combined hard stop).
   - No automatic trigger: dispatch stays manual.
4. **Freeze.** The investigation is built and frozen, and its hash recorded, before any BOM product is read.
5. **Publication to the app.**
   - The frozen record goes to a private store; the app reads it through the `read` path.
   - Labels: **Live** only for a record acquired by this flow; **Stored** for all others.
6. **Isolation.**
   - No production Worker, D1 table, route, secret or schedule is touched.
   - The production app is unchanged.
   - Production MCP tools are not registered.

## Persistent signing for an owner who mainly uses Android

Every option below needs your approval. No key or secret has been created.

| Option | How it works | Trade-off |
| --- | --- | --- |
| S1 (no computer needed) | Generate the key on the phone in Termux: `pkg install openjdk-17`, then `keytool -genkeypair …`, then `base64` the keystore. Paste the result into a GitHub environment secret from the mobile browser. Environment `dwie-experimental-signing`, required reviewer: you. | The key never leaves your devices; the CI signing workflow waits for your approval on GitHub mobile. |
| S2 (no secrets in GitHub) | CI produces an unsigned APK, delivered encrypted as today. You sign it on the phone with `apksigner` (Termux, Android build-tools package) or a signing app. | More manual per build. |
| S3 | Keep the CI debug key and uninstall before each update. | Simplest; no continuity. |

S1 is recommended. Keep two backups of the keystore: password manager plus offline. Record the certificate
fingerprint in the repository; it is public by design.
