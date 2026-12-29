// MCP client check of the read-only app tools (get_app_*), over Streamable HTTP like ChatGPT's connector.
// Usage: node tools/e2e/check-mcp.mjs <base-url> [--expect-version=x.y.z]
// GET/POST to /mcp only (MCP calls are POSTs by protocol); no credentials, no writes.
const args=process.argv.slice(2);
const base=(args.find(a=>!a.startsWith('--'))||'http://127.0.0.1:8787').replace(/\/$/,'');
const expectVersion=(args.find(a=>a.startsWith('--expect-version='))||'').split('=')[1]||null;
const fails=[];const ok=(c,m)=>{if(!c)fails.push(m);console.log((c?'PASS ':'FAIL ')+m);};const info=m=>console.log('INFO '+m);
let id=0;
async function rpc(method,params={}){
 const t=Date.now();
 const r=await fetch(base+'/mcp',{method:'POST',headers:{'content-type':'application/json','accept':'application/json, text/event-stream','mcp-protocol-version':'2025-06-18'},
  body:JSON.stringify({jsonrpc:'2.0',id:++id,method,params})});
 const text=await r.text();
 let msg=null;
 if((r.headers.get('content-type')||'').includes('text/event-stream')){for(const line of text.split('\n'))if(line.startsWith('data:')){try{const m=JSON.parse(line.slice(5));if(m.id===id)msg=m;}catch{}}}
 else{try{msg=JSON.parse(text);}catch{}}
 return {status:r.status,msg,ms:Date.now()-t,bytes:text.length,text};
}
const call=async(name,a={})=>{const r=await rpc('tools/call',{name,arguments:a});const c=r.msg?.result?.content?.[0]?.text;let v=null;try{v=JSON.parse(c);}catch{}
 return {...r,value:v,isError:r.msg?.result?.isError===true||!!r.msg?.error,raw:c};};

const init=await rpc('initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'seq-weather mcp check',version:'1'}});
ok(init.status===200&&init.msg?.result?.serverInfo,'initialize ('+init.status+')');
info('server '+JSON.stringify(init.msg?.result?.serverInfo));
if(expectVersion)ok(init.msg?.result?.serverInfo?.version===expectVersion,'MCP server version '+expectVersion);

const list=await rpc('tools/list');
const tools=list.msg?.result?.tools||[];
info(tools.length+' tools: '+tools.map(t=>t.name).join(', '));
const APP=['get_app_status','get_app_snapshot','get_app_section','get_app_model_comparison','get_app_diagnostics'];
for(const n of APP){const t=tools.find(x=>x.name===n);ok(!!t,'tool listed: '+n);if(t)ok(t.annotations?.readOnlyHint===true&&t.annotations?.destructiveHint===false,n+' is marked read-only ('+JSON.stringify(t.annotations||null)+')');}
ok(!tools.some(t=>/(^|_)(create|delete|update|set|deploy|write|post|put|remove|reset|admin)(_|$)/.test(t.name)),'no write or admin tools are exposed');

const st=await call('get_app_status',{area:'toowoomba'});
ok(!st.isError&&st.value?.status==='ok','get_app_status ('+st.ms+' ms)');
info('service '+st.value?.service_version+', android latest '+st.value?.android?.latest_release+' (installed: '+st.value?.android?.installed_version+')'+', place '+st.value?.place?.label+' station '+st.value?.place?.station);
if(expectVersion)ok(st.value?.service_version===expectVersion,'get_app_status reports service '+expectVersion);
ok(/^\d+\.\d+\.\d+$/.test(st.value?.android?.latest_release||'')&&st.value?.android?.installed_version===null,'status separates the latest Android release from the installed version');
ok(!!tools.find(x=>x.name==='get_daily_briefing'&&x.annotations?.readOnlyHint===true),'get_daily_briefing listed, read-only');

const snap=await call('get_app_snapshot',{area:'toowoomba'});
ok(!snap.isError&&snap.value?.status==='ok','get_app_snapshot ('+snap.ms+' ms, '+snap.bytes+' bytes)');
const s=snap.value?.sections||{};
for(const k of ['place','now','severe','warnings','radar','health'])ok(k in s,'snapshot has '+k);
const labels=(s.now?.glance?.models||[]).map(m=>m.label);
info('snapshot glance models '+labels.join(', ')+' ('+s.now?.glance?.status+')');
ok(s.now?.glance?.models_expected===4,'snapshot glance expects four models');
ok(labels.includes('UKMO')||s.now?.glance?.status!=='ok','UKMO in the snapshot glance');
ok(Array.isArray(s.now?.presentation?.today?.thunderstorms?.official),'snapshot carries the Now screen thunderstorm wording');
info('Now thunderstorms: '+JSON.stringify(s.now?.presentation?.today?.thunderstorms||null).slice(0,600));
ok(snap.bytes<300000,'snapshot under 300 kB');
ok(!/No storm ingredients/.test(snap.raw||''),'no "No storm ingredients" in the snapshot');
// Same values as the app's own route (the glance is held for 10 minutes, so both reads share it).
const api=await fetch(base+'/api/glance?area=toowoomba').then(r=>r.json()).catch(()=>null);
if(api&&api.checked_utc===s.now?.glance?.checked_utc){
 ok(api.today?.headline===s.now?.glance?.today?.headline,'snapshot headline equals /api/glance');
 ok(JSON.stringify((api.today?.parts||[]).map(p=>p.summary))===JSON.stringify((s.now?.glance?.today?.parts||[]).map(p=>p.summary)),'snapshot day parts equal /api/glance');
}else info('glance refreshed between reads; value comparison skipped this time');

const cmp=await call('get_app_model_comparison',{area:'toowoomba',hours:6});
ok(!cmp.isError&&Array.isArray(cmp.value?.per_model_hours),'get_app_model_comparison ('+cmp.ms+' ms)');
const per=[...new Set((cmp.value?.per_model_hours||[]).map(r=>r.model))];
info('per-model hours for '+per.join(', ')+'; run times '+JSON.stringify((cmp.value?.run_times?.models||[]).map(m=>m.label+' '+m.run_init_utc)));
ok(per.length>=1,'per-model values present');
const uk=(cmp.value?.per_model_hours||[]).find(r=>r.model==='UKMO');
if(uk){for(const k of ['temperature_c','rain_mm','cape_jkg','humidity_percent','cloud_percent','wind_kmh','gust_kmh','pop_percent'])ok(k in uk,'UKMO hour has '+k);info('UKMO first hour '+JSON.stringify(uk));}

for(const sec of ['now','severe','models','warnings','radar','accuracy','hourly','health','place']){
 const r=await call('get_app_section',{area:'toowoomba',section:sec,...(sec==='severe'?{detail:'technical'}:{})});
 ok(!r.isError&&r.value&&r.value.status!=='invalid_section','get_app_section '+sec+' ('+r.ms+' ms, '+r.bytes+' bytes)');
}
const accSec=await call('get_app_section',{area:'toowoomba',section:'accuracy'});
const accv=accSec.value?.accuracy;
ok(accv&&'models_v2' in accv&&'severe_v2' in accv&&'scope' in accv,'accuracy section exposes models_v2, severe_v2 and scope');
// Daily Forecast Briefing through the connector, as ChatGPT would ask for it.
for(const [fmt,mode] of [['technical','independent'],['technical','bom'],['technical_comparison','bom'],['short','independent']]){
 const b=await call('get_daily_briefing',{area:'toowoomba',format:fmt,mode,period:'today'});
 ok(!b.isError&&['ok','no_forecast_data'].includes(b.value?.status),'get_daily_briefing '+fmt+'/'+mode+' ('+b.ms+' ms, '+b.bytes+' bytes, '+b.value?.status+')');
 if(fmt.startsWith('technical')&&b.value?.status==='ok'){
  for(const h of ['OBSERVATIONS','HOURLY BY MODEL','INGREDIENTS BY MODEL','LOCAL VERIFICATION','RADAR AND WARNINGS','MISSING FIELDS'])ok(b.value.text.includes(h),fmt+'/'+mode+' has '+h);
  ok(!/engine forecast|shadow_diagnostics|wbz_/.test(b.raw||''),fmt+'/'+mode+' has no private engine or shadow data');
 }
 if(mode==='independent'&&b.value?.status==='ok')ok(!/\d+% chance of rain|BOM town forecast/.test(b.value.text),fmt+' independent has no BOM forecast content');
 if(fmt==='short')info('short briefing: '+JSON.stringify(b.value?.text||'').slice(0,500));
}
const wk=await call('get_daily_briefing',{area:'toowoomba',format:'technical',period:'week',mode:'independent'});
if(wk.value?.status==='ok'){ok(/LIMITATION: Hourly model values and atmospheric diagnostics cover only the first 48 hours/.test(wk.value.text),'seven-day technical states the 48-hour limit');
 ok(/DAILY OUTLOOK, SEVEN DAYS/.test(wk.value.text),'seven-day technical carries the daily outlook');}
const fh=await call('get_daily_briefing',{area:'toowoomba',format:'technical',period:'tomorrow',detail:'full'});
if(fh.value?.status==='ok'){
 // Three separate conditions, so a failure says which one; an empty hourly source is an upstream data gap (classified as
 // infrastructure), not a briefing defect, and the briefing must say so rather than print an empty table.
 const fx=fh.value.text||'',src=fh.value.technical?.surface_source||{},rows=(fh.value.technical?.per_model_hours||[]).length;
 const gap=rows===0;
 ok(/VALIDITY: tomorrow, full day/.test(fx),'full hourly copy: validity is tomorrow, full day');
 ok(/HOURLY BY MODEL, EVERY HOUR/.test(fx),'full hourly copy: hourly section present');
 if(gap){ok(/No hourly surface values for this period/.test(fx),'full hourly copy: an empty hourly source is stated as a data gap');
  console.log('FAIL full hourly technical copy for tomorrow: upstream API unavailable (At a Glance returned no hourly rows; errors: '+JSON.stringify(src.errors||[])+'; models: '+JSON.stringify((src.models||[]).map(m=>m.model+':'+m.source_kind))+')');fails.push('full hourly copy: no hourly rows (upstream)');}
 else ok(/from \d+/.test(fx),'full hourly technical copy for tomorrow ('+fh.bytes+' bytes, '+rows+' hourly rows)');
 const via=Object.values(fh.value.technical?.ingredient_source?.models||{}).map(m=>m.model+': '+(m.via||m.status)+(m.upstream_cache_status?' [cf '+m.upstream_cache_status+']':''));
 info('ingredient reuse: '+via.join(' | '));}
const town=await call('get_app_section',{area:'q:roma',section:'now'});
ok(!town.isError&&town.value?.place?.kind==='town','a town place works (q:roma)');

const diag=await call('get_app_diagnostics',{area:'toowoomba'});
ok(!diag.isError&&diag.value?.status==='ok','get_app_diagnostics ('+diag.ms+' ms)');
info('diagnostics: '+JSON.stringify(diag.value?.findings||[]).slice(0,800));

// Bad input is refused by the schema, not acted on.
const bad=await call('get_app_section',{area:'../../etc',section:'now'});
ok(bad.isError,'invalid area refused');
const bad2=await call('get_app_section',{area:'toowoomba',section:'engine'});
ok(bad2.isError,'unknown section refused');
// Nothing private leaks through the tools.
const all=[snap.raw,cmp.raw,diag.raw,st.raw].join(' ');
ok(!/ENGINE_READ|Bearer |authorization/i.test(all),'no credentials in tool output');
ok(!/internal_diagnostics/.test(all),'no private engine diagnostics in tool output');
const priv=await fetch(base+'/api/engine?area=toowoomba');
info('raw engine route /api/engine → '+priv.status+' (401 = private)');

if(fails.length){console.log(fails.length+' MCP check(s) failed');process.exit(1);}
console.log('MCP check complete (read-only).');
