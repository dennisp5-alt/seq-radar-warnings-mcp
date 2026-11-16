// Real CAP-AU messages (see test/fixtures/cap/README.md): the 15 Nov 2026 SEQ severe-thunderstorm chain,
// a Condamine flood warning and the Queensland Government feed. Checks title, expiry, cancellation,
// supersession and geographic relevance, keeping uncertainty where the feed does not prove it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { XMLParser } from 'fast-xml-parser';
import { parseWarnings } from '../feeds.js';
import { classifyWarnings, parsePolygon } from '../localwarnings.js';

const realParser=Object.keys(new XMLParser().parse('<a>1</a>')).length>0;
const dir=new URL('./fixtures/cap/',import.meta.url);
const files=readdirSync(dir).filter(f=>f.startsWith('bom-'));
const T=s=>Date.parse(s);
// The feed as it stood at a moment: messages sent by then, parsed with that clock.
function feedAt(nowIso){
 const now=T(nowIso);
 return files.flatMap(f=>parseWarnings(readFileSync(new URL(f,dir),'utf8'),'bom-cap',now)).filter(w=>!w.issued_utc||Date.parse(w.issued_utc)<=now);
}
const opt={skip:!realParser&&'fast-xml-parser not installed here (CI installs it)'};

test('real CAP: titles are headlines, area codes and references are kept',opt,()=>{
 const all=feedAt('2026-11-16T00:00:00Z');
 const upd=all.find(w=>w.identifier==='AusBoM-IDQ21033-2026-11-15T11:21:32+00:00'&&/^Severe Thunderstorm Warning/.test(w.title));
 assert.match(upd.title,/^Severe Thunderstorm Warning for Central Highlands and Coalfields, Darling Downs and Granite Belt/);
 assert.ok(upd.geocodes.some(g=>g.value==='QLD_PW013'));
 assert.ok(upd.references.length>=2);
 assert.ok(all.every(w=>w.title!=='Thunderstorm'),'event name is not used as the title');
 // The same message's second <info> block is a cancellation for other districts.
 const part=all.find(w=>w.identifier===upd.identifier&&/^Cancellation/.test(w.title));
 assert.equal(part.validity,'final_or_cancellation_notice');
});

test('real CAP at 9:40 pm AEST: council-area and named-town warnings are local; district-only stays possible',opt,()=>{
 const out=classifyWarnings(feedAt('2026-11-15T11:40:00Z'),'toowoomba');
 const seq=out.find(w=>w.identifier==='AusBoM-IDQ21035-2026-11-15T11:26:10+00:00'&&/^Severe Thunderstorm Warning/.test(w.title));
 assert.ok(seq,'11:26Z SEQ warning present');
 assert.equal(seq.relevance,'council_area_includes_place');
 assert.equal(seq.active,true);
 // BOM's district warning lists "Locations which may be affected include Toowoomba, Gatton, …".
 const dist=out.find(w=>/11:21:32/.test(w.identifier||'')&&/^Severe Thunderstorm Warning/.test(w.title));
 assert.equal(dist.relevance,'town_named');
 assert.equal(dist.active,true);
 // Warwick is in the same district but is not named: the warning stays only possibly relevant there.
 const wk=classifyWarnings(feedAt('2026-11-15T11:40:00Z'),'warwick').find(w=>/11:21:32/.test(w.identifier||'')&&/^Severe Thunderstorm Warning/.test(w.title));
 assert.equal(wk.relevance,'district_includes_place');
 assert.match(wk.relevance_basis,/may not cover Warwick itself/);
 // Earlier SEQ issues are replaced by the 11:26Z update through CAP references.
 const old=out.find(w=>(w.identifier||'').includes('09:43:43')&&/^Severe Thunderstorm Warning/.test(w.title));
 assert.equal(old.active,false);assert.equal(old.superseded_basis,'CAP references');
 // The 07:10Z first alert is not referenced by 11:26Z, but it expired at 10:10Z.
 const first=out.find(w=>(w.identifier||'').includes('07:10:02'));
 assert.equal(first.validity,'past_stated_expiry');assert.equal(first.active,false);
 // Southern Downs-only issue (07:10Z) does not cover Toowoomba's council area.
 const sd=out.find(w=>(w.identifier||'').includes('07:10:02'));
 assert.notEqual(sd.relevance,'council_area_includes_place');
});

test('real CAP at 10:40 pm AEST: cancellations end both warnings',opt,()=>{
 const out=classifyWarnings(feedAt('2026-11-15T12:40:00Z'),'toowoomba');
 const liveStorm=out.filter(w=>w.active&&/thunderstorm/i.test(w.title));
 assert.deepEqual(liveStorm.map(w=>w.title),[],'no active storm warning after the cancellations');
 const cancel=out.find(w=>(w.identifier||'').includes('12:32:13'));
 assert.equal(cancel.validity,'final_or_cancellation_notice');
});

test('real CAP: an uncancelled warning becomes inactive at its stated expiry',opt,()=>{
 // Feed frozen at 9:40 pm (no cancellations yet) but read after the 14:26Z expiry.
 const now=T('2026-11-15T14:30:00Z');
 const items=files.flatMap(f=>parseWarnings(readFileSync(new URL(f,dir),'utf8'),'bom-cap',now)).filter(w=>Date.parse(w.issued_utc)<=T('2026-11-15T11:40:00Z'));
 const seq=classifyWarnings(items,'toowoomba').find(w=>/11:26:10/.test(w.identifier||'')&&/^Severe Thunderstorm Warning/.test(w.title));
 assert.equal(seq.validity,'past_stated_expiry');assert.equal(seq.active,false);
});

test('real CAP: Condamine flood warning is only a possible regional warning for Toowoomba',opt,()=>{
 const out=classifyWarnings(feedAt('2026-11-15T03:00:00Z'),'toowoomba');
 const flood=out.find(w=>/Condamine/.test(w.title));
 assert.ok(['possible_regional','district_includes_place'].includes(flood.relevance),flood.relevance);
});

test('real Queensland Government feed: polygons parsed and validated; expired alerts inactive; far-away area outside',opt,()=>{
 const xml=readFileSync(new URL('qld-gov-storm-flood-feed-20261116.xml',dir),'utf8');
 const items=parseWarnings(xml,'qld-cap',T('2026-11-16T00:00:00Z'));
 assert.equal(items.length,2);
 assert.ok(items.every(w=>w.polygons.length>0));
 const valid=items.flatMap(w=>w.polygons).map(parsePolygon);
 assert.ok(valid.some(Boolean),'at least one real polygon passes validation');
 const out=classifyWarnings(items,'toowoomba');
 assert.ok(out.every(w=>w.validity==='past_stated_expiry'&&w.active===false));
 assert.ok(out.filter(w=>w.valid_polygons>0).every(w=>w.relevance==='outside_official_polygon'),'Burdekin and Croydon polygons do not contain Toowoomba');
});
