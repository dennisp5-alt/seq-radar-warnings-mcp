#!/usr/bin/env bash
# Emulator check of a SIGNED release candidate (run inside android-emulator-runner). No secrets.
#   1. The published v0.9.2 (old, compromised key) cannot be updated by the candidate: clean install required.
#   2. Clean install: version, launch, no crash.
#   3. Live data on the Now screen for Mooloolah Valley and Brisbane (station named), the other tabs open.
#   4. The chosen place is kept after the app is closed and reopened.
# Usage: candidate-check.sh <candidate.apk> <old v0.9.2 apk>
set -uo pipefail
NEW="${1:?}"; OLD="${2:?}"; P=au.com.seqweather.intelligence; ACT="$P/.MainActivity"; E=candidate-evidence; mkdir -p "$E"; FAIL=0
pass(){ echo "PASS $*"; }; fail(){ echo "FAIL $*"; FAIL=1; }
tap(){ python3 tools/e2e/ui.py tap "$1" "$E/tmp.xml" >/dev/null; }
screen(){ python3 tools/e2e/ui.py dump "$E/$1.xml" >/dev/null 2>&1; python3 - "$E/$1.xml" > "$E/$1.txt" <<'PY'
import sys, xml.etree.ElementTree as ET
try: r = ET.parse(sys.argv[1]).getroot()
except Exception: sys.exit(0)
for n in r.iter('node'):
    t = n.get('text') or n.get('content-desc') or ''
    if t.strip(): print(t.strip())
PY
}
has(){ grep -qF -- "$2" "$E/$1.txt"; }
idle(){ for _ in $(seq 1 45); do python3 tools/e2e/ui.py dump "$E/idle.xml" >/dev/null 2>&1; grep -q 'content-desc="Refresh weather for selected location"' "$E/idle.xml" && return 0; sleep 2; done; echo "note: still refreshing after 90 s"; }
calm(){ adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null 2>&1; }
open_place(){ adb shell am start -W -n "$ACT" >/dev/null; sleep 6; calm; idle; tap "Choose location"; sleep 2; tap "$1"; sleep 3; idle; sleep 2; calm; }
adb wait-for-device; adb logcat -c
echo "== 1. Update over the published v0.9.2 (old key)"
adb install "$OLD" >/dev/null && pass "v0.9.2 installed" || fail "v0.9.2 install"
OUT=$(adb install -r "$NEW" 2>&1); echo "    $(echo "$OUT" | tail -1)"
grep -q INSTALL_FAILED_UPDATE_INCOMPATIBLE <<<"$OUT" && pass "candidate refused as an update over the old key (clean install required)" || fail "expected INSTALL_FAILED_UPDATE_INCOMPATIBLE"
echo "== 2. Clean install"
adb uninstall "$P" >/dev/null && pass "old app uninstalled"
adb install "$NEW" >/dev/null && pass "candidate installed" || fail "candidate install"
adb shell dumpsys package "$P" | grep -m2 -E "versionName|versionCode" | sed 's/^ */    /'
DUMP=$(adb shell dumpsys package "$P"); grep -q "DEBUGGABLE" <<<"$DUMP" && fail "installed app is debuggable" || pass "not debuggable"
adb shell pm grant "$P" android.permission.ACCESS_COARSE_LOCATION 2>/dev/null; adb shell pm grant "$P" android.permission.POST_NOTIFICATIONS 2>/dev/null
echo "== 3. Live data"
open_place "Mooloolah Valley"; screen mooloolah; adb exec-out screencap -p > "$E/mooloolah.png"
grep -iE "station|°C|rain" "$E/mooloolah.txt" | head -6 | sed 's/^/    /'
has mooloolah "BOM station" && pass "Mooloolah Valley: station named" || fail "Mooloolah Valley: no station line"
grep -qE "^-?[0-9]+(\.[0-9])?$|°C" "$E/mooloolah.txt" && pass "Mooloolah Valley: readings shown" || fail "Mooloolah Valley: no readings"
open_place "Brisbane"; screen brisbane; adb exec-out screencap -p > "$E/brisbane.png"
grep -iE "station" "$E/brisbane.txt" | head -3 | sed 's/^/    /'
has brisbane "Brisbane BOM station (city)" || has brisbane "standing in for Brisbane" && pass "Brisbane: city station (or its named stand-in)" || fail "Brisbane: station line not as expected"
for t in Radar Severe Models Accuracy Alerts; do if tap "$t"; then sleep 8; calm; screen "tab-$t"; adb exec-out screencap -p > "$E/tab-$t.png"; pass "tab $t opens"; else fail "tab $t not found"; fi; done
echo "== 4. Place kept after closing"
adb shell am force-stop "$P"; adb shell am start -W -n "$ACT" >/dev/null; sleep 6; idle; screen reopen
has reopen "BRISBANE" || has reopen "Brisbane" && pass "Brisbane still selected after reopening" || fail "place not kept"
adb logcat -d | grep -E "FATAL EXCEPTION|AndroidRuntime: Process: $P" >/dev/null && { fail "crash in logcat"; adb logcat -d | grep -A12 "FATAL EXCEPTION" | head -30; } || pass "no crash"
[ $FAIL -eq 0 ] && echo "CANDIDATE CHECK: PASSED" || { echo "CANDIDATE CHECK: FAILED"; exit 1; }
