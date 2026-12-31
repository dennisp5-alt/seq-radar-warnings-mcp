// Phase 6: geographically shaded thunderstorm-environment outlook map (experimental).
//
// Same engine as the severe assessment (severe-core: deriveHour → ingredients → hazards, persistence,
// second-highest model consensus), applied on a regular 0.5° grid. Every point is an ECMWF 0.25° grid point
// (and ICON's 0.125° grid as Open-Meteo serves it); GFS seamless, the same GFS product the severe assessment
// uses, includes a finer grid that does not line up, so GFS uses its nearest cell (offset measured). Models are combined
// only at the same grid point and the same valid hour.
//
// Cost and limits: each model's grid is fetched at most once per new model run (not more often than every
// MAP_REFRESH_MIN_HOURS), by its own 10-minute scheduled trigger, in MAP_CHUNKS row bands so each
// invocation stays small. A run replaces the previous one only when all its bands are stored, so a model
// is never half old, half new. The combined map is built once an hour and stored; page and API requests
// read it (and build it themselves only if the stored copy is older than 2 hours).
import { resilientJson } from './resilience.js';
import { FIELDS, runInfo } from './severe.js';
import { HAZARDS, LEVELS, levelLabel, pointHours, persistentLevel, combineModels, aestHour, blockOf, blockLabel } from './severe-core.js';

export const MAP_VERSION='1.0.0-experimental';
// South-west corner, step and size. Rows run south → north, columns west → east.
export const GRID=Object.freeze({lat0:-29.0,lon0:150.5,step:0.5,nlat:8,nlon:7});
export const MAP_MODELS=Object.freeze({ecmwf_ifs025:'ECMWF',ncep_gfs_seamless:'GFS',dwd_icon_global:'ICON'});
export const MAP_REFRESH_MIN_HOURS=6;
export const MAP_STALE_HOURS=18;   // a stored model run older than this is left out of the map
export const MAP_WINDOW_HOURS=72;  // stored per model from its fetch hour; a run is dropped as stale (18 h) before this runs out
export const MAP_CHUNKS=4;         // row bands per model fetch (2 grid rows = 14 points each)
export const MAP_HOURS=48;
const MS_H=3600000;
const addH=(t,h)=>new Date(Date.parse(t+':00Z')+h*MS_H).toISOString().slice(0,16);
const utcOf=aest=>new Date(Date.parse(aest+':00+10:00')).toISOString();
const msg=e=>String(e?.message||e).slice(0,160);

export function gridPoints(g=GRID){
 const out=[];
 for(let r=0;r<g.nlat;r++)for(let c=0;c<g.nlon;c++)
  out.push({k:out.length,row:r,col:c,latitude:+(g.lat0+r*g.step).toFixed(4),longitude:+(g.lon0+c*g.step).toFixed(4)});
 return out;
}
export function nearestPoint(lat,lon,g=GRID){
 const r=Math.min(g.nlat-1,Math.max(0,Math.round((lat-g.lat0)/g.step)));
 const c=Math.min(g.nlon-1,Math.max(0,Math.round((lon-g.lon0)/g.step)));
 return r*g.nlon+c;
}
const kmBetween=(a,b,c,d)=>{const R=6371,x=(d-b)*Math.PI/180*Math.cos((a+c)/2*Math.PI/180),y=(c-a)*Math.PI/180;return R*Math.hypot(x,y);};

// One model's grid → compact hourly hazard levels per point. Pure, exported for tests.
export function analyseModelGrid(list,points,fromAest,hours=MAP_WINDOW_HOURS){
 if(!Array.isArray(list)||list.length!==points.length)throw new Error('Expected '+points.length+' locations, got '+(list?.length??0));
 const toAest=addH(fromAest,hours);
 const times=Array.from({length:hours},(_,k)=>addH(fromAest,k));
 const hz=Object.fromEntries(HAZARDS.map(h=>[h,[]]));
 const offsets=[];
 list.forEach((loc,k)=>{
  const rows=pointHours(loc.hourly,loc.elevation,fromAest,toAest);
  const byTime=new Map(rows.map(r=>[r.time_aest,r.hazards]));
  for(const h of HAZARDS)hz[h].push(times.map(t=>{const v=byTime.get(t)?.[h];return v===undefined?null:v;}));
  offsets.push(Number.isFinite(loc.latitude)?Math.round(kmBetween(points[k].latitude,points[k].longitude,loc.latitude,loc.longitude)*10)/10:null);
 });
 return {from_aest:fromAest,times,hz,grid_offset_km:offsets,max_grid_offset_km:Math.max(0,...offsets.filter(x=>x!==null))};
}

async function fetchModelGrid(model,points){
 const url=new URL('https://api.open-meteo.com/v1/forecast');
 const q={latitude:points.map(p=>p.latitude).join(','),longitude:points.map(p=>p.longitude).join(','),
  timezone:'Australia/Brisbane',forecast_days:'4',models:model,hourly:FIELDS.join(','),wind_speed_unit:'kmh',
  // Exact grid cells. Open-Meteo's default ("land") may swap in a neighbouring cell with a closer elevation,
  // which moved ECMWF points up to 28 km in the staging run; the map must stay on the model grid.
  cell_selection:'nearest'};
 for(const [k,x]of Object.entries(q))url.searchParams.set(k,x);
 // Scheduled only, never on a page request, so a longer wait is acceptable here.
 const r=await resilientJson(url.toString(),{timeoutMs:20000,retries:1,cacheTtl:1800,maxBytes:8000000});
 if(r.data?.error)throw new Error('Open-Meteo: '+String(r.data.reason||'error').slice(0,100));
 return {list:Array.isArray(r.data)?r.data:[r.data],fetched_utc:r.fetched_utc};
}

export function chunkPoints(chunk,points=gridPoints(),n=MAP_CHUNKS){
 const rows=Math.ceil(GRID.nlat/n);
 return points.filter(p=>p.row>=chunk*rows&&p.row<(chunk+1)*rows);
}
export async function ensureMapTables(db){
 await db.prepare('CREATE TABLE IF NOT EXISTS storm_map_chunks (model TEXT NOT NULL, run_init_utc TEXT NOT NULL, chunk INTEGER NOT NULL, fetched_utc TEXT NOT NULL, grid_json TEXT NOT NULL, data_json TEXT NOT NULL, PRIMARY KEY(model,run_init_utc,chunk))').run();
 await db.prepare('CREATE TABLE IF NOT EXISTS storm_map_built (id INTEGER PRIMARY KEY, from_aest TEXT NOT NULL, runs_key TEXT NOT NULL, built_utc TEXT NOT NULL, map_json TEXT NOT NULL)').run();
}
// Stored chunk rows → per model: the newest complete run (all bands), merged into one grid, and any
// run still being filled. Pure, exported for tests.
export function assembleStored(rows){
 const gridKey=JSON.stringify(GRID),byModel={};
 for(const r of rows){if(r.grid_json!==gridKey)continue;((byModel[r.model]??={})[r.run_init_utc]??=[]).push(r);}
 const out={};
 for(const [model,runs] of Object.entries(byModel)){
  const keys=Object.keys(runs).sort().reverse();
  const complete=keys.find(k=>new Set(runs[k].map(r=>r.chunk)).size===MAP_CHUNKS);
  const pending=keys.find(k=>k>(complete||'')&&new Set(runs[k].map(r=>r.chunk)).size<MAP_CHUNKS)||null;
  const entry={pending_run:pending,pending_chunks:pending?runs[pending].map(r=>r.chunk).sort():[]};
  if(complete){
   const parts=runs[complete].sort((a,b)=>a.chunk-b.chunk).map(r=>typeof r.data_json==='string'?JSON.parse(r.data_json):r.data_json);
   const points=gridPoints(),hz=Object.fromEntries(HAZARDS.map(h=>[h,new Array(points.length).fill(null)]));
   const offsets=new Array(points.length).fill(null);
   for(const d of parts)d.point_index.forEach((k,j)=>{
    const idx=new Map(d.times.map((t,i)=>[t,i]));
    for(const h of HAZARDS)hz[h][k]={idx,v:d.hz[h][j]};
    offsets[k]=d.grid_offset_km[j];
   });
   Object.assign(entry,{run_init_utc:complete,fetched_utc:runs[complete].map(r=>r.fetched_utc).sort()[0],hz,
    max_grid_offset_km:Math.max(0,...offsets.filter(x=>x!==null)),complete:true});
  }
  out[model]=entry;
 }
 return out;
}
// The next (model, band) to fetch, or null. A new run starts only when it is newer than the complete one
// and that one is at least MAP_REFRESH_MIN_HOURS old; an unfinished run is finished first. Pure.
export function pickRefresh(assembled,runs,nowMs){
 const cands=[];
 Object.keys(MAP_MODELS).forEach((m,i)=>{
  const a=assembled[m]||{},latest=runs[i]?.run_init_utc||null;
  if(a.pending_run){
   // The provider has moved past the run being fetched: a band fetched now would hold the newer run's data under the
   // older run's label, mixing two runs in one map. Start the newer run instead; the unfinished older one is dropped.
   if(latest&&latest>a.pending_run){cands.push({model:m,run:latest,chunk:0,priority:0,restart:a.pending_run});return;}
   const missing=[...Array(MAP_CHUNKS).keys()].find(c=>!a.pending_chunks.includes(c));
   cands.push({model:m,run:a.pending_run,chunk:missing,priority:0});return;
  }
  if(!latest)return; // run time unknown: do not fetch blind
  if(!a.complete){cands.push({model:m,run:latest,chunk:0,priority:1});return;}
  const age=(nowMs-Date.parse(a.fetched_utc))/MS_H;
  if(latest>a.run_init_utc&&age>=MAP_REFRESH_MIN_HOURS)cands.push({model:m,run:latest,chunk:0,priority:2,age});
 });
 cands.sort((x,y)=>x.priority-y.priority||(y.age||0)-(x.age||0));
 return cands[0]||null;
}
async function readChunks(db){
 return (await db.prepare('SELECT model,run_init_utc,chunk,fetched_utc,grid_json,data_json FROM storm_map_chunks').all()).results||[];
}
// Scheduled every 10 minutes (own trigger): rebuild the stored map when the hour has moved on or a model's
// complete run changed, otherwise fetch one band of one model. Old runs are pruned once a newer one is complete.
export async function refreshStormMap(env,{nowMs=Date.now(),towns=[]}={}){
 const db=env?.WEATHER_DB;if(!db)return {status:'no_storage'};
 await ensureMapTables(db);
 const rows=await readChunks(db);
 const assembled=assembleStored(rows);
 const hour=aestHour(nowMs);
 const built=await db.prepare('SELECT from_aest,runs_key FROM storm_map_built WHERE id=1').first();
 const anyComplete=Object.values(assembled).some(a=>a.complete);
 // Rebuild when the hour moves on or a model's complete run changes (so a finished run shows straight away).
 const runsKey=JSON.stringify(Object.keys(MAP_MODELS).map(m=>assembled[m]?.run_init_utc||null));
 if(anyComplete&&(built?.from_aest!==hour||built?.runs_key!==runsKey)){
  const map=buildStormMap({assembled,nowMs,towns});
  await db.prepare('INSERT OR REPLACE INTO storm_map_built(id,from_aest,runs_key,built_utc,map_json) VALUES(1,?,?,?,?)').bind(hour,runsKey,new Date(nowMs).toISOString(),JSON.stringify(map)).run();
  return {status:'built',from_aest:hour,map_status:map.status};
 }
 const runs=await Promise.all(Object.keys(MAP_MODELS).map(m=>runInfo(m,nowMs).catch(()=>null)));
 const pick=pickRefresh(assembled,runs,nowMs);
 if(!pick)return {status:'up_to_date'};
 const all=gridPoints(),pts=chunkPoints(pick.chunk,all);
 try{
  const f=await fetchModelGrid(pick.model,pts);
  const a=analyseModelGrid(f.list,pts,hour);
  a.point_index=pts.map(p=>p.k);
  if(pick.restart)await db.prepare('DELETE FROM storm_map_chunks WHERE model=? AND run_init_utc=?').bind(pick.model,pick.restart).run();
  await db.prepare('INSERT OR REPLACE INTO storm_map_chunks(model,run_init_utc,chunk,fetched_utc,grid_json,data_json) VALUES(?,?,?,?,?,?)')
   .bind(pick.model,pick.run,pick.chunk,f.fetched_utc,JSON.stringify(GRID),JSON.stringify(a)).run();
  // Prune: keep only the newest complete run and anything newer.
  const after=assembleStored([...rows.filter(r=>!(r.model===pick.model&&r.run_init_utc===pick.run&&r.chunk===pick.chunk)&&!(pick.restart&&r.model===pick.model&&r.run_init_utc===pick.restart)),
   {model:pick.model,run_init_utc:pick.run,chunk:pick.chunk,fetched_utc:f.fetched_utc,grid_json:JSON.stringify(GRID),data_json:a}]);
  const keep=after[pick.model]?.run_init_utc;
  if(keep)await db.prepare('DELETE FROM storm_map_chunks WHERE model=? AND run_init_utc<?').bind(pick.model,keep).run();
  return {status:'fetched',model:pick.model,run_init_utc:pick.run,chunk:pick.chunk,max_grid_offset_km:a.max_grid_offset_km,...(pick.restart?{abandoned_run:pick.restart}:{})};
 }catch(e){return {status:'error',model:pick.model,chunk:pick.chunk,error:msg(e)};}
}

// Combine the assembled model runs into map periods. Pure, exported for tests.
export function buildStormMap({assembled,nowMs,towns=[]}){
 const fromAest=aestHour(nowMs),toAest=addH(fromAest,MAP_HOURS);
 const times=Array.from({length:MAP_HOURS},(_,k)=>addH(fromAest,k));
 const points=gridPoints(),P=points.length;
 const models=Object.entries(MAP_MODELS).map(([model,label])=>{
  const a=assembled[model];
  const pending=a?.pending_run?{refreshing_to_run:a.pending_run,refresh_bands_done:a.pending_chunks.length+' of '+MAP_CHUNKS}:{};
  if(!a?.complete)return {model,label,used:false,reason:a?.pending_run?'first run still being fetched':'not fetched yet',...pending};
  const runAge=(nowMs-Date.parse(a.run_init_utc))/MS_H;
  const base={model,label,run_init_utc:a.run_init_utc,fetched_utc:a.fetched_utc,run_age_hours:Math.round(runAge*10)/10,max_grid_offset_km:a.max_grid_offset_km,...pending};
  if(runAge>MAP_STALE_HOURS)return {...base,used:false,reason:'run older than '+MAP_STALE_HOURS+' h'};
  // Per hazard → per point → values on the map's hourly timeline (null where the run has no such hour).
  const series=Object.fromEntries(HAZARDS.map(h=>[h,points.map(pt=>{const e=a.hz[h][pt.k];return e?times.map(t=>{const i=e.idx.get(t);return i===undefined?null:e.v[i];}):times.map(()=>null);})]));
  if(series.development.every(row=>row[0]===null))return {...base,used:false,reason:'stored hours do not reach the current hour'};
  return {...base,used:true,series};
 });
 const used=models.filter(m=>m.used);
 // Consensus at each point and valid hour: second-highest of the models that have that hour.
 const cons=Object.fromEntries(HAZARDS.map(h=>[h,points.map((_,k)=>times.map((_,i)=>combineModels(used.map(m=>m.series[h][k][i]))))]));
 const defs=[];
 for(const b of [...new Set(times.map(blockOf))]){
  const from=b<fromAest?fromAest:b,to=addH(b,6)>toAest?toAest:addH(b,6);
  defs.push({id:'b'+b,kind:'block',label:blockLabel(b),from_aest:from,to_aest:to});
 }
 for(const d of [...new Set(times.map(t=>t.slice(0,10)))].slice(0,2)){
  const from=d+'T00:00'<fromAest?fromAest:d+'T00:00',to=addH(d+'T00:00',24)>toAest?toAest:addH(d+'T00:00',24);
  defs.push({id:'d'+d,kind:'day',label:new Date(Date.parse(d+'T00:00:00Z')).toLocaleDateString('en-AU',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'}),from_aest:from,to_aest:to});
 }
 const periods=defs.map(p=>{
  const i0=times.findIndex(t=>t>=p.from_aest),i1=times.findIndex(t=>t>=p.to_aest);
  return {...p,a:i0,b:i1<0?times.length:i1};
 }).filter(p=>p.a>=0&&p.b-p.a>=2).map(({a,b,...p})=>{
  const out={...p,from_utc:utcOf(p.from_aest),to_utc:utcOf(p.to_aest),hours:b-a,levels:{},models_at_or_above:{},per_model:{}};
  for(const m of used)out.per_model[m.label]={};
  for(const h of HAZARDS){
   const lv=new Array(P),agree=new Array(P);
   const pm=used.map(m=>{const arr=new Array(P);for(let k=0;k<P;k++)arr[k]=persistentLevel(m.series[h][k].slice(a,b));out.per_model[m.label][h]=arr;return arr;});
   for(let k=0;k<P;k++){
    lv[k]=persistentLevel(cons[h][k].slice(a,b));
    agree[k]=lv[k]===null||lv[k]<1?null:pm.filter(arr=>arr[k]!==null&&arr[k]>=lv[k]).length;
   }
   out.levels[h]=lv;out.models_at_or_above[h]=agree;
  }
  out.models_reporting=points.map((_,k)=>used.filter(m=>m.series.development[k].slice(a,b).some(x=>x!==null)).length);
  return out;
 });
 return {
  status:used.length===3?'ok':used.length?'partial':'unavailable',
  version:MAP_VERSION,generated_utc:new Date(nowMs).toISOString(),
  window:{from_aest:fromAest,to_aest:toAest,from_utc:utcOf(fromAest),to_utc:utcOf(toAest)},
  grid:{...GRID,points:points.map(p=>[p.latitude,p.longitude]),spacing_km_approx:Math.round(GRID.step*111)},
  hazards:HAZARDS,level_labels:[0,1,2,3].map(levelLabel),
  models:models.map(({series,...m})=>m),
  periods,
  towns:towns.map(t=>({...t,grid_index:nearestPoint(t.latitude,t.longitude)})),
  method:['Same ingredients, thresholds, 2-hour persistence and model consensus (second-highest of the models available at that hour) as the severe assessment.',
   'Models are combined only at the same grid point and valid hour. Each point is an exact ECMWF grid point; GFS (seamless, as on the Severe tab) and ICON use their nearest cell, with the largest offset listed per model.',
   'Grid points are about '+Math.round(GRID.step*111)+' km apart. Shading between them is interpolated and does not resolve local detail such as the escarpment or individual storms.'],
  notes:['Experimental thunderstorm-environment guidance from model ingredients. It is not a forecast that storms will occur, not a probability, and not a warning.',
   'Official BOM warnings always take precedence.'],
  attribution:'Model data © Open-Meteo.com (CC BY 4.0) from ECMWF, NOAA and DWD. Base map © OpenStreetMap contributors.'
 };
}

const BUILT_MAX_HOURS=2;
export async function stormMap(env,{nowMs=Date.now(),towns=[]}={}){
 const db=env?.WEATHER_DB;
 if(!db)return {status:'unavailable',reason:'Map storage is not configured.'};
 try{
  await ensureMapTables(db);
  const built=await db.prepare('SELECT from_aest,built_utc,map_json FROM storm_map_built WHERE id=1').first();
  if(built&&(nowMs-Date.parse(built.from_aest+':00+10:00'))/MS_H<BUILT_MAX_HOURS)return {...JSON.parse(built.map_json),served:'stored',built_utc:built.built_utc};
  const assembled=assembleStored(await readChunks(db));
  if(!Object.values(assembled).some(a=>a.complete))return {status:'building',reason:'The first map is being built by the scheduled job (about 40 minutes for all models). Check back soon.',
   models:Object.entries(MAP_MODELS).map(([m,label])=>({model:m,label,refresh_bands_done:(assembled[m]?.pending_chunks?.length||0)+' of '+MAP_CHUNKS}))};
  return {...buildStormMap({assembled,nowMs,towns}),served:'built_on_request'};
 }catch(e){return {status:'unavailable',reason:msg(e)};}
}
