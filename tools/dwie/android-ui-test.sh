#!/usr/bin/env bash
# Emulator walk-through of DWIE Investigate (run inside android-emulator-runner). Installs the APK, opens every
# destination and sub-tab, switches place and version, rotates, and checks for crashes. Screenshots are written as
# small JPEGs to $SHOTS and printed afterwards as base64 between markers (the app shows only stored public records).
set -uo pipefail
APK="${APK:?}"; SHOTS="${SHOTS:?}"; P=au.com.seqweather.intelligence.investigate.experimental
HERE="$(cd "$(dirname "$0")" && pwd)"; ok=1; n=0
pass() { echo "PASS $*"; }; fail() { echo "FAIL $*"; ok=0; }
dump() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb exec-out cat /sdcard/ui.xml > /tmp/ui.xml; }
alive() { adb shell pidof "$P" >/dev/null 2>&1; }
shot() { n=$((n+1)); f=$(printf '%s/%02d-%s.png' "$SHOTS" "$n" "$1"); adb exec-out screencap -p > "$f"; }
tap() { # tap element with exact text; scroll the chip row / page if needed
  local t="$1" xy; for attempt in 1 2 3 4; do
    dump; if xy=$(python3 "$HERE/android-ui-walk.py" /tmp/ui.xml "$t" ${2:-}); then adb shell input tap $xy; sleep 2; return 0; fi
    case $attempt in 1|2) adb shell input swipe 900 600 200 600 300;; 3) adb shell input swipe 200 600 900 600 300; adb shell input swipe 200 600 900 600 300;; esac; sleep 1
  done; return 1; }
adb wait-for-device; echo "Android $(adb shell getprop ro.build.version.release | tr -d '\r'), $(adb shell wm size | tr -d '\r'), $(adb shell wm density | tr -d '\r')"
adb install -r "$APK" >/dev/null && pass "installed" || { fail "install"; exit 1; }
adb logcat -c; adb shell monkey -p "$P" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 10
alive && pass "launched" || fail "not running after launch"; shot launch
declare -A SUBS=( [Overview]="Summary|Confidence|Accuracy" [Investigate]="Atmosphere|Soundings|Models|Ensembles|Evolution" [Regional]="Map|Observations" [Tropical]="Scenarios|Evolution" [Reports]="Full report|External forecasts|Independent vs BOM|Sources & usage|New investigation" )
for d in Overview Investigate Regional Tropical Reports; do
  tap "$d" --last && pass "opened $d" || fail "could not open $d"
  IFS='|' read -ra S <<< "${SUBS[$d]}"
  for s in "${S[@]}"; do
    if tap "$s"; then alive && pass "$d / $s" || fail "crash on $d / $s"; shot "$(echo "$d-$s" | tr ' &/' '___')"; else fail "sub-tab not found: $d / $s"; fi
  done
done
echo "== place and version pickers"
adb shell input keyevent 4 >/dev/null 2>&1; tap "Overview" --last; tap "Summary"; adb shell input swipe 540 700 540 1800 300; sleep 1
dump; PLACE=$(python3 - <<'PY'
import xml.etree.ElementTree as ET
for n in ET.parse('/tmp/ui.xml').iter('node'):
    t = n.get('text') or ''
    if t.endswith('▾') and ('Mooloolah' in t or 'Toowoomba' in t): print(t); break
PY
)
echo "place chip: $PLACE"
if [ -n "$PLACE" ] && tap "$PLACE"; then
  case "$PLACE" in *Toowoomba*) OTHER="Mooloolah Valley";; *) OTHER="Toowoomba";; esac
  if tap "$OTHER" --last; then alive && pass "switched place to $OTHER" || fail "crash switching place"; shot "place-$(echo $OTHER | tr ' ' '_')"; else fail "place $OTHER not in menu"; adb shell input keyevent 4; fi
else fail "place picker not found"; fi
sleep 1; dump; VER=$(python3 - <<'PY'
import xml.etree.ElementTree as ET
for n in ET.parse('/tmp/ui.xml').iter('node'):
    t = n.get('text') or ''
    if 'issued' in t and t.endswith('▾'): print(t); break
PY
)
echo "version chip: $VER"
if [ -n "$VER" ] && tap "$VER"; then
  dump; V1=$(python3 - <<'PY'
import xml.etree.ElementTree as ET
for n in ET.parse('/tmp/ui.xml').iter('node'):
    t = n.get('text') or ''
    if t.startswith('v1'): print(t); break
PY
)
  if [ -n "$V1" ] && tap "$V1"; then alive && pass "switched version to v1" || fail "crash switching version"; shot version-v1; else fail "v1 not in version menu"; adb shell input keyevent 4; fi
else fail "version picker not found"; fi
echo "== rotation and back"
adb shell settings put system accelerometer_rotation 0; adb shell settings put system user_rotation 1; sleep 3
alive && pass "landscape: still running" || fail "crash on rotation"; shot landscape
adb shell settings put system user_rotation 0; sleep 3; adb shell input keyevent 4; sleep 2
echo "== crash log"
if adb logcat -d | grep -E "FATAL EXCEPTION|AndroidRuntime: Process: $P" >/dev/null; then fail "crash in logcat"; adb logcat -d | grep -A20 "FATAL EXCEPTION" | head -40; else pass "no crash in logcat"; fi
adb logcat -d | grep -iE "ANR in $P|Skipped [0-9]{3,} frames" | head -5
[ $ok -eq 1 ] && echo "UI TEST: PASSED" || echo "UI TEST: FAILED"
echo "$ok" > "$SHOTS/../ui-ok"
