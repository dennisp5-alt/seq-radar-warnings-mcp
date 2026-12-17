# DWIE Investigate: experimental operational readiness (prepared, nothing activated)

Status: 17 Dec 2026, Phase 7B, app 0.3.0-experimental.

Nothing in this document has been created, connected or enabled. Each option needs your separate approval:
- no key has been generated;
- no secret has been stored;
- no server has been deployed;
- no network path has been opened.

## 1. Persistent private signing key

**The problem now.** Each CI build is signed with the runner's throwaway debug key. Every new build therefore has a
different signature, and you must uninstall the old build before installing the next one. Uninstalling clears any
on-device drafts or settings.

**Recommended: an owner-held upload key with CI signing behind an approval gate.**

1. **You generate the key on your own computer.** I never see it, and it is never generated in CI or in this session. Run:

   ```
   keytool -genkeypair -v -keystore dwie-experimental.jks -alias dwie-exp -keyalg RSA -keysize 4096 -validity 9125
   ```

   - Use a strong password and keep it in your password manager.
   - Keep two offline backups.
   - This key is for the experimental app only. It is never the production key, and production keys are never reused.
2. **You store it in GitHub, not in the repository.**
   - Create an Actions environment named `dwie-experimental-signing` with **required reviewer: you**.
   - Add four environment secrets: the base64 keystore, the store password, the key alias and the key password.
   - The repository is public. Environment secrets are not exposed to forks or pull requests, and the reviewer gate
     means no job can use them without your click.
3. **A separate workflow (not yet written) would:**
   - run only on manual dispatch, from a `dwie/**` branch;
   - wait for your environment approval;
   - decode the keystore to a temporary file, sign with `apksigner`, and delete the file;
   - publish only a checksum to the log;
   - deliver the APK only under the private-delivery approval in force at the time.
4. **Rotation and loss.** If the key is lost or exposed, you generate a new key and uninstall once; no data is affected.
   Record the certificate SHA-256 in the repository (it is public by design) so that installed builds can be checked.

**Alternative (no CI secrets):** sign locally. Download the unsigned release APK, then run
`apksigner sign --ks dwie-experimental.jks app-release-unsigned.apk` on your computer. This is simpler, but needs a
computer with build tools.

**Safeguards:**
- No keystore is committed. A test checks that `dwie/android` contains no `.jks`, `.keystore` or `.p12` file and no
  signing configuration.
- The app id stays `au.com.seqweather.intelligence.investigate.experimental`.

## 2. Secure, isolated live-data connection options

All three options give **read-only access to stored DWIE records**. None of them lets the app fetch weather data
itself. Offline bundled records stay the default and keep working without any connection.

| Option | How it works | Isolation | Needs |
| --- | --- | --- | --- |
| A. USB (available now) | The preview server runs on your computer; `adb reverse tcp:8790 tcp:8790` | Nothing on any network; GET only | A cable and adb |
| B. Private tailnet | The preview server is reachable only inside your Tailscale or WireGuard network; the app uses a configured private address | Not on the public internet; device-level access control | Approval; a tailnet; a build that allows that private host in its network-security config |
| C. Separate Cloudflare Worker behind Cloudflare Access | A new DWIE-only Worker serves the read-only API (`dwie/api.js`), plus R2 or KV for frozen records; service-token or identity auth | Separate from the production Worker, D1 and routes; nothing shared | **Cloudflare provisioning approval** (not authorised); you create the token; a security review |

Rules for any live option:
- the server sends GET responses only;
- each response carries `served_by` and `fetch_triggered: false`;
- the app labels the data **Live** only when it really comes from a live connection, and **Stored** otherwise;
- the ledger limits are unchanged;
- no production Worker, D1 table or route is touched.

## 3. Arbitrary location and target-date investigations

**Prepared in 0.3.0:** Reports > New investigation drafts any place in the Australian region (45°S–9°S, 110°E–160°E)
and any target date.
- It checks the inputs: it refuses past dates and warns about leads beyond 7 and 15 days.
- It produces a target definition in the same format as `docs/dwie/targets/*.json`, which you can share.
- It never runs the draft, never sends it anywhere and never fetches anything. The screen carries the
  **Unavailable** label for running.

**To run one later (each step needs approval):**
1. Accept the draft into `docs/dwie/targets/`.
2. Plan the weighted cost with the target planner (`dwie/targets.js`), which uses exact URL weights. The measured
   2-place Christmas configuration cost 522.
3. Dispatch by hand within the ledger: 1,500 a day and 300 per rolling hour, reserved before every request.
4. Freeze the result before any BOM retrieval.
5. Render it with report15-2.

Past target dates fall under the hold-out rules and are refused for evaluation purposes.

## 4. Information labels used throughout the app

| Label | Meaning |
| --- | --- |
| Stored | A frozen record built from model data retrieved earlier |
| Synthetic | A test fixture, not real weather (currently the station observations, soundings and screenshot intake) |
| Live | Retrieved now from a live source. Never shown in 0.3.0, because no live source is connected. |
| Unavailable | Not present; the reason is given (approval, implementation, horizon, or the source does not provide it) |
| Unvalidated | Experimental scientific output; accuracy is awaiting Phase 7 validation |
