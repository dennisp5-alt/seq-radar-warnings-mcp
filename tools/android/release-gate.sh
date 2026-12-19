#!/usr/bin/env bash
# Release signing gate for DWIE Weather Android APKs. Run before ANY stable or beta publication.
# Fails closed: publication is refused unless every check passes.
#   1. The APK is not signed with a compromised certificate (android-app/signing/compromised-certs.sha256).
#   2. A production certificate is pinned (android-app/signing/production-cert.sha256) and the APK is signed with it.
#   3. The APK is signed with APK Signature Scheme v2 or v3.
#   4. The APK is not debuggable.
#   5. The package is au.com.seqweather.intelligence.
#   6. The version code is higher than every published Android release (stable and beta).
# Usage: tools/android/release-gate.sh <apk> [--skip-published-check]
# Needs: ANDROID_HOME with build-tools 36.0.0; GH_TOKEN for the published-version check.
set -uo pipefail
APK="${1:?usage: release-gate.sh <apk> [--skip-published-check]}"
SKIP_PUBLISHED="${2:-}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
BT="${ANDROID_HOME:?ANDROID_HOME not set}/build-tools/36.0.0"
COMPROMISED_FILE="$ROOT/android-app/signing/compromised-certs.sha256"
PIN_FILE="$ROOT/android-app/signing/production-cert.sha256"
PACKAGE="au.com.seqweather.intelligence"
fails=()
norm() { tr -d ' :\r' | tr 'A-F' 'a-f'; }
list() { grep -v '^\s*#' "$1" 2>/dev/null | norm | grep -E '^[0-9a-f]{64}$' || true; }

test -s "$APK" || { echo "RELEASE GATE: REFUSED - APK not found: $APK"; exit 1; }
VERIFY=$("$BT/apksigner" verify --verbose --print-certs "$APK" 2>&1) || fails+=("apksigner verification failed")
CERTS=$(printf '%s\n' "$VERIFY" | sed -n 's/.*certificate SHA-256 digest: //p' | norm | sort -u)
echo "APK: $APK"
echo "Signing certificate SHA-256: ${CERTS:-<none>}"
test -n "$CERTS" || fails+=("no signing certificate found")
[ "$(printf '%s\n' "$CERTS" | grep -c .)" -le 1 ] || fails+=("more than one signer")

COMPROMISED=$(list "$COMPROMISED_FILE")
test -n "$COMPROMISED" || fails+=("compromised-certificate list missing or empty ($COMPROMISED_FILE)")
for c in $CERTS; do printf '%s\n' "$COMPROMISED" | grep -qx "$c" && fails+=("signed with a COMPROMISED certificate ($c)"); done

PIN=$(list "$PIN_FILE")
if [ -z "$PIN" ]; then
  fails+=("no production certificate is pinned ($PIN_FILE); publication is disabled until the owner's production key exists")
elif [ "$(printf '%s\n' "$PIN" | grep -c .)" -ne 1 ]; then
  fails+=("production-cert.sha256 must contain exactly one fingerprint")
else
  printf '%s\n' "$COMPROMISED" | grep -qx "$PIN" && fails+=("the pinned certificate is on the compromised list")
  [ "$CERTS" = "$PIN" ] || fails+=("not signed with the pinned production certificate")
fi

printf '%s\n' "$VERIFY" | grep -qE 'Verified using v(2|3|3\.1) scheme \(APK Signature Scheme v(2|3|3\.1)\): true' || fails+=("no APK Signature Scheme v2/v3 signature")

BADGING=$("$BT/aapt2" dump badging "$APK" 2>/dev/null) || fails+=("aapt2 could not read the APK")
PKG=$(printf '%s\n' "$BADGING" | sed -n "s/^package: name='\([^']*\)'.*/\1/p")
VC=$(printf '%s\n' "$BADGING" | sed -n "s/^package: .*versionCode='\([0-9]*\)'.*/\1/p")
echo "Package: ${PKG:-?}  versionCode: ${VC:-?}"
[ "$PKG" = "$PACKAGE" ] || fails+=("package is '$PKG', expected $PACKAGE")
printf '%s\n' "$BADGING" | grep -q '^application-debuggable' && fails+=("APK is debuggable")

if [ "$SKIP_PUBLISHED" != "--skip-published-check" ]; then
  : "${GH_TOKEN:?GH_TOKEN needed for the published-version check}"
  REPO="${GITHUB_REPOSITORY:?GITHUB_REPOSITORY not set}"
  MAX=0; TMP=$(mktemp -d)
  for kind in stable beta; do
    if [ "$kind" = stable ]; then re='^seq-weather-android-v[0-9.]+$'; else re='^seq-weather-android-v[0-9.]+-beta$'; fi
    TAG=$(gh api "repos/$REPO/releases?per_page=100" --jq "[.[]|select(.tag_name|test(\"$re\"))]|sort_by(.created_at)|last|.tag_name // empty") || { fails+=("could not list published releases"); continue; }
    [ -n "$TAG" ] || continue
    mkdir -p "$TMP/$kind"
    if gh release download "$TAG" -D "$TMP/$kind" -p '*.apk' --clobber >/dev/null 2>&1; then
      for f in "$TMP/$kind"/*.apk; do
        v=$("$BT/aapt2" dump badging "$f" 2>/dev/null | sed -n "s/^package: .*versionCode='\([0-9]*\)'.*/\1/p")
        echo "Published $kind $TAG: versionCode ${v:-?}"
        [ -n "$v" ] && [ "$v" -gt "$MAX" ] && MAX=$v
      done
    else
      fails+=("could not download the published $kind APK ($TAG) to compare version codes")
    fi
  done
  rm -rf "$TMP"
  { [ -n "$VC" ] && [ "$VC" -gt "$MAX" ]; } || fails+=("versionCode ${VC:-?} is not higher than every published release (highest $MAX)")
fi

if [ "${#fails[@]}" -gt 0 ]; then
  echo "RELEASE GATE: REFUSED (${#fails[@]} reason(s)):"; for f in "${fails[@]}"; do echo "  - $f"; done
  exit 1
fi
echo "RELEASE GATE: PASSED"
