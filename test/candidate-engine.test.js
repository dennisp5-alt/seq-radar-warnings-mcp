// Candidate engine (Stage 2, shadow): behaviour of each change, production isolation, BOM independence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { candidateAssessment, candidateHazards, capeQc, nowcastBoundary, moistureFluxConvergence, OPTIONS_ALL, CANDIDATE_EXTRA_FIELDS } from '../candidate/engine.js';
import { stripExtras, productionOnSameInputs } from '../candidate/job.js';
import { pointHours, hazards as prodHazards } from '../severe-core.js';
import { hourly, list, POINTS } from './candidate-world.js';
const W={fromAest:'2026-12-07T00:00',toAest:'2026-12-08T00:00'};
const models=['ecmwf_ifs025','ncep_gfs_seamless','dwd_icon_global','ukmo_global_deterministic_10km'];
const run=(o,{per=null,opts}={})=>candidateAssessment({fetched:models.map(m=>({model:m,list:per?.[m]??list(o),fields:Object.keys(hourly({n:1})).filter(k=>k!=='time'),source_kind:'deterministic'})),points:POINTS,...W,...(opts?{opts}:{})});
const ING={instability:3,lift:true,capped:false,dry:false,shear:2,lapse:0,hgz:0,melt:'neutral',fzl_low:true,mid_wind:0,dry_subcloud:false,pw:1,slow:false,boundary:null};

test('hail rule: high CAPE alone never raises hail; growth-zone support and a non-limiting melting level are needed',()=>{
 assert.equal(candidateHazards({...ING}).hail,0,'CAPE class 3 with no lapse-rate or growth-zone support: no hail signal');
 assert.equal(candidateHazards({...ING,hgz:3,melt:'limiting'}).hail,1,'strong growth zone but melting limits it to "some"');
 assert.equal(candidateHazards({...ING,hgz:3,melt:'favourable'}).hail,3);
 assert.equal(candidateHazards({...ING,hgz:2,lapse:0,melt:'neutral'}).hail,2,'growth-zone buoyancy can stand in for a marginal 700–500 hPa lapse rate (the 7 Dec veto)');
 assert.equal(candidateHazards({...ING,hgz:3,melt:'favourable',shear:0}).hail,1,'weak shear: at most "some" (pulse hail)');
 assert.equal(candidateHazards({...ING,hgz:3,melt:null,fzl_low:null}).hail,2,'melting level unknown: never the top class');
 assert.equal(candidateHazards({...ING,hgz:null,lapse:null}).hail,null,'no growth-zone information at all: insufficient, not zero');
});

test('hail regression shape of 7 Dec: lapse 6.1 °C/km, shear about 40 km/h, CAPE 1400–2900 J/kg',()=>{
 const o={lapse:6.1,t2:29,td2:19,t850:20,td850:14,provCape:1800,windMid:[52,275],wind10:[12,320]};
 const a=run(o);
 const prod=productionOnSameInputs(models.map(m=>({model:m,list:list(o)})),POINTS,W.fromAest,W.toAest);
 const pLevels=Math.max(...prod.blocks.map(b=>b.levels.hail??-1));
 assert.equal(pLevels,0,'production: the 700–500 hPa lapse-rate veto gives hail 0');
 assert.ok(a.levels.hail>=1,'candidate: growth-zone buoyancy lifts the veto (hail '+a.levels.hail+')');
 assert.ok(a.levels.hail<=2,'but not to the top class on these ingredients');
});

test('elevated convection: surface parcel stable overnight, elevated parcel buoyant; provider CAPE not assumed surface-based',()=>{
 // Night: 2 m cooled to 17 °C under an 850 hPa layer at 20 °C (inversion); provider reports 0 J/kg.
 const o={t2:17,td2:15,t850:20,td850:16,lapse:6.8,provCape:0,cin:-300,windMid:[55,275],precip:0.8,tdDep:4};
 const a=run(o);
 const c=a.centre[0].hours[3];
 assert.ok(c.sb<100&&c.mu>=250,'sb '+c.sb+' mu '+c.mu);assert.equal(c.elev,true);
 assert.ok(a.per_model[0].elevated_hours>0);
 // Production on the same data: provider CAPE 0 gives development 0.
 const rows=pointHours(list(o)[0].hourly,690,W.fromAest,W.toAest);
 assert.equal(Math.max(...rows.map(r=>r.hazards.development)),0);
 assert.ok(a.levels.development>=1,'candidate development '+a.levels.development);
 const noElev=run(o,{opts:{...OPTIONS_ALL,elevated:false}});
 assert.equal(noElev.levels.development,0,'switching the change off restores the production behaviour');
});

test('boundary: counted only with instability, moisture and forcing; organised rises by at most one class and only with shear',()=>{
 assert.equal(candidateHazards({...ING,shear:1,boundary:{supported:true}}).organised,2);
 assert.equal(candidateHazards({...ING,shear:0,boundary:{supported:true}}).organised,0,'no shear: no boost');
 assert.equal(candidateHazards({...ING,shear:1,instability:1,boundary:{supported:true}}).organised,1,'weak instability: no boost');
 assert.equal(candidateHazards({...ING,shear:1,boundary:{supported:false}}).organised,1,'unsupported wind change: no boost');
 // Series: an easterly change at 21:00 with a 3 °C fall, moist, raining, unstable.
 const per=i=>i>=21?{wind10:[25,100],t2:23,td2:18,precip:1}:{wind10:[12,300],t2:26,td2:18,precip:0.6};
 const a=run({},{per:Object.fromEntries(models.map(m=>[m,POINTS.map(()=>({elevation:690,hourly:hourly({per})}))]))});
 assert.ok(a.per_model[0].boundary_hours.signal>=1&&a.per_model[0].boundary_hours.supported>=1);
 const dry=i=>({...per(i),td2:5,precip:0});
 const b=run({},{per:Object.fromEntries(models.map(m=>[m,POINTS.map(()=>({elevation:690,hourly:hourly({per:dry,vv:0,td850:2})}))]))});
 assert.equal(b.per_model[0].boundary_hours.supported,0,'dry, no forcing: signal noted but not supported');
});

test('heavy rain: profile moisture where the provider has none; propagation and repeats raise by bounded steps; model totals never multiplied',()=>{
 const noPw=run({omit:['total_column_integrated_water_vapour'],td2:21,td850:16,tdDep:3});
 assert.ok(noPw.levels.rain!==null,'rain assessed from profile precipitable water');
 assert.ok(noPw.per_model[0].pw_source.some(s=>/profile/.test(s)));
 // Repeated convection: two separated episodes at each point.
 const ep=i=>({precip:(i>=13&&i<=15)||(i>=20&&i<=22)?2:0});
 const base={pw:45,provCape:2200,t2:29,td2:20};
 const one=run({...base,per:i=>({precip:i>=13&&i<=15?2:0})}),two=run({...base,per:ep});
 assert.ok(two.levels.rain>=one.levels.rain);
 assert.ok(two.centre[0].hours.some(h=>/R/.test(h.rain_ctx||'')),'repeated-convection flag set');
 // Doubling modelled rain amounts changes nothing: amounts are only a signal.
 const dbl=run({...base,per:i=>({precip:ep(i).precip*2})});
 assert.deepEqual(dbl.levels,two.levels);
 assert.ok(two.levels.rain<=3);
});

test('missing fields: reported per model; a hazard without inputs is insufficient (null), never "limited"',()=>{
 const gap=list({omit:['temperature_700hPa','temperature_600hPa','temperature_500hPa','temperature_400hPa','temperature_300hPa','freezing_level_height','dew_point_700hPa','dew_point_600hPa','dew_point_500hPa']});
 const per=Object.fromEntries(models.map(m=>[m,m==='ukmo_global_deterministic_10km'?gap:list({})]));
 const fields=Object.keys(hourly({n:1})).filter(k=>k!=='time');
 const a=candidateAssessment({fetched:models.map(m=>({model:m,list:per[m],fields,source_kind:'deterministic'})),points:POINTS,...W});
 const uk=a.per_model.find(m=>m.model==='ukmo_global_deterministic_10km');
 assert.ok(uk.fields.missing.includes('temperature_500hPa'));
 assert.equal(uk.hazard_coverage.hail,0);assert.equal(uk.levels.hail,null);
 assert.ok(!a.coverage.hail.effective_models.includes('ukmo_global_deterministic_10km'));
 assert.equal(a.coverage.hail.models_attempted,4);assert.equal(a.coverage.hail.effective_coverage,0.75);
 assert.ok(a.coverage.hail.confidence&&'uncertainty_spread_classes' in a.coverage.hail);
});

test('UKMO-style CAPE QC: flagged against its own profile and the other models; raw kept; no fixed rejection threshold',()=>{
 const per=Object.fromEntries(models.map(m=>[m,list(m==='ukmo_global_deterministic_10km'?{provCape:9820}:{provCape:1300})]));
 const a=run({},{per});
 assert.ok(a.qc.questionable>0);
 const d=a.qc.decisions.find(x=>x.model==='ukmo_global_deterministic_10km');
 assert.equal(d.provider_cape,9820,'raw value retained');assert.equal(d.questionable,true);assert.match(d.decision,/kept raw/);
 assert.ok(a.levels_without_qc,'consensus also given without QC');
 // A very large value that the model's own profile supports is flagged for review but NOT treated as questionable.
 const hot={t2:36,td2:26,t850:24,td850:20,lapse:7.8,tdDep:3};
 const per2=Object.fromEntries(models.map(m=>[m,list({...hot,provCape:m==='ukmo_global_deterministic_10km'?6500:5200})]));
 const b=run({},{per:per2});
 const ud=b.qc.decisions.filter(x=>x.model==='ukmo_global_deterministic_10km');
 assert.ok(ud.length&&ud.every(x=>x.extreme&&!x.questionable),'6500 J/kg backed by its own profile: flag only');
});

test('surface moisture-flux convergence: inflow towards the centre is positive',()=>{
 const phys=POINTS.map((p,k)=>{const dx=p.longitude-POINTS[0].longitude,dy=p.latitude-POINTS[0].latitude;const n=Math.hypot(dx,dy)||1;
  return {q2:15,u10v10:k===0?{u:0,v:0}:{u:-dx/n*20,v:-dy/n*20}};});
 assert.ok(moistureFluxConvergence(POINTS,phys)>0);
 assert.ok(moistureFluxConvergence(POINTS,phys.map(x=>({...x,u10v10:{u:-x.u10v10.u,v:-x.u10v10.v}})))<0);
});

test('production isolation: candidate-only fields are removed before the production rules, which give identical results',()=>{
 const withExtras=list({});
 for(const loc of withExtras)assert.ok(CANDIDATE_EXTRA_FIELDS.every(f=>f in loc.hourly));
 const stripped=stripExtras(withExtras);
 for(const loc of stripped)assert.ok(CANDIDATE_EXTRA_FIELDS.every(f=>!(f in loc.hourly)));
 const a=productionOnSameInputs(models.map(m=>({model:m,list:stripped})),POINTS,W.fromAest,W.toAest);
 const b=productionOnSameInputs(models.map(m=>({model:m,list:withExtras})),POINTS,W.fromAest,W.toAest);
 assert.deepEqual(a,b,'production rules ignore the extra fields anyway');
 // The production modules are not modified by this stage.
 for(const f of ['severe-core.js','severe-models.js','severe.js']){const s=readFileSync(new URL('../'+f,import.meta.url),'utf8');assert.ok(!/candidate/i.test(s),f+' must not reference the candidate');}
});

test('independence: the candidate reads no BOM forecast or warning module, and its inputs are model data only',()=>{
 for(const f of readdirSync(new URL('../candidate/',import.meta.url)).filter(x=>x.endsWith('.js'))){
  const s=readFileSync(new URL('../candidate/'+f,import.meta.url),'utf8');
  for(const bad of ['bomforecast','localwarnings','feeds.js','officialWarnings','baseline.js'])assert.ok(!s.includes(bad),f+' imports '+bad);
 }
 const a=run({});assert.match(a.inputs,/model data only/);
});

test('nowcast layer: measured wind change with a temperature fall and gusts, kept separate',()=>{
 const rows=[{time_utc:'2026-12-07T11:00:00Z',wind_direction:'NW',temperature_c:27,gust_kmh:20},{time_utc:'2026-12-07T11:22:00Z',wind_direction:'E',temperature_c:23,gust_kmh:61},
  {time_utc:'2026-12-07T12:14:00Z',wind_direction:'SE',temperature_c:18.3,gust_kmh:82}];
 const n=nowcastBoundary(rows);
 assert.equal(n.events.length,1);assert.equal(n.events[0].time_utc,'2026-12-07T11:22:00Z');assert.match(n.layer,/nowcast/);
 assert.equal(nowcastBoundary(rows,{beforeUtcMs:Date.parse('2026-12-07T11:10:00Z')}).events.length,0,'nothing after the issue time');
});
