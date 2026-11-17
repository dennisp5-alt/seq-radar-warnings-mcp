// Phase 5A: extra Open-Meteo fields. Uses the real combined ECMWF/GFS/ICON response captured for
// Toowoomba on 16 Nov 2026 (test/fixtures/atmos), so availability, sentinels and units are the real ones.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { atmosphereFields, buildAtmosphere, hourValues, availability, summarise, describeDay, EXPECTED_UNITS, ATMOS_FIELDS, resetAtmosphereState } from '../atmosphere.js';
import { resetSlowHosts } from '../resilience.js';

const REAL=JSON.parse(readFileSync(new URL('./fixtures/atmos/combined-16-nov-2026.json',import.meta.url)));
const NOW=Date.parse('2026-11-16T03:00:00Z'); // 1 pm AEST, inside the captured run
const RUN_INIT=Date.parse('2026-11-16T00:00:00Z')/1000;

function install({fail=false,body=REAL,dropModel=null}={}){
 const calls={forecast:0,meta:0};
 globalThis.fetch=async(input)=>{
  const url=new URL(String(input));
  if(url.pathname.endsWith('/static/meta.json')){calls.meta++;return new Response(JSON.stringify({last_run_initialisation_time:RUN_INIT,last_run_availability_time:RUN_INIT+5*3600}),{status:200});}
  if(url.hostname==='api.open-meteo.com'&&url.pathname==='/v1/forecast'){
   calls.forecast++;
   if(fail)return Promise.reject(new DOMException('The operation was aborted due to timeout','TimeoutError'));
   assert.equal(url.searchParams.get('timeformat'),'unixtime');
   assert.equal(url.searchParams.get('timezone'),'GMT');
   const b=structuredClone(body);
   if(dropModel)for(const k of Object.keys(b.hourly))if(k.endsWith('_'+dropModel))b.hourly[k]=b.hourly[k].map(()=>null);
   return new Response(JSON.stringify(b),{status:200});
  }
  return new Response('not found',{status:404});
 };
 return calls;
}
const fresh=()=>{resetSlowHosts();resetAtmosphereState();};

test('availability is read from the data: each model supplies a different subset (real 16 Nov response)',()=>{
 const a=m=>availability(REAL.hourly,m,true);
 const e=a('ecmwf_ifs025'),g=a('ncep_gfs_seamless'),i=a('dwd_icon_global');
 assert.equal(e.wet_bulb_temperature_2m,'available');assert.equal(g.wet_bulb_temperature_2m,'available');assert.equal(i.wet_bulb_temperature_2m,'available');
 assert.equal(e.total_column_integrated_water_vapour,'available');assert.equal(g.total_column_integrated_water_vapour,'available');
 assert.equal(i.total_column_integrated_water_vapour,'not_supplied');
 assert.equal(i.convective_cloud_base,'available');assert.equal(i.convective_cloud_top,'available');
 assert.equal(e.convective_cloud_base,'not_supplied');assert.equal(g.convective_cloud_top,'not_supplied');
 assert.equal(e.precipitation_type,'available');assert.equal(g.precipitation_type,'not_supplied');assert.equal(i.precipitation_type,'not_supplied');
 assert.equal(e.freezing_level_height,'not_supplied');assert.equal(g.freezing_level_height,'available');assert.equal(i.freezing_level_height,'available');
});

test('ICON -500 means no convective cloud: never shown as a height, depth only when both are real',()=>{
 const none=hourValues(f=>({convective_cloud_base:-500,convective_cloud_top:-500}[f]??null));
 assert.equal(none.convective_cloud,false);assert.equal(none.conv_base_m,null);assert.equal(none.conv_top_m,null);assert.equal(none.conv_depth_m,null);
 const deep=hourValues(f=>({convective_cloud_base:1160,convective_cloud_top:12740}[f]??null));
 assert.equal(deep.convective_cloud,true);assert.equal(deep.conv_depth_m,11580);
 const missing=hourValues(()=>null);
 assert.equal(missing.convective_cloud,null,'not supplied is unknown, not "no cloud"');
 // In the real ICON data the sentinel always appears on base and top together.
 const b=REAL.hourly.convective_cloud_base_dwd_icon_global,t=REAL.hourly.convective_cloud_top_dwd_icon_global;
 assert.ok(b.every((x,k)=>(x===-500)===(t[k]===-500)));
});

test('ICON cloud bases are consistent with heights above sea level (dew-point check on the real data)',()=>{
 // Lifting condensation level ≈ 125 m per °C of dew-point depression above the ground (grid 596 m).
 const h=REAL.hourly,diffs=[];
 h.time.forEach((_,k)=>{
  const base=h.convective_cloud_base_dwd_icon_global[k],T=h.temperature_2m_dwd_icon_global[k],Td=h.dew_point_2m_dwd_icon_global[k];
  if(base>0&&base<3000&&h.cape_dwd_icon_global[k]>=500)diffs.push({msl:Math.abs(base-(596+125*(T-Td))),agl:Math.abs(base-125*(T-Td))});
 });
 assert.ok(diffs.length>=5,'enough convective hours to check');
 const mean=k=>diffs.reduce((s,d)=>s+d[k],0)/diffs.length;
 assert.ok(mean('msl')<mean('agl'),'above-sea-level reading fits better ('+Math.round(mean('msl'))+' m vs '+Math.round(mean('agl'))+' m)');
 assert.ok(mean('msl')<400);
});

test('ECMWF precipitation type is only reported in hours with precipitation',()=>{
 const dry=hourValues(f=>({precipitation_type:1,precipitation:0}[f]??null));
 assert.equal(dry.ptype,'no precipitation');
 const wet=hourValues(f=>({precipitation_type:1,precipitation:1.1}[f]??null));
 assert.equal(wet.ptype,'rain');
 assert.equal(hourValues(f=>({precipitation_type:5,precipitation:0.4}[f]??null)).ptype,'snow');
 assert.equal(hourValues(f=>({precipitation_type:99,precipitation:0.4}[f]??null)).ptype,'unknown code 99');
 assert.equal(hourValues(f=>({precipitation:2}[f]??null)).ptype,null,'model without the field: no type at all');
 // The real response says "rain" for dry hours too.
 const h=REAL.hourly;
 assert.ok(h.time.some((_,k)=>h.precipitation_type_ecmwf_ifs025[k]===1&&h.precipitation_ecmwf_ifs025[k]===0));
});

test('convective share needs a real rain/showers split; ECMWF has none, so no share, never 0 %',()=>{
 assert.equal(hourValues(f=>({rain:1.1,showers:0,precipitation:1.1}[f]??null),{split:false}).showers_share,null);
 assert.equal(hourValues(f=>({rain:1.1,showers:0,precipitation:1.1}[f]??null),{split:false}).rain_mm,null);
 // Real data: ECMWF has rain but its showers stay 0 throughout.
 const h=REAL.hourly;
 assert.ok(h.rain_ecmwf_ifs025.some(x=>x>0)&&h.showers_ecmwf_ifs025.every(x=>x===0));
 const s=hourValues(f=>({rain:1,showers:3}[f]??null));
 assert.equal(s.showers_share,75);
 assert.equal(hourValues(f=>({rain:0,showers:0}[f]??null)).showers_share,null,'no precipitation, no share');
 assert.equal(hourValues(f=>({precipitation:2}[f]??null)).showers_share,null);
});

test('real response end to end: units, run times, 48 aligned hours and dated sections',async()=>{
 fresh();install();
 const a=await atmosphereFields({area:'toowoomba',nowMs:NOW,useCache:false});
 assert.equal(a.status,'ok');
 assert.equal(a.hourly.length,48);
 assert.equal(a.hourly[0].valid_utc,'2026-11-16T03:00Z');assert.equal(a.hourly[0].valid_aest,'2026-11-16T13:00');
 assert.equal(a.hourly[47].valid_utc,'2026-11-18T02:00Z');
 for(const m of a.models){
  assert.equal(m.status,'ok');
  assert.deepEqual(m.unit_issues,[],m.label+' units as expected');
  assert.equal(m.run.run_init_utc,'2026-11-16T00:00:00.000Z');
  assert.ok(m.fetched_utc);
  assert.equal(m.grid.elevation_m,596);
 }
 // Hourly values sit under the right model and are absent (not zero) where a model has no field.
 const h=a.hourly.find(r=>r.valid_aest==='2026-11-16T14:00').models;
 assert.equal(h.ICON.conv_top_m,12740);assert.equal(h.ICON.tcwv_kg_m2,null);
 assert.equal(h.ECMWF.conv_top_m,null);assert.equal(h.ECMWF.convective_cloud,null);
 assert.ok(h.GFS.tcwv_kg_m2>0);assert.equal(h.GFS.ptype,null);
 // Today runs from the current hour to Brisbane midnight; tomorrow is the full Brisbane calendar day.
 assert.equal(a.today.date_aest,'2026-11-16');assert.equal(a.today.valid_from_utc,'2026-11-16T03:00Z');assert.equal(a.today.valid_to_utc,'2026-11-16T14:00Z');
 assert.equal(a.tomorrow.date_aest,'2026-11-17');assert.equal(a.tomorrow.valid_from_aest,'2026-11-17T00:00');assert.equal(a.tomorrow.valid_to_aest,'2026-11-18T00:00');
 const icon=a.today.models.find(m=>m.label==='ICON').summary;
 assert.equal(icon.conv_top_max.value,12740);assert.equal(icon.conv_top_max.at_aest,'2026-11-16T14:00');
 assert.equal(icon.tcwv_max,null);
 const ec=a.today.models.find(m=>m.label==='ECMWF').summary;
 assert.equal(ec.conv_top_max,null);assert.equal(ec.convective_cloud_hours,null,'ECMWF has no convective cloud field: unknown, not zero');
 assert.ok(ec.tcwv_max.value>=30);
 assert.ok(a.today.lines.some(l=>/^Precipitable water peaks at .*ECMWF.*GFS/.test(l)));
 assert.equal(ec.showers_share,null,'ECMWF does not split rain and showers');
 assert.equal(a.models.find(m=>m.label==='ECMWF').fields.showers,'not_split');
 assert.equal(a.models.find(m=>m.label==='ICON').fields.showers,'available');
 assert.ok(!a.today.lines.some(l=>/Share from convective showers:.*ECMWF/.test(l)));
 assert.ok(a.today.lines.some(l=>/^Wet-bulb temperature at its highest: .*ECMWF.*GFS.*ICON/.test(l)));
 assert.ok(a.today.lines.some(l=>/^ICON shows convective cloud in \d+ of \d+ hours, with tops up to 12\.7 km around 2 pm\./.test(l)));
});

test('wording is descriptive: no grades, thresholds or chances',async()=>{
 fresh();install();
 const a=await atmosphereFields({area:'toowoomba',nowMs:NOW,useCache:false});
 const text=[...a.today.lines,...a.tomorrow.lines].join(' ');
 assert.ok(text.length>0);
 assert.doesNotMatch(text,/\b(high|low risk|significant|extreme|severe|likely|chance|probab|risk|threat|dangerous)\b/i);
});

test('a model with no values is unavailable on its own; the others still report',async()=>{
 fresh();install({dropModel:'dwd_icon_global'});
 const a=await atmosphereFields({area:'toowoomba',nowMs:NOW,useCache:false});
 assert.equal(a.status,'partial');
 assert.equal(a.models.find(m=>m.label==='ICON').status,'unavailable');
 assert.equal(a.models.find(m=>m.label==='ECMWF').status,'ok');
 assert.ok(!a.today.lines.some(l=>/ICON/.test(l)));
 assert.ok(!('ICON' in a.hourly[0].models));
});

test('upstream timeout: unavailable with the reason, no throw, one wait only',async()=>{
 fresh();const calls=install({fail:true});
 const a=await atmosphereFields({area:'toowoomba',nowMs:NOW,useCache:false});
 assert.equal(a.status,'unavailable');
 assert.match(a.errors.join(' '),/timeout/i);
 assert.equal(calls.forecast,1);
 const again=await atmosphereFields({area:'toowoomba',nowMs:NOW,useCache:false});
 assert.match(again.errors.join(' '),/recently slow/);
 assert.equal(calls.forecast,1,'slow host not asked again');
 fresh();
});

test('an unexpected unit is reported, not silently converted',()=>{
 const b=structuredClone(REAL);b.hourly_units.total_column_integrated_water_vapour_ecmwf_ifs025='mm';
 const times=b.hourly.time.map(t=>t*1000);
 const f={ecmwf_ifs025:{times,units:Object.fromEntries(ATMOS_FIELDS.map(x=>[x,b.hourly_units[x+'_ecmwf_ifs025']??null])),
  avail:availability(b.hourly,'ecmwf_ifs025',true),get:(i,x)=>b.hourly[x+'_ecmwf_ifs025']?.[i]??null,fetched_utc:'x',grid:{}}};
 const a=buildAtmosphere({place:{name:'T',latitude:0,longitude:0},fetched:f,runs:[],nowMs:NOW});
 assert.deepEqual(a.models[0].unit_issues,['total_column_integrated_water_vapour: got mm']);
 assert.equal(EXPECTED_UNITS.total_column_integrated_water_vapour,'kg/m²');
 assert.equal(a.status,'partial');
});

test('summaries over an empty or all-missing window stay null',()=>{
 const s=summarise([]);
 assert.equal(s.tcwv_max,null);assert.equal(s.convective_cloud_hours,null);assert.equal(s.showers_share,null);assert.equal(s.precip_total_mm,null);
 assert.deepEqual(describeDay([{label:'ICON',summary:s}]),[]);
});

test('invalid area is refused',async()=>{
 assert.equal((await atmosphereFields({area:'nowhere',useCache:false})).status,'invalid_area');
});
