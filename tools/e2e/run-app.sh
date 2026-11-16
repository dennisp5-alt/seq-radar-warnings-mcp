#!/bin/bash
# Runs in the CI emulator: fresh launch, scroll, manual refresh, Severe and Alerts tabs, 130 % font.
set -u
E=e2e; mkdir -p $E
PKG=au.com.seqweather.intelligence.staging
ACT=au.com.seqweather.intelligence.MainActivity
APK=android-app/app/build/outputs/apk/staging/app-staging.apk
# Dismiss any system dialog (e.g. a System UI "isn't responding" prompt on a slow CI emulator).
calm(){ adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null 2>&1; }
shot(){ calm; sleep 1; adb exec-out screencap -p > $E/$1.png; python3 tools/e2e/ui.py dump $E/$1.xml; }
# Bottom navigation by label, falling back to the bar's position (Pixel 6 profile, 1080×2400).
nav(){ python3 tools/e2e/ui.py tap "$1" $E/tmp.xml || adb shell input tap $2 2265; }
sleep 40; calm
adb install -r "$APK"
adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS || true
adb shell settings put system font_scale 1.0
# Fresh launch with no saved data.
adb shell pm clear $PKG
adb shell am start -W -n $PKG/$ACT
sleep 25
shot 01-now-fresh
for i in 2 3 4 5; do adb shell input swipe 540 1900 540 700 500; sleep 2; shot 0$i-now-scroll; done
# Back to the top, then pull down to refresh.
for i in 1 2 3 4 5 6 7 8; do adb shell input swipe 540 700 540 1900 150; done
sleep 2
adb shell input swipe 540 500 540 1700 700
sleep 20
shot 06-now-after-refresh
nav Severe 444; sleep 6; shot 07-severe
nav Alerts 813; sleep 4; shot 08-alerts
# Larger system font.
adb shell settings put system font_scale 1.3
adb shell am force-stop $PKG
adb shell am start -W -n $PKG/$ACT
sleep 20
nav Now 81; sleep 3; shot 09-now-font130
for i in 10 11 12; do adb shell input swipe 540 1900 540 700 500; sleep 2; shot $i-now-font130-scroll; done
adb shell settings put system font_scale 1.0
adb logcat -d -s AndroidRuntime:E > $E/crash-log.txt || true
