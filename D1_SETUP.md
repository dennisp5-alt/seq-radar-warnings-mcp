# Enable automatic forecast verification — Cloudflare FREE D1

This repository's v0.6 Worker already contains the scheduled archive handler and read-only history tools. **Automatic history is not active until you create and bind a D1 database and enable a Cron Trigger.** Existing radar, warnings, observations, diagnostics, dashboard and manual CSV exports continue working without D1.

## One-time setup (mobile / browser)

1. Sign into your [Cloudflare dashboard](https://dash.cloudflare.com/). Select the **same account** that hosts \`seq-radar-warnings-mcp\`.
2. Go to **Storage & databases → D1** (Cloudflare navigation labels may vary) and choose **Create database**.
3. Name the database **\`seq-weather-history\`**. If a location is offered, choose **Oceania/APAC**. Keep the free plan.
4. Open the new database details and copy its **Database ID** (a UUID). Send that ID to the assistant.
5. The assistant will edit \`wrangler.jsonc\` in this GitHub repo to add the binding below, using your real database ID, **and** the once-daily Cron schedule. Cloudflare's GitHub deployment then applies the change. **Do not use a guessed database ID.**

\`\`\`json
{
  "d1_databases": [
    {
      "binding": "WEATHER_DB",
      "database_name": "seq-weather-history",
      "database_id": "REAL-UUID-FROM-YOUR-CLOUDFLARE-ACCOUNT"
    }
  ],
  "triggers": {
    "crons": ["30 0 * * *"]
  }
}
\`\`\`

**Important:** Those two properties are ADDITIONS to the existing Wrangler JSON; retain \`main\`, \`name\`, \`compatibility_date\` and \`compatibility_flags\`. The default schedule is **00:30 UTC = 10:30 am AEST daily**, not 00:30 local time.

## What runs automatically

- On the daily schedule, the Worker tries to fetch the **previous local day's** archived ECMWF, GFS and ICON 00 UTC run forecasts and compare them with BOM station observations.
- Toowoomba is checked every day; one second station rotates through Brisbane, Kingaroy, Sunshine Coast Airport and Warwick. These are **sampled** observations, not continuous storm monitoring.
- Fair same-hour temperature and wind-gust errors, matched-period cumulative rainfall errors (where possible), model-run timestamps, matching-hour counts and retrieval status are stored in D1.
- One daily sample of **RainViewer, BOM/Queensland warnings, BOM Toowoomba observations and Open-Meteo API reachability** is also saved. It does not establish all-day uptime or represent continuous warning coverage.
- Records are idempotent: rerunning a day replaces matching daily records rather than duplicating them.
- Only Cloudflare's scheduled event writes. There is no public write endpoint.
- D1 tables are initialized automatically on the first scheduled run; no SQL console is required.

## Live checks after enabling

- [Dashboard](https://seq-radar-warnings-mcp.dennisp5.workers.dev/dashboard)
- [Persistent model skill — Toowoomba](https://seq-radar-warnings-mcp.dennisp5.workers.dev/api/skill-history?station=toowoomba)
- [Persistent source reliability](https://seq-radar-warnings-mcp.dennisp5.workers.dev/api/reliability-history)
- [Source health](https://seq-radar-warnings-mcp.dennisp5.workers.dev/api/system-health)

Before the first successful daily scheduled run, history may say \`database_not_initialised\` or \`no_records_yet\`. That's expected. Other weather endpoints should continue to work.

## What not to overclaim

A reliable long-term ranking needs **at least seven days** with common verified model observation hours, not just seven calendar days since D1 creation. A wind-gust model with lower mean error over several days may still miss a thunderstorm downburst. The stored scores evaluate selected BOM station grid comparisons, not all actual storm tracks or warning decisions.

Cloudflare Workers Free limits include Cron triggers and D1 Free storage within quotas. D1 free caps apply; don't upgrade to paid solely for this project. The public Open-Meteo API is licensed for **non-commercial** use within request limits.

### Documentation

- [Cloudflare D1 getting started](https://developers.cloudflare.com/d1/get-started/)
- [D1 Free limits](https://developers.cloudflare.com/d1/platform/limits/)
- [Worker Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/)
- [Open-Meteo Single Runs archive](https://open-meteo.com/en/docs/single-runs-api)
