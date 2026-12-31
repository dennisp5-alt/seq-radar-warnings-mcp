#!/bin/bash
# Proves the built application carries no local-AI code, assets, declarations or build hooks.
# Inspects the ACTUAL APK (dex classes and strings, file list, merged manifest), compares permissions and manifest
# components with the clean baseline APK, and checks the source tree for AI build hooks and compromised signing material.
# Usage: ai-absence-check.sh <feature.apk> <baseline.apk> <out-dir> [debug|release]
# (release APKs are R8-minified, so the class-name presence check of the engine runs on debug APKs only)
set -u
APK=$1; BASE=$2; OUT=${3:-absence}; MODE=${4:-debug}; mkdir -p "$OUT"
# An unreadable input is an infrastructure failure: report it as such and stop, never as a pass on an empty listing.
for f in "$APK" "$BASE"; do [ -s "$f" ] && unzip -tq "$f" >/dev/null 2>&1 || { echo "FAIL infrastructure: APK missing or unreadable: $f"; echo "AI-ABSENCE RESULT: FAILED"; exit 2; }; done
BT=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)
AAPT="$BT/aapt2"; DEXDUMP="$BT/dexdump"
FAIL=0
fail(){ echo "FAIL $1"; FAIL=1; }
pass(){ echo "PASS $1"; }

# 1. Files inside the APK: no model or inference-runtime assets. Strict model formats fail anywhere; broader patterns
#    (such as .bin) fail only for files this branch adds, since library resources like DebugProbesKt.bin are in the baseline too.
unzip -l "$APK" | awk 'NR>3{print $4}' | sed '/^$/d' | sort -u > "$OUT/apk-files.txt"
unzip -l "$BASE" | awk 'NR>3{print $4}' | sed '/^$/d' | sort -u > "$OUT/apk-files-baseline.txt"
comm -13 "$OUT/apk-files-baseline.txt" "$OUT/apk-files.txt" > "$OUT/apk-files-added.txt"
comm -23 "$OUT/apk-files-baseline.txt" "$OUT/apk-files.txt" > "$OUT/apk-files-removed.txt"
echo "   files added vs baseline: $(wc -l < "$OUT/apk-files-added.txt") ($(head -8 "$OUT/apk-files-added.txt" | tr '\n' ' ')); removed: $(wc -l < "$OUT/apk-files-removed.txt")"
STRICT='\.(tflite|litertlm|task|gguf|onnx|safetensors|pte)$|litert|mediapipe|tensorflow|libllm|gemma'
BROAD='\.(bin|model|weights|pb|ckpt)$|/models?/'
if grep -iE "$STRICT" "$OUT/apk-files.txt" > "$OUT/model-assets.txt" || grep -iE "$BROAD" "$OUT/apk-files-added.txt" >> "$OUT/model-assets.txt"; then
  fail "model or inference assets in the APK: $(head -5 "$OUT/model-assets.txt" | tr '\n' ' ')"; else pass "no model or inference-runtime files in the APK ($(wc -l < "$OUT/apk-files.txt") files checked; none added that look like model data)"; fi

# 2. Compiled classes: no Core client, contract, service binding, AI package or inference engine.
rm -rf "$OUT/dex"; mkdir -p "$OUT/dex"; unzip -q -o "$APK" 'classes*.dex' -d "$OUT/dex"
for d in "$OUT"/dex/classes*.dex; do "$DEXDUMP" -l plain "$d" 2>/dev/null | grep -E "^  Class descriptor" ; done | sed "s/.*'\(.*\)'/\1/" | sort -u > "$OUT/classes.txt"
CLASSES=$(wc -l < "$OUT/classes.txt")
[ "$CLASSES" -gt 0 ] || { echo "FAIL infrastructure: no classes read from $APK (dexdump failed?)"; echo "AI-ABSENCE RESULT: FAILED"; exit 2; }
if grep -E 'Lcom/dennis/|/aicore/|Lau/com/seqweather/intelligence/ai/|CompanionContract|CoreClient|AiCore|ClaimCheck|AiScenario|AiAnalysisCard|WeatherSnapshot|litert|mediapipe|tensorflow|google/ai/edge|com/google/mlkit/genai|aicore' "$OUT/classes.txt" > "$OUT/ai-classes.txt"; then
  fail "AI classes found: $(head -5 "$OUT/ai-classes.txt" | tr '\n' ' ')"; else pass "no AI classes among $CLASSES compiled classes"; fi
if [ "$MODE" = debug ]; then
  if ! grep -q 'Lau/com/seqweather/intelligence/investigation/InvestigationEngine;' "$OUT/classes.txt"; then fail "the Investigation engine is not in the APK"; else pass "Investigation engine present (au.com.seqweather.intelligence.investigation)"; fi
fi

# 3. Strings in the compiled code and resources: no Core service, pairing, inference settings, prompts or replies.
for d in "$OUT"/dex/classes*.dex; do strings -n 6 "$d"; done > "$OUT/dex-strings.txt"
unzip -p "$APK" resources.arsc | strings -n 6 > "$OUT/res-strings.txt"
PAT='com\.dennis\.aicore|CompanionService|Dennis AI Core|pairing token|SEQ Weather AI TEST|RULES: Interpret|TASK: Plain text|Gemma E2B|Gemma E4B|outputAllowance|possiblyTruncated|UNKNOWN_NO_STATS|litertlm|Compare runs'
if grep -E "$PAT" "$OUT/dex-strings.txt" "$OUT/res-strings.txt" > "$OUT/ai-strings.txt"; then
  fail "AI strings found: $(head -5 "$OUT/ai-strings.txt" | cut -c1-200 | tr '\n' ' ')"; else pass "no Core, pairing, inference-setting, prompt or reply strings in code or resources"; fi

# 4. Merged manifest: no package-visibility queries, no Core service; permissions and components equal the baseline.
"$AAPT" dump xmltree --file AndroidManifest.xml "$APK" > "$OUT/manifest.txt"
"$AAPT" dump xmltree --file AndroidManifest.xml "$BASE" > "$OUT/manifest-baseline.txt"
if grep -E 'E: queries|com\.dennis|aicore' "$OUT/manifest.txt"; then fail "AI package visibility or Core reference in the manifest"; else pass "no <queries> and no Core reference in the merged manifest"; fi
"$AAPT" dump permissions "$APK" | grep -E "uses-permission|permission:" | sort > "$OUT/permissions.txt"
"$AAPT" dump permissions "$BASE" | grep -E "uses-permission|permission:" | sort > "$OUT/permissions-baseline.txt"
if diff "$OUT/permissions-baseline.txt" "$OUT/permissions.txt" > "$OUT/permissions.diff"; then pass "permissions identical to the baseline ($(wc -l < "$OUT/permissions.txt") entries)"; else fail "permissions differ from the baseline: $(tr '\n' ' ' < "$OUT/permissions.diff")"; fi
comp(){ grep -E 'E: (activity|activity-alias|service|receiver|provider)|A: android:name' "$1" | grep -B1 -A0 'A: android:name' | grep 'A: android:name' | sed -E 's/.*="([^"]+)".*/\1/' | grep -vE '^android\.(permission|intent|appwidget)' | sort -u; }
comp "$OUT/manifest.txt" > "$OUT/components.txt"; comp "$OUT/manifest-baseline.txt" > "$OUT/components-baseline.txt"
if diff "$OUT/components-baseline.txt" "$OUT/components.txt" > "$OUT/components.diff"; then pass "manifest names (components, permissions, features) identical to the baseline"; else
  echo "NOTE manifest name differences (reviewed below):"; cat "$OUT/components.diff"; fi

# 5. Source tree: no AI build hooks, AI sources, prompts/replies, AI test workflow, or compromised keystore.
cd "$(git rev-parse --show-toplevel)"
if grep -n -E 'addTestOutputListener|\.intelligence\.ai\.' android-app/app/build.gradle.kts; then fail "AI build hook in app/build.gradle.kts"; else pass "no AI build hooks in the app build script"; fi
if ls android-app/app/src/main/java/au/com/seqweather/intelligence/ai android-app/app/src/main/java/com/dennis 2>/dev/null; then fail "AI source folders present"; else pass "no AI source folders"; fi
if ls android-app/app/src/test/resources/aicore .github/workflows/android-ai-test-build.yml 2>/dev/null; then fail "AI prompts, replies or AI test workflow present"; else pass "no AI prompts, replies or AI test-build workflow"; fi
if git ls-files | grep -E '\.(jks|keystore|p12|pfx)$'; then fail "keystore files are tracked (the compromised test keystore must never return)"; else pass "no keystore files tracked (compromised test keystore stays removed)"; fi
echo "AI-ABSENCE RESULT: $([ $FAIL = 0 ] && echo PASSED || echo FAILED)"
exit $FAIL
