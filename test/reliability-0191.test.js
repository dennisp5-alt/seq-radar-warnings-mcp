// 0.19.1 reliability and diagnostics: per-request slow flags, failure kinds, short feed reuse, degraded
// glance reuse, diagnostics labels and radar age, engine first-attempt metadata, the forecast_incomplete
// label, and regression tests that document (without changing) three severe-assessment behaviours.
// No network: every upstream is mocked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { NOW, installFetch } from './fixtures-16-17-nov.js';
import { resetSlowHosts, hostSlow, markSlow, resilientJson, failureKind, reuseFor, resetReuse } from '../resilience.js';
import { forecastGlance, DEGRADED_REUSE_MS } from '../glance.js';
import { collectErrors, upstreamSummary, appDiagnostics } from '../appview.js';
import { scoreDay } from '../engine-score.js';
import { runsFor, observations, FINAL, ds, H } from './stage3-world.js';
import { combineModels, ingredients, hazards } from '../severe-core.js';

const FOUR={ecmwf_ifs025:{},ncep_gfs_seamless:{cape:0.8},dwd_icon_global:{cape:1.2},ukmo_global_deterministic_10km:{cape:1.1}};
const realNow=Date.now;
const at=(ms,fn)=>async()=>{Date.now=()=>ms;try{await fn();}finally{Date.now=realNow;}};
const timeout=()=>Promise.reject(new DOMException('The operation was aborted due to timeout','TimeoutError'));

// ---------- A. Slow flags are per request type, not per host ----------
test('a severe-model timeout does not make the glance combined request skip Open-Meteo',async()=>{
 resetSlowHosts();
 let calls=0;
 globalThis.fetch=async(input)=>{calls++;if(String(input).includes('severe'))return timeout();return new Response('{"ok":1}',{status:200});};
 await assert.rejects(resilientJson('https://api.open-meteo.com/v1/forecast?severe=1',{retries:0,skipIfSlow:true,markSlowOnTimeout:true,slowKey:'severe:ecmwf_ifs025'}),/timeout/i);
 assert.equal(hostSlow('https://api.open-meteo.com/x',Date.now(),'severe:ecmwf_ifs025'),true,'the timed-out request type is held back');
 assert.equal(hostSlow('https://api.open-meteo.com/x',Date.now(),'glance-combined'),false,'other request types are not');
 const ok=await resilientJson('https://api.open-meteo.com/v1/forecast?glance=1',{retries:0,skipIfSlow:true,markSlowOnTimeout:true,slowKey:'glance-combined'});
 assert.deepEqual(ok.data,{ok:1});assert.equal(calls,2,'the glance request went upstream');
 // The same request type is skipped without waiting, and says why.
 const e=await resilientJson('https://api.open-meteo.com/v1/forecast?severe=2',{retries:0,skipIfSlow:true,slowKey:'severe:ecmwf_ifs025'}).catch(x=>x);
 assert.equal(e.kind,'skipped_after_recent_timeout');assert.equal(calls,2,'no upstream call for the skipped request');
 resetSlowHosts();
});

test('the slow flag still holds for the same request type, and expires',()=>{
 resetSlowHosts();
 markSlow('https://api.open-meteo.com/a',1000,'glance:ecmwf_ifs025');
 assert.equal(hostSlow('https://api.open-meteo.com/b',1000+60000,'glance:ecmwf_ifs025'),true);
 assert.equal(hostSlow('https://api.open-meteo.com/b',1000+60000,'glance:ncep_gfs_seamless'),false);
 assert.equal(hostSlow('https://api.open-meteo.com/b',1000+6*60000,'glance:ecmwf_ifs025'),false,'held for five minutes only');
 resetSlowHosts();
});

test('failure kinds: 429, timeout, 5xx, other HTTP, skipped, oversize, bad JSON',()=>{
 assert.equal(failureKind(new Error('Weather upstream HTTP 429')),'rate_limited_429');
 assert.equal(failureKind('The operation was aborted due to timeout'),'timeout');
 assert.equal(failureKind('Weather upstream HTTP 503'),'server_error_5xx');
 assert.equal(failureKind('Weather upstream HTTP 400'),'http_error');
 assert.equal(failureKind('Weather upstream skipped: recently slow (api.open-meteo.com timed out in the last 5 min)'),'skipped_after_recent_timeout');
 assert.equal(failureKind('Response exceeds safety limit'),'response_too_large');
 assert.equal(failureKind('Unexpected token < in JSON'),'bad_response');
 assert.equal(failureKind(''),null);assert.equal(failureKind(null),null);
});

test('resilientJson errors carry the failure kind and elapsed time',async()=>{
 resetSlowHosts();
 globalThis.fetch=async()=>new Response('busy',{status:429});
 const e=await resilientJson('https://api.open-meteo.com/v1/forecast?r=1',{retries:0}).catch(x=>x);
 assert.equal(e.kind,'rate_limited_429');assert.ok(Number.isFinite(e.elapsed_ms));
});

// ---------- A. Short reuse within one isolate ----------
test('feed reuse: one upstream read serves repeat calls for a minute; failures are not kept',async()=>{
 resetReuse();
 let n=0;const fn=async()=>{n++;return {status:'ok',n};};
 const a=await reuseFor('k',60000,fn,1000),b=await reuseFor('k',60000,fn,30000),c=await reuseFor('k',60000,fn,62000);
 assert.equal(a.n,1);assert.equal(b.n,1,'reused within the minute');assert.equal(c.n,2,'fetched again after it');
 let m=0;const bad=async()=>{m++;return {status:'unavailable'};};
 await reuseFor('bad',60000,bad,1000);await new Promise(r=>setImmediate(r));await reuseFor('bad',60000,bad,2000);
 assert.equal(m,2,'an unavailable result is not reused');
 let t=0;const thrower=async()=>{t++;throw new Error('x');};
 await reuseFor('t',60000,thrower,1000).catch(()=>{});await new Promise(r=>setImmediate(r));await reuseFor('t',60000,thrower,2000).catch(()=>{});
 assert.equal(t,2,'a rejected read is not reused');
 resetReuse();
});

test('glance: a complete result is reused for its 10-minute window, a degraded one only briefly',async()=>{
 const t0=NOW-7*60000; // 07:51, early in a 10-minute key so all three calls share it
 let combined=0;
 const count=()=>{const inner=globalThis.fetch;globalThis.fetch=async(i)=>{const u=new URL(String(i));if(u.hostname==='api.open-meteo.com'&&u.searchParams.get('models')?.includes(','))combined++;return inner(i);};};
 installFetch({models:{ecmwf_ifs025:{}}});count();
 const a=await forecastGlance({area:'toowoomba',nowMs:t0});
 assert.notEqual(a.status,'ok','degraded: three models missing');
 await forecastGlance({area:'toowoomba',nowMs:t0+60000});
 assert.equal(combined,1,'degraded result reused within '+DEGRADED_REUSE_MS/60000+' min');
 installFetch({models:FOUR});count();combined=0;
 const c=await forecastGlance({area:'toowoomba',nowMs:t0+3*60000});
 assert.equal(combined,1,'degraded result not reused after the short window: fetched again');
 assert.equal(c.models.length,4);
 await forecastGlance({area:'toowoomba',nowMs:t0+8*60000});
 assert.equal(combined,1,'the complete result is reused for the rest of its window');
});

// ---------- B. Diagnostics ----------
test('D1: "feed_retrieved" warnings are not an error; partial and unavailable feeds stay visible',()=>{
 assert.deepEqual(collectErrors({warnings:{status:'feed_retrieved'},radar:{status:'ok'}}),[]);
 const p=collectErrors({warnings:{status:'partial_feed_failure',error:'IDZ00056 HTTP 503'}});
 assert.equal(p.length,1);assert.equal(p[0].level,'partial');
 const u=collectErrors({radar:{status:'unavailable',error:'The operation was aborted due to timeout'},glance:{status:'ok',errors:['ECMWF: Weather upstream HTTP 429']}});
 assert.equal(u.find(x=>x.source==='radar').level,'error');assert.equal(u.find(x=>x.source==='radar').kind,'timeout');
 assert.equal(u.find(x=>x.source==='glance').kind,'rate_limited_429');
 const s=upstreamSummary({glance:{models:[{label:'GFS',fallback_reason:'timeout'}]},severe:{models:[{model:'ukmo_global_deterministic_10km',status:'unavailable',reason:'Deterministic: Weather upstream HTTP 429; fallback: none'},{model:'ecmwf_ifs025',status:'ok',source_kind:'ensemble_control_fallback',reason:'skipped: recently slow'}]}},u);
 assert.equal(s.by_kind.timeout,2);assert.equal(s.by_kind.rate_limited_429,2);assert.equal(s.by_kind.skipped_after_recent_timeout,1);
 assert.deepEqual(s.by_source['severe:ecmwf_ifs025'],['skipped_after_recent_timeout']);
});

test('D2: diagnostics report radar age when the frame list is available',at(NOW,async()=>{
 installFetch({models:FOUR});
 const inner=globalThis.fetch;const t=Math.floor(NOW/1000)-6*60;
 globalThis.fetch=async(i)=>/rainviewer/.test(String(i))?new Response(JSON.stringify({host:'https://tilecache.rainviewer.com',radar:{past:[{time:t-600,path:'/v2/radar/a'},{time:t,path:'/v2/radar/b'}]}}),{status:200}):inner(i);
 const d=await appDiagnostics({area:'toowoomba'});
 assert.equal(d.freshness.radar_checked,true);assert.equal(d.freshness.radar_newest_frame_age_minutes,6);
 assert.ok(!d.errors.some(e=>e.source==='warnings'&&e.status==='feed_retrieved'),'feed_retrieved never listed');
 assert.ok(d.upstream&&typeof d.upstream.by_kind==='object');
}));

// ---------- Section 6. forecast_incomplete ----------
test('hourly band with too few forecast hours is "forecast_incomplete", not "observation_unavailable"',()=>{
 const day='2026-12-03';
 const runs=runsFor('toowoomba',day).filter(r=>!String(r.issue_slot_aest||r.run?.issue_slot_aest||'').endsWith(day+'T06:00'));
 assert.equal(runs.length,3,'the 06:00 run of the day is missing');
 const r=scoreDay({area:'toowoomba',day,runs,obsRows:observations(day,day),station:{id:'toowoomba'},nowMs:FINAL(day)});
 const b=r.records.find(x=>x.variable==='hourly_temp'&&x.lead==='h01_12');
 assert.equal(b.status,'forecast_incomplete');assert.ok(b.observed.forecast_hours<18);
 // Missing readings with full forecast coverage are still "observation_unavailable".
 const gap=observations(day,day,{skip:t=>t>ds(day)+4*H&&t<ds(day)+16*H});
 const g=scoreDay({area:'toowoomba',day,runs:runsFor('toowoomba',day),obsRows:gap,station:{id:'toowoomba'},nowMs:FINAL(day)});
 const gb=g.records.find(x=>x.variable==='hourly_temp'&&x.lead==='h01_12');
 assert.equal(gb.status,'observation_unavailable');assert.ok(gb.observed.forecast_hours>=18);
});

// ---------- Section 7. Severe behaviour documented, not changed ----------
test('S2 (documented): one reporting model gives its own class; two or more give the second highest',()=>{
 assert.equal(combineModels([3,null,null,null]),3,'a single model is used alone (current design)');
 assert.equal(combineModels([3,1,null,null]),1);
 assert.equal(combineModels([3,2,1,0]),2);
 assert.equal(combineModels([null,null]),null);
});

test('S3 (documented): an unknown CIN is not treated as a cap',()=>{
 const row={cape_jkg:2000,lifted_index_c:-5,cin_jkg:null,dew_point_c:18,vv700_ms:null,shear_0_6km_kmh:50};
 const i=ingredients(row,true);
 assert.equal(i.capped,false);assert.equal(i.cin_known,false);
 assert.equal(ingredients({...row,cin_jkg:-300},true).capped,true,'a strong cap of either sign is recognised');
});

test('S4 (documented): damaging-wind environment can come from mid-level wind or a dry sub-cloud layer without shear',()=>{
 const base={instability:3,lift:true,capped:false,dry:false,shear:null,lapse:null,fzl_low:null,mid_wind:null,dry_subcloud:null,pw:null,slow:false};
 assert.equal(hazards(base).wind,null,'nothing known about the wind environment: unknown, not zero');
 assert.equal(hazards({...base,mid_wind:2}).wind,2);
 assert.equal(hazards({...base,dry_subcloud:true}).wind,2);
 assert.equal(hazards({...base,shear:1,mid_wind:0,dry_subcloud:false}).wind,1);
 assert.equal(hazards({...base,shear:null}).organised,null);
});
