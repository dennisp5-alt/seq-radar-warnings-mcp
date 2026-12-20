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

test('Nambour is the configured fallback for Sunshine Coast Airport only',()=>{
  assert.deepEqual([...STATION_FALLBACKS.sunshine.use],['nambour']);
  assert.deepEqual(Object.keys(STATION_FALLBACKS),['sunshine']);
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
  assert.match(idx,/fallback'\)==='0'\?await stationObservations\(station,0\):await currentObservations\(station,0\)/);
});
