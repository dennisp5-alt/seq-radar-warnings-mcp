#!/usr/bin/env bash
# Self-test of the release gate on real APKs. No signing secret is used.
#   A. The published v0.9.2 APK (signed with the compromised test key, debuggable) is refused.
#   B. An unsigned release build is refused.
#   C. A release build signed with a throwaway CI test key is refused while no production certificate is pinned.
#   D. The same APK passes when (temporarily) that throwaway certificate is pinned: the gate accepts a correctly
#      signed, non-debuggable release build. The throwaway key exists only on the CI runner and is deleted.
#   E. The compromised certificate pinned by mistake is refused.
# Usage: release-gate.test.sh <unsigned release apk>   (GH_TOKEN and GITHUB_REPOSITORY set; ANDROID_HOME set)
set -uo pipefail
UNSIGNED="${1:?usage: release-gate.test.sh <unsigned release apk>}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; GATE="$ROOT/tools/android/release-gate.sh"; PIN="$ROOT/android-app/signing/production-cert.sha256"
BT="$ANDROID_HOME/build-tools/36.0.0"; W=$(mktemp -d); trap 'rm -rf "$W"; [ -f "$PIN.bak" ] && mv "$PIN.bak" "$PIN"' EXIT
ok=1; expect() { if printf '%s\n' "$OUT" | grep -q -- "$1"; then echo "  ok: $1"; else echo "  MISSING: $1"; ok=0; fi; }
run() { OUT=$("$GATE" "$1" --skip-published-check 2>&1); rc=$?; printf '%s\n' "$OUT" | sed 's/^/    /'; }
refused() { [ $rc -ne 0 ] && echo "  ok: refused (exit $rc)" || { echo "  FAIL: gate passed"; ok=0; }; }
pin() { cp "$PIN" "$PIN.bak"; echo "$1" > "$PIN"; }
unpin() { mv "$PIN.bak" "$PIN"; }

echo "Case A: published v0.9.2 APK (compromised key)"
TAG=$(gh api "repos/$GITHUB_REPOSITORY/releases?per_page=100" --jq '[.[]|select(.tag_name|test("^seq-weather-android-v[0-9.]+$"))]|sort_by(.created_at)|last|.tag_name')
gh release download "$TAG" -D "$W/old" -p '*.apk' >/dev/null 2>&1 && OLD=$(ls "$W"/old/*.apk | head -1) || { echo "  FAIL: could not download $TAG"; exit 1; }
run "$OLD"; refused; expect "COMPROMISED certificate"; expect "APK is debuggable"

echo "Case B: unsigned release build"
run "$UNSIGNED"; refused; expect "no signing certificate found"

echo "Case C: release build signed with a throwaway CI test key (not the pinned production certificate)"
PASS=$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 24)
keytool -genkeypair -storetype PKCS12 -keystore "$W/throwaway.p12" -alias throwaway -keyalg RSA -keysize 2048 -validity 2 \
  -dname "CN=CI throwaway test key, O=NOT FOR RELEASE" -storepass "$PASS" -keypass "$PASS" >/dev/null 2>&1
"$BT/zipalign" -f -p 4 "$UNSIGNED" "$W/aligned.apk"
"$BT/apksigner" sign --ks "$W/throwaway.p12" --ks-pass "pass:$PASS" --ks-key-alias throwaway --out "$W/test-signed.apk" "$W/aligned.apk"
TCERT=$("$BT/apksigner" verify --print-certs "$W/test-signed.apk" | sed -n 's/.*certificate SHA-256 digest: //p' | head -1)
run "$W/test-signed.apk"; refused
printf '%s\n' "$OUT" | grep -qE "no production certificate is pinned|not signed with the pinned production certificate" && echo "  ok: refused as not the production certificate" || { echo "  MISSING: production-certificate refusal"; ok=0; }
printf '%s\n' "$OUT" | grep -q "debuggable" && { echo "  FAIL: release build reported debuggable"; ok=0; } || echo "  ok: release build is not debuggable"

echo "Case D: same APK with the throwaway certificate pinned temporarily (positive control)"
pin "$TCERT"; run "$W/test-signed.apk"; unpin
[ $rc -eq 0 ] && echo "  ok: passed (exit 0)" || { echo "  FAIL: a correctly signed release build was refused"; ok=0; }

echo "Case E: the compromised certificate pinned by mistake"
pin "$(grep -E '^[0-9a-f]{64}$' "$ROOT/android-app/signing/compromised-certs.sha256" | head -1)"; run "$OLD"; unpin
refused; expect "pinned certificate is on the compromised list"

[ $ok -eq 1 ] && echo "RELEASE GATE SELF-TEST: PASSED" || { echo "RELEASE GATE SELF-TEST: FAILED"; exit 1; }
