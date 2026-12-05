// Controlled update approved 5 Dec 2026: regional forecast points (Toowoomba first and independent), measured
// Open-Meteo use, and the shadow-only moisture fields (see also storm-diagnostics.test.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { d1 } from './d1-sqlite.js';
import { migrate, captureForecastPoints, POINT_MODELS } from '../archive.js';
import { weightOfUrl, tagOfUrl, usageDelta, recordUsage, usageReport } from '../usage.js';
import { pointArchiveCost, REGIONAL_LOCATIONS } from '../regional.js';
import { resetSlowHosts } from '../resilience.js';

const NOW=Date.parse('2026-12-05T01:00:00Z'); // 11:00 AEST: the d1 slot
// Open-Meteo-like multi-location reply for the point archive (hours as unix seconds, one series per model).
function pointsReply(n){
 const t0=Date.parse('2026-12-05T14:00:00Z')/1000,time=Array.from({length:40},(_,k)=>t0+k*3600);
 const one={hourly:{time}};for(const m of Object.keys(POINT_MODELS)){one.hourly['temperature_2m_'+m]=time.map(()=>22);one.hourly['wind_gusts_10m_'+m]=time.map(()=>30);one.hourly['precipitation_'+m]=time.map(()=>0);}
 return n===1?one:Array.from({length:n},()=>one);
}
function install({regionalFails=false}={}){
 const calls=[];
 globalThis.fetch=async u=>{const url=new URL(String(u));calls.push(url);
  if(url.pathname.includes('/data/'))return new Response(JSON.stringify({last_run_initialisation_time:1764892800,last_run_availability_time:1764900000}),{status:200});
  const n=url.searchParams.get('latitude').split(',').length;
  if(n>1&&regionalFails)return new Response('boom',{status:503});
  return new Response(JSON.stringify(pointsReply(n)),{status:200});};
 return calls;
}

test('regional points: Toowoomba keeps its own unchanged request first; regional stations follow in a second request',async()=>{
 resetSlowHosts();const calls=install();const db=d1();await migrate(db);
 const r=await captureForecastPoints({WEATHER_DB:db,REGIONAL_POINTS:'on'},'d1',{nowMs:NOW});
 const data=calls.filter(u=>!u.pathname.includes('/data/'));
 assert.equal(data.length,2);
 assert.equal(data[0].searchParams.get('latitude'),'-27.54','first request: Toowoomba alone, as before');
 assert.equal(data[1].searchParams.get('latitude').split(',').length,REGIONAL_LOCATIONS.length);
 assert.equal(r.status,'stored');assert.equal(r.regional.status,'stored');assert.equal(r.regional.stations,6);
 const st=db.raw.prepare('SELECT station,COUNT(*) AS n FROM forecast_points GROUP BY station ORDER BY station').all().map(x=>x.station);
 assert.deepEqual(st,['amberley','brisbanecity','kingaroy','nambour','sunshine','toowoomba','warwick']);
 // Recovery: everything present, so nothing is fetched again.
 const before=calls.length;const again=await captureForecastPoints({WEATHER_DB:db,REGIONAL_POINTS:'on'},'d1',{nowMs:NOW,onlyIfMissing:true});
 assert.equal(again.status,'present');assert.equal(again.regional.status,'present');assert.equal(calls.filter((u,i)=>i>=before&&!u.pathname.includes('/data/')).length,0);
});
test('regional points: a regional failure never affects Toowoomba; recovery fetches only what is missing',async()=>{
 resetSlowHosts();install({regionalFails:true});const db=d1();await migrate(db);
 const r=await captureForecastPoints({WEATHER_DB:db,REGIONAL_POINTS:'on'},'d1',{nowMs:NOW});
 assert.equal(r.status,'stored');assert.equal(r.regional.status,'error');
 assert.ok(db.raw.prepare("SELECT COUNT(*) AS n FROM forecast_points WHERE station='toowoomba'").get().n>0);
 resetSlowHosts();const calls=install();
 const rec=await captureForecastPoints({WEATHER_DB:db,REGIONAL_POINTS:'on'},'d1',{nowMs:NOW,onlyIfMissing:true});
 assert.equal(rec.status,'present','Toowoomba not fetched again');assert.equal(rec.regional.status,'stored');
 assert.ok(calls.every(u=>u.pathname.includes('/data/')||u.searchParams.get('latitude')!=='-27.54'));
 // Off: no regional request at all.
 resetSlowHosts();const c2=install();const db2=d1();await migrate(db2);
 const off=await captureForecastPoints({WEATHER_DB:db2},'d1',{nowMs:NOW});
 assert.equal(off.regional,undefined);assert.equal(c2.filter(u=>!u.pathname.includes('/data/')).length,1);
});
test('regional verification starts at each station\'s first archived forecast day (no observation-only days counted)',async()=>{
 const { finalisePointVerification }=await import('../point-verify.js');
 const db=d1();await migrate(db);
 // Observations for Brisbane exist for weeks, but no forecast points: nothing can be verified.
 // (the observation archive itself is irrelevant here: no forecast points means nothing to verify)
 const r=await finalisePointVerification(db,{station:'brisbanecity',nowMs:NOW});
 assert.equal(r.status,'no_forecast_archive');
 assert.equal(db.raw.prepare("SELECT COUNT(*) AS n FROM point_verification WHERE station='brisbanecity'").get().n,0);
});
test('usage: weighted cost per URL follows the free-tier rule; a cache HIT costs nothing; 429 counted',async()=>{
 const pts='https://api.open-meteo.com/v1/forecast?latitude=-27.54&longitude=151.91&hourly=temperature_2m,wind_gusts_10m,precipitation&models=ecmwf_ifs025,ncep_gfs_seamless,dwd_icon_global,ukmo_global_deterministic_10km&forecast_days=3&timeformat=unixtime';
 assert.equal(weightOfUrl(pts),1.2);assert.equal(tagOfUrl(pts),'points_archive');
 const six=pts.replace('latitude=-27.54','latitude=1,2,3,4,5,6');assert.equal(Math.round(weightOfUrl(six)*10)/10,7.2);
 assert.equal(Math.round((2*(weightOfUrl(six)))*10)/10,pointArchiveCost().added_per_day,'measured rule matches the 14.4 a day estimate');
 const sev='https://api.open-meteo.com/v1/forecast?latitude=1,2,3,4,5,6&longitude=1,2,3,4,5,6&models=ecmwf_ifs025&hourly='+Array.from({length:36},(_,k)=>k===0?'cape':k===1?'freezing_level_height':'f'+k).join(',')+'&forecast_days=3';
 assert.equal(tagOfUrl(sev),'severe');assert.equal(Math.round(weightOfUrl(sev)*10)/10,21.6,'6 points × 3.6');
 assert.equal(usageDelta({url:sev,status:200,cache_status:'HIT'}).weighted,0);
 assert.equal(usageDelta({url:'https://reg.bom.gov.au/x.json',status:200}),null,'only Open-Meteo is metered');
 const db=d1();await migrate(db);
 await recordUsage(db,{url:sev,tag:'severe',status:200,cache_status:'MISS'},NOW);
 await recordUsage(db,{url:sev,tag:'severe',status:429,cache_status:'none'},NOW);
 await recordUsage(db,{url:sev,tag:'severe',status:200,cache_status:'HIT'},NOW);
 const row=db.raw.prepare('SELECT * FROM api_usage').get();
 assert.equal(row.requests,2);assert.equal(row.cache_hits,1);assert.equal(row.http_429,1);assert.equal(Math.round(row.weighted*10)/10,43.2);
 const rep=await usageReport(db,{days:30});assert.equal(rep.status,'ok');
});
test('staging switch runs every engine area at any time; production keeps one area per slot',async()=>{
 const src=(await import('node:fs')).readFileSync(new URL('../engine.js',import.meta.url),'utf8');
 assert.match(src,/const areas=ENGINE_SLOTS\[slot\]&&env\.ENGINE_TEST_ANY_SLOT!=='1'\?\[ENGINE_SLOTS\[slot\]\.area\]:Object\.keys\(ENGINE_AREAS\);/);
 const { ENGINE_SLOTS }=await import('../engine.js');
 assert.deepEqual(Object.values(ENGINE_SLOTS).map(s=>s.area),['toowoomba','mooloolah','toowoomba','mooloolah'],'production slots unchanged');
});
