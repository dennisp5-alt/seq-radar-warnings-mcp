#!/bin/bash
# Emulator check of the Android release candidate (CI only). Writes evidence to $1.
#  1. In-place update: install the published v0.9.2 APK, open it, then install the candidate over it (same key).
#  2. Live production: the candidate's Now screen for Mooloolah Valley and Brisbane, as it is right now.
#  3. Controlled cases (staging build against tools/android-rc/mock.mjs): field fallback, stale alternative,
#     genuine zero, whole-station fallback (Mooloolah Valley); own rain and field fallback (Brisbane).
set -u
E=${1:-rc}; mkdir -p $E
PKG=au.com.seqweather.intelligence; STG=$PKG.staging; ACT=$PKG.MainActivity; MOCK=http://localhost:8788
FAIL=0
calm(){ adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null 2>&1; }
tap(){ python3 tools/e2e/ui.py tap "$1" $E/tmp.xml >/dev/null; }
# The Refresh button is shown only when no refresh is running (a tap during one is ignored by the app).
idle(){ for i in $(seq 1 45); do python3 tools/e2e/ui.py dump $E/idle.xml >/dev/null 2>&1; grep -q 'content-desc="Refresh weather for selected location"' $E/idle.xml && return 0; sleep 2; done; echo "note: still refreshing after 90 s"; }
texts(){ # visible text of the screen, one per line (scrolls a little if the card's lower lines are off screen)
  python3 tools/e2e/ui.py dump $E/$1.xml >/dev/null 2>&1
  python3 - "$E/$1.xml" > $E/$1.txt <<'PY'
import sys, xml.etree.ElementTree as ET
try: r = ET.parse(sys.argv[1]).getroot()
except Exception: sys.exit(0)
for n in r.iter('node'):
    t = (n.get('text') or '').strip()
    if t: print(t)
PY
}
expect(){ # name, file, mode (has|not), text
  if [ "$3" = has ]; then grep -qF -- "$4" $E/$2.txt && echo "PASS $1" || { echo "FAIL $1 (missing: $4)"; FAIL=1; }
  else grep -qF -- "$4" $E/$2.txt && { echo "FAIL $1 (present: $4)"; FAIL=1; } || echo "PASS $1"; fi
}
open_place(){ # pkg, place label
  adb shell am start -W -n $1/$ACT >/dev/null; sleep 6; calm
  idle; tap "Choose location"; sleep 2; tap "$2"; sleep 3; idle; sleep 2; calm
}
shot(){ adb exec-out screencap -p > $E/$1.png; texts $1; echo "   [$1] $(grep -E 'RAIN SINCE|Measured at|BOM station|°C$|^[0-9.]+$' $E/$1.txt | tr '\n' '|' | cut -c1-400)"; }
refresh(){ idle; tap "Refresh weather for selected location"; sleep 3; idle; sleep 2; calm; }
# Each controlled case starts from a cleared test app, so the screen always shows a fresh fetch of that case.
fresh(){ adb shell am force-stop $STG; adb shell pm clear $STG >/dev/null; open_place $STG "$1"; }
mockcount(){ grep -c "^mock ?station=$1 " rc/mock.log 2>/dev/null || echo 0; }

sleep 30; calm
echo "== 1. In-place update over the published v0.9.2"
adb install old/*.apk >/dev/null
open_place $PKG "Brisbane"; shot upgrade-before
adb shell am force-stop $PKG
adb shell dumpsys package $PKG | grep -m1 versionName | tee $E/version-before.txt
adb shell run-as $PKG ls shared_prefs | sort | tee $E/prefs-before.txt
prefkeys(){ adb shell run-as $PKG cat shared_prefs/seq_readonly_weather_cache.xml 2>/dev/null | grep -oE 'name="(place|selected_place)[^"]*"' | sort; }
prefkeys > $E/prefkeys-before.txt; echo "   saved place keys: $(tr '\n' ' ' < $E/prefkeys-before.txt)"
if adb install -r candidate/app-debug.apk | tee $E/update-install.txt | grep -q Success; then echo "PASS installs over v0.9.2 (same signing key, version code 29 > 28)"; else echo "FAIL update install"; FAIL=1; fi
adb shell dumpsys package $PKG | grep -m1 versionName | tee $E/version-after.txt
grep -q "versionName=0.9.3" $E/version-after.txt && echo "PASS version is 0.9.3 after update" || { echo "FAIL version after update"; FAIL=1; }
adb shell run-as $PKG ls shared_prefs | sort > $E/prefs-after.txt
prefkeys > $E/prefkeys-after.txt
lost=$(comm -23 $E/prefs-before.txt $E/prefs-after.txt | tr '\n' ' ')
[ -s $E/prefs-before.txt ] && [ -z "$lost" ] && echo "PASS app settings files kept: $(tr '\n' ' ' < $E/prefs-after.txt)" || { echo "FAIL settings files lost or unreadable: $lost"; FAIL=1; }
diff -q $E/prefkeys-before.txt $E/prefkeys-after.txt >/dev/null && echo "PASS saved place keys kept" || { echo "FAIL saved place keys changed"; FAIL=1; }
adb shell am start -W -n $PKG/$ACT >/dev/null; sleep 6; idle; shot upgrade-after
expect "chosen place (Brisbane) survives the upgrade" upgrade-after has "BRISBANE"
adb shell am force-stop $PKG

echo "== 2. Live production (candidate build)"
open_place $PKG "Mooloolah Valley"; shot live-mooloolah
echo "-- Mooloolah Valley, observation card as shown:"; grep -iE "station|rain|measured|°C|NAMBOUR" $E/live-mooloolah.txt | head -12
expect "live Mooloolah Valley screen opens" live-mooloolah has "MOOLOOLAH VALLEY"
open_place $PKG "Brisbane"; shot live-brisbane
echo "-- Brisbane, observation card as shown:"; grep -iE "station|rain|measured" $E/live-brisbane.txt | head -10
expect "live Brisbane screen opens" live-brisbane has "BRISBANE"
adb shell am force-stop $PKG

echo "== 3. Controlled cases (staging build, mock observations)"
# Keep clear of the 9 am rain reset: the mock's readings are 3-5 minutes old.
m=$(TZ=Australia/Brisbane date +%H%M); if [ "$m" -ge 0900 ] && [ "$m" -lt 0907 ]; then echo "waiting past the 9 am rain reset"; sleep 420; fi
adb install -r candidate/app-staging.apk >/dev/null
adb shell am start -W -n $STG/$ACT >/dev/null; sleep 8; adb shell am force-stop $STG
curl -s "$MOCK/__scenario?sunshine=field&brisbane=own" >/dev/null; fresh "Mooloolah Valley"; shot case-mooloolah-field
expect "Mooloolah: primary temperature kept" case-mooloolah-field has "23.2"
expect "Mooloolah: rain tile names Nambour" case-mooloolah-field has "RAIN SINCE 9 AM · NAMBOUR"
expect "Mooloolah: caption with station and time" case-mooloolah-field has "· Measured at Nambour · "
expect "Mooloolah: caption says the main station has no rain" case-mooloolah-field has "Sunshine Coast Airport has no rain reading right now."
expect "Mooloolah: built-in station label kept (no whole-station fallback)" case-mooloolah-field has "Sunshine Coast Airport BOM station (regional)"
# Refresh, without restarting or clearing the app: the header button must start a new request and update the screen.
python3 tools/android-rc/bounds.py "$E/idle.xml"
adb shell dumpsys window | grep -m2 -oE "statusBars[^,]*frame=\[[0-9,]+\]\[[0-9,]+\]" | sed 's/^/   status bar /'
curl -s "$MOCK/__scenario?sunshine=recover" >/dev/null
before=$(mockcount sunshine); refresh; after=$(mockcount sunshine); shot case-refresh-recover
[ "$after" -gt "$before" ] && echo "PASS Refresh button requests observations again ($before -> $after)" || { echo "FAIL Refresh button did not request observations ($before -> $after)"; FAIL=1; }
expect "Refresh: primary rain recovered and shown (9.0)" case-refresh-recover has "9.0"
expect "Refresh: alternative no longer shown once primary rain returns" case-refresh-recover not "Measured at Nambour"
curl -s "$MOCK/__scenario?sunshine=field" >/dev/null
before=$(mockcount sunshine); refresh; after=$(mockcount sunshine); shot case-refresh-fallback-again
[ "$after" -gt "$before" ] && echo "PASS second Refresh requests again ($before -> $after)" || { echo "FAIL second Refresh did not request ($before -> $after)"; FAIL=1; }
expect "Refresh: Nambour rain attributed again when primary rain is missing" case-refresh-fallback-again has "RAIN SINCE 9 AM · NAMBOUR"
curl -s "$MOCK/__scenario?sunshine=stale-alt" >/dev/null; fresh "Mooloolah Valley"; shot case-mooloolah-stale-alt
expect "Mooloolah: 2-hour-old alternative not shown" case-mooloolah-stale-alt not "Measured at Nambour"
expect "Mooloolah: rain tile plain when unavailable" case-mooloolah-stale-alt not "NAMBOUR"
expect "Mooloolah: stale case did load (primary shown)" case-mooloolah-stale-alt has "23.2"
curl -s "$MOCK/__scenario?sunshine=zero" >/dev/null; fresh "Mooloolah Valley"; shot case-mooloolah-zero
expect "Mooloolah: genuine zero kept, no alternative" case-mooloolah-zero not "Measured at Nambour"
expect "Mooloolah: zero shown" case-mooloolah-zero has "0.0"
curl -s "$MOCK/__scenario?sunshine=station" >/dev/null; fresh "Mooloolah Valley"; shot case-mooloolah-station
expect "Mooloolah: whole-station fallback names Nambour" case-mooloolah-station has "Nambour BOM station (standing in for Sunshine Coast Airport)"
expect "Mooloolah: built-in label replaced" case-mooloolah-station not "Sunshine Coast Airport BOM station (regional)"
expect "Mooloolah: Measured-at line names Nambour" case-mooloolah-station has "Measured at Nambour (standing in for Sunshine Coast Airport)"
curl -s "$MOCK/__scenario?brisbane=own" >/dev/null; fresh "Brisbane"; shot case-brisbane-own
expect "Brisbane: own rain, no alternative" case-brisbane-own not "Measured at Brisbane Airport"
expect "Brisbane: built-in label (Brisbane city)" case-brisbane-own has "Brisbane BOM station (city)"
expect "Brisbane: own rain value" case-brisbane-own has "0.6"
curl -s "$MOCK/__scenario?brisbane=field" >/dev/null; fresh "Brisbane"; shot case-brisbane-field
expect "Brisbane: rain tile names Brisbane Airport" case-brisbane-field has "RAIN SINCE 9 AM · BRISBANE AIRPORT"
expect "Brisbane: caption with station" case-brisbane-field has "· Measured at Brisbane Airport · "
expect "Brisbane: caption says the main station has no rain" case-brisbane-field has "Brisbane has no rain reading right now."
for t in Radar Severe Models Accuracy Alerts; do if tap "$t"; then sleep 8; calm; shot tab-$t; echo "PASS tab $t opens"; else echo "FAIL tab $t not found"; FAIL=1; fi; done
echo "-- test proxy requests:"; grep -c "^mock" rc/mock.log 2>/dev/null; grep "^mock" rc/mock.log 2>/dev/null | tail -12
adb logcat -d -b crash > $E/crash-log.txt; [ -s $E/crash-log.txt ] && { echo "FAIL app crash logged"; FAIL=1; } || echo "PASS no crash"
exit $FAIL
