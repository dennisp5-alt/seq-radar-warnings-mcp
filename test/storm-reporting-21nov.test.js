// Repair of 21 Nov 2026 (service 0.17.2): source-aware BOM thunderstorm wording, qualified model storm
// wording, missing data never read as no risk, and the verification baseline left exactly as before.
//
// The BOM wording below is recorded source data: Toowoomba (QLD_PT021) and Darling Downs and Granite Belt
// (QLD_PW013), as archived in D1 bom_forecasts from BOM's 03:10 issue on 21 Nov 2026 (captured 06:00 AEST).
// The 11:43 issue the app displayed was not archived (captures are at 06:00 and 18:00); the town fields it
// showed (Possible shower, 24°, 40%) match the 03:10 issue. Nothing here is used by production code.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bomForecast, parsePrecis, parseDistrict, stormSources, stormSentences, BOM_TOWNS, PRECIS_URL, DISTRICT_URL } from '../bomforecast.js';
import { buildGlance, describePart, bomLine, bomStormLines, issuedText, dayParts } from '../glance.js';
import { combineModels, alignedConsensus } from '../severe-core.js';
import { resolveLocation } from '../places.js';
import { baselineRows } from '../baseline.js';

const TOWN_21='Possible shower.';
const DISTRICT_21='Partly cloudy. High chance of showers over the Granite Belt, medium chance elsewhere. The chance of a thunderstorm during this afternoon and evening. Winds north to northeasterly 15 to 20 km/h becoming light in the middle of the day then becoming northeasterly 15 to 20 km/h in the late afternoon. Daytime maximum temperatures 26 to 32.';
const DISTRICT_22='Partly cloudy. The chance of fog in the far east in the early morning. Medium chance of showers over the Granite Belt, slight chance elsewhere. Winds northeasterly 15 to 20 km/h becoming light before dawn then becoming northeasterly 15 to 25 km/h in the early morning. Overnight temperatures falling to between 15 and 20 with daytime temperatures reaching 28 to 36.';

// BOM's XML layout (IDQ11295 town forecasts, IDQ10606 public district forecasts), with the recorded wording.
const period=(i,date,inner)=>`<forecast-period index="${i}" start-time-local="${date}T${i?'00':'03'}:00:00+10:00" end-time-local="${date}T23:59:59+10:00" start-time-utc="x" end-time-utc="y">${inner}</forecast-period>`;
const townArea=(name,aac,days)=>`<area aac="${aac}" description="${name}" type="location" parent-aac="QLD_PW013">${days.map(([d,precis,max,pop],i)=>period(i,d,
 `<element type="forecast_icon_code">17</element>${max===null?'':`<element type="air_temperature_maximum" units="Celsius">${max}</element>`}<text type="precis">${precis}</text><text type="probability_of_precipitation">${pop}%</text>`)).join('')}</area>`;
const product=(issued,areas)=>`<?xml version="1.0"?><product version="1.7"><amoc><issue-time-local tz="EST">${issued}</issue-time-local><next-routine-issue-time-local tz="EST">2026-11-21T15:10:00+10:00</next-routine-issue-time-local></amoc><forecast>${areas}</forecast></product>`;
const precisXml=({issued='2026-11-21T11:43:00+10:00',today=TOWN_21,tomorrow='Partly cloudy.'}={})=>product(issued,
 townArea('Toowoomba','QLD_PT021',[['2026-11-21',today,24,40],['2026-11-22',tomorrow,25,20]])+townArea('Nambour','QLD_PT140',[['2026-11-21','Shower or two.',29,60]]).replace('QLD_PW013','QLD_PW015'));
const districtXml=({issued='2026-11-21T04:15:00+10:00',today=DISTRICT_21,tomorrow=DISTRICT_22}={})=>product(issued,
 `<area aac="QLD_PW013" description="Darling Downs and Granite Belt" type="public-district" parent-aac="QLD_FA001">${period(0,'2026-11-21',`<text type="forecast">${today}</text>`)}${period(1,'2026-11-22',`<text type="forecast">${tomorrow}</text>`)}</area>`);

function withFetch(routes,fn){
 const real=globalThis.fetch;
 globalThis.fetch=async u=>{const r=routes[String(u)];if(r instanceof Error)throw r;if(r===undefined)throw new Error('unexpected '+u);return new Response(r,{status:200});};
 return fn().finally(()=>{globalThis.fetch=real;});
}
// 2:44 pm AEST on Saturday 21 November 2026, when the screenshots were taken.
const NOW=Date.parse('2026-11-21T04:44:00Z');
const hours=(from,n)=>Array.from({length:n},(_,k)=>new Date(Date.parse(from+':00Z')+k*3600000).toISOString().slice(0,16));
const model=(label,f,{cape=true}={})=>{const time=hours('2026-11-21T00:00',72);const v=time.map(f);
 return {model:label.toLowerCase(),label,source_kind:'deterministic',series:{time,precipitation:v.map(x=>x.rain??0),temperature_2m:time.map(()=>22),
  cape:cape?v.map(x=>x.cape??100):time.map(()=>null),wind_speed_10m:time.map(()=>10),wind_direction_10m:time.map(()=>45),wind_gusts_10m:time.map(()=>25),
  cloud_cover:time.map(()=>50),dew_point_2m:time.map(()=>14),relative_humidity_2m:time.map(()=>60),precipitation_probability:time.map(()=>20)}};};
const quiet=()=>({rain:0.1,cape:300});

// 1. BOM town forecast explicitly mentions thunderstorms.
test('1. town forecast mentioning thunderstorms is reported as the town forecast',async()=>{
 const b=await withFetch({[PRECIS_URL]:precisXml({today:'Shower or two. Possible storm.'}),[DISTRICT_URL]:districtXml()},()=>bomForecast({area:'toowoomba'}));
 const t=b.days[0].storm_sources.town;
 assert.equal(t.status,'mentioned');
 assert.equal(b.days[0].storm_mentioned,true);
 const line=bomLine({...b.days[0]},'2026-11-21');
 assert.equal(line.storm_status,'town');
 assert.equal(line.storm_lines[0],'BOM Toowoomba town forecast (issued 11:43 am): “Shower or two. Possible storm.”');
});

// 2. Town forecast without thunderstorms, district forecast with them: the 21 Nov case.
test('2. district thunderstorm wording is shown, verbatim, when the town forecast has none (21 Nov 2026)',async()=>{
 const b=await withFetch({[PRECIS_URL]:precisXml(),[DISTRICT_URL]:districtXml()},()=>bomForecast({area:'toowoomba'}));
 const d=b.days[0];
 assert.equal(d.precis,TOWN_21);
 assert.equal(d.district_text,DISTRICT_21,'original district wording preserved in the record');
 assert.equal(d.storm_sources.town.status,'not_mentioned');
 assert.equal(d.storm_sources.district.status,'mentioned');
 assert.deepEqual(d.storm_sources.district.storm_sentences,['The chance of a thunderstorm during this afternoon and evening.']);
 const line=bomLine(d,'2026-11-21');
 assert.equal(line.storm_status,'district_only');
 assert.deepEqual(line.storm_lines,[
  'BOM Toowoomba town forecast (issued 11:43 am): “Possible shower.” Thunderstorms not mentioned.',
  'BOM Darling Downs and Granite Belt district forecast (issued 4:15 am): “The chance of a thunderstorm during this afternoon and evening.”',
  'The town forecast does not mention thunderstorms but the district forecast does. The district forecast covers the whole district, so it does not say whether storms will reach Toowoomba.']);
 assert.ok(!/does not mention thunderstorms\.$/.test(line.storm_text)&&!line.storm_text.startsWith('BOM does not mention'),'the old contradiction is gone');
 // The glance carries the same lines for the Now screen, and the headline explanation does not say BOM is silent.
 const g=buildGlance({place:{name:'Toowoomba / Darling Downs'},models:[model('ECMWF',quiet),model('GFS',quiet),model('ICON',quiet)],bom:b,nowMs:NOW});
 assert.deepEqual(g.today.storms.bom_lines,line.storm_lines);
 assert.equal(g.today.storms.bom_status,'district_only');
 assert.ok(!/Although BOM does not mention storms/.test(g.today.explanation||''));
});

// 3. No thunderstorm reference anywhere.
test('3. no thunderstorm reference: reported as not mentioned, never as impossible',async()=>{
 const b=await withFetch({[PRECIS_URL]:precisXml({today:'Partly cloudy.'}),[DISTRICT_URL]:districtXml({today:DISTRICT_22})},()=>bomForecast({area:'toowoomba'}));
 const line=bomLine(b.days[0],'2026-11-21');
 assert.equal(line.storm_status,'none');
 assert.match(line.storm_text,/thunderstorms not mentioned/);
 assert.match(line.storm_text,/not a guarantee that none will form/);
 assert.ok(!/cannot|no storms|will not/i.test(line.storm_text));
});

// 4. Missing or failed BOM data.
test('4. BOM town forecast failing, or the district forecast failing, is reported as unavailable or incomplete',async()=>{
 const down=await withFetch({[PRECIS_URL]:new Error('BOM HTTP 503'),[DISTRICT_URL]:districtXml()},()=>bomForecast({area:'toowoomba'}));
 assert.equal(down.status,'unavailable');
 const g=buildGlance({place:{name:'Toowoomba'},models:[model('ECMWF',quiet)],bom:down,nowMs:NOW});
 assert.equal(g.today.storms.bom,null);
 assert.equal(g.today.storms.bom_status,'unknown');
 const half=await withFetch({[PRECIS_URL]:precisXml(),[DISTRICT_URL]:new Error('BOM HTTP 500')},()=>bomForecast({area:'toowoomba'}));
 assert.equal(half.status,'ok');
 assert.equal(half.district_status,'unavailable');
 assert.match(half.district_reason,/500/);
 const line=bomLine(half.days[0],'2026-11-21');
 assert.equal(line.storm_status,'unknown','town silent + district unknown is not "none"');
 assert.match(line.storm_text,/district forecast: not available to check/);
 assert.match(line.storm_text,/outlook is incomplete/);
 assert.equal(bomStormLines(null,'2026-11-21').lines[0],'BOM forecast unavailable.');
});

// 5. An older forecast never looks newly issued: its own date and time are shown.
test('5. an earlier forecast shows its own day and time, not today\'s',()=>{
 const src=stormSources({town:'Toowoomba',precis:TOWN_21,townIssued:'2026-11-20T15:10:00+10:00',district:'Darling Downs and Granite Belt',
  districtText:DISTRICT_21,districtIssued:'2026-11-20T16:05:00+10:00',districtChecked:true});
 const lines=bomStormLines(src,'2026-11-21').lines;
 assert.match(lines[0],/\(issued Fri 3:10 pm\)/);
 assert.match(lines[1],/\(issued Fri 4:05 pm\)/);
 assert.equal(issuedText('2026-11-21T03:10:00+10:00','2026-11-21'),'3:10 am');
 assert.equal(issuedText(null,'2026-11-21'),null);
});

// 6. Town and district products have different issue times; each line carries its own.
test('6. town and district issue times are kept separately',async()=>{
 const b=await withFetch({[PRECIS_URL]:precisXml({issued:'2026-11-21T11:43:00+10:00'}),[DISTRICT_URL]:districtXml({issued:'2026-11-21T04:15:00+10:00'})},()=>bomForecast({area:'toowoomba'}));
 assert.equal(b.issued_local,'2026-11-21T11:43:00+10:00');
 assert.equal(b.district_issued_local,'2026-11-21T04:15:00+10:00');
 assert.equal(b.days[0].storm_sources.town.issued_local,'2026-11-21T11:43:00+10:00');
 assert.equal(b.days[0].storm_sources.district.issued_local,'2026-11-21T04:15:00+10:00');
 const g=buildGlance({place:{name:'Toowoomba'},models:[],bom:b,nowMs:NOW});
 assert.equal(g.bom_issued_local,'2026-11-21T11:43:00+10:00');
 assert.equal(g.bom_district_issued_local,'2026-11-21T04:15:00+10:00');
 assert.equal(g.bom_town,'Toowoomba');
});

// 7. ECMWF and UKMO unstable, GFS and ICON weak.
test('7. two unstable models carry the experimental class; one unstable model in the routine check is reported as one model',()=>{
 // Experimental assessment: the class at least two models reach, so ECMWF + UKMO at class 2 give 2 even with GFS and ICON at 0.
 assert.equal(combineModels([2,0,2,0]),2);
 assert.equal(combineModels([2,0,0,0]),0,'one model alone cannot raise the class');
 const row=(lv)=>[{time_aest:'2026-11-21T15:00',hazards:{development:lv,organised:lv,hail:0,wind:lv,rain:0}}];
 const cons=alignedConsensus([[row(2)],[row(0)],[row(0)],[row(2)]]);
 assert.equal(cons[0][0].levels.development,2);
 assert.equal(cons[0][0].models,4);
 // Routine check (ECMWF, GFS, ICON only; UKMO is not part of it): ECMWF alone shows same-hour ingredients.
 const unstable=t=>t>='2026-11-21T14:00'&&t<='2026-11-21T16:00'?{cape:1100,rain:1.2}:quiet();
 const p=describePart({id:'afternoon',label:'Afternoon',from:'2026-11-21T14:00',to:'2026-11-21T18:00'},[model('ECMWF',unstable),model('GFS',quiet),model('ICON',quiet)]);
 assert.equal(p.storms,'One model shows storm ingredients; the others do not.');
 assert.equal(p.storm_check.status,'ingredients');
});

// 8. All model inputs missing.
test('8. no instability from any model: insufficient data, never "no storm ingredients"',()=>{
 const p=describePart({id:'afternoon',label:'Afternoon',from:'2026-11-21T14:00',to:'2026-11-21T18:00'},
  [model('ECMWF',quiet,{cape:false}),model('GFS',quiet,{cape:false}),model('ICON',quiet,{cape:false})]);
 assert.equal(p.storm_check.status,'insufficient_data');
 assert.equal(p.storms,'Insufficient model data to assess thunderstorm potential.');
 const none=describePart({id:'afternoon',label:'Afternoon',from:'2026-11-21T14:00',to:'2026-11-21T18:00'},[]);
 assert.equal(none.storms,undefined);
 assert.equal(none.summary,'Model guidance does not cover this period.');
});

// 9. Partial model coverage.
test('9. a model without instability data is named, and sparse CAPE counts as missing',()=>{
 const p=describePart({id:'afternoon',label:'Afternoon',from:'2026-11-21T14:00',to:'2026-11-21T18:00'},
  [model('ECMWF',quiet),model('GFS',quiet),model('ICON',quiet,{cape:false})]);
 assert.equal(p.storm_check.status,'limited');
 assert.deepEqual(p.storm_check.models_checked,['ECMWF','GFS']);
 assert.deepEqual(p.storm_check.models_without_cape,['ICON']);
 assert.match(p.storms,/limited support for thunderstorm development: CAPE stays below 500 J\/kg in ECMWF and GFS/);
 assert.match(p.storms,/ICON supplied no instability data\./);
 // CAPE in only 1 of 4 hours is not coverage.
 const sparse=model('GFS',quiet);sparse.series.cape=sparse.series.cape.map((v,i)=>sparse.series.time[i]==='2026-11-21T14:00'?300:null);
 const q=describePart({id:'afternoon',label:'Afternoon',from:'2026-11-21T14:00',to:'2026-11-21T18:00'},[sparse]);
 assert.equal(q.storm_check.status,'insufficient_data');
});

// 10. Routine and experimental checks legitimately disagree.
test('10. the routine check says limited support while the experimental class is 1; both are labelled as different checks',()=>{
 const g=buildGlance({place:{name:'Toowoomba / Darling Downs'},models:[model('ECMWF',quiet),model('GFS',quiet),model('ICON',quiet)],bom:null,nowMs:NOW});
 assert.equal(g.today.storms.models_check.status,'limited');
 assert.match(g.today.storms.models,/limited support for thunderstorm development/);
 assert.ok(!/No storm ingredients/.test(JSON.stringify(g)),'the overstated wording is gone everywhere');
 assert.ok(g.notes.some(n=>/ECMWF, GFS, ICON and UKMO.*experimental severe assessment .* separate, wider check \(several places across the region, shear and lift\)/.test(n)));
 // The experimental side, from the archived 21 Nov d0 evidence: UKMO 1020 J/kg and ECMWF 800 J/kg at class 1, ICON weak.
 assert.equal(combineModels([1,1,0,1]),1);
});

// 11 and 12 are covered on the phone, where warnings are joined to the forecast (SevereTextTest.warningStatusIsNeverAnAllClear);
// here: BOM thunderstorm wording never claims or implies a warning.
test('11–12. a thunderstorm possibility in BOM wording is never presented as a warning',async()=>{
 const b=await withFetch({[PRECIS_URL]:precisXml(),[DISTRICT_URL]:districtXml()},()=>bomForecast({area:'toowoomba'}));
 const line=bomLine(b.days[0],'2026-11-21');
 assert.ok(!/warning/i.test(line.storm_text));
 assert.ok(!/severe/i.test(line.storm_text));
});

// 13. Toowoomba versus regional attribution.
test('13. town and district are named as BOM names them; suburbs resolve to the Toowoomba area, not to suburb forecasts',async()=>{
 const b=await withFetch({[PRECIS_URL]:precisXml(),[DISTRICT_URL]:districtXml()},()=>bomForecast({area:'toowoomba'}));
 const line=bomLine(b.days[0],'2026-11-21');
 assert.match(line.storm_lines[0],/^BOM Toowoomba town forecast/);
 assert.match(line.storm_lines[1],/^BOM Darling Downs and Granite Belt district forecast/);
 assert.equal(BOM_TOWNS.toowoomba.town,'Toowoomba');
 for(const [lat,lon] of [[-27.605,151.94],[-27.459,151.954]]){   // Kearneys Spring, Highfields
  const r=resolveLocation(lat,lon);
  assert.equal(r.area,'toowoomba');
  assert.equal(r.district,'Darling Downs and Granite Belt');
 }
 // Mooloolah Valley uses Nambour's forecast and says so in the line.
 const n=parsePrecis(precisXml(),'Nambour');
 const src=stormSources({town:'Nambour',precis:n.days[0].precis,townIssued:n.issued_local,district:null,districtText:null,districtIssued:null,districtChecked:false});
 assert.match(bomStormLines(src,'2026-11-21').lines[0],/^BOM Nambour town forecast/);
});

// 14. AEST date and time alignment.
test('14. today and tomorrow follow Brisbane time, and BOM days are matched by their own dates',async()=>{
 const dp=dayParts(NOW);
 assert.equal(dp.today,'2026-11-21');
 assert.equal(dp.tomorrow,'2026-11-22');
 assert.equal(dp.now_aest,'2026-11-21T14:00');
 assert.equal(dayParts(Date.parse('2026-11-21T13:50:00Z')).today,'2026-11-21','11:50 pm AEST is still Saturday');
 assert.equal(dayParts(Date.parse('2026-11-21T14:10:00Z')).today,'2026-11-22','12:10 am AEST is Sunday although UTC is still Saturday');
 const b=await withFetch({[PRECIS_URL]:precisXml(),[DISTRICT_URL]:districtXml()},()=>bomForecast({area:'toowoomba'}));
 const g=buildGlance({place:{name:'Toowoomba'},models:[],bom:b,nowMs:NOW});
 assert.equal(g.today.bom.date_aest,'2026-11-21');
 assert.equal(g.today.bom.max_c,24);
 assert.equal(g.tomorrow.bom.date_aest,'2026-11-22');
 assert.equal(g.tomorrow.bom.storm_status,'none');
 const d=parseDistrict(districtXml(),'QLD_PW013');
 assert.equal(d.days['2026-11-22'],DISTRICT_22);
});

// 15. The verification baseline and the independent engine are untouched.
test('15. archived BOM baseline keeps the town-only storm flag; shadow mode and immutable archives unchanged',async()=>{
 const b=await withFetch({[PRECIS_URL]:precisXml(),[DISTRICT_URL]:districtXml()},()=>bomForecast({area:'toowoomba'}));
 const rows=baselineRows('toowoomba',b,{capturedMs:NOW,slotAest:'2026-11-21T18:00'});
 // Same columns and meaning as before the repair: storm_mentioned is the town précis only (0 on 21 Nov, as archived).
 assert.equal(rows[0].storm_mentioned,0);
 assert.equal(rows[0].district_text,DISTRICT_21);
 assert.ok(!('storm_sources' in rows[0]),'no new column reaches the immutable archive');
 const wrangler=readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8');
 assert.match(wrangler,/"ENGINE_MODE":\s*"shadow"/);
 const archive=readFileSync(new URL('../archive.js',import.meta.url),'utf8');
 assert.match(archive,/bom_forecasts_immutable_u BEFORE UPDATE/);
 assert.match(archive,/bom_forecasts_immutable_d BEFORE DELETE/);
 // The engine still cannot reach BOM data.
 for(const f of ['engine.js','engine-core.js']){
  const src=readFileSync(new URL('../'+f,import.meta.url),'utf8');
  assert.ok(!/bomforecast|glance\.js/.test(src),f+' does not import BOM or glance code');
 }
 assert.deepEqual(stormSentences('Sunny. Thunderstorms likely in the west. Light winds.'),['Thunderstorms likely in the west.']);
});
