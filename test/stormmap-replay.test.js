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

/** Serves each recorded URL's successful response; meta.json answers repeat. Unknown URLs throw (no live fallback). */
function installReplay(unknown){
 const ok=new Map();
 for(const r of REC.requests)if(r.status===200)ok.set(r.url,r.body);
 globalThis.fetch=async input=>{
  const url=String(input instanceof Request?input.url:input);
  if(!ok.has(url)){unknown.push(url);throw new Error('not in the recording: '+url);}
  return new Response(ok.get(url),{status:200,headers:{'content-type':'application/json'}});
 };
}

test('storm-map replay: the three live staging checks pass on recorded real responses, with no live request',async()=>{
 const unknown=[];installReplay(unknown);
 const db=fakeDb();const env={WEATHER_DB:db};const nowMs=REC.now_ms;
 const steps=[];
 for(let i=0;i<20;i++){const r=await refreshStormMap(env,{nowMs});steps.push(r.status+(r.model?':'+r.model+':'+r.chunk:''));if(r.status==='up_to_date')break;}
 assert.deepEqual(unknown,[],'every request was answered from the recording');
 const map=await stormMap(env,{nowMs});
 const pts=map.grid?.points?.length;
 // The same three assertions as tools/e2e/storm-map.mjs:
 assert.equal(map.status,'ok','storm map built from all three models (status '+map.status+(map.reason?': '+map.reason:'')+'); steps '+steps.join(', '));
 const todayLocal=new Date(nowMs+10*3600000).toISOString().slice(0,10);
 assert.ok(map.periods?.some(p=>p.kind==='day'&&p.id==='d'+todayLocal),'map has today ('+todayLocal+')');
 assert.ok(map.periods?.every(p=>p.from_utc&&p.to_utc&&p.levels.organised.length===pts),'every period has UTC bounds and a value slot per grid point');
});
