// Radar nowcast prototype: cells, tracking, artefact protection (near-radar gap, rings, stationary clutter), no storage,
// and separation from the pre-event engines.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { processSequence, identifyCells, etaMinutes } from '../nowcast/radar-cells.js';
const W=200,H=200,R={x:100,y:100};
function frame(k,{storm=true,ring=true,clutter=true}={}){
 const dbz=new Float32Array(W*H).fill(0);
 const put=(x,y,v)=>{if(x>=0&&y>=0&&x<W&&y<H)dbz[y*W+x]=Math.max(dbz[y*W+x],v);};
 if(storm){const cx=40+k*3,cy=60+k*1;for(let y=-4;y<=4;y++)for(let x=-4;x<=4;x++)if(x*x+y*y<=16)put(cx+x,cy+y,52-Math.hypot(x,y));} // moves east ~3 px / 10 min
 if(ring)for(let a=0;a<360;a+=0.5){for(const r of [30,31]){put(Math.round(R.x+r*Math.cos(a*Math.PI/180)),Math.round(R.y+r*Math.sin(a*Math.PI/180)),45);}} // rainfall ring
 if(clutter)for(let y=150;y<154;y++)for(let x=150;x<154;x++)put(x,y,55); // stationary hill clutter
 for(let y=97;y<=103;y++)for(let x=97;x<=103;x++)dbz[y*W+x]=NaN; // near-radar gap
 return {time_utc:new Date(Date.parse('2026-12-09T06:30:00Z')+k*600000).toISOString(),width:W,height:H,km_per_px:1,radar:R,dbz};
}
test('cells: moving storm tracked; ring and stationary clutter rejected; near-radar gap is no data',()=>{
 const seq=processSequence([0,1,2,3,4,5].map(k=>frame(k)));
 const last=seq.frames.at(-1);
 assert.equal(last.cells.length,1,'only the storm remains');
 const c=last.cells[0];assert.ok(c.motion);assert.ok(c.motion.speed_kmh>=15&&c.motion.speed_kmh<=22,'about 19 km/h');assert.ok(c.motion.toward_deg>90&&c.motion.toward_deg<130,'toward ESE');
 assert.ok(last.artefacts.some(a=>a.artefact==='ring'),'ring reported as an artefact, not dropped silently');
 assert.ok(seq.stationary_mask_pixels>=16);assert.ok(last.artefacts.some(a=>a.artefact==='stationary'),'stationary clutter reported');
 assert.ok(last.no_data_km2>0);assert.match(identifyCells(frame(0)).note,/no data, not no rain/);
 const eta=etaMinutes(c,{x:c.x+10,y:c.y+3},{radius_km:3});assert.ok(eta>=20&&eta<=35,'about half an hour: '+eta);assert.equal(etaMinutes(c,{x:c.x-30,y:c.y},{radius_km:3}),null,'upwind target never reached');
});
test('nowcast is separate: no engine imports it, and it stores nothing',()=>{
 const src=readFileSync(new URL('../nowcast/radar-cells.js',import.meta.url),'utf8');
 assert.doesNotMatch(src,/prepare\(|INSERT|fetch\(|R2|KV/,'no database, network or storage');
 for(const f of ['engine.js','severe.js','candidate/engine.js','candidate/v2/engine.js','candidate/job.js','index.js'])
  assert.doesNotMatch(readFileSync(new URL('../'+f,import.meta.url),'utf8'),/radar-cells/,f+' must not import the radar nowcast');
});
