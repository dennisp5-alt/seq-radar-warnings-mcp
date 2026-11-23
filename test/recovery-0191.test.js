// 0.19.1 final review: timeout recovery across the five-minute hold, isolation between request types,
// fallback labelling, upstream call counts during an outage, and short reuse of the warning feeds
// (only fully successful reads are kept). No network: every upstream is mocked; the clock is mocked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { NOW, hourlyFor } from './fixtures-16-17-nov.js';
import { resetSlowHosts, resetReuse, SLOW_HOLD_MS, REUSABLE_STATUSES, reuseFor } from '../resilience.js';
import { forecastGlance, DEGRADED_REUSE_MS } from '../glance.js';
import { severeAssessment } from '../severe.js';
import { queenslandWarnings, QLD_CAP, BOM_RSS } from '../feeds.js';

const realNow=Date.now;
const timeout=()=>Promise.reject(new DOMException('The operation was aborted due to timeout','TimeoutError'));
const send=(b,status=200)=>new Response(typeof b==='string'?b:JSON.stringify(b),{status});
// Request types as the app sends them: glance combined (several models), glance per model (one model, one
// point), severe (one model, several points).
const kind=u=>u.searchParams.get('models')?.includes(',')?'combined':u.searchParams.get('latitude')?.includes(',')?'severe':'glance-model';

// fail(kind, url) -> 'timeout' | 429 | 503 | null (healthy)
function install(fail=()=>null,{ensembleDown=[]}={}){
 const calls={combined:0,severe:0,'glance-model':0,ensemble:0};
 globalThis.fetch=async(input)=>{
  const url=new URL(String(input));
  if(url.pathname.endsWith('/static/meta.json'))return send({last_run_initialisation_time:NOW/1000-6*3600,last_run_availability_time:NOW/1000-3*3600});
  if(url.hostname==='api.open-meteo.com'){
   const k=kind(url);calls[k]++;
   const f=fail(k,url);
   if(f==='timeout')return timeout();
   if(typeof f==='number')return send('busy',f);
   const names=url.searchParams.get('models').split(','),fields=url.searchParams.get('hourly').split(',');
   if(names.length>1){const h={time:hourlyFor(['temperature_2m'],{}).time};
    for(const m of names){const one=hourlyFor(fields,{});for(const fl of fields)h[fl+'_'+m]=one[fl];}
    return send({hourly:h});}
   const n=url.searchParams.get('latitude').split(',').length;
   const loc=()=>({latitude:-27.5,longitude:151.9,elevation:600,hourly:hourlyFor(fields,{})});
   return send(n>1?Array.from({length:n},loc):loc());
  }
  if(url.hostname==='ensemble-api.open-meteo.com'){
   calls.ensemble++;
   if(ensembleDown.includes(url.searchParams.get('models')))return send('down',503);
   const fields=url.searchParams.get('hourly').split(','),h=hourlyFor(fields,{});
   for(const f of fields)h[f+'_member01']=h[f];
   const n=url.searchParams.get('latitude').split(',').length;
   const loc=()=>({latitude:-27.5,longitude:151.9,elevation:600,hourly:h});
   return send(n>1?Array.from({length:n},loc):loc());
  }
  return send('unavailable',404);
 };
 return calls;
}
// Runs fn with Date.now() returning clock.t (move clock.t to step through time).
const withClock=fn=>async()=>{const clock={t:NOW};Date.now=()=>clock.t;resetSlowHosts();resetReuse();try{await fn(clock);}finally{Date.now=realNow;resetSlowHosts();resetReuse();}};
const kinds=g=>g.models.map(m=>m.label+':'+m.source_kind).join(', ');

// ---------- 1–3. Isolation between request types ----------
test('a severe-model timeout does not suppress At a Glance (all four stay deterministic)',withClock(async()=>{
 const calls=install(k=>k==='severe'?'timeout':null);
 const r=await severeAssessment({area:'toowoomba',nowMs:NOW,useCache:false});
 assert.ok(r.models.some(m=>m.source_kind==='ensemble_control_fallback'),'severe models fell back');
 const g=await forecastGlance({area:'toowoomba',nowMs:NOW,useCache:false});
 assert.equal(calls.combined,1,'the combined request went upstream');
 assert.ok(g.models.length===4&&g.models.every(m=>m.source_kind==='deterministic'),kinds(g));
 assert.equal(g.status,'ok');
}));

test('a combined At a Glance timeout does not suppress the severe-model requests',withClock(async()=>{
 const calls=install(k=>k==='combined'?'timeout':null);
 const g=await forecastGlance({area:'toowoomba',nowMs:NOW,useCache:false});
 assert.ok(g.models.every(m=>m.source_kind==='ensemble_median_fallback'),kinds(g));
 const before=calls.severe;
 const r=await severeAssessment({area:'toowoomba',nowMs:NOW,useCache:false});
 assert.ok(calls.severe>before,'severe deterministic requests went upstream');
 assert.ok(r.models.filter(m=>m.status==='ok').every(m=>m.source_kind==='deterministic'),r.models.map(m=>m.model+':'+m.source_kind).join(', '));
 assert.ok(!r.models.some(m=>m.status==='unavailable'),'ICON and UKMO are not knocked out by a glance timeout');
}));

test('one severe model timing out holds back only that model',withClock(async()=>{
 const calls=install((k,u)=>k==='severe'&&u.searchParams.get('models')==='dwd_icon_global'?'timeout':null);
 await severeAssessment({area:'toowoomba',nowMs:NOW,useCache:false});
 const icon=()=>calls.severe;
 const n1=icon();
 const r=await severeAssessment({area:'toowoomba',nowMs:NOW,useCache:false});
 assert.equal(calls.severe,n1+3,'second run: ECMWF, GFS and UKMO asked again, ICON skipped');
 assert.equal(r.models.find(m=>m.model==='dwd_icon_global').status,'unavailable');
 assert.match(r.models.find(m=>m.model==='dwd_icon_global').reason,/recently slow/);
 for(const m of ['ecmwf_ifs025','ncep_gfs_seamless','ukmo_global_deterministic_10km'])assert.equal(r.models.find(x=>x.model===m).source_kind,'deterministic',m);
}));

// ---------- 4–5. Hold expiry at the boundary, and recovery ----------
test('the five-minute hold: skipped just before it ends, deterministic again from the moment it ends',withClock(async clock=>{
 let down=true;
 const calls=install(k=>k==='combined'&&down?'timeout':null);
 await forecastGlance({area:'toowoomba',nowMs:clock.t,useCache:false});
 assert.equal(calls.combined,1);
 down=false; // upstream healthy again, but the hold still applies to the combined request
 clock.t=NOW+SLOW_HOLD_MS-1000;
 const held=await forecastGlance({area:'toowoomba',nowMs:clock.t,useCache:false});
 assert.equal(calls.combined,1,'1 s before the end: not asked');
 assert.ok(held.models.every(m=>m.source_kind==='ensemble_median_fallback'&&m.fallback_reason==='skipped_after_recent_timeout'),JSON.stringify(held.models.map(m=>m.fallback_reason)));
 clock.t=NOW+SLOW_HOLD_MS;
 const back=await forecastGlance({area:'toowoomba',nowMs:clock.t,useCache:false});
 assert.equal(calls.combined,2,'at the end of the hold: asked again');
 assert.ok(back.models.every(m=>m.source_kind==='deterministic')&&back.status==='ok',kinds(back));
 assert.equal(calls['glance-model'],0,'no per-model requests to a host that just timed out');
}));

test('recovery with the app cache: deterministic within hold + degraded reuse (7 min worst case)',withClock(async clock=>{
 let down=true;
 const calls=install(k=>k==='combined'&&down?'timeout':null);
 const t0=Date.parse('2026-11-16T08:00:10+10:00');clock.t=t0;      // start of a 10-minute cache key
 const a=await forecastGlance({area:'toowoomba',nowMs:clock.t});
 assert.equal(a.status,'partial');
 down=false;
 // A degraded result computed just before the hold ends is reused for DEGRADED_REUSE_MS.
 clock.t=t0+SLOW_HOLD_MS-1000;
 const b=await forecastGlance({area:'toowoomba',nowMs:clock.t});
 assert.equal(b.status,'partial','still held: computed again from ensembles');
 clock.t=t0+SLOW_HOLD_MS+60000;
 const c=await forecastGlance({area:'toowoomba',nowMs:clock.t});
 assert.equal(c,b,'reused: the degraded result is under '+DEGRADED_REUSE_MS/60000+' min old');
 clock.t=t0+SLOW_HOLD_MS-1000+DEGRADED_REUSE_MS;
 const d=await forecastGlance({area:'toowoomba',nowMs:clock.t});
 assert.equal(d.status,'ok','deterministic again');assert.equal(calls.combined,2);
 assert.ok(clock.t-t0<=SLOW_HOLD_MS+DEGRADED_REUSE_MS);
}));

// ---------- 6–7. Labelling ----------
test('fallbacks stay labelled; a model with no fallback is missing, never shown as deterministic',withClock(async()=>{
 install(k=>k==='combined'?'timeout':null,{ensembleDown:['icon_global_eps','ukmo_global_ensemble_20km']});
 const g=await forecastGlance({area:'toowoomba',nowMs:NOW,useCache:false});
 assert.deepEqual(g.models.map(m=>m.label).sort(),['ECMWF','GFS']);
 for(const m of g.models){assert.equal(m.source_kind,'ensemble_median_fallback');assert.ok(m.ensemble_model);assert.equal(m.fallback_reason,'timeout');}
 assert.equal(g.status,'partial');assert.equal(g.models_expected,4);
 assert.match(g.errors.join(' '),/dwd_icon_global/);assert.match(g.errors.join(' '),/ukmo_global_deterministic_10km/);
 // Severe: ICON and UKMO have no storm-field ensemble, so they are "unavailable" with a reason.
 install(k=>k==='severe'?'timeout':null);resetSlowHosts();
 const r=await severeAssessment({area:'toowoomba',nowMs:NOW,useCache:false});
 for(const m of ['dwd_icon_global','ukmo_global_deterministic_10km']){const x=r.models.find(y=>y.model===m);assert.equal(x.status,'unavailable');assert.match(x.reason,/timeout/i);}
 for(const m of ['ecmwf_ifs025','ncep_gfs_seamless'])assert.equal(r.models.find(y=>y.model===m).source_kind,'ensemble_control_fallback');
}));

test('HTTP 429 is reported as a rate limit, not a timeout, and does not start a five-minute hold',withClock(async()=>{
 const calls=install(k=>k==='combined'||k==='glance-model'?429:null);
 const g=await forecastGlance({area:'toowoomba',nowMs:NOW,useCache:false});
 assert.ok(g.models.every(m=>m.fallback_reason==='rate_limited_429'),JSON.stringify(g.models.map(m=>m.fallback_reason)));
 install(()=>null);
 const h=await forecastGlance({area:'toowoomba',nowMs:NOW+1000,useCache:false});
 assert.equal(h.status,'ok','asked again at once: a 429 is not a timeout');
 assert.equal(calls.combined,1);
}));

// ---------- 8. Upstream calls during an outage ----------
test('repeated requests during an outage: one wait on the slow host, ensembles once per reuse window',withClock(async clock=>{
 const calls=install(k=>k==='combined'?'timeout':null);
 const t0=Date.parse('2026-11-16T09:00:10+10:00'); // a cache key no earlier test used
 for(let s=0;s<=170;s+=10){clock.t=t0+s*1000;await forecastGlance({area:'toowoomba',nowMs:clock.t});} // 18 requests over ~3 min
 assert.equal(calls.combined,1,'the timed-out host is asked once');
 assert.equal(calls['glance-model'],0);
 assert.equal(calls.ensemble,8,'4 ensemble reads at the start and 4 when the 2-minute reuse ends');
}));

// ---------- Warning feeds: short reuse of full successes only ----------
const CAP='<?xml version="1.0"?><alert xmlns="urn:oasis:names:tc:emergency:cap:1.2"><identifier>x1</identifier><sent>2026-11-16T07:00:00+10:00</sent><status>Actual</status><msgType>Alert</msgType><info><event>Severe Thunderstorm Warning</event><headline>Severe Thunderstorm Warning for Darling Downs</headline></info></alert>';
const RSS='<?xml version="1.0"?><rss><channel><item><title>Severe Thunderstorm Warning for Darling Downs</title><link>https://www.bom.gov.au/x</link><pubDate>Mon, 16 Nov 2026 07:00:00 +1000</pubDate></item></channel></rss>';
function installFeeds(state){
 const calls={cap:0,rss:0};
 globalThis.fetch=async(input)=>{
  const u=String(input);
  if(u===QLD_CAP){calls.cap++;await new Promise(r=>setTimeout(r,5));return state.cap?send(CAP):send('down',503);}
  if(u===BOM_RSS){calls.rss++;await new Promise(r=>setTimeout(r,5));return state.rss?send(RSS):send('down',503);}
  return send('x',404);
 };
 return calls;
}

test('warnings: a full success is reused for 60 s, then read again',withClock(async clock=>{
 const calls=installFeeds({cap:true,rss:true});
 const a=await queenslandWarnings();
 assert.equal(a.status,'feed_retrieved');
 clock.t=NOW+59000;const b=await queenslandWarnings();
 assert.equal(b,a,'reused within the TTL');assert.deepEqual(calls,{cap:1,rss:1});
 clock.t=NOW+60000;const c=await queenslandWarnings();
 assert.notEqual(c,a,'read again once the TTL ends');assert.deepEqual(calls,{cap:2,rss:2});
}));

test('warnings: "partial_feed_failure" keeps what was read, says so, and is not reused',withClock(async clock=>{
 const state={cap:true,rss:false};const calls=installFeeds(state);
 const a=await queenslandWarnings();
 assert.equal(a.status,'partial_feed_failure');
 assert.equal(a.sources_retrieved.length,1,'what the answering feed returned is kept');
 assert.ok(Array.isArray(a.warnings));
 assert.equal(a.errors.length,1);assert.match(a.note,/NOT an all-clear/);
 state.rss=true;clock.t=NOW+5000;
 const b=await queenslandWarnings();
 assert.equal(b.status,'feed_retrieved','the next request reads both feeds again');
 assert.deepEqual(calls,{cap:2,rss:3},'the failed feed costs two requests (its own bounded retry)');
}));

test('warnings: unavailable and rejected reads are not reused; missing warnings are never an all-clear',withClock(async clock=>{
 const state={cap:false,rss:false};const calls=installFeeds(state);
 const a=await queenslandWarnings();
 assert.equal(a.status,'unavailable_not_all_clear');assert.match(a.note,/UNKNOWN/);
 clock.t=NOW+1000;await queenslandWarnings();
 assert.deepEqual(calls,{cap:4,rss:4},'read again after an unavailable result (each failed read: two requests)');
 let n=0;const boom=async()=>{n++;throw new Error('network');};
 await reuseFor('t',60000,boom).catch(()=>{});await new Promise(r=>setImmediate(r));
 await reuseFor('t',60000,boom).catch(()=>{});
 assert.equal(n,2,'a rejected read is not reused');
}));

test('warnings: concurrent requests share one in-flight read',withClock(async()=>{
 const calls=installFeeds({cap:true,rss:true});
 const all=await Promise.all([queenslandWarnings(),queenslandWarnings(),queenslandWarnings()]);
 assert.deepEqual(calls,{cap:1,rss:1});assert.ok(all.every(x=>x===all[0]));
 // Concurrent callers of a partial read share it too, but the next caller after it resolves reads again.
 resetReuse();const state={cap:true,rss:false};const c2=installFeeds(state);
 await Promise.all([queenslandWarnings(),queenslandWarnings()]);
 assert.deepEqual(c2,{cap:1,rss:2},'one shared read (the failing feed retried once)');
 await queenslandWarnings();assert.deepEqual(c2,{cap:2,rss:4},'the next caller reads again');
}));

test('reuse keeps only fully successful statuses (partial, stale and unavailable are read again)',async()=>{
 assert.deepEqual([...REUSABLE_STATUSES],['ok','feed_retrieved']);
 resetReuse();
 for(const status of ['partial_feed_failure','stale_or_future_frame','stale_observations','unavailable','unavailable_not_zero','unavailable_not_all_clear',undefined]){
  let n=0;const fn=async()=>{n++;return {status};};
  await reuseFor('s:'+status,60000,fn,1000);await new Promise(r=>setImmediate(r));await reuseFor('s:'+status,60000,fn,2000);
  assert.equal(n,2,String(status)+' must not be reused');
 }
 resetReuse();
});
