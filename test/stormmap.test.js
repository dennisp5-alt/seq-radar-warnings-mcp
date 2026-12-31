// Phase 6: storm-environment map. Alignment, consensus, staleness, chunked refresh and the interpolation
// the page draws with.
import test from 'node:test';
import assert from 'node:assert/strict';
import { NOW, hourlyFor } from './fixtures-16-17-nov.js';
import { FIELDS } from '../severe.js';
import { aestHour, combineModels, persistentLevel, pointHours, HAZARDS } from '../severe-core.js';
import { GRID, MAP_CHUNKS, gridPoints, chunkPoints, nearestPoint, analyseModelGrid, assembleStored, pickRefresh, buildStormMap, refreshStormMap, stormMap } from '../stormmap.js';
import { valueAt, bandOf, stormMapHtml } from '../stormmap-page.js';

const RUN='2026-11-15T18:00:00.000Z',FETCHED='2026-11-15T21:00:00.000Z';
const SCALE={ecmwf_ifs025:p=>0.3+p.col*0.2,ncep_gfs_seamless:p=>0.2+p.col*0.18,dwd_icon_global:p=>0.4+p.row*0.1+p.col*0.15};
const locs=(pts,f,shift=0)=>pts.map(p=>({latitude:p.latitude+shift,longitude:p.longitude,elevation:400+p.col*50,hourly:hourlyFor(FIELDS,{cape:f(p)})}));
function chunkRows(model,{run=RUN,fetched=FETCHED,chunks=[...Array(MAP_CHUNKS).keys()],from=aestHour(NOW),grid=GRID}={}){
 const all=gridPoints();
 return chunks.map(c=>{const pts=chunkPoints(c,all);const a=analyseModelGrid(locs(pts,SCALE[model]),pts,from);a.point_index=pts.map(p=>p.k);
  return {model,run_init_utc:run,chunk:c,fetched_utc:fetched,grid_json:JSON.stringify(grid),data_json:JSON.stringify(a)};});
}
const allRows=()=>Object.keys(SCALE).flatMap(m=>chunkRows(m));

test('grid: 0.5° points on ECMWF/GFS 0.25° grid points, chunks cover every point once',()=>{
 const pts=gridPoints();
 assert.equal(pts.length,GRID.nlat*GRID.nlon);
 for(const p of pts){assert.ok(Number.isInteger(p.latitude*4)&&Number.isInteger(p.longitude*4));}
 const seen=[...Array(MAP_CHUNKS).keys()].flatMap(c=>chunkPoints(c).map(p=>p.k)).sort((a,b)=>a-b);
 assert.deepEqual(seen,pts.map(p=>p.k));
 assert.equal(nearestPoint(-27.56,151.95),pts.find(p=>p.latitude===-27.5&&p.longitude===152).k,'Toowoomba → 27.5°S 152.0°E');
 assert.equal(nearestPoint(-40,140),0,'clamped to the grid');
});

test('per-point levels are exactly the severe engine at that point (same rules, no map-only thresholds)',()=>{
 const pts=chunkPoints(1),L=locs(pts,SCALE.ecmwf_ifs025),from=aestHour(NOW);
 const a=analyseModelGrid(L,pts,from);
 const rows=pointHours(L[3].hourly,L[3].elevation,from,a.times[a.times.length-1]+'x');
 for(const h of HAZARDS)rows.forEach((r,i)=>assert.equal(a.hz[h][3][a.times.indexOf(r.time_aest)],r.hazards[h]));
 assert.equal(a.times[0],from);
 assert.equal(a.max_grid_offset_km,0,'requested and returned grid points coincide');
});

test('grid offsets are measured: a model returning a different cell is reported, not hidden',()=>{
 const pts=chunkPoints(0);
 const a=analyseModelGrid(locs(pts,SCALE.dwd_icon_global,0.06),pts,aestHour(NOW));
 assert.ok(a.max_grid_offset_km>6&&a.max_grid_offset_km<7.5,'≈6.7 km for 0.06° latitude ('+a.max_grid_offset_km+')');
 assert.throws(()=>analyseModelGrid(locs(pts,SCALE.dwd_icon_global).slice(1),pts,aestHour(NOW)),/Expected 14 locations/);
});

test('consensus is the second-highest model at the same point and valid hour; agreement is counted',()=>{
 const map=buildStormMap({assembled:assembleStored(allRows()),nowMs:NOW});
 assert.equal(map.status,'ok');
 const p=map.periods.find(x=>x.label==='Mon afternoon (midday–6 pm)');
 assert.ok(p,'afternoon block present');
 assert.equal(p.from_aest,'2026-11-16T12:00');assert.equal(p.to_utc,'2026-11-16T08:00:00.000Z');
 for(let k=0;k<map.grid.points.length;k+=9){
  const per=['ECMWF','GFS','ICON'].map(m=>p.per_model[m].organised[k]);
  // Persistent consensus is never above the second-highest model's own persistent level.
  assert.ok(p.levels.organised[k]<=[...per].sort((a,b)=>b-a)[1]+0,'point '+k);
  if(p.levels.organised[k]>=1)assert.ok(p.models_at_or_above.organised[k]>=1);
 }
 assert.ok(p.models_reporting.every(n=>n===3));
});

test('periods: 6-hour blocks and two days, each with Brisbane and UTC bounds; short leftovers dropped',()=>{
 const map=buildStormMap({assembled:assembleStored(allRows()),nowMs:NOW});
 assert.equal(map.window.from_aest,'2026-11-16T07:00');assert.equal(map.window.to_aest,'2026-11-18T07:00');
 const blocks=map.periods.filter(p=>p.kind==='block'),days=map.periods.filter(p=>p.kind==='day');
 assert.equal(blocks[0].from_aest,'2026-11-16T07:00','first block starts at the current hour');
 assert.ok(blocks.every(p=>p.hours>=2));
 assert.deepEqual(days.map(d=>d.label),['Monday 16 November','Tuesday 17 November']);
 assert.equal(days[1].from_utc,'2026-11-16T14:00:00.000Z');assert.equal(days[1].hours,24);
});

test('a stale or missing model is left out and named; the map says partial',()=>{
 const rows=[...chunkRows('ecmwf_ifs025'),...chunkRows('ncep_gfs_seamless',{run:'2026-11-15T00:00:00.000Z'})];
 const map=buildStormMap({assembled:assembleStored(rows),nowMs:NOW});
 assert.equal(map.status,'partial');
 const m=Object.fromEntries(map.models.map(x=>[x.label,x]));
 assert.equal(m.ECMWF.used,true);
 assert.equal(m.GFS.used,false);assert.match(m.GFS.reason,/older than 18 h/);
 assert.equal(m.ICON.used,false);assert.equal(m.ICON.reason,'not fetched yet');
 // With one model the consensus is that model.
 const p=map.periods[1];assert.deepEqual(p.levels.organised,p.per_model.ECMWF.organised);
});

test('a half-fetched new run never replaces the complete one',()=>{
 const rows=[...chunkRows('ecmwf_ifs025'),...chunkRows('ecmwf_ifs025',{run:'2026-11-16T00:00:00.000Z',chunks:[0,1]})];
 const a=assembleStored(rows).ecmwf_ifs025;
 assert.equal(a.run_init_utc,RUN);assert.equal(a.pending_run,'2026-11-16T00:00:00.000Z');assert.deepEqual(a.pending_chunks,[0,1]);
 const map=buildStormMap({assembled:assembleStored(rows),nowMs:NOW});
 assert.equal(map.models[0].refresh_bands_done,'2 of 4');assert.equal(map.models[0].run_init_utc,RUN);
});

test('refresh order: finish a pending run, then first runs, then newer runs no sooner than 6 h',()=>{
 const runs=[{run_init_utc:'2026-11-16T00:00:00.000Z'},{run_init_utc:'2026-11-16T00:00:00.000Z'},{run_init_utc:RUN}];
 const pending=assembleStored([...chunkRows('ecmwf_ifs025'),...chunkRows('ecmwf_ifs025',{run:'2026-11-16T00:00:00.000Z',chunks:[0,2]})]);
 assert.deepEqual(pickRefresh(pending,runs,NOW),{model:'ecmwf_ifs025',run:'2026-11-16T00:00:00.000Z',chunk:1,priority:0});
 const full=assembleStored(allRows());
 const soon=Date.parse(FETCHED)+5*3600000,later=Date.parse(FETCHED)+6*3600000;
 assert.equal(pickRefresh(full,runs,soon),null,'newer run but only 5 h since the last fetch');
 assert.equal(pickRefresh(full,runs,later).chunk,0);
 assert.equal(pickRefresh(full,[null,null,null],later),null,'run time unknown: nothing fetched blind');
 assert.equal(pickRefresh({},runs,NOW).priority,1,'nothing stored: start a first run');
});

test('data stored for another grid layout is ignored',()=>{
 const a=assembleStored(chunkRows('ecmwf_ifs025',{grid:{...GRID,step:0.25}}));
 assert.equal(a.ecmwf_ifs025,undefined);
});

// Minimal D1 stand-in for the scheduled job.
function fakeDb(){
 const t={chunks:[],built:null};
 return {t,prepare(sql){return {_a:[],bind(...a){this._a=a;return this;},
  async run(){
   if(sql.startsWith('INSERT OR REPLACE INTO storm_map_chunks')){const [model,run_init_utc,chunk,fetched_utc,grid_json,data_json]=this._a;
    t.chunks=t.chunks.filter(r=>!(r.model===model&&r.run_init_utc===run_init_utc&&r.chunk===chunk));t.chunks.push({model,run_init_utc,chunk,fetched_utc,grid_json,data_json});}
   if(sql.startsWith('DELETE FROM storm_map_chunks')){const [model,run]=this._a;const eq=sql.includes('run_init_utc=?');
    t.chunks=t.chunks.filter(r=>!(r.model===model&&(eq?r.run_init_utc===run:r.run_init_utc<run)));}
   if(sql.startsWith('INSERT OR REPLACE INTO storm_map_built')){const [from_aest,runs_key,built_utc,map_json]=this._a;t.built={from_aest,runs_key,built_utc,map_json};}
   return {};},
  async all(){return {results:t.chunks};},
  async first(){return t.built;}};}};
}
function installFetch(calls,metaRun=RUN){
 globalThis.fetch=async input=>{
  const url=new URL(String(input));
  if(url.pathname.endsWith('/static/meta.json'))return new Response(JSON.stringify({last_run_initialisation_time:Date.parse(metaRun)/1000}),{status:200});
  if(url.pathname==='/v1/forecast'){
   const m=url.searchParams.get('models');calls.push(m);
   assert.equal(url.searchParams.get('cell_selection'),'nearest','map requests exact grid cells');
   const lats=url.searchParams.get('latitude').split(',').map(Number),lons=url.searchParams.get('longitude').split(',').map(Number);
   const pts=lats.map((la,i)=>({latitude:la,longitude:lons[i],row:Math.round((la-GRID.lat0)/GRID.step),col:Math.round((lons[i]-GRID.lon0)/GRID.step)}));
   return new Response(JSON.stringify(locs(pts,SCALE[m])),{status:200});
  }
  return new Response('x',{status:404});
 };
}

test('scheduled job end to end: one band per run, a stored map once a model is complete, then served stored',async()=>{
 const db=fakeDb(),env={WEATHER_DB:db},calls=[];installFetch(calls);
 assert.equal((await stormMap(env,{nowMs:NOW})).status,'building');
 const results=[];
 for(let i=0;i<MAP_CHUNKS;i++)results.push(await refreshStormMap(env,{nowMs:NOW}));
 assert.deepEqual(results.map(r=>r.status),['fetched','fetched','fetched','fetched']);
 assert.equal(calls.length,MAP_CHUNKS,'one Open-Meteo request per scheduled run');
 const built=await refreshStormMap(env,{nowMs:NOW});
 assert.equal(built.status,'built');assert.equal(built.map_status,'partial');
 const served=await stormMap(env,{nowMs:NOW+20*60000});
 assert.equal(served.served,'stored');assert.ok(served.periods.length>0);
 // Next runs fill the other models; each newly complete model triggers a rebuild in the same hour.
 const seen=[];let r;
 for(let i=0;i<20&&(r=await refreshStormMap(env,{nowMs:NOW})).status!=='up_to_date';i++)seen.push(r.status);
 assert.equal(r.status,'up_to_date');
 assert.equal(seen.filter(s=>s==='fetched').length,2*MAP_CHUNKS);
 assert.equal(seen.filter(s=>s==='built').length,2,'rebuilt as GFS and then ICON completed');
 assert.equal(new Set(db.t.chunks.map(r=>r.model)).size,3);
 const full=await stormMap(env,{nowMs:NOW});
 assert.equal(full.status,'ok');assert.equal(full.served,'stored');
});

test('page interpolation: exact at grid points, smooth, no overshoot, missing points skipped',()=>{
 const g={lat0:0,lon0:0,step:1,nlat:2,nlon:2};
 assert.equal(valueAt([0,2,0,2],g,0,0),0);assert.equal(valueAt([0,2,0,2],g,1,1),2);
 assert.equal(valueAt([0,2,0,2],g,0.5,0.5),1,'symmetric midpoint');
 // Catmull-Rom with edge clamping: t + 3t² − 2t³ for a 0 → 2 step, so the 0/1 band edge is at t ≈ 0.29.
 assert.ok(Math.abs(valueAt([0,2,0,2],g,0,0.3)-(0.3+3*0.09-2*0.027))<1e-9);
 assert.equal(bandOf(valueAt([0,2,0,2],g,0,0.28)),0);assert.equal(bandOf(valueAt([0,2,0,2],g,0,0.31)),1);
 // Exact at every grid point of a larger field, and never outside 0–3.
 const G={lat0:0,lon0:0,step:1,nlat:4,nlon:4},L=[0,3,0,3, 3,0,3,0, 0,3,0,3, 3,0,3,0];
 for(let r=0;r<4;r++)for(let c=0;c<4;c++)assert.equal(valueAt(L,G,r,c),L[r*4+c]);
 for(let y=0;y<=3;y+=0.1)for(let x=0;x<=3;x+=0.1){const v=valueAt(L,G,y,x);assert.ok(v>=0&&v<=3,'clamped at '+x+','+y);}
 assert.equal(valueAt([null,2,null,2],g,0.5,0.1),2,'missing corners are not treated as zero');
 assert.equal(valueAt([null,null,null,null],g,0.5,0.5),null);
 assert.equal(bandOf(null),null);assert.equal(bandOf(2.49),2);assert.equal(bandOf(2.5),3);
});

test('page embeds the tested interpolation and keeps the precedence wording',()=>{
 const html=stormMapHtml();
 assert.ok(html.includes(valueAt.toString())&&html.includes(bandOf.toString()));
 assert.match(html,/take precedence over this map/);
 assert.match(html,/not an all-clear/);
 assert.doesNotMatch(html,/\$\{/,'no unrendered template placeholders');
 // The Worker bundler (esbuild keepNames) wraps named inner functions in __name(); the page must define it
 // before the embedded code, or the map fails in production with "__name is not defined" (seen in staging).
 assert.ok(html.indexOf('var __name=')>-1&&html.indexOf('var __name=')<html.indexOf(valueAt.toString()));
 const script=html.slice(html.indexOf('var __name='),html.indexOf('const HAZARDS'));
 const wrapped=script.replace('const at=','const at=__name(').replace(';const v=levels[r*g.nlon+c];return v===null||v===undefined?null:v;};',';const v=levels[r*g.nlon+c];return v===null||v===undefined?null:v;},"at");');
 assert.notEqual(wrapped,script,'simulated bundler wrapping applied');
 assert.equal(new Function(wrapped+';return valueAt([0,2,0,2],{lat0:0,lon0:0,step:1,nlat:2,nlon:2},0.5,0.5);')(),1);
});

// Consolidation (31 Dec 2026): a half-fetched run the provider has moved past is abandoned, so a map run never mixes bands
// from two model runs. Unknown run time still never triggers a blind fetch.
test('a superseded half-fetched run is abandoned rather than finished with newer data under its label',()=>{
 const OLD='2026-11-16T00:00:00.000Z',NEW='2026-11-16T06:00:00.000Z';
 const pending=assembleStored([...chunkRows('ecmwf_ifs025'),...chunkRows('ecmwf_ifs025',{run:OLD,chunks:[0,2]})]);
 assert.deepEqual(pickRefresh(pending,[{run_init_utc:NEW},{run_init_utc:OLD},{run_init_utc:RUN}],NOW),
  {model:'ecmwf_ifs025',run:NEW,chunk:0,priority:0,restart:OLD});
 // Same run still current: finish it as before.
 assert.deepEqual(pickRefresh(pending,[{run_init_utc:OLD},{run_init_utc:OLD},{run_init_utc:RUN}],NOW),{model:'ecmwf_ifs025',run:OLD,chunk:1,priority:0});
 // Run time unknown: keep finishing the pending run (never restart blind).
 assert.equal(pickRefresh(pending,[null,null,null],NOW).run,OLD);
});

test('the scheduled job drops a superseded half-fetched run and starts the newer one',async()=>{
 const OLD='2026-11-16T00:00:00.000Z',NEW='2026-11-16T06:00:00.000Z';
 const db=fakeDb(),env={WEATHER_DB:db},calls=[];installFetch(calls,NEW);
 db.t.chunks=[...allRows(),...chunkRows('ecmwf_ifs025',{run:OLD,chunks:[0,2]})];
 const hourNow=Date.parse(NEW)+7*3600000;
 const assembledBefore=assembleStored(db.t.chunks);
 assert.equal(assembledBefore.ecmwf_ifs025.pending_run,OLD);
 // A map already built for this hour and these runs, so this step fetches rather than rebuilds.
 db.t.built={from_aest:new Date(hourNow+10*3600000).toISOString().slice(0,13)+':00',runs_key:JSON.stringify(Object.keys(assembledBefore).map(m=>assembledBefore[m]?.run_init_utc||null))};
 const r=await refreshStormMap(env,{nowMs:hourNow});
 if(r.status==='fetched'){
  assert.equal(r.model,'ecmwf_ifs025'); assert.equal(r.run_init_utc,NEW); assert.equal(r.abandoned_run,OLD);
  assert.ok(!db.t.chunks.some(c=>c.model==='ecmwf_ifs025'&&c.run_init_utc===OLD),'the older half-fetched run is removed');
  assert.ok(db.t.chunks.some(c=>c.model==='ecmwf_ifs025'&&c.run_init_utc===RUN),'the complete run stays in use');
 } else assert.fail('expected a fetch step, got '+JSON.stringify(r));
});
