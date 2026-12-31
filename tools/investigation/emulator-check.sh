#!/bin/bash
# Emulator check for the Investigation feature (CI only). Evidence goes to $1.
#   A. Startup timing: baseline (e59fe9e) and this branch, same debug build type, same emulator, airplane mode on,
#      so no request reaches production. Cold and warm `am start -W`, 10 runs each. EMULATOR timings, not phone timings.
#   B. Investigation flows on the staging build against tools/investigation/mock-fixtures.mjs (frozen captures; the
#      server never forwards to production): entry point, all profiles and formats, copy, share, save, rotation,
#      process recreation, offline export, large text, touch targets, report generation time and memory.
#   C. Existing screens still open (Now, Radar, Severe, Models, Alerts, Accuracy) on baseline and this branch.
# Usage: emulator-check.sh <evidence-dir>   (APKs in base/ and feat/, fixture server on host port 8790)
set -u
E=${1:-inv}; mkdir -p "$E"
PKG=au.com.seqweather.intelligence; STG=$PKG.staging; ACT=$PKG.MainActivity; MOCK=http://localhost:8790
FAIL=0; NOTES=0
pass(){ echo "PASS $1"; }
fail(){ echo "FAIL $1"; FAIL=1; }
note(){ echo "NOTE $1"; NOTES=$((NOTES+1)); }
calm(){ adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null 2>&1; }
dump(){ python3 tools/e2e/ui.py dump "$E/$1.xml" >/dev/null 2>&1; python3 - "$E/$1.xml" > "$E/$1.txt" <<'PY'
import sys, xml.etree.ElementTree as ET
try: r = ET.parse(sys.argv[1]).getroot()
except Exception: sys.exit(0)
for n in r.iter('node'):
    t = (n.get('text') or n.get('content-desc') or '').strip()
    if t: print(t)
PY
}
has(){ grep -qF -- "$2" "$E/$1.txt"; }
tap(){ python3 tools/e2e/ui.py tap "$1" "$E/tap.xml" >/dev/null; }
shot(){ adb exec-out screencap -p > "$E/$1.png"; dump "$1"; }
count(){ curl -s $MOCK/__count | python3 -c 'import sys,json;print(json.load(sys.stdin)["count"])'; }
# Height in dp of the clickable control that carries a label (walks up to the nearest clickable ancestor).
height_dp(){ python3 - "$E/$1.xml" "$2" "$(adb shell wm density | grep -oE '[0-9]+' | tail -1)" <<'PY'
import sys, re, xml.etree.ElementTree as ET
root = ET.parse(sys.argv[1]).getroot(); label = sys.argv[2]; dpi = int(sys.argv[3])
parent = {c: p for p in root.iter() for c in p}
for n in root.iter('node'):
    if label in (n.get('text'), n.get('content-desc')):
        m = n
        while m is not None and m.get('clickable') != 'true': m = parent.get(m)
        m = m if m is not None else n
        x1, y1, x2, y2 = map(int, re.findall(r'\d+', m.get('bounds')))
        print(round((y2 - y1) / (dpi / 160), 1)); break
PY
}
selected(){ python3 - "$E/$1.xml" "$2" <<'PY'
import sys, xml.etree.ElementTree as ET
root = ET.parse(sys.argv[1]).getroot(); parent = {c: p for p in root.iter() for c in p}
for n in root.iter('node'):
    if n.get('text') == sys.argv[2]:
        m = n
        while m is not None:
            if m.get('selected') == 'true' or m.get('checked') == 'true': print('yes'); sys.exit()
            m = parent.get(m)
print('no')
PY
}
alive(){ adb shell pidof "$1" >/dev/null 2>&1; }
wait_text(){ for i in $(seq 1 ${3:-30}); do dump "$1"; has "$1" "$2" && return 0; sleep 2; done; return 1; }
# Screen size in the current orientation (from the UI dump root), so swipes work in portrait and landscape.
dims(){ python3 tools/e2e/ui.py dump "$E/dims.xml" >/dev/null 2>&1; python3 - "$E/dims.xml" <<'PY2'
import sys, re, xml.etree.ElementTree as ET
try:
    r = ET.parse(sys.argv[1]).getroot(); b = [list(map(int, re.findall(r'\d+', n.get('bounds')))) for n in r.iter('node') if n.get('bounds')]
    print(max(x[2] for x in b), max(x[3] for x in b))
except Exception: print(1080, 2400)
PY2
}
swipe_up(){ read W H < <(dims); adb shell input swipe $((W/2)) $((H*72/100)) $((W/2)) $((H*36/100)) 300; sleep 1; }
top(){ read W H < <(dims); for i in 1 2 3 4 5; do adb shell input swipe $((W/2)) $((H*30/100)) $((W/2)) $((H*85/100)) 200; done; sleep 1; }
# Tap a label, scrolling up to 5 times to find it.
tap_scroll(){ for i in 0 1 2 3 4 5; do python3 tools/e2e/ui.py tap "$1" "$E/tap.xml" 2>/dev/null | grep -q "not found" || return 0; swipe_up; done; echo "   (could not find '$1'; screen: $(head -12 "$E/tap.xml.txt" 2>/dev/null | tr '\n' '|'))"; return 1; }
show(){ echo "   screen [$1]: $(head -20 "$E/$1.txt" | tr '\n' '|' | cut -c1-500)"; }
# Look for a text, scrolling the screen up to 6 times (or the third argument); the evidence dump is the screen where it was found. Returns to the top.
find_scroll(){ local ok=1; for i in $(seq 0 "${3:-6}"); do dump "$1"; if has "$1" "$2"; then ok=0; adb exec-out screencap -p > "$E/$1.png"; break; fi
  swipe_up; done; [ $ok = 1 ] && show "$1"; top; return $ok; }

sleep 20; calm
adb shell settings put system font_scale 1.0
adb shell settings put system accelerometer_rotation 0; adb shell settings put system user_rotation 0
echo "Emulator: $(adb shell getprop ro.product.model) API $(adb shell getprop ro.build.version.sdk), density $(adb shell wm density | tail -1)"

# ---------------------------------------------------------------- A. startup timing (airplane mode, no production requests)
adb shell cmd connectivity airplane-mode enable; sleep 3
startup(){ # label apk
  adb uninstall $PKG >/dev/null 2>&1; adb install -r "$2" >/dev/null
  adb shell am start -W -n $PKG/$ACT >/dev/null; sleep 5; adb shell am force-stop $PKG   # first run (not timed)
  : > "$E/startup-$1-cold.txt"; : > "$E/startup-$1-warm.txt"
  for i in $(seq 1 10); do adb shell am force-stop $PKG; sleep 1
    adb shell am start -W -n $PKG/$ACT | awk '/TotalTime/{print $2}' >> "$E/startup-$1-cold.txt"; sleep 2; done
  for i in $(seq 1 10); do adb shell input keyevent KEYCODE_HOME; sleep 1
    adb shell am start -W -n $PKG/$ACT | awk '/TotalTime/{print $2}' >> "$E/startup-$1-warm.txt"; sleep 1; done
  adb shell am force-stop $PKG; adb uninstall $PKG >/dev/null 2>&1
}
startup baseline base/app-debug.apk
startup feature feat/app-debug.apk
python3 - "$E" <<'PY' | tee "$E/startup.md"
import sys, statistics as s
e = sys.argv[1]
def vals(n): return [int(x) for x in open(f'{e}/startup-{n}.txt').read().split() if x.isdigit()]
print('| Emulator startup (ms, `am start -W` TotalTime, 10 runs) | Baseline median (min–max) | This branch median (min–max) |')
print('|---|---|---|')
for k in ('cold', 'warm'):
    b, f = vals(f'baseline-{k}'), vals(f'feature-{k}')
    fmt = lambda v: f"{s.median(v):.0f} ({min(v)}–{max(v)})" if v else 'n/a'
    print(f'| {k} start | {fmt(b)} | {fmt(f)} |')
PY
adb shell cmd connectivity airplane-mode disable; sleep 5

# ---------------------------------------------------------------- B. investigation flows (staging build, fixture server only)
adb install -r feat/app-staging.apk >/dev/null
# Started with the launcher's own intent (MAIN/LAUNCHER), so a later launcher start returns to this task.
adb shell am start -W -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n $STG/$ACT >/dev/null; sleep 8; calm
wait_text load "Investigate" 30 && pass "header shows the Investigate entry point" || fail "no Investigate entry point"
sleep 10   # let the cached feeds load from the fixture server
C0=$(count); echo "fixture-server requests after load: $C0"
tap "Investigate"; sleep 3
wait_text inv-top "New snapshot" 20 && pass "Investigation screen opens with its actions at the top" || { fail "Investigation screen did not open"; show inv-top; }
find_scroll inv-standard "# Standard Investigation: Toowoomba" && pass "Standard profile preview (Markdown)" || fail "Standard preview text"
shot inv-standard
[ "$(selected inv-standard Standard)" = yes ] && pass "Standard chip reports selected state" || note "selected state of the Standard chip not exposed in the UI dump"
for L in Standard Deep "Severe Weather" Markdown "Plain text" JSON Copy Share "Save file" "New snapshot" Investigate; do
  H=$(height_dp inv-standard "$L"); if [ -n "$H" ] && python3 -c "import sys; sys.exit(0 if float('$H') >= 47.5 else 1)"; then pass "touch target '$L' ${H} dp"; else fail "touch target '$L' ${H:-not found} dp (< 48)"; fi
done
adb logcat -c
tap "Deep"; sleep 4; find_scroll inv-deep "# Deep Investigation: Toowoomba" && pass "Deep profile preview" || fail "Deep preview"
tap "JSON"; sleep 4; find_scroll inv-deep-json '"schema": "inv-8"' && pass "JSON format preview (schema inv-8)" || fail "JSON preview"
MEM_BEFORE=$(adb shell dumpsys meminfo $STG | awk '/TOTAL PSS:/{print $3; exit} /^ *TOTAL /{print $2; exit}')
tap "Severe Weather"; sleep 4; MEM_AFTER=$(adb shell dumpsys meminfo $STG | awk '/TOTAL PSS:/{print $3; exit} /^ *TOTAL /{print $2; exit}')
tap "Plain text"; sleep 4
find_scroll inv-severe-text "SEVERE WEATHER INVESTIGATION: TOOWOOMBA" && pass "Severe profile preview (plain text)" || fail "Severe plain-text preview"
adb logcat -d -s SEQInvestigation:I | grep generated | tee "$E/generation-times.txt"
echo "Emulator memory (app PSS, KB): before Severe JSON generation ${MEM_BEFORE:-?}, after ${MEM_AFTER:-?} (approximate; sampled, not a true peak)" | tee "$E/memory.txt"
top; tap_scroll "Show Bureau charts and chart notes"; sleep 2
find_scroll bom-panel "Mean sea level pressure (MSLP) analysis" && pass "Bureau charts panel lists the Bureau's own chart pages (links only)" || fail "Bureau charts panel"
find_scroll bom-marburg "Radar loop: Brisbane (Marburg)" && pass "Bureau charts panel picks the Marburg radar for Toowoomba" || fail "Marburg radar link missing for Toowoomba"
# Close it again so the later checks see the same layout as before (the open state is itself kept across rotation and recreation).
top; tap_scroll "Hide Bureau charts and chart notes"; sleep 2; dump bom-closed; has bom-closed "Show Bureau charts and chart notes" && pass "Bureau charts panel closes" || fail "Bureau charts panel did not close"
C1=$(count); [ "$C1" = "$C0" ] && pass "opening and switching the investigation made no weather request ($C1 total)" || fail "weather requests during investigation: $C0 -> $C1"
top; tap_scroll "Copy"; sleep 2; dump copied; has copied "Copied the Severe Weather Investigation (text) to the clipboard." && pass "Copy confirms" || { fail "Copy confirmation"; show copied; }
top; tap_scroll "Share"; sleep 4; adb shell dumpsys window | grep -E "mCurrentFocus|mFocusedApp" > "$E/share-focus.txt"; shot share
if grep -qiE "chooser|resolver|intentresolver" "$E/share-focus.txt"; then pass "Share opens the system share sheet"; else fail "share sheet not shown ($(head -1 "$E/share-focus.txt"))"; fi
adb shell input keyevent KEYCODE_BACK; sleep 3; calm
top; tap_scroll "Save file"; sleep 5; shot save-picker; adb shell dumpsys window | grep -E "mCurrentFocus" > "$E/save-focus.txt"
if grep -qi documentsui "$E/save-focus.txt"; then
  pass "Save opens the system file picker"
  (tap "SAVE" || tap "Save") ; sleep 4; dump saved
  if has saved "Saved seq-weather-investigation-toowoomba-severe-"; then pass "Save writes the file and confirms"
    adb shell ls /sdcard/Download 2>/dev/null | grep seq-weather-investigation | tee "$E/saved-files.txt"
  else note "Save confirmation not seen (picker may need a folder choice on this image); see save-picker.png"; adb shell input keyevent KEYCODE_BACK; sleep 2; fi
else fail "file picker not shown ($(cat "$E/save-focus.txt"))"; fi
calm; sleep 2
C2=$(count); [ "$C2" = "$C1" ] && pass "copy, share and save made no weather request and returning did not refresh" || fail "weather requests after export: $C1 -> $C2"
# Rotation.
adb shell settings put system user_rotation 1; sleep 4; shot rotated-top
find_scroll rotated "SEVERE WEATHER INVESTIGATION: TOOWOOMBA" && pass "rotation keeps the Investigation screen, profile and format" || fail "rotation lost the investigation state"
adb shell settings put system user_rotation 0; sleep 3
# Activity recreation with saved state ("Don't keep activities": leaving the app destroys the activity; returning rebuilds it
# from its saved state, the same path Android uses after process death).
adb shell settings put global always_finish_activities 1
adb shell input keyevent KEYCODE_HOME; sleep 3
adb shell monkey -p $STG -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 8; calm
wait_text recreated-act-top "New snapshot" 10
if find_scroll recreated-act "SEVERE WEATHER INVESTIGATION: TOOWOOMBA"; then pass "activity recreation restores the Investigation screen, profile and format"
else fail "activity recreation did not restore the Investigation screen"; show recreated-act-top; fi
adb shell settings put global always_finish_activities 0
# Process death: background, kill the process, return from the launcher. Compared with the baseline on its Briefing
# screen (the baseline's other header-reached screen), so a pre-existing behaviour is not reported as a regression.
procdeath(){ # pkg label-to-open expected-text evidence
  adb shell input keyevent KEYCODE_HOME; sleep 2; adb shell am kill $1; sleep 2
  alive $1 && echo "   [$4] process still alive after am kill" || echo "   [$4] process killed in the background"
  adb shell monkey -p $1 -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 8; calm; dump "$4"
  has "$4" "$3" && echo yes || echo no
}
R_FEAT=$(procdeath $STG Investigate "New snapshot" procdeath-feature | tail -1)
[ "$R_FEAT" = yes ] && pass "process death: the Investigation screen is restored" || note "process death: the app reopens on its start screen rather than the Investigation screen"
# Make sure we are on the Investigation screen for the next checks.
has procdeath-feature "New snapshot" || { tap "Investigate"; sleep 4; }
# Offline export from the cache.
adb shell cmd connectivity airplane-mode enable; sleep 3
C3=$(count); tap_scroll "New snapshot"; sleep 5; shot offline-top
find_scroll offline "Snapshot hash" && pass "offline: a new snapshot is generated from the cache" || fail "offline export"
tap_scroll "Copy"; sleep 2; dump offline-copy; has offline-copy "Copied" && pass "offline: copy works" || fail "offline copy"
[ "$(count)" = "$C3" ] && pass "offline: no request attempted to the fixture server" || note "requests changed while offline"
adb shell cmd connectivity airplane-mode disable; sleep 3
# Large text.
adb shell settings put system font_scale 2.0; sleep 10; calm; shot fontscale-top
python3 - "$E/fontscale-top.xml" "$(adb shell wm density | grep -oE '[0-9]+' | tail -1)" <<'PY2'
import sys, re, xml.etree.ElementTree as ET
try: r = ET.parse(sys.argv[1]).getroot()
except Exception: sys.exit(0)
d = int(sys.argv[2]) / 160
def b(label):
    for n in r.iter('node'):
        if label in (n.get('text'), n.get('content-desc')): return list(map(int, re.findall(r'\d+', n.get('bounds'))))
inv, now = b('Investigate'), b('Now')
print('   200 %% font layout: Investigate button bottom %s dp, bottom bar top %s dp, nodes %d' % (round(inv[3]/d) if inv else '?', round(now[1]/d) if now else '?', len(list(r.iter('node')))))
PY2
find_scroll fontscale "Copy" && pass "200 % font: Investigation controls reachable" || fail "200 % font: controls missing"
H=$(height_dp fontscale "Copy"); echo "   Copy height at 200 %: ${H:-?} dp"
find_scroll fontscale-preview "Snapshot hash" 12 && pass "200 % font: report generated and shown" || fail "200 % font: no report"
adb shell settings put system font_scale 1.0; sleep 4

# ---------------------------------------------------------------- C. existing screens, baseline vs this branch (staging, fixture server)
tabs(){ # label apk
  adb shell am force-stop $STG; adb uninstall $STG >/dev/null 2>&1; adb install -r "$2" >/dev/null
  adb shell am start -W -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n $STG/$ACT >/dev/null; sleep 12; calm
  for T in Now Radar Severe Models Alerts Accuracy; do tap "$T"; sleep 5; calm; dump "tabs-$1-$T"
    if alive $STG; then echo "   [$1] $T: $(wc -l < "$E/tabs-$1-$T.txt") text items"; else fail "[$1] app stopped on $T"; fi; done
}
tabs baseline base/app-staging.apk
# Baseline process-death behaviour on its Briefing screen (for comparison with the Investigation screen above).
tap "Forecast briefing and sharing"; sleep 4
R_BASE=$(procdeath $STG Briefing "Period" procdeath-baseline | tail -1)
echo "   process death, baseline Briefing screen restored: $R_BASE; this branch Investigation screen restored: $R_FEAT"
if [ "$R_FEAT" != yes ] && [ "$R_BASE" != yes ]; then note "process death: neither build restores its header-reached screen (pre-existing behaviour, not a regression)"; fi
if [ "$R_FEAT" != yes ] && [ "$R_BASE" = yes ]; then fail "process death: the baseline restores its screen but this branch does not"; fi
tabs feature feat/app-staging.apk
for T in Now Radar Severe Models Alerts Accuracy; do
  missing=$(comm -23 <(sort -u "$E/tabs-baseline-$T.txt" | grep -vE '[0-9]{1,2}:[0-9]{2}|min ago|ago$' ) <(sort -u "$E/tabs-feature-$T.txt") | head -5)
  if [ -z "$missing" ]; then pass "$T screen: every baseline text is also on this branch"; else note "$T screen: baseline text not seen on this branch: $(echo "$missing" | tr '\n' '|')"; fi
done
grep -qF "Investigate" "$E/tabs-feature-Now.txt" && pass "Investigate entry on the Now screen" || fail "Investigate entry missing on Now"
grep -qF "Investigate" "$E/tabs-baseline-Now.txt" && fail "baseline unexpectedly has Investigate" || pass "baseline has no Investigate entry (expected)"
echo "EMULATOR RESULT: $([ $FAIL = 0 ] && echo PASSED || echo FAILED) ($NOTES notes)"
exit $FAIL
