// Stage 3D: Daily Forecast Briefing and social-media text — safeguards are part of the templates.
import test from 'node:test';
import assert from 'node:assert/strict';
import { composeBriefing, stormSentence, warningLine, briefingFor, FORMATS, PERIODS } from '../briefing.js';

const day=(d,o={})=>({date_aest:d,label:o.label||'Saturday 5 December',conditions:'Partly cloudy, becoming more humid',explanation:'The models show afternoon showers.',
 temperature:{model_max:31,bom_min:o.bmin??null,bom_max:32},rain:{models:'Two models (ECMWF and GFS) show showers; two remain mostly dry.'},
 wind:{text:'Westerly winds around 5 km/h, modelled gusts 19–38 km/h.',gust_note:'Modelled environmental gusts, not thunderstorm gusts.'},
 bom:{precis:'Showers. Storm developing.',max_c:32,chance_of_rain_percent:50,storm_mentioned:true},agreement:{lines:['Temperatures: the models agree within 3°.']}});
const data=(dev=2,org=1,w={feed_ok:true,local_active:0,regional_active:0,warnings:[]})=>({place:{id:'toowoomba',label:'Toowoomba'},nowMs:Date.parse('2026-12-04T23:45:00Z'),
 glance:{today:day('2026-12-05'),tomorrow:day('2026-12-06',{label:'Sunday 6 December',bmin:19})},
 severe:{daily:[{date_aest:'2026-12-05',levels:{development:dev,organised:org},main_period:{label:'Sat afternoon (midday–6 pm)'},where:['Dalby'],hours_covered:15}],confidence:{label:'Moderate',reasons:['4 models'],note:'Not the chance of storms.'}},
 warnings:w,outlook:{days:[{date_aest:'2026-12-05',models:[{status:'ok',max_c:31,rain_mm:6},{status:'ok',max_c:33,rain_mm:0.2}]}]}});

test('every format and period renders, with the issue time, place and attribution',()=>{
 for(const format of FORMATS)for(const period of PERIODS)for(const mode of ['independent','bom']){
  const r=composeBriefing(data(),{format,period,mode});
  assert.equal(r.status,'ok',format+' '+period);assert.match(r.text,/Toowoomba/);assert.match(r.text,/Issued .* AEST/);assert.match(r.text,/bom\.gov\.au/);
 }
});
test('independent mode never quotes a chance of rain (no percentage from model agreement)',()=>{
 for(const format of FORMATS.filter(f=>f!=='comparison')){const r=composeBriefing(data(),{format,mode:'independent'});assert.doesNotMatch(r.text,/\d+\s*%/,format);}
 assert.match(composeBriefing(data(),{format:'comparison',mode:'independent'}).text,/Includes BOM forecast/,'comparison is labelled as including BOM');
 assert.match(composeBriefing(data(),{format:'detailed',mode:'bom'}).text,/BOM: 50% chance of rain/,'BOM mode quotes BOM, attributed');
});
test('storm wording follows the environment class, is never a probability and never exaggerates',()=>{
 const words=[0,1,2,3].map(l=>stormSentence({storm_level:l,organised_level:l===3?3:0,storm_period:'Sat afternoon (midday–6 pm)'}));
 assert.match(words[0],/not favoured/);assert.match(words[1],/cannot be ruled out/);assert.match(words[2],/could support/);assert.match(words[3],/strongly supports/);
 for(const w of words){assert.doesNotMatch(w,/%|likely|will |expected|severe/i,w);}
 const low=composeBriefing(data(0,0),{format:'detailed'}).text;assert.doesNotMatch(low,/organised|stronger storms/);
});
test('experimental assessments are never called warnings; official warnings are attributed and never an all-clear',()=>{
 const r=composeBriefing(data(3,3),{format:'technical'});
 const forecastPart=r.text.split('\n\n').slice(0,2).join('\n');
 assert.doesNotMatch(forecastPart,/warning/i,'no warning wording in the forecast and storm lines');
 assert.match(warningLine({feed_ok:true,local_active:0,regional_active:0}),/No BOM warning matched.*short notice/);
 assert.match(warningLine({local_active:1,warnings:[{active:true,relevance:'town_named',title:'05/14:10 EST Severe Thunderstorm Warning for Toowoomba'}]}),/^Official BOM warning current for this area: Severe Thunderstorm Warning for Toowoomba/);
 assert.match(warningLine(null),/could not be checked/);
});
test('labels: independent guidance is operational model guidance, not the shadow engine; branding and hashtags are optional',()=>{
 const r=composeBriefing(data(),{format:'detailed',mode:'independent',brand:'stormdesk',hashtags:false,emoji:true});
 assert.match(r.text,/operational models \(ECMWF, GFS, ICON, UKMO/);assert.doesNotMatch(r.text,/engine/i);
 assert.match(r.text,/^StormDesk · Toowoomba/);assert.doesNotMatch(r.text,/#Toowoomba/);assert.match(r.text,/⛈️/);
 const n=composeBriefing(data(),{brand:'none',emoji:false});assert.match(n.text,/^Toowoomba weather/);assert.doesNotMatch(n.text,/[⛈️🌡️⛅]/u);
 assert.match(n.text,/#Toowoomba #DarlingDowns #QLDweather$/);assert.equal(n.text_without_hashtags+'\n\n'+n.hashtags.join(' '),n.text);
});
test('graphics: fields prepared for the phone to render, at three sizes',()=>{
 const r=composeBriefing(data(),{period:'next48'});
 assert.deepEqual(r.graphic.sizes,['1080x1080','1080x1350','1080x1920']);assert.equal(r.graphic.status,'fields_ready');assert.equal(r.graphic.fields.days.length,2);
});
test('generation uses the injected sources once and the outlook only for the seven-day period',async()=>{
 const calls={g:0,s:0,w:0,o:0};const d=data();
 const src={place:d.place,glance:async()=>{calls.g++;return d.glance;},severe:async()=>{calls.s++;return d.severe;},warnings:async()=>{calls.w++;return d.warnings;},outlook:async()=>{calls.o++;return d.outlook;}};
 await briefingFor({period:'today'},src);assert.deepEqual(calls,{g:1,s:1,w:1,o:0});
 await briefingFor({period:'week'},src);assert.equal(calls.o,1);
 const broken=await briefingFor({period:'today'},{...src,glance:async()=>{throw new Error('down');}});
 assert.equal(broken.status,'no_forecast_data');
});
test('image card carries its own safeguards (seen without the post text) and the caption follows the hashtag setting',()=>{
 const g=composeBriefing(data(3,3),{period:'today',mode:'independent'}).graphic;const f=g.fields;
 assert.match(f.warning,/BOM warning|warnings feed/);assert.doesNotMatch(f.warning,/no storms|all clear|safe/i);
 assert.match(f.footer.join(' '),/not an official forecast\. Not a warning\./);assert.match(f.footer.join(' '),/not a probability/);
 assert.match(f.attribution,/Open-Meteo \(CC BY 4\.0\).*Bureau of Meteorology/);assert.match(f.issued,/AEST$/);
 assert.doesNotMatch(JSON.stringify(f),/\d+\s*%/,'no chance of rain on an independent card');
 assert.doesNotMatch(f.days[0].storm_text,/%|likely|expected|severe/i);
 assert.match(composeBriefing(data(),{mode:'bom'}).graphic.fields.days[0].rain_text,/BOM: 50% chance of rain/);
 assert.match(g.caption,/#weather$/);assert.doesNotMatch(composeBriefing(data(),{hashtags:false}).graphic.caption,/#/);
});
