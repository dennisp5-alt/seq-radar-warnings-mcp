#!/data/data/com.termux/files/usr/bin/bash
# Creates the SEQ Weather Intelligence release signing key on your Android phone (Termux), stores it in GitHub as
# protected environment secrets, and makes an encrypted backup. Run it once. See docs/signing/NEW-KEY-ON-PHONE.md.
#
# What it never does: show, print, log or upload the private key or its password anywhere except into GitHub's
# encrypted secrets (sent by the GitHub CLI over HTTPS). Only the certificate fingerprint (public) is shown.
#
# Where things go:
#   - The key is made inside Termux's private folder (~/seq-release-key), which other apps cannot read.
#   - GitHub: environment "android-release" (needs your approval for every signing run), secrets ANDROID_KEYSTORE_B64,
#     ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD.
#   - Backup: Download/seq-release-key-backup-<date>.tar.gpg, encrypted (AES-256) with a passphrase you choose.
#   - After the backup is checked, the unencrypted key and password files are deleted from the phone.
set -euo pipefail
REPO="dennisp5-alt/seq-radar-warnings-mcp"
ENVN="android-release"
ALIAS="seqweather-release"
DIR="$HOME/seq-release-key"
STAMP=$(date +%Y%m%d)
BACKUP="$HOME/storage/shared/Download/seq-release-key-backup-$STAMP.tar.gpg"

say(){ printf '\n== %s\n' "$*"; }
need(){ command -v "$1" >/dev/null 2>&1 || pkg install -y "$2"; }

say "1/7 Tools (Java keytool, GitHub CLI, GnuPG, OpenSSL)"
need keytool openjdk-17; need gh gh; need gpg gnupg; need openssl openssl; need base64 coreutils; need jq jq
[ -d "$HOME/storage/shared/Download" ] || { echo "Phone storage is not linked yet. Run: termux-setup-storage  (allow access), then run this script again."; exit 1; }

say "2/7 Sign in to GitHub (opens the browser; choose your dennisp5-alt account)"
gh auth status >/dev/null 2>&1 || gh auth login --hostname github.com --git-protocol https --web --scopes repo
LOGIN=$(gh api user --jq .login); USERID=$(gh api user --jq .id)
echo "Signed in as $LOGIN"
gh api "repos/$REPO" --jq .full_name >/dev/null || { echo "Cannot reach $REPO with this account."; exit 1; }

if [ -e "$DIR/release.p12" ] || [ -e "$DIR/fingerprint.txt" ]; then
  echo "A key was already made in $DIR. Stopping so nothing is overwritten. If you really need a new key, read the guide first."; exit 1
fi

say "3/7 Create the key (RSA 4096, valid about 33 years)"
umask 077; mkdir -p "$DIR"; cd "$DIR"
SEQ_KS_PASS=$(openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | head -c 32); export SEQ_KS_PASS
keytool -genkeypair -storetype PKCS12 -keystore release.p12 -alias "$ALIAS" -keyalg RSA -keysize 4096 -validity 12000 \
  -dname "CN=SEQ Weather Intelligence release, O=Dennis Perren, C=AU" -storepass:env SEQ_KS_PASS -keypass:env SEQ_KS_PASS >/dev/null 2>&1
FP=$(keytool -list -v -storetype PKCS12 -keystore release.p12 -alias "$ALIAS" -storepass:env SEQ_KS_PASS 2>/dev/null \
  | sed -n 's/^[[:space:]]*SHA256: //p' | head -1 | tr -d ':' | tr 'A-F' 'a-f')
[ "${#FP}" = 64 ] || { echo "Could not read the certificate fingerprint."; exit 1; }
printf '%s\n' "$FP" > fingerprint.txt
printf 'SEQ Weather Intelligence release key (%s)\nkeystore: release.p12 (PKCS12)\nalias: %s\nkeystore and key password: %s\ncertificate SHA-256: %s\n' \
  "$STAMP" "$ALIAS" "$SEQ_KS_PASS" "$FP" > passwords.txt
echo "Key created. Certificate SHA-256 (public): $FP"

say "4/7 Protected GitHub environment '$ENVN' (your approval needed for every signing run; main and release/* only)"
gh api -X PUT "repos/$REPO/environments/$ENVN" --input - >/dev/null <<JSON
{"wait_timer":0,"prevent_self_review":false,"reviewers":[{"type":"User","id":$USERID}],
 "deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true},"can_admins_bypass":false}
JSON
for b in main 'release/*'; do
  gh api -X POST "repos/$REPO/environments/$ENVN/deployment-branch-policies" -f name="$b" -f type=branch >/dev/null 2>&1 || true
done
gh api "repos/$REPO/environments/$ENVN" --jq '"reviewers: " + ([.protection_rules[]|select(.type=="required_reviewers")|.reviewers[].reviewer.login]|join(",")) + "; admins can bypass: " + (.can_admins_bypass|tostring)'

say "5/7 Store the key as encrypted environment secrets (values are sent straight to GitHub, not shown)"
base64 -w0 release.p12 | gh secret set ANDROID_KEYSTORE_B64 --repo "$REPO" --env "$ENVN"
printf '%s' "$SEQ_KS_PASS" | gh secret set ANDROID_KEYSTORE_PASSWORD --repo "$REPO" --env "$ENVN"
printf '%s' "$SEQ_KS_PASS" | gh secret set ANDROID_KEY_PASSWORD --repo "$REPO" --env "$ENVN"
printf '%s' "$ALIAS" | gh secret set ANDROID_KEY_ALIAS --repo "$REPO" --env "$ENVN"
gh secret list --repo "$REPO" --env "$ENVN"

say "6/7 Encrypted backup to Download (choose a long passphrase you will not forget; type it twice)"
tar -cf - release.p12 passwords.txt fingerprint.txt | gpg --symmetric --cipher-algo AES256 --pinentry-mode loopback -o "$BACKUP"
echo "Checking the backup: type the passphrase once more."
if gpg --decrypt --pinentry-mode loopback "$BACKUP" 2>/dev/null | tar -tf - | sort | tr '\n' ' ' | grep -q "fingerprint.txt passwords.txt release.p12"; then
  echo "Backup checked: $BACKUP"
else
  echo "The backup could not be read back. Nothing has been deleted; run the backup step again or ask for help."; exit 1
fi

say "7/7 Remove the unencrypted key from the phone"
rm -f release.p12 passwords.txt; unset SEQ_KS_PASS
echo "Done. Left on the phone: the encrypted backup ($BACKUP) and fingerprint.txt (public)."
echo
echo "NEXT:"
echo "  1. Copy $(basename "$BACKUP") off the phone to two places (e.g. your PC or a USB stick, and a cloud drive)."
echo "  2. Keep the backup passphrase in your password manager or written down somewhere safe."
echo "  3. Send Claude ONLY this certificate fingerprint (it is public):"
echo "     $FP"
