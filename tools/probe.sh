#!/bin/bash
export WRANGLER_SEND_METRICS=false CI=true
for ref in 0a0f870dff67c6f0b2dd0b3c6a92a8f93f6cc43d f564d902785d245af324888c16f2c2c5d50edd12 466c7e7dc726eb56298124616dc8fd6d04b02d53; do
  rm -rf /tmp/w; git worktree prune; git fetch -q origin "$ref" 2>/dev/null || git fetch -q origin fix/correctness main
  git worktree add -q /tmp/w "$ref" || { echo "## cannot check out $ref"; continue; }
  cd /tmp/w
  echo "## ===== $ref $(git log -1 --format=%s | cut -c1-60) | version $(grep -o "VERSION='[0-9.]*'" index.js)"
  echo "## lockfile: $(ls package-lock.json 2>/dev/null || echo none)"
  npm install --no-audit --no-fund >/tmp/npm.log 2>&1; echo "## npm install exit $? $(tail -2 /tmp/npm.log | tr '\n' ' ' | cut -c1-200)"
  npx wrangler --version 2>/dev/null | head -1 | sed 's/^/## wrangler /'
  npx wrangler deploy --dry-run --outdir /tmp/dist > /tmp/d.log 2>&1; echo "## deploy --dry-run exit $?"; grep -E "Total Upload|bindings|Error|ERROR|✘|warn" /tmp/d.log | head -12 | sed 's/^/##   /'
  npx wrangler versions upload --dry-run > /tmp/v.log 2>&1; echo "## versions upload --dry-run exit $?"; grep -E "Total Upload|Error|ERROR|✘|not supported|triggers|cron" /tmp/v.log | head -12 | sed 's/^/##   /'
  cd - >/dev/null
done
