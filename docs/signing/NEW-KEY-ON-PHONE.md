# Create the release signing key on your phone

About 15 minutes on your Galaxy phone. You need your GitHub sign-in and somewhere safe to keep a backup passphrase. The key never leaves your control:
- it is created on your phone;
- it goes only into GitHub's encrypted secrets, behind an environment that needs your approval;
- its encrypted backup is yours.

Nobody else, Claude included, ever sees the key or its password.

## What you get
- **A new release key** (RSA 4096, valid about 33 years) for `au.com.seqweather.intelligence`. The app ID is the same; there is no rebrand.
- **A protected GitHub environment, `android-release`:**
  - every signing run waits for **your approval**;
  - only `main` and `release/*` branches can use it;
  - administrators cannot skip the approval.
- **Four encrypted environment secrets:** `ANDROID_KEYSTORE_B64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
- **An encrypted backup** in your phone's Download folder: `seq-release-key-backup-<date>.tar.gpg`. It is locked with a passphrase you choose.
- **A certificate fingerprint**: 64 characters, public. This is the only thing you send to Claude.

## Steps
1. **Install Termux from F-Droid** (f-droid.org) or from Termux's GitHub releases page. Don't use the Play Store version, which is out of date.
2. **Open Termux and run:**
   ```
   pkg update -y && termux-setup-storage
   ```
   Allow file access when Android asks.
3. **Get the script** from this repository and read it first if you like. It is short and every step is commented:
   ```
   curl -fsSLO https://raw.githubusercontent.com/dennisp5-alt/seq-radar-warnings-mcp/main/tools/android/new-release-key.sh
   less new-release-key.sh
   ```
   Press `q` to leave the viewer. (Until the signing PR is merged, replace `main` in the address with `android-signing-migration`.)
4. **Run it:**
   ```
   bash new-release-key.sh
   ```
   - When it asks you to sign in to GitHub, it shows a one-time code. Open the link, sign in as **dennisp5-alt** and enter the code.
   - When it asks for a **backup passphrase**, choose a long one (for example four or five unrelated words). You type it twice, then once more to check the backup. **If you lose it, the backup cannot be opened.**
5. **Copy the backup off the phone** (`Download/seq-release-key-backup-<date>.tar.gpg`) to two places: for example your PC or a USB stick, and a cloud drive. It's encrypted, so a cloud copy is fine.
6. **Keep the backup passphrase** in your password manager, or written down somewhere safe at home.
7. **Send Claude only the fingerprint** the script prints at the end. Claude pins it in `android-app/signing/production-cert.sha256`. From then on, the release gate accepts only APKs signed with your key.

## Safety rules
- **Never paste the key, the keystore file, its password or the backup passphrase** into a chat, an issue, an email or a file in the repository.
- **The script refuses to run twice,** so it can't overwrite a key you already made.
- **If you think the key, its password or the backup passphrase has been exposed** (a lost phone that was unlocked, a message sent by mistake), treat the key as compromised:
  - tell Claude;
  - a new key is made and pinned;
  - the old fingerprint goes on the compromised list.
  - Restoring the same key from backup does **not** make it safe again.
- **The backup is only for rebuilding the GitHub secrets** if they're ever lost (for example if the repository is moved). To restore:
  ```
  gpg -d seq-release-key-backup-<date>.tar.gpg | tar -xf -
  ```
  Then set the four secrets again with `gh secret set … --env android-release`.

## After the key is set up
1. Claude pins the fingerprint, and prepares the combined release candidate on a `release/` branch: v0.9.3 improvements, station distance and setting, and Brisbane city.
2. You start **Actions → "Android — SEQ Weather Intelligence" → Run workflow** on that branch, then **approve** the `android-release` step when GitHub asks.
3. The run signs the APK, checks it with the release gate, and tests it on an emulator. That includes a clean install, and checking that it is refused as an update over v0.9.2. It is kept as a private download.
4. **Nothing is published** until you have tested it on your phone and given final approval.
5. **Installing it is a one-time clean install:**
   - uninstall the old SEQ Weather app;
   - install the new APK;
   - choose your place again;
   - re-add widgets.
