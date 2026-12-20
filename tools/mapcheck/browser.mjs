// Radar map check: the live production page ("before") and this branch's page ("after") in real Chrome, with the
// providers' real tiles. For "after", the browser asks the production address for /map and Playwright answers that
// one document with this branch's HTML and headers; everything else (the Worker's /api, OSM tiles, RainViewer
// tiles) comes from the network, so the Referer the tile providers see is exactly the one production will send.
// Usage: node tools/mapcheck/browser.mjs <outDir>   (needs playwright-core and the runner's Chrome)
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium, devices } from 'playwright-core';
import { radarMapHtml } from '../../map.js';
import { MAP_PAGE_HEADERS, OSM_BASEMAP } from '../../basemap.js';

const PROD = 'https://seq-radar-warnings-mcp.dennisp5.workers.dev';
const OUT = process.argv[2] || 'mapcheck'; mkdirSync(OUT, { recursive: true });
const PATCHED = radarMapHtml(OSM_BASEMAP);
const OSM = 'tile.openstreetmap.org', RV = 'tilecache.rainviewer.com';
const pixel = devices['Pixel 7'];
const PROFILES = {
  'desktop': { viewport: { width: 1280, height: 800 } },
  'android-chrome': { ...pixel },
  // Android System WebView, as the app's Radar tab loads the page: the WebView user agent and the app's package in
  // X-Requested-With (Android adds it automatically; the tile policy accepts it). The real WebView runs in the emulator job.
  'android-webview': { ...pixel, userAgent: pixel.userAgent.replace('Pixel 7)', 'Pixel 7; wv)').replace('Chrome/', 'Version/4.0 Chrome/'),
    extraHTTPHeaders: { 'X-Requested-With': 'au.com.seqweather.intelligence' } },
  // Slow mobile: about 400 kbit/s each way with 400 ms latency.
  'slow-3g': { ...pixel, throttle: { downloadThroughput: 50_000, uploadThroughput: 50_000, latency: 400 } }
};
const PLACES = { seq: 'Combined SEQ', toowoomba: 'Toowoomba', sunshine: 'Mooloolah Valley (app place=sunshine)', brisbane: 'Brisbane' };

const results = []; let failures = 0;
const check = (r, cond, msg) => { r.checks.push((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond && r.mode === 'after') failures++; };

async function open(browser, profile, mode, { routes } = {}) {
  const { throttle, ...opts } = PROFILES[profile];
  const ctx = await browser.newContext({ ...opts, serviceWorkers: 'block' });
  if (mode === 'after') await ctx.route(u => { const x = new URL(u); return x.origin === PROD && x.pathname === '/map'; },
    route => route.fulfill({ status: 200, headers: { ...MAP_PAGE_HEADERS }, body: PATCHED }));
  if (routes) await routes(ctx);
  const page = await ctx.newPage();
  if (throttle) { const cdp = await ctx.newCDPSession(page); await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, ...throttle }); }
  const log = { base: [], radar: [], errors: [] };
  page.on('pageerror', e => log.errors.push(String(e).slice(0, 200)));
  page.on('requestfinished', async req => {
    const u = new URL(req.url()); const kind = u.host === OSM ? 'base' : u.host === RV ? 'radar' : null; if (!kind) return;
    const res = await req.response(); const h = await req.allHeaders().catch(() => ({}));
    let bytes = 0; try { bytes = (await req.sizes()).responseBodySize; } catch {}
    log[kind].push({ url: req.url(), status: res?.status() ?? null, referer: h.referer ?? null, xrw: h['x-requested-with'] ?? null, bytes, t: Date.now() });
  });
  page.on('requestfailed', req => { const u = new URL(req.url()); const kind = u.host === OSM ? 'base' : u.host === RV ? 'radar' : null;
    if (kind) log[kind].push({ url: req.url(), status: 'failed: ' + (req.failure()?.errorText || ''), referer: null, bytes: 0, t: Date.now() }); });
  return { ctx, page, log };
}
const text = (page, sel) => page.locator(sel).innerText().catch(() => '');
const visible = (page, sel) => page.locator(sel).isVisible().catch(() => false);
const hist = a => a.reduce((m, x) => (m[x.status] = (m[x.status] || 0) + 1, m), {});
const dupes = a => { const c = {}; for (const x of a) c[x.url] = (c[x.url] || 0) + 1; return Object.values(c).filter(n => n > 1).length; };

async function pageCase(browser, profile, mode, place) {
  const r = { kind: 'load', profile, mode, place: PLACES[place], checks: [] };
  const { ctx, page, log } = await open(browser, profile, mode);
  const t0 = Date.now();
  await page.goto(PROD + '/map?place=' + place, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(profile === 'slow-3g' ? 30000 : 10000);
  r.seconds = Math.round((Date.now() - t0) / 1000);
  r.base = { requests: log.base.length, statuses: hist(log.base), duplicate_urls: dupes(log.base), referer: log.base[0]?.referer ?? null, x_requested_with: log.base[0]?.xrw ?? null,
    kb: Math.round(log.base.reduce((s, x) => s + x.bytes, 0) / 1024) };
  r.radar = { requests: log.radar.length, statuses: hist(log.radar), zooms: [...new Set(log.radar.map(x => Number(x.url.split("/")[7])))].sort(),
    kb: Math.round(log.radar.reduce((s, x) => s + x.bytes, 0) / 1024) };
  r.notice = (await visible(page, '#mapNotice')) ? await text(page, '#mapNotice') : null;
  r.frameTime = await text(page, '#frameTime'); r.age = await text(page, '#age'); r.status = await text(page, '#status');
  r.attribution = await text(page, '.leaflet-control-attribution');
  // The newest frame time the page should show, from the same API, formatted the same way.
  r.expected_latest = await page.evaluate(async () => { const d = await (await fetch('/api/radar', { cache: 'no-store' })).json();
    const f = d.frames[d.frames.length - 1]; return new Date(f.timestamp * 1000).toLocaleString('en-AU', { timeZone: 'Australia/Brisbane', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }) + ' AEST'; }).catch(e => 'error ' + e.message);
  r.page_errors = log.errors;
  await page.screenshot({ path: `${OUT}/${mode}-${profile}-${place}.png` });
  check(r, (r.base.statuses[200] || 0) > 0 && !r.base.statuses[403] && !r.base.statuses[429], `base map tiles load (${JSON.stringify(r.base.statuses)})`);
  check(r, r.base.referer === PROD + '/', `base tiles carry the origin Referer (${r.base.referer})`);
  check(r, !r.notice, 'no map-unavailable notice');
  check(r, (r.radar.statuses[200] || 0) > 0 && r.radar.zooms.every(z => z <= 7), `radar tiles load at zoom ≤ 7 (${JSON.stringify(r.radar.statuses)}, z ${r.radar.zooms})`);
  check(r, r.frameTime.startsWith(r.expected_latest), `latest frame shown (${r.frameTime} vs ${r.expected_latest})`);
  check(r, /OpenStreetMap/.test(r.attribution) && /RainViewer/.test(r.attribution), 'OSM and RainViewer attribution visible on the map');
  check(r, r.base.duplicate_urls <= 1, `no repeated base tile requests beyond the probe (${r.base.duplicate_urls})`);
  check(r, !r.page_errors.length, 'no page errors ' + r.page_errors.join(' | '));
  results.push(r); await ctx.close();
}

async function animationCase(browser, profile, mode) {
  const r = { kind: 'animation', profile, mode, place: PLACES.seq, checks: [] };
  const { ctx, page, log } = await open(browser, profile, mode);
  await page.goto(PROD + '/map?place=seq', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(profile === 'slow-3g' ? 30000 : 10000);
  const baseBefore = log.base.length, labels = [];
  await page.click('#play');
  const until = Date.now() + (profile === 'slow-3g' ? 40000 : 14000);
  while (Date.now() < until) { const t = await text(page, '#frameTime'); if (labels[labels.length - 1] !== t) labels.push(t); await page.waitForTimeout(300); }
  await page.click('#play');
  await page.screenshot({ path: `${OUT}/${mode}-${profile}-animation.png` });
  const idx = labels.map(l => Number((l.match(/frame (\d+) of (\d+)/) || [])[1])).filter(Boolean);
  const n = Number((labels[0]?.match(/of (\d+)/) || [])[1]);
  const forward = idx.every((v, i) => i === 0 || v === idx[i - 1] + 1 || (v === 1 && idx[i - 1] === n));
  r.frames_seen = labels.length; r.sequence = idx.join(','); r.base_requests_during_play = log.base.length - baseBefore;
  check(r, labels.length >= 3, `animation advances (${labels.length} frames seen)`);
  check(r, forward, `frames advance in time order, wrapping from ${n} to 1 (${r.sequence})`);
  check(r, r.base_requests_during_play === 0, `base map not reloaded during animation (${r.base_requests_during_play} requests)`);
  results.push(r); await ctx.close();
}

async function zoomCase(browser) {
  const r = { kind: 'zoom', profile: 'desktop', mode: 'after', place: PLACES.toowoomba, checks: [] };
  const { ctx, page, log } = await open(browser, 'desktop', 'after');
  await page.goto(PROD + '/map?place=toowoomba', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(8000);
  for (const z of [1, 2, 3]) { await page.click('.leaflet-control-zoom-in'); await page.waitForTimeout(2500); }
  await page.screenshot({ path: `${OUT}/after-desktop-zoom10.png` });
  const baseZ = [...new Set(log.base.filter(x => x.status === 200).map(x => Number(new URL(x.url).pathname.split('/')[1])))].sort((a, b) => a - b);
  const radarZ = [...new Set(log.radar.map(x => Number(x.url.split("/")[7])))].sort((a, b) => a - b);
  r.base_zooms = baseZ; r.radar_zooms = radarZ;
  check(r, baseZ.includes(10), `base map at zoom 10 (${baseZ})`);
  check(r, radarZ.length && Math.max(...radarZ) === 7, `radar requested at most zoom 7 and scaled above it (${radarZ})`);
  check(r, !(await visible(page, '#mapNotice')), 'no map-unavailable notice when zoomed');
  results.push(r); await ctx.close();
}

async function failureCases(browser) {
  // F1: base map refused, as OSM did (403 with an image body). Radar and controls keep working; one retry only.
  { const r = { kind: 'failure: base map 403', profile: 'android-chrome', mode: 'after', place: PLACES.seq, checks: [] };
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    let hits = 0;
    const { ctx, page, log } = await open(browser, 'android-chrome', 'after', { routes: c => c.route('https://' + OSM + '/**', rt => { hits++; rt.fulfill({ status: 403, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: png }); }) });
    await page.goto(PROD + '/map?place=seq', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(10000);
    r.notice = await text(page, '#mapNotice'); const first = hits;
    await page.screenshot({ path: `${OUT}/after-failure-basemap-403.png` });
    await page.click('#refresh'); await page.waitForTimeout(5000); const second = hits;
    await page.click('#refresh'); await page.waitForTimeout(5000); const third = hits;
    r.base_requests = [first, second, third]; r.radar_ok = log.radar.filter(x => x.status === 200).length;
    r.play_enabled = await page.locator('#play').isEnabled();
    check(r, /Background map unavailable: the map provider refused the request \(HTTP 403\)/.test(r.notice) && /Blank areas are not clear weather/.test(r.notice) && /Open BOM radar/.test(r.notice), 'clear map-unavailable message with BOM radar link');
    check(r, first === 1 && second === 2 && third === 2, `one probe, one retry on Refresh, then no more requests (${r.base_requests})`);
    check(r, r.radar_ok > 0 && r.play_enabled, `radar and controls still work (${r.radar_ok} radar tiles)`);
    results.push(r); await ctx.close(); }
  // F2: radar tiles fail. The frame is reported as not loaded; blank is not clear weather.
  { const r = { kind: 'failure: radar tiles', profile: 'desktop', mode: 'after', place: PLACES.seq, checks: [] };
    const { ctx, page } = await open(browser, 'desktop', 'after', { routes: c => c.route('https://' + RV + '/**', rt => rt.abort('failed')) });
    await page.goto(PROD + '/map?place=seq', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(10000);
    r.status = await text(page, '#status'); await page.screenshot({ path: `${OUT}/after-failure-radar-tiles.png` });
    check(r, /Radar imagery for this frame did not load\. Blank areas are not clear weather/.test(r.status), `radar failure stated (${r.status})`);
    results.push(r); await ctx.close(); }
  // F3: stale radar feed. Never shown as current.
  { const r = { kind: 'failure: stale radar feed', profile: 'desktop', mode: 'after', place: PLACES.seq, checks: [] };
    const { ctx, page } = await open(browser, 'desktop', 'after', { routes: c => c.route(PROD + '/api/radar', rt => rt.fulfill({ status: 200, contentType: 'application/json',
      body: JSON.stringify({ status: 'stale_or_future_frame', newest_frame_age_minutes: 95, frames: [], host: 'https://tilecache.rainviewer.com' }) })) });
    await page.goto(PROD + '/map?place=seq', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(6000);
    r.frameTime = await text(page, '#frameTime'); r.status = await text(page, '#status');
    check(r, r.frameTime === 'Radar currently unavailable' && /use BOM radar instead/.test(r.status), `stale radar not shown as current (${r.frameTime} / ${r.status})`);
    results.push(r); await ctx.close(); }
}

const browser = await chromium.launch({ channel: 'chrome' });
try {
  // Before: the live production page as it is now.
  for (const place of Object.keys(PLACES)) await pageCase(browser, 'desktop', 'before', place);
  for (const profile of ['android-chrome', 'android-webview']) await pageCase(browser, profile, 'before', 'seq');
  // After: this branch's page.
  for (const profile of Object.keys(PROFILES)) for (const place of Object.keys(PLACES)) await pageCase(browser, profile, 'after', place);
  await animationCase(browser, 'desktop', 'after'); await animationCase(browser, 'slow-3g', 'after');
  await zoomCase(browser); await failureCases(browser);
} finally { await browser.close(); }

writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 1));
for (const r of results) {
  console.log(`\n== ${r.mode.toUpperCase()} · ${r.kind} · ${r.profile} · ${r.place}`);
  if (r.base) console.log(`   base: ${r.base.requests} requests ${JSON.stringify(r.base.statuses)}, ${r.base.kb} KB, referer ${r.base.referer}, x-requested-with ${r.base.x_requested_with}; radar: ${r.radar.requests} ${JSON.stringify(r.radar.statuses)}, ${r.radar.kb} KB; ${r.seconds}s`);
  if (r.notice) console.log('   notice: ' + r.notice.replace(/\s+/g, ' '));
  for (const c of r.checks) console.log('   ' + c);
}
console.log(`\n${failures} failed check(s) on the repaired page.`);
process.exit(failures ? 1 : 0);
