// Retrospective investigation of one benchmark day from the archived single runs in data/retro/<day>/ (as issued).
// Separate from every forecast input and archive: reads the downloaded runs, writes docs/RETRO_<day>.md and
// data/retro/<day>/analysis.json. Optional OBS_JSON: measured surface temperature and dew point, used ONLY for an
// observation-adjusted parcel diagnostic, reported apart from the model-only results.
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { hourPhysicsV2 } from '../../candidate/v2/engine.js';
import { initiationHour, stableLayers } from '../../candidate/v3/initiation.js';
import { buildProfileV2, parcelsV2 } from '../../candidate/v2/profile.js';
const DAY=process.env.RETRO_DAY||'2026-12-10',DIR=`data/retro/${DAY}`;
const HOURS=['12','13','14','15','16','17','18','19','20'];
const obs=process.env.OBS_JSON&&existsSync(process.env.OBS_JSON)?JSON.parse(readFileSync(process.env.OBS_JSON)):null;
const r1=x=>x==null?null:Math.round(x*10)/10;
const files=readdirSync(DIR).filter(f=>f.endsWith('.json')&&!['fetch-log.json','analysis.json'].includes(f)).sort();
const out=[];
for(const f of files){
 const j=JSON.parse(readFileSync(`${DIR}/${f}`));if(j.unavailable){out.push({model:j.model,run:j.run,unavailable:true});continue;}
 const runRec={model:j.model,run:j.run,points:[]};
 for(const loc of j.list){
  const h=loc.hourly,rows=[];
  for(const hh of HOURS){
   const i=h.time.findIndex(t=>t.slice(11,13)===hh);if(i<0)continue;
   const ph=hourPhysicsV2(h,i,loc.elevation);
   const ctx={rain_signal:(h.precipitation?.[i]??0)>=0.5,boundary:false,ascent:(h.vertical_velocity_700hPa?.[i]??0)>=0.1,
    upslope:(h.wind_direction_850hPa?.[i]??0)>=40&&(h.wind_direction_850hPa?.[i]??0)<=140&&(h.wind_speed_850hPa?.[i]??0)>=15,
    outflow:false,moistening:i>=3&&h.dew_point_2m[i]-h.dew_point_2m[i-3]>=1,cooling_aloft:i>=3&&h.temperature_500hPa[i-3]-h.temperature_500hPa[i]>=0.5,cin_weakening:false};
   const init=initiationHour(ph,ctx);
   const prof=ph.profile_obj,lv=k=>h[k]?.[i]??null;
   const lapse=(a,b)=>{const ta=lv('temperature_'+a+'hPa'),tb=lv('temperature_'+b+'hPa'),za=lv('geopotential_height_'+a+'hPa'),zb=lv('geopotential_height_'+b+'hPa');return ta==null||tb==null||za==null||zb==null?null:r1((ta-tb)/((zb-za)/1000));};
   const row={hour:hh,t2:lv('temperature_2m'),td2:lv('dew_point_2m'),precip:lv('precipitation'),cape_provider:lv('cape'),cin_provider:lv('convective_inhibition'),
    li:lv('lifted_index'),blh:lv('boundary_layer_height'),vv700:lv('vertical_velocity_700hPa'),w850:[lv('wind_direction_850hPa'),lv('wind_speed_850hPa')],
    lapse_850_700:lapse(850,700),lapse_700_500:lapse(700,500),p_sfc:prof?.ok?r1(prof.p_sfc_hpa):null,levels:prof?.ok?prof.levels.length-1:null,
    parcels:init.parcels,releasable:init.releasable,state:init.state,cls:init.cls,inhibition:init.inhibition,forcing:init.forcing,lift:init.lift,limits:init.limits,
    tc:init.convective_temperature,heat_gap:init.heat_gap_c,rh:init.moisture,entrainment:init.entrainment,above_lfc:init.above_lfc,stable_layers:init.stable_layers,elevated:init.elevated};
   // Observation-adjusted parcel (diagnostic only): measured 2 m temperature and dew point at this hour.
   const o=obs?.[DAY+'T'+hh];
   if(o&&loc.point===j.list[0].point){
    const h2={...h,temperature_2m:h.temperature_2m.map((v,k)=>k===i?o.t:v),dew_point_2m:h.dew_point_2m.map((v,k)=>k===i?o.td:v)};
    const p2=buildProfileV2(h2,i,loc.elevation),pc2=parcelsV2(p2);
    if(pc2.ok)row.obs_adjusted={t2:o.t,td2:o.td,source:o.source,sb:{cape:pc2.parcels.sb.cape_jkg,cin:pc2.parcels.sb.cin_jkg,lfc:pc2.parcels.sb.lfc_hpa},ml:pc2.parcels.ml?{cape:pc2.parcels.ml.cape_jkg,cin:pc2.parcels.ml.cin_jkg}:null};
   }
   rows.push(row);
  }
  runRec.points.push({point:loc.point,elevation:loc.elevation,dropped:loc.dropped,rows});
 }
 out.push(runRec);
}
writeFileSync(`${DIR}/analysis.json`,JSON.stringify(out,null,1));
// Short text summary for the report.
const L=[`# Retrospective profiles, ${DAY} (archived single runs as issued; diagnostic only)`,''];
for(const r of out){
 if(r.unavailable){L.push(`- ${r.model} ${r.run}: not available`);continue;}
 const c=r.points[0];L.push(`## ${r.model}, run ${r.run} UTC — centre point (${c.elevation} m)`,'','| AEST | T2/Td2 | rain | CAPE prov | SB CAPE/CIN | ML CAPE/CIN | MU CAPE/CIN (start) | LFC/EL | Tc (gap) | RH LCL–500 | entrain | stable layers | state |','|'+'---|'.repeat(13));
 for(const x of c.rows){const p=x.parcels||{};const f=q=>q?`${q.cape}/${q.cin}`:'–';
  L.push(`| ${x.hour}:00 | ${r1(x.t2)}/${r1(x.td2)} | ${x.precip??'–'} | ${x.cape_provider??'–'} | ${f(p.sb)} | ${f(p.ml)} | ${f(p.mu)} (${p.mu?.start??'–'}) | ${x.releasable?.lfc_hpa??'–'}/${x.releasable?.el_hpa??(x.releasable?.truncated?'top':'–')} | ${x.tc?.tc_c??'–'} (${x.heat_gap??'–'}) | ${x.rh?.rh_mean_lcl_500??'–'} % | ${x.entrainment?.ratio??'–'} | ${(x.stable_layers||[]).map(l=>`${l.base_hpa}–${l.top_hpa} ${l.lapse_c_per_km}`).join('; ')||'none'} | ${x.state} (${x.cls}) |`);}
 L.push('');
}
writeFileSync(`docs/RETRO_${DAY}.md`,L.join('\n')+'\n');
console.log('runs',out.length,'written');
