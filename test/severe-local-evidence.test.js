// Local model evidence: every model at the requested place, at one common valid hour; per-model maximum-support
// evidence stays as it was.
import test from 'node:test';
import assert from 'node:assert/strict';
import { localEvidence } from '../severe.js';

const row=(t,org,dev,cape)=>({time_aest:t,hazards:{organised:org,development:dev},cape_jkg:cape,
 cape:cape,temperature_c:25,dew_point_c:20});
const model=(id,points)=>({model:id,label:id.toUpperCase(),source_kind:'deterministic',run:{run_init_utc:'2026-12-25T12:00:00.000Z'},
 perPoint:points.map(rows=>({grid:{latitude:-27.5,longitude:151.9},elevation_m:600,rows}))});
const centre={id:'toowoomba',name:'Toowoomba',latitude:-27.56,longitude:151.95};

test('common hour: output from the most models at the place, ties to the strongest support',()=>{
 const a=model('ecmwf',[[row('2026-12-28T00:00',1,1,900),row('2026-12-28T02:00',1,2,1000)],[row('2026-12-28T00:00',2,2,2000)]]);
 const b=model('gfs',[[row('2026-12-28T00:00',0,1,500),row('2026-12-28T02:00',1,1,780)]]);
 const c=model('ukmo',[[row('2026-12-28T03:00',2,2,1500)]]);
 const le=localEvidence([a,b,c],{block_start_aest:'2026-12-28T00:00',label:'Mon overnight'},centre);
 assert.equal(le.point,'Toowoomba');
 assert.equal(le.common_valid_aest,'2026-12-28T02:00','two models at 00:00 and 02:00; 02:00 has more support');
 assert.equal(le.models_with_output,2);
 assert.deepEqual(le.models.map(m=>m.valid_time_aest),['2026-12-28T02:00','2026-12-28T02:00',null]);
 assert.match(le.models[2].note,/No output/);
 assert.equal(le.models[2].aligned,null,'never filled from another hour');
 assert.equal(le.models[0].grid.elevation_m,600);
 assert.match(le.note,/maximum-support/);
});

test('only the centre point is used, never another sampled point',()=>{
 const a=model('ecmwf',[[row('2026-12-28T01:00',0,0,100)],[row('2026-12-28T01:00',2,2,3000)]]);
 const le=localEvidence([a],null,centre);
 assert.equal(le.common_valid_aest,'2026-12-28T01:00');
 assert.equal(le.models[0].aligned!==null,true);
});

test('no rows: no common hour, nothing invented',()=>{
 const le=localEvidence([model('ecmwf',[[]])],null,centre);
 assert.equal(le.common_valid_aest,null); assert.equal(le.models_with_output,0); assert.equal(le.models[0].aligned,null);
});
