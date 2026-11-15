// Read-only upstream requests with capped timeouts and retryable errors.
// Designed for Cloudflare Workers Free; no durable cache or paid service required.
const RETRYABLE=new Set([408,425,429,500,502,503,504]);
const sleep=(ms)=>new Promise(resolve=>setTimeout(resolve,ms));
function safeError(e){
 return String(e?.message||e||'unknown upstream error').replace(/\s+/g,' ').slice(0,240);
}
export async function resilientJson(url,{timeoutMs=9500,retries=1,cacheTtl=180,maxBytes=1800000}={}){
 const start=Date.now();let last;
 for(let attempt=1;attempt<=retries+1;attempt++){
  try{
   const response=await fetch(url,{
     headers:{accept:'application/json'},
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
 const err=new Error('Weather upstream unavailable after '+(retries+1)+' attempts: '+safeError(last));
 err.source_url=new URL(url).origin;
 throw err;
}

export async function modelApiHealth(){
 const checked_utc=new Date().toISOString();
 const url='https://api.open-meteo.com/v1/forecast?latitude=-27.56&longitude=151.95&current=temperature_2m&timezone=Australia%2FBrisbane';
 try{
  const response=await resilientJson(url,{timeoutMs:5000,retries:1,cacheTtl:300,maxBytes:100000});
  const temp=response.data?.current?.temperature_2m;
  if(temp===undefined||temp===null||!Number.isFinite(Number(temp)))throw new Error('Missing modelled current temperature');
  return {status:'api_reachable',checked_utc,source_attempts:response.attempts,source_latency_ms:response.latency_ms,
   sample_time:response.data?.current?.time||null,
   note:'Checks Open-Meteo API reachability only; not individual ECMWF, GFS or ICON run completeness.'};
 }catch(e){return {status:'unavailable',checked_utc,error:String(e.message||e).slice(0,180)};}
}
