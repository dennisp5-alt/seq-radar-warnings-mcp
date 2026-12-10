// Candidate scheduled job: off by default, own table, insert-once, immutable, extras fallback, no BOM reads.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { d1 } from './d1-sqlite.js';
import { migrate } from '../archive.js';
import { recordCandidate, fetchCandidate, candidateMode, CANDIDATE_SLOTS } from '../candidate/job.js';
import { CANDIDATE_EXTRA_FIELDS } from '../candidate/engine.js';
import { hourly } from './candidate-world.js';
const NOW=Date.parse('2026-12-06T19:00:00Z'); // 05:00 AEST 7 Dec
const fake=(log=[])=>async(model,points,fields)=>{log.push({model,fields});
 return {list:points.map(()=>({elevation:690,latitude:0,longitude:0,hourly:hourly({n:48,start:'2026-12-07T00:00'})})),meta:{cache_status:'MISS'}};};
const runs=async m=>({run_init_utc:'2026-12-06T12:00:00Z'});

test('off unless CANDIDATE_ENGINE=shadow; the deployed value is shadow or off, never anything else',async()=>{
 const db=d1();await migrate(db);
 assert.equal(candidateMode({}),'off');
 const r=await recordCandidate({WEATHER_DB:db},'d0',NOW,{fetcher:fake(),runs});
 assert.equal(r.status,'off');
 assert.equal(db.raw.prepare('SELECT COUNT(*) n FROM severe_candidate_assessments').get().n,0);
 const cfg=readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8');
 const m=cfg.match(/"CANDIDATE_ENGINE":\s*"([^"]*)"/);
 assert.ok(!m||['shadow','off'].includes(m[1]),'only shadow or off may be deployed');
 const a=cfg.match(/"AFTERNOON_REFRESH":\s*"([^"]*)"/);
 assert.ok(!a||['on','off'].includes(a[1]),'afternoon refresh is on or off only');
 assert.deepEqual(Object.keys(CANDIDATE_SLOTS).map(Number).sort((a,b)=>a-b),[0,38]);
});

test('shadow: one row per day and lead with candidate and production rules on identical data; insert-once and immutable',async()=>{
 const db=d1();await migrate(db);const log=[];
 const env={WEATHER_DB:db,CANDIDATE_ENGINE:'shadow'};
 const tables=db.raw.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(t=>t.name);
 const counts=()=>Object.fromEntries(tables.filter(t=>t!=='severe_candidate_assessments').map(t=>[t,db.raw.prepare('SELECT COUNT(*) n FROM '+t).get().n]));
 const before=counts();
 const r=await recordCandidate(env,'d0',NOW,{fetcher:fake(log),runs});
 assert.match(r.status,/toowoomba:stored/);
 assert.equal(log.length,4,'four model requests, nothing else');
 assert.ok(log.every(x=>CANDIDATE_EXTRA_FIELDS.every(f=>x.fields.includes(f))));
 const row=db.raw.prepare('SELECT * FROM severe_candidate_assessments').get();
 assert.equal(row.valid_day_aest,'2026-12-07');assert.equal(row.lead,'d0');
 const prod=JSON.parse(row.production_same_inputs_json),cand=JSON.parse(row.candidate_levels_json);
 assert.ok('hail' in prod.levels&&'hail' in cand);
 assert.ok(JSON.parse(row.cost_json).requests===4);
 assert.equal(JSON.parse(row.runs_json).length,4);
 const again=await recordCandidate(env,'d0',NOW+60000,{fetcher:fake(log),runs});
 assert.match(again.status,/present/);assert.equal(log.length,4,'no second fetch once stored');
 assert.throws(()=>db.raw.prepare("UPDATE severe_candidate_assessments SET status='x'").run(),/immutable/);
 assert.throws(()=>db.raw.prepare('DELETE FROM severe_candidate_assessments').run(),/immutable/);
 // Only the candidate table was written.
 assert.deepEqual(counts(),before,'no other table changed');
});

test('a model that rejects the upper-level fields is fetched again with smaller field sets (recorded, never fatal)',async()=>{
 let n=0;
 const f=async(model,points,fields)=>{n++;if(fields.includes('temperature_300hPa'))throw new Error('Upstream HTTP 400: Invalid value for hourly temperature_300hPa');return fake()(model,points,fields);};
 const d=await fetchCandidate('ukmo_global_deterministic_10km',[{latitude:0,longitude:0}],{},f);
 assert.equal(n,3,'Stage 4 set, then Stage 3 set, then production set');assert.ok(!d.fields.includes('temperature_300hPa'));assert.match(d.extras_omitted,/400/);assert.equal(d.field_set,'production');
});

test('Stage 3: database kill switch stops runs without a deploy; every run is logged start and finish',async()=>{
 const { runCandidate } = await import('../candidate/job.js');
 const db=d1();await migrate(db);
 const env={WEATHER_DB:db,CANDIDATE_ENGINE:'shadow'};
 const r=await runCandidate(env,'d0',NOW,{fetcher:fake(),runs});
 assert.match(r.status,/stored/);
 const log=db.raw.prepare("SELECT status FROM archive_log WHERE job='candidate' ORDER BY id").all().map(x=>x.status);
 assert.equal(log[0],'started');assert.match(log[1],/^done:/);
 db.raw.prepare("INSERT OR REPLACE INTO engine_switches(name,value,updated_utc) VALUES('candidate','off','x')").run();
 const k=await runCandidate(env,'d1',NOW,{fetcher:fake(),runs});
 assert.equal(k.status,'kill_switch');
 assert.equal(db.raw.prepare("SELECT status FROM archive_log WHERE job='candidate' ORDER BY id DESC").get().status,'skipped:kill_switch');
 // A failing fetch is recorded, never silent.
 const db2=d1();await migrate(db2);
 const bad=await runCandidate({WEATHER_DB:db2,CANDIDATE_ENGINE:'shadow'},'d0',NOW,{fetcher:async()=>{throw new Error('Upstream HTTP 503');},runs});
 assert.match(db2.raw.prepare("SELECT status FROM archive_log WHERE job='candidate' ORDER BY id DESC").get().status,/^failed:no_model_data/);
});
