# SEQ Radar & Warnings — Cloudflare Workers MCP

Cloudflare-native read-only prototype. **The GitHub repository is source code: it does not mean the MCP is deployed or connected to ChatGPT yet.**

## What the server provides

**New regional radar map:** [Open the SEQ map](https://seq-radar-warnings-mcp.dennisp5.workers.dev/map). On mobile, select Toowoomba / Darling Downs, Brisbane / Moreton Bay, Sunshine Coast, Kingaroy / South Burnett or all SEQ. Slide through or play recent RainViewer radar frames, and inspect Queensland warning-feed entries. The map uses OpenStreetMap tiles with a RainViewer radar overlay and source attribution. The browser needs internet access to load Leaflet from unpkg.com.

- `get_radar_map`: returns a link to the regional map for a selected area (new in 0.3.0).

- `get_radar_frames`: RainViewer past radar image timestamps and freshness checks.
- `get_radar_tile`: a coordinate-centred RainViewer radar image URL. Toowoomba example: latitude `-27.56056`, longitude `151.95386`, zoom `6`.
- `get_queensland_warnings`: Queensland Government CAP-AU warnings and BOM Queensland warnings RSS, with explicit failure/unknown states and issue/expiry/cancellation indicators. These do not prove a warning is currently active.

**Read-only public routes:** `/map` displays the map, `/api/radar` returns radar frame metadata, `/api/warnings` returns parsed warning entries, `/mcp` serves the Streamable HTTP MCP tools, and `/health` returns Worker health. A healthy Worker does not imply every upstream feed is working.

## Deploy from this GitHub repository to Cloudflare

1. Open [Cloudflare Dashboard](https://dash.cloudflare.com/) and sign in.
2. Choose **Workers & Pages → Create application → Workers → Connect to Git / Import a repository**. Select the private GitHub repository `dennisp5-alt/seq-radar-warnings-mcp`. Choose **Workers**, not Pages.
3. Use repository root as the project directory. If prompted, leave the build command empty and set the deploy command to `npx wrangler deploy`.
4. Deploy. Cloudflare should issue a URL in the form `https://<your-subdomain>.workers.dev`.
5. Visit the **actual** Worker root URL to confirm its health response. The JSON should say `"status":"online"` and `"mcp_path":"/mcp"`.
6. Add `/mcp` to the actual Worker URL when configuring a **custom MCP server** in ChatGPT, then test tool discovery and tool calls.

**Do not use the earlier Python/Render ZIP for this Cloudflare project.** The Cloudflare source files are `index.js`, `feeds.js`, `package.json`, `wrangler.jsonc`, and this `README.md`.

## Technical notes

- Runtime: Cloudflare Workers with `nodejs_compat`, stateless MCP SDK v2 handler.
- `npm run dev` runs Wrangler locally if you have Node.js; `npm run deploy` deploys.
- `npm run check` checks JavaScript syntax, **not** live integrations.
- The health endpoint is `/` or `/health`; the MCP endpoint is `/mcp`. The public interactive map is `/map`.
- The map displays recent historical radar frames only (no forecast/nowcast). The RainViewer 7-level native zoom limit remains in place, even when the basemap zooms further.
- Weather warning lists may contain recent cancelled notices or items without explicit expiry/geometry. Always open official BOM/Queensland warnings before issuing a public weather bulletin.

## Important safety and reliability limitations

- **Authentication is not yet configured.** Anybody who discovers the deployed Worker URL could access this read-only endpoint. A private GitHub repository does not secure the Worker. Set access control and request limits before relying on it long-term.
- The live upstream APIs and ChatGPT connection must still be tested after deployment.
- RainViewer provides **past radar frames**, not future radar nowcasts or lightning strikes. Its free API has a limited zoom range.
- Queensland CAP and BOM warning feeds can change or fail. The integration reports source failures as **unknown**, never as an all-clear.
- Some warning feed items may be expired, superseded or outside Toowoomba/your chosen district. Verify the region, issuing authority, issue time and expiry.
- This tool is supplementary. Follow official BOM forecasts and Queensland emergency warnings during severe weather.
- Respect provider attribution and redistribution terms before publishing images or maps.

## Sources and reference documentation

- [RainViewer Weather Maps API](https://www.rainviewer.com/api/weather-maps-api.html)
- [Queensland current warnings](https://www.disaster.qld.gov.au/current-warnings)
- [BOM warnings](https://www.bom.gov.au/weather-and-climate/warnings-and-alerts)
- [Cloudflare MCP handler documentation](https://developers.cloudflare.com/agents/model-context-protocol/apis/handler-api/)
- [Cloudflare Workers Git integration](https://developers.cloudflare.com/workers/ci-cd/builds/git-integration/)
