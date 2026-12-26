// Pre-deployment review of PR #61 (local_evidence) against real providers. Not part of the Worker; run on a CI runner.
// For each area: run the PR version once (recording every upstream response), then the main version on the SAME
// recorded responses, and compare everything except local_evidence. Prints ##AREA / ##SUMMARY lines.
import assert from 'node:assert/strict';
const areas=(process.argv[2]||'toowoomba,mooloolah,q:maleny,q:ipswich,brisbane').split(',');
const realFetch=globalThis.fetch;
const tape=new Map();let mode='record',calls=0,misses=0;
globalThis.fetch=async(url,opts)=>{
 const u=String(url?.url||url);calls++;
 if(mode==='replay'&&tape.has(u)){const t=tape.get(u);return new Response(t.body,{status:t.status,headers:t.headers});}
 if(mode==='replay')misses++;
 const r=await realFetch(url,opts);const body=await r.arrayBuffer();
 tape.set(u,{body,status:r.status,headers:Object.fromEntries(r.headers)});
 return new Response(body,{status:r.status,headers:r.headers});
};
const pr=await import('../../severe.js');
const main=await import('../../main-src/severe.js');
const VOLATILE=/latency|fetched|from_cache|cache_status|retrieved|age_minutes|_ms$/;
const strip=o=>Array.isArray(o)?o.map(strip):o&&typeof o==='object'?Object.fromEntries(Object.entries(o).filter(([k])=>!VOLATILE.test(k)).map(([k,v])=>[k,strip(v)])):o;
const km=(a,b,c,d)=>{const r=Math.PI/180,x=Math.sin((c-a)*r/2)**2+Math.cos(a*r)*Math.cos(c*r)*Math.sin((d-b)*r/2)**2;return 2*6371*Math.asin(Math.sqrt(x));};
const summary=[];
for(const area of areas){
 const nowMs=Date.now();
 mode='record';tape.clear();calls=0;
 let t=Date.now();const a=await pr.severeAssessment({area,nowMs,useCache:false});const msPr=Date.now()-t;const callsPr=calls;
 mode='replay';calls=0;misses=0;
 t=Date.now();const b=await main.severeAssessment({area,nowMs,useCache:false});const msMain=Date.now()-t;const callsMain=calls;
 const le=a.local_evidence;
 const {local_evidence,...rest}=a;
 let unchanged=true,diff=null;
 try{assert.deepEqual(strip(rest),strip(b));}catch(e){unchanged=false;diff=String(e.message).slice(0,600);}
 const centre=a.geography?.[0];
 const models=(le?.models||[]).map(m=>({model:m.model,kind:m.source_kind,run:m.run_init_utc,valid:m.valid_time_aest,
  grid:m.grid,km_from_centre:m.grid&&centre?Math.round(km(centre.latitude,centre.longitude,m.grid.latitude,m.grid.longitude)*10)/10:null,
  grid_matches_geography:!!(m.grid&&centre?.model_grids?.[m.model]&&m.grid.latitude===centre.model_grids[m.model].latitude&&m.grid.longitude===centre.model_grids[m.model].longitude),
  cape:m.aligned?.cape?.value??null,cin:m.aligned?.cin?.value??null,dew:m.aligned?.dew_point?.value??null,pw:m.aligned?.precipitable_water?.value??null,
  deep_kmh:m.aligned?.bulk_shear_0_6km?.value??null,low_kmh:m.aligned?.low_level_shear?.value??null,fz:m.aligned?.freezing_level_agl?.value??null,
  lapse:m.aligned?.lapse_rate_700_500?.value??null,note:m.note}));
 const evidencePoints=(a.evidence||[]).map(e=>e.model+'@'+e.point+' '+(e.aligned?.valid_time_aest||'-'));
 const statuses=(a.models||[]).map(m=>m.model+':'+m.status);
 const sizeWith=JSON.stringify(a).length,sizeWithout=JSON.stringify(rest).length;
 const row={area,status:a.status,centre:centre?.name,period:a.timing?.most_important_period?.label||null,
  common_valid_aest:le?.common_valid_aest??null,models_with_output:le?.models_with_output??0,models_ok:(a.models||[]).filter(m=>m.status==='ok').length,
  evidence_unchanged_vs_main:unchanged,diff,upstream_calls_pr:callsPr,upstream_calls_main_replay:callsMain,replay_misses:misses,
  ms_pr:msPr,ms_main_replay:msMain,bytes_with:sizeWith,bytes_without:sizeWithout,evidence_points:evidencePoints,statuses,models};
 summary.push(row);
 console.log('##AREA '+JSON.stringify(row));
 if(area==='toowoomba')console.log('##FROZEN_TOOWOOMBA '+JSON.stringify({checked_utc:a.checked_utc,timing:a.timing?.most_important_period,geography:a.geography,official_warnings:a.official_warnings,local_evidence:le,evidence:a.evidence,thresholds:a.thresholds}));
}
console.log('##SUMMARY '+JSON.stringify(summary.map(r=>({area:r.area,unchanged:r.evidence_unchanged_vs_main,common:r.common_valid_aest,with_output:r.models_with_output+'/'+r.models_ok,calls:r.upstream_calls_pr+'/'+r.upstream_calls_main_replay,misses:r.replay_misses,extra_bytes:r.bytes_with-r.bytes_without,grids_ok:r.models.every(m=>!m.grid||m.grid_matches_geography)}))));
