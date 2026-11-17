// Synthetic controlled world for Stage 3 tests and the staging seed: truth, station readings (with the BOM
// 9 am rain counter), engine snapshots built like the engine (median of the models), BOM forecasts and
// storm outcomes. Deterministic.
import { scoreDay, storageRow, MODELS } from '../engine-score.js';
import { parseRecord } from '../engine-skill.js';
export const H=3600000,D=24*H;
export const ds=day=>Date.parse(day+'T00:00:00+10:00');
export const iso=ms=>new Date(ms).toISOString();
export const aest=ms=>new Date(ms+10*H).toISOString().slice(0,10);
export const addDays=(day,n)=>aest(ds(day)+12*H+n*D);
const median=v=>{const s=[...v].sort((a,b)=>a-b),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2;};
function lcg(seed){let x=seed>>>0;return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};}

// ---------- A synthetic world: truth, observations, model forecasts, BOM forecasts ----------
export const truthT=(t,dayShift=0)=>{const h=(new Date(t+10*H).getUTCHours()+new Date(t+10*H).getUTCMinutes()/60);return 20+dayShift+6*Math.sin(2*Math.PI*(h-9)/24);};
export const dayShift=day=>((Number(day.slice(8,10))*7)%5)-2;           // varies by day, -2..+2 °C
export const rainDay=day=>Number(day.slice(8,10))%3===0;                // every third day 6 mm (14:00–16:00 AEST)
const rainHour=t=>{const d=aest(t),h=new Date(t+10*H).getUTCHours();return rainDay(d)&&(h===15||h===16)?3:0;}; // hour ending 15:00, 16:00
export function observations(fromDay,toDay,{skip=()=>false,edit=r=>r}={}){
 const rows=[];
 for(let t=ds(fromDay)-3*H;t<=ds(toDay)+D+H;t+=30*60000){
  if(skip(t))continue;
  // Counter since 09:00: the reading at 09:00 still holds the closing day's total.
  const nine=(()=>{const d=aest(t-9*H-1);return ds(d)+9*H;})();
  let c=0;for(let u=nine+H;u<=t;u+=H)c+=rainHour(u);
  rows.push(edit({time_utc:iso(t),temperature_c:Math.round(truthT(t,dayShift(aest(t)))*10)/10,gust_kmh:30+(new Date(t+10*H).getUTCHours()===15?20:0),
   rain_since_9am_mm:c,flags:'[]'}));
 }
 return rows;
}
const BIAS={ecmwf_ifs025:0.3,ncep_gfs_seamless:-1.5,dwd_icon_global:1.0,ukmo_global_deterministic_10km:-0.2};
const GRID={latitude:-27.55,longitude:151.97};
export function makeRun(area,slot,{bias=BIAS,noise=0.4,seed=1,models=null,status='ok',rainBias=0,gustBias={}}={}){
 const issueMs=Date.parse(slot+':00+10:00')+42000;
 const rand=lcg(seed+issueMs/1000);
 const info=MODELS.map(m=>({model:m,status:'ok',used:true,run_init_utc:iso(issueMs-8*H),run_available_utc:iso(issueMs-2*H),grid:GRID,...(models?.[m]||{})}));
 const used=info.filter(x=>x.used).map(x=>x.model);
 const hours=[];
 for(let k=1;k<=48;k++){
  const t=Math.floor(issueMs/H)*H+k*H;if(t<=issueMs)continue;
  const per={};
  for(const m of MODELS){
   if(!used.includes(m))continue;
   const temp=Math.round((truthT(t,dayShift(aest(t)))+(bias[m]??0)+(rand()-0.5)*2*noise)*10)/10;
   per[m]=[temp,60,12,15,35+(gustBias[m]??0),50,Math.max(0,rainHour(t)+rainBias),90];
  }
  const vals=i=>used.map(m=>per[m][i]);
  hours.push({valid_utc:iso(t),lead_h:Math.round((t-issueMs)/H*10)/10,temp:Math.round(median(vals(0))*10)/10,gust:median(vals(4)),rain:median(vals(6)),per_model:per});
 }
 const days=[...new Set(hours.map(h=>aest(Date.parse(h.valid_utc)-1)))].map(d=>({date_aest:d,thunder:{development:rainDay(d)?2:0,organised:0,hail:0,wind:0,rain:rainDay(d)?2:0}}));
 const blocks=days.filter(d=>d.thunder.development>=2).map(d=>({block_start_aest:d.date_aest+'T12:00',levels:{development:2}}));
 return {run_id:area+'|'+slot,issue_slot_aest:slot,issue_utc:iso(issueMs),status,models:info,days,thunder:{blocks},hours};
}
export const bomFor=(area,day,issueLocal='T16:20:00+10:00',{shift=0}={})=>{
 const ms=Date.parse(addDays(day,-1)+issueLocal);
 const tmax=Math.round(26+dayShift(day)+shift),tmin=Math.round(14+dayShift(day));
 return {area,day_aest:day,bom_issue_utc:iso(ms),captured_utc:iso(ms+90*60000),day_index:1,max_c:tmax,min_c:tmin,chance_of_rain_percent:rainDay(day)?70:10,
  rain_min_mm:rainDay(day)?2:0,rain_max_mm:rainDay(day)?8:1,rain_range_text:rainDay(day)?'2 to 8 mm':'0 to 1 mm',precis:'x',storm_mentioned:rainDay(day)?1:0};
};
export function runsFor(area,day,opts={}){
 const ev=area==='toowoomba'?'18:00':'18:30',mo=area==='toowoomba'?'06:00':'06:30';
 return [makeRun(area,addDays(day,-2)+'T'+ev,opts),makeRun(area,addDays(day,-1)+'T'+mo,opts),makeRun(area,addDays(day,-1)+'T'+ev,opts),makeRun(area,day+'T'+mo,opts)];
}
export const hazardFor=day=>({outcomes:{development:{observed:rainDay(day)},organised:{observed:false},hail:{observed:null},wind:{observed:false},rain:{observed:false}},first_signature_utc:rainDay(day)?iso(ds(day)+14.5*H):null});
export const FINAL=day=>ds(day)+D+61*H;
export function simulate(area,first,n,opts={}){
 const recs=[];
 for(let i=0;i<n;i++){
  const day=addDays(first,i);
  const r=scoreDay({area,day,runs:runsFor(area,day,opts),bomRows:opts.noBom?[]:[bomFor(area,day)],obsRows:observations(day,day),hazard:area==='toowoomba'?hazardFor(day):null,
   station:{id:area==='toowoomba'?'toowoomba':'nambour'},nowMs:FINAL(day)});
  recs.push(...r.records.map(x=>parseRecord(storageRow(x,FINAL(day)))));
 }
 return recs;
}
