// Field-level rainfall fallback (owner request 21 Dec 2026): a station with valid readings but no rain since 9 am.
import test from 'node:test';
import assert from 'node:assert/strict';
import { currentObservations, rainPeriodStart, alternativeRainCheck } from '../observations.js';

const NOW=Date.parse('2026-12-21T08:10:00Z');                         // 6:10 pm AEST
const ago=(m,base=NOW)=>new Date(base-m*60e3).toISOString();
const row=(label,timeUtc,over={})=>({time_utc:timeUtc,station_name:label,temperature_c:23.2,dew_point_c:20.5,relative_humidity_percent:85,
  wind_kmh:9,gust_kmh:15,rain_since_9am_mm:null,pressure_msl_hpa:1012.1,wind_direction:'E',...over});
const resp=(key,label,minsOld,over={},base=NOW)=>({status:minsOld>90?'stale_observations':'ok',station:key,station_label:label,
  observed_utc:ago(minsOld,base),observation_age_minutes:minsOld,latest:row(label,ago(minsOld,base),over),history:[],
  data_type:'BOM automatic weather station readings (not a numerical model)'});
// 21 Dec live case: Sunshine Coast Airport valid but no rain; Nambour 8.4 mm.
const SCA=(over={},m=11,base)=>resp('sunshine','Sunshine Coast Airport',m,over,base);
const NAM=(over={rain_since_9am_mm:8.4},m=40,base)=>resp('nambour','Nambour',m,{temperature_c:22.8,relative_humidity_percent:93,...over},base);
const fetcher=map=>{const calls=[];const f=async k=>{calls.push(k);return k in map?structuredClone(map[k]):{status:'unavailable_not_zero',station:k};};f.calls=calls;return f;};
const run=(key,map,opts={})=>{const f=fetcher(map);return currentObservations(key,0,{fetchStation:f,nowMs:NOW,...opts}).then(r=>({r,calls:f.calls}));};

test('primary fully operational: its own rain, no extra request, no fallback block',async()=>{
  const {r,calls}=await run('sunshine',{sunshine:SCA({rain_since_9am_mm:3.2}),nambour:NAM()});
  assert.deepEqual(calls,['sunshine']); assert.equal(r.latest.rain_since_9am_mm,3.2); assert.equal(r.field_fallbacks,undefined);
});

test('genuine zero rain is a measurement: kept, never replaced',async()=>{
  const {r,calls}=await run('sunshine',{sunshine:SCA({rain_since_9am_mm:0}),nambour:NAM()});
  assert.deepEqual(calls,['sunshine']); assert.equal(r.latest.rain_since_9am_mm,0); assert.equal(r.field_fallbacks,undefined);
});

test('primary rain missing, Nambour has it: primary values kept, Nambour rain offered separately with full attribution',async()=>{
  const {r,calls}=await run('sunshine',{sunshine:SCA(),nambour:NAM()});
  assert.deepEqual(calls,['sunshine','nambour']);
  assert.equal(r.station,'sunshine'); assert.equal(r.latest.temperature_c,23.2); assert.equal(r.latest.relative_humidity_percent,85);
  assert.equal(r.latest.station_name,'Sunshine Coast Airport'); assert.equal(r.observed_utc,ago(11));
  assert.equal(r.latest.rain_since_9am_mm,null,'the primary rain value stays missing, never filled');
  const f=r.field_fallbacks.rain_since_9am_mm;
  assert.equal(f.status,'alternative_station'); assert.equal(f.value_mm,8.4);
  assert.equal(f.station,'nambour'); assert.equal(f.station_label,'Nambour'); assert.equal(f.wmo,'95572');
  assert.equal(f.observed_utc,ago(40)); assert.equal(f.observation_age_minutes,40);
  assert.match(f.source,/^BOM automatic weather station Nambour \(95572\), measured$/);
  assert.equal(f.period_start_aest,'2026-12-21 09:00'); assert.equal(f.period_label,'Rain since 9 am');
  assert.equal(f.display,'Rain since 9 am: 8.4 mm · Measured at Nambour · 5:30 pm AEST');
  assert.match(f.note,/Measured at Nambour, not at Sunshine Coast Airport or the place itself\. Not combined with any other station, and not a forecast\./);
  assert.match(f.reason,/Sunshine Coast Airport \(94569\) reports no rain since 9 am/);
});

test('alternative rain missing, or stale: rain stays unavailable',async()=>{
  let {r}=await run('sunshine',{sunshine:SCA(),nambour:NAM({rain_since_9am_mm:null})});
  let f=r.field_fallbacks.rain_since_9am_mm; assert.equal(f.status,'unavailable'); assert.equal(f.value_mm,null);
  assert.match(f.tried[0].problems.join(';'),/rain since 9 am missing/); assert.equal(f.display,'Rain since 9 am: unavailable');
  ({r}=await run('sunshine',{sunshine:SCA(),nambour:NAM(undefined,150)}));
  f=r.field_fallbacks.rain_since_9am_mm; assert.equal(f.status,'unavailable'); assert.match(f.tried[0].problems.join(';'),/stale: last reading 150 min old/);
  ({r}=await run('sunshine',{sunshine:SCA()}));                      // Nambour feed down
  assert.equal(r.field_fallbacks.rain_since_9am_mm.status,'unavailable'); assert.equal(r.latest.rain_since_9am_mm,null);
});

test('both stations unavailable: no reading is shown as current, no rain invented',async()=>{
  const {r}=await run('sunshine',{sunshine:SCA({},300),nambour:NAM(undefined,300)});
  assert.equal(r.status,'stale_observations'); assert.equal(r.fallback.active,false); assert.equal(r.field_fallbacks,undefined);
  assert.equal(r.latest.rain_since_9am_mm,null);
});

test('primary rain recovers: its own value is used again at once',async()=>{
  const map={sunshine:SCA(),nambour:NAM()};
  let {r}=await run('sunshine',map); assert.equal(r.field_fallbacks.rain_since_9am_mm.status,'alternative_station');
  map.sunshine=SCA({rain_since_9am_mm:7.6});
  ({r}=await run('sunshine',map)); assert.equal(r.latest.rain_since_9am_mm,7.6); assert.equal(r.field_fallbacks,undefined);
});

test('9 am reset: a 9:00 reading closes the old period; readings must share the current period',()=>{
  const aest=s=>Date.parse(s+'+10:00');
  assert.equal(rainPeriodStart(aest('2026-12-21T08:59:00')),'2026-12-20');
  assert.equal(rainPeriodStart(aest('2026-12-21T09:00:00')),'2026-12-20');
  assert.equal(rainPeriodStart(aest('2026-12-21T09:01:00')),'2026-12-21');
  assert.equal(rainPeriodStart(aest('2026-12-21T23:59:00')),'2026-12-21');
  assert.equal(rainPeriodStart(aest('2026-12-22T00:30:00')),'2026-12-21');
  const r=(t,v=12.4)=>({status:'ok',observed_utc:new Date(t).toISOString(),latest:{time_utc:new Date(t).toISOString(),rain_since_9am_mm:v}});
  // 9:10 am: Nambour's last reading is 9:00, still yesterday's total. Rejected.
  let c=alternativeRainCheck(r(aest('2026-12-21T09:00:00')),aest('2026-12-21T09:10:00'));
  assert.equal(c.usable,false); assert.match(c.problems.join(';'),/previous 9 am rain period/);
  // 9:40 am with a 9:30 reading: accepted.
  assert.equal(alternativeRainCheck(r(aest('2026-12-21T09:30:00'),0.2),aest('2026-12-21T09:40:00')).usable,true);
  // The main station's reading from before 9 am and Nambour's from after: different periods. Rejected.
  c=alternativeRainCheck(r(aest('2026-12-21T09:30:00')),aest('2026-12-21T09:40:00'),new Date(aest('2026-12-21T08:55:00')).toISOString());
  assert.match(c.problems.join(';'),/different 9 am rain period from the main station reading/);
});

test('before 9 am the label is "since 9 am yesterday", as the app labels its own rain',async()=>{
  const base=Date.parse('2026-12-21T22:20:00Z');                     // 8:20 am AEST 22 Dec
  const f=fetcher({sunshine:SCA({},10,base),nambour:NAM({rain_since_9am_mm:15.2},20,base)});
  const r=await currentObservations('sunshine',0,{fetchStation:f,nowMs:base});
  const x=r.field_fallbacks.rain_since_9am_mm;
  assert.equal(x.period_label,'Rain since 9 am yesterday'); assert.equal(x.period_start_aest,'2026-12-21 09:00');
  assert.equal(x.display,'Rain since 9 am yesterday: 15.2 mm · Measured at Nambour · 8:00 am AEST');
});

test('implausible alternative rain is rejected; future-dated readings too',()=>{
  const now=NOW,r=(v,t=ago(30))=>({status:'ok',observed_utc:t,latest:{time_utc:t,rain_since_9am_mm:v}});
  assert.match(alternativeRainCheck(r(-1),now).problems.join(';'),/implausible/);
  assert.match(alternativeRainCheck(r(5,new Date(now+20*60e3).toISOString()),now).problems.join(';'),/future/);
});

test('every supported region: only configured alternatives are asked; others stay unavailable without extra requests',async()=>{
  for(const [key,label,alts] of [['toowoomba','Toowoomba',[]],['warwick','Warwick',[]],['kingaroy','Kingaroy',[]],['brisbane','Brisbane Airport',['brisbanecity','archerfield']],['sunshine','Sunshine Coast Airport',['nambour']]]){
    const {r,calls}=await run(key,{[key]:resp(key,label,10)});
    assert.deepEqual(calls,[key,...alts],key);
    assert.equal(r.latest.rain_since_9am_mm,null,key); assert.equal(r.field_fallbacks.rain_since_9am_mm.status,'unavailable',key);
    assert.match(r.field_fallbacks.rain_since_9am_mm.reason,alts.length?/no alternative station passed the checks/:/no alternative station is configured/,key);
  }
  // Brisbane: city rain missing, Archerfield measured.
  const {r}=await run('brisbane',{brisbane:resp('brisbane','Brisbane Airport',10),brisbanecity:resp('brisbanecity','Brisbane',20),archerfield:resp('archerfield','Archerfield',15,{rain_since_9am_mm:2.6})});
  assert.equal(r.field_fallbacks.rain_since_9am_mm.station,'archerfield'); assert.equal(r.field_fallbacks.rain_since_9am_mm.wmo,'94575');
});

test('no mixing and no mutation: the fetched station responses are left untouched',async()=>{
  const sca=SCA(),nam=NAM();const f=async k=>k==='sunshine'?sca:nam;
  const r=await currentObservations('sunshine',0,{fetchStation:f,nowMs:NOW});
  assert.equal(sca.latest.rain_since_9am_mm,null); assert.equal(sca.field_fallbacks,undefined); assert.equal(nam.latest.station_name,'Nambour');
  assert.equal(r.latest.rain_since_9am_mm,null);
});

// Installed app (v0.9.2), Screens.kt: the rain tile reads latest.rain_since_9am_mm and the only attribution is
// "Measured at <latest.station_name> · <observed_utc> · <age>". Another station's rain cannot be attributed there,
// so the app keeps showing "—" for rain, with every other value and the station line exactly as before.
test('installed app compatibility: rain shows as unavailable, never as an unattributed Nambour value',async()=>{
  const {r}=await run('sunshine',{sunshine:SCA(),nambour:NAM()});
  const j=JSON.parse(JSON.stringify(r));
  assert.equal(j.status,'ok'); assert.equal(j.latest.rain_since_9am_mm,null); assert.equal(j.latest.station_name,'Sunshine Coast Airport');
  assert.equal(j.latest.temperature_c,23.2); assert.ok(JSON.stringify(j).length<20000);
});

test('technical briefing text: primary rain shown as missing, the alternative on its own attributed line',async()=>{
  const { observationLines }=await import('../technical-briefing.js');
  let {r}=await run('sunshine',{sunshine:SCA(),nambour:NAM()});
  const o=x=>({station:x.station_label,age_minutes:x.observation_age_minutes,latest:x.latest,field_fallbacks:x.field_fallbacks});
  let L=observationLines(o(r));
  assert.match(L[0],/^• Sunshine Coast Airport \(11 min old\): 23\.2°C, .*rain since 9 am —$/);
  assert.equal(L[1],'• Rain since 9 am: 8.4 mm · Measured at Nambour · 5:30 pm AEST (40 min old; Sunshine Coast Airport rain missing).');
  ({r}=await run('sunshine',{sunshine:SCA()}));
  L=observationLines(o(r)); assert.equal(L[1],'• Sunshine Coast Airport: rain since 9 am unavailable; no suitable alternative station.');
  ({r}=await run('sunshine',{sunshine:SCA({rain_since_9am_mm:0})}));
  L=observationLines(o(r)); assert.equal(L.length,1); assert.match(L[0],/rain since 9 am 0 mm$/);
});
