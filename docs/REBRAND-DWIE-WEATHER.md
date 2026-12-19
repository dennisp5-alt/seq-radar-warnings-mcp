# DWIE Weather: review candidate (name pending owner confirmation)

Branch `rebrand/dwie-weather-candidate`, from `main` 0a2655d. **Not merged, not deployed, not released.**
The name "DWIE Weather" is a proposal. It is not confirmed until the owner approves it after the availability checks below.

## What changed (product-name text only)
| Surface | Before | Candidate |
|---|---|---|
| Android launcher label, `app_name` | SEQ Weather Intelligence | DWIE Weather |
| Android header | SEQ WEATHER | DWIE WEATHER |
| Widget picker labels | SEQ Weather · small / forecast | DWIE Weather · small / forecast |
| Briefing brand label (option key `seq` kept) | SEQ Weather Intelligence | DWIE Weather |
| Diagnostic report title and subject | SEQ Weather Intelligence … | DWIE Weather … |
| Dashboard, radar, accuracy and storm-map page titles and headers | SEQ Weather … | DWIE Weather … |
| StormDesk header wordmark | SEQ WEATHER / INTELLIGENCE | DWIE / WEATHER (same logo, font and colours) |
| StormDesk header small line | Independent forecasts for South East Queensland | Independent Weather Intelligence |
| StormDesk footer | SEQ Weather Intelligence is … | DWIE Weather (formerly SEQ Weather Intelligence) is … plus the production/DWIE separation sentence |
| MCP descriptions that show the name | SEQ Weather Intelligence | DWIE Weather (formerly SEQ Weather Intelligence) |
| Future Android release titles | SEQ Weather Intelligence Android v… | DWIE Weather Android v… |
| READMEs, CHATGPT_ACCESS | | name, "formerly" note, separation note |

New strings: `app_tagline` (Independent Weather Intelligence), `app_formerly`, `app_engine_note`.
No layout, colour, theme, icon, font or behaviour change.

## Original identity: kept, byte-identical to `main`
Launcher icons (all mipmaps), the adaptive foreground (`ic_launcher_foreground.webp`), the background and monochrome layers,
`Theme.SEQWeather`, colours, widget layouts and the StormDesk logo SVG. There is no splash screen and no favicon, as before.
The original artwork has **no lettering**, so no artwork was edited. `test/rebrand-dwie.test.js` pins all 18 asset, theme and
layout files and the StormDesk logo by SHA-256. The Weather Recon symbol is archived, unused, in `docs/brand-archive/weather-recon/`.

## Production vs DWIE
Nothing in production says "Powered by DWIE", and a test enforces this. The footer, About text and READMEs state that production
forecasts come from the established system, and that DWIE investigations are experimental, run in shadow mode and are labelled.
The experimental app keeps its *DWIE Investigate* identity. Its four "SEQ Weather Intelligence" strings (`dwie/phase7b`) will be
renamed on a successor branch only after the name is confirmed.

## Preserved (verified unchanged against `main`)
App id and namespace `au.com.seqweather.intelligence`, signing configuration, `wrangler.jsonc` (both Workers: names, routes,
bindings, D1), migrations, API routes, provider user-agents, the stored brand key `seq`, the saved-image folder `Pictures/SEQ Weather`
(existing saved images stay where they are), release tags and historical report ids. No new routes, no PWA manifest.
Historical reports and records are not rewritten.

## Test results
| Suite | Result | Reference |
|---|---|---|
| Worker (`npm test`) | 388/388 | main 382 + 6 new rebrand tests |
| StormDesk | 16/16 | 16 |
| Production Android CI run 50292538371 (build + unit tests) | passed; both release steps skipped, no release published | passed (50287702380) |
| DWIE suite | not affected: no DWIE file changed (580/580 on `dwie/rebrand-weather-recon`, 577 on `dwie/phase7b`) | |

**Forecast equivalence** (`tools/rebrand/equivalence.mjs`, identical recorded inputs in `main` and the candidate): 199 outputs,
covering 6 severe-engine hazard replays on the archived 16 Nov case, 192 briefing compositions (every format, period, mode and brand
option) and the At-a-Glance builder. 151 are byte-identical. The 48 that differ all use the `seq` brand option. After the product
name is masked, they are identical, and the character counts differ by exactly 12 per name occurrence. There are no forecast,
level, threshold or wording changes.

## Name availability investigation (18 Dec 2026)
| Check | Finding | Risk |
|---|---|---|
| "DWIE Weather", web | No product, service or company found. Results are Polish pages: *dwie* means "two" (e.g. "Dwie Doliny" ski resort). | Low |
| "DWIE" acronym, weather/software | No weather or software product found. Similar marks: D-WISE (class 42), DWI LLC. "DWI" reads as "driving while intoxicated" in US usage. | Low–medium (association) |
| "Deep Weather" | An existing iOS app, "Deep Weather: NWS Discussion" (Rate Of Climb Industries), explains NWS forecast discussions. GitHub research project "DeepWeather". | Medium for "Deep Weather …" as a stand-alone or lead name; low for the descriptive engine name under DWIE |
| "Deep Weather Investigation Engine" | No exact match found. | Low |
| "Independent Weather Intelligence" tagline | "Weather intelligence" is common industry wording (e.g. Tomorrow.io). Descriptive; unlikely to be registrable alone. | Low (descriptive) |
| Google Play / App Store | Web search found no app named DWIE or DWIE Weather. Store search pages were not reachable directly. | Low (unconfirmed) |
| Social handles | No @dwieweather account found (X result was "DWeather", an unrelated hobby account). | Low (unconfirmed) |
| Domains (dwieweather.com / .com.au) | Not checkable from this environment (no WHOIS access). | Unknown |
| IP Australia trade marks, ASIC/ABR business names | Not reachable from this environment. | Unknown |

**Limitations:** this was a web search only, not legal clearance. The AU trade mark and business-name registers and domain WHOIS must
be checked directly: IP Australia (search.ipaustralia.gov.au, classes 9 and 42), ABN Lookup / ASIC Connect, and a domain registrar.
Nothing was purchased, registered or created.

## Proposed release procedure (only after name confirmation and owner approval)
1. The owner confirms the name after the AU trade mark, business name and domain checks.
2. Rename the 4 experimental-app strings on a successor DWIE branch from `dwie/phase7b`, then run the tests and experimental CI.
3. Review this branch's diff, then merge to `main` via PR. This triggers the normal stable Android release with the same app id and
   signing key, so it installs as an update with settings kept.
4. Deploy the Workers (`seq-radar-warnings-mcp`, `seq-weather-stormdesk`) unchanged in identity. Text-only change; roll back by reverting the PR.
5. Leave the Weather Recon branches in place, unmerged.
