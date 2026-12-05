// Regression tests for the post-release audit of backend 0.20.1 / Android 0.9.2 (items 1, 2, 3 and 7; the
// briefing items 1, 4, 5 and 6 are in briefing.test.js, item 7 also in storm-diagnostics.test.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildGlance, headlineExplanation, independentExplanation } from '../glance.js';
import { bulkShear, centreIngredients, stationTrend, disagreements, missingFields, technicalText } from '../technical-briefing.js';
import { ANDROID_LATEST_RELEASE, androidInfo } from '../appview.js';

const at=(d,h)=>Date.parse(d+'T'+String(h).padStart(2,'0')+':00:00+10:00');
function series(fn){
 const s={time:[],temperature_2m:[],precipitation:[],wind_speed_10m:[],wind_direction_10m:[],wind_gusts_10m:[],cape:[],relative_humidity_2m:[],dew_point_2m:[],cloud_cover:[],precipitation_probability:[]};
 for(let i=0;i<72;i++){const t=new Date(Date.parse('2026-11-15T00:00:00Z')+i*3600000).toISOString().slice(0,16);
  const v={temperature_2m:20,precipitation:0,wind_speed_10m:15,wind_direction_10m:90,wind_gusts_10m:30,cape:100,relative_humidity_2m:60,dew_point_2m:14,cloud_cover:40,precipitation_probability:null,...fn(t)};
  s.time.push(t);for(const k of Object.keys(v))s[k].push(v[k]);}
 return s;
}
const stormy=t=>({precipitation:t>='2026-11-16T13:00'&&t<'2026-11-16T17:00'?1.5:0,cape:t>='2026-11-16T12:00'&&t<'2026-11-16T18:00'?1500:100});
const models=['A','B','C','D'].map(m=>({model:m,label:m,source_kind:'deterministic',series:series(stormy)}));

test('audit 1: glance explanation_independent cannot be changed by BOM inputs; the app explanation still can',()=>{
 const boms=[null,
  {status:'ok',days:[{date_aest:'2026-11-16',precis:'Storms likely.',chance_of_rain_percent:90,min_c:17,max_c:27,storm_mentioned:true}]},
  {status:'ok',days:[{date_aest:'2026-11-16',precis:'Sunny.',chance_of_rain_percent:0,min_c:5,max_c:12,storm_mentioned:false}]}];
 const gs=boms.map(bom=>buildGlance({place:{name:'T'},models,bom,nowMs:at('2026-11-15',21)}));
 const ind=gs.map(g=>g.tomorrow.explanation_independent);
 assert.ok(ind[0]&&/storm ingredients/.test(ind[0]),ind[0]);
 assert.equal(ind[1],ind[0]);assert.equal(ind[2],ind[0]);
 assert.doesNotMatch(ind[0],/BOM/);
 assert.notEqual(gs[2].tomorrow.explanation,gs[1].tomorrow.explanation,'the Now screen explanation still compares with BOM');
 const parts=[{label:'Afternoon',resolved:true,rain:'x',storm_models:3,storm_ingredients_aest:'2026-11-16T13:00'}];
 assert.equal(independentExplanation(parts),'The models show showers at times through the day. The models show storm ingredients, mainly in the afternoon; exact timing and location remain uncertain.');
 assert.match(headlineExplanation({storm_status:'none'},parts),/Although BOM does not mention storms/);
});

test('audit 2: technical pieces — shear, ingredients, trends, disagreements, missing fields',()=>{
 assert.equal(Math.round(bulkShear(10,0,40,0)),30,'same direction: speed difference');
 assert.equal(Math.round(bulkShear(20,90,20,270)),40,'opposite: sum');
 assert.equal(bulkShear(null,0,10,0),null);
 const h={time:['2026-12-05T08:00','2026-12-05T09:00','2026-12-05T10:00'],cape:[100,800,null],convective_inhibition:[-40,-10,null],lifted_index:[1,-2,null],
  freezing_level_height:[4300,4350,null],total_column_integrated_water_vapour:[30,34,null],wind_speed_10m:[10,10,null],wind_direction_10m:[0,0,null],wind_speed_500hPa:[50,60,null],wind_direction_500hPa:[0,0,null],
  temperature_700hPa:[6,6,null],temperature_500hPa:[-12,-12,null],geopotential_height_700hPa:[3150,3150,null],geopotential_height_500hPa:[5850,5850,null]};
 const rows=centreIngredients({hourly:h},'2026-12-05T09:00','2026-12-05T11:00');
 assert.equal(rows.length,2);assert.equal(rows[0].cape_jkg,800);assert.equal(rows[0].shear_10m_500_kmh,50);assert.equal(rows[0].lapse_700_500_c_per_km,6.7);
 assert.equal(rows[1].cape_jkg,null,'missing stays null, never zero');
 assert.deepEqual(missingFields([{a:null,b:1},{a:null,b:null}],['a','b']),['a']);
 const tr=stationTrend([{time_utc:'2026-12-05T05:00:00Z',temperature_c:30,dew_point_c:12,pressure_msl_hpa:1010,wind_direction:'NW',wind_kmh:20},
  {time_utc:'2026-12-05T03:30:00Z',temperature_c:28,dew_point_c:15,pressure_msl_hpa:1012},{time_utc:'2026-12-05T02:00:00Z',temperature_c:26,dew_point_c:16,pressure_msl_hpa:1013,wind_direction:'E',wind_kmh:10}]);
 assert.equal(tr.hours,3);assert.equal(tr.temperature_change_c,4);assert.equal(tr.dew_point_change_c,-4);assert.equal(tr.pressure_change_hpa,-3);assert.equal(tr.wind_then,'E 10 km/h');
 assert.equal(stationTrend([]),null);
 const pm=[{model:'ECMWF',temperature_c:31,rain_mm:3},{model:'ECMWF',temperature_c:29,rain_mm:4},{model:'GFS',temperature_c:26,rain_mm:0},{model:'GFS',temperature_c:25,rain_mm:0}];
 const dis=disagreements(pm,{ECMWF:[{cape_jkg:1800}],GFS:[{cape_jkg:120}]});
 assert.equal(dis.length,3);assert.match(dis[0],/ECMWF 31°C vs GFS 26°C/);assert.match(dis[1],/ECMWF 7 mm vs GFS 0 mm/);assert.match(dis[2],/ECMWF 1800 J\/kg vs GFS 120 J\/kg/);
});

test('audit 2: technical text has every section, labels missing data, and excludes private engine and shadow data',()=>{
 const t={window_aest:{from:'2026-12-05T09:00',to:'2026-12-07T09:00',hours:48},
  observations:{status:'ok',station:'Toowoomba',age_minutes:6,latest:{temperature_c:30,dew_point_c:15.7,relative_humidity_percent:42,wind_direction:'NNW',wind_kmh:13,gust_kmh:22,pressure_msl_hpa:1014.8,rain_since_9am_mm:0},trend_3h:{hours:3,temperature_change_c:3,dew_point_change_c:-1,pressure_change_hpa:-1.2,wind_then:'E 9 km/h',wind_now:'NNW 13 km/h'}},
  regional_observations:[{station:'Oakey',status:'ok',temperature_c:31,dew_point_c:14,wind:'N 15 km/h',gust_kmh:26,rain_since_9am_mm:0,pressure_msl_hpa:1014,age_minutes:5},{station:'Dalby',status:'unavailable'}],
  models:{glance:[{model:'ecmwf',label:'ECMWF',source_kind:'deterministic',fetched_utc:'2026-12-05T05:00:00Z'},{model:'ukmo',label:'UKMO',source_kind:'ensemble_median_fallback',fallback_reason:'timeout'}],
   run_times:[{label:'ECMWF',run_init_utc:'2026-12-05T00:00:00Z',run_age_hours:5,stale:false}],errors:[],ingredient_source:{ukmo:'not_retrieved (ensemble_control_fallback)'}},
  per_model_hours:[{model:'ECMWF',time_aest:'2026-12-05T09:00',temperature_c:27,rain_mm:0,humidity_percent:48,dew_point_c:15,wind_kmh:9,gust_kmh:19}],
  ingredients:{ECMWF:[{time_aest:'2026-12-05T09:00',cape_jkg:900,cin_jkg:-20,lifted_index:-2,freezing_level_m:4300,pw_mm:32,shear_10m_500_kmh:45,lapse_700_500_c_per_km:6.5}]},
  disagreements:[],agreement:null,missing_fields:{UKMO:{surface:['pop_percent'],ingredients:['lifted_index','pw_mm']}},
  storm_environment:{status:'ok',daily:[{date_aest:'2026-12-05',levels:{development:2,organised:1,hail:0,wind:1,rain:1},main_period:'Sat afternoon',where:['Dalby']}],confidence:{label:'Moderate'}},
  verification:{comparison:{d0:{days_scored:15,expected_hours_per_day:19,models:{ukmo:{temperature_mae_c:0.7}},ranking:'insufficient'}},note:'Toowoomba station verification only (public report).'},
  radar:{status:'ok',newest_frame_age_minutes:8,source:'RainViewer past frames'},warnings:{status:'feed_retrieved',feed_ok:true,checked_utc:'2026-12-05T05:30:00Z',active:[]},freshness:{},
  excluded:['independent-engine predictions (private)','shadow diagnostics (shadow mode only)']};
 const x=technicalText(t,{mode:'independent'});
 for(const h of ['WINDOW','OBSERVATIONS','MODELS (source, run, retrieval)','HOURLY BY MODEL','INGREDIENTS BY MODEL','MODEL DISAGREEMENTS','STORM ENVIRONMENT','LOCAL VERIFICATION','RADAR AND WARNINGS','MISSING FIELDS'])assert.match(x,new RegExp(h.replace(/[()]/g,'\\$&')),h);
 assert.match(x,/Trend over 3 h: temperature 3°, dew point -1°, pressure -1\.2 hPa, wind E 9 km\/h → NNW 13 km\/h/);
 assert.match(x,/UKMO: ensemble_median_fallback \(fallback: timeout\)/);assert.match(x,/ukmo: ingredients not_retrieved/);
 assert.match(x,/Dalby: unavailable/);assert.match(x,/UKMO: pop_percent, lifted_index, pw_mm/);
 assert.match(x,/Not included: independent-engine predictions \(private\); shadow diagnostics/);
 assert.doesNotMatch(x,/BOM FORECAST/);
 assert.doesNotMatch(x,/wbz|hgz|engine forecast|issued_forecast/i);
 const src=readFileSync(new URL('../technical-briefing.js',import.meta.url),'utf8');
 assert.doesNotMatch(src,/engine-access|engineReport|matchedRecords|shadow_diagnostics|modelDiagnostics/,'no private engine or shadow sources');
});

test('audit 3: connector names the latest Android release (kept equal to build.gradle) and not the installed one',()=>{
 const gradle=readFileSync(new URL('../android-app/app/build.gradle.kts',import.meta.url),'utf8');
 assert.equal(ANDROID_LATEST_RELEASE,/versionName = "([^"]+)"/.exec(gradle)[1]);
 const a=androidInfo();assert.equal(a.installed_version,null);assert.match(a.installed_note,/not reported to the server/);
 const av=readFileSync(new URL('../appview.js',import.meta.url),'utf8');
 assert.match(av,/severe_v2:a\.severe_v2/);assert.match(av,/models_v2:a\.models_v2/);assert.match(av,/scope:a\.scope/);
 const idx=readFileSync(new URL('../index.js',import.meta.url),'utf8');
 assert.match(idx,/registerTool\('get_daily_briefing'/);
});
