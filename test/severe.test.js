// Run with: node --test test/
import test from 'node:test';
import assert from 'node:assert/strict';
import {
 toVector,fromVector,vectorDifference,lapseRate,freezingLevelFromProfile,lclEstimate,deriveHour,ingredients,hazards,
 persistentLevel,blockOf,blockLabel,pointHours,combineModels,modelSpread,runAge,confidence,contingency,scores,
 calibration,timingErrorHours,maxHourlyRain,aestDate,aestHour,levelLabel,timedPeaks,baselineRule,INSUFFICIENT
} from '../severe-core.js';

// A realistic warm-season Darling Downs profile for one hour; override any field.
function profile(o={}){
 return {temperature_2m:30,dew_point_2m:18,precipitation:0,cape:1500,convective_inhibition:-20,lifted_index:-4,
  freezing_level_height:null,wind_speed_10m:10,wind_direction_10m:90,wind_gusts_10m:30,total_column_integrated_water_vapour:40,
  temperature_850hPa:18,temperature_700hPa:6,temperature_600hPa:-2,temperature_500hPa:-10,dew_point_850hPa:12,dew_point_700hPa:0,
  geopotential_height_850hPa:1500,geopotential_height_700hPa:3150,geopotential_height_600hPa:4400,
  geopotential_height_500hPa:5850,geopotential_height_400hPa:7550,
  wind_speed_850hPa:30,wind_direction_850hPa:300,wind_speed_700hPa:40,wind_direction_700hPa:280,
  wind_speed_500hPa:60,wind_direction_500hPa:270,wind_speed_400hPa:75,wind_direction_400hPa:270,
  wind_speed_300hPa:90,wind_direction_300hPa:270,vertical_velocity_700hPa:0.1,vertical_velocity_500hPa:0.1,...o};
}
function hourly(startDay,hours,fn){
 const h={time:[]};
 for(let i=0;i<hours;i++){
  const t=new Date(Date.parse(startDay+'T00:00:00Z')+i*3600000).toISOString().slice(0,16);
  h.time.push(t);
  const p=fn(t,i);
  for(const [k,x]of Object.entries(p))(h[k]??=[]).push(x);
 }
 return h;
}

test('wind vectors: 350° and 10° at the same speed differ by a small amount, not 340°',()=>{
 const d=vectorDifference(toVector(40,350),toVector(40,10));
 assert.ok(Math.abs(d-13.9)<0.2,'got '+d);
 assert.equal(vectorDifference(toVector(40,90),toVector(40,90)),0);
 assert.deepEqual(fromVector(toVector(50,225)),{speed_kmh:50,from_deg:225});
 assert.equal(toVector(null,90),null);
});

test('700–500 hPa lapse rate matches the reviewer hand calculation (5.91 °C/km)',()=>{
 assert.equal(lapseRate(5.3,-10.5,3104,5776),5.91);
 assert.equal(lapseRate(null,-10.5,3104,5776),null);
 assert.equal(lapseRate(5,-10,5776,3104),null,'inverted heights rejected');
});

test('true 0–6 km shear only with geopotential heights; pressure-layer difference is labelled an approximation',()=>{
 const full=deriveHour(hourly('2026-11-16',1,()=>profile()),0,600);
 assert.ok(full.shear_0_6km_kmh>70&&full.shear_0_6km_kmh<80,'interpolated 6 km AGL shear '+full.shear_0_6km_kmh);
 const noZ=deriveHour(hourly('2026-11-16',1,()=>profile({geopotential_height_500hPa:null,geopotential_height_400hPa:null})),0,600);
 assert.equal(noZ.shear_0_6km_kmh,null);
 assert.ok(noZ.shear_10m_500hpa_kmh>0);
 assert.equal(ingredients(noZ,false).shear_source,'10m-500hPa approximation');
 assert.equal(ingredients(full,false).shear_source,'0-6km');
 // Low-level shear depth is reported above ground, not above sea level.
 assert.equal(full.shear_low_depth_km,0.9);
 assert.equal(deriveHour(hourly('2026-11-16',1,()=>profile()),0,null).shear_0_6km_kmh,null,'no ground height, no AGL shear');
});

test('signed CIN: -200 caps, -20 and 0 do not, missing stays missing (never zero)',()=>{
 const ing=c=>ingredients(deriveHour(hourly('2026-11-16',1,()=>profile({convective_inhibition:c})),0,600),true);
 assert.equal(ing(-200).capped,true);
 assert.equal(ing(200).capped,true,'positive-convention provider');
 assert.equal(ing(-20).capped,false);
 assert.equal(ing(0).capped,false);
 assert.equal(ing(0).cin_known,true);
 assert.equal(ing(null).cin_known,false);
 assert.equal(deriveHour(hourly('2026-11-16',1,()=>profile({convective_inhibition:null})),0,600).cin_jkg,null);
 // A strong cap lowers development by one class.
 assert.equal(hazards(ing(-20)).development,2);
 assert.equal(hazards(ing(-200)).development,1);
});

test('CAPE at 12:00 and strongest shear at 19:00 are not combined into one setup',()=>{
 const h=hourly('2026-11-16',24,t=>{
  const hh=Number(t.slice(11,13));
  return profile({cape:hh===12?2500:100,precipitation:hh>=12?1:0,
   wind_speed_500hPa:hh===19?90:10,wind_speed_400hPa:hh===19?110:10,wind_direction_500hPa:270,wind_direction_10m:90});
 });
 const rows=pointHours(h,600,'2026-11-16T00:00','2026-11-17T00:00');
 assert.ok(rows.every(r=>(r.hazards.organised??0)<2),'no single hour has both');
 assert.ok(persistentLevel(rows.map(r=>r.hazards.organised))<2);
 const peaks=timedPeaks(rows);
 assert.equal(peaks.peak_cape.time_aest,'2026-11-16T12:00');
 assert.equal(peaks.peak_shear.time_aest,'2026-11-16T19:00');
 assert.equal(peaks.peaks_hours_apart,7);
 assert.match(peaks.note,/not a combined setup/);
});

test('CIN extremes: strongest and weakest cap are reported separately, signed',()=>{
 const h=hourly('2026-11-16',4,(t,i)=>profile({convective_inhibition:[-5,-180,null,-40][i]}));
 const p=timedPeaks(pointHours(h,600,'2026-11-16T00:00','2026-11-17T00:00'));
 assert.equal(p.strongest_cap.cin_jkg,-180);
 assert.equal(p.weakest_cap.cin_jkg,-5);
});

test('window covers morning, evening and next-day overnight in Australia/Brisbane',()=>{
 const h=hourly('2026-11-15',72,()=>profile());
 const rows=pointHours(h,600,'2026-11-15T21:00','2026-11-17T21:00');
 assert.equal(rows.length,48);
 assert.equal(rows[0].time_aest,'2026-11-15T21:00');
 assert.ok(rows.some(r=>r.time_aest==='2026-11-16T03:00'),'overnight included');
 assert.ok(rows.some(r=>r.time_aest==='2026-11-16T08:00'),'morning included');
 assert.equal(blockOf('2026-11-15T23:00'),'2026-11-15T18:00');
 assert.equal(blockOf('2026-11-16T02:00'),'2026-11-16T00:00');
 assert.equal(blockLabel('2026-11-16T12:00'),'Mon afternoon (midday–6 pm)');
 assert.equal(blockLabel('2026-11-15T18:00'),'Sun evening (6 pm–midnight)');
 // 14:30 UTC is 00:30 the next day in Brisbane (UTC+10, no daylight saving).
 assert.equal(aestDate(Date.UTC(2026,10,15,14,30)),'2026-11-16');
 assert.equal(aestHour(Date.UTC(2026,10,15,14,30)),'2026-11-16T00:00');
 assert.equal(aestDate(Date.UTC(2026,11,31,14,0)),'2027-01-01','year rollover');
});

test('missing essential fields give Insufficient information, never a low class',()=>{
 const r=deriveHour(hourly('2026-11-16',1,()=>profile({cape:null,lifted_index:null})),0,600);
 const hz=hazards(ingredients(r,true));
 assert.deepEqual(hz,{development:null,organised:null,hail:null,wind:null,rain:null});
 assert.equal(levelLabel(null),INSUFFICIENT);
 assert.equal(combineModels([null,null,null]),null);
 assert.equal(persistentLevel([null,null]),null);
 // Lifted index stands in for CAPE only when CAPE is missing.
 const li=ingredients(deriveHour(hourly('2026-11-16',1,()=>profile({cape:null,lifted_index:-7})),0,600),true);
 assert.equal(li.instability,3);
 assert.equal(li.instability_source,'lifted_index');
 // Missing shear gives unknown organisation, not zero.
 const noShear=ingredients(deriveHour(hourly('2026-11-16',1,()=>profile({wind_speed_500hPa:null,wind_speed_400hPa:null})),0,600),true);
 assert.equal(hazards(noShear).organised,null);
});

test('freezing level, cloud base and dry air',()=>{
 assert.equal(freezingLevelFromProfile([{t:10,z:1500},{t:2,z:3100},{t:-4,z:4300}]),3500);
 assert.equal(freezingLevelFromProfile([{t:-1,z:1500},{t:-5,z:3100}]),null,'below lowest level: not resolvable');
 assert.equal(freezingLevelFromProfile([{t:null,z:1500}]),null);
 assert.equal(lclEstimate(30,18),1500);
 assert.equal(lclEstimate(20,22),null,'dew point above temperature rejected');
 const r=deriveHour(hourly('2026-11-16',1,()=>profile()),0,600);
 assert.equal(r.fzl_type,'calculated');
 assert.equal(deriveHour(hourly('2026-11-16',1,()=>profile({freezing_level_height:4200})),0,600).fzl_type,'direct');
 assert.equal(r.fzl_agl_m,r.fzl_asl_m-600);
 const dry=ingredients(deriveHour(hourly('2026-11-16',1,()=>profile({dew_point_2m:6})),0,600),true);
 assert.equal(hazards(dry).development,1,'too dry caps development');
});

test('model combination, disagreement and persistence',()=>{
 assert.equal(combineModels([3,1,0]),1,'one model alone cannot raise the class');
 assert.equal(combineModels([2,2,0]),2);
 assert.equal(combineModels([3,null,null]),3);
 assert.equal(modelSpread([3,0,1]),3);
 assert.equal(modelSpread([2]),null);
 assert.equal(persistentLevel([3,0,0,0]),0,'a one-hour spike does not count');
 assert.equal(persistentLevel([3,3,0]),3);
 assert.equal(persistentLevel([3,2,1]),2);
});

test('stale runs and confidence',()=>{
 const now=Date.UTC(2026,10,16,0,0);
 assert.equal(runAge(now/1000-20*3600,now).stale,true);
 assert.equal(runAge(now/1000-5*3600,now).stale,false);
 assert.equal(runAge(null,now).stale,null);
 assert.equal(confidence({models:0,deterministic:0,fallbacks:0,spread:null,hoursAhead:null,missingCore:[],stale:false}).label,INSUFFICIENT);
 assert.equal(confidence({models:1,deterministic:1,fallbacks:0,spread:null,hoursAhead:20,missingCore:[],stale:false}).label,'Low');
 const good=confidence({models:3,deterministic:3,fallbacks:0,spread:0,hoursAhead:6,missingCore:[],stale:false,verified:true});
 assert.equal(good.label,'High');
 const unverified=confidence({models:3,deterministic:3,fallbacks:0,spread:0,hoursAhead:6,missingCore:[],stale:false});
 assert.equal(unverified.label,'Moderate','never High before local verification');
 assert.ok(unverified.reasons.some(r=>/verified locally/.test(r)));
 const split=confidence({models:3,deterministic:3,fallbacks:0,spread:3,hoursAhead:6,missingCore:[],stale:true});
 assert.notEqual(split.label,'High');
 assert.ok(split.reasons.some(r=>/disagree/.test(r)));
 assert.ok(split.reasons.some(r=>/older than expected/.test(r)));
});

test('verification maths: hits, misses, false alarms, scores',()=>{
 const pairs=[
  {forecast:true,observed:true},{forecast:true,observed:true},{forecast:false,observed:true},
  {forecast:true,observed:false},...Array(6).fill({forecast:false,observed:false}),{forecast:null,observed:true}];
 const c=contingency(pairs);
 assert.deepEqual(c,{hits:2,misses:1,false_alarms:1,correct_negatives:6,skipped:1});
 const s=scores(c);
 assert.equal(s.pod,0.667);assert.equal(s.far,0.333);assert.equal(s.csi,0.5);
 assert.equal(s.bias,1);assert.equal(s.accuracy,0.8);
 assert.equal(s.sample,'insufficient_sample','10 cases is not enough to claim skill');
 const fa=scores(contingency([{forecast:true,observed:false}]));
 assert.equal(fa.far,1);assert.equal(fa.pod,null,'no events: POD undefined, not zero');
 const miss=scores(contingency([{forecast:false,observed:true}]));
 assert.equal(miss.pod,0);
 const cal=calibration([{level:2,observed:true},{level:2,observed:false}]);
 assert.equal(cal[2].cases,2);assert.equal(cal[2].observed_frequency,null,'too few to state a frequency');
});

test('timing error and one-hour rain from since-9am totals',()=>{
 // Afternoon block mid-point 15:00 AEST = 05:00 UTC; event at 07:00 UTC is 2 h late.
 assert.equal(timingErrorHours('2026-11-16T12:00','2026-11-16T07:00:00Z'),2);
 assert.equal(timingErrorHours(null,'2026-11-16T07:00:00Z'),null);
 const hist=[
  {time_utc:'2026-11-16T05:00:00Z',rain_since_9am_mm:2},{time_utc:'2026-11-16T05:30:00Z',rain_since_9am_mm:20},
  {time_utc:'2026-11-16T06:00:00Z',rain_since_9am_mm:34},{time_utc:'2026-11-16T07:30:00Z',rain_since_9am_mm:35},
  {time_utc:'2026-11-16T23:00:00Z',rain_since_9am_mm:0}];
 assert.equal(maxHourlyRain(hist),32);
 assert.equal(maxHourlyRain([]),null);
});

test('baseline rule matches the app: CAPE ≥ 1000 and rain ≥ 0.3 mm, 11:00–20:00, deterministic only',()=>{
 const mk=(hh,kind='deterministic')=>({status:'ok',source_kind:kind,perPoint:[{rows:[
  {time_aest:'2026-11-16T13:00',cape_jkg:300,precip_mm:0},
  {time_aest:'2026-11-16T'+hh+':00',cape_jkg:1200,precip_mm:0.5}]}]});
 assert.equal(baselineRule([mk('14')],'2026-11-16'),true);
 assert.equal(baselineRule([mk('21')],'2026-11-16'),false);
 assert.equal(baselineRule([{status:'ok',source_kind:'deterministic',perPoint:[{rows:[{time_aest:'2026-11-16T21:00',cape_jkg:1200,precip_mm:1}]}]}],'2026-11-16'),null,'no hours in window: unknown');
 assert.equal(baselineRule([mk('14','ensemble_control_fallback')],'2026-11-16'),null);
 assert.equal(baselineRule([],'2026-11-16'),null);
});
