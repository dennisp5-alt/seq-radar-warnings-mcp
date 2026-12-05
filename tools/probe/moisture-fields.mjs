// Read-only probe (owner request, 5 Dec 2026): are dew_point_600hPa and dew_point_500hPa supplied by each severe
// model, and does the full severe field list still succeed with them? Prints counts only.
import { FIELDS, MODELS, SAMPLING } from '../../severe-models.js';
const pts=SAMPLING.toowoomba.points;
for(const m of Object.keys(MODELS)){
 const u=new URL('https://api.open-meteo.com/v1/forecast');
 for(const [k,v] of Object.entries({latitude:pts.map(p=>p.latitude).join(','),longitude:pts.map(p=>p.longitude).join(','),timezone:'Australia/Brisbane',forecast_days:'3',models:m,hourly:FIELDS.join(','),wind_speed_unit:'kmh'}))u.searchParams.set(k,v);
 const r=await fetch(u);const t=await r.text();let j=null;try{j=JSON.parse(t);}catch{}
 if(!r.ok||j?.error){console.log(m,'HTTP',r.status,(j?.reason||t).slice(0,160));continue;}
 const list=Array.isArray(j)?j:[j];
 const c=k=>list.reduce((a,l)=>a+(l.hourly?.[k]||[]).filter(v=>v!==null).length,0)+'/'+list.reduce((a,l)=>a+(l.hourly?.[k]||[]).length,0);
 console.log(m,'HTTP',r.status,'fields',FIELDS.length,'td600',c('dew_point_600hPa'),'td500',c('dew_point_500hPa'),'td700',c('dew_point_700hPa'),'bytes',t.length);
 await new Promise(r=>setTimeout(r,1500));
}
