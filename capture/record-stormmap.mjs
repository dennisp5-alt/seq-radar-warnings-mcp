// Records the real Open-Meteo responses one storm-map build needs (the same requests a live staging run makes, once),
// so the three storm-map checks can be replayed offline. Usage: node capture/record-stormmap.mjs <worker dir> <out file>
import fs from 'node:fs'; import zlib from 'node:zlib'; import path from 'node:path';
const [dir, out] = process.argv.slice(2);
const sm = await import(path.resolve(dir, 'stormmap.js'));
const rec = []; const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = String(input instanceof Request ? input.url : input);
  const r = await realFetch(input, init); const body = await r.text();
  if (/open-meteo\.com/.test(url)) rec.push({ url, status: r.status, body });
  return new Response(body, { status: r.status, headers: r.headers });
};
function fakeDb(){ const t={chunks:[],built:null};
 return {t,prepare(sql){return {_a:[],bind(...a){this._a=a;return this;},
  async run(){ if(sql.startsWith('INSERT OR REPLACE INTO storm_map_chunks')){const [model,run_init_utc,chunk,fetched_utc,grid_json,data_json]=this._a;
    t.chunks=t.chunks.filter(r=>!(r.model===model&&r.run_init_utc===run_init_utc&&r.chunk===chunk));t.chunks.push({model,run_init_utc,chunk,fetched_utc,grid_json,data_json});}
   if(sql.startsWith('DELETE FROM storm_map_chunks')){const [model,keep]=this._a;t.chunks=t.chunks.filter(r=>!(r.model===model&&r.run_init_utc<keep));}
   if(sql.startsWith('INSERT OR REPLACE INTO storm_map_built')){const [from_aest,runs_key,built_utc,map_json]=this._a;t.built={from_aest,runs_key,built_utc,map_json};}
   return {};}, async all(){return {results:t.chunks};}, async first(){return t.built;}};}};}
const db = fakeDb(); const nowMs = Date.now(); const steps = [];
// Paced: after a rate-limit or other error, wait 70 s before the next step, so the recording adds as few requests as possible.
for (let i = 0; i < 24; i++) {
  const r = await sm.refreshStormMap({ WEATHER_DB: db }, { nowMs });
  steps.push(r); if (r.status === 'up_to_date') break;
  await new Promise(z => setTimeout(z, r.status === 'error' ? 70000 : 4000));
}
const map = db.t.built ? JSON.parse(db.t.built.map_json) : null;
const payload = { recorded_utc: new Date(nowMs).toISOString(), now_ms: nowMs, steps, map_status: map?.status ?? null, requests: rec };
fs.writeFileSync(out, zlib.gzipSync(JSON.stringify(payload), { level: 9 }));
console.log(JSON.stringify({ requests: rec.length, statuses: rec.map(r => r.status), steps: steps.map(s => s.status + (s.model ? ':' + s.model + ':' + s.chunk : '')), map_status: map?.status }));
