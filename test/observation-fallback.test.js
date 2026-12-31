// Current-conditions station fallback (Mooloolah Valley: Sunshine Coast Airport 94569 -> Nambour 95572).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { currentObservations, observationQuality, STATION_FALLBACKS } from '../observations.js';

const reading=(over={})=>({time_utc:'2026-12-20T01:30:00Z',temperature_c:21.3,dew_point_c:19,relative_humidity_percent:87,wind_kmh:6,gust_kmh:9,
  rain_since_9am_mm:0,pressure_msl_hpa:1019.4,wind_direction:'SE',...over});
const ok=(key,label,over={})=>({status:'ok',station:key,station_label:label,observed_utc:'2026-12-20T01:30:00Z',observation_age_minutes:34,
  latest:reading({station_name:label,...over}),history:[]});
// The live case on 20 Dec: last row 544 minutes old and every value empty.
const SUNSHINE_STALE={status:'stale_observations',station:'sunshine',station_label:'Sunshine Coast Airport',observed_utc:'2026-12-19T17:00:00Z',
  observation_age_minutes:544,latest:{time_utc:'2026-12-19T17:00:00Z',station_name:'Sunshine Coast Airport',temperature_c:null,dew_point_c:null,
  relative_humidity_percent:null,wind_kmh:null,gust_kmh:null,rain_since_9am_mm:null,pressure_msl_hpa:null},history:[]};
const fetcher=map=>{const calls=[];const f=async(k)=>{calls.push(k);return structuredClone(map[k]??{status:'unavailable_not_zero',station:k});};f.calls=calls;return f;};

test('configured alternatives: Nambour for Sunshine Coast Airport; Brisbane city then Archerfield for Brisbane Airport; Brisbane Airport then Archerfield for Brisbane city; no others',()=>{
  assert.deepEqual([...STATION_FALLBACKS.sunshine.use],['nambour']);
  assert.deepEqual([...STATION_FALLBACKS.brisbane.use],['brisbanecity','archerfield']);
  assert.deepEqual([...STATION_FALLBACKS.brisbanecity.use],['brisbane','archerfield']);   // owner-approved 22 Dec 2026
  assert.deepEqual(Object.keys(STATION_FALLBACKS).sort(),['brisbane','brisbanecity','sunshine']);
  for(const k of ['toowoomba','warwick','kingaroy']) assert.equal(STATION_FALLBACKS[k],undefined,k+' has no alternative that reads like it');
});

test('Brisbane: tries Brisbane city first, then Archerfield; the reporting station is named',async()=>{
  const stale={...ok('brisbane','Brisbane Airport'),status:'stale_observations',observation_age_minutes:300};
  let f=fetcher({brisbane:stale,brisbanecity:ok('brisbanecity','Brisbane'),archerfield:ok('archerfield','Archerfield')});
  let r=await currentObservations('brisbane',0,{fetchStation:f});
  assert.deepEqual(f.calls,['brisbane','brisbanecity']); assert.equal(r.station,'brisbanecity');
  assert.equal(r.latest.station_name,'Brisbane (standing in for Brisbane Airport)'); assert.equal(r.reporting_station.wmo,'94576');
  f=fetcher({brisbane:stale,brisbanecity:{status:'unavailable_not_zero',station:'brisbanecity'},archerfield:ok('archerfield','Archerfield')});
  r=await currentObservations('brisbane',0,{fetchStation:f});
  assert.deepEqual(f.calls,['brisbane','brisbanecity','archerfield']); assert.equal(r.station,'archerfield');
  assert.equal(r.reporting_station.wmo,'94575'); assert.equal(r.fallback.requested_wmo,'94578');
});

test('Brisbane city (the Brisbane place\'s station from 22 Dec): Brisbane Airport first, then Archerfield; the reporting station is named',async()=>{
  const stale={...ok('brisbanecity','Brisbane'),status:'stale_observations',observation_age_minutes:300};
  let f=fetcher({brisbanecity:stale,brisbane:ok('brisbane','Brisbane Airport'),archerfield:ok('archerfield','Archerfield')});
  let r=await currentObservations('brisbanecity',0,{fetchStation:f});
  assert.deepEqual(f.calls,['brisbanecity','brisbane']); assert.equal(r.station,'brisbane');
  assert.equal(r.latest.station_name,'Brisbane Airport (standing in for Brisbane)'); assert.equal(r.reporting_station.wmo,'94578');
  assert.equal(r.fallback.requested_wmo,'94576');
  f=fetcher({brisbanecity:stale,brisbane:{status:'unavailable_not_zero',station:'brisbane'},archerfield:ok('archerfield','Archerfield')});
  r=await currentObservations('brisbanecity',0,{fetchStation:f});
  assert.deepEqual(f.calls,['brisbanecity','brisbane','archerfield']); assert.equal(r.station,'archerfield');
  // A working city station is used as it is: no other station is asked.
  f=fetcher({brisbanecity:ok('brisbanecity','Brisbane')}); r=await currentObservations('brisbanecity',0,{fetchStation:f});
  assert.deepEqual(f.calls,['brisbanecity']); assert.equal(r.fallback,undefined);
});

test('a fallback always carries the reporting station\'s own measured reading and time, never a model value',async()=>{
  const nambour={...ok('nambour','Nambour'),data_type:'BOM automatic weather station readings (not a numerical model)'};
  const r=await currentObservations('sunshine',0,{fetchStation:fetcher({sunshine:SUNSHINE_STALE,nambour})});
  assert.equal(r.data_type,nambour.data_type); assert.equal(r.observed_utc,nambour.observed_utc); assert.equal(r.latest.time_utc,nambour.latest.time_utc);
  for(const k of ['temperature_c','dew_point_c','relative_humidity_percent','wind_kmh','gust_kmh','rain_since_9am_mm','pressure_msl_hpa']) assert.equal(r.latest[k],nambour.latest[k],k);
});

test('quality checks: freshness, core values and plausibility',()=>{
  assert.deepEqual(observationQuality(ok('nambour','Nambour')),{usable:true,problems:[]});
  assert.match(observationQuality(SUNSHINE_STALE).problems.join(';'),/stale: last reading 544 min old.*missing temperature.*missing humidity and dew point/);
  assert.match(observationQuality(ok('x','X',{temperature_c:null})).problems[0],/missing temperature/);
  assert.match(observationQuality(ok('x','X',{temperature_c:81})).problems[0],/implausible temperature_c 81/);
  assert.match(observationQuality(ok('x','X',{relative_humidity_percent:140})).problems[0],/implausible relative_humidity_percent/);
  assert.equal(observationQuality(ok('x','X',{gust_kmh:null,pressure_msl_hpa:null})).usable,true,'optional values may be missing');
  assert.match(observationQuality({status:'unavailable_not_zero'}).problems[0],/unavailable/);
});

test('a usable primary station is returned unchanged, with its reporting station named; no fallback fetch',async()=>{
  const f=fetcher({sunshine:ok('sunshine','Sunshine Coast Airport')});
  const r=await currentObservations('sunshine',0,{fetchStation:f});
  assert.deepEqual(f.calls,['sunshine']);
  assert.equal(r.status,'ok'); assert.equal(r.station,'sunshine'); assert.equal(r.fallback,undefined);
  assert.deepEqual(r.reporting_station,{key:'sunshine',wmo:'94569',label:'Sunshine Coast Airport'});
  assert.equal(r.latest.station_name,'Sunshine Coast Airport');
});

test('live case: stale, empty Sunshine Coast Airport falls back to Nambour, and the reporting station is named',async()=>{
  const f=fetcher({sunshine:SUNSHINE_STALE,nambour:ok('nambour','Nambour')});
  const r=await currentObservations('sunshine',0,{fetchStation:f});
  assert.deepEqual(f.calls,['sunshine','nambour']);
  assert.equal(r.status,'ok'); assert.equal(r.station,'nambour'); assert.equal(r.requested_station,'sunshine');
  assert.equal(r.latest.temperature_c,21.3); assert.equal(r.observation_age_minutes,34);
  // The installed app prints "Measured at <latest.station_name> · <time> · <age>".
  assert.equal(r.latest.station_name,'Nambour (standing in for Sunshine Coast Airport)');
  assert.deepEqual(r.reporting_station,{key:'nambour',wmo:'95572',label:'Nambour'});
  assert.equal(r.fallback.active,true); assert.equal(r.fallback.requested_wmo,'94569'); assert.equal(r.fallback.reporting_wmo,'95572');
  assert.equal(r.fallback.requested_observation_age_minutes,544);
  assert.match(r.fallback.note,/from Nambour \(BOM 95572\), because Sunshine Coast Airport \(BOM 94569\) is stale: last reading 544 min old/);
});

test('a fresh but empty primary also falls back; implausible primary values too',async()=>{
  let r=await currentObservations('sunshine',0,{fetchStation:fetcher({sunshine:ok('sunshine','Sunshine Coast Airport',{temperature_c:null,dew_point_c:null,relative_humidity_percent:null}),nambour:ok('nambour','Nambour')})});
  assert.equal(r.station,'nambour'); assert.match(r.fallback.requested_problems.join(';'),/missing temperature/);
  r=await currentObservations('sunshine',0,{fetchStation:fetcher({sunshine:ok('sunshine','Sunshine Coast Airport',{temperature_c:85}),nambour:ok('nambour','Nambour')})});
  assert.equal(r.station,'nambour');
});

test('no usable alternative: the station\'s own response is kept and never shown as current',async()=>{
  const stale={...ok('nambour','Nambour'),status:'stale_observations',observation_age_minutes:200};
  let r=await currentObservations('sunshine',0,{fetchStation:fetcher({sunshine:SUNSHINE_STALE,nambour:stale})});
  assert.equal(r.status,'stale_observations'); assert.equal(r.station,'sunshine'); assert.equal(r.latest.temperature_c,null);
  assert.equal(r.fallback.active,false); assert.equal(r.fallback.tried[0].station,'nambour'); assert.match(r.fallback.tried[0].problems[0],/stale/);
  r=await currentObservations('sunshine',0,{fetchStation:fetcher({sunshine:ok('sunshine','Sunshine Coast Airport',{temperature_c:null,relative_humidity_percent:null,dew_point_c:null})})});
  assert.equal(r.status,'missing_observations','a fresh row with no values is not reported as a current reading');
  r=await currentObservations('toowoomba',0,{fetchStation:fetcher({toowoomba:ok('toowoomba','Toowoomba',{temperature_c:null,relative_humidity_percent:null,dew_point_c:null})})});
  assert.equal(r.status,'missing_observations'); assert.equal(r.fallback,undefined,'stations without a configured alternative never borrow another');
});

test('the fetched responses are not modified (cached station data stays station-specific)',async()=>{
  const nambour=ok('nambour','Nambour'); const f=async k=>k==='nambour'?nambour:SUNSHINE_STALE;
  await currentObservations('sunshine',0,{fetchStation:f});
  assert.equal(nambour.latest.station_name,'Nambour'); assert.equal(nambour.station,'nambour'); assert.equal(nambour.fallback,undefined);
});

test('archive, verification and history read stations directly, never through the display fallback',()=>{
  for(const f of ['archive.js','verification.js','verification-summary.js','history.js','severe.js','severe-history.js','engine.js'])
    assert.doesNotMatch(readFileSync(new URL('../'+f,import.meta.url),'utf8'),/currentObservations|STATION_FALLBACKS/,f);
  const idx=readFileSync(new URL('../index.js',import.meta.url),'utf8');
  assert.match(idx,/fallback'\)==='0'\?await stationObservations\(station,0\):await currentObservations\(station,0,\{nearby:url\.searchParams\.get\('nearby'\)==='1'\}\)/);
});

test('maxAlternatives caps the stations tried in one request (the app snapshot uses 1)',async()=>{
  const stale={...ok('brisbane','Brisbane Airport'),status:'stale_observations',observation_age_minutes:300};
  const f=fetcher({brisbane:stale,brisbanecity:{status:'unavailable_not_zero'},archerfield:ok('archerfield','Archerfield')});
  const r=await currentObservations('brisbane',0,{fetchStation:f,maxAlternatives:1});
  assert.deepEqual(f.calls,['brisbane','brisbanecity']); assert.equal(r.station,'brisbane'); assert.equal(r.fallback.active,false);
});

// The installed app (v0.9.2) reads, in Screens.kt: status == "ok" for the MEASURED pill, latest.temperature_c,
// relative_humidity_percent, dew_point_c, wind_kmh, wind_direction, gust_kmh, rain_since_9am_mm, pressure_msl_hpa,
// apparent_temp_c (optDouble), latest.station_name (optString, "Measured at …"), observed_utc and
// observation_age_minutes (optInt). This mirrors those reads on a fallback response.
const optString=(o,k,fb='—')=>{const v=o?.[k];const s=v===undefined||v===null?fb:String(v);return s.trim()&&s!=='null'?s:fb;};
const optDouble=(o,k)=>{const v=Number(o?.[k]);return o?.[k]!==null&&o?.[k]!==undefined&&Number.isFinite(v)?v:null;};
test('compatibility: the installed app reads a fallback response as a measured reading from the named station',async()=>{
  const r=JSON.parse(JSON.stringify(await currentObservations('sunshine',0,{fetchStation:fetcher({sunshine:SUNSHINE_STALE,nambour:ok('nambour','Nambour')})})));
  assert.equal(r.status,'ok','MEASURED pill');
  assert.equal(optDouble(r.latest,'temperature_c'),21.3);
  for(const k of ['relative_humidity_percent','dew_point_c','wind_kmh','gust_kmh','rain_since_9am_mm','pressure_msl_hpa']) assert.notEqual(optDouble(r.latest,k),null,k);
  const line='Measured at '+optString(r.latest,'station_name','Sunshine Coast Airport BOM station (regional)')+' · '+r.observed_utc+' · '+r.observation_age_minutes+' min ago';
  assert.equal(line,'Measured at Nambour (standing in for Sunshine Coast Airport) · 2026-12-20T01:30:00Z · 34 min ago');
  assert.ok(Number.isInteger(r.observation_age_minutes));
  assert.ok(JSON.stringify(r).length<20000,'well under the app response limit');
});

// AR3: nearby stations alongside the place station (Mooloolah Valley: Sunshine Coast Airport and Nambour, 29 Dec 10 am).
test('nearby=1: the configured alternative is shown as measured beside a usable place station, with settings; off by default',async()=>{
  const sun=ok('sunshine','Sunshine Coast Airport',{temperature_c:28.4,dew_point_c:24.2});
  const nam=ok('nambour','Nambour',{temperature_c:29.7,dew_point_c:24.1});
  let f=fetcher({sunshine:sun,nambour:nam});
  const plain=await currentObservations('sunshine',0,{fetchStation:f});
  assert.equal(plain.nearby_stations,undefined,'no extra request unless asked');
  assert.deepEqual(f.calls,['sunshine']);
  f=fetcher({sunshine:sun,nambour:nam});
  const r=await currentObservations('sunshine',0,{fetchStation:f,nearby:true});
  assert.equal(r.station,'sunshine'); assert.equal(r.latest.temperature_c,28.4,'the place station is unchanged');
  assert.equal(r.nearby_stations.length,1);
  const n=r.nearby_stations[0];
  assert.equal(n.station,'nambour'); assert.equal(n.station_setting,'hinterland'); assert.equal(n.latest.temperature_c,29.7); assert.equal(n.latest.dew_point_c,24.1);
  assert.deepEqual(n.station_location,{latitude:-26.64,longitude:152.94});
  assert.match(r.nearby_note,/never averaged/);
  // When Nambour is standing in for the airport, it is not listed again as a nearby station.
  f=fetcher({sunshine:SUNSHINE_STALE,nambour:nam});
  const fb=await currentObservations('sunshine',0,{fetchStation:f,nearby:true});
  assert.equal(fb.station,'nambour'); assert.deepEqual(fb.nearby_stations,[]);
});
