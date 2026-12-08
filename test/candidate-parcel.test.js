// Candidate parcel calculation vs MetPy 1.7 reference values (tools/validate-parcel.py).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parcels, buildProfile, precipitableWater } from '../candidate/parcel.js';
const REF=JSON.parse(readFileSync(new URL('./fixtures/candidate/metpy-reference.json',import.meta.url)));
const close=(a,b,rel,abs)=>Math.abs(a-b)<=Math.max(abs,rel*Math.abs(b));

test('algorithm: same environment as MetPy (both with virtual correction) agrees within 4 % or 25 J/kg',()=>{
 const rows=[];
 for(const c of REF.cases){
  const r=parcels(c.hourly,0,c.elevation_m);
  assert.ok(r.ok,c.name);
  assert.ok(Math.abs(r.p_sfc_hpa-c.p_sfc_hpa_js_method)<0.2,c.name+' surface pressure');
  for(const [k,[cape,cin]] of Object.entries(c.same_grid)){
   const mine=r.parcels[k];assert.ok(mine,c.name+' parcel '+k+' missing');
   rows.push([c.name,k,mine.cape_jkg,cape,mine.cin_jkg,cin]);
   assert.ok(close(mine.cape_jkg,cape,0.04,25),`${c.name} ${k}: CAPE ${mine.cape_jkg} vs MetPy ${cape}`);
   assert.ok(close(mine.cin_jkg,cin,0.10,15),`${c.name} ${k}: CIN ${mine.cin_jkg} vs MetPy ${cin}`);
  }
 }
 assert.ok(rows.length>=15);
});

test('terrain: levels at or below the ground are dropped, never used',()=>{
 const c=REF.cases.find(x=>x.name==='wk82_1600m_850_below_ground');
 const p=buildProfile(c.hourly,0,c.elevation_m);
 assert.ok(p.ok);assert.ok(!p.levels.some(l=>l.p===850));
 assert.match(p.notes.join(' '),/below ground, not used: 850/);
 assert.ok(p.p_sfc_hpa<850);
 const r=parcels(c.hourly,0,c.elevation_m);assert.equal(r.parcels.e850,undefined);
});

test('sampling error vs the full-resolution profile is measured, not hidden',()=>{
 for(const c of REF.cases){
  const r=parcels(c.hourly,0,c.elevation_m,{virtual:false});
  const [dsb]=c.dense_to_300hpa.sb,[dmu]=c.dense_to_300hpa.mucape_complete;
  // Surface parcel: model-level sampling within 10 % (or 60 J/kg) of the dense profile for these soundings.
  assert.ok(close(r.parcels.sb.cape_jkg,dsb,0.10,60),c.name+' SB '+r.parcels.sb.cape_jkg+' vs dense '+dsb);
  // The approximate elevated value never exceeds the complete MUCAPE by more than sampling noise.
  assert.ok(r.mu_approx.cape_jkg<=dmu*1.08+60,c.name+' mu_approx above complete MUCAPE');
 }
 // Known limitation, asserted so it stays visible: with a nocturnal inversion the most unstable parcel lies
 // between 850 and 700 hPa, and the approximate value captures only part of the complete MUCAPE.
 const n=REF.cases.find(x=>x.name==='wk82_nocturnal_inversion_690m');
 const r=parcels(n.hourly,0,n.elevation_m,{virtual:false});
 assert.equal(r.parcels.sb.cape_jkg,0);
 assert.ok(r.mu_approx.cape_jkg>0,'elevated instability is detected even though surface CAPE is zero');
 assert.ok(r.mu_approx.cape_jkg<0.5*n.dense_to_300hpa.mucape_complete[0],'and is a substantial underestimate (documented)');
});

test('virtual-temperature correction raises CAPE modestly; labels say what each value is',()=>{
 const c=REF.cases.find(x=>x.name==='wk82_toowoomba_690m');
 const nv=parcels(c.hourly,0,c.elevation_m,{virtual:false}),v=parcels(c.hourly,0,c.elevation_m);
 assert.ok(v.parcels.sb.cape_jkg>nv.parcels.sb.cape_jkg&&v.parcels.sb.cape_jkg<nv.parcels.sb.cape_jkg*1.25);
 assert.match(v.mu_approx.label,/not a complete MUCAPE/);
 assert.equal(v.integrated_to_hpa,300);
});

test('precipitable water from the profile (used only where the provider gives none)',()=>{
 const c=REF.cases.find(x=>x.name==='wk82_toowoomba_690m');
 const pw=precipitableWater(c.hourly,0,c.elevation_m);
 assert.ok(pw.mm>20&&pw.mm<45,String(pw.mm));assert.equal(pw.top_hpa,500);
 assert.equal(precipitableWater({temperature_2m:[20]},0,690),null);
});
