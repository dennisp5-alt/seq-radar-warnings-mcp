// Stage 4 candidate (engine version 2): profiles, hail and rain rules, confidence, and the frozen Stage 3 baseline.
import test from 'node:test';
import assert from 'node:assert/strict';
import { list, POINTS, hourly } from './candidate-world.js';
import { buildProfileV2, parcelsV2, precipitableWaterV2 } from '../candidate/v2/profile.js';
import { hailV2, hazardsV2, candidateAssessmentV2, dayLevelsV2, weightedLevels, V2_EXTRA_FIELDS, KEYS } from '../candidate/v2/engine.js';
import { candidateAssessment } from '../candidate/engine.js';
import { keepFields, V1_FIELDS } from '../candidate/job.js';

const span={fromAest:'2026-12-07T00:00',toAest:'2026-12-07T24:00'};
const withLow=(o={},ps=930)=>{const h=hourly(o);const n=h.time.length;
 h.surface_pressure=Array(n).fill(ps);
 for(const [p,t,z] of [[1000,30,110],[975,29,330],[950,27,560],[925,25,780],[900,23.5,1010]]){h['temperature_'+p+'hPa']=Array(n).fill(t);h['dew_point_'+p+'hPa']=Array(n).fill(t-6);h['geopotential_height_'+p+'hPa']=Array(n).fill(z);}
 for(const [p,t,z] of [[250,-41,10950],[200,-52,12400],[150,-63,14200],[100,-75,16600]]){h['temperature_'+p+'hPa']=Array(n).fill(t);h['geopotential_height_'+p+'hPa']=Array(n).fill(z);}
 return h;};

test('profile: model surface pressure used; levels at or below the ground excluded; near-surface level dropped',()=>{
 const p=buildProfileV2(withLow(),12,690);
 assert.equal(p.p_sfc_method,'model');assert.equal(p.p_sfc_hpa,930);
 assert.deepEqual(p.below_ground.sort(),[1000,950,975].sort().concat().sort());
 assert.deepEqual(p.dropped_near_surface,[925]);
 assert.ok(!p.levels.slice(1).some(l=>l.p>=925));assert.equal(p.top_hpa,100);
 const q=buildProfileV2(hourly(),12,690);assert.equal(q.p_sfc_method,'hypsometric');assert.equal(q.top_hpa,300);
});
test('CAPE to the equilibrium level: truncated only when still buoyant at the highest level',()=>{
 const short=parcelsV2(buildProfileV2(hourly({t2:31,td2:21,provCape:3000}),12,690));
 assert.equal(short.parcels.sb.truncated,true,'300 hPa top while buoyant: reported truncated');
 const full=parcelsV2(buildProfileV2(withLow({t2:31,td2:21}),12,690));
 assert.equal(full.parcels.sb.truncated,false);assert.ok(full.parcels.sb.el_hpa>100);
 assert.ok(full.parcels.sb.cape_jkg>short.parcels.sb.cape_jkg,'more of the column integrated');
 assert.ok(full.parcels.ml&&full.parcels.mu,'mixed-layer and most-unstable parcels');
});
test('precipitable water: column top and completeness stated; common 300 hPa value',()=>{
 const pw=precipitableWaterV2(buildProfileV2(withLow(),12,690));
 assert.equal(pw.top_hpa,500);assert.equal(pw.complete_column,false,'humidity only to 500 hPa: stated as incomplete');assert.equal(pw.to_300_mm,null);
 const h=withLow();for(const p of [400,300])h['dew_point_'+p+'hPa']=h['temperature_'+p+'hPa'].map(t=>t-10);
 const full=precipitableWaterV2(buildProfileV2(h,12,690));assert.equal(full.top_hpa,300);assert.equal(full.complete_column,true);assert.ok(full.mm>pw.mm);
});
const ing=o=>({instability:2,lapse:1,hgz:2,deep:true,melt:'favourable',hail_shear:1,shear:1,...o});
test('hail: growth-zone buoyancy alone is never sufficient; no lapse-rate veto; pulse hail in weak shear',()=>{
 assert.equal(hailV2(ing({lapse:0,deep:false,instability:1,hgz:3}),1).hail,0,'growth zone alone');
 assert.ok(hailV2(ing({lapse:0}),2).hail>=1,'steep lapse rate not required');
 const pulse=hailV2(ing({hail_shear:0,shear:0,hgz:3,lapse:2,instability:3}),3);
 assert.ok(pulse.hail>=2,'ordinary hail kept in weak shear');assert.equal(pulse.severe_hail,1,'pulse severe hail at most class 1');
 assert.equal(hailV2(ing({hail_shear:0,shear:0}),2).severe_hail,0,'weak shear, ordinary growth: no severe hail');
 assert.equal(hailV2(ing({melt:'limiting'}),3).severe_hail,0);assert.ok(hailV2(ing({melt:'limiting'}),3).hail<=1);
 const s=hailV2(ing({hail_shear:3,hgz:3,instability:3,lapse:2}),3);assert.equal(s.severe_hail,3);
});
test('rain: moisture alone gives at most 1; higher needs initiation and duration',()=>{
 const base={instability:2,lift:true,capped:false,dry:false,shear:1,mid_wind:1,dry_subcloud:false,pw:3,hgz:1,lapse:1,deep:true,melt:'neutral',hail_shear:1};
 const ctx={rain_signal:false,backbuilding:true,slow_cells:true,repeated:true,mfc_strong:true,deep_warm_cloud:true};
 assert.equal(hazardsV2(base,{rainCtx:ctx}).rain,1,'no modelled initiation');
 assert.equal(hazardsV2(base,{rainCtx:{...ctx,rain_signal:true,backbuilding:false,slow_cells:false,repeated:false}}).rain,1,'no duration');
 assert.equal(hazardsV2({...base,instability:3},{rainCtx:{...ctx,rain_signal:true}}).rain,3);
});
test('assessment: severe hail key, one-model signal visible with low confidence, weighted alternative',()=>{
 const f=[{model:'a',list:list({t2:31,td2:20,lapse:7.6,provCape:2600,windMid:[70,280]}),source_kind:'d'},{model:'b',list:list({}),source_kind:'d'},{model:'c',list:list({}),source_kind:'d'}];
 const a=candidateAssessmentV2({fetched:f,points:POINTS,...span});
 const d=dayLevelsV2(a.blocks,'2026-12-07',0),top=dayLevelsV2(a.blocks_top,'2026-12-07',0);
 assert.deepEqual(Object.keys(d),KEYS);
 for(const k of KEYS)assert.ok((top[k]??-1)>=(d[k]??-1),'top-model class never below consensus');
 const lowConf=Object.values(a.coverage).filter(c=>/one-model/.test(c.confidence));assert.ok(lowConf.length>0);
 const w=weightedLevels(d,top);for(const k of KEYS)assert.ok((w[k]??-1)>=(d[k]??-1));
 assert.match(a.inputs,/no BOM/);
});
test('Stage 3 baseline is unchanged by the larger Stage 4 download',()=>{
 const big=POINTS.map(()=>({elevation:690,latitude:0,longitude:0,hourly:withLow({t2:30,td2:19})}));
 const plain=POINTS.map(()=>({elevation:690,latitude:0,longitude:0,hourly:keepFields([{hourly:withLow({t2:30,td2:19})}],V1_FIELDS)[0].hourly}));
 const a=candidateAssessment({fetched:[{model:'a',list:keepFields(big,V1_FIELDS),fields:V1_FIELDS}],points:POINTS,...span});
 const b=candidateAssessment({fetched:[{model:'a',list:plain,fields:V1_FIELDS}],points:POINTS,...span});
 assert.deepEqual(a.blocks,b.blocks);
 assert.ok(V2_EXTRA_FIELDS.includes('surface_pressure')&&!V1_FIELDS.includes('surface_pressure'));
});
test('MetPy: v2 agrees with MetPy on the identical grid (algorithm) within 5% or 30 J/kg on real soundings',async()=>{
 const { compare } = await import('../tools/validate-parcel-v2.mjs');
 for(const r of compare())for(const k of ['sb','ml','mu']){const j=r.js_v2[k],g=r.grid_v2[k][0];
  assert.ok(Math.abs(j-g)<=Math.max(30,0.05*g),`${r.name} ${k}: JS ${j} vs MetPy ${g}`);}
});
