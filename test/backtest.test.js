// Phase 8 backtest core: METAR parsing, observed days (unknown vs no thunderstorm), timing and scores.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMetar, parseIemCsv, observedDay, blockError, contingencyAt, byClass, paired, engineDay } from '../tools/backtest/core.mjs';
import { hourlyFor } from './fixtures-16-17-nov.js';
import { FIELDS } from '../severe.js';

test('METAR: present weather only; remarks, recent weather and direction remarks ignored',()=>{
 assert.equal(parseMetar('YBWW','2024-10-08 03:58','YBWW 080358Z AUTO 30009KT 9999 TS FEW072 29/14 Q1014 RF00.0/000.0 TS').ts,true);
 const v=parseMetar('YBWW','2024-10-08 04:21','YBWW 080421Z AUTO 29017KT 9999 VCTS SCT067 26/16 Q1015 RETS VCTS-N/VCTS-NE');
 assert.equal(v.vcts,true);assert.equal(v.ts,false);
 const r=parseMetar('YBWW','2024-10-08 05:00','YBWW 080500Z AUTO 29017KT 9999 SCT067 26/16 Q1015 RETS VCTS-N/VCTS-NE');
 assert.equal(r.ts||r.vcts,false,'recent and remark thunder is not current thunder');
 assert.equal(parseMetar('YBWW','2024-10-08 04:14','YBWW 080414Z AUTO 30015G52KT 9999 +TSRA SCT072 27/15 Q1014').gust_kt,52);
 assert.equal(parseMetar('YBWW','2024-10-08 04:14','YBWW 080414Z AUTO 30015KT 9999 SCT072 27/15 Q1014').gust_kt,null);
 const rows=parseIemCsv('station,valid,lon,lat,metar\nYBWW,2024-10-08 03:58,151.79,-27.55,YBWW 080358Z AUTO 30009KT 9999 TS FEW072 29/14 Q1014');
 assert.equal(rows.length,1);assert.equal(rows[0].time_ms,Date.parse('2024-10-08T03:58:00Z'));
});
const half=(station,day,fn)=>Array.from({length:48},(_,k)=>({station,time_ms:Date.parse(day+'T00:00:00+10:00')+k*1800000,ts:false,vcts:false,gust_kt:null,...fn(k)}));
test('observed day: thunder at any airport; no thunderstorm only with two well-covered airports; else unknown',()=>{
 const quiet=[...half('YBWW','2025-01-10',()=>({})),...half('YBOK','2025-01-10',()=>({}))];
 assert.equal(observedDay(quiet,'2025-01-10').thunderstorm,false);
 assert.equal(observedDay(half('YBWW','2025-01-10',()=>({})),'2025-01-10').thunderstorm,null,'one airport: unknown');
 const storm=[...quiet,{station:'YDAY',time_ms:Date.parse('2025-01-10T15:20:00+10:00'),ts:false,vcts:true,gust_kt:51}];
 const o=observedDay(storm,'2025-01-10');
 assert.equal(o.thunderstorm,true);assert.equal(o.first_thunder_utc,'2025-01-10T05:20:00.000Z');assert.equal(o.thunder_at,'VCTS');assert.equal(o.severe_gust,true);
 const before=[...quiet,{station:'YBWW',time_ms:Date.parse('2025-01-10T03:00:00+10:00'),ts:true,vcts:false,gust_kt:null}];
 assert.equal(observedDay(before,'2025-01-10').thunderstorm,false,'thunder before 05:00 is outside the forecast window');
});
test('timing and scores',()=>{
 assert.equal(blockError('2026-11-16T06:00','2026-11-16T05:52:00Z'),3.9);
 assert.equal(blockError('2026-11-16T12:00','2026-11-16T05:52:00Z'),0);
 assert.equal(blockError('2026-11-16T12:00','2026-11-16T01:00:00Z'),-1);
 const p=[{level:2,observed:true},{level:0,observed:true},{level:3,observed:false},{level:1,observed:false},{level:null,observed:true},{level:2,observed:null}];
 const c=contingencyAt(p,2);
 assert.deepEqual([c.hits,c.misses,c.false_alarms,c.correct_negatives,c.unknown],[1,1,1,1,2]);
 assert.equal(c.pod,0.5);assert.equal(c.far,0.5);assert.equal(c.csi,0.333);assert.equal(c.bias,1);assert.equal(c.pofd,0.5);
 assert.deepEqual(byClass(p)[2],{days:1,observed:1,frequency:1});
 assert.deepEqual(paired([{level:2,observed:true},{level:0,observed:false}],[{level:0,observed:true},{level:2,observed:false}]),{baseline_right_candidate_wrong:2,candidate_right_baseline_wrong:0});
});
test('engine replay on a day: same rules as the app, ties reported, evidence tie-break',()=>{
 const loc=o=>({latitude:-27.5,longitude:152,elevation:600,hourly:hourlyFor(FIELDS,o)});
 const pts=o=>Array.from({length:6},()=>loc(o));
 const e=engineDay({ecmwf_ifs025:pts({}),ncep_gfs_seamless:pts({cape:0.8}),dwd_icon_global:pts({cape:1.2})},'2026-11-16');
 assert.equal(e.status,'ok');assert.equal(e.models_used,3);
 assert.ok(e.levels.development>=1);assert.ok(e.peak_earliest);
 assert.ok(e.peak_earliest<=e.peak_evidence,'evidence tie-break never moves earlier than the earliest tie');
 assert.equal(engineDay({ecmwf_ifs025:pts({})},'2026-11-16').status,'too_few_models');
});
