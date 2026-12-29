// AR3 decisions (29 Dec 2026): cloud and pressure investigation evidence, off by default, and the station tendency.
import test from 'node:test';
import assert from 'node:assert/strict';
import { investigationSurface, configureGlance, glanceFields, SURFACE_EXTRA_FIELDS } from '../glance.js';
import { pressureTendency3h } from '../observations.js';
import { weightOfUrl } from '../usage.js';

const times=Array.from({length:60},(_,k)=>new Date(Date.parse('2026-12-29T00:00:00Z')+k*3600e3).toISOString().slice(0,16));
const model=(id,extras)=>({model:id,label:id,source_kind:'deterministic',fetched_utc:'2026-12-29T00:00:00Z',series:{time:times,cloud_cover:times.map((_,i)=>i%100),
 ...(extras?{cloud_cover_low:times.map(()=>10),cloud_cover_mid:times.map(()=>20),cloud_cover_high:times.map(()=>30),pressure_msl:times.map((_,i)=>1010+i*0.1),surface_pressure:times.map(()=>940)}:{})}});

test('the extra fields are off by default and add exactly five variables when enabled',()=>{
 configureGlance({extras:false});
 assert.equal(glanceFields().length,10);
 assert.ok(!glanceFields().some(f=>SURFACE_EXTRA_FIELDS.includes(f)));
 configureGlance({extras:true});
 assert.deepEqual(glanceFields().slice(10),['cloud_cover_low','cloud_cover_mid','cloud_cover_high','pressure_msl','surface_pressure']);
 const u=f=>'https://api.open-meteo.com/v1/forecast?latitude=-27.56&longitude=151.95&models=ecmwf_ifs025,ncep_gfs_seamless,dwd_icon_global,ukmo_global_deterministic_10km&forecast_days=3&hourly='+f.join(',');
 configureGlance({extras:false}); const off=weightOfUrl(u(glanceFields()));
 configureGlance({extras:true}); const on=weightOfUrl(u(glanceFields()));
 assert.equal(off,4); assert.equal(on,6,'weight 4.0 → 6.0 per uncached glance request');
 configureGlance({extras:false});
});

test('total cloud is always reported; layered cloud, pressure and the derived tendency only when requested',()=>{
 configureGlance({extras:false});
 const off=investigationSurface([model('dwd_icon_global',false)],'2026-12-29T09:00');
 assert.equal(off.requested_extras,false);
 assert.equal(off.models[0].values.cloud_cover.length,48);
 assert.equal(off.models[0].values.pressure_msl,undefined);
 assert.ok(off.models[0].unavailable.includes('pressure_msl'));
 configureGlance({extras:true});
 const on=investigationSurface([model('ecmwf_ifs025',true)],'2026-12-29T09:00');
 const m=on.models[0];
 assert.equal(m.values.cloud_cover_low[0],10); assert.equal(m.values.surface_pressure[0],940);
 assert.equal(m.values.pressure_tendency_3h[0],0.3,'same model, three hours apart');
 assert.equal(on.dictionary.pressure_tendency_3h.type,'derived');
 assert.match(m.resolution,/^[NI]{48}$/);
 assert.equal(m.resolution.slice(0,4),'NIIN','10:00 and 13:00 AEST (00 and 03 UTC) are native ECMWF steps; 11:00 and 12:00 are interpolated');
 configureGlance({extras:false});
});

test('native, interpolated and unknown hours follow each model\'s documented step',()=>{
 configureGlance({extras:true});
 const r=investigationSurface([model('ecmwf_ifs025',true),model('ukmo_global_deterministic_10km',true),model('dwd_icon_global',true)],'2026-12-29T09:00');
 const [ec,uk,ic]=r.models.map(x=>x.resolution);
 assert.equal(ec.slice(0,4),'NIIN'); assert.equal(ic,'N'.repeat(48));
 assert.equal(uk.slice(0,42),'N'.repeat(42)); assert.match(uk.slice(42),/^[NU]+$/); assert.ok(uk.slice(42).includes('U'));
 configureGlance({extras:false});
});

test('station pressure tendency: same station, nearest to three hours earlier, within 20 minutes',()=>{
 const row=(t,p)=>({time_utc:t,pressure_msl_hpa:p});
 const h=[row('2026-12-29T03:00:00Z',1008.2),row('2026-12-29T02:30:00Z',1008.6),row('2026-12-29T00:10:00Z',1010.1),row('2026-12-28T23:30:00Z',1010.9)];
 const t=pressureTendency3h(h);
 assert.equal(t.value_hpa,-1.9); assert.equal(t.from_utc,'2026-12-29T00:10:00Z'); assert.equal(t.type,'derived');
 assert.equal(pressureTendency3h([row('2026-12-29T03:00:00Z',1008.2),row('2026-12-29T01:00:00Z',1009)]).value_hpa,null);
 assert.equal(pressureTendency3h([row('2026-12-29T03:00:00Z',null)]),null);
});

test('deployment config enables the approved extras and keeps the off switch documented; single-model fallback weight 1.0 -> 1.5',async()=>{
 const {readFileSync}=await import('node:fs');
 const cfg=readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8');
 assert.match(cfg,/"INVESTIGATION_SURFACE_EXTRAS": "1"/);
 assert.match(cfg,/Disable: set to "0"/);
 const one=f=>'https://api.open-meteo.com/v1/forecast?latitude=-27.56&longitude=151.95&models=ecmwf_ifs025&forecast_days=3&hourly='+f.join(',');
 configureGlance({extras:false}); assert.equal(weightOfUrl(one(glanceFields())),1);
 configureGlance({extras:true}); assert.equal(weightOfUrl(one(glanceFields())),1.5);
 configureGlance({extras:false});
 // 22 Dec reconciliation: 56 combined + 12 single-model glance attempts = 236 weighted; with extras +112 +6 = +118.
 assert.equal(56*4+12*1,236); assert.equal(56*2+12*0.5,118);
});
