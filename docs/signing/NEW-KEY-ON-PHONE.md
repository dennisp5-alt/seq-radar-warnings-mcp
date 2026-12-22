# Create the release signing key on your phone

About 15 minutes on your Galaxy phone. You need your GitHub sign-in and somewhere safe to keep a backup passphrase. The key never leaves your control:
- it is created on your phone;
- it goes only into GitHub's encrypted secrets, behind an environment that needs your approval;
- its encrypted backup is yours.

Nobody else, Claude included, ever sees the key or its password.

## What you get
- **A new release key** (RSA 4096, valid about 33 years) for `au.com.seqweather.intelligence`. The app ID is the same; there is no rebrand. The certificate names "SEQ Weather Intelligence", not a person.
- **A protected GitHub environment, `android-release`:**
  - your approval is required for every signing run;
  - only you are the reviewer;
  - administrators cannot skip the approval;
  - only `main` and `release/*` branches can use it.
  - The script checks all of this **before** any key is made or any secret is uploaded, and stops if anything differs.
- **Four encrypted environment secrets:** `ANDROID_KEYSTORE_B64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
- **Your delivery key** (`~/seq-delivery` in Termux). Signed test builds are uploaded **only encrypted to this key**.
  - GitHub Actions downloads from this public repository can be fetched by any signed-in GitHub user, so encryption is what keeps them yours.
  - Only your phone can open them.
- **An encrypted backup** in Download: `seq-release-key-backup-<date>.tar.gpg`. It holds the signing key, its password and your delivery key, locked with a passphrase you choose.
- **Two public values to send to Claude:** the certificate fingerprint (64 characters) and the delivery key's public part (`age1…`).

## Steps
1. **Install Termux from F-Droid** (f-droid.org) or from Termux's GitHub releases page. Don't use the Play Store version, which is out of date.
2. **Open Termux and run:**
   ```
   pkg update -y && termux-setup-storage
   ```
   Allow file access when Android asks.
3. **Download the reviewed script, pinned to its exact commit, and check it.** Copy both lines exactly:
   ```
   curl -fsSL -o new-release-key.sh https://raw.githubusercontent.com/dennisp5-alt/seq-radar-warnings-mcp/ec359c77d47d67c47e2b8bccc22381b532816284/tools/android/new-release-key.sh
   echo "19033f8caeae38a0f5166ce5c0d9344016449a6b263c833bb4380d485ed43d08  new-release-key.sh" | sha256sum -c -
   ```
   The second line must print `new-release-key.sh: OK`. **If it says FAILED, stop** and tell Claude. You can read the script first with `less new-release-key.sh` (press `q` to leave).
4. **Run it:**
   ```
   bash new-release-key.sh
   ```
   - **GitHub sign-in:** it shows a one-time code. Open the link, sign in as **dennisp5-alt**, enter the code. If any other account is signed in, the script stops.
   - **Backup passphrase:** choose a long one (for example four or five unrelated words). You type it twice, then once more to check the backup. **If you lose it, the backup cannot be opened.**
5. **Copy the backup off the phone** (`Download/seq-release-key-backup-<date>.tar.gpg`) to two places: for example your PC or a USB stick, and a cloud drive. It's encrypted, so a cloud copy is fine.
6. **Keep the backup passphrase** in your password manager, or written down somewhere safe at home.
7. **Send Claude only the two public values** printed at the end: the certificate SHA-256 and the delivery key (`age1…`). Claude commits them:
   - the release gate then accepts only APKs signed with your key;
   - signed test builds are then encrypted to your delivery key.

## Opening a signed test build on your phone
1. **Download the `.apk.age` file** from the GitHub run page (Artifacts) in your phone's browser, signed in as dennisp5-alt.
2. **In Termux, decrypt it** with your delivery key:
   ```
   age -d -i ~/seq-delivery/identity.txt -o ~/storage/shared/Download/SEQ-Weather-candidate.apk ~/storage/shared/Download/<file>.apk.age
   sha256sum ~/storage/shared/Download/SEQ-Weather-candidate.apk
   ```
3. **Compare the checksum** with the one in the run's log (or in the run's evidence artifact). They must match.
4. **Install it** from the Files app. First uninstall the old SEQ Weather app: this is a one-time clean install. Then choose your place and re-add widgets.

## Safety rules
- **Never paste the key, the keystore file, its password, the delivery key file (`identity.txt`) or the backup passphrase** into a chat, an issue, an email or a file in the repository.
- **The script refuses to run twice,** so it can't overwrite a key you already made.
- **If you think the key, its password, the delivery key or the backup passphrase has been exposed** (a lost phone that was unlocked, a message sent by mistake), tell Claude.
  - A new key is made and pinned, and the old fingerprint goes on the compromised list.
  - Restoring the same key from backup does **not** make it safe again.
  - An exposed delivery key is replaced the same way.
- **The backup is only for rebuilding the GitHub secrets or the delivery key** if they're lost (a new phone, a moved repository). To restore:
  ```
  gpg -d seq-release-key-backup-<date>.tar.gpg | tar -xf -
  ```

## After the key is set up
1. Claude commits the two public values on the combined release branch: v0.9.3 improvements, station distance and setting, and Brisbane city, with existing branding.
2. You start **Actions → "Android — SEQ Weather Intelligence" → Run workflow** on that branch, and **approve** the `android-release` step when GitHub asks.
3. The run does this:
   - signs the APK and checks it with the release gate;
   - tests it on an emulator in the same job, including that it is refused as an update over v0.9.2, and a clean install;
   - uploads it **only encrypted to your delivery key**, plus test evidence that contains no APK.
4. **Nothing is published** until you have tested it on your phone and given final approval.
