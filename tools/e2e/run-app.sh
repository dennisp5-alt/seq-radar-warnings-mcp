#!/bin/bash
# Runs in the CI emulator: fresh launch, scroll, manual refresh, Severe and Alerts tabs, 130 % font.
set -u
E=e2e; mkdir -p $E
PKG=au.com.seqweather.intelligence.staging
ACT=au.com.seqweather.intelligence.MainActivity
APK=android-app/app/build/outputs/apk/staging/app-staging.apk
shot(){ adb exec-out screencap -p > $E/$1.png; python3 tools/e2e/ui.py dump $E/$1.xml; }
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
python3 tools/e2e/ui.py tap Severe $E/tmp.xml; sleep 6; shot 07-severe
python3 tools/e2e/ui.py tap Alerts $E/tmp.xml; sleep 4; shot 08-alerts
# Larger system font.
adb shell settings put system font_scale 1.3
adb shell am force-stop $PKG
adb shell am start -W -n $PKG/$ACT
sleep 20
python3 tools/e2e/ui.py tap Now $E/tmp.xml; sleep 3; shot 09-now-font130
for i in 10 11 12; do adb shell input swipe 540 1900 540 700 500; sleep 2; shot $i-now-font130-scroll; done
adb shell settings put system font_scale 1.0
adb logcat -d -s AndroidRuntime:E > $E/crash-log.txt || true
