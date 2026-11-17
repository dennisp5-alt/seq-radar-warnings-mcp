// Data layer: reads the weather engine's public read-only API (service binding ENGINE, or the public URL if
// the binding is missing), caches one combined snapshot per area at the edge, and keeps a last-good copy
// so a slow upstream never blanks the page. Visitors never trigger more than one upstream refresh per area
// per CACHE_FRESH_S at each Cloudflare location.
export const ENGINE_URL='https://seq-radar-warnings-mcp.dennisp5.workers.dev';
export const AREAS=Object.freeze({
 toowoomba:{label:'Toowoomba',region:'Darling Downs',station:'toowoomba',radar:'toowoomba'},
 brisbane:{label:'Brisbane',region:'Greater Brisbane',station:'brisbane',radar:'brisbane'},
 mooloolah:{label:'Mooloolah Valley',region:'Sunshine Coast hinterland',station:'sunshine',stationNote:'Sunshine Coast Airport station',radar:'sunshine'},
 kingaroy:{label:'Kingaroy',region:'South Burnett',station:'kingaroy',radar:'kingaroy'},
 warwick:{label:'Warwick',region:'Southern Downs',station:'warwick',radar:'warwick'}
});
export const CACHE_FRESH_S=300;     // a snapshot younger than this is served without asking the engine
export const CACHE_KEEP_S=86400;    // last-good copy, shown with its age when the engine is unavailable
export const UPSTREAM_TIMEOUT_MS=9000;
export const SNAPSHOT_VERSION=3;

export async function engineJson(env,path,{timeoutMs=UPSTREAM_TIMEOUT_MS}={}){
 const ctrl=new AbortController(),t=setTimeout(()=>ctrl.abort(),timeoutMs);
 const started=Date.now();
 try{
  const init={headers:{accept:'application/json'},signal:ctrl.signal};
  const r=env?.ENGINE?await env.ENGINE.fetch('https://engine.internal'+path,init):await fetch(ENGINE_URL+path,init);
  if(!r.ok)return {ok:false,status:r.status,ms:Date.now()-started,error:'HTTP '+r.status};
  return {ok:true,data:await r.json(),ms:Date.now()-started};
 }catch(e){return {ok:false,ms:Date.now()-started,error:e?.name==='AbortError'?'timed out after '+timeoutMs/1000+' s':String(e?.message||e).slice(0,120)};}
 finally{clearTimeout(t);}
}

// Everything the home page needs for one area, fetched in parallel. Each part may fail on its own.
export async function fetchSnapshot(env,area,nowMs=Date.now()){
 const a=AREAS[area];
 const [glance,obs,severe,warnings,accuracy,radar]=await Promise.all([
  engineJson(env,'/api/glance?area='+area),
  engineJson(env,'/api/observations?station='+a.station),
  engineJson(env,'/api/severe?area='+area),
  engineJson(env,'/api/warnings?area='+(area==='mooloolah'?'sunshine':area)),
  engineJson(env,'/api/accuracy?area=toowoomba',{timeoutMs:6000}),
  engineJson(env,'/api/radar',{timeoutMs:5000})
 ]);
 const pick=x=>x.ok?x.data:null;
 return {v:SNAPSHOT_VERSION,area,fetched_utc:new Date(nowMs).toISOString(),
  glance:pick(glance),obs:pick(obs),severe:pick(severe),warnings:pick(warnings),accuracy:pick(accuracy),
  radar:radar.ok?{status:radar.data.status,newest_utc:radar.data.frames?.at(-1)?.time_utc??null,age_min:radar.data.newest_frame_age_minutes??null}:null,
  sources:{glance:meta(glance),observations:meta(obs),severe:meta(severe),warnings:meta(warnings),accuracy:meta(accuracy),radar:meta(radar)}};
}
const meta=x=>({ok:x.ok,ms:x.ms,error:x.ok?null:x.error});
// The forecast is usable only if the glance arrived with a dated today section.
export const usable=s=>!!(s&&s.glance&&s.glance.today&&s.glance.status!=='unavailable');

const keyFor=(area,kind)=>new Request('https://stormdesk.cache/v'+SNAPSHOT_VERSION+'/'+kind+'/'+area);
async function cacheGet(cache,req){try{const r=await cache?.match(req);return r?await r.json():null;}catch{return null;}}
async function cachePut(cache,req,obj,ttl){try{await cache?.put(req,new Response(JSON.stringify(obj),{headers:{'content-type':'application/json','cache-control':'public, max-age='+ttl}}));}catch{}}

// Fresh snapshot → served as is. Otherwise refresh; if the refresh is not usable, the last good snapshot
// is served and marked stale with its age; with nothing usable, the page shows an explicit unavailable state.
export async function getSnapshot(env,ctx,area,{nowMs=Date.now(),cache=globalThis.caches?.default}={}){
 const fresh=await cacheGet(cache,keyFor(area,'fresh'));
 if(fresh&&usable(fresh))return {...fresh,cache:'fresh'};
 const last=await cacheGet(cache,keyFor(area,'last-good'));
 // A recent last-good copy is served at once and refreshed in the background, so no visitor waits.
 if(last&&usable(last)&&nowMs-Date.parse(last.fetched_utc)<15*60000&&ctx?.waitUntil){
  ctx.waitUntil(refresh(env,area,nowMs,cache));
  return {...last,cache:'refreshing'};
 }
 const snap=await refresh(env,area,nowMs,cache);
 if(usable(snap))return {...snap,cache:'new'};
 if(last&&usable(last))return {...last,cache:'stale',stale_reason:summariseFailure(snap),stale_age_min:Math.round((nowMs-Date.parse(last.fetched_utc))/60000)};
 return {...snap,cache:'unavailable'};
}
async function refresh(env,area,nowMs,cache){
 const snap=await fetchSnapshot(env,area,nowMs);
 if(usable(snap)){
  await Promise.all([cachePut(cache,keyFor(area,'fresh'),snap,CACHE_FRESH_S),cachePut(cache,keyFor(area,'last-good'),snap,CACHE_KEEP_S)]);
 }
 return snap;
}
export function summariseFailure(s){
 const bad=Object.entries(s?.sources||{}).filter(([,m])=>!m.ok).map(([k,m])=>k+': '+m.error);
 return bad.length?bad.join('; '):'forecast unavailable';
}
