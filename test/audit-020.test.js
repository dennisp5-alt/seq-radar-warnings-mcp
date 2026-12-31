// Regression tests for the post-release audit of backend 0.20.1 / Android 0.9.2 (items 1, 2, 3 and 7; the
// briefing items 1, 4, 5 and 6 are in briefing.test.js, item 7 also in storm-diagnostics.test.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildGlance, headlineExplanation, independentExplanation } from '../glance.js';
import { bulkShear, centreIngredients, stationTrend, disagreements, comparable, missingFields, technicalText, technicalWindow } from '../technical-briefing.js';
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

test('audit 2: technical pieces — shear, ingredients, trends, missing fields',()=>{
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
});

// Hourly rows for models over n hours from 09:00, with a value function per model.
const H=(n,fns)=>Object.entries(fns).flatMap(([m,f])=>Array.from({length:n},(_,k)=>({model:m,time_aest:'2026-12-05T'+String(9+k).padStart(2,'0')+':00',...f(k)})));
test('final review 2: disagreements compare identical valid hours; missing rain is never "dry"; insufficient data is said',()=>{
 const pm=H(10,{ECMWF:k=>({temperature_c:30,rain_mm:0.8}),GFS:k=>({temperature_c:26,rain_mm:0}),ICON:k=>({temperature_c:28,rain_mm:k<4?0:null})});
 const d=disagreements(pm,{},10);
 assert.match(d.lines.join(' '),/Rain over 10 common hours: ECMWF 8 mm vs GFS 0 mm\./);
 assert.doesNotMatch(d.lines.join(' '),/ICON 0 mm/,'ICON is not called dry');
 assert.match(d.notes.join(' '),/rain: ICON \(4 of 10 h with data\) left out for incomplete data/);
 assert.match(d.lines.join(' '),/Maximum temperature over 10 common hours: ECMWF 30°C vs GFS 26°C/);
 const c=comparable({A:[{time_aest:'t1',x:1},{time_aest:'t2',x:2},{time_aest:'t3',x:3},{time_aest:'t4',x:4}],B:[{time_aest:'t2',x:9},{time_aest:'t3',x:9},{time_aest:'t4',x:9},{time_aest:'t5',x:9}]},'x',4,{minShare:0.75});
 assert.deepEqual(c.hours,['t2','t3','t4']);assert.deepEqual(c.values.A,[2,3,4]);
 const thin=disagreements(H(10,{ECMWF:k=>({temperature_c:30,rain_mm:0}),GFS:k=>({temperature_c:k<2?26:null,rain_mm:null})}),{},10);
 assert.equal(thin.lines.length,0);assert.ok(thin.not_assessed.some(x=>/temperature/.test(x)));assert.ok(thin.not_assessed.some(x=>/instability/.test(x)));
 const x=technicalText({...techFixture(),disagreements:thin});
 assert.match(x,/Agreement could not be assessed for: temperature \(fewer than two models with comparable hours\); rain/);
 assert.doesNotMatch(x,/No large disagreement/);
 const cape=disagreements([],{ECMWF:H(10,{a:()=>({cape_jkg:1500})}),UKMO:H(10,{a:k=>({cape_jkg:k<3?100:null})})},10);
 assert.ok(cape.not_assessed.some(x=>/instability/.test(x)));assert.equal(cape.lines.length,0);
});
test('final review 1: technical validity follows the period; seven days states the 48-hour diagnostic limit',()=>{
 const now=Date.parse('2026-12-05T07:30:00Z'); // 17:30 AEST Sat
 const t=technicalWindow('today',now),m=technicalWindow('tomorrow',now),r=technicalWindow('next48',now),w=technicalWindow('week',now);
 assert.deepEqual([t.from,t.to,t.hours,t.hourly_limited],['2026-12-05T17:00','2026-12-06T00:00',7,false]);
 assert.deepEqual([m.from,m.to,m.hours,m.hourly_limited],['2026-12-06T00:00','2026-12-07T00:00',24,false]);
 assert.deepEqual([r.from,r.to,r.hours],['2026-12-05T17:00','2026-12-07T17:00',48]);
 assert.deepEqual([w.from,w.to,w.hourly_to,w.hourly_limited],['2026-12-05T17:00','2026-12-12T00:00','2026-12-07T17:00',true]);
 const x=technicalText({...techFixture(),window_aest:w,daily_outlook:{status:'ok',models:['ecmwf_ifs025','ncep_gfs_seamless','dwd_icon_global'],days:[{date_aest:'2026-12-10',models:[{model:'ECMWF',status:'ok',max_c:27,min_c:15,rain_mm:12,gust_kmh:40},{model:'GFS',status:'unavailable'}]}]}});
 assert.match(x,/^VALIDITY: seven days, 2026-12-05T17:00 to 2026-12-12T00:00 AEST \(151 h\)\nLIMITATION: Hourly model values and atmospheric diagnostics cover only the first 48 hours/);
 assert.match(x,/DAILY OUTLOOK, SEVEN DAYS \(ECMWF, GFS, ICON; daily values, no hourly diagnostics beyond 48 h\)/);
 assert.match(x,/2026-12-10: ECMWF max 27° min 15° rain 12 mm gust 40 km\/h; GFS unavailable/);
 assert.match(technicalText({...techFixture(),window_aest:m}),/^VALIDITY: tomorrow, full day, 2026-12-06T00:00 to 2026-12-07T00:00 AEST \(24 h\)\n\n/);
});
test('final review 3: full hourly copy has every hour and field; sources keep their own run and fallback state',()=>{
 const T=techFixture();
 const full=technicalText(T,{detail:'full'});
 assert.match(full,/HOURLY BY MODEL, EVERY HOUR/);assert.match(full,/05\/09h 27 \/ 0 \/ 20 \/ 48 \/ 15 \/ 10 \/ 9 from 270 \/ 19 \/ 900/);
 assert.match(full,/05\/10h 28 \//,'every hour, not every third');
 assert.match(full,/05\/09h 900 \/ -20 \/ -2 \/ 4300 \/ 32 \/ 45 \/ 60 \/ 6\.5 \/ -0\.4 \/ -0\.2/);
 const compact=technicalText(T);assert.doesNotMatch(compact,/05\/10h/);assert.match(compact,/full hourly copy: detail=full/);
 assert.match(full,/Surface hourly values: At a Glance request, checked .*Run times are not requested by this source\./);
 assert.match(full,/  UKMO: ensemble_median_fallback \(ukmo_ensemble\), fallback because timeout; retrieved/);
 assert.match(full,/  UKMO: deterministic; run 2026-12-05T00:00:00Z \(5 h old\); severe assessment data in memory \(no request\)/);
 assert.match(full,/  GFS: ensemble_control_fallback \(ncep_gefs\); run unknown; not_retrieved: the severe assessment used ensemble_control_fallback/);
});
function techFixture(){
 return {window_aest:{period:'today',label:'rest of today',from:'2026-12-05T09:00',to:'2026-12-06T00:00',hours:15,hourly_from:'2026-12-05T09:00',hourly_to:'2026-12-06T00:00',hourly_hours:15,hourly_limited:false,note:null},
  observations:{status:'ok',station:'Toowoomba',age_minutes:6,latest:{temperature_c:30,dew_point_c:15.7,relative_humidity_percent:42,wind_direction:'NNW',wind_kmh:13,gust_kmh:22,pressure_msl_hpa:1014.8,rain_since_9am_mm:0},trend_3h:{hours:3,temperature_change_c:3,dew_point_change_c:-1,pressure_change_hpa:-1.2,wind_then:'E 9 km/h',wind_now:'NNW 13 km/h'}},
  regional_observations:[{station:'Oakey',status:'ok',temperature_c:31,dew_point_c:14,wind:'N 15 km/h',gust_kmh:26,rain_since_9am_mm:0,pressure_msl_hpa:1014,age_minutes:5},{station:'Dalby',status:'unavailable'}],
  surface_source:{source:'At a Glance request',checked_utc:'2026-12-05T05:00:00Z',errors:[],models:[{model:'ECMWF',source_kind:'deterministic',retrieved_utc:'2026-12-05T05:00:00Z'},{model:'UKMO',source_kind:'ensemble_median_fallback',ensemble_model:'ukmo_ensemble',fallback_reason:'timeout',retrieved_utc:'2026-12-05T05:00:00Z'}]},
  ingredient_source:{source:'Severe assessment request (six sampled points; centre point shown)',checked_utc:'2026-12-05T05:00:00Z',models:{
   UKMO:{severe_source_kind:'deterministic',run_init_utc:'2026-12-05T00:00:00Z',run_age_hours:5,run_stale:false,status:'ok',via:'severe assessment data in memory (no request)'},
   GFS:{severe_source_kind:'ensemble_control_fallback',fallback:{ensemble_model:'ncep_gefs'},run_init_utc:null,status:'not_retrieved',detail:'the severe assessment used ensemble_control_fallback for this model; no centre-point deterministic ingredients'}}},
  per_model_hours:[0,1,2].map(k=>({model:'ECMWF',time_aest:'2026-12-05T'+String(9+k).padStart(2,'0')+':00',temperature_c:27+k,rain_mm:0,pop_percent:20,humidity_percent:48,dew_point_c:15,cloud_percent:10,wind_kmh:9,wind_dir_deg:270,gust_kmh:19,cape_jkg:900})),
  ingredients:{UKMO:[0,1].map(k=>({time_aest:'2026-12-05T'+String(9+k).padStart(2,'0')+':00',cape_jkg:900,cin_jkg:-20,lifted_index:-2,freezing_level_m:4300,pw_mm:32,shear_10m_500_kmh:45,shear_850_300_kmh:60,lapse_700_500_c_per_km:6.5,omega_700_pa_s:-0.4,omega_500_pa_s:-0.2}))},
  disagreements:{lines:[],assessed:{temperature:15,rain:15,'instability (CAPE)':15},not_assessed:[],notes:[]},agreement:null,missing_fields:{UKMO:{surface:['pop_percent'],ingredients:['lifted_index','pw_mm']}},daily_outlook:null,
  storm_environment:{status:'ok',covers_hours:48,daily:[{date_aest:'2026-12-05',levels:{development:2,organised:1,hail:0,wind:1,rain:1},main_period:'Sat afternoon',where:['Dalby']}],confidence:{label:'Moderate'}},
  verification:{comparison:{d0:{days_scored:15,expected_hours_per_day:19,models:{ukmo:{temperature_mae_c:0.7}},ranking:'insufficient'}},note:'Toowoomba station verification only (public report).'},
  radar:{status:'ok',newest_frame_age_minutes:8,source:'RainViewer past frames'},warnings:{status:'feed_retrieved',feed_ok:true,checked_utc:'2026-12-05T05:30:00Z',local_active:0,regional_active:0,active:[]},freshness:{},
  excluded:['independent-engine predictions (private)','shadow diagnostics (shadow mode only)']};
}
test('audit 2: technical text has every section, labels missing data, and excludes private engine and shadow data',()=>{
 const x=technicalText(techFixture(),{mode:'independent'});
 for(const h of ['VALIDITY','OBSERVATIONS','SOURCES','HOURLY BY MODEL','INGREDIENTS BY MODEL','MODEL DISAGREEMENTS','STORM ENVIRONMENT','LOCAL VERIFICATION','RADAR AND WARNINGS','MISSING FIELDS'])assert.ok(x.includes(h),h);
 assert.match(x,/Trend over 3 h: temperature 3°, dew point -1°, pressure -1\.2 hPa, wind E 9 km\/h → NNW 13 km\/h/);
 assert.match(x,/Dalby: unavailable/);assert.match(x,/UKMO: pop_percent, lifted_index, pw_mm/);
 assert.match(x,/No large disagreement in temperature, rain or instability over the common hours \(temperature 15 h, rain 15 h, instability \(CAPE\) 15 h\)/);
 assert.match(x,/Not included: independent-engine predictions \(private\); shadow diagnostics/);
 assert.doesNotMatch(x,/BOM FORECAST/);assert.doesNotMatch(x,/wbz|hgz|engine forecast|issued_forecast/i);
 const src=readFileSync(new URL('../technical-briefing.js',import.meta.url),'utf8');
 assert.doesNotMatch(src,/engine-access|engineReport|matchedRecords|shadow_diagnostics|modelDiagnostics/,'no private engine or shadow sources');
});

test('audit 3: connector names the latest published Android release (from the release record) and not the installed one',()=>{
 // The development build (build.gradle) and the latest published release are separate: the build is either that
 // release or a newer, unpublished one with a higher version code. The connector names only what was published.
 const gradle=readFileSync(new URL('../android-app/app/build.gradle.kts',import.meta.url),'utf8');
 const rec=JSON.parse(readFileSync(new URL('../android-app/releases.json',import.meta.url),'utf8'));
 const pub=rec.published.find(r=>r.version===rec.latest_published);
 assert.ok(pub,'latest_published is in the published list');
 assert.equal(ANDROID_LATEST_RELEASE,rec.latest_published);
 assert.equal(androidInfo().latest_release_url,'https://github.com/dennisp5-alt/seq-radar-warnings-mcp/releases/tag/'+pub.tag);
 const build=/versionName = "([^"]+)"/.exec(gradle)[1],code=Number(/versionCode = (\d+)/.exec(gradle)[1]);
 const cmp=(x,y)=>{const a=x.split('.').map(Number),b=y.split('.').map(Number);for(let i=0;i<3;i++)if((a[i]||0)!==(b[i]||0))return (a[i]||0)-(b[i]||0);return 0;};
 if(build===pub.version)assert.equal(code,pub.version_code,'same version, same version code');
 else{assert.ok(cmp(build,pub.version)>0,'build '+build+' is newer than published '+pub.version);assert.ok(code>pub.version_code,'version code '+code+' > '+pub.version_code);
  assert.ok(!rec.published.some(r=>r.version===build),'an unpublished build is not listed as published');}
 for(const r of rec.published)assert.match(r.tag,/^seq-weather-android-v\d+\.\d+\.\d+$/);
 const a=androidInfo();assert.equal(a.installed_version,null);assert.match(a.installed_note,/not reported to the server/);
 const av=readFileSync(new URL('../appview.js',import.meta.url),'utf8');
 assert.match(av,/severe_v2:a\.severe_v2/);assert.match(av,/models_v2:a\.models_v2/);assert.match(av,/scope:a\.scope/);
 const idx=readFileSync(new URL('../index.js',import.meta.url),'utf8');
 assert.match(idx,/registerTool\('get_daily_briefing'/);
});

// e2e 29 Dec (run 52418604621): an empty hourly source must be stated as a data gap, never left as an empty table.
test('technical text states missing hourly surface values instead of printing an empty section',()=>{
 const t={...techFixture(),per_model_hours:[],surface_source:{...techFixture().surface_source,errors:['ECMWF: timeout after 8000 ms']}};
 for(const detail of ['full','compact']){
  const x=technicalText(t,{detail});
  assert.match(x,/No hourly surface values for this period: the At a Glance request returned none \(ECMWF: timeout after 8000 ms\)\. This is a data gap, not calm or dry weather\./);
 }
 assert.doesNotMatch(technicalText(techFixture(),{detail:'full'}),/No hourly surface values/);
});
