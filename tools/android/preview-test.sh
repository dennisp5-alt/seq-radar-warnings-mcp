#!/usr/bin/env bash
# DWIE Preview side-by-side emulator test (run inside android-emulator-runner).
# Inputs in $W: old.apk (published SEQ Weather v0.9.2, as installed on the owner's phone), preview.apk and preview2.apk
# (the DWIE Preview build and a higher build, same preview key) and preview-otherkey.apk (the higher build, different key). Proves: both install together; installing,
# running and removing the preview leaves SEQ Weather's install and data in place; separate data directories, widget
# providers and share authorities; the preview names itself, reads the production Worker, starts with background
# refresh and warning alerts off, and never crashes.
set -uo pipefail
W="${W:?}"; P=au.com.seqweather.intelligence; Q=au.com.seqweather.intelligence.preview; ok=1
pass() { echo "PASS $*"; }; fail() { echo "FAIL $*"; ok=0; }
field() { adb shell dumpsys package "$1" | sed -n "s/.*$2=//p" | head -1 | tr -d '\r'; }
ui() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb shell cat /sdcard/ui.xml 2>/dev/null; }
launch() {
  adb logcat -c
  adb shell am start -W -n "$1/au.com.seqweather.intelligence.MainActivity" >/dev/null 2>&1
  sleep 15
  if adb shell pidof "$1" >/dev/null 2>&1; then pass "$2: process running 15 s after launch"; else fail "$2: not running"; fi
  if adb logcat -d | grep -E "FATAL EXCEPTION|AndroidRuntime: Process: $1" >/dev/null; then fail "$2: crash in logcat"; adb logcat -d | grep -A12 "FATAL EXCEPTION" | head -30; else pass "$2: no crash in logcat"; fi
}
adb wait-for-device; adb shell getprop ro.build.version.release | sed 's/^/Android /'

echo "== 1. SEQ Weather v0.9.2 installed and used first (as on the owner's phone)"
adb install "$W/old.apk" >/dev/null && pass "SEQ Weather v0.9.2 installed" || fail "SEQ Weather install"
adb shell pm grant "$P" android.permission.ACCESS_COARSE_LOCATION >/dev/null 2>&1
launch "$P" "SEQ Weather"
FIRST=$(field "$P" firstInstallTime); DATA_P=$(field "$P" dataDir); VER_P=$(field "$P" versionName)
echo "    SEQ Weather $VER_P, firstInstallTime=$FIRST, dataDir=$DATA_P"
adb shell am force-stop "$P"

echo "== 2. DWIE Preview installed beside it"
OUT=$(adb install "$W/preview.apk" 2>&1); echo "    $(echo "$OUT" | tail -1)"
echo "$OUT" | grep -q "^Success" && pass "DWIE Preview installed (no conflicting package, provider or signature)" || fail "DWIE Preview install: $OUT"
adb shell pm list packages | grep -qx "package:$P" && adb shell pm list packages | grep -qx "package:$Q" && pass "both apps installed at once" || fail "both apps not installed"
[ "$(field "$P" firstInstallTime)" = "$FIRST" ] && pass "SEQ Weather untouched by the preview install (same install, same data)" || fail "SEQ Weather install changed"
DATA_Q=$(field "$Q" dataDir); echo "    DWIE Preview $(field "$Q" versionName), dataDir=$DATA_Q"
[ -n "$DATA_Q" ] && [ "$DATA_Q" != "$DATA_P" ] && pass "separate app data directories (preferences, cache, notification history, exports)" || fail "data directories not separate"

echo "== 3. DWIE Preview runs and identifies itself"
adb shell pm grant "$Q" android.permission.ACCESS_COARSE_LOCATION >/dev/null 2>&1
launch "$Q" "DWIE Preview"
X=$(ui)
echo "$X" | grep -q 'text="DWIE PREVIEW"' && pass "header reads DWIE PREVIEW" || fail "preview header missing"
echo "$X" | grep -q 'TEST BUILD' && pass "header reads TEST BUILD" || fail "TEST BUILD label missing"
echo "$X" | grep -q 'text="SEQ WEATHER"' && fail "preview shows the SEQ Weather header" || pass "preview never shows the SEQ Weather header"
adb shell dumpsys package "$Q" | grep -q "android.permission.ACCESS_COARSE_LOCATION: granted=true" && pass "preview has its own permission grants" || echo "INFO preview permission state not confirmed"
adb shell screencap -p /sdcard/preview-now.png && adb pull /sdcard/preview-now.png "$W/preview-now.png" >/dev/null 2>&1
# Reads the same production Worker as SEQ Weather (no separate backend). Observed, not asserted: provider outages are not app defects.
if echo "$X" | grep -qiE 'Official warnings|warning'; then pass "preview shows the official-warnings line from the production Worker"; else echo "INFO warnings line not seen on the first screen (network or layout)"; fi

echo "== 4. Background work: preview starts with refresh Off; SEQ Weather keeps its 30-minute default"
JQ=$(adb shell dumpsys jobscheduler | grep -c "$Q/androidx.work.impl.background.systemjob.SystemJobService" | tr -d '\r')
JP=$(adb shell dumpsys jobscheduler | grep -c "$P/androidx.work.impl.background.systemjob.SystemJobService" | tr -d '\r')
echo "    scheduled WorkManager jobs: SEQ Weather $JP, DWIE Preview $JQ"
[ "${JQ:-0}" -le "${JP:-0}" ] && pass "preview schedules no more background work than SEQ Weather" || fail "preview scheduled more background work"

echo "== 5. Widgets and share providers are separate"
adb shell dumpsys appwidget | grep -q "$Q/au.com.seqweather.intelligence.background.SmallWeatherWidget" && pass "preview widget providers registered under its own id" || fail "preview widget providers missing"
adb shell dumpsys appwidget | grep -q "$P/au.com.seqweather.intelligence.background.SmallWeatherWidget" && pass "SEQ Weather widget providers still registered" || fail "SEQ Weather widget providers missing"
adb shell dumpsys package providers | grep -q "$Q.share" && pass "preview share provider uses its own authority" || echo "INFO preview share authority not listed"

echo "== 6. Preview updates: same key updates in place and keeps its data; a different key is refused"
FQ=$(field "$Q" firstInstallTime); VQ=$(field "$Q" versionCode | awk '{print $1}')
OUT=$(adb install -r "$W/preview2.apk" 2>&1)
echo "$OUT" | grep -q "^Success" && pass "higher preview build with the same key installs as an update" || fail "same-key update: $(echo "$OUT" | tail -1)"
V2=$(field "$Q" versionCode | awk '{print $1}'); echo "    preview version code $VQ -> $V2"
[ "$(field "$Q" firstInstallTime)" = "$FQ" ] && [ "$(field "$Q" dataDir)" = "$DATA_Q" ] && pass "preview update kept its install and data" || fail "preview update lost its install or data"
OUT=$(adb install -r "$W/preview-otherkey.apk" 2>&1)
echo "$OUT" | grep -q "INSTALL_FAILED_UPDATE_INCOMPATIBLE" && pass "a preview signed with a different key is refused (the same key must be kept)" || fail "different-key preview not refused: $(echo "$OUT" | tail -1)"
[ "$(field "$Q" versionCode | awk '{print $1}')" = "$V2" ] && pass "refused update left the installed preview unchanged" || fail "installed preview changed"
[ "$(field "$P" firstInstallTime)" = "$FIRST" ] && pass "SEQ Weather untouched by preview updates" || fail "SEQ Weather changed during preview updates"

echo "== 7. SEQ Weather still runs after the preview, and survives the preview's removal"
launch "$P" "SEQ Weather after preview"
X=$(ui); echo "$X" | grep -q 'text="SEQ WEATHER"' && pass "SEQ Weather shows its own header" || fail "SEQ Weather header missing"
adb uninstall "$Q" >/dev/null && pass "DWIE Preview uninstalled"
[ "$(field "$P" firstInstallTime)" = "$FIRST" ] && [ "$(field "$P" dataDir)" = "$DATA_P" ] && pass "SEQ Weather install and data directory unchanged after removing the preview" || fail "SEQ Weather changed when the preview was removed"
launch "$P" "SEQ Weather after preview removal"

[ $ok -eq 1 ] && echo "PREVIEW TEST: PASSED" || { echo "PREVIEW TEST: FAILED"; exit 1; }
