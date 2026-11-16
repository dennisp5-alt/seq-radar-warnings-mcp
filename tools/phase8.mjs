// What free data could support Phase 8: Australian model availability, archived forecasts with the storm
// fields, and BOM's severe storm archive.
import { writeFileSync, mkdirSync } from 'node:fs';
const out='capdump/phase8';mkdirSync(out,{recursive:true});
const UA={'user-agent':'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36'};
const get=async(u,t=45000)=>{try{const r=await fetch(u,{headers:UA,signal:AbortSignal.timeout(t)});const x=await r.text();return {s:r.status,x};}catch(e){return {s:0,x:String(e).slice(0,150)};}};
const LAT=-27.56,LON=151.95;
const F=['temperature_2m','precipitation','cape','lifted_index','convective_inhibition','wind_gusts_10m','freezing_level_height','total_column_integrated_water_vapour','temperature_500hPa','temperature_700hPa','geopotential_height_500hPa','wind_speed_500hPa','dew_point_850hPa'];
const nn=(d,k)=>{const a=d?.hourly?.[k];return Array.isArray(a)?a.filter(v=>v!==null).length+'/'+a.length:'absent';};
// 1. Candidate models on the normal forecast API.
for(const m of ['bom_access_global','bom_access_global_ensemble','ecmwf_ifs','ecmwf_aifs025_single','ecmwf_aifs025','gfs_graphcast025','jma_gsm','meteofrance_arpege_world','cma_grapes_global','ukmo_global_deterministic_10km','kma_gdps']){
 const r=await get(`https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&hourly=${F.join(',')}&models=${m}&forecast_days=2`);
 let d=null;try{d=JSON.parse(r.x);}catch{}
 console.log('MODEL',m,r.s,d?.error?d.reason?.slice(0,80):F.map(k=>k.replace(/_2m|_10m|hPa|_height|_integrated|_water_vapour/g,'')+'='+nn(d,k)).join(' '),'grid',d?.latitude,d?.longitude,d?.elevation);
}
// 2. Archived forecasts: historical-forecast API and previous-runs API, for a past storm day (Christmas 2023 storms) and 2025.
for(const [label,u] of [
 ['historical 2024-12-26',`https://historical-forecast-api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&hourly=${F.join(',')}&models=ecmwf_ifs025,ncep_gfs_seamless,dwd_icon_global&start_date=2024-12-26&end_date=2024-12-26`],
 ['historical 2023-12-25',`https://historical-forecast-api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&hourly=${F.join(',')}&models=ecmwf_ifs025,ncep_gfs_seamless,dwd_icon_global&start_date=2023-12-25&end_date=2023-12-25`],
 ['previous-runs day1 2025-01-15',`https://previous-runs-api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&hourly=temperature_2m_previous_day1,precipitation_previous_day1,cape_previous_day1,wind_speed_500hPa_previous_day1,temperature_500hPa_previous_day1&models=ecmwf_ifs025,ncep_gfs_seamless,dwd_icon_global&start_date=2025-01-15&end_date=2025-01-15`],
 ['single-run 2025-01-14T00',`https://single-runs-api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&hourly=${F.join(',')}&models=ecmwf_ifs025&run=2025-01-14T00:00&forecast_days=2`]]){
 const r=await get(u);let d=null;try{d=JSON.parse(r.x);}catch{}
 const keys=d?.hourly?Object.keys(d.hourly).filter(k=>k!=='time'):[];
 console.log('ARCHIVE',label,r.s,d?.error?d.reason?.slice(0,120):keys.map(k=>k+'='+nn(d,k)).join(' ').slice(0,900));
}
// 3. BOM Severe Storms Archive.
for(const u of ['https://www.bom.gov.au/australia/stormarchive/','https://www.bom.gov.au/australia/stormarchive/storm.php','https://www.bom.gov.au/australia/stormarchive/storm.php?stormType=hail']){
 const r=await get(u);console.log('STORMARCHIVE',u,r.s,r.x.length,(r.x.match(/<title>([^<]*)/)||[])[1]);
 if(r.s===200){writeFileSync(`${out}/`+u.replace(/[^a-z0-9]/gi,'_').slice(-50)+'.html',r.x);
  const links=[...new Set([...r.x.matchAll(/href="([^"]+)"/g)].map(m=>m[1]).filter(h=>/storm|csv|download|search|export/i.test(h)))].slice(0,40);console.log('  links',links.join(' | ').slice(0,1200));
  const forms=[...r.x.matchAll(/<form[^>]*>/g)].map(m=>m[0]).slice(0,5);console.log('  forms',forms.join(' ').slice(0,600));}
}
