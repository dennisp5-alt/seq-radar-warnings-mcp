// Probe for adding UKMO to At a Glance (run in CI, where Open-Meteo is reachable). Writes to probe-out/:
//  - coverage.txt: which glance fields each model actually returns (non-null values), for the deterministic
//    combined request (now four models) and the UKMO ensemble (ukmo_global_ensemble_20km);
//  - live-four-model.json: the combined deterministic response as returned (for a realistic fixture);
//  - runs-2026-11-21-06aest.json: the exact runs the engine archived at 06:00 AEST 21 Nov 2026 (ECMWF 06Z,
//    GFS 06Z, ICON 12Z, UKMO 06Z on 20 Nov UTC) from Open-Meteo's single-runs API, merged into the combined
//    response layout (field_model keys). These are the original runs, not a new forecast.
import { writeFileSync, mkdirSync } from 'node:fs';
const out='probe-out';mkdirSync(out,{recursive:true});
const FIELDS=['temperature_2m','precipitation','wind_speed_10m','wind_direction_10m','wind_gusts_10m','cape','relative_humidity_2m','dew_point_2m','cloud_cover','precipitation_probability'];
const ENS=['temperature_2m','precipitation','wind_speed_10m','wind_gusts_10m','cape','relative_humidity_2m','dew_point_2m','cloud_cover'];
const MODELS=['ecmwf_ifs025','ncep_gfs_seamless','dwd_icon_global','ukmo_global_deterministic_10km'];
const P={latitude:'-27.56056',longitude:'151.95386',timezone:'Australia/Brisbane',wind_speed_unit:'kmh'};
const lines=[];const log=s=>{lines.push(s);console.log(s);};
const url=(base,q)=>{const u=new URL(base);for(const [k,v] of Object.entries({...P,...q}))u.searchParams.set(k,v);return u.toString();};
async function get(u){const t=Date.now();const r=await fetch(u);const txt=await r.text();return {ok:r.ok,status:r.status,ms:Date.now()-t,bytes:txt.length,json:(()=>{try{return JSON.parse(txt);}catch{return null;}})()};}
const cov=(h,key)=>{const a=h?.[key];if(!Array.isArray(a))return 'absent';const n=a.filter(x=>x!==null&&x!==undefined).length;return n+'/'+a.length;};

// 1. Combined deterministic request, three models (as now) and four models (proposed).
for(const set of [MODELS.slice(0,3),MODELS]){
 const r=await get(url('https://api.open-meteo.com/v1/forecast',{models:set.join(','),hourly:FIELDS.join(','),forecast_days:'3'}));
 log(`COMBINED ${set.length} models: HTTP ${r.status}, ${r.ms} ms, ${r.bytes} bytes`);
 if(set.length===4&&r.json)writeFileSync(out+'/live-four-model.json',JSON.stringify(r.json));
 for(const m of set)log('  '+m.padEnd(32)+FIELDS.map(f=>f+'='+cov(r.json?.hourly,f+'_'+m)).join(' '));
}
// 2. UKMO ensemble (fallback candidate), members included.
{
 const r=await get(url('https://ensemble-api.open-meteo.com/v1/ensemble',{models:'ukmo_global_ensemble_20km',hourly:ENS.join(','),forecast_days:'3'}));
 const h=r.json?.hourly||{};const members=Object.keys(h).filter(k=>/^precipitation_member\d+$/.test(k)).length;
 log(`ENSEMBLE ukmo_global_ensemble_20km: HTTP ${r.status}, ${r.ms} ms, ${r.bytes} bytes, ${members} precipitation members; reason=${r.json?.reason||''}`);
 log('  '+ENS.map(f=>f+'='+cov(h,f)+(Object.keys(h).some(k=>k.startsWith(f+'_member'))?'+members':'')).join(' '));
}
// 3. The archived 21 Nov runs.
const RUNS={ecmwf_ifs025:'2026-11-20T06:00',ncep_gfs_seamless:'2026-11-20T06:00',dwd_icon_global:'2026-11-20T12:00',ukmo_global_deterministic_10km:'2026-11-20T06:00'};
const merged={latitude:Number(P.latitude),longitude:Number(P.longitude),timezone:P.timezone,source:'Open-Meteo single-runs API: the runs archived by the engine at 06:00 AEST 21 Nov 2026',runs:RUNS,hourly:{time:null}};
for(const [m,run] of Object.entries(RUNS)){
 const r=await get(url('https://single-runs-api.open-meteo.com/v1/forecast',{models:m,run,hourly:FIELDS.join(','),forecast_days:'3'}));
 const h=r.json?.hourly;
 log(`RUN ${m} ${run}: HTTP ${r.status}, ${r.ms} ms; reason=${r.json?.reason||''}`);
 if(!h){continue;}
 log('  '+FIELDS.map(f=>f+'='+cov(h,f)+(Array.isArray(h[f+'_'+m])?'(suffixed)':'')).join(' '));
 if(!merged.hourly.time)merged.hourly.time=h.time;
 for(const f of FIELDS){const v=h[f]??h[f+'_'+m];if(!Array.isArray(v))continue;
  // Align on time in case the runs start at different hours.
  merged.hourly[f+'_'+m]=merged.hourly.time.map(t=>{const i=h.time.indexOf(t);return i<0?null:v[i];});}
}
writeFileSync(out+'/runs-2026-11-21-06aest.json',JSON.stringify(merged));
writeFileSync(out+'/coverage.txt',lines.join('\n')+'\n');
