// Phase 8 backtest data: airport METARs (Iowa Environmental Mesonet) and archived model forecasts
// (Open-Meteo historical-forecast API) for the Toowoomba sampling points. Runs in GitHub Actions only.
// Downloads are cached in data/backtest (actions/cache) and requests are spaced to respect both services.
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { SAMPLING, FIELDS } from '../../severe.js';
import { AREA_AIRPORTS } from './core.mjs';
export const DIR='data/backtest';
export const SEASONS=[['2024-10-01','2025-03-31'],['2025-10-01','2026-03-31']];
export const MODELS=['ecmwf_ifs025','ncep_gfs_seamless','dwd_icon_global','ukmo_global_deterministic_10km'];
mkdirSync(DIR,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function getText(url,{tries=6,label}={}){
 for(let i=0;i<tries;i++){
  try{const r=await fetch(url,{signal:AbortSignal.timeout(180000)});
   if(r.status===429||r.status>=500){const wait=30000*(i+1);console.log('  ',label,r.status,'retry in',wait/1000,'s');await sleep(wait);continue;}
   const t=await r.text();if(!r.ok)throw new Error(r.status+' '+t.slice(0,120));return t;
  }catch(e){if(i===tries-1)throw e;console.log('  ',label,'error',String(e).slice(0,100));await sleep(15000*(i+1));}
 }
 throw new Error('gave up: '+label);
}
export function months(){
 const out=[];
 for(const [a,b] of SEASONS){let d=new Date(a+'T00:00:00Z');const end=new Date(b+'T00:00:00Z');
  while(d<=end){out.push(d.toISOString().slice(0,7));d=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,1));}}
 return out;
}
if(import.meta.url===`file://${process.argv[1]}`){
 // 1. METARs, one airport at a time.
 for(const id of Object.keys(AREA_AIRPORTS)){
  const f=`${DIR}/metar_${id}.csv`;if(existsSync(f)){console.log('cached',f);continue;}
  const [s,e]=[SEASONS[0][0],SEASONS[SEASONS.length-1][1]];
  const u=`https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?station=${id}&data=metar&year1=${s.slice(0,4)}&month1=${+s.slice(5,7)}&day1=1&year2=${e.slice(0,4)}&month2=${+e.slice(5,7)}&day2=${+e.slice(8,10)}&tz=Etc/UTC&format=onlycomma&latlon=yes&missing=empty&trace=empty&direct=no&report_type=3&report_type=4`;
  const t=await getText(u,{label:id});
  writeFileSync(f,t);console.log('METAR',id,t.trim().split('\n').length-1,'rows');
  await sleep(20000);
 }
 // 2. Archived model forecasts, per model per month, for the six sampling points.
 const pts=SAMPLING.toowoomba.points;
 for(const m of MODELS)for(const ym of months()){
  const f=`${DIR}/model_${m}_${ym}.json`;if(existsSync(f)){continue;}
  const start=ym+'-01',next=new Date(Date.UTC(+ym.slice(0,4),+ym.slice(5,7),1)).toISOString().slice(0,10);
  const q=new URLSearchParams({latitude:pts.map(p=>p.latitude).join(','),longitude:pts.map(p=>p.longitude).join(','),hourly:FIELDS.join(','),
   models:m,start_date:start,end_date:next,timezone:'Australia/Brisbane',wind_speed_unit:'kmh'});
  const t=await getText('https://historical-forecast-api.open-meteo.com/v1/forecast?'+q,{label:m+' '+ym});
  const j=JSON.parse(t);
  if(j.error)throw new Error(m+' '+ym+': '+j.reason);
  // Keep the file small: drop unit metadata.
  writeFileSync(f,JSON.stringify((Array.isArray(j)?j:[j]).map(l=>({latitude:l.latitude,longitude:l.longitude,elevation:l.elevation,hourly:l.hourly}))));
  console.log('MODEL',m,ym,'ok');
  await sleep(3000);
 }
}
