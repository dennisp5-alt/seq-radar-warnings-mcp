// Stage 4 addendum (engine version 3): inhibition, capping and initiation diagnostics. Experimental; shadow only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hourly, list, POINTS } from './candidate-world.js';
import { buildProfileV2, parcelsV2 } from '../candidate/v2/profile.js';
import { initiationHour, stableLayers, convectiveTemperature, entrainingCape } from '../candidate/v3/initiation.js';
import { candidateAssessmentV3, dayLevelsV3 } from '../candidate/v3/engine.js';
const phys=h=>{const prof=buildProfileV2(h,12,690),pc=parcelsV2(prof);const p={};Object.defineProperty(p,'profile_obj',{value:prof});Object.defineProperty(p,'parcels_full',{value:pc});return p;};
const none={rain_signal:false,boundary:false,ascent:false,upslope:false,outflow:false,moistening:false,cooling_aloft:false,cin_weakening:false};
// A capped profile: warm, dry layer at 850-700 hPa over a moist surface layer.
const capped=()=>{const h=hourly({t2:30,td2:20,provCape:3000});const n=h.time.length;h['temperature_850hPa']=Array(n).fill(30.5);h['dew_point_850hPa']=Array(n).fill(2);h['temperature_700hPa']=Array(n).fill(16);h['dew_point_700hPa']=Array(n).fill(-10);return h;};
test('high CAPE alone does not give a high initiation class; a strong cap without lift is inhibited or suppressed',()=>{
 const p=phys(capped());const r=initiationHour(p,none);
 assert.ok(r.inhibition>=2,'strong inhibition: '+JSON.stringify(r.releasable));
 assert.ok(r.cls<=1,'no lift: '+r.state);
 assert.ok(stableLayers(p.profile_obj).some(l=>l.inversion||l.lapse_c_per_km<=2),'the warm layer is found as a stable layer');
});
test('no universal CIN threshold: strong lift can overcome the same cap',()=>{
 const p=phys(capped());
 const lifted=initiationHour(p,{...none,rain_signal:true,boundary:true,ascent:true,cin_weakening:true});
 assert.ok(lifted.cls>=1&&lifted.state!=='convection suppressed','with lift: '+lifted.state);
});
test('convective temperature and an entraining plume are computed; dilution never increases CAPE',()=>{
 const p=phys(hourly({t2:28,td2:18}));const tc=convectiveTemperature(p.profile_obj);
 assert.ok(tc&&tc.tc_c>15&&tc.tc_c<45,'Tc '+JSON.stringify(tc));
 const e=entrainingCape(p.profile_obj,0);assert.ok(e.entraining_jkg<=e.undiluted_jkg);
});
test('engine v3: separate instability, initiation and conditional classes; expected hazards never exceed conditional',()=>{
 const f=[{model:'a',list:list({t2:31,td2:19,lapse:7.2,provCape:2600}),source_kind:'d'},{model:'b',list:list({}),source_kind:'d'}];
 const a=candidateAssessmentV3({fetched:f,points:POINTS,fromAest:'2026-12-07T00:00',toAest:'2026-12-07T24:00'});
 const d=dayLevelsV3(a.blocks,'2026-12-07',0);
 assert.ok('instability' in d&&'initiation' in d);
 assert.ok(d.development<=Math.max(d.initiation??0,0)||d.development===0);
 assert.match(a.inputs,/no BOM/);assert.equal(a.experimental,true);
});
test('MetPy: CIN on real soundings: surface parcel within 10 J/kg or 10 %; mixed layer (MetPy convention) within 25 J/kg or 15 %',async()=>{
 const { readFileSync } = await import('node:fs');
 const { mixedLayerMetpy } = await import('../candidate/v3/initiation.js');
 const ref=JSON.parse(readFileSync(new URL('./fixtures/candidate/metpy-v2-reference.json',import.meta.url)));
 for(const c of ref.cases){const prof=buildProfileV2(c.sampled_v2.hourly,0,c.elevation_m),pc=parcelsV2(prof),g=c.sampled_v2.metpy_on_grid;
  assert.ok(Math.abs(pc.parcels.sb.cin_jkg-g.sb[1])<=Math.max(10,0.1*Math.abs(g.sb[1])),`${c.name} SB CIN ${pc.parcels.sb.cin_jkg} vs ${g.sb[1]}`);
  const m=mixedLayerMetpy(prof);assert.ok(Math.abs(m.cin_jkg-g.ml[1])<=Math.max(25,0.15*Math.abs(g.ml[1])),`${c.name} ML CIN ${m.cin_jkg} vs ${g.ml[1]}`);}
});
