#!/usr/bin/env bash
# Read-only capture: runs each configured Worker ref locally and saves the app's feeds for each area, with sizes and timings.
set -uo pipefail
OUT="captures/$(date -u +%Y-%m-%dT%H%MZ)"; mkdir -p "$OUT"
cfg=capture/config.json
DAY=$(TZ=Australia/Brisbane date +%F)
for row in $(jq -c '.workers[]' $cfg); do
  name=$(jq -r .name <<<"$row"); ref=$(jq -r .ref <<<"$row")
  dir="w-$name"; rm -rf "$dir"; git worktree add -f "$dir" "origin/$ref" >/dev/null 2>&1 || { echo "cannot check out $ref"; continue; }
  ( cd "$dir" && npm install --no-audit --no-fund >/dev/null 2>&1 )
  printf 'ENGINE_API_TOKEN=%s\n' "$(openssl rand -hex 16)" > "$dir/.dev.vars"
  # Optional per-Worker variables (e.g. INVESTIGATION_SURFACE_EXTRAS=1), local to this run.
  jq -r '(.vars // {}) | to_entries[] | "\(.key)=\(.value)"' <<<"$row" >> "$dir/.dev.vars"
  ( cd "$dir" && nohup npx wrangler dev --local --port 8787 --ip 127.0.0.1 --persist-to .wr > ../worker-$name.log 2>&1 & )
  for i in $(seq 1 90); do curl -sf http://127.0.0.1:8787/health >/dev/null && break; sleep 2; done
  head=$(git -C "$dir" rev-parse HEAD)
  for a in $(jq -c '.areas[]' $cfg); do
    id=$(jq -r .id <<<"$a"); st=$(jq -r .station <<<"$a"); wa=$(jq -r .warnings <<<"$a")
    d="$OUT/$name-$id"; mkdir -p "$d"
    for k in severe warnings observations atmosphere forecast outlook glance bom_forecast; do
      case $k in
        severe) ep="/api/severe?area=$id";; warnings) ep="/api/warnings?area=$wa";; observations) ep="/api/observations?station=$st&nearby=1";;
        atmosphere) ep="/api/atmosphere?area=$id";; forecast) ep="/api/storm?area=$id&date=$DAY";; outlook) ep="/api/outlook?area=$id&days=7";;
        glance) ep="/api/glance?area=$id";; bom_forecast) ep="/api/bom-forecast?area=$id";;
      esac
      # Severe twice: the first fills the Worker's caches, the second measures a warm response.
      for pass in cold warm; do
        [ "$k" != severe ] && [ "$k" != glance ] && [ "$pass" = warm ] && continue
        sleep "$(jq -r '.pace_seconds.between_feeds // 0' $cfg)"
        f="$d/$k.json"; [ "$pass" = warm ] && f="$d/$k-warm.json"
        m=$(curl -s -o "$f" -w '%{http_code} %{time_total} %{size_download}' "http://127.0.0.1:8787$ep")
        gz=$(gzip -9c "$f" | wc -c)
        echo "{\"worker\":\"$name\",\"ref\":\"$ref\",\"head\":\"$head\",\"area\":\"$id\",\"feed\":\"$k\",\"pass\":\"$pass\",\"http\":${m%% *},\"seconds\":$(cut -d' ' -f2 <<<"$m"),\"bytes\":${m##* },\"gzip_bytes\":$gz,\"retrieved_utc\":\"$(date -u +%FT%TZ)\"}" >> "$OUT/measurements.jsonl"
      done
    done
    sleep "$(jq -r '.pace_seconds.between_areas // 0' $cfg)"
  done
  # Provider requests and weight for this run, from the LOCAL Worker's own counters (never production).
  curl -s -o "$OUT/local-usage-$name.json" "http://127.0.0.1:8787/api/usage?days=1" || true
  pkill -f "wrangler dev" || true; sleep 3
  sed 's/\x1b\[[0-9;]*m//g' worker-$name.log | grep -E "GET /api/" > "$OUT/requests-$name.txt" || true
done
echo "$OUT" > capture/last.txt
