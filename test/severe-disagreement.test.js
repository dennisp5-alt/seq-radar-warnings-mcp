// Model-disagreement disclosure: credible hazards that models show at different times or places (or one model alone)
// are disclosed in the summary text. Combined levels, thresholds and archived records are unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import { disagreementNotes, disclosureOfficialText, severeAssessment, stormRainCaveat, STORM_RAIN_CAVEAT } from '../severe.js';
import { THRESHOLDS } from '../severe-core.js';

const L={a:'ECMWF IFS',b:'NOAA GFS',c:'DWD ICON'};
test('two models each show a hazard the combined level misses: disclosed as possible (timing or place)',()=>{
 const n=disagreementNotes({development:2,organised:1,hail:0,wind:1,rain:1},{development:{a:2,b:2},hail:{a:0,b:0},wind:{a:1,b:1},rain:{a:2,b:2}},L);
 assert.equal(n.length,1); assert.equal(n[0].hazard,'rain'); assert.equal(n[0].kind,'timing_or_place');
 assert.deepEqual(n[0].models,['a','b']); assert.equal(n[0].combined_level,1);
 assert.match(n[0].text,/^Possible heavy rain\. Model support: ECMWF IFS and NOAA GFS show potential for it\. Timing: they disagree on the hour or place, so it is not in the levels above\. Uncertainty: it may not happen\.$/);
 assert.equal(n[0].basis,'model_guidance');
});
test('one model alone: disclosed as one model only, never as the expected outcome',()=>{
 const n=disagreementNotes({development:2,organised:1,hail:0,wind:1,rain:1},{wind:{a:2,b:1,c:1}},L);
 assert.equal(n.length,1); assert.equal(n[0].kind,'single_model'); assert.match(n[0].text,/^One model only: damaging wind gusts\. Model support: only ECMWF IFS shows potential for it; the other models rate it lower\. Uncertainty: low confidence/);
});
test('nothing disclosed when the combined level already covers the hazard, or no model reaches it',()=>{
 assert.deepEqual(disagreementNotes({development:2,hail:0,wind:2,rain:1},{wind:{a:3,b:2},rain:{a:1,b:1}},L),[]);
});
test('no hazard notes when storms are not possible in any model; missing values are never counted as levels',()=>{
 assert.deepEqual(disagreementNotes({development:0,hail:0,wind:0,rain:0},{development:{a:1,b:0},rain:{a:2}},L),[]);
 assert.deepEqual(disagreementNotes({development:null,hail:null,wind:null,rain:null},{development:{a:null},rain:{a:null,b:undefined}},L),[]);
 assert.deepEqual(disagreementNotes(null,{},L),[]);
});
test('storm development itself is disclosed when models disagree on timing',()=>{
 const n=disagreementNotes({development:1,hail:0,wind:0,rain:0},{development:{a:2,b:2,c:0}},L);
 assert.equal(n[0].hazard,'development'); assert.match(n[0].text,/^Possible storms\. Model support: ECMWF IFS and NOAA GFS rate storm potential as elevated\. Timing: they disagree/);
});
test('the disclosure does not change thresholds (they stay a frozen table)',()=>{
 assert.ok(Object.isFrozen(THRESHOLDS));
});

// End to end with mocked upstreams (no network): two models put the same storm environment four hours apart.
const NOW=Date.UTC(2026,10,16,0,0);
function hourly(fields,fn){const h={time:[]};for(let i=0;i<72;i++){const t=new Date(Date.parse('2026-11-16T00:00:00Z')+i*3600000).toISOString().slice(0,16);h.time.push(t);const hh=Number(t.slice(11,13));for(const f of fields)(h[f]??=[]).push(fn(f,hh));}return h;}
function value(f,hh,{from,to}){const aft=hh>=from&&hh<=to;
 const base={temperature_2m:aft?31:20,dew_point_2m:18,precipitation:aft?2:0,cape:aft?2200:200,convective_inhibition:-30,lifted_index:aft?-6:0,freezing_level_height:4300,
  wind_speed_10m:12,wind_direction_10m:80,wind_gusts_10m:35,total_column_integrated_water_vapour:aft?52:30,temperature_850hPa:18,temperature_700hPa:6,temperature_600hPa:-2,temperature_500hPa:-11,
  dew_point_850hPa:12,dew_point_700hPa:-2,geopotential_height_850hPa:1500,geopotential_height_700hPa:3150,geopotential_height_600hPa:4400,geopotential_height_500hPa:5850,geopotential_height_400hPa:7550,
  wind_speed_850hPa:15,wind_direction_850hPa:300,wind_speed_700hPa:18,wind_direction_700hPa:280,wind_speed_500hPa:22,wind_direction_500hPa:270,wind_speed_400hPa:25,wind_direction_400hPa:270,
  wind_speed_300hPa:28,wind_direction_300hPa:270,vertical_velocity_700hPa:0.1,vertical_velocity_500hPa:0.1};
 return base[f]??null;}
function mock(models){globalThis.fetch=async(input)=>{const url=new URL(String(input));const send=(b,s=200)=>new Response(JSON.stringify(b),{status:s,headers:{'content-type':'application/json'}});
 if(url.pathname.endsWith('/static/meta.json'))return send({last_run_initialisation_time:NOW/1000-6*3600,last_run_availability_time:NOW/1000-3*3600});
 if(url.hostname==='api.open-meteo.com'){const m=models[url.searchParams.get('models')];if(!m)return send({error:true},503);const n=url.searchParams.get('latitude').split(',').length;const fields=url.searchParams.get('hourly').split(',');
  return send(Array.from({length:n},()=>({latitude:-27.5,longitude:151.9,elevation:600,hourly:hourly(fields,(f,hh)=>value(f,hh,m))})));}
 return new Response('unavailable',{status:404});};}
test('end to end: same storm environment four hours apart in two models is disclosed, combined levels unchanged',async()=>{
 mock({ecmwf_ifs025:{from:2,to:5},ncep_gfs_seamless:{from:7,to:10}});
 const r=await severeAssessment({area:'toowoomba',nowMs:NOW,useCache:false});
 const byModelRain=Object.values(r.assessments.rain.by_model);
 const combined=r.assessments.rain.level;
 assert.ok(r.simple.model_disagreement.length>=1,'a disagreement is recorded: '+JSON.stringify(r.assessments.development));
 for(const d of r.simple.model_disagreement){ assert.ok(d.combined_level===null||d.combined_level<2); assert.ok(d.models.length>=1); }
 assert.match(r.simple.main_hazards,/Model disagreement \(guidance beyond the levels above\): /);
 assert.match(r.simple.main_hazards,/Official warnings: /);
 for(const d of r.simple.model_disagreement){assert.equal(d.basis,'model_guidance'); assert.equal(d.official_warning,false);}
 assert.ok(byModelRain.length===2,'per-model labels still present'); assert.equal(typeof combined==='number'||combined===null,true);
});
test('end to end: models agreeing on timing produce no disagreement note',async()=>{
 mock({ecmwf_ifs025:{from:2,to:6},ncep_gfs_seamless:{from:2,to:6}});
 const r=await severeAssessment({area:'toowoomba',nowMs:NOW,useCache:false});
 assert.deepEqual(r.simple.model_disagreement,[]); assert.doesNotMatch(r.simple.main_hazards,/Model disagreement|Official warnings:/);
});

test('official-warning position is stated separately and never reads as an all-clear',()=>{
 assert.match(disclosureOfficialText({active:true}),/a BOM warning is current for this place and takes precedence/);
 assert.match(disclosureOfficialText({feed_ok:false}),/could not be checked, so check BOM directly/);
 const none=disclosureOfficialText({active:false,feed_ok:true});
 assert.match(none,/not a BOM warning\. Follow BOM warnings\./);
 for(const s of [none,disclosureOfficialText({feed_ok:false}),disclosureOfficialText({active:true})]) assert.doesNotMatch(s,/no warning|all clear|all-clear|safe/i);
});

test('a single model above the others is not described as the only model with storm ingredients',()=>{
 // Live case 19 Dec: one model at elevated potential, two at some supportive ingredients, combined level 1.
 const n=disagreementNotes({development:1,hail:0,wind:0,rain:0},{development:{a:1,b:0,c:2}},L);
 assert.equal(n.length,1); assert.equal(n[0].kind,'single_model');
 assert.match(n[0].text,/^One model only: storms\. Model support: only DWD ICON rates storm potential as elevated; the other models rate it lower\./);
 assert.doesNotMatch(n[0].text,/other models do not|Outlier|forming/);
});
test('district and other local BOM warnings are named in the official-warning position',()=>{
 const reg=disclosureOfficialText({regional:true,feed_ok:true});
 assert.match(reg,/current for this district, but its area is not confirmed for this place\. Check it; it takes precedence/);
 assert.match(disclosureOfficialText({local:true,feed_ok:true}),/covers or names this place\. Check it first; it takes precedence/);
 assert.match(disclosureOfficialText({active:true,regional:true}),/current for this place and takes precedence/);
 assert.match(disclosureOfficialText({feed_ok:false,regional:true}),/could not be checked/);
 for(const s of [reg,disclosureOfficialText({local:true})]) assert.doesNotMatch(s,/no warning|all clear|all-clear|safe/i);
});

test('storm rain caveat: only when the combined storm development level is 2 or higher; no numbers change',()=>{
 assert.equal(stormRainCaveat({development:2,rain:1}),true);
 assert.equal(stormRainCaveat({development:3,rain:2}),true);
 for(const d of [0,1,null,undefined]) assert.equal(stormRainCaveat({development:d,rain:1}),false);
 assert.equal(stormRainCaveat(null),false);
 assert.match(STORM_RAIN_CAVEAT,/^Storm rain: models often underestimate it, so local falls could be much heavier than the forecast rain amounts\.$/);
 assert.doesNotMatch(STORM_RAIN_CAVEAT,/\d/);
});
test('end to end: storm rain caveat follows the combined development level',async()=>{
 mock({ecmwf_ifs025:{from:2,to:6},ncep_gfs_seamless:{from:2,to:6}});
 const r=await severeAssessment({area:'toowoomba',nowMs:NOW,useCache:false});
 const dev=r.assessments.development.level;
 assert.equal(r.simple.storm_rain_caveat,dev!==null&&dev>=2);
 assert.equal(r.simple.main_hazards.includes(STORM_RAIN_CAVEAT),dev!==null&&dev>=2,'development '+dev);
 assert.ok(dev>=2,'the mocked storm environment reaches development 2, so the caveat path is exercised: '+dev);
});
