import test from 'node:test';
import assert from 'node:assert/strict';
import { dayParts, modelSpan, describePart, nextHours, bomLine, buildGlance, headlineExplanation, forecastGlance, hourRow, periods, agreement, skyWord } from '../glance.js';

const at=(d,h,m=0)=>Date.parse(d+'T'+String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')+':00+10:00');
function series(fn,start='2026-11-15'){
 const s={time:[],temperature_2m:[],precipitation:[],wind_speed_10m:[],wind_direction_10m:[],wind_gusts_10m:[],cape:[],relative_humidity_2m:[],dew_point_2m:[],cloud_cover:[],precipitation_probability:[]};
 for(let i=0;i<72;i++){
  const t=new Date(Date.parse(start+'T00:00:00Z')+i*3600000).toISOString().slice(0,16);
  const v={temperature_2m:20,precipitation:0,wind_speed_10m:15,wind_direction_10m:90,wind_gusts_10m:30,cape:100,relative_humidity_2m:null,dew_point_2m:null,cloud_cover:null,precipitation_probability:null,...fn(t,Number(t.slice(11,13)),i)};
  s.time.push(t);for(const k of Object.keys(v))if(s[k])s[k].push(v[k]);
 }
 return s;
}
const model=(name,fn,kind='deterministic')=>({model:name,label:name,source_kind:kind,series:series(fn)});

test('day parts before 8 pm: rest of today, tonight, then tomorrow',()=>{
 const d=dayParts(at('2026-11-15',14,10));
 assert.deepEqual(d.parts.map(p=>p.id),['rest_of_today','tonight']);
 assert.equal(d.parts[0].from,'2026-11-15T14:00');
 assert.equal(d.parts[1].to,'2026-11-16T06:00');
 assert.equal(d.tomorrow,'2026-11-16');assert.equal(d.focus_title,'Tomorrow');
 assert.equal(d.tomorrow_label,'Monday 16 November');
});
test('after 8 pm the screen still covers tonight, and tomorrow is unchanged',()=>{
 const d=dayParts(at('2026-11-15',21,30));
 assert.deepEqual(d.parts.map(p=>p.id),['tonight']);
 assert.equal(d.parts[0].from,'2026-11-15T21:00');
 assert.equal(d.parts[0].to,'2026-11-16T06:00');
 assert.equal(d.tomorrow,'2026-11-16');
});
test('after midnight: today starts with the rest of tonight; tomorrow is the next date',()=>{
 const d=dayParts(at('2026-11-16',1,0));
 assert.deepEqual(d.todayParts.map(p=>p.id),['early_morning','morning','afternoon','evening','overnight']);
 assert.equal(d.todayParts[0].label,'Rest of tonight');assert.equal(d.todayParts[0].from,'2026-11-16T01:00');
 assert.equal(d.tomorrow,'2026-11-17');
});
test('today keeps only unfinished parts; after 8 pm it is a useful tonight',()=>{
 const m=dayParts(at('2026-11-16',7,58));
 assert.deepEqual(m.todayParts.map(p=>p.label),['Rest of morning','Afternoon','Evening','Overnight']);
 assert.equal(m.todayParts[0].from,'2026-11-16T07:00');
 const e=dayParts(at('2026-11-16',20,30));
 assert.deepEqual(e.todayParts.map(p=>p.label),['Rest of evening','Overnight']);
 assert.equal(e.todayParts[1].to,'2026-11-17T06:00');
 assert.equal(e.tomorrowParts[0].from,'2026-11-17T06:00','no overlap with tonight');
});
test('overnight part crosses midnight and year rollover is handled',()=>{
 const d=dayParts(at('2026-12-31',22,0));
 assert.equal(d.tomorrow,'2027-01-01');
 const o=d.tomorrowParts.find(p=>p.id==='overnight');
 assert.equal(o.from,'2027-01-02T00:00');assert.equal(o.to,'2027-01-02T06:00');
});
test('rain continuing after midnight is described in tonight',()=>{
 const wet=(t,h)=>({precipitation:(t>='2026-11-15T22:00'&&t<'2026-11-16T03:00')?1.5:0});
 const ms=['ECMWF','GFS','ICON'].map(n=>model(n,wet));
 const d=dayParts(at('2026-11-15',21,0));
 const p=describePart(d.parts[0],ms);
 assert.match(p.rain,/All three models show showers or rain/);
 assert.match(p.rain,/late evening|after midnight/);
});
test('incomplete hourly data: a model with under half the hours is left out, never zero',()=>{
 const gappy=model('ICON',(t,h,i)=>({precipitation:i%6===0?2:null}));
 assert.equal(modelSpan(gappy.series,'2026-11-16T06:00','2026-11-16T12:00'),null);
 const p=describePart({id:'m',label:'Morning',from:'2026-11-16T06:00',to:'2026-11-16T12:00'},[gappy]);
 assert.equal(p.resolved,false);
 assert.match(p.summary,/does not cover/);
});
test('model disagreement: one wet model, different timing, different amounts',()=>{
 const part={id:'a',label:'Afternoon',from:'2026-11-16T12:00',to:'2026-11-16T18:00'};
 const one=describePart(part,[model('A',t=>({precipitation:t==='2026-11-16T15:00'?3:0})),model('B',()=>({})),model('C',()=>({}))]);
 assert.match(one.rain,/One of three models shows showers.*\(A\); the others are mostly dry/);
 const timing=describePart(part,[model('A',t=>({precipitation:t==='2026-11-16T12:00'?2:0})),model('B',t=>({precipitation:t==='2026-11-16T17:00'?2:0}))]);
 assert.match(timing.rain,/differ on timing/);
 const amounts=describePart(part,[model('A',t=>({precipitation:t==='2026-11-16T15:00'?12:0})),model('B',t=>({precipitation:t==='2026-11-16T15:00'?1:0}))]);
 assert.match(amounts.rain,/differ on how much/);
});
test('storm ingredients at different times are not agreement',()=>{
 const part={id:'a',label:'Afternoon',from:'2026-11-16T12:00',to:'2026-11-18T00:00'};
 const s=(hh)=>(t)=>t===hh?{cape:1500,precipitation:2}:{};
 const apart=describePart(part,[model('A',s('2026-11-16T13:00')),model('B',s('2026-11-17T20:00'))]);
 assert.match(apart.storms,/at different times/);
 assert.equal(apart.storm_ingredients_aest,null);
 const close=describePart(part,[model('A',s('2026-11-16T15:00')),model('B',s('2026-11-16T16:00'))]);
 assert.match(close.storms,/Models agree storm ingredients/);
 const none=describePart(part,[model('A',()=>({}))]);
 // Repair 21 Nov 2026: a narrow same-hour check is stated as limited support, never as "no storm ingredients".
 assert.match(none.storms,/^Current model guidance shows limited support for thunderstorm development/);
 assert.ok(!/No storm ingredients/.test(none.storms));
});
test('fallback sources are identified',()=>{
 const p=describePart({id:'a',label:'Afternoon',from:'2026-11-16T12:00',to:'2026-11-16T18:00'},
  [model('A',()=>({})),model('B',()=>({}),'ensemble_median_fallback')]);
 assert.match(p.source_note,/1 of 2 models are ensemble-median fallbacks/);
});
test('next few hours: showers developing, temperature falling, winds strengthening',()=>{
 const f=(t,h,i)=>{const k=i-21;return {precipitation:k>=4?1:0,temperature_2m:24-k,wind_gusts_10m:30+k*5};};
 const r=nextHours([model('A',f),model('B',f),model('C',f)],'2026-11-15T21:00');
 assert.equal(r.rows.length,12,'next 12 hours');assert.equal(r.rows[0].time_aest,'2026-11-15T22:00');
 assert.equal(r.rows[2].time_aest,'2026-11-16T00:00','crosses midnight');
 assert.ok(r.summary.some(l=>/^Mostly dry until about 1 am, then showers in the models/.test(l)),r.summary.join(' | '));
 assert.ok(r.summary.some(l=>/Cooling to about/.test(l)));
 assert.ok(r.summary.some(l=>/Winds strengthening/.test(l)));
 const easing=nextHours([model('A',(t,h,i)=>({precipitation:i<=23?2:0}))],'2026-11-15T21:00');
 assert.ok(easing.summary.some(l=>/until about midnight, then mostly dry/.test(l)),easing.summary.join(' | '));
 assert.deepEqual(nextHours([],'2026-11-15T21:00').summary,['Model guidance for the next 12 hours is unavailable.']);
});
test('BOM available, models unavailable: BOM still leads, no invented model text',()=>{
 const bom={status:'ok',issued_local:'2026-11-15T16:00:00+10:00',days:[{date_aest:'2026-11-16',precis:'Showers increasing. Storm.',chance_of_rain_percent:90,rain_range:'5 to 15 mm',min_c:17,max_c:27,storm_mentioned:true}]};
 const g=buildGlance({place:{name:'Toowoomba'},models:[],bom,nowMs:at('2026-11-15',21,0)});
 assert.equal(g.status,'unavailable');
 assert.equal(g.tomorrow.bom.precis,'Showers increasing. Storm.');
 assert.equal(g.tomorrow.rain.bom,'BOM: 90% chance of rain, 5 to 15 mm.');
 assert.match(g.tomorrow.storms.bom,/town forecast: “Showers increasing\. Storm\.”/);
 assert.ok(!/not mentioned/.test(g.tomorrow.storms.bom.split('district')[0]),'a town mention is not reported as not mentioned');
 assert.equal(g.tomorrow.storms.bom_status,'town');
 assert.ok(!/%/.test(g.tomorrow.storms.bom),'chance of rain never presented as a chance of storms');
 assert.ok(g.tomorrow.parts.every(p=>p.resolved===false));
 assert.equal(g.tomorrow.temperature.bom_max,27);
});
test('headline explanation separates dry and wet parts and keeps storm uncertainty',()=>{
 assert.match(headlineExplanation(null,[{label:'Morning',resolved:true,rain:'x'},{label:'Afternoon',resolved:true,rain:'x'},{label:'Evening',resolved:true,rain:'x'},{label:'Overnight',resolved:true,rain:'Mostly dry in the models.'}]),/morning, afternoon and evening, with the overnight mostly dry/);
 const parts=[{label:'Morning',resolved:true,rain:'Mostly dry in the models.'},{label:'Afternoon',resolved:true,rain:'All three models show showers or rain.',storm_models:2,storm_ingredients_aest:'2026-11-16T15:00'},
  {label:'Evening',resolved:true,rain:'2 of 3 models show showers.'},{label:'Overnight',resolved:false}];
 const t=headlineExplanation({storm_mentioned:true},parts);
 assert.match(t,/showers in the afternoon and evening, with the morning mostly dry/);
 assert.match(t,/exact timing and location remain uncertain/);
 assert.match(t,/does not cover the overnight/);
});
test('bomLine handles missing fields without zeros',()=>{
 const b=bomLine({date_aest:'2026-11-16',precis:'Partly cloudy.',chance_of_rain_percent:null,rain_range:null});
 assert.equal(b.rain_text,null);assert.equal(b.min_c,null);assert.equal(bomLine(null),null);
});
test('selected-location isolation: each area requests its own coordinates and cache',async()=>{
 const seen=[];
 globalThis.fetch=async(u)=>{const url=new URL(String(u));seen.push(url.searchParams.get('latitude'));
  if(url.hostname==='api.open-meteo.com'){
   const s=series(()=>({}));const h={time:s.time};
   for(const m of ['ecmwf_ifs025','ncep_gfs_seamless','dwd_icon_global','ukmo_global_deterministic_10km'])for(const k of Object.keys(s))if(k!=='time')h[k+'_'+m]=s[k];
   return new Response(JSON.stringify({hourly:h}),{status:200});
  }
  return new Response('x',{status:404});};
 const now=at('2026-11-15',21,0);
 const a=await forecastGlance({area:'toowoomba',nowMs:now});
 const b=await forecastGlance({area:'brisbane',nowMs:now});
 assert.equal(a.area_name,'Toowoomba / Darling Downs');assert.equal(b.area_name,'Brisbane');
 assert.ok(seen.includes('-27.56056')&&seen.includes('-27.47'));
 assert.equal(a.status,'ok');assert.equal(a.models.length,4);
 assert.equal(a.bom_status,'unavailable');
});

test('chance of rain comes only from ensemble probabilities, never from the share of models',()=>{
 const wet=()=>({precipitation:2});
 const noPop=hourRow([model('A',wet),model('B',wet),model('C',wet)],'2026-11-16T15:00');
 assert.equal(noPop.wet_models,3);
 assert.equal(noPop.pop_pct,null,'three wet models do not make a 100% chance');
 const withPop=hourRow([model('A',()=>({precipitation_probability:40})),model('B',()=>({precipitation_probability:60}))],'2026-11-16T15:00');
 assert.equal(withPop.pop_pct,50);
});
test('48-hour table crosses days with matching valid times; periods group agreeing hours',()=>{
 const f=t=>({precipitation:(t>='2026-11-16T13:00'&&t<'2026-11-16T17:00')?1.5:0,cape:(t==='2026-11-16T14:00'||t==='2026-11-16T15:00')?900:100});
 const ms=[model('A',f),model('B',f),model('C',()=>({}))];
 const g=buildGlance({place:{name:'T'},models:ms,bom:null,nowMs:at('2026-11-15',21,0)});
 assert.equal(g.hourly.length,48);
 assert.equal(g.hourly[0].time_aest,'2026-11-15T22:00');
 assert.equal(g.hourly[47].time_aest,'2026-11-17T21:00');
 assert.equal(g.rain_periods.length,1);
 assert.equal(g.rain_periods[0].label,'Mon 1 pm–5 pm');
 assert.deepEqual(g.rain_periods[0].rain_mm_range,[0,6]);
 assert.equal(g.storm_periods.length,1);
 assert.equal(g.storm_periods[0].label,'Mon 2 pm–4 pm');
 assert.ok(g.next_hours.later===null||typeof g.next_hours.later==='string');
});
test('agreement explains temperature spread, fallbacks and missing fields',()=>{
 const ms=[model('A',()=>({temperature_2m:25})),model('B',()=>({temperature_2m:31,cloud_cover:null}),'ensemble_median_fallback')];
 const part={id:'tomorrow',label:'Tomorrow',from:'2026-11-16T00:00',to:'2026-11-17T00:00'};
 const w=describePart(part,ms);
 const a=agreement(w,ms,part.from,part.to);
 assert.ok(a.lines.some(l=>/differ by 6° on the maximum \(A 25° to B 31°\)/.test(l)));
 assert.ok(a.lines.some(l=>/Fallback: B/.test(l)));
 assert.ok(a.lines.some(l=>/Only 2 of 4 models available/.test(l)));
 assert.ok(a.missing.some(m=>/B lacks .*cloud cover/.test(m)));
});
test('day parts describe sky, temperature trend, humidity and rain separately from storms',()=>{
 assert.equal(skyWord(10,true),'Clear');assert.equal(skyWord(10,false),'Mostly sunny');assert.equal(skyWord(90,false),'Cloudy');assert.equal(skyWord(null,false),null);
 const f=(t,h)=>({cloud_cover:35,temperature_2m:h<12?20+h-6:26,dew_point_2m:h<12?12+(h-6)*0.6:16,precipitation:t==='2026-11-16T16:00'?3:0,precipitation_probability:t==='2026-11-16T16:00'?65:10});
 const ms=['A','B','C'].map(n=>model(n,f));
 const morning=describePart({id:'morning',label:'Morning',from:'2026-11-16T06:00',to:'2026-11-16T12:00'},ms);
 assert.match(morning.summary,/^Partly cloudy, warming to around 25°, becoming more humid\./);
 const aft=describePart({id:'afternoon',label:'Afternoon',from:'2026-11-16T12:00',to:'2026-11-16T18:00'},ms);
 assert.match(aft.summary,/All three models show showers or rain, most likely late afternoon\. Amounts 3 mm\. Highest hourly ensemble chance of rain: 65%\./);
 assert.match(aft.storms,/^Current model guidance shows limited support for thunderstorm development: CAPE stays below 500 J\/kg in A, B and C/);
 assert.ok(!/storm/i.test(aft.rain_detail),'rain text carries no storm classification');
});

test('a dry part with a high ensemble chance says so instead of contradicting itself',()=>{
 const ms=['A','B','C'].map(n=>model(n,()=>({precipitation:0,precipitation_probability:51})));
 const p=describePart({id:'morning',label:'Morning',from:'2026-11-16T06:00',to:'2026-11-16T12:00'},ms);
 assert.match(p.summary,/Mostly dry in the main model runs\. Their ensembles still give up to a 51% chance of a shower in some hours\./);
 const low=describePart({id:'morning',label:'Morning',from:'2026-11-16T06:00',to:'2026-11-16T12:00'},['A'].map(n=>model(n,()=>({precipitation_probability:10}))));
 assert.match(low.summary,/Mostly dry in the main model runs\. Highest hourly ensemble chance of rain: 10%\./);
});
