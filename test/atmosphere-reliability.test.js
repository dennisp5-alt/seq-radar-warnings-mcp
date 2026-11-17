// Atmosphere reliability (17 Nov 2026): the shared Open-Meteo slow mark, last good copy, freshness limit,
// partial models, failure holds and rate-limited manual refresh. Uses the real 16 Nov response.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { atmosphereFields, resetAtmosphereState, ATMOS_MAX_AGE_MS, FAIL_HOLD_MS, REFRESH_MIN_MS } from '../atmosphere.js';
import { resetSlowHosts, markSlow, hostSlow, SLOW_HOLD_MS, resilientJson } from '../resilience.js';

const REAL=JSON.parse(readFileSync(new URL('./fixtures/atmos/combined-16-nov-2026.json',import.meta.url)));
const NOW=Date.parse('2026-11-16T03:00:00Z');
const MIN=60000;
// mode: 'ok' | 'timeout' | 'http503' | {drop:model}
function install(state){
 const calls={forecast:0};
 globalThis.fetch=async(input)=>{
  const url=new URL(String(input));
  if(url.pathname.endsWith('/static/meta.json'))return new Response(JSON.stringify({last_run_initialisation_time:NOW/1000-3*3600,last_run_availability_time:NOW/1000-3600}));
  if(url.hostname==='api.open-meteo.com'){
   calls.forecast++;
   const m=state.mode;
   if(m==='timeout')return Promise.reject(new DOMException('The operation was aborted due to timeout','TimeoutError'));
   if(m==='http503')return new Response('busy',{status:503});
   const b=structuredClone(REAL);
   if(m?.drop)for(const k of Object.keys(b.hourly))if(k.endsWith('_'+m.drop))b.hourly[k]=b.hourly[k].map(()=>null);
   return new Response(JSON.stringify(b));
  }
  return new Response('x',{status:404});
 };
 return calls;
}
function edgeCache(){const s=new Map();return {store:s,async match(r){const v=s.get(r.url);return v?new Response(v):undefined;},async put(r,res){s.set(r.url,await res.text());}};}
const reset=()=>{resetSlowHosts();resetAtmosphereState();};
const opts=(nowMs,cache,extra={})=>({area:'toowoomba',nowMs,useCache:true,cache,...extra});

test('healthy response is live and becomes the last good copy',async()=>{
 reset();const st={mode:'ok'},calls=install(st),cache=edgeCache();
 const a=await atmosphereFields(opts(NOW,cache));
 assert.equal(a.status,'ok');assert.equal(a.retrieval.mode,'live');assert.equal(calls.forecast,1);
 assert.equal(cache.store.size,1,'kept in the edge cache');
});

test('screenshot case: another request marked Open-Meteo slow; Atmosphere now shows its last good copy instead of "unavailable"',async()=>{
 reset();const st={mode:'ok'},calls=install(st),cache=edgeCache();
 await atmosphereFields(opts(NOW,cache));                                  // good at 1:00 pm
 markSlow('https://api.open-meteo.com/v1/forecast');                       // e.g. the severe or glance request timed out
 const later=NOW+12*MIN;                                                   // next 10-minute bucket: memo no longer applies
 const a=await atmosphereFields(opts(later,cache));
 assert.equal(calls.forecast,1,'no request while the host is marked slow');
 assert.equal(a.status,'ok');assert.equal(a.retrieval.mode,'last_good');assert.equal(a.retrieval.age_minutes,12);
 assert.match(a.retrieval.reason,/recently slow/);
 assert.equal(a.hourly.length,48);assert.equal(a.hourly[0].valid_aest,'2026-11-16T13:00','hours re-based on now');
 assert.ok(a.models.every(m=>m.from_cache===true));
});

test('initial timeout with nothing cached: unavailable with the reason; a repeat inside the window is not sent',async()=>{
 reset();const st={mode:'timeout'},calls=install(st),cache=edgeCache();
 const a=await atmosphereFields(opts(NOW,cache));
 assert.equal(a.status,'unavailable');assert.equal(a.retrieval.mode,'none');assert.match(a.errors[0],/timeout/i);
 const b=await atmosphereFields(opts(NOW+MIN,cache));
 assert.equal(calls.forecast,1);assert.match(b.errors[0],/recently slow/);
 assert.ok(hostSlow('https://api.open-meteo.com/x'));
});

test('recovery after the slow window expires is automatic',async()=>{
 reset();const st={mode:'timeout'},calls=install(st),cache=edgeCache();
 await atmosphereFields(opts(NOW,cache));
 assert.ok(!hostSlow('https://api.open-meteo.com/x',Date.now()+SLOW_HOLD_MS+1),'mark expires after 5 minutes');
 resetSlowHosts();st.mode='ok';                                            // window over, upstream healthy again
 const a=await atmosphereFields(opts(NOW+6*MIN,cache));
 assert.equal(a.status,'ok');assert.equal(a.retrieval.mode,'live');assert.equal(calls.forecast,2);
});

test('a last good copy older than 3 hours is not shown',async()=>{
 reset();const st={mode:'ok'},calls=install(st),cache=edgeCache();
 await atmosphereFields(opts(NOW,cache));
 st.mode='timeout';
 const a=await atmosphereFields(opts(NOW+ATMOS_MAX_AGE_MS+MIN,cache));
 assert.equal(a.status,'unavailable');assert.equal(a.retrieval.mode,'none');assert.match(a.retrieval.note,/older than 3 hours/);
 assert.equal(a.hourly.every(h=>Object.keys(h.models).length===0),true,'nothing shown, nothing turned into zero');
});

test('last good copy survives a new Worker isolate (edge cache)',async()=>{
 reset();const st={mode:'ok'},calls=install(st),cache=edgeCache();
 await atmosphereFields(opts(NOW,cache));
 resetAtmosphereState();markSlow('https://api.open-meteo.com/v1/forecast');
 const a=await atmosphereFields(opts(NOW+20*MIN,cache));
 assert.equal(a.retrieval.mode,'last_good');assert.equal(a.status,'ok');
});

test('partial response: a missing model is filled from the last good copy and marked',async()=>{
 reset();const st={mode:'ok'},calls=install(st),cache=edgeCache();
 await atmosphereFields(opts(NOW,cache));
 st.mode={drop:'dwd_icon_global'};
 const a=await atmosphereFields(opts(NOW+15*MIN,cache));
 assert.equal(a.retrieval.mode,'live');
 const icon=a.models.find(m=>m.label==='ICON');
 assert.equal(icon.status,'ok');assert.equal(icon.from_cache,true);
 assert.equal(a.models.find(m=>m.label==='ECMWF').from_cache,false);
 // With no last good copy, the missing model is simply unavailable.
 reset();install({mode:{drop:'dwd_icon_global'}});
 const b=await atmosphereFields(opts(NOW,edgeCache()));
 assert.equal(b.status,'partial');assert.equal(b.models.find(m=>m.label==='ICON').status,'unavailable');
});

test('complete failure (HTTP 503): unavailable, and not retried for a minute on each app refresh',async()=>{
 reset();const st={mode:'http503'},calls=install(st),cache=edgeCache();
 const a=await atmosphereFields(opts(NOW,cache));
 assert.equal(a.status,'unavailable');assert.match(a.errors[0],/503/);
 for(let i=1;i<=5;i++)await atmosphereFields(opts(NOW+i*10000,cache));
 assert.equal(calls.forecast,1,'one request (Atmosphere has no built-in retry); none during the hold');
 st.mode='ok';
 const b=await atmosphereFields(opts(NOW+FAIL_HOLD_MS+1000,cache));
 assert.equal(b.status,'ok');assert.equal(b.retrieval.mode,'live');
});

test('many app refreshes and manual refreshes do not hammer the upstream',async()=>{
 reset();const st={mode:'ok'},calls=install(st),cache=edgeCache();
 for(let i=0;i<10;i++)await atmosphereFields(opts(NOW+i*20000,cache));
 assert.equal(calls.forecast,1,'normal refreshes reuse the 10-minute copy');
 const r1=await atmosphereFields(opts(NOW+REFRESH_MIN_MS+1,cache,{refresh:true}));
 assert.equal(r1.refresh.accepted,true);assert.equal(calls.forecast,2);
 const r2=await atmosphereFields(opts(NOW+REFRESH_MIN_MS+5000,cache,{refresh:true}));
 assert.equal(r2.refresh.accepted,false);assert.ok(r2.refresh.retry_after_s>0&&r2.refresh.retry_after_s<=60);
 assert.equal(calls.forecast,2,'refresh inside a minute is refused');
 markSlow('https://api.open-meteo.com/v1/forecast');
 const r3=await atmosphereFields(opts(NOW+3*REFRESH_MIN_MS,cache,{refresh:true}));
 assert.equal(calls.forecast,2,'manual refresh still respects the slow mark');assert.equal(r3.retrieval.mode,'last_good');
});

test('the circuit breaker itself is unchanged: opted-in requests skip a slow host for 5 minutes',async()=>{
 reset();
 assert.equal(SLOW_HOLD_MS,5*MIN);
 markSlow('https://api.open-meteo.com/v1/forecast');
 await assert.rejects(resilientJson('https://api.open-meteo.com/v1/forecast?x=1',{skipIfSlow:true}),/recently slow/);
 reset();
});
