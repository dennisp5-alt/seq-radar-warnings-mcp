// End-to-end assessment with every upstream mocked: no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { severeAssessment, SAMPLING, FIELDS } from '../severe.js';
import { localSeries, resolutionAt } from '../local-series.js';

const NOW=Date.UTC(2026,10,16,0,0); // 10:00 AEST Monday 16 Nov 2026
function hourly(fields,fn){
 const h={time:[]};
 for(let i=0;i<72;i++){
  const t=new Date(Date.parse('2026-11-16T00:00:00Z')+i*3600000).toISOString().slice(0,16);
  h.time.push(t);
  const hh=Number(t.slice(11,13));
  for(const f of fields)(h[f]??=[]).push(fn(f,hh,i));
 }
 return h;
}
// Afternoon instability with westerly shear; each model can scale CAPE and shear.
function value(f,hh,{cape=1,shear=1,blank=[],from=12,to=19}){
 if(blank.includes(f))return null;
 const aft=hh>=from&&hh<=to;
 const base={temperature_2m:aft?31:20,dew_point_2m:18,precipitation:aft?1.2:0,cape:aft?1800*cape:200,
  convective_inhibition:-30,lifted_index:aft?-5:0,freezing_level_height:4300,wind_speed_10m:12,wind_direction_10m:80,
  wind_gusts_10m:35,total_column_integrated_water_vapour:42,
  temperature_850hPa:18,temperature_700hPa:6,temperature_600hPa:-2,temperature_500hPa:-11,dew_point_850hPa:12,dew_point_700hPa:-2,
  geopotential_height_850hPa:1500,geopotential_height_700hPa:3150,geopotential_height_600hPa:4400,
  geopotential_height_500hPa:5850,geopotential_height_400hPa:7550,
  wind_speed_850hPa:30*shear,wind_direction_850hPa:300,wind_speed_700hPa:45*shear,wind_direction_700hPa:280,
  wind_speed_500hPa:65*shear,wind_direction_500hPa:270,wind_speed_400hPa:80*shear,wind_direction_400hPa:270,
  wind_speed_300hPa:95*shear,wind_direction_300hPa:270,vertical_velocity_700hPa:0.1,vertical_velocity_500hPa:0.1};
 return base[f]??null;
}
function mockFetch(spec){
 const calls=[];
 globalThis.fetch=async(input)=>{
  const url=new URL(String(input));calls.push(url.href);
  const send=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
  if(url.pathname.endsWith('/static/meta.json')){
   if(spec.metaDown==='all'||(spec.metaDown==='api'&&url.hostname==='api.open-meteo.com'))return send({error:true,reason:'Not Found'},404);
   const age=spec.runAgeHours??6;
   return send({last_run_initialisation_time:NOW/1000-age*3600,last_run_availability_time:NOW/1000-(age-3)*3600});
  }
  if(url.hostname==='api.open-meteo.com'){
   const model=url.searchParams.get('models'),m=spec.models?.[model];
   if(!m)return send({error:true,reason:'down'},503);
   const n=url.searchParams.get('latitude').split(',').length;
   const fields=url.searchParams.get('hourly').split(',');
   return send(Array.from({length:n},()=>({latitude:-27.5,longitude:151.9,elevation:600,hourly:hourly(fields,(f,hh)=>value(f,hh,m))})));
  }
  if(url.hostname==='ensemble-api.open-meteo.com'){
   const m=spec.ensembles?.[url.searchParams.get('models')];
   if(!m)return send({error:true,reason:'down'},503);
   const fields=url.searchParams.get('hourly').split(',');
   return send({latitude:-27.5,longitude:151.9,elevation:600,hourly:hourly(fields,(f,hh)=>value(f,hh,m))});
  }
  return new Response('unavailable',{status:404});
 };
 return calls;
}
const run=spec=>{mockFetch(spec);return severeAssessment({area:'toowoomba',nowMs:NOW,useCache:false});};

test('all upstream sources down: insufficient environmental data, no class, no probability',async()=>{
 const r=await run({});
 assert.equal(r.status,'insufficient_environmental_data');
 assert.equal(r.assessments.development.label,'Insufficient information');
 assert.equal(r.confidence.label,'Insufficient information');
 assert.match(r.simple.what_could_happen,/not enough model information/);
 assert.ok(!JSON.stringify(r).match(/probability"|percent_chance|chance_of_storm/i),'no probability fields');
 assert.ok(r.models.every(m=>m.status==='unavailable'&&m.reason));
});

const UKMO_MISSING=['lifted_index','freezing_level_height','total_column_integrated_water_vapour'];
test('four models: one request per model for every sampled point, aligned evidence with type labels',async()=>{
 const calls=mockFetch({models:{ecmwf_ifs025:{},ncep_gfs_seamless:{},dwd_icon_global:{},ukmo_global_deterministic_10km:{blank:UKMO_MISSING}}});
 const r=await severeAssessment({area:'toowoomba',nowMs:NOW,useCache:false});
 assert.equal(r.status,'ok');
 const forecastCalls=calls.filter(u=>u.includes('api.open-meteo.com/v1/forecast'));
 assert.equal(forecastCalls.length,4,'one multi-point request per model');
 const uk=r.models.find(m=>m.model==='ukmo_global_deterministic_10km');
 assert.equal(uk.status,'ok');assert.equal(uk.source_kind,'deterministic');
 assert.equal(uk.field_coverage.lifted_index,'unavailable');
 assert.equal(uk.field_coverage.cape,'complete');
 const ukEv=r.evidence.find(x=>x.model==='ukmo_global_deterministic_10km').aligned;
 assert.equal(ukEv.freezing_level_agl.type,'calculated','UKMO freezing level interpolated from pressure levels');
 assert.ok(calls.some(u=>u.includes('/data/ukmo_global_deterministic_10km/static/meta.json')),'UKMO run time looked up');
 assert.equal(new URL(forecastCalls[0]).searchParams.get('latitude').split(',').length,SAMPLING.toowoomba.points.length);
 assert.equal(r.window_aest.from,'2026-11-16T10:00');
 assert.equal(r.window_aest.to,'2026-11-18T10:00');
 assert.equal(r.geography.length,6);
 assert.ok(r.assessments.development.level>=2);
 assert.equal(r.timing.most_important_period.block_start_aest,'2026-11-16T12:00');
 const e=r.evidence[0].aligned;
 assert.equal(e.bulk_shear_0_6km.type,'calculated');
 assert.equal(e.wind_difference_10m_500hpa.type,'approximation');
 assert.match(e.wind_difference_10m_500hpa.method,/NOT 0–6 km/);
 assert.equal(e.cloud_base_estimate.type,'estimated');
 assert.ok(r.unavailable.some(u=>/helicity/i.test(u.field)),'SRH declared unavailable');
 assert.ok(r.models.every(m=>m.run.run_init_utc&&m.run.stale===false));
 assert.equal(r.models[0].field_coverage.cape,'complete');
 assert.ok(r.baseline.existing_app_rule.today===true);
 assert.match(r.disclaimer,/not a warning or a probability/);
});

test('equal blocks: the one with more supportive hours is the main period, not the earliest',async()=>{
 // Instability 16:00–23:00 AEST: two hours in the 12:00 block, six in the 18:00 block.
 const w={from:16,to:23};
 mockFetch({models:{ecmwf_ifs025:w,ncep_gfs_seamless:w,dwd_icon_global:w}});
 const r=await severeAssessment({area:'toowoomba',nowMs:NOW,useCache:false});
 const b=k=>r.timing.blocks.find(x=>x.block_start_aest==='2026-11-16T'+k);
 assert.deepEqual(b('12:00').levels,b('18:00').levels,'the two blocks have equal classes');
 assert.ok(b('18:00').support>b('12:00').support);
 assert.equal(r.timing.most_important_period.block_start_aest,'2026-11-16T18:00');
 assert.equal(r.timing.most_important_period.tie_break,'most supporting evidence');
 assert.ok(r.timing.most_important_period.also_possible.some(l=>/12/.test(l)||/noon|midday/i.test(l)));
 assert.equal(r.daily.find(d=>d.date_aest==='2026-11-16').main_period.from_aest,'2026-11-16T18:00');
});

test('model fallback is identified: GFS down uses GEFS control, ICON has no fallback',async()=>{
 const r=await run({models:{ecmwf_ifs025:{}},ensembles:{ncep_gefs_seamless:{}}});
 const gfs=r.models.find(m=>m.model==='ncep_gfs_seamless');
 assert.equal(gfs.source_kind,'ensemble_control_fallback');
 assert.equal(gfs.ensemble_model,'ncep_gefs_seamless');
 assert.match(gfs.label,/fallback/);
 assert.equal(gfs.points,1,'fallback is centre point only');
 const icon=r.models.find(m=>m.model==='dwd_icon_global');
 assert.equal(icon.status,'unavailable');
 assert.equal(r.status,'partial');
 assert.ok(r.confidence.reasons.some(x=>/ensemble control/.test(x)));
 assert.equal(r.evidence.find(x=>x.model==='ncep_gfs_seamless').aligned.cape.type,'direct (ensemble control)');
});

test('source disagreement lowers confidence and one outlier cannot raise the class',async()=>{
 const r=await run({models:{ecmwf_ifs025:{cape:2,shear:1.4},ncep_gfs_seamless:{cape:0.05,shear:0.2},dwd_icon_global:{cape:0.05,shear:0.2}}});
 const lv=r.assessments.organised.by_model;
 assert.notEqual(lv.ecmwf_ifs025,lv.ncep_gfs_seamless);
 assert.ok(r.assessments.organised.level<=1,'second-highest model decides');
 assert.ok(r.confidence.reasons.some(x=>/disagree/.test(x)));
});

test('stale model runs are flagged',async()=>{
 const r=await run({models:{ecmwf_ifs025:{},ncep_gfs_seamless:{},dwd_icon_global:{}},runAgeHours:30});
 assert.ok(r.models.every(m=>m.run.stale===true));
 assert.ok(r.confidence.reasons.some(x=>/older than expected/.test(x)));
});

test('run time: S3 mirror used when the API host fails; unknown run time lowers confidence',async()=>{
 const a=await run({models:{ecmwf_ifs025:{},ncep_gfs_seamless:{},dwd_icon_global:{}},metaDown:'api'});
 assert.ok(a.models.every(m=>m.run.run_init_utc));
 const b=await run({models:{ecmwf_ifs025:{},ncep_gfs_seamless:{},dwd_icon_global:{}},metaDown:'all'});
 assert.ok(b.models.every(m=>m.run.run_init_utc===null&&m.run.run_error));
 assert.ok(b.confidence.reasons.some(x=>/run time could not be confirmed/.test(x)));
 assert.notEqual(b.confidence.label,'High');
});

test('adjacent blocks with the same classes are reported as one period',async()=>{
 const r=await run({models:{ecmwf_ifs025:{},ncep_gfs_seamless:{},dwd_icon_global:{}}});
 const p=r.timing.most_important_period;
 assert.equal(p.block_start_aest,'2026-11-16T12:00');
 assert.ok(p.blocks_spanned>=1);
 assert.match(p.label,/^Mon afternoon/);
});

test('missing provider fields are reported, not filled',async()=>{
 const blank=['convective_inhibition','lifted_index','freezing_level_height','vertical_velocity_700hPa','vertical_velocity_500hPa'];
 const r=await run({models:{ecmwf_ifs025:{blank},ncep_gfs_seamless:{},dwd_icon_global:{}}});
 const ec=r.models.find(m=>m.model==='ecmwf_ifs025');
 for(const f of blank)assert.equal(ec.field_coverage[f],'unavailable');
 const ev=r.evidence.find(x=>x.model==='ecmwf_ifs025').aligned;
 assert.equal(ev.cin.type,'unavailable');assert.equal(ev.cin.value,null);
 assert.equal(ev.freezing_level_agl.type,'calculated','ECMWF freezing level computed from the profile');
 assert.ok(FIELDS.includes('convective_inhibition'),'CIN is actually requested');
});

test('each model owns its fields and reports its grid',async()=>{
 const blank=['convective_inhibition','freezing_level_height'];
 const r=await run({models:{ecmwf_ifs025:{blank},ncep_gfs_seamless:{},dwd_icon_global:{}}});
 const ec=r.evidence.find(x=>x.model==='ecmwf_ifs025'),gfs=r.evidence.find(x=>x.model==='ncep_gfs_seamless');
 assert.equal(ec.aligned.cin.value,null,'ECMWF CIN is not filled from GFS');
 assert.equal(gfs.aligned.cin.value,-30);
 assert.match(ec.field_owner,/no field is taken from another model/);
 assert.ok(ec.grid&&Number.isFinite(ec.grid.latitude)&&Number.isFinite(ec.grid.elevation_m));
 assert.ok(r.geography[0].model_grids.ecmwf_ifs025);
});

test('missing CAPE everywhere: insufficient, even with winds present',async()=>{
 const blank=['cape','lifted_index'];
 const r=await run({models:{ecmwf_ifs025:{blank},ncep_gfs_seamless:{blank},dwd_icon_global:{blank}}});
 assert.equal(r.status,'insufficient_environmental_data');
 assert.equal(r.assessments.hail.label,'Insufficient information');
});

test('warning types: severe weather warnings are shown, not only thunderstorm warnings',async()=>{
 const { warningType } = await import('../severe.js');
 assert.equal(warningType({title:'Severe Thunderstorm Warning for parts of Toowoomba and Western Downs'}),'severe_thunderstorm');
 assert.equal(warningType({title:'Severe Weather Warning',summary:'heavy rainfall which may lead to flash flooding and damaging winds'}),'severe_weather');
 assert.equal(warningType({title:'Flood Watch for the Condamine'}),'flood');
 assert.equal(warningType({title:'Thunderstorm Warning'}),'thunderstorm');
 assert.equal(warningType({title:'Marine Wind Warning'}),'other');
});

test('local_evidence: every model at the requested place, at one common hour; evidence[] unchanged',async()=>{
 const r=await run({models:{ecmwf_ifs025:{},ncep_gfs_seamless:{},dwd_icon_global:{}}});
 const le=r.local_evidence;
 assert.equal(le.id,SAMPLING.toowoomba.points[0].id);
 assert.ok(le.common_valid_aest,'a common hour exists');
 assert.equal(le.models.length,3);
 for(const m of le.models){
  assert.equal(m.valid_time_aest,le.common_valid_aest);
  assert.equal(m.grid.latitude,r.geography[0].model_grids[m.model].latitude,'grid of the centre point');
  assert.ok(m.aligned.cape&&m.aligned.bulk_shear_0_6km&&m.aligned.low_level_shear);
 }
 assert.equal(r.evidence.length,3,'per-model maximum-support evidence is still there');
 assert.ok(r.evidence.every(e=>'point' in e&&'aligned' in e));
});

test('local_series: every model at the place for every window hour, explicit UTC times, no extra provider request',async()=>{
 const base=await run({models:{ecmwf_ifs025:{},ncep_gfs_seamless:{},dwd_icon_global:{}}});
 const ls=base.local_series;
 assert.equal(ls.schema,'local-series-3');
 assert.equal(ls.id,SAMPLING.toowoomba.points[0].id);
 assert.ok(ls.hours>=24,'the window has its hours');
 assert.equal(ls.valid_utc.length,ls.hours);
 assert.ok(ls.valid_utc.every(v=>/^\d{4}-\d\d-\d\dT\d\d:00:00Z$/.test(v)),'explicit UTC valid times');
 for(let k=1;k<ls.valid_utc.length;k++)assert.equal(Date.parse(ls.valid_utc[k])-Date.parse(ls.valid_utc[k-1]),3600000,'hourly, no gaps');
 assert.equal(ls.models.length,3);
 for(const m of ls.models){
  assert.equal(m.lead_hours.length,ls.hours);assert.equal(m.resolution.length,ls.hours);
  assert.ok(/^[NIU]+$/.test(m.resolution));
  for(const [k,arr] of Object.entries(m.values)){assert.equal(arr.length,ls.hours,k);assert.ok(arr.every(v=>v===null||Number.isFinite(v)),k);}
  assert.ok(m.values.cape.some(v=>v!==null));
  assert.equal(m.grid.latitude,base.geography[0].model_grids[m.model].latitude,'centre-point grid');
  // AR3: winds, 700 hPa moisture and the source (ASL) freezing level, from fields already fetched.
  for(const k of ['wind_10m_speed','wind_10m_from','wind_850hpa','wind_850hpa_from','wind_700hpa_from','wind_500hpa','wind_500hpa_from','dew_point_700hpa','freezing_level_asl'])
   assert.ok(k in m.values,k);
  assert.ok(m.values.wind_10m_speed.some(v=>v!==null));
  assert.ok(m.values.wind_10m_from.every(v=>v===null||(v>=0&&v<=360)),'directions are degrees');
  m.values.freezing_level_asl.forEach((v,i)=>{const agl=m.values.freezing_level_agl[i];if(v!==null&&agl!==null&&m.grid.elevation_m!==null)
   assert.ok(Math.abs(v-agl-m.grid.elevation_m)<=1,'ASL − elevation = AGL (rounded)');});
 }
 // Each value equals the row the assessment derived at that hour (the local_evidence hour is one of them).
 const le=base.local_evidence;const k=ls.valid_utc.indexOf(new Date(Date.parse(le.common_valid_aest+':00+10:00')).toISOString().replace('.000Z','Z'));
 assert.ok(k>=0);
 for(const m of le.models){const s=ls.models.find(x=>x.model===m.model);assert.equal(s.values.cape[k],m.aligned.cape.value);}
 assert.ok(Object.keys(ls.dictionary).includes('freezing_level_agl'));
 assert.equal(ls.dictionary.freezing_level_agl.height_reference,'above ground level (AGL)');
 assert.equal(ls.dictionary.freezing_level_asl.height_reference,'above mean sea level (ASL)');
 assert.equal(ls.dictionary.wind_10m_from.unit,'°');
});

test('local_series adds no provider request: one forecast request per model, and the builder itself never fetches',async()=>{
 const calls=mockFetch({models:{ecmwf_ifs025:{},ncep_gfs_seamless:{},dwd_icon_global:{}}});
 const r=await severeAssessment({area:'toowoomba',nowMs:NOW,useCache:false});
 assert.ok(r.local_series);
 const models=calls.filter(u=>u.includes('/v1/forecast')).map(u=>new URL(u).searchParams.get('models'));
 assert.deepEqual([...models].sort(),['dwd_icon_global','ecmwf_ifs025','ncep_gfs_seamless','ukmo_global_deterministic_10km'],'one forecast request per model, as before (UKMO is asked once and is down in this mock)');
 const saved=globalThis.fetch;globalThis.fetch=()=>{throw new Error('localSeries must not fetch');};
 try{
  const rows=[{time_aest:'2026-12-27T14:00',cape_jkg:900,fzl_type:'direct',fzl_agl_m:3900},{time_aest:'2026-12-27T15:00',cape_jkg:null,fzl_type:'calculated',fzl_agl_m:4000}];
  const ls=localSeries([{model:'ecmwf_ifs025',label:'ECMWF',source_kind:'deterministic',run:{run_init_utc:'2026-12-27T00:00:00.000Z'},perPoint:[{rows,grid:{latitude:-27.5,longitude:152},elevation_m:598}]}],
   {name:'Toowoomba',id:'twb',latitude:-27.56,longitude:151.95});
  assert.deepEqual(ls.valid_utc,['2026-12-27T04:00:00Z','2026-12-27T05:00:00Z']);
  assert.deepEqual(ls.models[0].lead_hours,[4,5]);
  assert.equal(ls.models[0].resolution,'II','ECMWF open data is 3-hourly: leads 4 and 5 are interpolated');
  assert.deepEqual(ls.models[0].values.cape,[900,null]);
  assert.match(ls.models[0].types.freezing_level_agl,/^mixed: DC/);
 }finally{globalThis.fetch=saved;}
});

test('temporal resolution follows each provider\'s documented native steps by lead time',()=>{
 assert.equal(resolutionAt('ecmwf_ifs025',6,'deterministic'),'N');assert.equal(resolutionAt('ecmwf_ifs025',7,'deterministic'),'I');
 assert.equal(resolutionAt('ecmwf_ifs025',147,'deterministic'),'I');assert.equal(resolutionAt('ecmwf_ifs025',150,'deterministic'),'N');
 assert.equal(resolutionAt('ecmwf_ifs025',144,'deterministic'),'N');
 assert.equal(resolutionAt('ncep_gfs_seamless',47,'deterministic'),'N');assert.equal(resolutionAt('ncep_gfs_seamless',121,'deterministic'),'I');
 assert.equal(resolutionAt('dwd_icon_global',77,'deterministic'),'N');assert.equal(resolutionAt('dwd_icon_global',79,'deterministic'),'I');assert.equal(resolutionAt('dwd_icon_global',81,'deterministic'),'N');
 assert.equal(resolutionAt('ukmo_global_deterministic_10km',53,'deterministic'),'N');assert.equal(resolutionAt('ukmo_global_deterministic_10km',55,'deterministic'),'I');
 assert.equal(resolutionAt('ukmo_global_deterministic_10km',57,'deterministic'),'N');
 assert.equal(resolutionAt('ecmwf_ifs025',6,'ensemble_control_fallback'),'U');
 assert.equal(resolutionAt('ncep_gfs_seamless',null,'deterministic'),'U');
 assert.equal(resolutionAt('unknown_model',6,'deterministic'),'U');
});

test('local_series provenance: derivation, levels and temporal meaning per parameter; grid and elevation sources; run provenance not claimed',async()=>{
 const r=await run({models:{ecmwf_ifs025:{},ncep_gfs_seamless:{},dwd_icon_global:{}}});const ls=r.local_series;
 for(const [k,d] of Object.entries(ls.dictionary)){assert.ok(d.derivation,k);assert.ok(['surface','pressure','mixed','column'].includes(d.levels),k);assert.ok(d.temporal,k);}
 assert.equal(ls.dictionary.bulk_shear_0_6km.derivation,'vertical interpolation between provider pressure levels');
 assert.match(ls.dictionary.model_rain.temporal,/^sum over the preceding hour/);
 assert.match(ls.resolution_legend.N,/does NOT mean the value is unmodified/);
 assert.match(ls.run_provenance,/not supplied per value/);
 const gfs=ls.models.find(m=>m.model==='ncep_gfs_seamless');
 assert.equal(gfs.grid.single_grid,false);assert.match(gfs.grid.description,/0\.11°.*0\.25°/);
 assert.match(gfs.grid.elevation_source,/90 m digital elevation model/);
 assert.equal(ls.models.find(m=>m.model==='ecmwf_ifs025').grid.single_grid,true);
});
