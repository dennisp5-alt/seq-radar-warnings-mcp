// Afternoon refresh test (Stage 3): off by default; same-day and next-day pm leads in the candidate table only;
// newer runs only; one download per model; budget guard; operational records untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import { d1 } from './d1-sqlite.js';
import { migrate } from '../archive.js';
import { ensureSevereTables } from '../severe-history.js';
import { afternoonRefresh, memoFetcher, logAvailability } from '../afternoon.js';
import { hourly } from './candidate-world.js';
const NOW=Date.parse('2026-12-07T04:30:00Z'); // 14:30 AEST 7 Dec
const RUNS={ecmwf_ifs025:'2026-12-06T12:00:00.000Z',ncep_gfs_seamless:'2026-12-06T18:00:00.000Z',dwd_icon_global:'2026-12-06T18:00:00.000Z',ukmo_global_deterministic_10km:'2026-12-06T12:00:00.000Z'};
async function seed(){
 const db=d1();await migrate(db);await ensureSevereTables(db);
 db.raw.exec("CREATE TABLE IF NOT EXISTS api_usage (day_aest TEXT, host TEXT, tag TEXT, requests INTEGER, cache_hits INTEGER, weighted REAL, errors INTEGER, http_429 INTEGER, updated_utc TEXT)");
 const models=JSON.stringify(Object.entries(RUNS).map(([model,run_init_utc])=>({model,run_init_utc})));
 for(const [day,lead] of [['2026-12-07','d0'],['2026-12-08','d1']])
  db.raw.prepare("INSERT INTO severe_assessments(area,valid_day_aest,lead,issued_utc,valid_start_utc,valid_end_utc,status,levels_json,models_json,evidence_json,missing_json) VALUES('toowoomba',?,?,'x','x','x','ok','{}',?,'[]','[]')").run(day,lead,models);
 return db;
}
const same=async m=>({run_init_utc:RUNS[m]});
const newerEc=async m=>m==='ecmwf_ifs025'?{run_init_utc:'2026-12-06T18:00:00.000Z',available_utc:'2026-12-07T01:40:00.000Z'}:same(m);
const fake=log=>async(model,points,fields)=>{log.push(model);return {list:points.map(()=>({elevation:690,hourly:hourly({n:72,start:'2026-12-07T00:00'})})),meta:{}};};

test('off unless AFTERNOON_REFRESH=on',async()=>{
 const db=await seed();assert.equal((await afternoonRefresh({WEATHER_DB:db},NOW,{runs:newerEc})).status,'off');
});
test('no newer run: nothing downloaded',async()=>{
 const db=await seed();const log=[];
 const r=await afternoonRefresh({WEATHER_DB:db,AFTERNOON_REFRESH:'on'},NOW,{runs:same,fetcher:memoFetcher(fake(log))});
 assert.match(r.status,/d0_pm:skipped_no_newer_run \| d1_pm:skipped_no_newer_run/);assert.equal(log.length,0);
});
test('newer run: d0_pm and d1_pm stored with both engines, one download per model, operational records untouched',async()=>{
 const db=await seed();const log=[];
 const r=await afternoonRefresh({WEATHER_DB:db,AFTERNOON_REFRESH:'on'},NOW,{runs:newerEc,fetcher:memoFetcher(fake(log))});
 assert.match(r.status,/d0_pm:.*stored/);assert.match(r.status,/d1_pm:.*stored/);
 assert.equal(log.length,4,'four model downloads serve both leads');
 const rows=db.raw.prepare('SELECT valid_day_aest,lead,engine_version,production_same_inputs_json FROM severe_candidate_assessments ORDER BY lead,engine_version').all();
 assert.deepEqual(rows.map(x=>x.valid_day_aest+' '+x.lead+' v'+x.engine_version),['2026-12-07 d0_pm v1','2026-12-07 d0_pm v2','2026-12-07 d0_pm v3','2026-12-08 d1_pm v1','2026-12-08 d1_pm v2','2026-12-08 d1_pm v3'],'Stage 3, Stage 4 and addendum rows from the same download');
 assert.ok(JSON.parse(rows[0].production_same_inputs_json).levels);
 assert.equal(db.raw.prepare('SELECT COUNT(*) n FROM severe_assessments').get().n,2,'no operational record added or changed');
});
test('budget guard and kill switch',async()=>{
 const db=await seed();const log=[];
 db.raw.prepare("INSERT INTO api_usage VALUES('2026-12-07','api.open-meteo.com','severe',150,0,6200,31,31,'x')").run();
 const r=await afternoonRefresh({WEATHER_DB:db,AFTERNOON_REFRESH:'on'},NOW,{runs:newerEc,fetcher:memoFetcher(fake(log))});
 assert.equal(r.status,'skipped_budget');assert.equal(log.length,0);
 const db2=await seed();db2.raw.exec("CREATE TABLE IF NOT EXISTS engine_switches (name TEXT PRIMARY KEY, value TEXT NOT NULL, updated_utc TEXT NOT NULL); INSERT INTO engine_switches VALUES('afternoon','off','x')");
 assert.equal((await afternoonRefresh({WEATHER_DB:db2,AFTERNOON_REFRESH:'on'},NOW,{runs:newerEc})).status,'kill_switch');
});
test('run availability logged from metadata, insert-once',async()=>{
 const db=await seed();await logAvailability({WEATHER_DB:db},NOW,newerEc);await logAvailability({WEATHER_DB:db},NOW+3600000,newerEc);
 assert.equal(db.raw.prepare('SELECT COUNT(*) n FROM run_availability').get().n,4);
});
test('Stage 4: an early attempt runs only when every model has the run expected by 15:00; once stored, later attempts skip',async()=>{
 const { equallyFresh } = await import('../afternoon.js');
 const db=await seed();const log=[];
 // No availability history: cannot know what 15:00 will bring, so the 13:00 attempt waits.
 let r=await afternoonRefresh({WEATHER_DB:db,AFTERNOON_REFRESH:'on'},NOW,{runs:newerEc,fetcher:memoFetcher(fake(log)),slot:6});
 assert.match(r.status,/d0_pm:waiting/);assert.equal(log.length,0);
 // History: every cycle available 12 h after its start, so the runs expected by 15:00 are the 12 UTC runs, which
 // every model already has (ECMWF even has 18 UTC).
 db.raw.exec('CREATE TABLE IF NOT EXISTS run_availability (model TEXT NOT NULL, run_init_utc TEXT NOT NULL, available_utc TEXT, first_seen_utc TEXT NOT NULL, PRIMARY KEY(model,run_init_utc))');
 const cur={};for(const m of ['ecmwf_ifs025','ncep_gfs_seamless','dwd_icon_global','ukmo_global_deterministic_10km'])cur[m]=(await newerEc(m,NOW)).run_init_utc;
 for(const [m,run] of Object.entries(cur))for(let k=0;k<12;k++){const init=Date.parse(run)-k*21600000;
  db.raw.prepare('INSERT OR IGNORE INTO run_availability VALUES(?,?,?,?)').run(m,new Date(init).toISOString(),new Date(init+12*3600000).toISOString(),new Date(init+12*3600000).toISOString());}
 const f=await equallyFresh(db,NOW,newerEc);assert.equal(f.fresh,true,JSON.stringify(f.models));
 {
  r=await afternoonRefresh({WEATHER_DB:db,AFTERNOON_REFRESH:'on'},NOW,{runs:newerEc,fetcher:memoFetcher(fake(log)),slot:6});
  assert.match(r.status,/d0_pm:.*stored/);
  const again=await afternoonRefresh({WEATHER_DB:db,AFTERNOON_REFRESH:'on'},NOW+5400000,{runs:newerEc,fetcher:memoFetcher(fake(log))});
  assert.match(again.status,/d0_pm:present/);
  assert.equal(log.length,4,'one download per model');
 }
});
