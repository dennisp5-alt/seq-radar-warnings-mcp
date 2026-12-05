// Stage 3C: ECMWF Single Runs backtest helpers (no network).
import test from 'node:test';
import assert from 'node:assert/strict';
import { latestAvailableRun, issueMs, runParam, weightOf, Budget, parseMetarTemps, scoreRun, utcOfAest } from '../tools/backtest-runs/core.mjs';

test('only runs genuinely available at the historical issue time are used (8 h after initialisation)',()=>{
 // 05:30 AEST = 19:30 UTC the day before: the 12 UTC run is not ready until 20:00 UTC, so 06 UTC is used.
 assert.equal(runParam(latestAvailableRun(issueMs('d0','2024-11-20'))),'2024-11-19T06:00');
 // 11:00 AEST the day before = 01:00 UTC: 18 UTC is not ready until 02:00, so the 12 UTC run of two days before.
 assert.equal(runParam(latestAvailableRun(issueMs('d1','2024-11-20'))),'2024-11-18T12:00');
 for(const d of ['2025-01-01','2026-03-31'])for(const l of ['d0','d1'])assert.ok(latestAvailableRun(issueMs(l,d))+8*3600000<=issueMs(l,d));
});
test('weighted Open-Meteo calls, not HTTP requests',()=>{
 assert.equal(weightOf({locations:1,variables:1,days:3}),1);
 assert.equal(weightOf({locations:6,variables:34,days:3}),20.4,'the severe archive request');
 assert.equal(weightOf({locations:7,variables:3,days:3}),7,'seven locations in one request cost seven calls');
 assert.equal(weightOf({locations:1,variables:1,days:28}),2);
});
test('budget: per-run and per-day caps; pause after repeated 429',()=>{
 const b=new Budget({},{perDay:5,perRun:3,max429:2,now:()=>Date.parse('2026-12-05T00:00:00Z')});
 assert.ok(b.canSpend(3));b.spend(3);assert.equal(b.canSpend(1),false,'run cap');
 const c=new Budget({days:{'2026-12-05':4.5},total:4.5},{perDay:5,perRun:10,now:()=>Date.parse('2026-12-05T10:00:00Z')});
 assert.equal(c.canSpend(1),false,'day cap carried in saved state');
 c.status(429);assert.equal(c.stopped,null);c.status(200);c.status(429);assert.equal(c.stopped,null,'not consecutive');c.status(429);assert.match(c.stopped,/429/);
});
test('scoring: hours after the historical issue only; a missing METAR hour excludes the day, never passes',()=>{
 const day='2024-11-20',from=utcOfAest(day);
 const time=[],t2=[];for(let t=from-6*3600000;t<=from+30*3600000;t+=3600000){time.push(t/1000);t2.push(20);}
 const obs=[];for(let t=from-3*3600000;t<=from+26*3600000;t+=1800000)obs.push({t,v:21});
 const ok=scoreRun({hourly:{time,temperature_2m:t2},obs,day,lead:'d0'});
 assert.deepEqual([ok.status,ok.expected_hours,ok.matched_hours,ok.mae,ok.bias],['ok',19,19,1,-1]);
 const gap=obs.filter(o=>Math.abs(o.t-utcOfAest(day,'15:00'))>15*60000);
 const g=scoreRun({hourly:{time,temperature_2m:t2},obs:gap,day,lead:'d0'});
 assert.equal(g.status,'observations_incomplete');assert.equal(g.mae,null);
 assert.equal(scoreRun({hourly:{time,temperature_2m:t2},obs,day,lead:'d1'}).expected_hours,24);
});
test('METAR parsing keeps whole-degree values and drops missing ones',()=>{
 const p=parseMetarTemps('station,valid,tmpc\nYTWB,2024-11-20 00:00,21.00\nYTWB,2024-11-20 00:30,\nYTWB,2024-11-20 01:00,22.00\n');
 assert.deepEqual(p.map(x=>x.v),[21,22]);assert.equal(new Date(p[0].t).toISOString(),'2024-11-20T00:00:00.000Z');
});

test('only definite answers are cached: network errors and 5xx are transient; the cache key includes the point',async()=>{
 const { isTransient, runFile }=await import('../tools/backtest-runs/fetch.mjs');
 assert.equal(isTransient(0),true);assert.equal(isTransient(503),true);assert.equal(isTransient(400),false);assert.equal(isTransient(200),false);
 assert.match(runFile('ecmwf_ifs',Date.parse('2026-11-18T12:00:00Z')),/ybww_ecmwf_ifs_2026-11-18T1200\.json$/);
});
