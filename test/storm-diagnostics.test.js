// Stage 3C: shadow hail and storm diagnostics (pure; no requests).
import test from 'node:test';
import assert from 'node:assert/strict';
import { wetBulb, parcelTemps, pressureAt, hourDiagnostics, modelDiagnostics } from '../storm-diagnostics.js';

test('wet bulb matches psychrometric tables',()=>{
 assert.ok(Math.abs(wetBulb(30,20,1000)-22.9)<0.3,'30 °C, dew point 20 °C, 1000 hPa ≈ 22.9 °C');
 assert.ok(Math.abs(wetBulb(10,10,850)-10)<0.01,'saturated: wet bulb = temperature');
 assert.ok(wetBulb(0,-10,700)<0&&wetBulb(0,-10,700)>-4);
});
test('surface parcel: dry to the LCL, then moist; plausible summer values',()=>{
 const p=parcelTemps(30,20,1000,[850,700,500]);
 assert.ok(p.lcl_hpa>860&&p.lcl_hpa<890,'LCL near 875 hPa');
 assert.ok(p.temps[500]>-9&&p.temps[500]<-3,'500 hPa parcel near −6 °C: '+p.temps[500]);
 assert.ok(p.temps[850]>p.temps[700]&&p.temps[700]>p.temps[500]);
 assert.ok(Math.abs(pressureAt(700)-932)<3,'standard atmosphere at Toowoomba height');
});
const H=(o)=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,[v]]));
test('wet-bulb zero between 850 and 700 hPa is calculated; above 700 hPa it is unavailable with a lower bound, never guessed',()=>{
 const base={time:['2026-11-29T15:00'],temperature_2m:24,dew_point_2m:16,temperature_850hPa:14,dew_point_850hPa:8,geopotential_height_850hPa:1520,
  temperature_700hPa:2,dew_point_700hPa:-8,geopotential_height_700hPa:3150,temperature_600hPa:-6,geopotential_height_600hPa:4400,temperature_500hPa:-14,geopotential_height_500hPa:5850};
 const d=hourDiagnostics(H(base),0,690);
 assert.equal(d.wbz_agl_m.type,'calculated');assert.ok(d.wbz_agl_m.value>1500&&d.wbz_agl_m.value<2500,String(d.wbz_agl_m.value));
 const warm=hourDiagnostics(H({...base,temperature_700hPa:9,dew_point_700hPa:6}),0,690);
 assert.equal(warm.wbz_agl_m.type,'unavailable');assert.equal(warm.wbz_agl_m.lower_bound_agl_m,3150-690);
 assert.equal(d.hgz_buoyancy_c.type,'approximate');assert.deepEqual(d.hgz_buoyancy_c.levels_sampled_hpa,[500]);
 assert.match(d.hgz_buoyancy_c.method,/−30 °C level not sampled/);
 assert.equal(d.lapse_600_500.type,'calculated');
 const none=hourDiagnostics(H({time:['x'],temperature_2m:24}),0,690);
 assert.equal(none.wbz_agl_m.type,'unavailable');assert.equal(none.hgz_buoyancy_c.type,'unavailable');
});
test('hourly evolution over points stays inside the window and labels every field',()=>{
 const hourly={time:['2026-11-29T05:00','2026-11-29T06:00','2026-11-29T07:00'],cape:[100,900,1500],convective_inhibition:[-50,-20,0],temperature_2m:[20,24,28],dew_point_2m:[16,17,18]};
 const m=modelDiagnostics([{hourly,elevation:690},{hourly:{...hourly,cape:[200,1200,800]},elevation:600}],'2026-11-29T06:00','2026-11-30T00:00');
 assert.deepEqual(m.hours.map(h=>h.cape_max),[1200,1500]);assert.equal(m.hours[0].cin_min,-20);
 assert.match(m.fields.hgz_buoyancy_max_c,/approximate/);
});
