import { writeFileSync, mkdirSync } from 'node:fs';
const out='capdump/phase8';mkdirSync(out,{recursive:true});
const UA={'user-agent':'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36'};
for(const t of ['hail','wind','rain','tornado']){
 const q=new URLSearchParams({stormType:t,action:'form',search_area:'QLD',s_day:'1',s_month:'Oct',s_year:'2024',e_day:'31',e_month:'Mar',e_year:'2026',output_type:'csv',sort_by:'0',sort_by_dir:'asc',submit:'Generate report'});
 for(let a=0;a<=20;a++)q.append('attributes[]',String(a));
 const r=await fetch('https://www.bom.gov.au/australia/stormarchive/storm.php?'+q,{headers:UA});const x=await r.text();
 console.log('CSV',t,r.status,r.headers.get('content-type'),x.length);
 console.log(x.split('\n').slice(0,4).map(l=>'  > '+l.slice(0,400)).join('\n'));
 writeFileSync(`${out}/storm_${t}.csv`,x);
}
// Historical forecast availability per model (start dates).
const F='temperature_2m,cape,temperature_500hPa,geopotential_height_500hPa,wind_speed_500hPa';
for(const m of ['ecmwf_ifs025','ncep_gfs_seamless','dwd_icon_global','ukmo_global_deterministic_10km'])for(const d of ['2024-10-15','2025-01-15','2025-11-15','2026-02-15']){
 const r=await fetch(`https://historical-forecast-api.open-meteo.com/v1/forecast?latitude=-27.56&longitude=151.95&hourly=${F}&models=${m}&start_date=${d}&end_date=${d}`);const j=await r.json();
 console.log('HIST',m,d,r.status,j.error?j.reason.slice(0,80):F.split(',').map(k=>k+'='+(j.hourly?.[k]||[]).filter(v=>v!==null).length).join(' '));
}
