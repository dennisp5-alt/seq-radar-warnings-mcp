// At a Glance with four models (0.18.0): UKMO added, any number of models handled, instability reported
// separately from the routine storm trigger, model disagreement named, probabilities described as what they are.
//
// Fixtures (recorded, not generated here):
//  - fixtures/glance/runs-2026-11-21-06aest.json: the four model runs the engine archived at 06:00 AEST on
//    21 Nov 2026 (ECMWF 06Z, GFS 06Z, ICON 12Z, UKMO 06Z on 20 Nov), from Open-Meteo's single-runs API by
//    tools/probe/glance-ukmo.mjs. UKMO's 1020 J/kg at Toowoomba, 15:00, matches the archived severe evidence.
//    The single-runs API has no precipitation_probability, so those values are absent (and must stay absent).
//  - fixtures/glance/open-meteo-four-model-2026-11-21.json: the live combined four-model response, same probe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { forecastGlance, buildGlance, describePart, nextHours, dayParts, GLANCE_MODELS, GLANCE_MODEL_COUNT, RULES } from '../glance.js';
import { PRECIS_URL, DISTRICT_URL } from '../bomforecast.js';
import { engineMode } from '../engine.js';

const fx=n=>JSON.parse(readFileSync(new URL('./fixtures/glance/'+n,import.meta.url),'utf8'));
const RUNS=fx('runs-2026-11-21-06aest.json');
const LIVE=fx('open-meteo-four-model-2026-11-21.json');
const IDS=Object.keys(GLANCE_MODELS);

// BOM 21 Nov wording as archived (bom_forecasts, 03:10 issue): town without storms, district with them.
const period=(i,date,inner)=>`<forecast-period index="${i}" start-time-local="${date}T${i?'00':'03'}:00:00+10:00" end-time-local="${date}T23:59:59+10:00">${inner}</forecast-period>`;
const precis=`<product><amoc><issue-time-local>2026-11-21T11:43:00+10:00</issue-time-local></amoc><forecast><area aac="QLD_PT021" description="Toowoomba" type="location" parent-aac="QLD_PW013">${period(0,'2026-11-21','<element type="air_temperature_maximum">24</element><text type="precis">Possible shower.</text><text type="probability_of_precipitation">40%</text>')}${period(1,'2026-11-22','<element type="air_temperature_maximum">25</element><text type="precis">Partly cloudy.</text><text type="probability_of_precipitation">20%</text>')}</area></forecast></product>`;
const district=`<product><amoc><issue-time-local>2026-11-21T11:43:38+10:00</issue-time-local></amoc><forecast><area aac="QLD_PW013" description="Darling Downs and Granite Belt" type="public-district">${period(0,'2026-11-21','<text type="forecast">Partly cloudy. High chance of showers over the Granite Belt, medium chance elsewhere. The chance of a thunderstorm in the afternoon and evening. Winds north to northeasterly 15 to 20 km/h.</text>')}</area></forecast></product>`;

// Routes: the combined Open-Meteo request answers with `om`; BOM with the archived wording. Counts requests.
function install(om,{bom=true}={}){
 const calls={forecast:0,ensemble:0,bom:0,urls:[]};
 globalThis.fetch=async u=>{u=String(u);calls.urls.push(u);
  if(u===PRECIS_URL){calls.bom++;return bom?new Response(precis):new Response('x',{status:503});}
  if(u===DISTRICT_URL){calls.bom++;return bom?new Response(district):new Response('x',{status:503});}
  if(u.startsWith('https://api.open-meteo.com/')){calls.forecast++;const m=new URL(u).searchParams.get('models').split(',');
   const r=typeof om==='function'?om(m):om;return r?new Response(JSON.stringify(r)):new Response('x',{status:500});}
  if(u.startsWith('https://ensemble-api.open-meteo.com/')){calls.ensemble++;return new Response('x',{status:500});}
  return new Response('x',{status:404});};
 return calls;
}
// A copy of a combined response without some models (or without some fields of one model).
const without=(resp,{models=[],fields={}}={})=>{const h={...resp.hourly};
 for(const k of Object.keys(h)){if(models.some(m=>k.endsWith('_'+m)))delete h[k];
  for(const [m,fs] of Object.entries(fields))if(fs.some(f=>k===f+'_'+m))h[k]=h[k].map(()=>null);}
 return {...resp,hourly:h};};
// 2:44 pm AEST, Saturday 21 November 2026.
const AT=Date.parse('2026-11-21T04:44:00Z');

test('four models are requested in one combined call, and every field of each is decoded',async()=>{
 assert.deepEqual(IDS,['ecmwf_ifs025','ncep_gfs_seamless','dwd_icon_global','ukmo_global_deterministic_10km']);
 assert.equal(GLANCE_MODEL_COUNT,4);
 const calls=install(LIVE);
 const g=await forecastGlance({area:'toowoomba',nowMs:Date.parse(LIVE.hourly.time[2]+':00+10:00'),useCache:false});
 assert.equal(calls.forecast,1,'one combined deterministic request');
 assert.equal(calls.ensemble,0,'no fallback when all four answered');
 const u=new URL(calls.urls.find(x=>x.startsWith('https://api.open-meteo.com/')));
 assert.equal(u.searchParams.get('models'),IDS.join(','));
 assert.equal(g.status,'ok');
 assert.deepEqual(g.models.map(m=>m.label),['ECMWF','GFS','ICON','UKMO']);
 assert.equal(g.models_expected,4);
 assert.ok(g.hourly.slice(0,24).every(r=>r.models===4),'all four models in each hour');
});

test('21 Nov 2026, 2:44 pm: instability in ECMWF and UKMO without the routine trigger is said as such (archived runs)',async()=>{
 install(RUNS);
 const g=await forecastGlance({area:'toowoomba',nowMs:AT,useCache:false});
 assert.equal(g.today.date_aest,'2026-11-21');
 const aft=g.today.parts.find(p=>p.id==='afternoon');
 assert.equal(aft.label,'Afternoon');
 assert.equal(aft.from_aest,'2026-11-21T14:00','only hours still to come');
 const c=aft.storm_check;
 assert.equal(c.status,'instability_only');
 assert.deepEqual(c.trigger_models,[],'no model has CAPE ≥ 500 with 0.5 mm in the same hour');
 assert.deepEqual(c.instability_models,['ECMWF','UKMO']);
 assert.equal(c.per_model.UKMO.cape_max,1020);
 assert.equal(aft.storms,'ECMWF and UKMO show some atmospheric instability (up to 1020 J/kg); GFS and ICON show little. The routine storm trigger (CAPE ≥ 500 J/kg with rain ≥ 0.5 mm in the same hour) is not met in any model, so thunderstorm development remains uncertain.');
 assert.ok(!/No storm ingredients|no storm/i.test(JSON.stringify(g)),'never declares ingredients absent');
 // BOM's district forecast mentions thunderstorms, and the headline says so without promising storms.
 assert.equal(g.today.storms.bom_status,'district_only');
 assert.match(g.today.explanation,/Isolated thunderstorms remain possible in the afternoon and evening: BOM mentions them and some models show atmospheric instability\. Development at this location is uncertain\./);
 // The next 12 hours carry the instability with its end time, not a storm forecast.
 assert.ok(g.next_hours.summary.some(l=>/^Some atmospheric instability in 2 of 4 models from 3 pm until about 7 pm, but the routine storm trigger is not met/.test(l)),g.next_hours.summary.join(' | '));
 // No probability is invented where the runs carry none.
 assert.equal(aft.pop_max,null);
 assert.ok(!/chance of rain/i.test(aft.rain_detail));
});

test('three models answer (UKMO missing): partial, named, and agreement still needs two models',async()=>{
 install(without(LIVE,{models:['ukmo_global_deterministic_10km']}));
 const g=await forecastGlance({area:'toowoomba',nowMs:Date.parse(LIVE.hourly.time[2]+':00+10:00'),useCache:false});
 assert.equal(g.status,'partial');
 assert.deepEqual(g.models.map(m=>m.label),['ECMWF','GFS','ICON']);
 assert.ok(g.tomorrow.agreement.lines.some(l=>l==='Only 3 of 4 models available (ECMWF, GFS, ICON).'));
 assert.equal(RULES.rain_agree_models,2,'the agreement threshold stays at two models');
});

test('UKMO with partial data: missing values stay missing, never zero',()=>{
 const t=RUNS.hourly.time;
 const series=m=>({time:t,...Object.fromEntries(['temperature_2m','precipitation','wind_speed_10m','wind_direction_10m','wind_gusts_10m','cape','relative_humidity_2m','dew_point_2m','cloud_cover','precipitation_probability'].map(f=>[f,RUNS.hourly[f+'_'+m]||null]))});
 const models=IDS.map(id=>({model:id,label:GLANCE_MODELS[id],source_kind:'deterministic',series:series(id)}));
 // The archived UKMO run has 61 of 72 hours; the gaps are null in the fixture.
 const gaps=models[3].series.temperature_2m.filter(x=>x===null).length;
 assert.ok(gaps>0);
 const row=nextHours(models,'2026-11-23T02:00',12).rows.find(r=>r.models===3);
 assert.ok(row,'an hour UKMO lacks is counted with three models, not four with a zero');
 // UKMO without CAPE: it is named, and the others decide.
 const noCape=models.map(m=>m.label==='UKMO'?{...m,series:{...m.series,cape:m.series.cape.map(()=>null)}}:m);
 const p=describePart({id:'afternoon',label:'Afternoon',from:'2026-11-21T14:00',to:'2026-11-21T18:00'},noCape);
 assert.match(p.storms,/UKMO supplied no instability data\./);
 assert.deepEqual(p.storm_check.instability_models,['ECMWF']);
 assert.match(p.storms,/^Most models show little instability, but ECMWF indicates greater atmospheric instability \(up to 500 J\/kg\)/);
});

test('UKMO deterministic unavailable: its ensemble is tried once, labelled, and its absence reported when that fails too',async()=>{
 const calls=install(m=>m.length===4?without(LIVE,{models:['ukmo_global_deterministic_10km']}):null);
 const g=await forecastGlance({area:'toowoomba',nowMs:Date.parse(LIVE.hourly.time[2]+':00+10:00'),useCache:false});
 assert.equal(calls.forecast,2,'combined request, then UKMO alone');
 assert.equal(calls.ensemble,1,'then the UKMO ensemble, once');
 assert.ok(calls.urls.some(u=>u.includes('ukmo_global_ensemble_20km')));
 assert.equal(g.models.length,3);
 assert.ok(g.errors.some(e=>/^ukmo_global_deterministic_10km:/.test(e)));
});

test('mixed CAPE and rain, and models with storm signals at different times',()=>{
 const t=Array.from({length:24},(_,k)=>'2026-11-21T'+String(k).padStart(2,'0')+':00');
 const mk=(label,f)=>({model:label,label,source_kind:'deterministic',series:{time:t,...Object.fromEntries(['temperature_2m','precipitation','cape','wind_speed_10m','wind_gusts_10m','cloud_cover','dew_point_2m','relative_humidity_2m','wind_direction_10m','precipitation_probability'].map(k=>[k,t.map(x=>f(Number(x.slice(11,13)))[k]??(k==='cape'?100:k==='precipitation'?0:20))]))}});
 const part={id:'afternoon',label:'Afternoon',from:'2026-11-21T12:00',to:'2026-11-21T24:00'};
 // Big CAPE with no rain in that hour, and rain without CAPE: instability only, never "ingredients".
 const mixed=describePart(part,[mk('ECMWF',h=>h===15?{cape:1500}:h===16?{precipitation:2}:{}),mk('GFS',()=>({})),mk('ICON',()=>({})),mk('UKMO',()=>({}))]);
 assert.equal(mixed.storm_check.status,'instability_only');
 assert.match(mixed.storms,/^Most models show little instability, but ECMWF indicates greater atmospheric instability \(up to 1500 J\/kg\)/);
 // Two models with the trigger, eight hours apart: not agreement.
 const apart=describePart(part,[mk('ECMWF',h=>h===13?{cape:900,precipitation:1}:{}),mk('GFS',()=>({})),mk('ICON',()=>({})),mk('UKMO',h=>h===21?{cape:900,precipitation:1}:{})]);
 assert.equal(apart.storms,'Some models show storm ingredients, but at different times.');
 assert.equal(apart.storm_ingredients_aest,null);
 // Rain disagreement two against two is named.
 const split=describePart(part,[mk('ECMWF',h=>h===15?{precipitation:2}:{}),mk('GFS',()=>({})),mk('ICON',()=>({})),mk('UKMO',h=>h===16?{precipitation:1.5}:{})]);
 assert.match(split.rain,/^Two models \(ECMWF and UKMO\) show showers.*; two remain mostly dry\.$/);
 // Little instability anywhere.
 const calm=describePart(part,[mk('ECMWF',()=>({})),mk('GFS',()=>({})),mk('ICON',()=>({})),mk('UKMO',()=>({}))]);
 assert.equal(calm.storms,'Current model guidance shows limited support for thunderstorm development: CAPE stays below 500 J/kg in ECMWF, GFS, ICON and UKMO at this grid point.');
 // All four with the trigger at the same time.
 const all=describePart(part,['ECMWF','GFS','ICON','UKMO'].map(l=>mk(l,h=>h===15?{cape:900,precipitation:1}:{})));
 assert.match(all.storms,/^Models agree storm ingredients are present/);
 assert.match(all.rain,/^All four models show showers or rain/);
});

test('one or two models, and none: wording fits the count; no models means no claim at all',()=>{
 const t=Array.from({length:24},(_,k)=>'2026-11-21T'+String(k).padStart(2,'0')+':00');
 const mk=label=>({model:label,label,source_kind:'deterministic',series:{time:t,precipitation:t.map(x=>x.endsWith('15:00')?2:0),cape:t.map(()=>100),temperature_2m:t.map(()=>20)}});
 const part={id:'afternoon',label:'Afternoon',from:'2026-11-21T12:00',to:'2026-11-21T18:00'};
 assert.match(describePart(part,[mk('UKMO')]).rain,/^The available model shows showers/);
 assert.match(describePart(part,[mk('UKMO'),mk('GFS')]).rain,/^Both available models show showers/);
 const none=describePart(part,[]);
 assert.equal(none.resolved,false);
 const g=buildGlance({place:{name:'Toowoomba'},models:[],bom:null,nowMs:AT});
 assert.equal(g.status,'unavailable');
 assert.ok(g.tomorrow.agreement.lines.includes('Only 0 of 4 models available.'));
});

test('probabilities: the day-part figure is the median of per-model highest hours, and says so',()=>{
 const t=Array.from({length:24},(_,k)=>'2026-11-21T'+String(k).padStart(2,'0')+':00');
 const mk=(label,peak)=>({model:label,label,source_kind:'deterministic',series:{time:t,precipitation:t.map(()=>0),temperature_2m:t.map(()=>20),cape:t.map(()=>0),
  precipitation_probability:peak===null?t.map(()=>null):t.map(x=>x.endsWith('15:00')?peak:5)}});
 const part={id:'afternoon',label:'Afternoon',from:'2026-11-21T12:00',to:'2026-11-21T18:00'};
 const p=describePart(part,[mk('ECMWF',20),mk('GFS',40),mk('ICON',60),mk('UKMO',null)]);
 assert.equal(p.pop_max,40,'median of 20, 40 and 60; UKMO without values is left out, not counted as 0');
 assert.equal(p.pop_models,3);
 assert.match(p.pop_basis,/median of 3 models' highest hourly ensemble chance/);
 assert.match(p.rain_detail,/Their ensembles still give up to a 40% chance of a shower in some hours\./);
});

test('3:45 pm: morning storm signals have expired and are not shown as approaching',()=>{
 const t=Array.from({length:48},(_,k)=>new Date(Date.parse('2026-11-21T00:00Z')+k*3600000).toISOString().slice(0,16));
 const mk=label=>({model:label,label,source_kind:'deterministic',series:{time:t,temperature_2m:t.map(()=>22),
  precipitation:t.map(x=>x>='2026-11-21T09:00'&&x<='2026-11-21T10:00'?2:0),cape:t.map(x=>x>='2026-11-21T09:00'&&x<='2026-11-21T10:00'?1200:100)}});
 const models=['ECMWF','GFS','ICON','UKMO'].map(mk);
 const g=buildGlance({place:{name:'Toowoomba'},models,bom:null,nowMs:Date.parse('2026-11-21T05:45:00Z')});
 assert.equal(g.now_aest,'2026-11-21T15:00');
 assert.deepEqual(g.today.parts.map(p=>p.label),['Afternoon','Evening','Overnight']);
 assert.ok(g.today.parts.every(p=>p.storm_check.status==='limited'),'no part carries the expired morning signal');
 assert.equal(g.storm_periods.length,0);
 assert.ok(!g.next_hours.summary.some(l=>/storm ingredients|instability/i.test(l)));
 // Earlier in the day (8 am) the same signal is ahead and is reported.
 const early=buildGlance({place:{name:'Toowoomba'},models,bom:null,nowMs:Date.parse('2026-11-20T22:00:00Z')});
 assert.equal(early.storm_periods.length,1);
});

test('midnight and AEST boundaries with four models',()=>{
 const late=dayParts(Date.parse('2026-11-21T13:59:00Z'));   // 11:59 pm Saturday
 assert.equal(late.today,'2026-11-21');
 assert.deepEqual(late.todayParts.map(p=>p.label),['Evening','Overnight']);
 const after=dayParts(Date.parse('2026-11-21T14:01:00Z'));  // 12:01 am Sunday, still Saturday in UTC
 assert.equal(after.today,'2026-11-22');
 assert.equal(after.todayParts[0].label,'Early morning');
 assert.equal(after.todayParts[0].from,'2026-11-22T00:00');
});

test('Stage 3 untouched: the engine keeps its own model list and shadow mode; glance changes do not reach it',()=>{
 for(const f of ['engine.js','engine-core.js','engine-score.js','engine-skill.js','verify-pairs.js','baseline.js']){
  const src=readFileSync(new URL('../'+f,import.meta.url),'utf8');
  assert.ok(!/from '\.\/glance\.js'/.test(src),f+' does not import glance');
 }
 assert.equal(engineMode({ENGINE_MODE:'shadow'}).mode,'shadow');
 assert.match(readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8'),/"ENGINE_MODE":\s*"shadow"/);
});

test('period wording through the day: a part under way keeps its name with when it ends',()=>{
 const at=hhmm=>dayParts(Date.parse('2026-11-22T'+hhmm+':00+10:00')).todayParts.map(p=>p.label+' · '+p.span);
 // 5:54 am: early morning, until 6 am (it used to read "Rest of tonight").
 assert.deepEqual(at('05:54'),['Early morning · until 6 am','Morning · 6 am–midday','Afternoon · midday–6 pm','Evening · 6 pm–midnight','Overnight · midnight–6 am']);
 assert.equal(at('00:20')[0],'Early morning · midnight–6 am','in the first hour the part starts at this hour, so it shows its full span');
 assert.equal(at('01:05')[0],'Early morning · until 6 am');
 assert.equal(at('06:00')[0],'Morning · 6 am–midday','on the hour the part has not started yet');
 assert.equal(at('09:30')[0],'Morning · until midday');
 assert.equal(at('15:45')[0],'Afternoon · until 6 pm');
 assert.equal(at('20:10')[0],'Evening · until midnight');
 assert.deepEqual(at('23:59'),['Evening · until midnight','Overnight · midnight–6 am']);
 assert.ok(dayParts(Date.parse('2026-11-22T05:54:00+10:00')).todayParts[0].started);
 assert.ok(!at('05:54').some(l=>/Rest of/.test(l)));
});
