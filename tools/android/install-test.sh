#!/usr/bin/env bash
# Emulator install test for the signing migration (run inside android-emulator-runner).
# Inputs in $W: old.apk (published v0.9.2, compromised test key), new100.apk and new101.apk (release builds signed with
# the same throwaway CI key). Proves: no update over the old key; clean install runs; same-key update keeps the
# install, permissions and widget providers; downgrade refused.
set -uo pipefail
W="${W:?}"; P=au.com.seqweather.intelligence; ok=1
pass() { echo "PASS $*"; }; fail() { echo "FAIL $*"; ok=0; }
info() { adb shell dumpsys package "$P" | grep -E "versionCode=|firstInstallTime=|lastUpdateTime=" | head -3 | sed 's/^ */    /'; }
launch() {
  adb logcat -c
  adb shell am start -W -n "$P/.MainActivity" >/dev/null 2>&1
  sleep 10
  if adb shell pidof "$P" >/dev/null 2>&1; then pass "$1: app process running 10 s after launch"; else fail "$1: app not running"; fi
  if adb logcat -d | grep -E "FATAL EXCEPTION|AndroidRuntime: Process: $P" >/dev/null; then fail "$1: crash in logcat"; adb logcat -d | grep -A12 "FATAL EXCEPTION" | head -30; else pass "$1: no crash in logcat"; fi
  adb shell dumpsys activity activities | grep -q "mResumedActivity.*$P" && pass "$1: MainActivity resumed" || echo "INFO $1: resumed activity not confirmed"
}
adb wait-for-device; adb shell getprop ro.build.version.release | sed 's/^/Android /'

echo "== 1. Old app (v0.9.2, compromised key) installed"
adb install "$W/old.apk" >/dev/null && pass "v0.9.2 installed" || fail "v0.9.2 install"
info
echo "== 2. New-key build cannot replace it (clean install required)"
OUT=$(adb install -r "$W/new100.apk" 2>&1); echo "    $OUT" | tail -1
echo "$OUT" | grep -q "INSTALL_FAILED_UPDATE_INCOMPATIBLE" && pass "update over the old key refused (signatures differ)" || fail "expected INSTALL_FAILED_UPDATE_INCOMPATIBLE"
echo "== 3. Clean install of the new-key build"
adb uninstall "$P" >/dev/null && pass "old app uninstalled"
adb install "$W/new100.apk" >/dev/null && pass "new-key build installed" || fail "new-key build install"
info; FIRST=$(adb shell dumpsys package "$P" | sed -n 's/.*firstInstallTime=//p' | head -1)
adb shell pm grant "$P" android.permission.ACCESS_COARSE_LOCATION && pass "location permission granted"
launch "new-key build"
adb shell dumpsys appwidget | grep -E "provider=.*$P" | sed 's/^ */    /' | sort -u | head -4
adb shell dumpsys appwidget | grep -q "SmallWeatherWidget" && pass "widget providers registered" || fail "widget providers missing"
echo "== 4. Signed update to versionCode 101 (same key)"
adb install -r "$W/new101.apk" >/dev/null && pass "update installed in place" || fail "update install"
info
V=$(adb shell dumpsys package "$P" | sed -n 's/.*versionCode=\([0-9]*\).*/\1/p' | head -1); [ "$V" = 101 ] && pass "versionCode is 101" || fail "versionCode $V"
F2=$(adb shell dumpsys package "$P" | sed -n 's/.*firstInstallTime=//p' | head -1); [ "$F2" = "$FIRST" ] && pass "firstInstallTime unchanged: updated in place, app data kept" || fail "firstInstallTime changed ($FIRST -> $F2)"
adb shell dumpsys package "$P" | grep -q "android.permission.ACCESS_COARSE_LOCATION: granted=true" && pass "location permission still granted after update" || fail "permission lost on update"
adb shell dumpsys appwidget | grep -q "SmallWeatherWidget" && pass "widget providers still registered after update" || fail "widget providers missing after update"
launch "update"
echo "== 5. Downgrade to versionCode 100 refused by a normal install"
OUT=$(adb install -r "$W/new100.apk" 2>&1); echo "$OUT" | sed 's/^/    /' | tail -2
echo "$OUT" | grep -q "INSTALL_FAILED_VERSION_DOWNGRADE" && pass "normal install of a lower version refused" || fail "expected INSTALL_FAILED_VERSION_DOWNGRADE"
V=$(adb shell dumpsys package "$P" | sed -n 's/.*versionCode=\([0-9]*\).*/\1/p' | head -1); [ "$V" = 101 ] && pass "still versionCode 101" || fail "versionCode now $V"
echo "INFO emulator build type: $(adb shell getprop ro.build.type | tr -d '\r') (a forced 'adb install -d' downgrade is possible on userdebug emulator images, not on consumer phones with a non-debuggable app)"
[ $ok -eq 1 ] && echo "INSTALL TEST: PASSED" || { echo "INSTALL TEST: FAILED"; exit 1; }
