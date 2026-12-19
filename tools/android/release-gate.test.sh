#!/usr/bin/env bash
# Self-test of the release gate against a real build: the CI debug APK (signed with the compromised test key,
# debuggable) must be refused for each of those reasons, with and without a pinned certificate.
set -uo pipefail
APK="${1:?usage: release-gate.test.sh <debug apk>}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; GATE="$ROOT/tools/android/release-gate.sh"; PIN="$ROOT/android-app/signing/production-cert.sha256"
ok=1; expect() { if printf '%s\n' "$OUT" | grep -q -- "$1"; then echo "  ok: $1"; else echo "  MISSING: $1"; ok=0; fi; }
echo "Case 1: debug APK, no pinned certificate"
OUT=$("$GATE" "$APK" --skip-published-check 2>&1); rc=$?; printf '%s\n' "$OUT" | sed 's/^/    /'
[ $rc -ne 0 ] && echo "  ok: refused (exit $rc)" || { echo "  FAIL: gate passed"; ok=0; }
expect "COMPROMISED certificate"; expect "no production certificate is pinned"; expect "APK is debuggable"
echo "Case 2: debug APK, a different certificate pinned (temporary, restored afterwards)"
cp "$PIN" "$PIN.bak"; echo "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" >> "$PIN"
OUT=$("$GATE" "$APK" --skip-published-check 2>&1); rc=$?; mv "$PIN.bak" "$PIN"; printf '%s\n' "$OUT" | sed 's/^/    /'
[ $rc -ne 0 ] && echo "  ok: refused (exit $rc)" || { echo "  FAIL: gate passed"; ok=0; }
expect "COMPROMISED certificate"; expect "not signed with the pinned production certificate"
echo "Case 3: the compromised certificate pinned by mistake"
cp "$PIN" "$PIN.bak"; grep -E '^[0-9a-f]{64}$' "$ROOT/android-app/signing/compromised-certs.sha256" | head -1 >> "$PIN"
OUT=$("$GATE" "$APK" --skip-published-check 2>&1); rc=$?; mv "$PIN.bak" "$PIN"; printf '%s\n' "$OUT" | sed 's/^/    /'
[ $rc -ne 0 ] && echo "  ok: refused (exit $rc)" || { echo "  FAIL: gate passed"; ok=0; }
expect "pinned certificate is on the compromised list"
[ $ok -eq 1 ] && echo "RELEASE GATE SELF-TEST: PASSED" || { echo "RELEASE GATE SELF-TEST: FAILED"; exit 1; }
