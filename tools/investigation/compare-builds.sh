#!/bin/bash
# Compares two APKs built from the same CI environment and build configuration: sizes, dex size, class and method
# counts, and the runtime dependency lists (when given). Prints a Markdown table and writes it to <out>/comparison.md.
# Usage: compare-builds.sh <label> <baseline.apk> <feature.apk> <out-dir> [baseline-deps.txt feature-deps.txt]
set -u
LABEL=$1; B=$2; F=$3; OUT=$4; BD=${5:-}; FD=${6:-}
mkdir -p "$OUT"
BT=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1); DEXDUMP="$BT/dexdump"
dexsize(){ unzip -l "$1" | awk '$4 ~ /^classes[0-9]*\.dex$/ {s+=$1} END{print s+0}'; }
counts(){ local d; d=$(mktemp -d); unzip -q -o "$1" 'classes*.dex' -d "$d"
  local c=0 m=0; for x in "$d"/classes*.dex; do
    c=$((c + $("$DEXDUMP" -f "$x" 2>/dev/null | awk '/^class_defs_size/{print $3}')))
    m=$((m + $("$DEXDUMP" -f "$x" 2>/dev/null | awk '/^method_ids_size/{print $3}')))
  done; echo "$c $m"; rm -rf "$d"; }
read BC BM < <(counts "$B"); read FC FM < <(counts "$F")
BS=$(stat -c %s "$B"); FS=$(stat -c %s "$F"); BX=$(dexsize "$B"); FX=$(dexsize "$F")
pct(){ python3 -c "b=$1;f=$2;print(f'{(f-b)/b*100:+.2f}%' if b else 'n/a')"; }
{
  echo "### $LABEL"
  echo ""
  echo "| Measure | Baseline e59fe9e | This branch | Change |"
  echo "|---|---|---|---|"
  echo "| APK size (bytes) | $BS | $FS | $((FS-BS)) ($(pct $BS $FS)) |"
  echo "| DEX size (bytes) | $BX | $FX | $((FX-BX)) ($(pct $BX $FX)) |"
  echo "| Classes (dex class_defs) | $BC | $FC | $((FC-BC)) |"
  echo "| Method references (dex method_ids) | $BM | $FM | $((FM-BM)) |"
  if [ -n "$BD" ] && [ -f "$BD" ] && [ -f "$FD" ]; then
    echo "| Runtime dependencies (resolved modules) | $(wc -l < "$BD") | $(wc -l < "$FD") | $(( $(wc -l < "$FD") - $(wc -l < "$BD") )) |"
    echo ""
    echo "Dependency differences (\`<\` baseline only, \`>\` this branch only):"
    echo '```'
    diff "$BD" "$FD" || true
    echo '```'
  fi
  echo ""
} | tee -a "$OUT/comparison.md"
