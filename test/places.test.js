// Phase 9: location → place, dynamic places, and the generated Queensland dataset.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveLocation, regionOf, samplingFor, coverageOf, isSea, nearestStations, placeList, REGIONS, CURATED_RADIUS_KM } from '../places.js';
import { QLD_TOWNS, QLD_STATIONS } from '../places-data.js';
import { parseTowns, parseDistricts, parseStations, pickGeocode } from '../tools/places/core.mjs';
import { warningConfig, classifyWarnings } from '../localwarnings.js';
import { stationFor } from '../observations.js';
import { bomForecast } from '../bomforecast.js';

test('dataset: towns and stations are in Queensland with BOM codes',()=>{
 assert.ok(QLD_TOWNS.length>=100,'every BOM town forecast location');
 assert.ok(QLD_STATIONS.length>=100);
 for(const t of QLD_TOWNS){assert.match(t[4],/^QLD_PT\d+$/);assert.match(t[5],/^QLD_PW\d{3}$/);assert.ok(t[2]<-9&&t[2]>-29.3&&t[3]>137.9&&t[3]<153.7,t[1]);}
 for(const s of QLD_STATIONS){assert.match(s[0],/^\d{5}$/);assert.match(s[4],/^IDQ60[89]01$/);}
});
test('curated areas keep their full experience within 25 km',()=>{
 const r=resolveLocation(-27.6,151.9);
 assert.equal(r.status,'ok');assert.equal(r.area,'toowoomba');assert.equal(r.kind,'curated');
 assert.equal(r.coverage.storm_map,true);assert.equal(r.coverage.backtest_context,true);
 assert.equal(CURATED_RADIUS_KM,25);
});
test('out west and up north snap to the nearest BOM forecast town',()=>{
 const roma=resolveLocation(-26.57,148.79);
 assert.equal(roma.area,'q:roma');assert.equal(roma.label,'Roma');assert.equal(roma.district,regionOf('q:roma').district);
 assert.equal(roma.coverage.severe_verified,false);assert.equal(roma.coverage.storm_map,false);
 assert.match(roma.coverage.note,/not been verified/);
 assert.equal(resolveLocation(-23.44,144.25).area,'q:longreach');
 assert.equal(resolveLocation(-16.92,145.77).area,'q:cairns');
});
test('location is rounded to 0.1° and outside Queensland is refused',()=>{
 assert.deepEqual(resolveLocation(-27.55432,151.95678).rounded,{latitude:-27.6,longitude:152});
 assert.equal(resolveLocation(-33.87,151.21).status,'outside_coverage');
 assert.equal(resolveLocation('x',1).status,'invalid_location');
});
test('unknown and malformed area ids are rejected',()=>{
 assert.equal(regionOf('q:nowhere'),null);assert.equal(regionOf('sydney'),null);
 assert.equal(regionOf('toowoomba').kind,'curated');
});
test('dynamic severe sampling: town plus sector towns, no points over the sea',()=>{
 const s=samplingFor('q:roma');
 assert.equal(s.points[0].name,'Roma');assert.ok(s.points.length>=3,'sector points');
 assert.ok(s.stations.length>=1&&s.stations.every(x=>/^bom:\d{5}$/.test(x)));
 const c=samplingFor('q:cairns');
 for(const p of c.points)assert.equal(isSea(p.latitude,p.longitude),false,p.name);
 assert.equal(samplingFor('toowoomba'),null,'curated areas keep their hand-picked points');
});
test('coastline guard: sea east of Brisbane and in the Gulf, land inland',()=>{
 assert.equal(isSea(-27.5,153.8),true);assert.equal(isSea(-17.0,140.5),true);
 assert.equal(isSea(-26.57,148.79),false);assert.equal(isSea(-16.92,145.6),false);
});
test('nearest stations resolve as bom:<WMO> keys for observations',()=>{
 const n=nearestStations(-26.57,148.79,{limit:1})[0];
 const st=stationFor('bom:'+n.wmo);
 assert.equal(st.station,n.wmo);assert.ok(st.product);
 assert.equal(stationFor('bom:00000'),null);assert.equal(stationFor('toowoomba').station,'95551');
});
test('warnings for a town place: whole-word towns and the BOM district',()=>{
 const cfg=warningConfig('q:roma');
 assert.ok(cfg.towns.includes('roma'));assert.ok(Object.keys(cfg.district).length===1);
 const w=[{title:'Severe Thunderstorm Warning for Maranoa',summary:'Storms near Roma and Surat.',geocodes:[],polygons:[]},
  {title:'Flood watch',summary:'Romani creek',geocodes:[],polygons:[]}];
 const r=classifyWarnings(w,'q:roma');
 assert.equal(r[0].relevance,'town_named');
 assert.notEqual(r[1].relevance,'town_named','no partial-word match');
 assert.equal(warningConfig('q:nowhere'),null);
});
test('BOM forecast accepts a town place',async()=>{
 const saved=globalThis.fetch;globalThis.fetch=async()=>{throw new Error('offline');};
 try{const r=await bomForecast({area:'q:roma'});assert.equal(r.town,'Roma');assert.match(r.official_page,/places\/qld\/roma\/forecast/);}
 finally{globalThis.fetch=saved;}
});
test('place list for the picker',()=>{
 const l=placeList();assert.equal(l.curated.length,Object.keys(REGIONS).length);assert.ok(l.towns.some(t=>t.id==='q:roma'));
});
test('generator parsers',()=>{
 const towns=parseTowns('<area aac="QLD_PT020" description="Roma" type="location" parent-aac="QLD_PW012"></area>');
 assert.deepEqual(towns,[{aac:'QLD_PT020',name:'Roma',district:'QLD_PW012'}]);
 assert.deepEqual(parseDistricts('<area aac="QLD_PW012" description="Maranoa and Warrego" type="public-district" parent-aac="QLD_FA001">'),{QLD_PW012:'Maranoa and Warrego'});
 const st=parseStations('<station wmo-id="94511" bom-id="043091" stn-name="ROMA AIRPORT" type="AWS" lat="-26.5450" lon="148.7743" forecast-district-id="QLD_PW012" description="Roma">');
 assert.equal(st[0].wmo,'94511');assert.equal(st[0].latitude,-26.545);
 const g=pickGeocode([{name:'Roma',admin1:'Victoria',latitude:-37,longitude:145},{name:'Roma',admin1:'Queensland',feature_code:'PPL',latitude:-26.57,longitude:148.79}],null);
 assert.equal(g.latitude,-26.57);
});
