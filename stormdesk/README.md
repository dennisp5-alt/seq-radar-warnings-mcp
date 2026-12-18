# StormDesk Pro: DWIE Weather website

_DWIE Weather was formerly SEQ Weather Intelligence (proposed name, pending owner confirmation). The Worker name, D1 database, routes and visual identity are unchanged._

The public website at https://seq-weather-stormdesk.dennisp5.workers.dev/, served by the Cloudflare Worker `seq-weather-stormdesk`. It is a separate Worker from the weather engine (`seq-radar-warnings-mcp`, in the repository root), and it only reads the engine's public read-only API.

| Path | What it is |
|---|---|
| `src/index.js` | Routes. All GET/HEAD; no publishing endpoint. |
| `src/data.js` | Engine requests through the `ENGINE` service binding, edge cache (5 min fresh, 24 h last-good). |
| `src/view.js` | Rules for what is shown (observed vs forecast, official vs independent, missing stays missing). |
| `src/render.js`, `src/icons.js` | Server-rendered HTML, CSS and SVG weather symbols. |
| `src/publish.js` | Scheduled bulletins at 07:00, 12:30 and 17:30 AEST, plus reports added by pull request. |
| `reports/index.js` | Reports published through a reviewed pull request. |
| `original/` | The deployed source and database contents before v1.1, kept for reference and rollback. |
| `tools/screens.mjs` | Layout checks and screenshots at 360, 393, 430 px, tablet and desktop. |

## Bindings (in `wrangler.jsonc`)
- `PUBLICATIONS`: D1 `seq-weather-publications`, holding the `bulletins` table and `publication_log`.
- `ENGINE`: service binding to `seq-radar-warnings-mcp`.
- Cron `0,30 2,7,21 * * *` (UTC). It publishes at 21:00, 02:30 and 07:30 UTC, which is 07:00, 12:30 and 17:30 AEST; the other three times it fires, it does nothing.

## Deploying
Cloudflare Workers Builds deploys this folder from `main` (root directory `stormdesk`, deploy command `npx wrangler deploy`). Branch builds give preview links. Merging a reviewed pull request is the only way to deploy.

**Rollback:** in the Cloudflare dashboard, choose **Deployments → Rollback** for the previous version, or revert the merge commit.

## Publishing a report (for example, one written in ChatGPT)
1. Add an object to `reports/index.js` with these fields:
   - `slug`: lowercase letters, digits and hyphens
   - `issued_aest`
   - `published_utc`
   - `area`
   - `category`
   - `title`
   - `summary`: 320 characters or fewer
   - `body_text`: paragraphs separated by a blank line
   - `source_notes`: what the report relies on
2. Open a pull request. `npm test` checks every field.
3. Merge it. The report is inserted once, when the new version first runs. An existing slug is never overwritten.

There is deliberately no web form or API for publishing.

## Automatic bulletins
- Toowoomba bulletins are written by fixed rules, not by an AI writer, from the engine's data:
  - the BOM forecast and warnings, labelled official;
  - the model guidance and the 0–3 storm-environment classes, labelled experimental.
- Model data older than 3 hours, or a missing forecast, stops publication.
- Each slot publishes once (`forecast-toowoomba-YYYY-MM-DD-morning|afternoon|evening`).
- Every attempt is logged in `publication_log`. `/api/health` shows the latest attempts.
