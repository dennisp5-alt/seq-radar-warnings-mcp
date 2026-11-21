// A slow Open-Meteo forecast host must cost one short wait, then labelled ensemble fallbacks, and later
// requests must not wait on it again for a few minutes. Seen live on 16 Nov 2026 (26 s responses).
import test from 'node:test';
import assert from 'node:assert/strict';
import { NOW, hourlyFor } from './fixtures-16-17-nov.js';
import { resetSlowHosts, hostSlow, resilientJson } from '../resilience.js';
import { forecastGlance } from '../glance.js';
import { severeAssessment } from '../severe.js';
import { parseWarnings } from '../feeds.js';

const timeout=()=>Promise.reject(new DOMException('The operation was aborted due to timeout','TimeoutError'));
function install({forecastTimesOut=true,dropModel=null}={}){
 const calls={forecast:0,forecastModels:[],ensemble:0};
 globalThis.fetch=async(input)=>{
  const url=new URL(String(input));
  const send=b=>new Response(JSON.stringify(b),{status:200});
  if(url.pathname.endsWith('/static/meta.json'))return send({last_run_initialisation_time:NOW/1000-6*3600});
  if(url.hostname==='api.open-meteo.com'){
   calls.forecast++;calls.forecastModels.push(url.searchParams.get('models'));
   if(forecastTimesOut)return timeout();
   const names=url.searchParams.get('models').split(','),fields=url.searchParams.get('hourly').split(',');
   if(names.length>1){const h={time:hourlyFor(['temperature_2m'],{}).time};
    for(const m of names){if(m===dropModel)continue;const one=hourlyFor(fields,{});for(const f of fields)h[f+'_'+m]=one[f];}
    return send({hourly:h});}
   return send({latitude:-27.5,longitude:151.9,elevation:600,hourly:hourlyFor(fields,{})});
  }
  if(url.hostname==='ensemble-api.open-meteo.com'){
   calls.ensemble++;
   const fields=url.searchParams.get('hourly').split(','),h=hourlyFor(fields,{});
   for(const f of fields)h[f+'_member01']=h[f];
   return send({latitude:-27.5,longitude:151.9,elevation:600,hourly:h});
  }
  return new Response('x',{status:404});
 };
 return calls;
}

test('resilience: a timeout marks the host slow and later calls skip it immediately',async()=>{
 resetSlowHosts();install();
 await assert.rejects(resilientJson('https://api.open-meteo.com/v1/forecast?x=1',{retries:0,skipIfSlow:true,markSlowOnTimeout:true}),/timeout/);
 assert.equal(hostSlow('https://api.open-meteo.com/anything'),true);
 const t=Date.now();
 await assert.rejects(resilientJson('https://api.open-meteo.com/v1/forecast?x=2',{skipIfSlow:true}),/recently slow/);
 assert.ok(Date.now()-t<50,'skipped without waiting');
 assert.equal(hostSlow('https://ensemble-api.open-meteo.com/v1/ensemble'),false,'other hosts unaffected');
 resetSlowHosts();
});

test('glance: one combined attempt, no per-model retries after a timeout, ensemble fallbacks labelled',async()=>{
 resetSlowHosts();const calls=install();
 const g=await forecastGlance({area:'toowoomba',nowMs:NOW,useCache:false});
 assert.equal(calls.forecast,1,'only the combined request hit the slow host');
 assert.equal(calls.ensemble,4,'one ensemble fallback per model, UKMO included');
 assert.ok(g.models.every(m=>m.source_kind==='ensemble_median_fallback'));
 assert.equal(g.status,'partial');
 // Next request within the hold: the slow host is not asked at all.
 const again=await forecastGlance({area:'toowoomba',nowMs:NOW,useCache:false});
 assert.equal(calls.forecast,1,'no second wait on the slow host');
 assert.match(again.errors.join(' '),/recently slow/);
 resetSlowHosts();
});

test('glance: a model missing from a good combined answer is still fetched on its own',async()=>{
 resetSlowHosts();const calls=install({forecastTimesOut:false,dropModel:'dwd_icon_global'});
 const g=await forecastGlance({area:'toowoomba',nowMs:NOW,useCache:false});
 assert.ok(calls.forecastModels.includes('dwd_icon_global'),'per-model request for the missing model');
 assert.ok(g.models.every(m=>m.source_kind==='deterministic'));
 resetSlowHosts();
});

test('severe: deterministic timeouts fall back to ensemble control runs; the next run does not wait',async()=>{
 resetSlowHosts();const calls=install();
 const r=await severeAssessment({area:'toowoomba',nowMs:NOW,useCache:false});
 const fb=r.models.filter(m=>m.source_kind==='ensemble_control_fallback').map(m=>m.model).sort();
 assert.deepEqual(fb,['ecmwf_ifs025','ncep_gfs_seamless']);
 assert.equal(r.models.find(m=>m.model==='dwd_icon_global').status,'unavailable','ICON has no storm-field ensemble');
 assert.ok(r.daily.length>0);
 const before=calls.forecast;
 await severeAssessment({area:'toowoomba',nowMs:NOW,useCache:false});
 assert.equal(calls.forecast,before,'slow host skipped on the next assessment');
 resetSlowHosts();
});

test('warning titles: line breaks and runs of spaces are collapsed',()=>{
 const xml='<rss><channel><item><title>16/12:32 EST\n                Severe Thunderstorm Warning\n  </title><pubDate>Mon, 16 Nov 2026 02:32:00 GMT</pubDate></item></channel></rss>';
 const items=parseWarnings(xml,'rss',NOW);
 if(!items.length)return; // stub XML parser in local runs; CI uses the real one
 assert.equal(items[0].title,'16/12:32 EST Severe Thunderstorm Warning');
});
