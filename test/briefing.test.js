// Daily Forecast Briefing and social-media text: safeguards are part of the templates. Includes the regression
// tests for the post-release audit of 0.20.1 (items 1, 2, 4, 5 and 6).
import test from 'node:test';
import assert from 'node:assert/strict';
import { composeBriefing, stormSentence, warningLine, briefingFor, weekLines, rolling48, FORMATS, PERIODS } from '../briefing.js';

const NOW=Date.parse('2026-12-04T23:45:00Z'); // Sat 5 Dec 09:45 AEST
const hourly=Array.from({length:48},(_,k)=>{const t=new Date(Date.parse('2026-12-05T10:00:00Z')+k*3600e3).toISOString().slice(0,16);
 const h=Number(t.slice(11,13));return {time_aest:t,models:4,temp_c:h<6?17:h<9?18+h-6:h<15?24+h-9:30-(h-15)*0.5,rain_mm:0,wet_models:0,gust_kmh:20+h%5,storm_models:0};});
const day=(d,o={})=>({date_aest:d,label:o.label||'Saturday 5 December',valid_from_aest:o.from||d+'T06:00',conditions:'Partly cloudy, becoming more humid',
 explanation:'Although BOM does not mention storms, the models show storm ingredients.',explanation_independent:'The models show showers in the afternoon.',
 temperature:{model_max:31,bom_min:o.bmin??null,bom_max:32},
 rain:{models:'Two models (ECMWF and GFS) show showers; two remain mostly dry.',detail:'Two models (ECMWF and GFS) show showers; two remain mostly dry. Amounts 1.2–6.6 mm. Highest hourly ensemble chance of rain: 37%.'},
 wind:{text:'Westerly winds around 5 km/h, modelled gusts 19–38 km/h.',gust_note:'Modelled environmental gusts, not thunderstorm gusts.'},
 bom:{precis:'Showers. Storm developing.',max_c:32,chance_of_rain_percent:50,storm_mentioned:true},agreement:{lines:['Temperatures: the models agree within 3°.']}});
// Minimal technical data in the current shape (technical-briefing.technicalData).
const TECH=()=>({window_aest:{period:'today',label:'rest of today',from:'2026-12-05T09:00',to:'2026-12-06T00:00',hours:15,hourly_from:'2026-12-05T09:00',hourly_to:'2026-12-06T00:00',hourly_hours:15,hourly_limited:false,note:null},
 observations:null,regional_observations:[],surface_source:{source:'At a Glance request',checked_utc:null,models:[],errors:[]},ingredient_source:{source:'Severe assessment request',checked_utc:null,models:{}},
 per_model_hours:[],ingredients:{},disagreements:{lines:[],assessed:{temperature:0,rain:0,'instability (CAPE)':0},not_assessed:['temperature (fewer than two models with comparable hours)'],notes:[]},
 agreement:null,missing_fields:{},daily_outlook:null,storm_environment:{status:'unavailable'},verification:{status:'not_requested'},radar:{status:'ok',newest_frame_age_minutes:5,source:'RainViewer past frames'},
 warnings:{status:'feed_retrieved',feed_ok:true,checked_utc:'x',local_active:0,regional_active:0,active:[]},freshness:{},excluded:['independent-engine predictions (private)','shadow diagnostics (shadow mode only)']});
const okWarnings={status:'feed_retrieved',feed_ok:true,checked_utc:'2026-12-04T23:44:00Z',local_active:0,regional_active:0,warnings:[]};
const data=(dev=2,org=1,w=okWarnings)=>({place:{id:'toowoomba',label:'Toowoomba'},nowMs:NOW,
 glance:{status:'ok',models_expected:4,today_aest:'2026-12-05',models:[{label:'ECMWF'},{label:'GFS'},{label:'ICON'},{label:'UKMO'}],hourly,rain_periods:[],storm_periods:[],
  today:day('2026-12-05',{from:'2026-12-05T10:00'}),tomorrow:day('2026-12-06',{label:'Sunday 6 December',bmin:19})},
 severe:{status:'ok',daily:[{date_aest:'2026-12-05',levels:{development:dev,organised:org},main_period:{label:'Sat afternoon (midday–6 pm)'},where:['Dalby'],hours_covered:15}],confidence:{label:'Moderate',reasons:['4 models'],note:'Not the chance of storms.'}},
 warnings:w,outlook:{status:'ok',models_with_data:['ecmwf_ifs025','ncep_gfs_seamless','dwd_icon_global'],days:[{date_aest:'2026-12-05',models:[{model:'ecmwf_ifs025',status:'ok',max_c:31,min_c:17,rain_mm:6},{model:'ncep_gfs_seamless',status:'ok',max_c:33,min_c:18,rain_mm:0.2},{model:'dwd_icon_global',status:'ok',max_c:null,min_c:16,rain_mm:null}]}]},
 bom:{status:'ok',days:[{date_aest:'2026-12-05',precis:'Showers. Storm developing.',min_c:18,max_c:32,chance_of_rain_percent:50}]}});

test('every format and period renders, with the issue time, place, validity and attribution',()=>{
 for(const format of FORMATS)for(const period of PERIODS)for(const mode of ['independent','bom']){
  const r=composeBriefing(data(),{format,period,mode});
  assert.equal(r.status,'ok',format+' '+period);assert.match(r.text,/Toowoomba/);assert.match(r.text,/Issued .* AEST/);assert.match(r.text,/bom\.gov\.au/);
  assert.doesNotMatch(r.text,/Infinity|NaN|undefined|null/,format+' '+period);
 }
});
test('audit 1: independent output is unchanged by any BOM input (BOM forecast, wording, storm status, figures)',()=>{
 const a=data(),b=data();
 for(const d of [b.glance.today,b.glance.tomorrow]){
  d.bom={precis:'Fine and sunny. Nothing of note.',max_c:12,chance_of_rain_percent:95,storm_mentioned:false,rain_range:'20 to 50 mm'};
  d.temperature.bom_max=12;d.temperature.bom_min=2;d.explanation='BOM says no storms whatsoever.';
 }
 b.bom={status:'ok',days:[{date_aest:'2026-12-05',precis:'Heavy rain',min_c:1,max_c:9,chance_of_rain_percent:99}]};
 for(const format of FORMATS.filter(f=>!/comparison/.test(f)))for(const period of PERIODS){
  const x=composeBriefing(a,{format,period,mode:'independent'}),y=composeBriefing(b,{format,period,mode:'independent'});
  assert.equal(x.text,y.text,format+' '+period);assert.deepEqual(x.graphic.fields,y.graphic.fields,format+' '+period);
  assert.doesNotMatch(x.text,/BOM (says|does not|forecast:|town)|chance of rain/,format+' '+period);
 }
 assert.match(composeBriefing(a,{format:'bulletin',mode:'independent'}).text,/The models show showers in the afternoon/);
 assert.doesNotMatch(composeBriefing(a,{format:'bulletin',mode:'independent'}).text,/Although BOM/);
});
test('independent mode never quotes a chance of rain; BOM mode quotes BOM, attributed',()=>{
 for(const format of FORMATS.filter(f=>!/comparison/.test(f))){const r=composeBriefing(data(),{format,mode:'independent'});assert.doesNotMatch(r.text,/\d+\s*%/,format);}
 assert.match(composeBriefing(data(),{format:'comparison',mode:'independent'}).text,/Includes BOM forecast/);
 assert.match(composeBriefing(data(),{format:'detailed',mode:'bom'}).text,/BOM: 50% chance of rain/);
 assert.doesNotMatch(composeBriefing(data(),{format:'detailed'}).text,/37%/,'the ensemble chance is not quoted');
});
test('audit 4: short posts carry validity, temperature, rain, qualified storm timing, warning and attribution',()=>{
 const t=composeBriefing(data(),{format:'short'}).text;
 assert.match(t,/Saturday 5 December, rest of the day from 10 am:/,'remaining-day forecast said so');
 assert.match(t,/Highest remaining around 31°C \(model guidance\)/);
 assert.match(t,/Models: two models show showers; two remain mostly dry \(model amounts 1\.2–6\.6 mm\)/);
 assert.match(t,/mainly in the afternoon \(midday–6 pm; timing uncertain\)/);
 assert.match(t,/No BOM warning matched Toowoomba\. Warnings can be issued at short notice: check bom\.gov\.au\/qld\/warnings\. Checked 9:44 am\./);
 assert.match(t,/Model guidance \(ECMWF, GFS, ICON and UKMO\), not an official forecast\. Not a warning\. Data: Open-Meteo/);
 const tm=composeBriefing(data(),{format:'short',period:'tomorrow'}).text;
 assert.match(tm,/Sunday 6 December, full day:/);assert.match(tm,/Overnight low around 17°C, max around 31°C \(model guidance\)/);
});
test('audit 4: independent minimum only when every overnight hour exists; never invented',()=>{
 const d=data();d.glance.hourly=d.glance.hourly.filter(r=>r.time_aest!=='2026-12-06T03:00');
 const t=composeBriefing(d,{format:'short',period:'tomorrow'}).text;
 assert.doesNotMatch(t,/Overnight low/);assert.match(t,/Max around 31°C/);
});
test('audit 5: next48 is a rolling 48 hours from the hourly guidance',()=>{
 const r=composeBriefing(data(),{period:'next48',format:'detailed'});
 assert.match(r.text,/Next 48 hours \(Sat 8 pm to Mon 7 pm, model guidance\):|Next 48 hours \(Sat \d+ (am|pm) to Mon \d+ (am|pm), model guidance\):/);
 const w=rolling48(data().glance);assert.equal(w.hours,48);assert.ok(w.high&&w.low);
 assert.match(r.text,/No period where at least two models agree on rain/);
});
test('audit 5: seven days name the models that contribute, add BOM only in BOM mode, and never print Infinity or NaN',()=>{
 const d=data();
 const ind=weekLines(d.outlook,d.bom.days,'independent'),bom=weekLines(d.outlook,d.bom.days,'bom');
 assert.deepEqual(ind.models,['ECMWF','GFS','ICON']);
 assert.match(ind.lines[0],/^Saturday: models max 31–33°C, min 16–18°C, 1 of 2 models shows rain \(up to 6 mm\)$/);
 assert.match(bom.lines[0],/· BOM: Showers\. Storm developing, min 18°C, max 32°C, 50% chance of rain$/);
 const t=composeBriefing(d,{period:'week',format:'detailed'}).text;
 assert.match(t,/Seven-day outlook \(ECMWF, GFS and ICON\)/);assert.doesNotMatch(t,/UKMO/);
 const only=weekLines({days:[{date_aest:'2026-12-05',models:[{model:'ecmwf_ifs025',status:'ok',max_c:null,min_c:15,rain_mm:null}]}]},[],'independent');
 assert.equal(only.lines[0],'Saturday: models min 15°C');
});
test('audit 6: a warning feed that failed is never "no warning"; partial feeds and stale checks are said',()=>{
 for(const w of [null,undefined,{status:'unavailable',error:'boom'},{status:'unavailable_not_all_clear',feed_ok:false},{feed_ok:undefined,local_active:0}])
  assert.match(warningLine(w,{place:'Toowoomba',nowMs:NOW}),/could not be checked/,JSON.stringify(w));
 assert.match(warningLine({...okWarnings,status:'partial_feed_failure'},{place:'Toowoomba',nowMs:NOW}),/^Some BOM warning sources couldn’t be checked; none of those checked matched Toowoomba\. .* Checked 9:44 am\.$/);
 assert.match(warningLine({...okWarnings,checked_utc:'2026-12-04T23:00:00Z'},{place:'Toowoomba',nowMs:NOW}),/Checked 9 am \(45 min ago\)\./);
 assert.match(warningLine({...okWarnings,local_active:1,warnings:[{active:true,relevance:'town_named',title:'05/14:10 EST Severe Thunderstorm Warning for Toowoomba'}]},{place:'Toowoomba',nowMs:NOW}),/^Official BOM warning current for Toowoomba: Severe Thunderstorm Warning for Toowoomba\. Follow BOM/);
 const card=composeBriefing(data(2,1,{status:'unavailable',error:'x'}),{}).graphic.fields;
 assert.match(card.warning,/could not be checked/);
});
test('audit 6: briefingFor treats a throwing source as unavailable; no generic conclusion without forecast data',async()=>{
 const d=data();
 const src={place:d.place,glance:async()=>d.glance,severe:async()=>d.severe,warnings:async()=>{throw new Error('feed down');},outlook:async()=>d.outlook,bom:async()=>d.bom};
 const r=await briefingFor({period:'today'},src);
 assert.equal(r.status,'ok');assert.match(r.text,/BOM warnings could not be checked/);assert.doesNotMatch(r.text,/No BOM warning matched/);
 const none=await briefingFor({period:'today'},{...src,glance:async()=>({status:'unavailable'})});
 assert.equal(none.status,'no_forecast_data');assert.equal(none.graphic.fields,null);
 assert.doesNotMatch(none.text,/Partly cloudy|Max around|thunderstorm/i);assert.match(none.text,/no forecast has been generated/);
 const nostorm=await briefingFor({period:'today'},{...src,severe:async()=>{throw new Error('x');}});
 assert.match(nostorm.text,/Storm environment assessment unavailable/);
});
test('storm wording follows the environment class, is never a probability and never exaggerates',()=>{
 const words=[0,1,2,3].map(l=>stormSentence({storm_available:true,storm_level:l,organised_level:l===3?3:0,storm_period:'Sat afternoon (midday–6 pm)'}));
 assert.match(words[0],/not favoured/);assert.match(words[1],/cannot be ruled out/);assert.match(words[2],/could support/);assert.match(words[3],/strongly supports/);
 for(const w of words){assert.doesNotMatch(w,/%|likely|will |expected|severe/i,w);}
 const low=composeBriefing(data(0,0),{format:'detailed'}).text;assert.doesNotMatch(low,/organised|stronger storms/);
});
test('labels: independent guidance is operational model guidance, not the shadow engine; branding and hashtags are optional',()=>{
 const r=composeBriefing(data(),{format:'detailed',mode:'independent',brand:'stormdesk',hashtags:false,emoji:true});
 assert.match(r.text,/operational models \(ECMWF, GFS, ICON and UKMO/);assert.doesNotMatch(r.text,/engine/i);
 assert.match(r.text,/^StormDesk · Toowoomba/);assert.doesNotMatch(r.text,/#Toowoomba/);assert.match(r.text,/⛈️/);
 const n=composeBriefing(data(),{brand:'none',emoji:false});assert.match(n.text,/^Toowoomba weather/);assert.doesNotMatch(n.text,/[⛈️🌡️⛅]/u);
 assert.match(n.text,/#Toowoomba #DarlingDowns #QLDweather$/);assert.equal(n.text_without_hashtags+'\n\n'+n.hashtags.join(' '),n.text);
});
test('image card carries its own safeguards, validity and the models used',()=>{
 const g=composeBriefing(data(3,3),{period:'today',mode:'independent'}).graphic;const f=g.fields;
 assert.deepEqual(g.sizes,['1080x1080','1080x1350','1080x1920']);assert.equal(g.status,'fields_ready');
 assert.match(f.days[0].label,/rest of the day from 10 am/);assert.equal(f.days[0].temp_source,'model guidance, rest of day');
 assert.match(f.footer.join(' '),/not an official forecast\. Not a warning\./);assert.match(f.footer.join(' '),/not a probability/);
 assert.match(f.attribution,/ECMWF, GFS, ICON and UKMO\) via Open-Meteo \(CC BY 4\.0\).*Bureau of Meteorology/);
 assert.doesNotMatch(JSON.stringify(f),/\d+\s*%/);assert.match(g.caption,/#weather$/);
 assert.doesNotMatch(composeBriefing(data(),{hashtags:false}).graphic.caption,/#/);
});
test('technical formats: technical body included; comparison sets BOM beside the models; private data excluded',()=>{
 const t={...TECH(),
  radar:{status:'ok',newest_frame_age_minutes:8,source:'RainViewer past frames'},warnings:{status:'feed_retrieved',feed_ok:true,checked_utc:'x',active:[]},freshness:{},excluded:['independent-engine predictions (private)','shadow diagnostics (shadow mode only)']};
 const d={...data(),technical:t};
 const ind=composeBriefing(d,{format:'technical',mode:'independent'}).text;
 assert.match(ind,/OBSERVATIONS/);assert.match(ind,/INGREDIENTS BY MODEL/);assert.match(ind,/Not included: independent-engine predictions \(private\)/);assert.doesNotMatch(ind,/BOM FORECAST/);
 assert.match(composeBriefing(d,{format:'technical',mode:'bom'}).text,/BOM FORECAST \(© Bureau of Meteorology\)/);
 const cmp=composeBriefing(d,{format:'technical_comparison'}).text;assert.match(cmp,/BOM AND INDEPENDENT GUIDANCE SIDE BY SIDE/);assert.match(cmp,/BOM “Showers. Storm developing.”, min —, max 32°C, 50% chance of rain/);assert.match(cmp,/max difference \(models − BOM\) -1°/);
 assert.match(composeBriefing(data(),{format:'technical'}).text,/Technical data unavailable right now/);
});
test('generation uses the injected sources once; outlook and BOM seven-day only for the week; technical only for technical',async()=>{
 const calls={g:0,s:0,w:0,o:0,b:0,t:0};const d=data();
 const src={place:d.place,glance:async()=>{calls.g++;return d.glance;},severe:async()=>{calls.s++;return d.severe;},warnings:async()=>{calls.w++;return d.warnings;},
  outlook:async()=>{calls.o++;return d.outlook;},bom:async()=>{calls.b++;return d.bom;},technical:async()=>{calls.t++;return {status:'unavailable'};}};
 await briefingFor({period:'today'},src);assert.deepEqual(calls,{g:1,s:1,w:1,o:0,b:0,t:0});
 await briefingFor({period:'week'},src);assert.equal(calls.o,1);assert.equal(calls.b,0,'BOM seven-day only when BOM is included');
 await briefingFor({period:'week',mode:'bom'},src);assert.equal(calls.b,1);
 await briefingFor({period:'today',format:'technical'},src);assert.equal(calls.t,1);
});

// Owner's regression cases before merging PR #24 (5 Dec 2026).
const PARTIAL_REGIONAL={status:'partial_feed_failure',feed_ok:true,checked_utc:'2026-12-04T23:44:00Z',local_active:0,regional_active:1,errors:['BOM CAP feed: timeout'],
 warnings:[{active:true,relevance:'possible_regional',title:'05/09:30 EST Severe Thunderstorm Warning for parts of Darling Downs and Granite Belt'}]};
const BOTH='Some BOM warning sources couldn’t be checked. A regional warning may apply to Toowoomba; check BOM for the official area.';
test('owner case: partial feed, no confirmed local warning, one possible regional match: both facts kept in short, technical and card',()=>{
 assert.equal(warningLine(PARTIAL_REGIONAL,{place:'Toowoomba',nowMs:NOW}),BOTH+' Checked 9:44 am.');
 const d=data(2,1,PARTIAL_REGIONAL);
 const short=composeBriefing(d,{format:'short'});
 assert.ok(short.text.includes(BOTH),short.text);
 assert.doesNotMatch(short.text,/No BOM warning matched|could not be checked just now/);
 assert.ok(short.graphic.fields.warning.includes(BOTH),'share card keeps both facts');
 for(const size of ['detailed','bulletin','comparison'])assert.ok(composeBriefing(d,{format:size}).text.includes(BOTH),size);
 const tech={...TECH(),
  warnings:{status:'partial_feed_failure',feed_ok:true,checked_utc:'2026-12-04T23:44:00Z',local_active:0,regional_active:1,errors:['BOM CAP feed: timeout'],active:[{title:PARTIAL_REGIONAL.warnings[0].title,relevance:'possible_regional'}]},freshness:{},excluded:[]};
 for(const [format,mode] of [['technical','independent'],['technical','bom'],['technical_comparison','bom']]){
  const t=composeBriefing({...d,technical:tech},{format,mode}).text;
  assert.ok(t.includes('• Summary: '+BOTH),format+'/'+mode);
  assert.match(t,/PARTLY CHECKED \(partial_feed_failure; failed sources: BOM CAP feed: timeout\)/);
  assert.match(t,/confirmed local: 0, possible regional: 1/);
 }
});
test('owner case: a confirmed local warning stays first and prominent even when another source failed',()=>{
 const w={...PARTIAL_REGIONAL,local_active:1,warnings:[{active:true,relevance:'inside_official_polygon',title:'05/14:10 EST Severe Thunderstorm Warning for Toowoomba'},...PARTIAL_REGIONAL.warnings]};
 const line=warningLine(w,{place:'Toowoomba',nowMs:NOW});
 assert.match(line,/^Official BOM warning current for Toowoomba: Severe Thunderstorm Warning for Toowoomba\. Follow BOM and emergency services advice\. Some BOM warning sources couldn’t be checked\. A regional warning may apply to Toowoomba; check BOM for the official area\. Checked 9:44 am\.$/);
 const r=composeBriefing(data(2,1,w),{format:'short'});
 assert.ok(r.graphic.fields.warning.startsWith('Official BOM warning current for Toowoomba'));
 // Even when the whole feed reports unavailable, a local warning that was retrieved is never hidden.
 const down={status:'unavailable_not_all_clear',feed_ok:false,local_active:1,regional_active:0,warnings:[{active:true,relevance:'town_named',title:'Severe Thunderstorm Warning for Toowoomba'}]};
 assert.match(warningLine(down,{place:'Toowoomba',nowMs:NOW}),/^Official BOM warning current for Toowoomba: Severe Thunderstorm Warning for Toowoomba\..*Other BOM warning sources couldn’t be checked\./);
});
test('owner case: rolling 48 hours with data in only one hour shows the real coverage and infers nothing about missing hours',()=>{
 const d=data();
 d.glance.hourly=d.glance.hourly.map((r,k)=>k===5?{...r,models:2,temp_c:27,gust_kmh:22,wet_models:0}:{...r,models:0,temp_c:null,gust_kmh:null,wet_models:0});
 d.glance.rain_periods=[];d.glance.storm_periods=[];
 const w=rolling48(d.glance);
 assert.equal(w.covered_hours,1);assert.equal(w.complete,false);assert.equal(w.covered_spans.length,1);assert.equal(w.low,null,'one hour: no separate low');
 const t=composeBriefing(d,{period:'next48',format:'detailed'}).text;
 assert.match(t,/Model data covers 1 of 48 hours \(Sat 3 pm\)\. Nothing is inferred for the 47 hours without data\./);
 assert.match(t,/Temperature around 27°C \(Sat 3 pm\), modelled gusts to 22 km\/h in the covered hours\./);
 assert.match(t,/No rain agreement found in the covered hours; the missing hours are not assessed\./);
 assert.doesNotMatch(t,/No period where at least two models agree|models disagree|lowest around/);
 const one=data();one.glance.hourly=one.glance.hourly.map((r,k)=>k===5?{...r,models:1}:{...r,models:0});
 assert.match(composeBriefing(one,{period:'next48',format:'detailed'}).text,/1 covered hour has only one model, so agreement cannot be judged there\./);
});

test('final review 4: a 48-hour image card says it shows today and tomorrow only; the full-hourly option reaches the text',()=>{
 const r=composeBriefing(data(),{period:'next48'});
 assert.match(r.graphic.fields.mode_label,/today and tomorrow only \(not the full rolling 48 hours\)/);
 assert.equal(r.graphic.fields.period_coverage,'today_and_tomorrow_only');
 assert.doesNotMatch(composeBriefing(data(),{period:'today'}).graphic.fields.mode_label,/48/);
 const full=composeBriefing({...data(),technical:TECH()},{format:'technical',detail:'full'}).text;
 assert.match(full,/HOURLY BY MODEL, EVERY HOUR/);
 assert.match(composeBriefing({...data(),technical:TECH()},{format:'technical'}).text,/HOURLY BY MODEL \(every 3 h/);
});
