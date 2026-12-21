// Read-only upstream requests with capped timeouts and retryable errors.
// Designed for Cloudflare Workers Free; no durable cache or paid service required.
const RETRYABLE=new Set([408,425,429,500,502,503,504]);
// Some providers, BOM among them, refuse requests that do not say what they are.
export const USER_AGENT='SEQWeatherIntelligence/0.7 (personal non-commercial weather tool; +https://github.com/dennisp5-alt)';
const sleep=(ms)=>new Promise(resolve=>setTimeout(resolve,ms));
// A request that just timed out is skipped for a few minutes (per Worker isolate), so a slow upstream
// costs one wait, not one per request. Callers opt in; fallbacks (e.g. ensembles) still run.
// Since 0.19.1 the hold is per request kind (slowKey), not per host: before, one slow multi-point severe
// request for one model marked all of api.open-meteo.com slow, so At a Glance and the other severe models
// skipped straight to ensemble fallbacks (or "unavailable" for ICON and UKMO, which have none) for 5 minutes.
export const SLOW_HOLD_MS=5*60000;
const slowUntil=new Map();
const hostOf=u=>{try{return new URL(u).host;}catch{return String(u);}};
const keyOf=(url,slowKey)=>hostOf(url)+(slowKey?'|'+slowKey:'');
export const isTimeout=e=>/timeout|timed out|aborted|skipped: recently slow/i.test(String(e?.message||e));
export function hostSlow(url,now=Date.now(),slowKey=null){return (slowUntil.get(keyOf(url,slowKey))||0)>now;}
export function markSlow(url,now=Date.now(),slowKey=null){slowUntil.set(keyOf(url,slowKey),now+SLOW_HOLD_MS);}
export function resetSlowHosts(){slowUntil.clear();}

// What kind of upstream failure an error message describes, for diagnostics (never changes behaviour).
export function failureKind(e){
 const m=String(e?.message||e||'');
 if(/skipped: recently slow/i.test(m))return 'skipped_after_recent_timeout';
 if(/HTTP 429/.test(m))return 'rate_limited_429';
 if(/timeout|timed out|aborted/i.test(m))return 'timeout';
 if(/HTTP 5\d\d/.test(m))return 'server_error_5xx';
 if(/HTTP \d{3}/.test(m))return 'http_error';
 if(/safety limit/i.test(m))return 'response_too_large';
 if(/JSON|Unexpected token|parse/i.test(m))return 'bad_response';
 return m?'other':null;
}

// Short in-isolate reuse of a result, so one request does not fetch the same feed twice (for example the
// snapshot's sections and its health checks). Concurrent callers share the in-flight read. Only a fully
// successful result is kept (status "ok", or "feed_retrieved" for the warning feeds): partial, stale,
// unavailable or rejected results are dropped as soon as they resolve, so the next call reads again.
// Per-isolate only; edge caching still applies to the upstream fetch itself.
export const REUSABLE_STATUSES=Object.freeze(['ok','feed_retrieved']);
const shortMemo=new Map();
export function reuseFor(key,ttlMs,fn,now=Date.now()){
 const hit=shortMemo.get(key);
 if(hit&&hit.until>now)return hit.promise;
 const promise=Promise.resolve().then(fn);
 const entry={until:now+ttlMs,promise};
 shortMemo.set(key,entry);
 // Remove only this entry (a newer read for the same key may already have replaced it).
 const drop=()=>{if(shortMemo.get(key)===entry)shortMemo.delete(key);};
 promise.then(v=>{if(!REUSABLE_STATUSES.includes(v?.status))drop();},drop);
 if(shortMemo.size>64)for(const [k,v] of shortMemo)if(v.until<=now)shortMemo.delete(k);
 return promise;
}
export function resetReuse(){shortMemo.clear();}
function safeError(e){
 return String(e?.message||e||'unknown upstream error').replace(/\s+/g,' ').slice(0,240);
}
// Scheduled archive jobs pass maxPauseMs (honour a longer Retry-After) and jitter (spread retries so two
// jobs that failed together do not retry together). Interactive defaults are unchanged.
export function retryPause(e,attempt,{maxPauseMs=950,jitter=false,random=Math.random}={}){
 const ra=e?.retryAfter!==undefined&&e.retryAfter!==null&&Number.isFinite(Number(e.retryAfter))?Number(e.retryAfter)*1000:null;
 const scheduled=maxPauseMs>950;
 // Interactive (default): exactly the previous pauses. Scheduled: Retry-After when given, else 2 s, 4 s, …
 const base=ra!==null?Math.max(100,ra):scheduled?2000*Math.pow(2,attempt-1):Math.min(700,180+200*(attempt-1));
 const capped=Math.min(maxPauseMs,base);
 return Math.round(jitter?capped*(0.75+0.5*random()):capped);
}
// Usage metering (owner request, 5 Dec 2026): index.js registers a recorder that counts every upstream attempt
// (tag, status, Cloudflare cache status) so actual weighted Open-Meteo use is measured, not estimated.
let recorder=null;
export function setUpstreamRecorder(fn){recorder=typeof fn==='function'?fn:null;}
const record=x=>{try{recorder?.(x);}catch{}};
export async function resilientJson(url,{timeoutMs=9500,retries=1,cacheTtl=180,maxBytes=1800000,skipIfSlow=false,markSlowOnTimeout=false,slowKey=null,maxPauseMs=950,jitter=false,usageTag=null,noRetryOn429=false}={}){
 const start=Date.now();let last;
 if(skipIfSlow&&hostSlow(url,Date.now(),slowKey)){
  const err=new Error('Weather upstream skipped: recently slow ('+hostOf(url)+(slowKey?' '+slowKey:'')+' timed out in the last '+SLOW_HOLD_MS/60000+' min)');
  err.source_url=new URL(url).origin;err.skipped=true;err.kind='skipped_after_recent_timeout';
  throw err;
 }
 for(let attempt=1;attempt<=retries+1;attempt++){
  try{
   const response=await fetch(url,{
     headers:{accept:'application/json','user-agent':USER_AGENT},
     signal:AbortSignal.timeout(timeoutMs),
     cf:{cacheEverything:true,cacheTtl}
   });
   record({url,tag:usageTag,status:response.status,cache_status:response.headers.get('cf-cache-status')||'none'});
   if(!response.ok){
     const err=new Error('Upstream HTTP '+response.status);
     err.retryable=RETRYABLE.has(response.status);
     err.status=response.status;
     if(response.status===429){err.retryAfter=response.headers.get('retry-after');if(noRetryOn429)err.retryable=false;}
     throw err;
   }
   const length=Number(response.headers.get('content-length')||0);
   if(length>maxBytes)throw Object.assign(new Error('Response exceeds safety limit'),{retryable:false});
   const text=await response.text();
   if(text.length>maxBytes)throw Object.assign(new Error('Response exceeds safety limit'),{retryable:false});
   const data=JSON.parse(text);
   // cf-cache-status: HIT means Cloudflare's edge answered without reaching the upstream (audited, not assumed).
   return {data,attempts:attempt,latency_ms:Date.now()-start,fetched_utc:new Date().toISOString(),cache_status:response.headers.get('cf-cache-status')||'none'};
  }catch(e){
    last=e;
    if(!/^Upstream HTTP|safety limit/.test(String(e?.message)))record({url,tag:usageTag,status:0,cache_status:'none'}); // network error or timeout
    if(e.retryable===false||attempt>retries)break;
    // Brief bounded retry; never an unlimited retry loop or silent failure.
    await sleep(retryPause(e,attempt,{maxPauseMs,jitter}));
  }
 }
 if(markSlowOnTimeout&&isTimeout(last))markSlow(url,Date.now(),slowKey);
 const err=new Error('Weather upstream unavailable after '+(retries+1)+' attempts: '+safeError(last));
 err.source_url=new URL(url).origin;err.kind=failureKind(last);err.elapsed_ms=Date.now()-start;
 err.upstream_status=last?.status??null;err.retry_after=last?.retryAfter??null;
 throw err;
}

// Fast upstream probes only: these checks never claim that individual forecast runs are complete.
export async function modelApiHealth(){
 const checked_utc=new Date().toISOString();
 const main='https://api.open-meteo.com/v1/forecast?latitude=-27.56&longitude=151.95&current=temperature_2m&timezone=Australia%2FBrisbane';
 const ensemble='https://ensemble-api.open-meteo.com/v1/ensemble?latitude=-27.56&longitude=151.95&models=ncep_gefs_seamless&hourly=precipitation&forecast_days=1&timezone=Australia%2FBrisbane';
 let mainError;
 try{
  const response=await resilientJson(main,{timeoutMs:4500,retries:0,cacheTtl:480,maxBytes:100000});
  const temp=response.data?.current?.temperature_2m;
  if(temp===undefined||temp===null||!Number.isFinite(Number(temp)))throw new Error('Modelled current temperature missing');
  return {status:'api_reachable',checked_utc,source_attempts:response.attempts,
   source_latency_ms:response.latency_ms,sample_time:response.data?.current?.time||null,
   note:'The deterministic API responded. This does not confirm each ECMWF/GFS/ICON forecast is complete.'};
 }catch(e){mainError=String(e?.message||e).slice(0,120);}
 try{
  const response=await resilientJson(ensemble,{timeoutMs:7500,retries:0,cacheTtl:480,maxBytes:500000});
  const h=response.data?.hourly;
  if(!Array.isArray(h?.time)||!Object.keys(h).some(k=>/^precipitation_member\d+$/.test(k)))
    throw new Error('Ensemble response incomplete');
  return {status:'degraded_ensemble_available',checked_utc,main_api_error:mainError,
   source_latency_ms:response.latency_ms,ensemble_model:'ncep_gefs_seamless',
   note:'Standard forecast endpoint failed, but ensemble endpoint responded. Forecast can use labelled ensemble-median fallbacks. This is not a check of all model runs.'};
 }catch(e){
  return {status:'unavailable',checked_utc,main_api_error:mainError,
   ensemble_api_error:String(e?.message||e).slice(0,120),
   error:'Both lightweight Open-Meteo checks failed. Do not interpret missing forecast data as an all-clear.'};
 }
}
