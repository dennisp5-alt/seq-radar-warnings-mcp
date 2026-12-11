// Stage 2 of the independent engine: BOM forecasts archived as issued, the Nambour station, matched
// verification records over identical periods, immutability and independence from the engine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { d1 } from './d1-sqlite.js';
import { migrate, ARCHIVE_STATIONS } from '../archive.js';
import { STATIONS, stationFor } from '../observations.js';
import { captureBaseline, baselineRows, matchedRecords, BASELINE_AREAS } from '../baseline.js';
import { windows, observedDay, forecastDay, seriesFromRun, bomAt, matchedDay } from '../verify-pairs.js';

const MS_H=3600000;
const MODELS=['ecmwf_ifs025','ncep_gfs_seamless','dwd_icon_global','ukmo_global_deterministic_10km'];
function precisXml({issue='2026-11-17T16:20:00+10:00',town='Toowoomba',aac='QLD_PT021',max=26,chance='40%',range='0 to 2 mm',precis='Possible shower.'}={}){
 const day=(i,d)=>`<forecast-period index="${i}" start-time-local="${d}T00:00:00+10:00" end-time-local="${d}T23:59:59+10:00" start-time-utc="x" end-time-utc="y">
 <element type="forecast_icon_code">11</element>${i?'<element type="air_temperature_minimum" units="Celsius">14</element>':''}
 <element type="air_temperature_maximum" units="Celsius">${max+i}</element><element type="precipitation_range">${range}</element>
 <text type="precis">${precis}</text><text type="probability_of_precipitation">${chance}</text></forecast-period>`;
 return `<?xml version="1.0"?><product><amoc><issue-time-local tz="EST">${issue}</issue-time-local><next-routine-issue-time-local tz="EST">2026-11-18T04:20:00+10:00</next-routine-issue-time-local></amoc>
<forecast><area aac="${aac}" description="${town}" type="location" parent-aac="QLD_PW013">${day(0,'2026-11-17')}${day(1,'2026-11-18')}${day(2,'2026-11-19')}${day(3,'2026-11-20')}</area>
<area aac="QLD_PT136" description="Nambour" type="location" parent-aac="QLD_PW015">${day(0,'2026-11-17')}${day(1,'2026-11-18')}</area></forecast></product>`;
}
function mockBom(state){
 const calls=[];
 globalThis.fetch=async(input)=>{const u=String(input);calls.push(u);
  if(state.fail)return new Response('busy',{status:503});
  if(u.includes('IDQ11295'))return new Response(precisXml(state));
  if(u.includes('IDQ10606'))return new Response(`<product><forecast><area aac="QLD_PW013" description="Darling Downs and Granite Belt" type="public-district" parent-aac="QLD_FA001">
<forecast-period index="0" start-time-local="2026-11-18T00:00:00+10:00" end-time-local="2026-11-19T00:00:00+10:00"><text type="forecast">Mostly sunny. Winds east to northeasterly 15 to 25 km/h.</text><text type="fire_danger">Moderate</text></forecast-period>
</area></forecast></product>`);
  if(u.includes('IDQ11290'))throw new Error('IDQ11290 is the coastal waters product and must not be requested');
  return new Response('x',{status:404});};
 return calls;
}

test('migration 5 adds Stage 2 tables only; earlier tables and records are untouched',async()=>{
 const db=d1();
 await migrate(db);
 db.raw.prepare("INSERT INTO obs_records(station,time_utc,temperature_c,source,fetched_utc,flags) VALUES('toowoomba','2026-11-16T00:00:00Z',21.5,'BOM','2026-11-16T00:05:00Z','[]')").run();
 const before=db.raw.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all().map(r=>r.name);
 const again=await migrate(db);
 assert.deepEqual(again.applied,[]);assert.equal(again.current,15);
 assert.equal(db.raw.prepare('SELECT temperature_c t FROM obs_records').get().t,21.5,'existing observation kept');
 for(const t of ['bom_forecasts','baseline_log','verification_stations','engine_runs','obs_records','forecast_points'])assert.ok(before.includes(t),t);
 const st=db.raw.prepare('SELECT * FROM verification_stations ORDER BY area').all();
 assert.deepEqual(st.map(s=>[s.area,s.wmo,s.distance_km]),[['mooloolah','95572',13.6],['toowoomba','95551',4.5]]);
 assert.match(st[0].note,/14 km north/);assert.match(st[0].units_json,/mm since 09:00 AEST/);
});

test('Nambour (95572) is archived with the other stations, for Mooloolah Valley',()=>{
 assert.ok(ARCHIVE_STATIONS.includes('nambour'));
 assert.equal(STATIONS.nambour.station,'95572');assert.equal(stationFor('nambour').product,'IDQ60801');
 assert.equal(BASELINE_AREAS.mooloolah.station,'nambour');assert.equal(BASELINE_AREAS.toowoomba.station_wmo,'95551');
});

test('BOM forecast archived as issued: issue time, days, temperatures, rain chance and amounts, wording',async()=>{
 mockBom({});const env={WEATHER_DB:d1()};
 const r=await captureBaseline(env,{area:'toowoomba',slotAest:'2026-11-17T18:00',nowMs:Date.parse('2026-11-17T08:00:30Z')});
 assert.equal(r.status,'stored');assert.equal(r.rows_new,3);assert.equal(r.bom_issue_utc,'2026-11-17T06:20:00.000Z');
 const rows=env.WEATHER_DB.raw.prepare('SELECT * FROM bom_forecasts ORDER BY day_aest').all();
 assert.deepEqual(rows.map(x=>x.day_aest),['2026-11-17','2026-11-18','2026-11-19']);
 assert.equal(rows[1].max_c,27);assert.equal(rows[1].min_c,14);assert.equal(rows[0].min_c,null,'not given, not zero');
 assert.equal(rows[1].chance_of_rain_percent,40);assert.equal(rows[1].rain_min_mm,0);assert.equal(rows[1].rain_max_mm,2);assert.equal(rows[1].rain_range_text,'0 to 2 mm');
 assert.equal(rows[1].precis,'Possible shower.');assert.equal(rows[1].bom_aac,'QLD_PT021');assert.equal(rows[1].district_aac,'QLD_PW013');assert.equal(rows[1].bom_issue_local,'2026-11-17T16:20:00+10:00');
 assert.equal(rows[1].district_text,'Mostly sunny. Winds east to northeasterly 15 to 25 km/h.','district wording from IDQ10606');assert.equal(rows[0].district_text,null,'no district period for that day: null, not invented');
 assert.match(rows[1].source,/IDQ10606/);
 assert.equal(rows[1].captured_utc,'2026-11-17T08:00:30.000Z');assert.equal(rows[1].capture_slot_aest,'2026-11-17T18:00');
 const m=await captureBaseline({WEATHER_DB:env.WEATHER_DB},{area:'mooloolah',slotAest:'2026-11-17T18:30'});
 assert.equal(m.status,'stored');
 assert.equal(env.WEATHER_DB.raw.prepare("SELECT bom_town FROM bom_forecasts WHERE area='mooloolah' LIMIT 1").get().bom_town,'Nambour');
});

test('a BOM forecast is stored once per issue and can never be changed or deleted',async()=>{
 const st={};mockBom(st);const env={WEATHER_DB:d1()};
 await captureBaseline(env,{area:'toowoomba',slotAest:'2026-11-17T18:00'});
 st.max=40;st.precis='Changed later.';                       // same issue time, different content: ignored
 const again=await captureBaseline(env,{area:'toowoomba',slotAest:'2026-11-18T06:00'});
 assert.equal(again.status,'unchanged');
 assert.equal(env.WEATHER_DB.raw.prepare("SELECT max_c FROM bom_forecasts WHERE day_aest='2026-11-18'").get().max_c,27);
 st.issue='2026-11-18T04:20:00+10:00';                       // a new issue is a new record
 assert.equal((await captureBaseline(env,{area:'toowoomba',slotAest:'2026-11-18T06:00'})).status,'stored');
 assert.equal(env.WEATHER_DB.raw.prepare("SELECT COUNT(DISTINCT bom_issue_utc) n FROM bom_forecasts").get().n,2);
 assert.throws(()=>env.WEATHER_DB.raw.prepare('UPDATE bom_forecasts SET max_c=1').run(),/immutable/);
 assert.throws(()=>env.WEATHER_DB.raw.prepare('DELETE FROM bom_forecasts').run(),/immutable/);
 const log=env.WEATHER_DB.raw.prepare('SELECT status FROM baseline_log ORDER BY id').all().map(x=>x.status);
 assert.deepEqual(log,['stored','unchanged','stored']);
});

test('BOM unavailable or unreadable: logged, nothing stored, never throws',async()=>{
 mockBom({fail:true});const env={WEATHER_DB:d1()};
 const r=await captureBaseline(env,{area:'toowoomba',slotAest:'2026-11-17T18:00'});
 assert.equal(r.status,'bom_unavailable');
 assert.equal(env.WEATHER_DB.raw.prepare('SELECT COUNT(*) n FROM bom_forecasts').get().n,0);
 assert.throws(()=>baselineRows('toowoomba',{issued_local:'garbage',days:[{}]},{capturedMs:0,slotAest:'x'}),/issue time/);
});

test('independence: the engine cannot reach the baseline or BOM forecast modules, and the baseline never writes engine records',async()=>{
 const seen=new Set(),stack=['engine.js'];
 while(stack.length){const f=stack.pop();if(seen.has(f))continue;seen.add(f);
  const src=readFileSync(new URL('../'+f,import.meta.url),'utf8');
  const dir=f.includes('/')?f.slice(0,f.lastIndexOf('/')+1):'';
  for(const m of src.matchAll(/^import[^'"]*['"](\.{1,2}\/[^'"]+)['"]/gm)){ // resolve relative to the importing file
   const parts=(dir+m[1]).split('/'),outp=[];for(const x of parts){if(x==='.'||x==='')continue;if(x==='..')outp.pop();else outp.push(x);}stack.push(outp.join('/'));}}
 for(const banned of ['baseline.js','bomforecast.js','verify-pairs.js'])assert.ok(!seen.has(banned),banned+' reachable from engine.js');
 const idx=readFileSync(new URL('../index.js',import.meta.url),'utf8');
 const base=readFileSync(new URL('../baseline.js',import.meta.url),'utf8');
 assert.doesNotMatch(base,/(INSERT|UPDATE|DELETE)[^`'"]*engine_/i,'baseline writes only its own tables');
 assert.match(idx,/engine\.catch\(\(\)=>null\)\.then\(\(\)=>Promise\.all\(areas\.map\(a=>captureBaseline/,'baseline runs only after the engine has finished');
});

test('identical periods: windows and daily values for observations and forecasts',()=>{
 const w=windows('2026-11-18');
 assert.equal(new Date(w.tmax.from).toISOString(),'2026-11-17T20:00:00.000Z');assert.equal(new Date(w.tmax.to).toISOString(),'2026-11-18T11:00:00.000Z');
 assert.equal(new Date(w.tmin.from).toISOString(),'2026-11-17T11:00:00.000Z');assert.equal(new Date(w.tmin.to).toISOString(),'2026-11-17T23:00:00.000Z');
 assert.equal(new Date(w.rain.from).toISOString(),'2026-11-17T14:00:00.000Z');
 // Half-hourly observations: 18 °C overnight, 28 °C peak at 15:00, 0.4 mm of rain from 14:00.
 const obs=[];
 for(let t=Date.parse('2026-11-17T09:00:00Z');t<=Date.parse('2026-11-18T15:00:00Z');t+=1800000){
  const h=new Date(t+10*MS_H).getUTCHours();
  obs.push({time_utc:new Date(t).toISOString(),temperature_c:h>=6&&h<21?20+(h===15?8:2):18-(h===4?2:0),flags:'[]',
   rain_since_9am_mm:t>=Date.parse('2026-11-18T04:00:00Z')&&t<Date.parse('2026-11-17T23:00:00Z')+24*MS_H?0.4:0});
 }
 const o=observedDay(obs,'2026-11-18',Date.parse('2026-11-19T01:00:00Z'));
 assert.equal(o.tmax.value,28);assert.equal(o.tmin.value,16);
 assert.equal(o.rain.status,'ok');assert.equal(o.rain.value,0.4);assert.equal(o.rain.rain_day,true);
 assert.equal(observedDay(obs,'2026-11-18',Date.parse('2026-11-18T05:00:00Z')).tmax.status,'pending');
 assert.equal(observedDay(obs.filter((_,i)=>i%5===0),'2026-11-18',Date.parse('2026-11-19T01:00:00Z')).tmax.status,'insufficient','thin coverage is not a value');
 // Hourly forecast covering the same windows.
 const hours=[];for(let t=Date.parse('2026-11-17T08:00:00Z');t<=Date.parse('2026-11-19T08:00:00Z');t+=MS_H){const h=new Date(t+10*MS_H).getUTCHours();hours.push({valid_utc:new Date(t).toISOString(),temp:h===15?27:h===3?15:20,rain:h===12?1:0});}
 const f=forecastDay(hours,'2026-11-18',Date.parse('2026-11-17T08:00:00Z'));
 assert.equal(f.tmax.value,27);assert.equal(f.tmin.value,15);assert.equal(f.rain.value,1);
 assert.equal(forecastDay(hours,'2026-11-18',Date.parse('2026-11-17T12:00:00Z')).tmin.status,'issued_too_late','issued after the period began');
 assert.equal(forecastDay(hours.slice(0,20),'2026-11-18',Date.parse('2026-11-17T08:00:00Z')).tmax.status,'not_covered');
});

test('matched records: engine, each model, four-model mean and the BOM issue available at the same time',()=>{
 const issue='2026-11-17T08:00:42.000Z';
 const hours=[];for(let t=Date.parse('2026-11-17T09:00:00Z');t<=Date.parse('2026-11-19T08:00:00Z');t+=MS_H)
  hours.push({valid_utc:new Date(t).toISOString(),temp:21,rain:0,per_model:Object.fromEntries(MODELS.map((m,i)=>[m,[20+i,null,null,null,null,null,0.1*i,90]]))});
 const s=seriesFromRun(hours,MODELS);
 assert.equal(s.four_model_mean[0].temp,21.5);assert.equal(s.ecmwf_ifs025[0].temp,20);assert.equal(s.engine[0].temp,21);
 const partial=seriesFromRun([{...hours[0],per_model:{ecmwf_ifs025:[20,0,0,0,0,0,0,0]}}],MODELS);
 assert.equal(partial.four_model_mean[0].temp,null,'not a four-model mean without all four');
 const bom=[{day_aest:'2026-11-18',bom_issue_utc:'2026-11-17T06:20:00.000Z',max_c:27,min_c:14,day_index:1,chance_of_rain_percent:40},
  {day_aest:'2026-11-18',bom_issue_utc:'2026-11-17T18:20:00.000Z',max_c:30,min_c:15,day_index:0}];
 assert.equal(bomAt(bom,'2026-11-18',Date.parse(issue)).tmax,27,'the later BOM issue was not yet available');
 const m=matchedDay({area:'toowoomba',day:'2026-11-18',engineRuns:[{run_id:'toowoomba|2026-11-17T18:00',issue_utc:issue,hours}],bomRows:bom,obsRows:[],models:MODELS,station:{id:'toowoomba'},nowMs:Date.parse('2026-11-18T01:00:00Z')});
 const run=m.runs[0];
 assert.equal(run.lead_days,1);assert.equal(run.daily.engine.tmax.value,21);assert.equal(run.daily.four_model_mean.tmax.value,21.5);
 assert.equal(run.daily.ukmo_global_deterministic_10km.tmax.value,23);assert.equal(run.bom.tmax,27);
 assert.equal(m.observed.tmax.status,'pending');assert.match(m.note,/Scores are computed in Stage 3/);
 assert.match(m.labels.bom,/official_forecast/);assert.match(m.labels.engine,/independent_engine/);
});

test('matched records endpoint reads archived data read-only',async()=>{
 const env={WEATHER_DB:d1(),ENGINE_MODE:'shadow'};await migrate(env.WEATHER_DB);
 assert.equal((await matchedRecords(env,{area:'brisbane',day:'2026-11-18'})).status,'invalid_area');
 assert.equal((await matchedRecords(env,{area:'toowoomba',day:'18/11'})).status,'invalid_day');
 const r=await matchedRecords(env,{area:'mooloolah',day:'2026-11-18',nowMs:Date.parse('2026-11-19T02:00:00Z')});
 assert.equal(r.status,'ok');assert.equal(r.station.wmo,'95572');assert.equal(r.station.distance_km,13.6);assert.equal(r.runs.length,0);
 assert.equal(r.observed.tmax.status,'insufficient');
});
