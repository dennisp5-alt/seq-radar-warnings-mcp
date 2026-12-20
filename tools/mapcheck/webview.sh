#!/bin/bash
# Real Android System WebView (CI emulator): the app's Radar tab, which loads /map in a WebView.
#   before: debug build of the installed app, pointed at production (the live page as it is now)
#   after:  staging build of the same app, pointed at this branch's Worker running locally (http://10.0.2.2:8787)
# Test builds only, signed by the build with the repo's test key; nothing is installed anywhere else or published.
set -u
E=${1:-mapcheck}; mkdir -p $E
ACT=au.com.seqweather.intelligence.MainActivity
calm(){ adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null 2>&1; }
nav(){ python3 tools/e2e/ui.py tap "$1" $E/tmp.xml || adb shell input tap $2 2265; }
sleep 40; calm
adb shell dumpsys package com.google.android.webview 2>/dev/null | grep -m1 versionName | sed 's/^ */WebView /' | tee $E/webview-version.txt
adb shell dumpsys package com.android.webview 2>/dev/null | grep -m1 versionName | sed 's/^ */WebView (AOSP) /' | tee -a $E/webview-version.txt
adb install -r android-app/app/build/outputs/apk/debug/app-debug.apk
adb install -r android-app/app/build/outputs/apk/staging/app-staging.apk
run(){
  local pkg=$1 name=$2
  adb shell pm clear $pkg >/dev/null; adb logcat -c
  adb shell am start -W -n $pkg/$ACT; sleep 25; calm
  nav Radar 263; sleep 35; calm
  adb exec-out screencap -p > $E/$name.png
  python3 tools/e2e/ui.py dump $E/$name.xml >/dev/null 2>&1
  adb logcat -d | grep -iE "chromium|console" | tail -60 > $E/$name-console.txt
  adb shell am force-stop $pkg
  # The page's own words as the WebView exposes them (accessibility tree), and its console, into the job log.
  echo "---- $name: on-screen text"
  python3 - "$E/$name.xml" <<'PYX'
import sys, xml.etree.ElementTree as ET
try: root = ET.parse(sys.argv[1]).getroot()
except Exception as e: print('no UI dump', e); sys.exit(0)
seen = []
for n in root.iter('node'):
    t = (n.get('text') or n.get('content-desc') or '').strip()
    if t and t not in seen and any(k in t for k in ('AEST', 'frame', 'Frame', 'map', 'Map', 'radar', 'Radar', 'OpenStreetMap', 'Leaflet', 'Latest', 'unavailable', 'BOM')):
        seen.append(t); print('   ', t[:200])
PYX
  echo "---- $name: WebView console"; sed 's/^/    /' $E/$name-console.txt | tail -25
}
run au.com.seqweather.intelligence webview-before-production
run au.com.seqweather.intelligence.staging webview-after-branch
ls -la $E
