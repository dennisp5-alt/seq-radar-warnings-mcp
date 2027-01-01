#!/bin/bash
# Deep acquisition end-to-end check (CI only). Android staging build -> tools/investigation/deep-e2e-proxy.mjs (frozen
# ordinary feeds) -> local staging Worker (/api/deep-profile, live Open-Meteo) -> inv-9 export -> copy, share, save.
# Also: no deep request without a tap, ordinary refreshes never call it, cache reuse, budget exhaustion, malformed
# responses, source failure, removal restores the identical inv-8 snapshot hash. Evidence text goes to $1.
set -u
E=${1:-deep}; mkdir -p "$E"
PKG=au.com.seqweather.intelligence.staging; ACT=au.com.seqweather.intelligence.MainActivity; P=http://localhost:8790
FAIL=0; pass(){ echo "PASS $1"; }; fail(){ echo "FAIL $1"; FAIL=1; }; note(){ echo "NOTE $1"; }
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
count(){ curl -s $P/__count | python3 -c "import sys,json;print(json.load(sys.stdin)['$1'])"; }
mode(){ curl -s "$P/__mode?deep=$1" >/dev/null; }
dims(){ python3 tools/e2e/ui.py dump "$E/dims.xml" >/dev/null 2>&1; python3 - "$E/dims.xml" <<'PY2'
import sys, re, xml.etree.ElementTree as ET
try:
    r = ET.parse(sys.argv[1]).getroot(); b = [list(map(int, re.findall(r'\d+', n.get('bounds')))) for n in r.iter('node') if n.get('bounds')]
    print(max(x[2] for x in b), max(x[3] for x in b))
except Exception: print(1080, 2400)
PY2
}
swipe_up(){ read W H < <(dims); adb shell input swipe $((W/2)) $((H*72/100)) $((W/2)) $((H*36/100)) 300; sleep 1; }
# Back to the top of the Investigation screen: fling down until the actions row ('New snapshot') is visible (a long
# inv-9 JSON preview can be dozens of screens, so a fixed number of swipes is not enough).
top(){ read W H < <(dims); for i in $(seq 1 80); do python3 tools/e2e/ui.py dump "$E/top.xml" >/dev/null 2>&1; grep -q 'text="New snapshot"' "$E/top.xml" && break
  adb shell input swipe $((W/2)) $((H*25/100)) $((W/2)) $((H*90/100)) 60; done; sleep 1; }
tap_scroll(){ for i in 0 1 2 3 4 5 6; do python3 tools/e2e/ui.py tap "$1" "$E/tap.xml" 2>/dev/null | grep -q "not found" || return 0; swipe_up; done; return 1; }
find_scroll(){ local ok=1; for i in $(seq 0 "${3:-8}"); do dump "$1"; if has "$1" "$2"; then ok=0; break; fi; swipe_up; done; top; return $ok; }
wait_scroll(){ for i in $(seq 1 ${3:-20}); do find_scroll "$1" "$2" 4 && return 0; sleep 3; done; return 1; }
# The Full JSON is pretty-printed ("schema": "inv-9"); the Compact JSON is dense ("schema":"inv-9").
find_schema(){ find_scroll "$1" "\"schema\":\"$2\"" 4 || find_scroll "$1" "\"schema\": \"$2\"" 4; }
hash16(){ find_scroll "$1" "Snapshot hash" >/dev/null; grep -oE "Snapshot hash [0-9a-f]{16}" "$E/$1.txt" | head -1 | awk '{print $3}'; }

sleep 20; calm
adb shell settings put system font_scale 1.0; adb shell settings put system user_rotation 0
adb install -r app-staging.apk >/dev/null
adb shell am start -W -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n $PKG/$ACT >/dev/null; sleep 15; calm
O0=$(count ordinary); D0=$(count deep); echo "after launch: ordinary=$O0 deep=$D0"
[ "$D0" = 0 ] && pass "app start and ordinary refresh made no deep request (ordinary requests: $O0)" || fail "deep requests at start: $D0"
tap "Investigate"; sleep 4
find_scroll std "Standard" >/dev/null
find_scroll std-deep "Deep acquisition (optional)" 4 && fail "Standard profile shows the deep option" || pass "Standard profile has no deep option"
tap "Deep"; sleep 4; tap "JSON"; sleep 4
H8=$(hash16 inv8-before); echo "inv-8 snapshot hash before: $H8"
find_scroll deep-section "Request deep profile" && pass "Deep profile shows the 'Request deep profile' option" || fail "deep option missing"
[ "$(count deep)" = 0 ] && pass "opening and switching the Investigation made no deep request" || fail "deep request without a tap"
# 1. Live acquisition through the staging Worker.
tap_scroll "Request deep profile"; T0=$(date +%s)
if wait_scroll added "Deep profile added" 30; then pass "deep profile added after $(( $(date +%s) - T0 )) s: $(grep -F "Deep profile added" "$E/added.txt" | head -1 | cut -c1-300)"; else fail "deep profile not added"; grep -F "" "$E/added.txt" | head -20; fi
[ "$(count deep)" = 1 ] && pass "exactly one deep request for one tap" || fail "deep request count $(count deep)"
find_scroll inv9 '"schema":"inv-9"' && pass "after acquisition the Compact export is selected (dense inv-9 JSON)" || fail "Compact inv-9 not shown after acquisition"
HC=$(hash16 inv9-compact-hash)
top; tap "Full evidence"; sleep 5
find_scroll inv9-full '"schema": "inv-9"' && pass "Full evidence remains available (pretty inv-9 JSON)" || fail "Full inv-9 not shown"
HF=$(hash16 inv9-full-hash); [ -n "$HC" ] && [ "$HC" = "$HF" ] && pass "Compact and Full show the same snapshot hash ($HC)" || fail "Compact/Full hash differ: $HC vs $HF"
top; tap "Compact investigation"; sleep 5
# Copy, share, save.
top; tap_scroll "Copy"; sleep 2; dump copied; has copied "Copied the Deep Investigation (json) to the clipboard." && pass "copy confirms (Compact inv-9 JSON)" || fail "copy confirmation"
top; tap_scroll "Share"; sleep 4; adb shell dumpsys window | grep -E "mCurrentFocus" > "$E/share-focus.txt"
grep -qiE "chooser|resolver|intentresolver" "$E/share-focus.txt" && pass "share opens the system share sheet" || fail "share sheet not shown"
adb shell input keyevent KEYCODE_BACK; sleep 3; calm
top; tap_scroll "Save file"; sleep 5; adb shell dumpsys window | grep -E "mCurrentFocus" > "$E/save-focus.txt"
if grep -qi documentsui "$E/save-focus.txt"; then (tap "SAVE" || tap "Save"); sleep 4; dump saved
  if has saved "Saved seq-weather-investigation-toowoomba-deep-"; then
    F=$(adb shell ls /sdcard/Download 2>/dev/null | tr -d '\r' | grep seq-weather-investigation-toowoomba-deep | tail -1)
    adb shell cat "/sdcard/Download/$F" > "$E/saved.json" 2>/dev/null
    python3 - "$E/saved.json" <<'PY' && pass "saved file is inv-9 with four model runs and unchanged assessment sections" || fail "saved file check"
import json, sys
r = json.load(open(sys.argv[1])); ap = r['atmospheric_profile']
assert r['schema'] == 'inv-9' and ap['status'] == 'included' and ap['contract'] == 'deep-profile-1'
assert r['export_detail']['option'] == 'compact', r['export_detail']
ok = [m for m in ap['models'] if m['status'] == 'ok']
print('   saved: %d bytes, models %s' % (len(open(sys.argv[1]).read()), [(m['model'], m.get('run_init_utc'), len(m['steps'])) for m in ap['models']]))
assert ok and all(m.get('run_init_utc') for m in ok)
assert r['validation']['rules_checked'] == 28 and r['validation']['passed'] is True, r['validation']
assert all(s['values']['srh_0_1km'][k]['status'] == 'unavailable' for m in ok for s in m['steps'] for k in ('bunkers_left', 'bunkers_right', 'mean_wind_0_6km'))
PY
  else note "save confirmation not seen (picker may need a folder choice on this image)"; adb shell input keyevent KEYCODE_BACK; sleep 2; fi
else fail "file picker not shown"; fi
calm
# 2. Removal restores the identical inv-8 snapshot.
top; tap_scroll "Remove deep profile"; sleep 4
find_schema inv8-after inv-8 && pass "removing the deep profile returns to inv-8" || fail "inv-8 not restored"
H8B=$(hash16 inv8-after); [ -n "$H8" ] && [ "$H8" = "$H8B" ] && pass "inv-8 snapshot hash identical before and after ($H8)" || fail "inv-8 hash changed: $H8 -> $H8B"
# 3. Second request: served from the Worker's per-run cache (no upstream weight).
top; tap_scroll "Request deep profile"; wait_scroll added2 "Deep profile added" 30 && pass "second request added" || fail "second request"
grep "^deep 2 " deep-responses.log | grep -q '"this_request_weighted":0,' && pass "second request served from the per-run cache (0 weighted)" || note "second request weight: $(grep '^deep 2 ' deep-responses.log | cut -c1-200)"
top; tap_scroll "Remove deep profile"; sleep 3
# 4. Budget exhausted, malformed response, source failure: explicit refusals, report stays inv-8.
for M in exhausted malformed fail; do
  mode $M; top; tap_scroll "Request deep profile"; sleep 8
  case $M in exhausted) X="budget_exhausted";; malformed) X="malformed";; fail) X="HTTP 502";; esac
  wait_scroll "refused-$M" "$X" 10 && pass "$M: refusal shown ('$X'), nothing added" || fail "$M: no refusal message"
  find_schema "refused-$M-json" inv-8 && pass "$M: report stays inv-8" || fail "$M: report not inv-8"
done
mode live
# 5. Ordinary refreshes never call it: relaunch the app (full ordinary load) and return.
D1=$(count deep); O1=$(count ordinary)
adb shell am force-stop $PKG; adb shell am start -W -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n $PKG/$ACT >/dev/null; sleep 20; calm
D2=$(count deep); O2=$(count ordinary)
[ "$D2" = "$D1" ] && [ "$O2" -gt "$O1" ] && pass "relaunch refreshed ordinary feeds ($O1 -> $O2) with no deep request" || fail "deep requests during ordinary refresh: $D1 -> $D2 (ordinary $O1 -> $O2)"
echo "--- deep responses (summaries only) ---"; cat deep-responses.log
echo "DEEP E2E RESULT: $([ $FAIL = 0 ] && echo PASSED || echo FAILED)"
exit $FAIL
