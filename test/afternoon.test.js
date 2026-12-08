// Afternoon refresh: off by default; only with a genuinely newer run; own lead key; earlier records untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { d1 } from './d1-sqlite.js';
import { ensureSevereTables } from '../severe-history.js';
import { afternoonRefresh, newerRuns, AFTERNOON_LEAD } from '../afternoon.js';
const NOW=Date.parse('2026-12-07T03:00:00Z'); // 13:00 AEST 7 Dec → next day 8 Dec
async function seed(){
 const db=d1();await ensureSevereTables(db);
 const models=JSON.stringify([{model:'ecmwf_ifs025',run_init_utc:'2026-12-06T12:00:00.000Z'},{model:'ncep_gfs_seamless',run_init_utc:'2026-12-06T18:00:00.000Z'},
  {model:'dwd_icon_global',run_init_utc:'2026-12-06T18:00:00.000Z'},{model:'ukmo_global_deterministic_10km',run_init_utc:'2026-12-06T12:00:00.000Z'}]);
 db.raw.prepare("INSERT INTO severe_assessments(area,valid_day_aest,lead,issued_utc,valid_start_utc,valid_end_utc,status,levels_json,models_json,evidence_json,missing_json) VALUES('toowoomba','2026-12-08','d1','2026-12-07T01:00:38Z','2026-12-07T14:00:00Z','2026-12-08T14:00:00Z','ok','{}',?,'[]','[]')").run(models);
 return db;
}
const same=async m=>({run_init_utc:{ecmwf_ifs025:'2026-12-06T12:00:00Z',ncep_gfs_seamless:'2026-12-06T18:00:00Z',dwd_icon_global:'2026-12-06T18:00:00Z',ukmo_global_deterministic_10km:'2026-12-06T12:00:00Z'}[m]});
const newerEc=async m=>m==='ecmwf_ifs025'?{run_init_utc:'2026-12-06T18:00:00Z'}:same(m);

test('off unless AFTERNOON_REFRESH=on (not set in wrangler.jsonc)',async()=>{
 const db=await seed();let called=0;
 const r=await afternoonRefresh({WEATHER_DB:db},NOW,{record:async()=>{called++;},runs:newerEc});
 assert.equal(r.status,'off');assert.equal(called,0);
 assert.ok(!/AFTERNOON_REFRESH/.test(readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8')));
});
test('no newer run: no model request at all',async()=>{
 const db=await seed();let called=0;
 const r=await afternoonRefresh({WEATHER_DB:db,AFTERNOON_REFRESH:'on'},NOW,{record:async()=>{called++;},runs:same});
 assert.equal(r.status,'skipped_no_newer_run');assert.equal(called,0);
});
test('a newer run: one extra record under its own lead key; the 11:00 record is not touched',async()=>{
 const db=await seed();const calls=[];
 const n=await newerRuns(db,'toowoomba','2026-12-08',NOW,newerEc);
 assert.deepEqual(n.newer.map(x=>x.model),['ecmwf_ifs025']);
 const r=await afternoonRefresh({WEATHER_DB:db,AFTERNOON_REFRESH:'on'},NOW,{record:async(env,lead,ms,o)=>{calls.push({lead,o});return [];},runs:newerEc});
 assert.equal(r.status,'stored');assert.equal(calls[0].lead,AFTERNOON_LEAD);assert.equal(calls[0].o.attempt,'afternoon');
 assert.equal(db.raw.prepare("SELECT COUNT(*) n FROM severe_assessments WHERE lead='d1'").get().n,1);
});
