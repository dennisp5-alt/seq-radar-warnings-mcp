#!/bin/bash
# Runs in the CI emulator: fresh launch, scroll, manual refresh, Severe, Alerts, Radar, Models and Accuracy tabs, 130 % font.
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
shot now-00-fresh
for i in 01 02 03 04 05 06 07 08 09 10; do adb shell input swipe 540 1900 540 700 500; sleep 2; shot now-$i-scroll; done
# Back to the top, then pull down to refresh.
for i in $(seq 1 16); do adb shell input swipe 540 700 540 1900 150; done
sleep 2
adb shell input swipe 540 500 540 1700 700
sleep 20
shot refresh-after
nav Severe 444; sleep 6; shot tab-severe
nav Alerts 813; sleep 4; shot tab-alerts
nav Radar 263; sleep 8; shot tab-radar
nav Models 628; sleep 6; shot tab-models
nav Accuracy 995; sleep 6; shot tab-accuracy
# Larger system font.
adb shell settings put system font_scale 1.3
adb shell am force-stop $PKG
adb shell am start -W -n $PKG/$ACT
sleep 20
nav Now 81; sleep 3; shot font130-00
for i in 01 02 03 04 05 06; do adb shell input swipe 540 1900 540 700 500; sleep 2; shot font130-$i; done
adb shell settings put system font_scale 1.0
adb logcat -d -s AndroidRuntime:E > $E/crash-log.txt || true
