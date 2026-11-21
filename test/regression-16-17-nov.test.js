// Regression: Monday 16 Nov 2026 07:58 AEST. Today must carry Monday's storm risk; Tomorrow (Tuesday)
// must not. Also aligned model consensus and warning classification.
import test from 'node:test';
import assert from 'node:assert/strict';
import { NOW, BOM, installFetch } from './fixtures-16-17-nov.js';
import { buildGlance, forecastGlance } from '../glance.js';
import { severeAssessment } from '../severe.js';
import { alignedConsensus, levelsOver, maxLevel, combineModels } from '../severe-core.js';
import { classifyWarnings, parsePolygon, pointInPolygon, warningKey } from '../localwarnings.js';

const ALL={ecmwf_ifs025:{},ncep_gfs_seamless:{},dwd_icon_global:{}};

test('glance at 7:58 am Monday: Today has Monday storms, Tomorrow has Tuesday only',async()=>{
 installFetch({models:ALL});
 const g=await forecastGlance({area:'toowoomba',nowMs:NOW,useCache:false});
 assert.equal(g.today.date_aest,'2026-11-16');assert.equal(g.today.label,'Monday 16 November');
 assert.equal(g.tomorrow.date_aest,'2026-11-17');assert.equal(g.tomorrow.label,'Tuesday 17 November');
 assert.deepEqual(g.today.parts.map(p=>p.label),['Rest of morning','Afternoon','Evening','Overnight']);
 assert.match(g.today.parts[1].summary,/Models agree storm ingredients/);
 assert.match(g.today.storms.models,/Models agree storm ingredients/);
 assert.match(g.tomorrow.storms.models,/^Current model guidance shows limited support for thunderstorm development/);
 assert.ok(!/storm/i.test(g.tomorrow.explanation||''),'Tuesday explanation carries no Monday storm wording: '+g.tomorrow.explanation);
 assert.ok(g.tomorrow.valid_from_aest>='2026-11-17T00:00');
 assert.ok(g.today.valid_to_aest<='2026-11-17T06:00');
});

test('12-hour wording at 7:58 am: dry until the afternoon, storm ingredients 2–5 pm',async()=>{
 installFetch({models:ALL});
 const g=await forecastGlance({area:'toowoomba',nowMs:NOW,useCache:false});
 const s=g.next_hours.summary.join(' ');
 assert.match(s,/^Mostly dry until about 1 pm, then showers in the models until about 7 pm\./);
 assert.match(s,/Storm ingredients in 3 of 3 models between 2 pm and 5 pm/);
 assert.ok(!/Mostly dry for the next 12 hours/.test(s),'no dry headline that ignores the afternoon');
});

test('glance with BOM present: BOM values stay on the right day',()=>{
 const g=buildGlance({place:{name:'Toowoomba'},models:[],bom:BOM,nowMs:NOW});
 assert.equal(g.today.bom.precis,'Showers increasing. Storm.');
 assert.equal(g.tomorrow.bom.precis,'Partly cloudy.');
 // The fixture has no district wording, so BOM's outlook is reported as incomplete, not as "no storms".
 assert.match(g.tomorrow.storms.bom,/town forecast: “Partly cloudy\.” Thunderstorms not mentioned\./);
 assert.equal(g.tomorrow.storms.bom_status,'unknown');
 assert.match(g.today.storms.bom,/town forecast: “Showers increasing\. Storm\.”/);
 assert.equal(g.today.storms.bom_status,'town');
});

test('severe daily entries: Monday holds the risk, Tuesday does not, with explicit validity',async()=>{
 installFetch({models:ALL});
 const r=await severeAssessment({area:'toowoomba',nowMs:NOW,useCache:false});
 const mon=r.daily.find(d=>d.date_aest==='2026-11-16'),tue=r.daily.find(d=>d.date_aest==='2026-11-17');
 assert.equal(mon.valid_from_aest,'2026-11-16T07:00');assert.equal(mon.valid_to_aest,'2026-11-17T00:00');
 assert.equal(mon.valid_from_utc,'2026-11-15T21:00:00.000Z');
 assert.ok(mon.levels.development>=2,'Monday development');
 assert.match(mon.main_period.label,/^Mon afternoon/);
 assert.equal(tue.valid_from_aest,'2026-11-17T00:00');
 assert.ok((tue.levels.development??0)<=1,'Tuesday has no storm support');
 assert.ok(!tue.main_period||!/^Mon/.test(tue.main_period.label),'no Monday period inside Tuesday');
 const wed=r.daily.find(d=>d.date_aest==='2026-11-18');
 assert.ok(!wed||wed.valid_to_aest<='2026-11-18T07:00','window ends 48 h after now');
});

test('severe spanning midnight is split by date',async()=>{
 // Storm day moved so the 2–5 pm block is on Tuesday instead.
 installFetch({models:{ecmwf_ifs025:{stormDay:'2026-11-17'},ncep_gfs_seamless:{stormDay:'2026-11-17'},dwd_icon_global:{stormDay:'2026-11-17'}}});
 const r=await severeAssessment({area:'toowoomba',nowMs:NOW,useCache:false});
 const mon=r.daily.find(d=>d.date_aest==='2026-11-16'),tue=r.daily.find(d=>d.date_aest==='2026-11-17');
 assert.ok((mon.levels.development??0)<=1);
 assert.ok(tue.levels.development>=2);
 assert.match(tue.main_period.label,/^Tue afternoon/);
});

test('consensus is aligned by town and hour: strong signals in different places do not agree',()=>{
 const row=(t,org)=>({time_aest:t,hazards:{development:3,organised:org,hail:0,wind:0,rain:0}});
 const hrs=(hits)=>['12','13','14','15','16','17','18','19','20','21'].map(h=>row('2026-11-16T'+h+':00',hits.includes(h)?3:0));
 // Model A strong at point 0 (2–3 pm); model B strong at point 1 (8–9 pm); model C weak everywhere.
 const A=[hrs(['14','15']),hrs([])],B=[hrs([]),hrs(['20','21'])],C=[hrs([]),hrs([])];
 const cons=alignedConsensus([A,B,C]);
 const region=maxLevel(cons.map(h=>levelsOver(h).organised));
 assert.equal(region,0,'no town-hour where two models agree');
 // The old method (maximum per model, then second highest) would have said 3.
 const oldWay=combineModels([3,3,0]);assert.equal(oldWay,3);
 // Two models agreeing at the same town and hours do count.
 const agree=alignedConsensus([A,[hrs(['14','15']),hrs([])],C]);
 assert.equal(maxLevel(agree.map(h=>levelsOver(h).organised)),3);
});

const poly='-27.3,151.7 -27.3,152.2 -27.8,152.2 -27.8,151.7 -27.3,151.7';
const w=(o)=>({title:'Severe Thunderstorm Warning',summary:'',areas:[],issued_utc:'2026-11-16T04:00:00.000Z',validity:'current_status_not_verified',source:'cap',polygons:[],...o});
test('warnings: official polygon decides; town named; regional keywords are only possible',()=>{
 assert.ok(parsePolygon(poly));
 assert.equal(parsePolygon('-27.3,151.7 -27.3,152.2 -27.8,152.2'),null,'too few points');
 assert.equal(parsePolygon('-27.3,151.7 -27.3,152.2 -27.8,152.2 -27.8,151.7'),null,'not closed');
 assert.equal(parsePolygon('27.3,151.7 27.3,152.2 27.8,152.2 27.8,151.7 27.3,151.7'),null,'outside Australia');
 assert.ok(pointInPolygon(-27.56,151.95,parsePolygon(poly)));
 const out=classifyWarnings([
  w({polygons:[poly]}),
  w({title:'Severe Thunderstorm Warning',summary:'Darling Downs and Granite Belt',polygons:['-28.5,151.0 -28.5,151.5 -29.0,151.5 -29.0,151.0 -28.5,151.0']}),
  w({title:'Severe Weather Warning',summary:'damaging winds for Toowoomba and Gatton',source:'rss'}),
  w({title:'15/12:21 EST Minor Flood Warning for the Upper Condamine River',source:'rss'}),
  w({title:'Heatwave Warning (QLD)',source:'rss'})],'toowoomba');
 assert.equal(out[0].relevance,'inside_official_polygon');
 assert.equal(out[1].relevance,'outside_official_polygon','keywords do not override the polygon');
 assert.equal(out[2].relevance,'town_named');
 assert.equal(out[3].relevance,'possible_regional');
 assert.equal(out[4].relevance,'not_matched');
});
test('warnings: superseded and final notices are inactive; missing issue times are not invented',()=>{
 const out=classifyWarnings([
  w({title:'16/03:35 EST Initial Minor Flood Warning for the Upper Condamine River',issued_utc:'2026-11-15T17:35:00.000Z',source:'rss'}),
  w({title:'16/07:10 EST Moderate Flood Warning for the Upper Condamine River',issued_utc:'2026-11-15T21:10:00.000Z',source:'rss'}),
  w({title:'Severe Thunderstorm Warning for Toowoomba',issued_utc:'2026-11-16T04:00:00.000Z',source:'rss'}),
  w({title:'Final Severe Thunderstorm Warning for Toowoomba',issued_utc:'2026-11-16T06:00:00.000Z',validity:'final_or_cancellation_notice',source:'rss'}),
  w({title:'Severe Weather Warning for Toowoomba',issued_utc:null,source:'rss'})],'toowoomba');
 const by=t=>out.find(x=>x.title===t);
 assert.equal(warningKey(by('16/03:35 EST Initial Minor Flood Warning for the Upper Condamine River')),warningKey(by('16/07:10 EST Moderate Flood Warning for the Upper Condamine River')));
 assert.equal(by('16/03:35 EST Initial Minor Flood Warning for the Upper Condamine River').active,false);
 assert.equal(by('16/07:10 EST Moderate Flood Warning for the Upper Condamine River').active,true);
 assert.equal(by('Severe Thunderstorm Warning for Toowoomba').active,false,'ended by the final notice');
 assert.equal(by('Final Severe Thunderstorm Warning for Toowoomba').active,false);
 const noTime=by('Severe Weather Warning for Toowoomba');
 assert.equal(noTime.issued_utc,null);assert.equal(noTime.issue_time_missing,true);assert.equal(noTime.active,true);
});
