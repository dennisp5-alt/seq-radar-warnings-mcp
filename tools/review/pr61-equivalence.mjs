// PR #61 vs main on identical mocked provider data (no network): everything except local_evidence must be identical.
import assert from 'node:assert/strict';
const mainDir=process.argv[2];
const NOW=Date.UTC(2026,10,16,0,0);
function hourly(fields,fn){const h={time:[]};for(let i=0;i<72;i++){const t=new Date(Date.parse('2026-11-16T00:00:00Z')+i*3600000).toISOString().slice(0,16);h.time.push(t);const hh=Number(t.slice(11,13));for(const f of fields)(h[f]??=[]).push(fn(f,hh,i));}return h;}
function value(f,hh,{cape=1,shear=1,blank=[],from=12,to=19}){if(blank.includes(f))return null;const aft=hh>=from&&hh<=to;
 const base={temperature_2m:aft?31:20,dew_point_2m:18,precipitation:aft?1.2:0,cape:aft?1800*cape:200,convective_inhibition:-30,lifted_index:aft?-5:0,freezing_level_height:4300,wind_speed_10m:12,wind_direction_10m:80,wind_gusts_10m:35,total_column_integrated_water_vapour:42,temperature_850hPa:18,temperature_700hPa:6,temperature_600hPa:-2,temperature_500hPa:-11,dew_point_850hPa:12,dew_point_700hPa:-2,geopotential_height_850hPa:1500,geopotential_height_700hPa:3150,geopotential_height_600hPa:4400,geopotential_height_500hPa:5850,geopotential_height_400hPa:7550,wind_speed_850hPa:30*shear,wind_direction_850hPa:300,wind_speed_700hPa:45*shear,wind_direction_700hPa:280,wind_speed_500hPa:65*shear,wind_direction_500hPa:270,wind_speed_400hPa:80*shear,wind_direction_400hPa:270,wind_speed_300hPa:95*shear,wind_direction_300hPa:270,vertical_velocity_700hPa:0.1,vertical_velocity_500hPa:0.1};
 return base[f]??null;}
function mockFetch(spec){globalThis.fetch=async(input)=>{const url=new URL(String(input));const send=(b,s=200)=>new Response(JSON.stringify(b),{status:s,headers:{'content-type':'application/json'}});
 if(url.pathname.endsWith('/static/meta.json'))return send({last_run_initialisation_time:NOW/1000-6*3600,last_run_availability_time:NOW/1000-3*3600});
 if(url.hostname==='api.open-meteo.com'){const m=spec.models?.[url.searchParams.get('models')];if(!m)return send({error:true,reason:'down'},503);const n=url.searchParams.get('latitude').split(',').length;const fields=url.searchParams.get('hourly').split(',');
  return send(Array.from({length:n},(_,k)=>({latitude:-27.5+k*0.1,longitude:151.9+k*0.1,elevation:600-k*50,hourly:hourly(fields,(f,hh)=>value(f,hh,{...m,cape:(m.cape||1)*(1+k*0.1)}))})));}
 if(url.hostname==='ensemble-api.open-meteo.com'){const m=spec.ensembles?.[url.searchParams.get('models')];if(!m)return send({error:true,reason:'down'},503);const fields=url.searchParams.get('hourly').split(',');return send({latitude:-27.5,longitude:151.9,elevation:600,hourly:hourly(fields,(f,hh)=>value(f,hh,m))});}
 return new Response('unavailable',{status:404});};}
const pr=await import('../../severe.js');const main=await import(mainDir+'/severe.js');
const specs={
 'four models':{models:{ecmwf_ifs025:{},ncep_gfs_seamless:{shear:1.3},dwd_icon_global:{cape:0.6},ukmo_global_deterministic_10km:{blank:['lifted_index','freezing_level_height','total_column_integrated_water_vapour']}}},
 'two models down':{models:{ecmwf_ifs025:{},ncep_gfs_seamless:{from:14,to:20}}},
 'missing CIN/freezing':{models:{ecmwf_ifs025:{blank:['convective_inhibition','freezing_level_height']},ncep_gfs_seamless:{},dwd_icon_global:{}}},
 'weak day':{models:{ecmwf_ifs025:{cape:0.05},ncep_gfs_seamless:{cape:0.05},dwd_icon_global:{cape:0.05}}},
 'all down':{},
};
let n=0;
for(const area of ['toowoomba','mooloolah','brisbane','q:maleny','q:ipswich'])for(const [name,spec] of Object.entries(specs)){
 mockFetch(spec);const a=await pr.severeAssessment({area,nowMs:NOW,useCache:false});
 mockFetch(spec);const b=await main.severeAssessment({area,nowMs:NOW,useCache:false});
 const {local_evidence,...rest}=a;
 const norm=o=>JSON.parse(JSON.stringify(o,(k,v)=>/latency_ms|fetched_utc|checked_utc|age_minutes/.test(k)?undefined:v));
 assert.deepEqual(norm(rest),norm(b),area+' / '+name);
 const le=local_evidence;
 console.log(`OK ${area} / ${name}: identical apart from local_evidence; local_evidence point=${le?.point} common=${le?.common_valid_aest} with_output=${le?.models_with_output}/${(a.models||[]).filter(m=>m.status==='ok').length}`);
 n++;
}
console.log('EQUIVALENCE '+n+' cases identical');
