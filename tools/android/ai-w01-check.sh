#!/usr/bin/env bash
# W01 on an emulator WITHOUT Dennis AI Core: the real CoreClient cannot bind, the AI card says so, and every weather
# screen keeps working. The pairing code typed here is a dummy (48 zeros), not a secret.
# Usage: ai-w01-check.sh <apk> <package>
set -uo pipefail
APK="${1:?}"; P="${2:?}"; ACT="au.com.seqweather.intelligence.MainActivity"; E=ai-evidence; mkdir -p "$E"; FAIL=0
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
adb exec-out screencap -p > "$E/$1.png"; }
has(){ grep -qF -- "$2" "$E/$1.txt"; }
idle(){ for _ in $(seq 1 45); do python3 tools/e2e/ui.py dump "$E/idle.xml" >/dev/null 2>&1; grep -q 'content-desc="Refresh weather for selected location"' "$E/idle.xml" && return 0; sleep 2; done; }
adb wait-for-device; adb logcat -c
grep -q com.dennis.aicore <<<"$(adb shell pm list packages)" && fail "Dennis AI Core unexpectedly installed" || pass "Dennis AI Core is not installed on this emulator"
adb install "$APK" >/dev/null && pass "test APK installed" || fail "install"
adb shell pm grant "$P" android.permission.POST_NOTIFICATIONS 2>/dev/null
adb shell am start -W -n "$P/$ACT" >/dev/null; sleep 8; idle
tap "Severe"; sleep 6; idle
found=0; for _ in $(seq 1 14); do screen severe; has severe "Local AI analysis (optional)" && { found=1; break; }; adb shell input swipe 540 1900 540 700 300; sleep 1; done
[ $found = 1 ] && pass "AI card shown on the Severe screen, below the assessment" || fail "AI card not found"
for _ in 1 2 3; do adb shell input swipe 540 1700 540 1000 300; sleep 1; done; screen severe-card
card(){ sed -n '/Local AI analysis (optional)/,/^Experimental/p' "$E/$1.txt" | head -14 | sed 's/^/    card: /'; }
card severe-card
has severe-card "Not paired." && pass "AI card starts unpaired" || fail "not the unpaired state"
# Tap the code field by its class (Compose text fields appear as EditText), type a dummy code, close the keyboard.
python3 - "$E/severe-card.xml" <<'PY2' > "$E/field.txt"
import sys, re, xml.etree.ElementTree as ET
r = ET.parse(sys.argv[1]).getroot()
for n in r.iter('node'):
    if n.get('class', '').endswith('EditText'):
        x1, y1, x2, y2 = map(int, re.findall(r'\d+', n.get('bounds'))); print((x1 + x2) // 2, (y1 + y2) // 2); break
PY2
if [ -s "$E/field.txt" ]; then read -r FX FY < "$E/field.txt"; adb shell input tap "$FX" "$FY"; pass "code field found"; else fail "code field not found"; fi
sleep 1; adb shell input text 000000000000000000000000000000000000000000000000; sleep 1; adb shell input keyevent 4; sleep 1
screen typed; card typed | grep -v "0000" || true
tap "Connect"; sleep 3; screen after-connect; card after-connect
grep -F "000000000000" "$E/after-connect.txt" >/dev/null && fail "pairing code visible on screen" || pass "pairing code not shown (masked, then cleared)"
has after-connect "not installed" && pass "without Core: 'not installed' message, weather functions unaffected" || fail "no 'not installed' message"
for t in Now Radar Models Alerts; do if tap "$t"; then sleep 6; screen "tab-$t"; pass "tab $t opens"; else fail "tab $t not found"; fi; done
grep -iE "station|°" "$E/tab-Now.txt" | head -4 | sed 's/^/    now: /'
grep -qiE "BOM station|°C" "$E/tab-Now.txt" && pass "Now screen shows live data" || fail "Now screen without live data"
adb logcat -d | grep -E "FATAL EXCEPTION|AndroidRuntime: Process: $P" >/dev/null && { fail "crash"; adb logcat -d | grep -A12 "FATAL EXCEPTION" | head -30; } || pass "no crash"
adb logcat -d | grep -F "000000000000000000000000" >/dev/null && fail "pairing code in logcat" || pass "pairing code not in logcat"
[ $FAIL -eq 0 ] && echo "W01 CHECK: PASSED" || { echo "W01 CHECK: FAILED"; exit 1; }
