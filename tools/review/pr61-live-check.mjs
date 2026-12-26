// Pre-deployment review of PR #61 (local_evidence) against real providers, on a CI runner. Not part of the Worker.
// The equivalence of everything else is checked separately on mocked data (tools/review/pr61-equivalence.mjs), because
// live provider timeouts make two live runs differ. Here: what local_evidence actually contains for each area.
const areas=(process.argv[2]||'toowoomba,mooloolah,q:maleny,q:ipswich,brisbane').split(',');
const realFetch=globalThis.fetch;let calls=[];
globalThis.fetch=async(url,opts)=>{calls.push(new URL(String(url?.url||url)).hostname);return realFetch(url,opts);};
const pr=await import('../../severe.js');
const km=(a,b,c,d)=>{const r=Math.PI/180,x=Math.sin((c-a)*r/2)**2+Math.cos(a*r)*Math.cos(c*r)*Math.sin((d-b)*r/2)**2;return 2*6371*Math.asin(Math.sqrt(x));};
// Review runs allow slower provider replies than the app (20 s, no slow-skip), so a runner's latency does not hide models.
const fetchOpts={timeoutMs:20000,skipIfSlow:false,markSlowOnTimeout:false};
for(const area of areas){
 calls=[];const t=Date.now();
 const a=await pr.severeAssessment({area,useCache:false,fetchOpts});
 const ms=Date.now()-t;const le=a.local_evidence;const centre=a.geography?.[0];
 const t2=Date.now();for(let i=0;i<100;i++)pr.localEvidence([],null,centre);const leMs=(Date.now()-t2)/100;
 const row={area,status:a.status,centre:centre&&{name:centre.name,lat:centre.latitude,lon:centre.longitude},period:a.timing?.most_important_period?.label||null,
  common_valid_aest:le?.common_valid_aest??null,models_with_output:le?.models_with_output??0,models_ok:(a.models||[]).filter(m=>m.status==='ok').map(m=>m.model),
  models_failed:(a.models||[]).filter(m=>m.status!=='ok').map(m=>m.model+': '+m.reason),
  ms_total:ms,upstream_calls:calls.length,upstream_by_host:calls.reduce((o,h)=>(o[h]=(o[h]||0)+1,o),{}),bytes_local_evidence:JSON.stringify(le||{}).length,bytes_total:JSON.stringify(a).length,
  evidence_points:(a.evidence||[]).map(e=>e.model+' @ '+e.point+' '+(e.aligned?.valid_time_aest||'-')),
  local:(le?.models||[]).map(m=>({model:m.model,kind:m.source_kind,run:m.run_init_utc,valid:m.valid_time_aest,grid:m.grid,
   km_from_place:m.grid&&centre?Math.round(km(centre.latitude,centre.longitude,m.grid.latitude,m.grid.longitude)*10)/10:null,
   grid_is_centre_grid:!!(m.grid&&centre?.model_grids?.[m.model]&&m.grid.latitude===centre.model_grids[m.model].latitude&&m.grid.longitude===centre.model_grids[m.model].longitude),
   cape:m.aligned?.cape?.value??null,cin:m.aligned?.cin?.value??null,td:m.aligned?.dew_point?.value??null,pw:m.aligned?.precipitable_water?.value??null,
   deep_kmh:m.aligned?.bulk_shear_0_6km?.value??null,low_kmh:m.aligned?.low_level_shear?.value??null,fz:m.aligned?.freezing_level_agl?.value??null,lapse:m.aligned?.lapse_rate_700_500?.value??null,note:m.note}))};
 console.log('##AREA '+JSON.stringify(row));
 if(area==='toowoomba'||area==='mooloolah')console.log('##FROZEN_'+area.toUpperCase()+' '+JSON.stringify({checked_utc:a.checked_utc,timing:{most_important_period:a.timing?.most_important_period},geography:a.geography,official_warnings:a.official_warnings,local_evidence:le,evidence:a.evidence,thresholds:a.thresholds}));
}
