#!/data/data/com.termux/files/usr/bin/bash
# Creates the SEQ Weather Intelligence release signing key on your Android phone (Termux), stores it in GitHub as
# protected environment secrets, creates your personal delivery key for receiving signed test builds, and makes an
# encrypted backup. Run it once. Guide: docs/signing/NEW-KEY-ON-PHONE.md.
#
# Order (it stops at the first problem, before anything secret leaves the phone):
#   1. tools; 2. GitHub sign-in, and a check that it is exactly the dennisp5-alt account with admin rights on the repo;
#   3. the protected environment "android-release" is created and then checked EXACTLY (reviewer only dennisp5-alt,
#      no admin bypass, branches exactly main and release/*); 4. only then the signing key and delivery key are made;
#   5. secrets uploaded; 6. encrypted backup made and checked; 7. the unencrypted signing key deleted from the phone.
# Never shown, printed or logged: the private signing key, its password, the delivery key's private part. Only the
# certificate fingerprint and the delivery key's public part are shown (both public).
set -euo pipefail
REPO="dennisp5-alt/seq-radar-warnings-mcp"
OWNER="dennisp5-alt"
ENVN="android-release"
ALIAS="seqweather-release"
DIR="$HOME/seq-release-key"          # Termux private storage: other apps cannot read it
DELIVERY="$HOME/seq-delivery"        # your delivery key (kept on the phone to open signed test builds)
STAMP=$(date +%Y%m%d)
BACKUP="$HOME/storage/shared/Download/seq-release-key-backup-$STAMP.tar.gpg"

say(){ printf '\n== %s\n' "$*"; }
stop(){ printf '\nSTOPPED: %s\nNothing secret has been uploaded.\n' "$*"; exit 1; }
need(){ command -v "$1" >/dev/null 2>&1 || pkg install -y "$2"; }

say "1/7 Tools (Java keytool, GitHub CLI, GnuPG, OpenSSL, age, jq)"
need keytool openjdk-17; need gh gh; need gpg gnupg; need openssl openssl; need base64 coreutils; need age age; need jq jq
[ -d "$HOME/storage/shared/Download" ] || stop "phone storage is not linked yet. Run: termux-setup-storage (allow access), then run this script again."
if [ -e "$DIR/release.p12" ] || [ -e "$DIR/fingerprint.txt" ] || [ -e "$DELIVERY/identity.txt" ]; then
  stop "a key was already made on this phone ($DIR or $DELIVERY). Nothing is overwritten. Read the guide before making another."
fi

say "2/7 Sign in to GitHub and check the account"
gh auth status >/dev/null 2>&1 || gh auth login --hostname github.com --git-protocol https --web --scopes repo
LOGIN=$(gh api user --jq .login); USERID=$(gh api user --jq .id)
[ "$LOGIN" = "$OWNER" ] || stop "signed in as '$LOGIN', expected '$OWNER'. Run: gh auth logout, then run this script again and sign in as $OWNER."
[ "$(gh api "repos/$REPO" --jq '.owner.login')" = "$OWNER" ] || stop "$REPO is not owned by $OWNER."
[ "$(gh api "repos/$REPO" --jq '.permissions.admin')" = "true" ] || stop "$LOGIN does not have admin rights on $REPO."
echo "Signed in as $LOGIN (owner, admin) for $REPO"

say "3/7 Protected environment '$ENVN', then an exact check"
gh api -X PUT "repos/$REPO/environments/$ENVN" --input - >/dev/null <<JSON
{"wait_timer":0,"prevent_self_review":false,"reviewers":[{"type":"User","id":$USERID}],
 "deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true},"can_admins_bypass":false}
JSON
HAVE=$(gh api "repos/$REPO/environments/$ENVN/deployment-branch-policies" --jq '[.branch_policies[].name]|join(" ")')
for b in main 'release/*'; do
  case " $HAVE " in *" $b "*) ;; *) gh api -X POST "repos/$REPO/environments/$ENVN/deployment-branch-policies" -f name="$b" -f type=branch >/dev/null ;; esac
done
ENVJSON=$(gh api "repos/$REPO/environments/$ENVN")
REVIEWERS=$(printf '%s' "$ENVJSON" | jq -r '[.protection_rules[]|select(.type=="required_reviewers")|(.reviewers//[])[]|(.reviewer.login//.reviewer.slug)]|sort|join(",")')
BYPASS=$(printf '%s' "$ENVJSON" | jq -r '.can_admins_bypass')
CUSTOM=$(printf '%s' "$ENVJSON" | jq -r '.deployment_branch_policy.custom_branch_policies')
PROTECTED=$(printf '%s' "$ENVJSON" | jq -r '.deployment_branch_policy.protected_branches')
POLICIES=$(gh api "repos/$REPO/environments/$ENVN/deployment-branch-policies" --jq '[.branch_policies[].name]|sort|join(" ")')
echo "reviewers: $REVIEWERS | admins can bypass: $BYPASS | selected branches only: $CUSTOM | branches: $POLICIES"
[ "$REVIEWERS" = "$OWNER" ] || stop "the environment's required reviewers are '$REVIEWERS', expected exactly $OWNER. Fix it on GitHub (Settings → Environments → $ENVN) and run again."
[ "$BYPASS" = "false" ] || stop "administrators can bypass the environment. Turn off 'Allow administrators to bypass' and run again."
[ "$CUSTOM" = "true" ] && [ "$PROTECTED" = "false" ] || stop "the environment is not limited to selected branches."
[ "$POLICIES" = "main release/*" ] || stop "the environment's branches are '$POLICIES', expected exactly 'main release/*'. Remove any others on GitHub and run again."
echo "Environment checked."

say "4/7 Create the signing key (RSA 4096, valid about 33 years) and your delivery key"
umask 077; mkdir -p "$DIR" "$DELIVERY"; cd "$DIR"
SEQ_KS_PASS=$(openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | head -c 32); export SEQ_KS_PASS
keytool -genkeypair -storetype PKCS12 -keystore release.p12 -alias "$ALIAS" -keyalg RSA -keysize 4096 -validity 12000 \
  -dname "CN=SEQ Weather Intelligence release, O=SEQ Weather Intelligence, C=AU" -storepass:env SEQ_KS_PASS -keypass:env SEQ_KS_PASS >/dev/null 2>&1
FP=$(keytool -list -v -storetype PKCS12 -keystore release.p12 -alias "$ALIAS" -storepass:env SEQ_KS_PASS 2>/dev/null \
  | sed -n 's/^[[:space:]]*SHA256: //p' | head -1 | tr -d ':' | tr 'A-F' 'a-f')
[ "${#FP}" = 64 ] || stop "could not read the certificate fingerprint."
printf '%s\n' "$FP" > fingerprint.txt
age-keygen -o "$DELIVERY/identity.txt" 2>/dev/null
RECIPIENT=$(age-keygen -y "$DELIVERY/identity.txt")
printf '%s\n' "$RECIPIENT" > "$DELIVERY/recipient.txt"
printf 'SEQ Weather Intelligence release key (%s)\nkeystore: release.p12 (PKCS12)\nalias: %s\nkeystore and key password: %s\ncertificate SHA-256: %s\ndelivery key (public): %s\n' \
  "$STAMP" "$ALIAS" "$SEQ_KS_PASS" "$FP" "$RECIPIENT" > passwords.txt
echo "Signing certificate SHA-256 (public): $FP"
echo "Delivery key, public part:            $RECIPIENT"

say "5/7 Store the signing key as encrypted environment secrets (sent straight to GitHub, not shown)"
base64 -w0 release.p12 | gh secret set ANDROID_KEYSTORE_B64 --repo "$REPO" --env "$ENVN"
printf '%s' "$SEQ_KS_PASS" | gh secret set ANDROID_KEYSTORE_PASSWORD --repo "$REPO" --env "$ENVN"
printf '%s' "$SEQ_KS_PASS" | gh secret set ANDROID_KEY_PASSWORD --repo "$REPO" --env "$ENVN"
printf '%s' "$ALIAS" | gh secret set ANDROID_KEY_ALIAS --repo "$REPO" --env "$ENVN"
gh secret list --repo "$REPO" --env "$ENVN"

say "6/7 Encrypted backup to Download (choose a long passphrase you will not forget; type it twice)"
cp "$DELIVERY/identity.txt" delivery-identity.txt
tar -cf - release.p12 passwords.txt fingerprint.txt delivery-identity.txt | gpg --symmetric --cipher-algo AES256 --pinentry-mode loopback -o "$BACKUP"
rm -f delivery-identity.txt
echo "Checking the backup: type the passphrase once more."
LIST=$(gpg --decrypt --pinentry-mode loopback "$BACKUP" 2>/dev/null | tar -tf - | sort | tr '\n' ' ') || LIST=""
if [ "$LIST" = "delivery-identity.txt fingerprint.txt passwords.txt release.p12 " ]; then
  echo "Backup checked: $BACKUP"
else
  echo "The backup could not be read back. The signing key is still in $DIR (not deleted). Do not run the script again; ask Claude for the next step."; exit 1
fi

say "7/7 Remove the unencrypted signing key from the phone"
rm -f release.p12 passwords.txt; unset SEQ_KS_PASS
echo "Done. Left on the phone: the encrypted backup, fingerprint.txt (public) and your delivery key in $DELIVERY."
echo
echo "NEXT:"
echo "  1. Copy $(basename "$BACKUP") off the phone to two places (e.g. PC or USB stick, and a cloud drive)."
echo "  2. Keep the backup passphrase in your password manager or written down somewhere safe."
echo "  3. Send Claude ONLY these two public values:"
echo "     certificate SHA-256: $FP"
echo "     delivery key:        $RECIPIENT"
