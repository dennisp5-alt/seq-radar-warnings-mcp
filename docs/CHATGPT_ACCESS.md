# Read-only app access for ChatGPT (service 0.19.0, Android 0.9.0)

These five MCP tools let ChatGPT (or any MCP client) see what the Weather Recon app (formerly SEQ Weather Intelligence) sees, without screenshots. They are on the existing MCP server at `https://seq-radar-warnings-mcp.dennisp5.workers.dev/mcp`, next to the 22 existing tools. The same connector picks them up.

## Tools
| Tool | What it returns |
|---|---|
| `get_app_status` | Backend and Android versions; the selected place as the app sets it up (station, warning area, coverage); source health with timestamps. Start here. |
| `get_app_snapshot` | Everything for one place, in one bounded response. Default sections: place, now, severe (simple view), warnings, radar, health. Optional: hourly, models, accuracy. Also returns freshness for every source and the errors. |
| `get_app_section` | One section in full. `now`, `hourly` (48 h), `severe` (`detail=technical` adds per-model contributions, evidence at each sampled town, ingredients, thresholds, missing fields and the atmosphere fields), `models` (`detail=technical` adds the Models screen's storm diagnostics), `warnings`, `radar`, `accuracy`, `health`, `place`. |
| `get_app_model_comparison` | ECMWF, GFS, ICON and UKMO side by side, never blended. Hour by hour: temperature, rain, ensemble chance of rain, CAPE, humidity, dew point, cloud, wind, gusts. Also per-part values per model, deterministic or fallback source, model run times with age, missing models and agreement lines. |
| `get_app_diagnostics` | Checks a reviewer would make, each listed as a finding (not a forecast). It flags missing or fallback models, stale observations, old BOM issues and an unreadable district forecast. It also flags overstated wording, BOM status against its own lines, routine versus experimental storm assessments, unlabelled probabilities, warning feed state and stale model runs. |

Places: `toowoomba` (default), `brisbane`, `mooloolah`, `kingaroy`, `warwick`, or `q:<town>` for any Queensland BOM forecast town (for example `q:roma`).

The Now section includes, for each place:
- current observations: station, position, age, temperature, humidity, dew point, wind, rain since 9 am;
- the official BOM town and district forecasts, with issue times;
- At a Glance: today, tomorrow, the next 12 hours, agreement and disagreement;
- the 7-day outlook;
- `presentation`: the Now screen's own thunderstorm wording, line for line. That covers the warnings line, the outlook sentence, BOM's lines, the routine and experimental lines, "why these differ", the scales, and the BOM issue line with its age.

## Same data as the app
- Every value comes from the same functions behind the routes the app calls (`/api/glance`, `/api/severe`, `/api/bom-forecast` and the rest). There is no second forecast. The staging and production checks compare snapshot values with `/api/glance` directly.
- Wording the phone builds itself is reproduced by `presentation.js`. It is held to the same test vectors as the Android code (`android-app/app/src/test/resources/fixtures/presentation-vectors.json`, checked by `test/appview.test.js` and `PresentationVectorsTest.kt`). A change on one side fails the tests until the other matches.
- For the exact on-device text, the app has **Accuracy → Settings → Share diagnostic report**. It only runs when tapped. It builds the Now screen's text with the screen's own functions, plus each feed's age, and opens the Android share sheet. It holds no coordinates, account or phone details.

## Security
- **Read-only.** All five tools carry MCP `readOnlyHint: true` and `destructiveHint: false`. They only read. One test checks the code has no SQL writes, write requests or credentials. Another runs every tool against a database that rejects anything but SELECT, including on a fresh database where the app's own accuracy route would create its tables. The MCP server exposes no write, deployment, configuration or admin tool.
- **No private data.** The tools return only what the Android app already reads from public routes. The raw independent-engine records (`/api/engine`, `/api/engine/day`, `/api/engine/issue`, `/api/engine/matched`) stay behind their private token, and these tools never call them. The engine skill view is the public one, which keeps the 30-matched-day rule.
- **No tokens anywhere new.** There is no credential in URLs, the app or GitHub. The existing private engine token is not used or reused.
- **Limits.** The existing per-address rate limit covers `/mcp`. Responses are bounded: long lists such as hours, frames or records are halved and marked, and short lists such as the four models are never cut. A cold default snapshot makes about 39 upstream requests (free plan limit: 50 per request). The glance and severe results are reused within their 10-minute and edge-cache windows.
- **Location privacy.** Places are area ids, not coordinates. Approximate location rounding on the phone is unchanged.

### Why no sign-in on these tools
The data is the same public data the Android app reads without credentials. A sign-in would protect nothing extra, and ChatGPT's custom connectors offer either no authentication or full OAuth (no fixed API key). If private data, such as the raw engine archive, is ever wanted in ChatGPT, it should go behind a separate OAuth-protected endpoint, not this public one. That needs an OAuth set-up (Cloudflare's OAuth provider library, a KV namespace and a login step), and is left for a separate decision.

## Connecting ChatGPT
The existing "SEQ Radar & Warnings" connector already points at `/mcp`, so it does not need a new URL.
1. In ChatGPT, open **Settings → Apps & Connectors** (called "Connectors" on some plans), then choose **SEQ Radar & Warnings**.
2. Use **Refresh** (or disconnect and connect again). The tool list should now show the five `get_app_*` tools.
3. If the connector is missing, create it again: **Create** (developer mode may need to be on under Advanced), with MCP server URL `https://seq-radar-warnings-mcp.dennisp5.workers.dev/mcp` and authentication **No authentication**.
4. In a chat, enable the connector and ask, for example: "Use get_app_snapshot for Toowoomba and check the forecast against current ECMWF, GFS, ICON and UKMO guidance."

ChatGPT's menu names change from time to time. If a step's label differs, look for the connector's refresh or reconnect option.
