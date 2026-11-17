# StormDesk: deployed source before the v1.1 redesign

Retrieved from Cloudflare on 17 Nov 2026 (Worker `seq-weather-stormdesk`, deployed 05:32 UTC).

- **`worker.js`:** the deployed module. The page HTML was inlined in it as one JS string (`SITE_HTML`); that string is kept unchanged in `site.html`.
- **`publications-backup.json`:** the `seq-weather-publications` D1 schema and its one bulletin (the 16 Nov Toowoomba storm review), exported read-only.

Bindings used by the deployed code: `PUBLICATIONS` (D1 `seq-weather-publications`) and an optional `ENGINE` service binding. If `ENGINE` is missing, the code falls back to the public engine URL. These files are kept for reference and rollback. The live site is built from `../src`.
