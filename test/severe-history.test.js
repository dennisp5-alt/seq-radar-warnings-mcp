import test from 'node:test';
import assert from 'node:assert/strict';
import { archiveRecord, outcomeFor, compareMethods } from '../severe-history.js';

const block=(b,dev,org)=>({block_start_aest:b,levels:{development:dev,organised:org,hail:null,wind:null,rain:null}});
const assessment={area:'toowoomba',status:'ok',confidence:{label:'Moderate'},
 timing:{blocks:[block('2026-11-16T06:00',1,0),block('2026-11-16T12:00',3,2),block('2026-11-16T18:00',2,1),block('2026-11-17T12:00',2,2)]},
 baseline:{existing_app_rule:{today:true,tomorrow:false}},bom_forecast:{days:[{date_aest:'2026-11-16',storm_mentioned:true},{date_aest:'2026-11-17',storm_mentioned:false}]},
 models:[{model:'ecmwf_ifs025',status:'ok',source_kind:'deterministic',run:{run_init_utc:'2026-11-15T12:00:00Z',stale:false}},
  {model:'dwd_icon_global',status:'unavailable',reason:'timeout'}],evidence:[]};

test('archive is limited to the valid day and to time after issue',()=>{
 // Issued 05:30 AEST 16 Nov for the same day.
 const issued=Date.parse('2026-11-16T05:30:00+10:00');
 const r=archiveRecord(assessment,'2026-11-16','d0',issued);
 assert.equal(r.valid_start_utc,'2026-11-15T19:30:00.000Z');
 assert.equal(r.valid_end_utc,'2026-11-16T14:00:00.000Z');
 assert.equal(r.levels.organised,2);
 assert.equal(r.peak_block_aest,'2026-11-16T12:00');
 assert.equal(r.baseline_app,1);assert.equal(r.baseline_bom,1);
 assert.deepEqual(r.missing,['dwd_icon_global: timeout']);
 // A block that has already finished before issue is excluded.
 const late=archiveRecord(assessment,'2026-11-16','d0',Date.parse('2026-11-16T19:00:00+10:00'));
 assert.equal(late.levels.development,2,'only the evening block remains');
 // Next-day record uses the "tomorrow" baseline.
 const d1=archiveRecord(assessment,'2026-11-17','d1',issued);
 assert.equal(d1.baseline_app,0);assert.equal(d1.levels.organised,2);
});

const station=(label,rows)=>({status:'ok',station_label:label,history:rows});
test('outcome: severe warning, gust and rain proxies; unknown when evidence is missing',()=>{
 const day='2026-11-16';
 const calm=[{time_utc:'2026-11-16T04:00:00Z',gust_kmh:40,rain_since_9am_mm:0},{time_utc:'2026-11-16T04:30:00Z',gust_kmh:35,rain_since_9am_mm:0}];
 const none=outcomeFor(day,[],[station('Oakey',calm)],48);
 assert.equal(none.severe_observed,0,'checked all day, nothing: a correct negative is possible');
 const gust=outcomeFor(day,[],[station('Oakey',[...calm,{time_utc:'2026-11-16T06:10:00Z',gust_kmh:96,rain_since_9am_mm:3}])],48);
 assert.equal(gust.severe_observed,1);assert.equal(gust.max_gust_station,'Oakey');assert.equal(gust.first_event_utc,'2026-11-16T06:10:00Z');
 // A gust the next AEST day (after 14:00 UTC) is not counted for this day.
 const nextDay=outcomeFor(day,[],[station('Oakey',[...calm,{time_utc:'2026-11-16T14:30:00Z',gust_kmh:100,rain_since_9am_mm:0}])],48);
 assert.equal(nextDay.severe_observed,0);
 const warn=outcomeFor(day,[{kind:'bom_severe_thunderstorm_warning',observed_utc:'2026-11-16T05:00:00Z'}],[],10);
 assert.equal(warn.severe_observed,1,'a logged severe warning counts even without station data');
 const unknown=outcomeFor(day,[],[{status:'unavailable_not_zero'}],3);
 assert.equal(unknown.severe_observed,null,'no stations, few checks: unknown, not "no event"');
});

test('fair comparison uses the same days for every method; false alarms and misses counted',()=>{
 const row=(org,dev,app,bom,obs,extra={})=>({levels:{organised:org,development:dev},baseline_app:app,baseline_bom:bom,severe_observed:obs,...extra});
 const rows=[
  row(2,3,1,1,1,{peak_block_aest:'2026-11-16T12:00',first_event_utc:'2026-11-16T07:00:00Z'}), // hit for all
  row(2,2,1,0,0),   // experimental false alarm
  row(0,1,0,1,1),   // experimental miss
  row(0,0,0,0,0),   // correct negative
  row(1,1,null,0,0),// baseline missing: excluded from common days
  row(1,1,0,0,null) // outcome unknown: excluded everywhere
 ];
 const c=compareMethods(rows);
 assert.equal(c.common_days,4);
 const e=c.methods.experimental_organised.common_days;
 assert.equal(e.hits,1);assert.equal(e.false_alarms,1);assert.equal(e.misses,1);assert.equal(e.correct_negatives,1);
 assert.equal(c.methods.experimental_organised.all_days.cases,5);
 assert.equal(c.methods.baseline_app_rule.common_days.false_alarms,1);
 assert.equal(c.methods.bom_forecast_mentions_storms.common_days.hits,2);
 assert.equal(c.timing_error_hours.cases,1);assert.equal(c.timing_error_hours.mean_signed,2);
 assert.equal(e.sample,'insufficient_sample');
});

test('a general Severe Weather Warning is recorded but is not a thunderstorm event on its own',()=>{
 const o=outcomeFor('2026-11-15',[{kind:'bom_severe_weather_warning',observed_utc:'2026-11-15T11:21:00Z'}],[],48);
 assert.equal(o.severe_weather_warnings,1);
 assert.equal(o.severe_warnings,0);
 const both=outcomeFor('2026-11-15',[{kind:'bom_severe_weather_warning',observed_utc:'2026-11-15T11:21:00Z'},
  {kind:'bom_severe_thunderstorm_warning',observed_utc:'2026-11-15T11:26:00Z'}],[],48);
 assert.equal(both.severe_observed,1);
 assert.equal(both.first_event_utc,'2026-11-15T11:26:00Z');
});
