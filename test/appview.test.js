// Read-only app view for diagnostic tools (0.19.0): same data paths as the app, the phone's wording reproduced
// exactly (shared vectors with the Android tests), bounded responses, no writes, no private routes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as P from '../presentation.js';
import { APP_PLACES, appPlace, appSnapshot, appSection, appDiagnostics, modelComparison, bound, SECTIONS, ANDROID_VERSION } from '../appview.js';
import { forecastGlance } from '../glance.js';
import { NOW, installFetch } from './fixtures-16-17-nov.js';

const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const V=JSON.parse(read('../android-app/app/src/test/resources/fixtures/presentation-vectors.json'));
const FOUR={ecmwf_ifs025:{},ncep_gfs_seamless:{cape:0.8},dwd_icon_global:{cape:1.2},ukmo_global_deterministic_10km:{cape:1.1}};
const realNow=Date.now;
const at=(ms,fn)=>async()=>{Date.now=()=>ms;try{await fn();}finally{Date.now=realNow;}};

test('presentation: the service reproduces the phone\'s wording exactly (shared vectors)',()=>{
 for(const c of V.issued)assert.equal(P.issuedLine(c.town,c.issued_local,c.now_ms),c.expected);
 for(const c of V.warning_status)assert.equal(P.warningStatusLine(c.kind,c.place,c.checked,c.cached),c.expected);
 for(const c of V.scales)assert.equal(P.scalesLine(c.town,c.district,c.points),c.expected);
 for(const c of V.period_now)assert.equal(P.periodNow(c.label,c.from,c.to,c.now),c.expected);
 for(const c of V.storm_section)assert.deepEqual(P.stormSection(c.input),c.expected,c.name);
 assert.equal(P.WHY_DIFFERENT,V.why_different);
 // The vectors pin the cases the Android tests pinned before: 21 Nov outlook, started period, issue ages.
 assert.equal(V.issued[0].expected,'BOM Toowoomba town forecast · issued 11:43 am · 3 h ago');
 assert.equal(V.period_now[1].expected,'until 6 pm');
 assert.match(V.storm_section[0].expected.summary,/^Routine forecast models show limited agreement/);
});

test('the warning classification matches the phone\'s banner rules',()=>{
 assert.equal(P.warningKind(null).kind,'feed_down');
 assert.equal(P.warningKind({status:'unavailable_not_all_clear',warnings:[]}).kind,'feed_down');
 assert.equal(P.warningKind({status:'ok',feed_ok:false,warnings:[]}).kind,'feed_down');
 assert.equal(P.warningKind({status:'ok',feed_ok:true,warnings:[]}).kind,'none');
 const w=(rel,extra={})=>({status:'ok',feed_ok:true,warnings:[{title:'Severe Thunderstorm Warning',issued_utc:'2026-11-21T04:00:00Z',validity:'current',relevance:rel,active:true,...extra}]});
 assert.equal(P.warningKind(w('town_named')).kind,'local');
 assert.equal(P.warningKind(w('inside_official_polygon')).kind,'local');
 assert.equal(P.warningKind(w('district_includes_place')).kind,'regional');
 assert.equal(P.warningKind(w('town_named',{active:false})).kind,'none','a notice marked inactive is never shown as active');
 assert.equal(P.warningKind({status:'ok',feed_ok:true,warnings:[{title:'x',validity:'cancelled',regional_screen:'possible_regional_match'}]}).kind,'none','cancelled is not active');
 assert.equal(P.warningKind({status:'ok',feed_ok:true,warnings:[{title:'x',validity:'current',regional_screen:'possible_regional_match'}]}).kind,'regional');
});

test('places match the app\'s own list (WeatherPlace.kt), and towns resolve as /api/place answers them',()=>{
 const kt=read('../android-app/app/src/main/java/au/com/seqweather/intelligence/data/WeatherPlace.kt');
 const re=/WeatherPlace\("([a-z]+)", "([^"]+)", "([^"]+)",\s*"([^"]+)", "([^"]+)",\s*"([^"]+)", "([^"]+)", "([^"]+)"/g;
 const found={};for(const m of kt.matchAll(re))found[m[1]]={label:m[2],region:m[3],station:m[4],station_label:m[5],warning_area:m[6],skill_station:m[7]};
 assert.deepEqual(Object.keys(found).sort(),Object.keys(APP_PLACES).sort());
 for(const [id,f] of Object.entries(found))for(const [k,v] of Object.entries(f))assert.equal(APP_PLACES[id][k],v,id+'.'+k);
 const roma=appPlace('q:roma');
 assert.equal(roma.kind,'town');
 assert.match(roma.station,/^bom:\d{5}$/);
 assert.equal(roma.warning_area,'q:roma');
 assert.equal(appPlace('nowhere'),null);
 assert.equal(appPlace('../etc'),null);
});

test('snapshot values are the app\'s own values, not recomputed',at(NOW,async()=>{
 installFetch({models:FOUR});
 const s=await appSnapshot({area:'toowoomba',env:undefined,sections:['place','now','severe','warnings','radar']});
 const g=await forecastGlance({area:'toowoomba'});   // what /api/glance returns to the phone
 const now=s.sections.now;
 assert.equal(now.glance.today.headline,g.today.headline);
 assert.equal(now.glance.today.explanation,g.today.explanation);
 assert.deepEqual(now.glance.models.map(m=>m.label),['ECMWF','GFS','ICON','UKMO']);
 assert.deepEqual(now.glance.today.parts.map(p=>p.summary),g.today.parts.map(p=>p.summary));
 assert.deepEqual(now.glance.next_hours.summary,g.next_hours.summary);
 assert.equal(s.android.latest_release,ANDROID_VERSION);assert.equal(s.android.installed_version,null);
 assert.ok(s.bytes<200000,'snapshot '+s.bytes+' bytes');
 console.log('# default snapshot bytes:',s.bytes);
 // The Now screen's thunderstorm wording, as the phone builds it from the same payloads.
 const t=now.presentation.today.thunderstorms;
 assert.ok(t.official.length>=1);
 assert.equal(t.alert,'Official warnings: could not be checked. This is not an all-clear; check BOM warnings directly.','warning feed unavailable in this fixture');
 assert.ok(!/No storm ingredients/.test(JSON.stringify(s)));
 // Unavailable sources are reported, not dropped.
 assert.ok(s.errors.some(e=>e.source==='bom'));
 assert.equal(s.sections.warnings.classification,'feed_down');
 assert.match(s.sections.radar.note,/Not a predicted storm track/);
}));

test('model comparison: each model\'s own values, matching the series the glance used',at(NOW,async()=>{
 installFetch({models:FOUR});
 const g=await forecastGlance({area:'toowoomba'});
 const c=await modelComparison({area:'toowoomba',hours:6});
 assert.deepEqual([...new Set(c.per_model_hours.map(r=>r.model))],['ECMWF','GFS','ICON','UKMO']);
 assert.equal(c.per_model_hours.length,24);
 const r=c.per_model_hours.find(x=>x.model==='UKMO');
 assert.equal(r.time_aest,g.now_aest);
 for(const k of ['temperature_c','rain_mm','cape_jkg','humidity_percent','cloud_percent','wind_kmh','gust_kmh'])assert.ok(k in r,k);
 // A part's per-model values carry humidity, cloud, CAPE and chance of rain alongside temperature and rain.
 const p=c.per_part[0].models.find(m=>m.label==='UKMO');
 for(const k of ['temp_max','rain_mm','gust_max','cape_max','pop_max','rh_mean','cloud','wind_mean'])assert.ok(k in p,k);
 assert.ok(c.run_times.models.length>=1);
}));

test('missing sources and failed models: still answers, says what is missing',at(NOW+1800000,async()=>{
 installFetch({models:{ecmwf_ifs025:{}}});   // three models down, nothing else reachable
 const d=await appDiagnostics({area:'toowoomba'});
 assert.equal(d.status,'ok');
 const ids=d.findings.map(f=>f.id);
 assert.ok(ids.includes('glance_models_missing'),JSON.stringify(ids));
 assert.ok(ids.includes('warnings_unknown'));
 assert.ok(ids.includes('bom_district_unavailable')||d.errors.some(e=>e.source==='bom'));
 const s=await appSection({area:'toowoomba',section:'now'});
 assert.ok(s.glance.models.length<4);
 assert.equal(s.observations.status==='ok',false);
}));

test('request budget: a cold default snapshot stays within the free plan\'s subrequest limit',at(NOW,async()=>{
 installFetch({models:FOUR});
 const real=globalThis.fetch;let n=0;globalThis.fetch=async(...a)=>{n++;return real(...a);};
 try{await appSnapshot({area:'brisbane',env:undefined});}finally{globalThis.fetch=real;}
 // 39 before 0.19.1; the health checks now reuse the radar, warning and observation reads the sections made.
 // 36 until 20 Dec 2026. The station fallback adds one alternative station read (its two BOM sources) when the
 // place's own station cannot be read, as in this cold test; the snapshot is capped at one alternative.
 assert.ok(n<=38,'subrequests '+n+' (free plan limit 50)');
 console.log('# cold default snapshot subrequests:',n);
}));

test('bounded: long arrays are shortened and marked, never silently dropped',()=>{
 const big={rows:Array.from({length:500},(_,i)=>({i,text:'x'.repeat(40)})),keep:'yes'};
 const b=bound(big,4000);
 assert.ok(b.rows.length<500&&new TextEncoder().encode(JSON.stringify(b)).length<=4500);
 const tight=bound(big,500);
 assert.equal(tight.rows.length,12,'never below 12 items');
 assert.equal(tight._truncated.still_over,true,'and says when the limit could not be met');
 const four=bound({models:['ECMWF','GFS','ICON','UKMO'],hours:Array.from({length:200},(_,i)=>({i,t:'x'.repeat(30)}))},3000);
 assert.deepEqual(four.models,['ECMWF','GFS','ICON','UKMO'],'short lists are never cut');
 assert.equal(b.keep,'yes');
 assert.ok(b._truncated.arrays[0].path==='rows'&&b._truncated.arrays[0].of===500);
 assert.ok(four._truncated.arrays.every(a=>a.path==='hours'));
 assert.deepEqual(bound({a:[1,2]},4000),{a:[1,2]},'small values unchanged');
});

test('read-only: no writes, no credentials, no private engine records in the view or its tools',()=>{
 for(const f of ['../appview.js','../presentation.js','../briefing.js','../technical-briefing.js']){
  const src=read(f);
  assert.ok(!/\b(INSERT|UPDATE|DELETE|DROP|REPLACE INTO)\b/.test(src),f+': no SQL writes');
  assert.ok(!/\.prepare\(|\.batch\(|\.exec\(/.test(src),f+': no direct database statements');
  assert.ok(!/engine-access|engineAuthorised|ENGINE_READ|matchedRecords|verifiedDay|issueAsStored|engineReport/.test(src),f+': no private engine routes');
  assert.ok(!/authorization|bearer|secret|token/i.test(src.replace(/\/\/.*$/gm,'')),f+': no credentials');
  assert.ok(!/method:\s*['"](POST|PUT|PATCH|DELETE)/i.test(src),f+': no write requests');
 }
 const idx=read('../index.js');
 const tools=[...idx.matchAll(/registerTool\('(get_app_[a-z_]+)'/g)].map(m=>m[1]);
 assert.deepEqual(tools,['get_app_status','get_app_snapshot','get_app_section','get_app_model_comparison','get_app_diagnostics']);
 const block=idx.slice(idx.indexOf("registerTool('get_app_status'"),idx.indexOf("registerTool('get_weather_system_health'"));
 assert.equal((block.match(/annotations:RO/g)||[]).length,6,'every app tool (and get_daily_briefing) is marked read-only');
 assert.match(block,/registerTool\('get_daily_briefing'/);
 assert.match(idx,/const RO=\{readOnlyHint:true,destructiveHint:false/);
 // The skill view used is the public one (authorised diagnostics need the private token, which these tools never send).
 assert.match(read('../appview.js'),/skillReport\(env,\{area:place\.id\}\)/);
 assert.deepEqual(SECTIONS,['place','now','hourly','severe','models','warnings','radar','accuracy','health']);
});

// Runtime check, not just source text: every database statement the tools reach is a SELECT, even on a
// fresh database with no tables (where the app's own routes would create them).
test('read-only at run time: the tools send only SELECT statements to the database',at(NOW+3600000,async()=>{
 installFetch({models:FOUR});
 const seen=[];
 const stmt=sql=>{seen.push(sql.trim().split(/\s+/)[0].toUpperCase());const s={bind:()=>s,
  all:async()=>{throw new Error('D1_ERROR: no such table: x');},first:async()=>{throw new Error('D1_ERROR: no such table: x');},
  run:async()=>{throw new Error('write attempted: '+sql.slice(0,60));}};return s;};
 const db={prepare:stmt,batch:async()=>{throw new Error('batch attempted');},exec:async()=>{throw new Error('exec attempted');}};
 const env={WEATHER_DB:db,ENGINE_MODE:'shadow'};
 for(const area of ['toowoomba','mooloolah','brisbane']){
  await appSnapshot({area,env,sections:SECTIONS});
  await appSection({area,env,section:'accuracy',detail:'technical'});
  await appDiagnostics({area,env});
 }
 assert.ok(seen.length>0,'the accuracy section did read the database');
 assert.deepEqual([...new Set(seen)],['SELECT'],'statements: '+[...new Set(seen)].join(','));
}));
