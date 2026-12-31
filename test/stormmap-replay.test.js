// Deterministic replay of the three live storm-map checks (tools/e2e/storm-map.mjs) from real Open-Meteo responses
// recorded once on 27 Dec 2026 09:26Z (capture branch capture/investigation, run 52087891019). No live request is made:
// any URL not in the recording fails the test. The live staging check and its triggers are unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { refreshStormMap, stormMap } from '../stormmap.js';

const REC = JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('./fixtures/stormmap-replay/2026-12-27T0926Z.json.gz', import.meta.url))));

function fakeDb(){ const t={chunks:[],built:null};
 return {t,prepare(sql){return {_a:[],bind(...a){this._a=a;return this;},
  async run(){ if(sql.startsWith('INSERT OR REPLACE INTO storm_map_chunks')){const [model,run_init_utc,chunk,fetched_utc,grid_json,data_json]=this._a;
    t.chunks=t.chunks.filter(r=>!(r.model===model&&r.run_init_utc===run_init_utc&&r.chunk===chunk));t.chunks.push({model,run_init_utc,chunk,fetched_utc,grid_json,data_json});}
   if(sql.startsWith('DELETE FROM storm_map_chunks')){const [model,keep]=this._a;t.chunks=t.chunks.filter(r=>!(r.model===model&&r.run_init_utc<keep));}
   if(sql.startsWith('INSERT OR REPLACE INTO storm_map_built')){const [from_aest,runs_key,built_utc,map_json]=this._a;t.built={from_aest,runs_key,built_utc,map_json};}
   return {};}, async all(){return {results:t.chunks};}, async first(){return t.built;}};}};}

/**
 * Serves each recorded URL's successful response; meta.json answers repeat. Unknown URLs throw (no live fallback).
 * mutate(url, body) may return {status, body} to simulate malformed, missing, failed or rate-limited responses.
 */
function installReplay(unknown,mutate,drop){
 mutate=mutate||(()=>null);drop=drop||(()=>false);
 const ok=new Map();
 for(const r of REC.requests)if(r.status===200&&!drop(r.url))ok.set(r.url,r.body);
 globalThis.fetch=async input=>{
  const url=String(input instanceof Request?input.url:input);
  if(!ok.has(url)){unknown.push(url);throw new Error('not in the recording: '+url);}
  const m=mutate(url,ok.get(url));
  if(m)return new Response(m.body,{status:m.status??200,headers:{'content-type':'application/json'}});
  return new Response(ok.get(url),{status:200,headers:{'content-type':'application/json'}});
 };
}

const realFetch=globalThis.fetch;
async function replay(mutate,drop){
 const unknown=[];installReplay(unknown,mutate,drop);
 try{
  const db=fakeDb();const env={WEATHER_DB:db};const nowMs=REC.now_ms;const steps=[];
  for(let i=0;i<20;i++){const r=await refreshStormMap(env,{nowMs});steps.push(r);if(r.status==='up_to_date')break;}
  return {map:await stormMap(env,{nowMs}),steps,unknown};
 }finally{globalThis.fetch=realFetch;}
}
const isForecast=(u,model)=>u.includes('/v1/forecast')&&new URL(u).searchParams.get('models')===model;
const firstChunkUrl=model=>REC.requests.find(r=>r.status===200&&isForecast(r.url,model)).url;
const structureOk=map=>map.periods?.every(p=>p.from_utc&&p.to_utc&&p.levels.organised.length===map.grid.points.length);

test('storm-map replay: the three live staging checks pass on recorded real responses, with no live request',async()=>{
 const nowMs=REC.now_ms;
 const r=await replay();const map=r.map;const unknown=r.unknown;const steps=r.steps.map(x=>x.status+(x.model?':'+x.model+':'+x.chunk:''));
 assert.deepEqual(unknown,[],'every request was answered from the recording');
 const pts=map.grid?.points?.length;
 // The same three assertions as tools/e2e/storm-map.mjs:
 assert.equal(map.status,'ok','storm map built from all three models (status '+map.status+(map.reason?': '+map.reason:'')+'); steps '+steps.join(', '));
 const todayLocal=new Date(nowMs+10*3600000).toISOString().slice(0,10);
 assert.ok(map.periods?.some(p=>p.kind==='day'&&p.id==='d'+todayLocal),'map has today ('+todayLocal+')');
 assert.ok(map.periods?.every(p=>p.from_utc&&p.to_utc&&p.levels.organised.length===pts),'every period has UTC bounds and a value slot per grid point');
});

test('replay simulation: a malformed provider response is handled and never sent to the live network',async()=>{
 const bad=firstChunkUrl('ecmwf_ifs025');
 const {steps,unknown}=await replay(u=>u===bad?{status:200,body:'{"latitude": not json'}:null);
 assert.deepEqual(unknown,[]);
 assert.ok(steps.some(s=>s.status==='error'&&s.model==='ecmwf_ifs025'),'the malformed chunk is reported as an error');
});

// Known application defect found by this replay (pre-existing in production; reported, not fixed here): pickRefresh
// always retries the first model's failing first band, so a persistently malformed or failing ECMWF band starves GFS
// and ICON and the map stays "building" instead of showing a partial map. Kept visible as a TODO, not hidden.
test('replay simulation: a persistently failing first model should still give a partial map from the other two',{todo:'known defect: pickRefresh starves other models while the first model\'s first band keeps failing'},async()=>{
 const bad=firstChunkUrl('ecmwf_ifs025');
 const {map,steps,unknown}=await replay(u=>u===bad?{status:200,body:'{"latitude": not json'}:null);
 assert.deepEqual(unknown,[]);
 assert.ok(steps.some(s=>s.status==='error'&&s.model==='ecmwf_ifs025'),'the malformed chunk is reported as an error');
 assert.equal(map.status,'partial');
 assert.ok(structureOk(map));
});

test('replay simulation: missing data in one model\'s response does not break the map or invent values',async()=>{
 const gfs=firstChunkUrl('ncep_gfs_seamless');
 const {map,unknown}=await replay(u=>{
  if(u!==gfs)return null;
  const j=JSON.parse(REC.requests.find(r=>r.url===u&&r.status===200).body);
  const list=Array.isArray(j)?j:[j];
  for(const x of list)for(const k of Object.keys(x.hourly||{}))if(k!=='time')x.hourly[k]=x.hourly[k].map(()=>null);
  return {status:200,body:JSON.stringify(j)};
 });
 assert.deepEqual(unknown,[]);
 assert.ok(['ok','partial'].includes(map.status));
 assert.ok(structureOk(map));
});

test('replay simulation: a provider outage for one model gives a partial map with two models, not a false "ok"',async()=>{
 const {map,steps,unknown}=await replay(u=>isForecast(u,'dwd_icon_global')?{status:503,body:'{"error":true,"reason":"Service unavailable (simulated)"}'}:null);
 assert.deepEqual(unknown,[]);
 assert.equal(map.status,'partial');
 assert.ok(steps.filter(s=>s.model==='dwd_icon_global').every(s=>s.status==='error'));
 assert.ok(structureOk(map));
});

test('replay simulation: HTTP 429 rate limiting is reported as an error step and never retried against the live network',async()=>{
 const {map,steps,unknown}=await replay(u=>isForecast(u,'ncep_gfs_seamless')?{status:429,body:'{"error":true,"reason":"Too many concurrent requests (simulated)"}'}:null);
 assert.deepEqual(unknown,[]);
 const errs=steps.filter(s=>s.model==='ncep_gfs_seamless'&&s.status==='error');
 assert.ok(errs.length>0);
 assert.notEqual(map.status,'ok');
});

test('replay: a request missing from the recording fails loudly instead of reaching the live network',async()=>{
 const gone=firstChunkUrl('ecmwf_ifs025');
 const {map,unknown}=await replay(null,u=>u===gone);
 assert.ok(unknown.includes(gone),'the unrecorded request was refused and recorded');
 assert.notEqual(map.status,'ok');
 assert.equal(globalThis.fetch,realFetch,'fetch restored after the replay');
});
