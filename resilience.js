// Read-only upstream requests with capped timeouts and retryable errors.
// Designed for Cloudflare Workers Free; no durable cache or paid service required.
const RETRYABLE=new Set([408,425,429,500,502,503,504]);
// Some providers, BOM among them, refuse requests that do not say what they are.
export const USER_AGENT='SEQWeatherIntelligence/0.7 (personal non-commercial weather tool; +https://github.com/dennisp5-alt)';
const sleep=(ms)=>new Promise(resolve=>setTimeout(resolve,ms));
// A host that just timed out is skipped for a few minutes (per Worker isolate), so a slow upstream
// costs one wait, not one per request. Callers opt in; fallbacks (e.g. ensembles) still run.
export const SLOW_HOLD_MS=5*60000;
const slowUntil=new Map();
const hostOf=u=>{try{return new URL(u).host;}catch{return String(u);}};
export const isTimeout=e=>/timeout|timed out|aborted|skipped: recently slow/i.test(String(e?.message||e));
export function hostSlow(url,now=Date.now()){return (slowUntil.get(hostOf(url))||0)>now;}
export function markSlow(url,now=Date.now()){slowUntil.set(hostOf(url),now+SLOW_HOLD_MS);}
export function resetSlowHosts(){slowUntil.clear();}
function safeError(e){
 return String(e?.message||e||'unknown upstream error').replace(/\s+/g,' ').slice(0,240);
}
export async function resilientJson(url,{timeoutMs=9500,retries=1,cacheTtl=180,maxBytes=1800000,skipIfSlow=false,markSlowOnTimeout=false}={}){
 const start=Date.now();let last;
 if(skipIfSlow&&hostSlow(url)){
  const err=new Error('Weather upstream skipped: recently slow ('+hostOf(url)+' timed out in the last '+SLOW_HOLD_MS/60000+' min)');
  err.source_url=new URL(url).origin;err.skipped=true;
  throw err;
 }
 for(let attempt=1;attempt<=retries+1;attempt++){
  try{
   const response=await fetch(url,{
     headers:{accept:'application/json','user-agent':USER_AGENT},
     signal:AbortSignal.timeout(timeoutMs),
     cf:{cacheEverything:true,cacheTtl}
   });
   if(!response.ok){
     const err=new Error('Upstream HTTP '+response.status);
     err.retryable=RETRYABLE.has(response.status);
     if(response.status===429)err.retryAfter=response.headers.get('retry-after');
     throw err;
   }
   const length=Number(response.headers.get('content-length')||0);
   if(length>maxBytes)throw Object.assign(new Error('Response exceeds safety limit'),{retryable:false});
   const text=await response.text();
   if(text.length>maxBytes)throw Object.assign(new Error('Response exceeds safety limit'),{retryable:false});
   const data=JSON.parse(text);
   return {data,attempts:attempt,latency_ms:Date.now()-start,fetched_utc:new Date().toISOString()};
  }catch(e){
    last=e;
    if(e.retryable===false||attempt>retries)break;
    // Brief bounded retry; never an unlimited retry loop or silent failure.
    const pause=e.retryAfter&&Number.isFinite(Number(e.retryAfter))?
      Math.min(950,Math.max(100,Number(e.retryAfter)*1000)):Math.min(700,180+200*(attempt-1));
    await sleep(pause);
  }
 }
 if(markSlowOnTimeout&&isTimeout(last))markSlow(url);
 const err=new Error('Weather upstream unavailable after '+(retries+1)+' attempts: '+safeError(last));
 err.source_url=new URL(url).origin;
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
