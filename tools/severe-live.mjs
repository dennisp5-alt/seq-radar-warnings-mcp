// Live smoke run against the real providers (used by CI; not part of the Worker).
import { severeAssessment } from '../severe.js';
import { forecastGlance } from '../glance.js';
const area=process.argv[2]||'toowoomba';
const t0=Date.now();
const r=await severeAssessment({area,useCache:false});
const ms=Date.now()-t0;
const out={area,ms,status:r.status,phase:r.phase,window:r.window_aest,simple:r.simple,
 assessments:Object.fromEntries(Object.entries(r.assessments||{}).map(([k,a])=>[k,{label:a.label,place:a.selected_place,by_model:a.by_model}])),
 period:r.timing?.most_important_period,confidence:r.confidence,
 blocks:(r.timing?.blocks||[]).map(b=>b.label+' '+JSON.stringify(b.levels)),
 geography:(r.geography||[]).map(g=>g.name+' '+JSON.stringify(g.levels)),
 models:(r.models||[]).map(m=>({model:m.model,status:m.status,kind:m.source_kind,run:m.run,latency_ms:m.latency_ms,shear:m.shear_basis,reason:m.reason,
  unavailable:Object.entries(m.field_coverage||{}).filter(([,v])=>v!=='complete').map(([k,v])=>k+':'+v)})),
 evidence:r.evidence,official:r.official_warnings?.text,obs:r.observations?.stations,radar:r.radar?.status,bom:r.bom_forecast,baseline:r.baseline};
console.log('##LIVE '+JSON.stringify(out));
// Vertical-velocity sign check: correlation with model rain at the centre (positive = upward motion).
for(const m of ['ecmwf_ifs025','ncep_gfs_seamless']){
 const u='https://api.open-meteo.com/v1/forecast?latitude=-27.56,-27.18,-28.22,-27.56&longitude=151.95,151.26,152.03,152.28&forecast_days=7&models='+m+'&hourly=precipitation,vertical_velocity_700hPa,vertical_velocity_500hPa';
 const d=await (await fetch(u)).json();
 const xs=[],ys=[];
 for(const p of d)for(let i=0;i<p.hourly.time.length;i++){const a=p.hourly.vertical_velocity_700hPa[i],b=p.hourly.precipitation[i];if(a!=null&&b!=null){xs.push(a);ys.push(b);}}
 const mean=v=>v.reduce((s,x)=>s+x,0)/v.length,mx=mean(xs),my=mean(ys);
 const cov=xs.reduce((s,x,i)=>s+(x-mx)*(ys[i]-my),0),sx=Math.sqrt(xs.reduce((s,x)=>s+(x-mx)**2,0)),sy=Math.sqrt(ys.reduce((s,y)=>s+(y-my)**2,0));
 const wet=xs.filter((x,i)=>ys[i]>=1);
 console.log('##VV '+m+' n='+xs.length+' corr='+(cov/(sx*sy)).toFixed(2)+' mean_vv_when_rain>=1mm='+(wet.length?mean(wet).toFixed(3):'none')+' mean_vv_all='+mx.toFixed(3)+' cin_sample=');
}

const g=await forecastGlance({area,useCache:false});
console.log('##GLANCE '+JSON.stringify(g));
