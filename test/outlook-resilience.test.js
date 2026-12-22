// Outlook resilience (owner request 21 Dec 2026): rate-limit handling and a labelled last good copy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyOutlook, lastGoodBlock, freshCopy, _resetOutlookState, LAST_GOOD_MAX_AGE_MS, FRESH_CACHE_MS } from '../outlook.js';

const MODELS=['ecmwf_ifs025','ncep_gfs_seamless','dwd_icon_global'];
const NOW=Date.parse('2026-12-21T00:00:00Z');                      // 10:00 AEST 21 Dec
const dates=(start,n)=>Array.from({length:n},(_,i)=>new Date(Date.parse(start)+i*86400e3).toISOString().slice(0,10));
function okBody(start='2026-12-21'){const time=dates(start,7),d={time};
  for(const m of MODELS){d['temperature_2m_max_'+m]=time.map(()=>30);d['temperature_2m_min_'+m]=time.map(()=>20);d['precipitation_sum_'+m]=time.map(()=>1.2);d['wind_gusts_10m_max_'+m]=time.map(()=>40);}
  return {daily:d};}
// A small D1 stand-in that records each statement's verb.
function fakeDb(){const rows=new Map(),verbs=[];return {verbs,rows,prepare(sql){const st={args:[],bind(...a){st.args=a;return st;},
  async run(){verbs.push(sql.split(' ')[0]);if(/^INSERT/.test(sql)){const [area,days,retrieved_utc,saved_utc,payload_json]=st.args;rows.set(area+'|'+days,{retrieved_utc,saved_utc,payload_json});}return {};},
  async first(){verbs.push(sql.split(' ')[0]);if(!rows.size&&/outlook_last_good/.test(sql))throw new Error('no such table: outlook_last_good');const [area,days]=st.args;return rows.get(area+'|'+days)||null;}};return st;}};}
let calls=[];
function upstream(mode){calls=[];globalThis.fetch=async(u)=>{const url=String(u);calls.push(url);
  if(mode==='429')return new Response('{"error":true,"reason":"Too many requests"}',{status:429,headers:{'retry-after':'120','content-type':'application/json'}});
  if(mode==='500')return new Response('down',{status:500});
  return new Response(JSON.stringify(okBody()),{status:200,headers:{'content-type':'application/json'}});};}

test('HTTP 429: one request only (no retry, no per-model or ensemble fan-out), then a cool-down',async()=>{
  _resetOutlookState(); upstream('429');
  const r=await dailyOutlook({area:'brisbane',days:7,nowMs:NOW});
  assert.equal(r.status,'unavailable'); assert.equal(r.rate_limited,true); assert.match(r.reason,/rate limit \(HTTP 429\)/);
  assert.equal(calls.length,1,'one request: '+calls.length);
  assert.equal(r.retry_after_utc,new Date(NOW+120e3).toISOString(),'Retry-After honoured');
  assert.match(r.note,/Do not read missing data as fine weather/);
  const again=await dailyOutlook({area:'toowoomba',days:7,nowMs:NOW+60e3});
  assert.equal(calls.length,1,'no request during the cool-down'); assert.equal(again.rate_limited,true);
  upstream('ok'); const later=await dailyOutlook({area:'brisbane',days:7,nowMs:NOW+121e3});
  assert.equal(later.status,'ok','asks again after the cool-down');
});

test('other failures keep the existing per-model and ensemble fallbacks',async()=>{
  _resetOutlookState(); upstream('500');
  const r=await dailyOutlook({area:'brisbane',days:7,nowMs:NOW});
  assert.equal(r.status,'unavailable'); assert.ok(calls.length>3,'fallback requests made: '+calls.length); assert.equal(r.rate_limited,undefined);
});

test('a complete outlook is saved (route only); a later 429 returns it labelled, never as live',async()=>{
  _resetOutlookState(); const db=fakeDb(); upstream('ok');
  const good=await dailyOutlook({area:'brisbane',days:7,db,save:true,nowMs:NOW});
  assert.equal(good.status,'ok'); assert.ok(db.verbs.includes('INSERT')); assert.ok(db.rows.has('brisbane|7'));
  _resetOutlookState();                                                // a new isolate: the copy comes from the database
  upstream('429');
  const later=NOW+5*3600e3;                                            // 15:00 AEST
  const r=await dailyOutlook({area:'brisbane',days:7,db,nowMs:later});
  assert.equal(r.status,'unavailable','top-level status stays unavailable'); assert.equal(r.days,undefined,'no live days');
  const lg=r.last_good; assert.ok(lg);
  assert.equal(lg.status,'cached_not_live'); assert.equal(lg.retrieved_utc,good.checked_utc); assert.equal(lg.age_minutes,300);
  assert.match(lg.label,/^Saved model outlook retrieved Mon,? 21 Dec,? 10:00 am AEST \(5 h ago\)\. Not live: the model service could not be reached just now\. Newer model runs may differ\.$/);
  assert.equal(lg.days.length,7); assert.equal(lg.first_day_aest,'2026-12-21');
});

test('read-only callers never write; a missing table just means no saved copy',async()=>{
  _resetOutlookState(); const db=fakeDb(); upstream('ok');
  await dailyOutlook({area:'brisbane',days:7,db,nowMs:NOW});
  // The one-hour cache (22 Dec) looks for a saved copy first, so a read happens; there is still never a write.
  assert.deepEqual(db.verbs.filter(v=>v!=='SELECT'),[],'no write statement on success without save');
  _resetOutlookState(); upstream('429');
  const r=await dailyOutlook({area:'kingaroy',days:7,db,nowMs:NOW});
  assert.ok(db.verbs.every(v=>v==='SELECT')); assert.equal(r.last_good,null);
});

test('saved copy: past days dropped; over 36 hours old or under 2 days left, not offered',()=>{
  const payload={status:'ok',days:dates('2026-12-19',7).map(d=>({date_aest:d,models:[]})),attribution:'x'};
  const saved={retrieved_utc:'2026-12-19T00:00:00Z',payload};
  const b=lastGoodBlock(saved,Date.parse('2026-12-20T10:00:00Z'),'2026-12-20');
  assert.equal(b.first_day_aest,'2026-12-20'); assert.equal(b.days.length,6); assert.match(b.label,/\(34 h ago\)/);
  assert.equal(lastGoodBlock(saved,Date.parse('2026-12-19T00:00:00Z')+LAST_GOOD_MAX_AGE_MS+60e3,'2026-12-20'),null);
  assert.equal(lastGoodBlock(saved,Date.parse('2026-12-20T10:00:00Z'),'2026-12-25'),null);
  assert.equal(lastGoodBlock(null,Date.now()),null);
});

// One-hour cache (owner request 22 Dec 2026).
test('one-hour cache: a complete outlook is reused for an hour, with its original retrieval time, across isolates',async()=>{
  _resetOutlookState(); const db=fakeDb(); upstream('ok');
  const good=await dailyOutlook({area:'brisbane',days:7,db,save:true,nowMs:NOW});
  assert.equal(good.status,'ok'); assert.equal(calls.length,1); assert.equal(good.cache,undefined,'a fresh retrieval is not labelled as cached');
  _resetOutlookState(); upstream('ok');                                // another isolate: the copy comes from the database
  const r=await dailyOutlook({area:'brisbane',days:7,db,nowMs:NOW+30*60e3});
  assert.equal(calls.length,0,'no Open-Meteo request within the hour');
  assert.equal(r.status,'ok'); assert.equal(r.checked_utc,good.checked_utc,'original retrieval time kept');
  assert.deepEqual(r.days,good.days); assert.equal(r.attribution,good.attribution);
  assert.equal(r.cache.served_from_cache,true); assert.equal(r.cache.age_minutes,30); assert.equal(r.cache.max_age_minutes,60);
  assert.match(r.cache.label,/^Model outlook retrieved Mon,? 21 Dec,? 10:00 am AEST \(30 min ago\); reused for up to an hour/);
  upstream('ok'); const same=await dailyOutlook({area:'brisbane',days:7,nowMs:NOW+40*60e3});
  assert.equal(calls.length,0,'this isolate reuses its own copy too, even without the database');
  assert.equal(same.cache.age_minutes,40);
  upstream('ok'); const after=await dailyOutlook({area:'brisbane',days:7,db,save:true,nowMs:NOW+FRESH_CACHE_MS});
  assert.equal(calls.length,1,'asks again once the copy is an hour old'); assert.equal(after.cache,undefined);
  assert.equal(after.checked_utc,new Date(NOW+FRESH_CACHE_MS).toISOString());
});

test('one-hour cache: never across the AEST date change, never for another place or length, never for partial outlooks',async()=>{
  const late=Date.parse('2026-12-21T13:40:00Z');                       // 23:40 AEST 21 Dec
  _resetOutlookState(); const db=fakeDb(); upstream('ok');
  await dailyOutlook({area:'brisbane',days:7,db,save:true,nowMs:late});
  upstream('ok'); await dailyOutlook({area:'brisbane',days:7,db,nowMs:late+30*60e3});   // 00:10 AEST 22 Dec
  assert.equal(calls.length,1,'a new day asks again');
  _resetOutlookState(); upstream('ok'); await dailyOutlook({area:'brisbane',days:7,db,save:true,nowMs:NOW});
  upstream('ok'); await dailyOutlook({area:'toowoomba',days:7,db,nowMs:NOW+60e3}); assert.equal(calls.length,1,'another place asks');
  upstream('ok'); await dailyOutlook({area:'brisbane',days:5,db,nowMs:NOW+60e3}); assert.equal(calls.length,1,'another length asks');
  const saved={retrieved_utc:new Date(NOW).toISOString(),payload:{status:'partial',first_day_aest:'2026-12-21',days:[]}};
  assert.equal(freshCopy(saved,NOW+60e3,'2026-12-21'),null,'partial outlooks are never reused');
  assert.equal(freshCopy({...saved,payload:{...saved.payload,status:'ok'}},NOW-60e3,'2026-12-21'),null,'a copy from the future is not used');
});

test('one-hour cache: simultaneous requests for one place share a single upstream request',async()=>{
  _resetOutlookState(); upstream('ok');
  const [a,b,c]=await Promise.all([1,2,3].map(()=>dailyOutlook({area:'kingaroy',days:7,nowMs:NOW})));
  assert.equal(calls.length,1,'one request: '+calls.length);
  assert.equal(a.status,'ok'); assert.deepEqual(b,a); assert.deepEqual(c,a);
});

test('one-hour cache: a fresh copy is served during a 429 cool-down; with none, the cool-down and labelled copy are unchanged',async()=>{
  _resetOutlookState(); const db=fakeDb(); upstream('ok');
  const good=await dailyOutlook({area:'brisbane',days:7,db,save:true,nowMs:NOW});
  upstream('429'); const t=await dailyOutlook({area:'toowoomba',days:7,db,nowMs:NOW+60e3});
  assert.equal(t.rate_limited,true); assert.equal(calls.length,1);
  upstream('429'); const b=await dailyOutlook({area:'brisbane',days:7,db,nowMs:NOW+90e3});
  assert.equal(calls.length,0); assert.equal(b.status,'ok'); assert.equal(b.checked_utc,good.checked_utc); assert.equal(b.cache.served_from_cache,true);
  upstream('429'); const later=await dailyOutlook({area:'brisbane',days:7,db,nowMs:NOW+2*3600e3});
  assert.equal(later.status,'unavailable'); assert.equal(later.last_good.status,'cached_not_live','older than an hour: labelled saved copy, not live');
});
