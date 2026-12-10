// Stage 1 independent engine (shadow mode): combination rules, immutable archive, isolation from BOM
// forecasts, idempotency, failure handling and the feature switch. No network: every upstream is mocked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { d1 } from './d1-sqlite.js';
import { median, circularMedian, directionSpread, combineHours, thunderClasses, buildSnapshot, MIN_MODELS, ENGINE_VERSION } from '../engine-core.js';
import { runEngine, engineReport, engineMode, issueSlot, ENGINE_SLOTS, ENGINE_FIELDS, ENGINE_AREAS } from '../engine.js';
import * as severe from '../severe.js';
import * as models from '../severe-models.js';
import { pointHours, alignedConsensus, persistentLevel, maxLevel, blockOf, HAZARDS } from '../severe-core.js';

const ISSUE=Date.parse('2026-11-17T20:00:00Z');          // 06:00 AEST Wed 18 Nov
const MODELS=['ecmwf_ifs025','ncep_gfs_seamless','dwd_icon_global','ukmo_global_deterministic_10km'];
function hourly(fields,fn,start='2026-11-18T00:00'){
 const h={time:[]};
 for(let i=0;i<72;i++){
  const t=new Date(Date.parse(start+':00Z')+i*3600000).toISOString().slice(0,16);h.time.push(t);
  const hh=Number(t.slice(11,13));
  for(const f of fields)(h[f]??=[]).push(fn(f,hh,i));
 }
 return h;
}
// Afternoon instability; each model shifts temperature, rain and wind so medians and ranges are testable.
function value(f,hh,{dt=0,rain=1,dir=80,blank=[]}={}){
 if(blank.includes(f))return null;
 const aft=hh>=12&&hh<=19;
 const base={temperature_2m:(aft?30:18)+dt,relative_humidity_2m:aft?45:80,dew_point_2m:16,precipitation:aft?1.0*rain:0,cloud_cover:aft?70:20,
  cape:aft?1800:150,convective_inhibition:-30,lifted_index:aft?-5:1,freezing_level_height:4300,wind_speed_10m:12+dt,wind_direction_10m:dir,
  wind_gusts_10m:35+dt,total_column_integrated_water_vapour:40,
  temperature_850hPa:18,temperature_700hPa:6,temperature_600hPa:-2,temperature_500hPa:-11,dew_point_850hPa:12,dew_point_700hPa:-2,
  geopotential_height_850hPa:1500,geopotential_height_700hPa:3150,geopotential_height_600hPa:4400,geopotential_height_500hPa:5850,geopotential_height_400hPa:7550,
  wind_speed_850hPa:30,wind_direction_850hPa:300,wind_speed_700hPa:45,wind_direction_700hPa:280,wind_speed_500hPa:65,wind_direction_500hPa:270,
  wind_speed_400hPa:80,wind_direction_400hPa:270,wind_speed_300hPa:95,wind_direction_300hPa:270,vertical_velocity_700hPa:0.1,vertical_velocity_500hPa:0.1};
 return base[f]??null;
}
const SPEC={ecmwf_ifs025:{dt:0,rain:1,dir:80},ncep_gfs_seamless:{dt:2,rain:0,dir:90},dwd_icon_global:{dt:-1,rain:2,dir:70},ukmo_global_deterministic_10km:{dt:1,rain:1,dir:350,blank:['lifted_index','freezing_level_height','total_column_integrated_water_vapour']}};
function mockFetch({spec=SPEC,metaAvailAfterIssue=[],bomForecastBody='<product>storms</product>',obsTimeUtc='2026-11-17T19:30:00Z'}={}){
 const calls=[];
 globalThis.fetch=async(input)=>{
  const url=new URL(String(input));calls.push(url.href);
  const send=(body,status=200)=>new Response(typeof body==='string'?body:JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
  if(url.pathname.endsWith('/static/meta.json')){
   const name=url.pathname.split('/')[2];
   const after=metaAvailAfterIssue.some(m=>name.startsWith(m.split('_')[0]));
   return send({last_run_initialisation_time:ISSUE/1000-7*3600,last_run_availability_time:after?ISSUE/1000+3600:ISSUE/1000-3*3600});
  }
  if(url.hostname==='api.open-meteo.com'){
   const m=url.searchParams.get('models'),s=spec[m];
   if(!s)return send({error:true,reason:'down'},503);
   const n=url.searchParams.get('latitude').split(',').length,fields=url.searchParams.get('hourly').split(',');
   return send(Array.from({length:n},()=>({latitude:-27.55,longitude:151.95,elevation:690,hourly:hourly(fields,(f,hh)=>value(f,hh,s))})));
  }
  // BOM forecast products: the engine must never ask for these.
  if(/IDQ1129[05]|IDQ1129/.test(url.href))return send(bomForecastBody);
  // BOM observations (allowed as observed context).
  if(/\/fwo\/IDQ60[89]01\//.test(url.pathname))return send({observations:{data:[{aifstime_utc:obsTimeUtc.replace(/[-:T]/g,'').slice(0,14),air_temp:17.5,rel_hum:82,dewpt:14.4,wind_dir:'E',wind_spd_kmh:9,gust_kmh:15,rain_trace:'0.0',press_msl:1015.2,name:'Toowoomba',lat:-27.54,lon:151.91}]}});
  return new Response('not found',{status:404});
 };
 return calls;
}
const env=(extra={})=>({WEATHER_DB:d1(),ENGINE_MODE:'shadow',...extra});
// Both areas, as two scheduled invocations (06:00 Toowoomba, 06:30 Mooloolah).
async function runBoth(e,nowMs=ISSUE){
 const a=await runEngine(e,{retryDelayMs:0,scheduledMs:ISSUE,slot:40,nowMs});const b=await runEngine(e,{retryDelayMs:0,scheduledMs:ISSUE+1800000,slot:41,nowMs:nowMs+1800000});
 return {status:a.status===b.status?a.status:'mixed',results:[...(a.results||[]),...(b.results||[])]};
}

test('robust statistics: median, circular median and spread',()=>{
 assert.equal(median([3,1,2]),2);assert.equal(median([4,1,3,2]),2.5);assert.equal(median([null,5]),5);assert.equal(median([]),null);
 assert.equal(circularMedian([350,10,20]),10,'across north');assert.equal(directionSpread([350,10]),20);
 assert.equal(MIN_MODELS,2);
});

test('hourly combination: median, model range, count, rain agreement; only hours after issue, up to 48 h',()=>{
 const ms=Object.fromEntries(MODELS.map(m=>[m,{hourly:hourly(['temperature_2m','precipitation','wind_direction_10m','relative_humidity_2m','dew_point_2m','wind_speed_10m','wind_gusts_10m','cloud_cover'],(f,hh)=>value(f,hh,SPEC[m]))}]));
 const rows=combineHours(ms,ISSUE);
 assert.equal(rows.length,48);
 assert.ok(rows.every(r=>Date.parse(r.valid_utc)>ISSUE&&Date.parse(r.valid_utc)<=ISSUE+48*3600000));
 const noon=rows.find(r=>r.valid_aest==='2026-11-18T13:00');
 assert.equal(noon.temp,30.5,'median of 30, 32, 29, 31');assert.equal(noon.temp_lo,29);assert.equal(noon.temp_hi,32);assert.equal(noon.temp_n,4);
 assert.equal(noon.rain_models,3,'GFS dry');assert.equal(noon.lead_h,7);
 assert.equal(noon.dir,80);assert.equal(noon.dir_spread,100);
});

test('missing values: an hour with one model has no combined value; the missing model is named',()=>{
 const one={ecmwf_ifs025:{hourly:hourly(['temperature_2m'],()=>20)},ncep_gfs_seamless:{hourly:hourly(['temperature_2m'],()=>null)}};
 const r=combineHours(one,ISSUE)[0];
 assert.equal(r.temp,null);assert.equal(r.temp_n,1);assert.deepEqual(r.models_missing,['ncep_gfs_seamless']);
});

test('thunderstorm classes reuse the severe engine rules exactly',()=>{
 const pts=m=>[0,1,2].map(()=>({hourly:hourly(models.FIELDS,(f,hh)=>value(f,hh,SPEC[m])),elevation:690}));
 const analyses=MODELS.map(m=>({model:m,perPointHourly:pts(m)}));
 const t=thunderClasses(analyses,ISSUE);
 assert.equal(t.status,'ok');assert.equal(t.models_used,4);
 // Same result computed directly from severe-core.
 const from='2026-11-18T07:00',to='2026-11-20T07:00';
 const cons=alignedConsensus(analyses.map(a=>a.perPointHourly.map(p=>pointHours(p.hourly,p.elevation,from,to))));
 const b='2026-11-18T12:00';
 const direct=maxLevel(cons.map(pt=>persistentLevel(pt.filter(x=>blockOf(x.time_aest)===b).map(x=>x.levels.development))));
 assert.equal(t.blocks.find(x=>x.block_start_aest===b).levels.development,direct);
 assert.ok(direct>=1,'afternoon instability is recognised');
 assert.deepEqual(Object.keys(t.blocks[0].levels),HAZARDS);
});

test('snapshot: fewer than two models stores no forecast; a model published after issue is excluded; late observations dropped',()=>{
 const inputs=Object.fromEntries(MODELS.map(m=>[m,{status:'unavailable',reason:'down',run:{}}]));
 inputs.ecmwf_ifs025={status:'ok',run:{run_init_utc:'2026-11-17T12:00:00.000Z',available_utc:'2026-11-17T18:00:00.000Z'},centre:{hourly:hourly(['temperature_2m'],()=>20)}};
 const s=buildSnapshot({area:'toowoomba',issueMs:ISSUE,issueSlot:'2026-11-18T06:00',inputs,observation:{observed_utc:'2026-11-17T20:30:00Z'}});
 assert.equal(s.status,'insufficient_models');assert.equal(s.hours.length,0);assert.equal(s.observation_at_issue,null,'observation after issue is not kept');
 inputs.ncep_gfs_seamless={status:'ok',run:{available_utc:'2026-11-17T21:00:00.000Z'},centre:{hourly:hourly(['temperature_2m'],()=>22)}};
 const s2=buildSnapshot({area:'toowoomba',issueMs:ISSUE,issueSlot:'2026-11-18T06:00',inputs});
 assert.equal(s2.models.find(m=>m.model==='ncep_gfs_seamless').status,'excluded_published_after_issue');
 assert.equal(s2.status,'insufficient_models');
});

test('engine module never imports the BOM forecast module (static import graph)',()=>{
 const seen=new Set(),stack=['engine.js'];
 while(stack.length){const f=stack.pop();if(seen.has(f))continue;seen.add(f);
  const src=readFileSync(new URL('../'+f,import.meta.url),'utf8');
  const dir=f.includes('/')?f.slice(0,f.lastIndexOf('/')+1):'';
  for(const m of src.matchAll(/^import[^'"]*['"](\.{1,2}\/[^'"]+)['"]/gm)){ // resolve relative to the importing file
   const outp=[];for(const x of (dir+m[1]).split('/')){if(x==='.'||x==='')continue;if(x==='..')outp.pop();else outp.push(x);}stack.push(outp.join('/'));}}
 for(const banned of ['bomforecast.js','baseline.js','verify-pairs.js','glance.js','severe.js','outlook.js','localwarnings.js'])assert.ok(!seen.has(banned),banned+' reachable from engine.js');
 assert.ok(seen.has('severe-core.js')&&seen.has('severe-models.js'),'reuses the severe engine rules and inputs');
});

test('runtime: the engine never requests BOM forecast products, and BOM content cannot change its output',async()=>{
 const runs=[];
 for(const body of ['<product>Thunderstorms likely. Severe.</product>','<product>Fine and sunny.</product>']){
  const calls=mockFetch({bomForecastBody:body});const e=env();
  const r=await runBoth(e);
  assert.equal(r.status,'done');
  assert.ok(!calls.some(u=>/IDQ1129|bom-forecast|\/places\/qld\//.test(u)),'no BOM forecast request');
  const rep=await engineReport(e,{area:'toowoomba'});
  runs.push(JSON.stringify({days:rep.runs[0].days,hours:rep.runs[0].hours,text:rep.runs[0].text}));
  assert.ok(!/bom/i.test(JSON.stringify(rep.runs[0].days)+JSON.stringify(rep.runs[0].text)));
 }
 assert.equal(runs[0],runs[1]);
});

test('archive: immutable snapshot with issue/valid times, run ids, input timestamps and engine version',async()=>{
 mockFetch();const e=env();
 const r=await runBoth(e);
 assert.deepEqual(r.results.map(x=>x.status),['ok','ok']);
 const rep=await engineReport(e,{area:'mooloolah'});
 const run=rep.runs[0];
 assert.equal(run.issue_slot_aest,'2026-11-18T06:30');assert.equal(run.issue_utc,new Date(ISSUE+1800000).toISOString());assert.equal(run.engine_version,ENGINE_VERSION);
 assert.equal(run.models.length,4);
 for(const m of run.models){assert.ok(m.run_init_utc);assert.ok(m.run_available_utc);assert.ok(m.data_fetched_utc);assert.ok(Date.parse(m.run_available_utc)<=Date.parse(run.issue_utc));}
 assert.deepEqual(run.models.find(m=>m.model==='ukmo_global_deterministic_10km').missing_fields.sort(),['freezing_level_height','lifted_index','total_column_integrated_water_vapour']);
 assert.equal(run.hours.length,48);assert.ok(run.hours.every(h=>h.lead_h>0&&h.lead_h<=48));
 assert.equal(Object.keys(run.hours[0].per_model).length,4,'each model value is kept for matched comparisons later');
 assert.ok(run.inputs.observation_at_issue&&Date.parse(run.inputs.observation_at_issue.observed_utc)<=Date.parse(run.issue_utc));
 assert.match(rep.label,/shadow mode.*Not an official forecast/);
 assert.match(run.text[0].heading,/\(from 7 am\)/);assert.match(run.text[run.text.length-1].heading,/\(until 6 am\)/);
 assert.match(run.text[0].text,/models \d+–\d+ °C/);
 assert.throws(()=>e.WEATHER_DB.raw.prepare("UPDATE engine_hours SET temp=99").run(),/immutable/);
 assert.throws(()=>e.WEATHER_DB.raw.prepare("DELETE FROM engine_runs").run(),/immutable/);
});

test('idempotent: a repeated or overlapping run for the same slot stores one snapshot only',async()=>{
 mockFetch();const e=env();
 await Promise.all([runEngine(e,{retryDelayMs:0,scheduledMs:ISSUE,slot:40,nowMs:ISSUE}),runEngine(e,{retryDelayMs:0,scheduledMs:ISSUE,slot:40,nowMs:ISSUE+60000})]);
 const again=await runEngine(e,{retryDelayMs:0,scheduledMs:ISSUE,slot:40,nowMs:ISSUE+120000});
 assert.deepEqual(again.results.map(x=>x.status),['already_stored']);
 const db=e.WEATHER_DB.raw;
 assert.equal(db.prepare('SELECT COUNT(*) n FROM engine_runs').get().n,1);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM engine_hours').get().n,48,'48 hours, none mixed between overlapping runs');
});

test('a model that fails first time is retried once; a run published during the pause is not used',async()=>{
 // The first two GFS requests fail (the request's own retry included), so the engine's retry pass is needed.
 let fails=2;mockFetch();const inner=globalThis.fetch;
 globalThis.fetch=async(input)=>{const u=String(input);if(fails>0&&u.includes('models=ncep_gfs_seamless')){fails--;return new Response('busy',{status:503});}return inner(input);};
 const e=env();
 const r=await runEngine(e,{retryDelayMs:0,scheduledMs:ISSUE,slot:40,nowMs:ISSUE});
 assert.equal(r.results[0].status,'ok','GFS recovered on retry');
 const run=(await engineReport(e)).runs[0];
 const gfs=run.models.find(m=>m.model==='ncep_gfs_seamless');
 assert.equal(gfs.retried,true);
 // 0.19.1: the first attempt's failure is kept with the recovered model (diagnostics only).
 assert.equal(gfs.first_attempt_kind,'server_error_5xx',JSON.stringify(gfs));assert.match(gfs.first_attempt_reason,/503/);
 assert.equal(gfs.attempts,2);assert.ok(Number.isFinite(gfs.retry_elapsed_ms));
 assert.equal(run.models.find(m=>m.model==='ecmwf_ifs025').first_attempt_reason,undefined,'nothing added to models that succeeded first time');
 const e2=env();mockFetch({metaAvailAfterIssue:['dwd_icon_global']});
 const r2=await runEngine(e2,{retryDelayMs:0,scheduledMs:ISSUE,slot:40,nowMs:ISSUE});
 assert.equal(r2.results[0].status,'partial');
 assert.equal((await engineReport(e2)).runs[0].models.find(m=>m.model==='dwd_icon_global').status,'excluded_published_after_issue');
});

test('engine requests use a longer timeout and do not skip hosts marked slow by app requests',async()=>{
 const { ENGINE_FETCH } = await import('../engine.js');
 assert.equal(ENGINE_FETCH.skipIfSlow,false);assert.equal(ENGINE_FETCH.markSlowOnTimeout,false);assert.ok(ENGINE_FETCH.timeoutMs>=15000);assert.equal(ENGINE_FETCH.retries,1);
 assert.equal(issueSlot(Date.parse('2026-11-17T23:14:00Z'),5,{anySlot:true}),'2026-11-18T09:00','staging slots are whole half hours');
});

test('missing or failed models are reported; total failure stores a visible gap and never throws',async()=>{
 mockFetch({spec:{ecmwf_ifs025:SPEC.ecmwf_ifs025,dwd_icon_global:SPEC.dwd_icon_global}});const e=env();
 const r=await runEngine(e,{retryDelayMs:0,scheduledMs:ISSUE,slot:16,nowMs:ISSUE});
 assert.equal(r.results[0].status,'partial');assert.deepEqual(r.results[0].missing.sort(),['ncep_gfs_seamless','ukmo_global_deterministic_10km']);
 globalThis.fetch=async()=>{throw new Error('network down');};
 const e2=env();
 const r2=await runBoth(e2);
 assert.deepEqual(r2.results.map(x=>x.status),['insufficient_models','insufficient_models']);
 assert.equal(e2.WEATHER_DB.raw.prepare('SELECT COUNT(*) n FROM engine_hours').get().n,0);
 const broken={WEATHER_DB:{prepare(){throw new Error('D1 down');},batch(){throw new Error('D1 down');}},ENGINE_MODE:'shadow'};
 const r3=await runEngine(broken,{retryDelayMs:0,scheduledMs:ISSUE,slot:40});
 assert.equal(r3.status,'migration_failed');
});

test('feature switch: off by default, shadow only, visible runs as shadow; engine slots only',async()=>{
 assert.equal(engineMode({}).mode,'off');assert.equal(engineMode({ENGINE_MODE:'nonsense'}).mode,'off');
 assert.equal(engineMode({ENGINE_MODE:'shadow'}).mode,'shadow');
 const v=engineMode({ENGINE_MODE:'visible'});assert.equal(v.mode,'shadow');assert.match(v.note,/not permitted/);
 const calls=mockFetch();
 assert.equal((await runEngine({WEATHER_DB:d1(),ENGINE_MODE:'off'},{scheduledMs:ISSUE,slot:40})).status,'off');
 assert.equal((await runEngine(env(),{retryDelayMs:0,scheduledMs:ISSUE,slot:39})).status,'not_an_engine_slot','never in the 05:30 archive slot');
 assert.equal(calls.length,0,'nothing fetched when off or outside its slots');
 assert.deepEqual(Object.keys(ENGINE_SLOTS).map(Number).sort((a,b)=>a-b),[16,17,40,41]);
 for(const busy of [1,2,3,27,39])assert.ok(!ENGINE_SLOTS[busy],'slot '+busy+' belongs to existing jobs');
 assert.equal(issueSlot(Date.parse('2026-11-18T08:00:00Z'),16),'2026-11-18T18:00');
 assert.equal(issueSlot(Date.parse('2026-11-18T08:30:00Z'),17),'2026-11-18T18:30');
 assert.equal((await engineReport({WEATHER_DB:d1(),ENGINE_MODE:'off'})).status,'disabled');
 assert.equal((await engineReport(env(),{area:'brisbane'})).status,'invalid_area');
 assert.equal((await engineReport(env())).status,'no_runs_yet');
 assert.deepEqual(Object.keys(ENGINE_AREAS),['toowoomba','mooloolah']);
 const cfg=readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8');
 assert.match(cfg,/"ENGINE_MODE":\s*"shadow"/,'Stage 1 deploys in shadow mode');
});

test('existing severe engine interface is unchanged by the refactor',()=>{
 assert.equal(severe.SAMPLING,models.SAMPLING);assert.equal(severe.FIELDS,models.FIELDS);
 assert.equal(severe.SEVERE_MODELS,models.SEVERE_MODELS);assert.equal(severe.runInfo,models.runInfo);
 assert.equal(typeof severe.severeAssessment,'function');
 assert.ok(ENGINE_FIELDS.length===models.FIELDS.length-models.MOISTURE_EXTRA.length+2,'engine adds humidity and cloud only, and does not take the shadow-diagnostic moisture fields');
});

