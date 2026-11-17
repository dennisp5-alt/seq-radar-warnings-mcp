// StormDesk Pro: view rules, rendering, caching, routes and publishing. No network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { d1 } from '../../test/d1-sqlite.js';
import { buildView, iconFor, clockAest, whenAest } from '../src/view.js';
import { homePage, articlePage, reportsPage } from '../src/render.js';
import { getSnapshot, usable, AREAS } from '../src/data.js';
import { publishScheduled, slotOf, checkSources, composeBulletin, syncBundledReports, validateReport, SLOTS } from '../src/publish.js';
import { BUNDLED_REPORTS } from '../reports/index.js';
import worker from '../src/index.js';
import * as F from './fixtures/synthetic.js';

const NOW=F.NOW;
const text=h=>h.replace(/<style>[\s\S]*?<\/style>/,'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');

test('times are AEST',()=>{
 assert.equal(clockAest('2026-11-17T05:40:00Z'),'3:40 pm');
 assert.equal(clockAest('2026-11-16T21:00:00Z'),'7 am');
 assert.equal(whenAest('2026-11-16T05:52:00Z',NOW),'Mon 16 Nov, 3:52 pm');
});

test('now: a fresh station reading is shown as observed, with its station and time',()=>{
 const v=buildView(F.snapshot(),{nowMs:NOW});
 assert.equal(v.now.kind,'observed');assert.equal(v.now.temp,24.3);assert.equal(v.now.time,'3:28 pm');
 const t=text(homePage(v,[],{nowMs:NOW}));
 assert.match(t,/Observed 3:28 pm 24\.3 °C/);assert.match(t,/Humidity 47%/);assert.match(t,/Wind, km\/h SE 19 Gusts 30/);
});

test('now: a stale reading is never shown as current; the forecast maximum is labelled as a forecast',()=>{
 const v=buildView(F.snapshot({obs:F.obs({age:200})}),{nowMs:NOW});
 assert.equal(v.now.kind,'forecast');assert.equal(v.now.temp,26);assert.match(v.now.source,/BOM forecast maximum/);
 const t=text(homePage(v,[],{nowMs:NOW}));
 assert.match(t,/Forecast 26 °C/);assert.match(t,/too old to show as current/);assert.doesNotMatch(t,/Observed \d/);
 assert.doesNotMatch(t,/Humidity/,'no observed humidity without an observation');
});

test('missing values stay missing, never zero',()=>{
 const o=F.obs();o.latest.rain_since_9am_mm=null;o.latest.relative_humidity_percent=null;
 const g=F.glance({bom:false});
 const v=buildView(F.snapshot({obs:o,glance:g}),{nowMs:NOW});
 const t=text(homePage(v,[],{nowMs:NOW}));
 assert.match(t,/Rain since 9 am –/);assert.match(t,/Humidity –/);
 assert.match(t,/Chance of rain not supplied –/);
 assert.equal(v.summary.today_max.bom,null);assert.equal(v.summary.today_max.model,26);
});

test('today, tonight and tomorrow panels with sources',()=>{
 const v=buildView(F.snapshot(),{nowMs:NOW});
 assert.deepEqual(v.days.map(d=>d.id),['today','tonight','tomorrow']);
 const [d,n,tm]=v.days;
 assert.equal(d.temp,26);assert.equal(d.tempLabel,'Max · BOM');assert.equal(d.rain_chance.value,20);assert.equal(d.rain_chance.source,'BOM');
 assert.equal(n.temp,15);assert.equal(n.tempLabel,'Min · BOM');assert.equal(n.rain_chance.source,'models, peak hour');
 assert.equal(tm.rain_amount.text,'1 to 5 mm');assert.equal(tm.storm,2);assert.equal(tm.icon,'storm');
 assert.equal(n.icon,'clear-night');
});

test('severe: engine 0–3 scale kept, no probability, separate from official warnings',()=>{
 const v=buildView(F.snapshot(),{nowMs:NOW});
 assert.equal(v.severe.days[1].levels.wind,2);
 const h=homePage(v,[],{nowMs:NOW}),t=text(h);
 assert.match(t,/Storm environment Experimental, not a warning/);
 assert.match(h,/aria-label="Elevated \(2 of 3\)"/);
 assert.doesNotMatch(t,/\d+% chance of (storms|thunder)/i);
 assert.match(t,/not a probability/);
 assert.ok(h.indexOf('id="warnings"')<h.indexOf('aria-label="Storm environment"'),'official warnings come first');
});

test('official warnings: active local ones listed; cancelled ones never shown as active; feed failure says so',()=>{
 const v=buildView(F.snapshot({warnings:F.warnings({local:['Severe Thunderstorm Warning for Toowoomba']})}),{nowMs:NOW});
 const t=text(homePage(v,[],{nowMs:NOW}));
 assert.match(t,/Official BOM Warning for Toowoomba Severe Thunderstorm Warning for Toowoomba/);
 assert.doesNotMatch(t,/Cancelled storm warning/);
 const none=text(homePage(buildView(F.snapshot(),{nowMs:NOW}),[],{nowMs:NOW}));
 assert.match(none,/No warning issued for Toowoomba/);assert.match(none,/Warnings can be issued at any time/);
 const down=text(homePage(buildView(F.snapshot({warnings:{feed_ok:false}}),{nowMs:NOW}),[],{nowMs:NOW}));
 assert.match(down,/Warning feed unavailable/);
});

test('accuracy: counts only, no percentage invented',()=>{
 const t=text(homePage(buildView(F.snapshot(),{nowMs:NOW}),[],{nowMs:NOW}));
 assert.match(t,/Forecasts archived 5/);assert.match(t,/only after 30 checked forecasts/);
 assert.doesNotMatch(t.slice(t.indexOf('Forecast accuracy')),/\d+ ?%/);
});

test('maps: observed radar and forecast maps are labelled differently',()=>{
 const h=homePage(buildView(F.snapshot(),{nowMs:NOW}),[],{nowMs:NOW});
 assert.match(h,/class="k obs">Observed<\/span><b>Rain radar<\/b><span>Latest frame 3:30 pm/);
 assert.match(h,/class="k fc">Forecast<\/span><b>Storm environment map/);
 assert.match(h,/class="k off">Official BOM<\/span><b>Warnings map/);
});

test('reports: newest first, escaped, two-line summary and link',()=>{
 const rows=[{slug:'b',category:'Storm review',area:'toowoomba',published_utc:'2026-11-17T05:30:44Z',title:'<Hail> & rain',summary:'s'},{slug:'a',category:'Automated forecast',area:'toowoomba',published_utc:'2026-11-16T21:00:00Z',title:'Morning',summary:'t'}];
 const h=homePage(buildView(F.snapshot(),{nowMs:NOW}),rows,{nowMs:NOW});
 assert.ok(h.indexOf('/bulletin/b')<h.indexOf('/bulletin/a'));assert.match(h,/&lt;Hail&gt; &amp; rain/);
 assert.match(reportsPage(rows,{nowMs:NOW}),/fixed rules at 7:00 am, 12:30 pm and 5:30 pm/);
 const art=articlePage({...rows[0],body_text:'Para one.\n\nPara <two>.',source_notes:'eyewitness',issued_aest:'2026-11-17T15:30:44+10:00'},{nowMs:NOW});
 assert.match(art,/<p>Para &lt;two&gt;\.<\/p>/);assert.match(art,/not an official warning/);
});

test('stale fallback: last good copy is served with its age when the engine fails',async()=>{
 const store=new Map();
 const cache={async match(r){const x=store.get(r.url);return x?new Response(x):undefined;},async put(r,res){store.set(r.url,await res.text());}};
 const ok={ENGINE:{fetch:async u=>{const p=new URL(u).pathname;const body=p==='/api/glance'?F.glance():p==='/api/observations'?F.obs():p==='/api/severe'?F.severe():p==='/api/warnings'?F.warnings():{status:'ok'};return new Response(JSON.stringify(body));}}};
 const first=await getSnapshot(ok,null,'toowoomba',{nowMs:NOW,cache});
 assert.equal(first.cache,'new');assert.ok(usable(first));
 store.delete('https://stormdesk.cache/v3/fresh/toowoomba');
 const down={ENGINE:{fetch:async()=>new Response('x',{status:503})}};
 const later=await getSnapshot(down,null,'toowoomba',{nowMs:NOW+40*60000,cache});
 assert.equal(later.cache,'stale');assert.equal(later.stale_age_min,40);
 const t=text(homePage(buildView(later,{nowMs:NOW+40*60000}),[],{nowMs:NOW+40*60000}));
 assert.match(t,/Showing the last good forecast from 40 minutes ago/);
 const none=await getSnapshot(down,null,'brisbane',{nowMs:NOW,cache});
 assert.equal(none.cache,'unavailable');
 assert.match(text(homePage(buildView(none,{nowMs:NOW}),[],{nowMs:NOW})),/This does not mean the weather is fine/);
});

test('cache: a fresh copy is served without asking the engine again',async()=>{
 const store=new Map();let calls=0;
 const cache={async match(r){const x=store.get(r.url);return x?new Response(x):undefined;},async put(r,res){store.set(r.url,await res.text());}};
 const env={ENGINE:{fetch:async u=>{calls++;const p=new URL(u).pathname;return new Response(JSON.stringify(p==='/api/glance'?F.glance():{status:'ok'}));}}};
 await getSnapshot(env,null,'warwick',{nowMs:NOW,cache});const n=calls;
 for(let i=0;i<5;i++)await getSnapshot(env,null,'warwick',{nowMs:NOW,cache});
 assert.equal(calls,n,'five more visitors, no more upstream requests');
});

test('routes: read-only, validated area, no publishing endpoint',async()=>{
 const db=d1();await syncBundledReports(db);
 for(const s of readFileSync(new URL('./fixtures/seed.sql',import.meta.url),'utf8').split(';\n').filter(x=>/^(CREATE|INSERT)/m.test(x)))db.raw.exec(s.replace(/^--.*\n/,'')+';');
 const env={PUBLICATIONS:db,ENGINE:{fetch:async u=>new Response(JSON.stringify(new URL(u).pathname==='/api/glance'?F.glance():{status:'ok'}))}};
 const ctx={waitUntil(){}};
 const get=(p,m='GET')=>worker.fetch(new Request('https://x'+p,{method:m}),env,ctx);
 for(const m of ['POST','PUT','DELETE','PATCH'])assert.equal((await get('/api/bulletins',m)).status,405);
 for(const p of ['/api/publish','/admin','/api/bulletins/new'])assert.equal((await get(p)).status,404);
 const home=await get('/?area=<script>');assert.equal(home.status,200);const h=await home.text();
 assert.doesNotMatch(h,/<script>alert|area=<script>/);assert.match(h,/value="toowoomba" selected/);
 assert.match(home.headers.get('content-security-policy'),/frame-ancestors 'none'/);
 const art=await get('/bulletin/toowoomba-storm-review-2026-11-16');assert.equal(art.status,200);assert.match(await art.text(),/Two storms, large hail/);
 assert.equal((await get('/bulletin/..%2F..%2Fx')).status,404);
 const list=await (await get('/api/bulletins')).json();assert.equal(list.bulletins[0].slug,'toowoomba-storm-review-2026-11-16');
 assert.equal((await get('/radar?area=brisbane')).headers.get('location'),'https://seq-radar-warnings-mcp.dennisp5.workers.dev/map?place=brisbane');
 const src=readFileSync(new URL('../src/index.js',import.meta.url),'utf8');
 assert.doesNotMatch(src,/^export (const|function|async)/m,'entry module exports only default');
});

test('publishing: slots, source checks, dedupe, failures logged and never published',async()=>{
 assert.deepEqual(Object.keys(SLOTS),['07:00','12:30','17:30']);
 assert.equal(slotOf(Date.parse('2026-11-16T21:00:00Z')).slot,'morning');
 assert.equal(slotOf(Date.parse('2026-11-17T02:30:00Z')).slot,'afternoon');
 assert.equal(slotOf(Date.parse('2026-11-17T07:30:00Z')).slot,'evening');
 assert.equal(slotOf(Date.parse('2026-11-17T07:00:00Z')),null,'17:00 is matched by the cron but is not a slot');
 const engine=(over={})=>({fetch:async u=>{const p=new URL(u).pathname;const body=over[p]??(p==='/api/glance'?F.glance():p==='/api/severe'?F.severe():F.warnings());
  return body instanceof Response?body:new Response(JSON.stringify(body));}});
 const db=d1(),env={PUBLICATIONS:db,ENGINE:engine()};
 const at=Date.parse('2026-11-17T02:30:00Z');
 const r=await publishScheduled(env,{scheduledMs:at,nowMs:Date.parse('2026-11-17T02:31:00Z'),retryMs:0});
 assert.equal(r.status,'published');assert.equal(r.slug,'forecast-toowoomba-2026-11-17-afternoon');
 const b=db.raw.prepare('SELECT * FROM bulletins').get();
 assert.match(b.title,/^Afternoon update: Toowoomba, Tue 17 Nov/);
 assert.match(b.body_text,/^Official BOM forecast for today \(issued 4:25 am/);
 assert.match(b.body_text,/Independent model guidance \(experimental\)/);
 assert.match(b.body_text,/0–3 support scale \(not a probability\)/);
 assert.match(b.source_notes,/fixed rules, not by a person or an AI writer/);
 assert.equal((await publishScheduled(env,{scheduledMs:at,retryMs:0})).status,'duplicate');
 // Stale model data: logged, not published.
 const old=F.glance();old.models.forEach(m=>m.fetched_utc='2026-11-16T20:00:00Z');
 const db2=d1();
 const s=await publishScheduled({PUBLICATIONS:db2,ENGINE:engine({'/api/glance':old})},{scheduledMs:at,nowMs:Date.parse('2026-11-17T02:31:00Z'),retryMs:0});
 assert.equal(s.status,'failed_not_published');assert.match(s.reason,/minutes old/);
 assert.equal(db2.raw.prepare('SELECT COUNT(*) n FROM bulletins').get().n,0);
 const down=await publishScheduled({PUBLICATIONS:db2,ENGINE:engine({'/api/glance':new Response('x',{status:503})})},{scheduledMs:at,retryMs:0});
 assert.equal(down.status,'failed_not_published');
 const log=db2.raw.prepare('SELECT status,reason FROM publication_log ORDER BY id').all();
 assert.deepEqual(log.map(x=>x.status),['failed_not_published','failed_not_published']);
 // Official warnings in force are stated as official.
 const w=composeBulletin({glance:F.glance(),severe:F.severe(),warnings:F.warnings({local:['Severe Thunderstorm Warning']}),slot:'evening',day:'2026-11-17',at:'2026-11-17T17:30'});
 assert.match(w.body,/Official warnings in force for Toowoomba: Severe Thunderstorm Warning\. Follow the official warning\./);
 assert.equal(checkSources({glance:null},NOW).ok,false);
});

test('reports added by pull request are valid and never overwrite an existing report',async()=>{
 for(const r of BUNDLED_REPORTS)assert.deepEqual(validateReport(r),[],r.slug);
 assert.ok(validateReport({slug:'x'}).length>0);
 const db=d1();
 db.raw.exec(readFileSync(new URL('./fixtures/seed.sql',import.meta.url),'utf8').replace(/^--.*\n/,''));
 const before=db.raw.prepare('SELECT body_text FROM bulletins WHERE slug=?').get('toowoomba-storm-review-2026-11-16').body_text;
 await syncBundledReports(db);
 assert.equal(db.raw.prepare('SELECT body_text FROM bulletins WHERE slug=?').get('toowoomba-storm-review-2026-11-16').body_text,before);
});

test('every area has a station, a radar place and a label',()=>{
 for(const [id,a] of Object.entries(AREAS)){assert.ok(a.station&&a.radar&&a.label,id);}
 assert.equal(iconFor({sky:'Clear',night:true}),'clear-night');assert.equal(iconFor({rainMm:3}),'rain');
});
