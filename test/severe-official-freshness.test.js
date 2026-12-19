// Official-warning freshness and partial feeds: the model assessment is reused for 10 minutes, but the
// official-warning part (text, phase, confidence note) follows the warnings feed on every request.
import test from 'node:test';
import assert from 'node:assert/strict';
import { severeAssessment, disclosureOfficialText } from '../severe.js';
import { QLD_CAP, BOM_RSS } from '../feeds.js';
import { resetReuse } from '../resilience.js';

const NOW=Date.UTC(2026,10,16,0,0);
const iso=ms=>new Date(ms).toISOString().replace('.000Z','+00:00');
const HOURS=72;
function hourly(fields,fn){const t0=Date.UTC(2026,10,15,14);const o={time:Array.from({length:HOURS},(_,h)=>new Date(t0+h*3600000).toISOString().slice(0,16))};for(const f of fields)o[f]=Array.from({length:HOURS},(_,h)=>fn(f,h));return o;}
// A strong afternoon storm environment in two models at the same hours (combined development 2 or more).
function value(f,h){const storm=h>=2&&h<=6;
 if(f.startsWith('cape'))return storm?2500:100; if(f.startsWith('convective_inhibition'))return 0; if(f.startsWith('lifted_index'))return storm?-6:2;
 if(f.startsWith('precipitation'))return storm?4:0; if(f.startsWith('dew_point_2m'))return storm?20:10; if(f.startsWith('temperature_2m'))return 30;
 if(f.startsWith('relative_humidity'))return 60; if(f.startsWith('wind_gusts'))return storm?70:20; if(f.startsWith('freezing_level'))return 4000;
 if(f.startsWith('geopotential_height_500'))return 5800; if(f.startsWith('temperature_500'))return storm?-12:-8; if(f.startsWith('temperature_700'))return 6;
 if(f.startsWith('temperature_850'))return 18; if(f.startsWith('wind_speed_500'))return 70; if(f.startsWith('wind_speed'))return 30;
 if(f.startsWith('wind_direction'))return 270; if(f.startsWith('cloud_cover'))return 50; if(f.startsWith('total_column'))return 35; return 0;}
// The feed parser judges expiry against the real clock, so the warning's times follow it.
const REAL=Date.now();
const STORM_CAP=`<?xml version="1.0"?><alerts><alert xmlns="urn:oasis:names:tc:emergency:cap:1.2"><identifier>t-1</identifier><sender>bom</sender>
<sent>${iso(REAL-600000)}</sent><status>Actual</status><msgType>Alert</msgType><scope>Public</scope><info><event>Severe Thunderstorm Warning</event>
<headline>Severe Thunderstorm Warning for people in Darling Downs and Granite Belt</headline><effective>${iso(REAL-600000)}</effective>
<expires>${iso(REAL+7200000)}</expires><description>Severe thunderstorms are likely in the Darling Downs and Granite Belt district.</description>
<area><areaDesc>Darling Downs and Granite Belt</areaDesc><geocode><valueName>AMOC-AreaCode</valueName><value>QLD_PW013</value></geocode></area></info></alert></alerts>`;
const EMPTY_CAP='<?xml version="1.0"?><alerts></alerts>';
let modelCalls=0, warnings={cap:null,rss:null};
function install(){modelCalls=0;globalThis.fetch=async(input)=>{const s=String(input),url=new URL(s);
 const send=(b,st=200)=>new Response(JSON.stringify(b),{status:st,headers:{'content-type':'application/json'}});
 if(s===QLD_CAP)return warnings.cap?new Response(warnings.cap,{status:200,headers:{'content-type':'application/xml'}}):new Response('down',{status:503});
 if(s===BOM_RSS)return warnings.rss?new Response(warnings.rss,{status:200,headers:{'content-type':'application/xml'}}):new Response('down',{status:503});
 if(url.pathname.endsWith('/static/meta.json'))return send({last_run_initialisation_time:NOW/1000-6*3600,last_run_availability_time:NOW/1000-3*3600});
 if(url.hostname==='api.open-meteo.com'){const m=url.searchParams.get('models');if(!['ecmwf_ifs025','ncep_gfs_seamless'].includes(m))return send({error:true},503);modelCalls++;
  const n=url.searchParams.get('latitude').split(',').length;const fields=url.searchParams.get('hourly').split(',');
  return send(Array.from({length:n},()=>({latitude:-27.5,longitude:151.9,elevation:600,hourly:hourly(fields,value)})));}
 return new Response('unavailable',{status:404});};}

test('partial feed failure is not reported as a completed check',()=>{
 const t=disclosureOfficialText({partial:true,feed_ok:true});
 assert.match(t,/one of the two BOM warning feeds could not be read, so a warning may be missing\. Check BOM directly/);
 assert.match(disclosureOfficialText({partial:true,regional:true}),/current for this district/);
 assert.match(disclosureOfficialText({partial:true,active:true}),/current for this place and takes precedence/);
 assert.doesNotMatch(t,/no warning|all clear|all-clear|safe/i);
});

test('one warnings feed down: the summary says a warning may be missing',async()=>{
 resetReuse(); install(); warnings={cap:EMPTY_CAP,rss:null};
 const r=await severeAssessment({area:'toowoomba',nowMs:NOW,useCache:false});
 assert.equal(r.official_warnings.status,'partial_feed_failure');
 assert.equal(r.official_warnings.partial,true);
 assert.match(r.official_warnings.text,/could not be read, so a warning may be missing/);
 assert.doesNotMatch(r.official_warnings.text,/No active BOM warning matched/);
});

test('a warning issued after the assessment was cached shows on the next request, without refetching models',async()=>{
 resetReuse(); install(); warnings={cap:null,rss:null};
 const first=await severeAssessment({area:'toowoomba',nowMs:NOW,useCache:true});
 assert.equal(first.official_warnings.feed_ok,false,'both feeds down at first');
 assert.match(first.official_warnings.text,/could not be checked/);
 const callsAfterFirst=modelCalls; assert.ok(callsAfterFirst>0);
 warnings={cap:STORM_CAP,rss:null}; resetReuse();
 const second=await severeAssessment({area:'toowoomba',nowMs:NOW+60000,useCache:true});
 assert.equal(modelCalls,callsAfterFirst,'the cached model assessment was reused');
 assert.deepEqual(second.assessments,first.assessments,'levels unchanged');
 assert.equal(second.official_warnings.feed_ok,true);
 assert.ok(second.official_warnings.possible_regional_warnings.length>=1,JSON.stringify(second.official_warnings).slice(0,400));
 assert.match(second.official_warnings.text,/Possible regional BOM warning nearby/);
 assert.equal(second.simple.official_warnings,second.official_warnings.text,'summary carries the fresh warning text');
 if(second.simple.model_disagreement.length) assert.match(second.simple.main_hazards,/current for this district/);
 assert.equal(first.official_warnings.feed_ok,false,'the cached result itself is not changed');
 // and back: the warning ends, the summary follows
 warnings={cap:EMPTY_CAP,rss:EMPTY_CAP.replace('alerts','rss').replace('alerts','rss')}; resetReuse();
 const third=await severeAssessment({area:'toowoomba',nowMs:NOW+120000,useCache:true});
 assert.equal(modelCalls,callsAfterFirst);
 assert.equal(third.official_warnings.possible_regional_warnings.length,0);
 assert.match(third.official_warnings.text,/No active BOM warning matched this area in the feed\./);
});
