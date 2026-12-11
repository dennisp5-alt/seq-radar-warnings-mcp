// Retrospective profile download for one benchmark day (GitHub Actions only, never the Worker). Fetches the model
// runs that were current through the day, at the backtest's six Toowoomba points, with every Stage 4 field plus
// boundary-layer height and 700/500 hPa vertical velocity. These are the archived single runs as issued; they are
// stored apart from any forecast input (data/retro/<day>/) and never change a stored forecast.
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { HOURLY } from '../backtest-candidate/fetch.mjs';
import { V2_EXTRA_FIELDS } from '../../candidate/v2/engine.js';
const plan=JSON.parse(readFileSync(new URL('../backtest-candidate/plan.json',import.meta.url)));
const DAY=process.env.RETRO_DAY||'2026-12-10';
const RUNS=(process.env.RETRO_RUNS||'2026-12-08T12:00,2026-12-08T18:00,2026-12-09T06:00,2026-12-09T12:00,2026-12-09T18:00,2026-12-10T00:00,2026-12-10T06:00').split(',');
const VARS=[...new Set([...HOURLY,...V2_EXTRA_FIELDS,'boundary_layer_height','vertical_velocity_500hPa','vertical_velocity_850hPa'])];
const OUT=`data/retro/${DAY}`;mkdirSync(OUT,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let httpFetch=globalThis.fetch,dispatcher;
try{const u=await import('undici');httpFetch=u.fetch;dispatcher=new u.Agent({connect:{timeout:120000},headersTimeout:300000,bodyTimeout:300000});}catch{}
const log=[];let weighted=0;
async function get(id,run,pt,vars,hours){
 for(let attempt=1;attempt<=5;attempt++){
  const q=new URLSearchParams({latitude:String(pt.latitude),longitude:String(pt.longitude),hourly:vars.join(','),models:id,run,forecast_hours:String(hours),timezone:'Australia/Brisbane',wind_speed_unit:'kmh'});
  weighted+=Math.ceil(vars.length/10);
  const r=await httpFetch('https://single-runs-api.open-meteo.com/v1/forecast?'+q,{headers:{'user-agent':'seq-weather-retro (GitHub Actions)'},signal:AbortSignal.timeout(300000),...(dispatcher?{dispatcher}:{})}).catch(e=>({ok:false,status:0,text:async()=>String(e)}));
  const text=await r.text();log.push({id,run,point:pt.id,status:r.status,attempt});
  if(r.ok)return {json:JSON.parse(text)};
  if(r.status===400)return {refused:text.slice(0,300)};
  await sleep((r.status===429?90:20)*1000*attempt);
 }
 return {failed:true};
}
async function point(id,run,pt,hours){
 let v=[...VARS];const dropped=[];
 for(let k=0;k<20;k++){const res=await get(id,run,pt,v,hours);if(!res.refused)return {...res,dropped};
  const bad=v.find(x=>res.refused.includes(x));if(!bad)return {...res,dropped};dropped.push(bad);v=v.filter(x=>x!==bad);}
 return {refused:'too many refused variables',dropped};
}
for(const [model,ids] of Object.entries(plan.model_ids_single_runs)){
 for(const run of RUNS){
  const f=`${OUT}/${model}_${run.replace(/[:]/g,'')}.json`;if(existsSync(f))continue;
  const hours=Math.ceil((Date.parse(DAY+'T24:00:00+10:00')-Date.parse(run+':00Z'))/3600000)+1;
  let saved=false;
  for(const id of ids){
   const res=await Promise.all(plan.points.map((pt,k)=>sleep(k*1500).then(()=>point(id,run,pt,hours))));
   if(res.some(x=>x.refused||x.failed)){log.push({model,id,run,note:res.map(x=>x.refused||(x.failed?'failed':'ok')).join(' | ').slice(0,300)});continue;}
   // Keep only the benchmark day (AEST), to keep the committed files small.
   const list=res.map((x,k)=>{const h=x.json.hourly,idx=h.time.map((t,i)=>t.startsWith(DAY)?i:-1).filter(i=>i>=0);
    const hourly=Object.fromEntries(Object.entries(h).map(([key,arr])=>[key,idx.map(i=>arr[i])]));
    return {point:plan.points[k].id,latitude:x.json.latitude,longitude:x.json.longitude,elevation:x.json.elevation,dropped:x.dropped,hourly};});
   writeFileSync(f,JSON.stringify({model,id,run,day:DAY,source:'Open-Meteo Single Runs API (archived run as issued)',list}));saved=true;break;
  }
  if(!saved)writeFileSync(f,JSON.stringify({model,run,unavailable:true}));
 }
}
writeFileSync(`${OUT}/fetch-log.json`,JSON.stringify({at:new Date().toISOString(),weighted,vars:VARS.length,log},null,1));
console.log('weighted',weighted,'requests',log.length);
