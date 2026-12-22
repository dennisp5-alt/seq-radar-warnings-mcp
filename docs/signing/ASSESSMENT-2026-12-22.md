# Android signing: assessment of the migration options (22 Dec 2026)

This is for review only. Nothing here changes the app, `minSdk`, the signing configuration or the release gate.
Signing is kept separate from rebranding (PR #36) and from ordinary maintenance.

## Where things stand

- **App and key:** the app is `au.com.seqweather.intelligence`, `minSdk 26` (Android 8.0), `targetSdk 36`, v0.9.2 installed and v0.9.3-rc2 tested.
- **The key is compromised.** Every build so far is signed with the test key, certificate SHA-256 `934d7fb0…9c29f90`. Its private key and passwords are in this public repository, so **anyone can sign an APK that Android accepts as an update to the installed app**. It can read and replace the app's data and keep its permissions (location, notifications).
- **What reduces the practical risk:** the app is sideloaded, so an attacker would still have to get a malicious APK onto the phone and have it installed. Nothing pushes updates automatically.
- **The safeguard stays.** `tools/android/release-gate.sh` refuses to publish anything signed with this key, and that does not change until a migration is approved.
- **No backup to restore from.** The app sets `android:allowBackup="false"`, so Android will not restore settings after an uninstall.

## Option 1: key rotation (APK Signature Scheme v3 / v3.1)

The new APK carries a signed "lineage" (old key → new key), so Android accepts it as an update and keeps the app's data and settings. Android 9 supports APK key rotation, which gives apps the ability to change their signing key as part of an APK update.

**What it means with a compromised old key**
- **The old key is needed to make the lineage,** and on older Android versions it still signs the APK (below). The compromised key stays part of every release for as long as devices below the rotation level are supported.
- **Before a device installs the rotated update,** anyone with the old key can still update it, or even rotate it to a key of their own. The exposure only closes once each device has installed the rotated version.
- **After rotation,** an update signed only with the old key must be refused. That depends on **not** giving the old key the "rollback" capability. Android's documentation says this capability defeats the purpose of rotation, because it allows a new package update to be signed by the previous signing key and rolling back the rotated key. The lineage must be created with rollback off, and with the "permission" and "auth" capabilities off too, since the app needs neither.

**Android versions (current `minSdk 26`)**

| Devices | What verifies the APK | Effect of the compromised key |
|---|---|---|
| Android 8.0–8.1 (API 26–27) | v1/v2 signature only, which **must be the old key** | Rotation does nothing; still fully exposed |
| Android 9–12L (API 28–32) | v3 block. By default devices that run older versions of Android ignore the rotated signer and instead use the original signer in the v3 block. The rotated key is used only if `rotation-min-sdk-version` is set to 28 | Protected only with that setting |
| Android 13+ (API 33+) | the rotated signer in the v3.1 block | Protected after updating |

To make rotation fully effective, `minSdk` would have to rise to 28 (Android 9), and the lineage would have to target Android 9 (`rotation-min-sdk-version 28`). Otherwise the old key keeps signing for the older devices. **Per your instruction, `minSdk` is not changed.**

**For:** settings, saved place, widgets and permissions all survive; the update installs in place.
**Against:** the compromised key stays involved in signing; there's a window before each device updates; several settings must be exactly right; more to test.

## Option 2: new key, one-time clean install (current PR #41 approach, minus the rebrand)

A new key, created and held by you; the same application ID. Android refuses it as an update over v0.9.2, so the old app is uninstalled once and the new one installed. (PR #41's emulator test confirmed both: the update is refused, and the clean install works.)

**What it means with a compromised old key**
- **A complete break.** The old key can never update the new install, and it never has to be used again, not even to sign a lineage.
- **No window after reinstall.** Once the old version is uninstalled, the exposure is gone.
- **Works the same on every supported Android version (8.0+).** No `minSdk` change needed.

**What is lost** (with `allowBackup=false`, nothing is restored):
- the chosen place;
- warning-alert preferences;
- saved forecast copies (they rebuild themselves on first refresh);
- home-screen widgets (re-add them);
- permission grants (location and notifications are asked again).

This is a few minutes per phone. With a household-sized group of users it can be done by hand.

## Comparison

| | Key rotation | Clean install with new key |
|---|---|---|
| Settings kept | Yes | No (a few minutes to set up again) |
| Old key still used for signing | Yes, while API 26–32 are supported | Never again |
| Old-key updates accepted afterwards | Refused only with rollback off; and on API 26–27 always accepted | Refused on every version |
| Exposure window | Until each device installs the rotated update | Until each device uninstalls the old app |
| `minSdk` change for full effect | 26 → 28 | None |
| Complexity and testing | Higher (lineage, capabilities, per-version tests) | Low (already tested in PR #41) |

## Recommendation (for your review)

**Option 2, the clean install with a new key.** The users are a small group. The settings are few and quick to re-enter. It removes the compromised key from the release process completely, on every supported Android version, without raising `minSdk`. Key rotation suits apps with many users or important local data. Here it would keep a published private key involved in every release.

**How it would be done, once you approve (a separate signing-only PR, split from PR #41's rebrand):**
1. **You create the key on your own computer** with `keytool`, for example RSA 4096, valid 30+ years, with a strong password, and keep an offline backup.
   - It is never sent in chat or committed.
   - If it is ever exposed, it is treated as compromised and replaced, not restored from backup.
2. **You store it as GitHub repository secrets** (keystore in base64, alias, passwords). The workflow signs release builds only from those secrets.
3. **The release gate accepts only the new certificate fingerprint**, pinned in the repository, and keeps refusing `934d7fb0…`.
4. **Tests:**
   - emulator test that the new build is refused as an update over v0.9.2;
   - clean install, then the full emulator check set;
   - in-place update between two new-key builds (version code 30 → 31).
5. **Your device test,** then publication only on your instruction.

The compromised key would stay usable only for the private `.staging` test app, or be retired entirely.

## Sources
- Android Open Source Project, [APK signature scheme v3](https://source.android.com/docs/security/features/apksigning/v3)
- Android Open Source Project, [APK signature scheme v3.1](https://source.android.com/docs/security/features/apksigning/v3-1)
- PR #41 install test (run 50419294661): 1.0.0 refused as an update over v0.9.2; clean install works.
