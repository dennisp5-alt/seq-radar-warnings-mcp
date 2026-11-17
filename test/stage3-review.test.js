// Stage 3 post-merge review (v0.17.1): finalisation only after no more readings can arrive, the paired
// Brier sample, publication rules, private access to raw engine forecasts, storm provenance.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { d1 } from './d1-sqlite.js';
import { migrate } from '../archive.js';
import { observedDay } from '../verify-pairs.js';
import { scoreEngine, scoreDay, storageRow, FINAL_AFTER_H } from '../engine-score.js';
import { buildSkill, parseRecord, publicView, MIN_DAYS } from '../engine-skill.js';
import { engineAuthorised, restrictedResponse, RESTRICTED_PATHS, MIN_TOKEN_LENGTH } from '../engine-access.js';
import { H, D, ds, iso, addDays, observations, runsFor, bomFor, hazardFor, FINAL, simulate } from './stage3-world.js';

async function seeded(area,first,n,{skipObs=()=>false}={}){
 const db=d1();await migrate(db);
 for(let i=-2;i<n;i++){
  const day=addDays(first,i);
  for(const r of runsFor(area,day).slice(1,3)){
   db.raw.prepare('INSERT OR IGNORE INTO engine_runs(run_id,area,issue_slot_aest,issue_utc,engine_version,mode,status,models_json,inputs_json,days_json,text_json,thunder_json,hours,nonce,created_utc) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(r.run_id,area,r.issue_slot_aest,r.issue_utc,'t','shadow',r.status,JSON.stringify(r.models),'{}',JSON.stringify(r.days),'[]',JSON.stringify(r.thunder),r.hours.length,'n',r.issue_utc);
   for(const h of r.hours)db.raw.prepare('INSERT OR IGNORE INTO engine_hours(run_id,valid_utc,lead_h,temp,gust,rain,per_model_json) VALUES(?,?,?,?,?,?,?)').run(r.run_id,h.valid_utc,h.lead_h,h.temp,h.gust,h.rain,JSON.stringify(h.per_model));
  }
 }
 const insert=(rows,fetched)=>{for(const o of rows)db.raw.prepare("INSERT OR IGNORE INTO obs_records(station,time_utc,temperature_c,gust_kmh,rain_since_9am_mm,source,fetched_utc,flags) VALUES(?,?,?,?,?,'BOM',?,'[]')")
  .run(area==='toowoomba'?'toowoomba':'nambour',o.time_utc,o.temperature_c,o.gust_kmh,o.rain_since_9am_mm,fetched);};
 const all=observations(addDays(first,-1),addDays(first,n));
 insert(all.filter(o=>!skipObs(Date.parse(o.time_utc))),'2026-12-01T00:00:00Z');
 return {db,env:{WEATHER_DB:db,ENGINE_MODE:'shadow'},late:fetched=>insert(all.filter(o=>skipObs(Date.parse(o.time_utc))),fetched)};
}
const at=(day,hhmm)=>Date.parse(day+'T'+hhmm+':00+10:00');
const job=(env,dayLocal)=>scoreEngine(env,{nowMs:at(dayLocal,'12:30'),areas:['toowoomba']});
const rec=(db,day,v,l)=>{const r=db.raw.prepare('SELECT * FROM engine_verification WHERE day_aest=? AND variable=? AND lead=?').get(day,v,l);return r?parseRecord(r):null;};

// ---------- Finalisation ----------
test('late-arriving readings: a day that already meets 80% coverage is not stored until no more readings can arrive',async()=>{
 const day='2026-12-03';
 // The afternoon peak (14:30–15:30 AEST) is missing at first; the rest of the window is covered (>80%).
 const peak=t=>t>=at(day,'14:30')&&t<=at(day,'15:30');
 const {db,env,late}=await seeded('toowoomba','2026-12-01',4,{skipObs:peak});
 const early=observedDay(observations(day,day).filter(o=>!peak(Date.parse(o.time_utc))),day,at('2026-12-04','12:30'));
 assert.equal(early.tmax.status,'ok','coverage already passes the minimum without the peak ('+early.tmax.coverage+')');
 const truth=observedDay(observations(day,day),day,at('2026-12-04','12:30')).tmax.value;
 assert.ok(early.tmax.value<truth,'without the late readings the maximum is too low: '+early.tmax.value+' < '+truth);
 await job(env,'2026-12-04');await job(env,'2026-12-05');
 assert.equal(rec(db,day,'tmax','prev_evening'),null,'nothing stored while readings could still arrive');
 late('2026-12-05T13:30:00Z');                                   // the 23:30 AEST capture on D+2 brings the missing readings
 await job(env,'2026-12-06');
 const r=rec(db,day,'tmax','prev_evening');
 assert.equal(r.status,'complete');assert.equal(r.observed.value,truth,'the stored maximum includes the late readings');
 assert.equal(r.observed.archive.latest_capture_utc,'2026-12-05T13:30:00Z','ingestion audit kept with the record');
});

test('delayed station ingestion: readings captured only on D+2 are still scored, on D+3',async()=>{
 const day='2026-12-03';
 const whole=t=>t>=at('2026-12-02','21:00')&&t<=at('2026-12-04','00:30');
 const {db,env,late}=await seeded('toowoomba','2026-12-01',4,{skipObs:whole});
 await job(env,'2026-12-04');await job(env,'2026-12-05');
 assert.equal(db.raw.prepare("SELECT COUNT(*) n FROM engine_verification WHERE day_aest=?").get(day).n,0);
 late('2026-12-05T01:30:00Z');
 await job(env,'2026-12-06');
 for(const v of ['tmax','tmin','rain','gust'])assert.equal(rec(db,day,v,'prev_evening').status,'complete',v);
 assert.equal(rec(db,day,'hourly_temp','h01_12').status,'complete');
});

test('missing readings that never arrive: stored once final, as unavailable with the reason, never as zero',async()=>{
 const day='2026-12-03';
 const nine=t=>t===at(day,'09:00');                              // the 09:00 counter reading never arrives
 const {db,env}=await seeded('toowoomba','2026-12-01',4,{skipObs:nine});
 await job(env,'2026-12-06');
 const r=rec(db,day,'rain','prev_evening');
 assert.equal(r.status,'observation_unavailable');assert.equal(r.observed.value,null);assert.match(r.observed.reason,/09:00/);
 assert.equal(rec(db,day,'tmax','prev_evening').status,'complete','one missing reading does not remove the maximum');
});

test('every record type is final only 60 hours after the day ends, whatever its coverage',()=>{
 assert.equal(FINAL_AFTER_H,60);
 const day='2026-12-03';
 for(const [nowMs,expect] of [[ds(day)+D+59*H,false],[ds(day)+D+60*H,true]]){
  const r=scoreDay({area:'toowoomba',day,runs:runsFor('toowoomba',day),bomRows:[bomFor('toowoomba',day)],obsRows:observations(day,day),hazard:hazardFor(day),station:{id:'toowoomba'},nowMs});
  assert.ok(r.records.every(x=>x.final===expect),'final='+expect+' at '+((nowMs-ds(day)-D)/H)+' h: '+r.records.filter(x=>x.final!==expect).map(x=>x.variable+'|'+x.lead).join(','));
 }
});

// ---------- Paired Brier sample and publication rules ----------
test('engine against BOM Brier: event minimums counted on the paired days, not on BOM-only days',()=>{
 const recs=simulate('toowoomba','2026-11-01',40);
 // The engine's rain forecast is missing on 9 of the 13 rain days: BOM has 13 rain days, the pair only 4.
 let dropped=0;
 const edited=recs.map(r=>{
  if(r.variable==='rain'&&r.lead==='prev_evening'&&r.observed.rain_day&&dropped<9*1){dropped++;return {...r,status:'forecast_not_usable',sources:{...r.sources,engine:{value:null,status:'not_covered'}}};}
  return r;});
 const L=buildSkill(edited,{area:'toowoomba',from:'2026-11-01',to:'2026-12-10',possibleDays:40}).variables.rain.leads.prev_evening;
 const c=L.rain.engine_vs_bom_brier;
 assert.ok(c.paired_rain_days<5,'paired rain days '+c.paired_rain_days);
 assert.equal(c.verdict,'insufficient_evidence');assert.match(c.verdict_text,/paired sample/);
 assert.equal(c.ci95,null);
});

test('a source\'s own errors are published only with 30 of its own days; public view masks provisional figures',()=>{
 const recs=simulate('toowoomba','2026-11-01',40).map(r=>r.variable==='tmax'&&r.day_aest>='2026-11-11'?{...r,sources:{...r.sources,bom:{value:null,status:'no_baseline'}}}:r);
 const full=buildSkill(recs,{area:'toowoomba',from:'2026-11-01',to:'2026-12-10',possibleDays:40});
 const L=full.variables.tmax.leads.prev_evening;
 assert.equal(L.results.status,'ok');
 assert.equal(L.results.errors.engine.n,40);assert.ok(L.results.errors.engine.mae!==null);
 assert.deepEqual([L.results.errors.bom.status,L.results.errors.bom.mae,L.results.errors.bom.n],['insufficient_evidence',null,10]);
 const vsBom=L.results.comparisons.find(x=>x.versus==='bom');
 assert.equal(vsBom.verdict,'insufficient_evidence');assert.ok(vsBom.engine!==null,'full (authorised) view keeps the provisional numbers');
 const pub=publicView(full).variables.tmax.leads.prev_evening;
 const pb=pub.results.comparisons.find(x=>x.versus==='bom');
 assert.deepEqual([pb.engine,pb.reference,pb.difference],[null,null,null]);assert.match(pb.withheld,/30/);
 const short=publicView(buildSkill(simulate('toowoomba','2026-11-01',10),{area:'toowoomba',from:'2026-11-01',to:'2026-11-10',possibleDays:10}));
 const sl=short.variables.rain.leads.prev_evening.rain;
 assert.equal(sl.occurrence.engine.hits,null);assert.equal(sl.bom_range.within,null);
 assert.equal(short.variables.tmax.leads.prev_evening.internal_diagnostics,undefined);
 assert.ok(short.diagnostics.every(d=>(d.days??0)>=MIN_DAYS),'provisional diagnostics withheld publicly');assert.ok(short.diagnostics_withheld>0);
});

// ---------- Storm provenance ----------
test('storms: hail outcomes are labelled report-only; a warning is never an observed event',()=>{
 const day='2026-12-04';
 const hz={outcomes:{development:{observed:null,warned:true,basis:[]},organised:{observed:null,warned:true,basis:[]},hail:{observed:true,basis:['report: 30 mm hail (eyewitness, medium confidence)']},wind:{observed:null,warned:true,basis:[]},rain:{observed:false,basis:[]}},first_signature_utc:null};
 const r=scoreDay({area:'toowoomba',day,runs:runsFor('toowoomba',day),obsRows:observations(day,day),hazard:hz,station:{id:'toowoomba'},nowMs:FINAL(day)});
 const s=r.records.find(x=>x.variable==='storm'&&x.lead==='prev_evening');
 assert.equal(s.observed.development,null,'a severe thunderstorm warning alone does not make a storm observed');
 assert.equal(s.observed.wind,null);assert.equal(s.observed.warned_severe,true);
 assert.match(s.observed.evidence_kind.hail,/reports only.*not an instrument measurement/);
 assert.deepEqual(s.observed.evidence.hail,['report: 30 mm hail (eyewitness, medium confidence)']);
 const sk=buildSkill(simulate('toowoomba','2026-11-01',3),{area:'toowoomba',from:'2026-11-01',to:'2026-11-03',possibleDays:3});
 assert.match(sk.variables.storm.leads.prev_evening.storm.hazards.hail.label,/reports only/);
});

// ---------- Private access ----------
const req=(h={})=>new Request('https://x.example/api/engine',{headers:h});
const TOKEN='t'.repeat(40);
test('raw engine routes are private: fails closed, Bearer header only, constant-time check, nothing echoed',async()=>{
 assert.deepEqual([...RESTRICTED_PATHS].sort(),['/api/engine','/api/engine/day','/api/engine/issue','/api/engine/matched']);
 assert.ok(!RESTRICTED_PATHS.includes('/api/engine/skill'),'aggregate skill report stays public');
 assert.equal(await engineAuthorised(req({authorization:'Bearer '+TOKEN}),{}),false,'no secret configured: refused');
 assert.equal(await engineAuthorised(req({authorization:'Bearer short'}),{ENGINE_API_TOKEN:'short'}),false,'secret shorter than '+MIN_TOKEN_LENGTH+': refused');
 assert.equal(await engineAuthorised(req(),{ENGINE_API_TOKEN:TOKEN}),false,'no header');
 assert.equal(await engineAuthorised(req({authorization:'Bearer '+TOKEN+'x'}),{ENGINE_API_TOKEN:TOKEN}),false,'wrong token');
 assert.equal(await engineAuthorised(req({authorization:TOKEN}),{ENGINE_API_TOKEN:TOKEN}),false,'not a Bearer header');
 assert.equal(await engineAuthorised(new Request('https://x.example/api/engine?token='+TOKEN),{ENGINE_API_TOKEN:TOKEN}),false,'never from the URL');
 assert.equal(await engineAuthorised(req({authorization:'Bearer '+TOKEN}),{ENGINE_API_TOKEN:TOKEN}),true);
 const res=restrictedResponse();const body=await res.text();
 assert.equal(res.status,401);assert.match(res.headers.get('www-authenticate'),/^Bearer/);assert.equal(res.headers.get('cache-control'),'no-store');
 assert.ok(!/ENGINE_API_TOKEN|configured|secret/i.test(body),'the response does not reveal configuration');
 const src=readFileSync(new URL('../index.js',import.meta.url),'utf8');
 const gate=src.indexOf('RESTRICTED_PATHS.includes(path)&&!(await engineAuthorised');
 for(const p of ["path==='/api/engine/matched'","path==='/api/engine/day'","path==='/api/engine/issue'","path==='/api/engine')"])assert.ok(gate>0&&gate<src.indexOf(p),'gate precedes '+p);
 assert.ok(!/ENGINE_API_TOKEN\s*[:=]\s*['"]/.test(src)&&!/ENGINE_API_TOKEN/.test(readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8')),'no credential in code or config');
});

test('versioned correction: version-1 rows (possibly stored early by v0.17.0) stay untouched and are never read',async()=>{
 const {db,env}=await seeded('toowoomba','2026-12-01',4);
 db.raw.prepare("INSERT INTO engine_verification(area,day_aest,variable,lead,score_version,status,issue_run_id,issue_utc,lead_hours,station,observed_json,sources_json,exclusions_json,computed_utc) VALUES('toowoomba','2026-12-03','tmax','prev_evening',1,'complete','toowoomba|2026-12-02T18:00',NULL,12,'toowoomba','{\"value\":1,\"status\":\"ok\"}','{\"engine\":{\"value\":1,\"status\":\"ok\"}}','{}','2026-12-04T02:30:00Z')").run();
 await job(env,'2026-12-06');
 const rows=db.raw.prepare("SELECT score_version,status FROM engine_verification WHERE day_aest='2026-12-03' AND variable='tmax' AND lead='prev_evening' ORDER BY score_version").all();
 assert.deepEqual(rows.map(r=>r.score_version),[1,2],'the old row is kept; a version-2 record is added');
 assert.throws(()=>db.raw.prepare('UPDATE engine_verification SET status=1 WHERE score_version=1').run(),/immutable/);
 const { skillReport }=await import('../engine-skill.js');
 const s=await skillReport(env,{area:'toowoomba',days:'30'},at('2026-12-06','12:30'));
 assert.ok(s.archive.verification_records>0&&db.raw.prepare('SELECT COUNT(*) n FROM engine_verification WHERE score_version=2').get().n===s.archive.verification_records,'reports read version 2 only');
});
