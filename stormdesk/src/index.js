// StormDesk Pro: public website for Weather Recon Australia (formerly SEQ Weather Intelligence). Read-only: every route is GET/HEAD.
// Forecast data comes from the weather engine (seq-radar-warnings-mcp) through the ENGINE service binding;
// reports come from the PUBLICATIONS D1 database. Bulletins are published only by the scheduled handler.
import { AREAS, getSnapshot, engineJson, ENGINE_URL, CACHE_FRESH_S } from './data.js';
import { buildView } from './view.js';
import { homePage, articlePage, reportsPage, errorPage } from './render.js';
import { publishScheduled, syncBundledReports, ensureSchema } from './publish.js';

const SITE_VERSION='1.1.0'; // not exported: the entry module must export only default
const CSP="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; frame-src https://seq-radar-warnings-mcp.dennisp5.workers.dev; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
const headers=(type,cache)=>({'content-type':type,'cache-control':cache,'x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin',
 'x-frame-options':'DENY','content-security-policy':CSP,'permissions-policy':'geolocation=(), camera=(), microphone=()'});
const html=(body,status=200,cache='public, max-age=60')=>new Response(body,{status,headers:headers('text/html; charset=utf-8',cache)});
const json=(obj,status=200,cache='no-store')=>new Response(JSON.stringify(obj),{status,headers:headers('application/json; charset=utf-8',cache)});

async function listReports(db,limit){
 if(!db)return [];
 try{return (await db.prepare("SELECT slug,issued_aest,published_utc,category,title,summary,area FROM bulletins WHERE status='published' ORDER BY published_utc DESC LIMIT ?").bind(limit).all()).results||[];}
 catch{return [];}
}
let synced=false;
function syncOnce(env,ctx){
 if(synced||!env.PUBLICATIONS)return;
 synced=true;
 ctx?.waitUntil?.(syncBundledReports(env.PUBLICATIONS).catch(()=>{synced=false;}));
}

export default {
 async fetch(request,env,ctx){
  const url=new URL(request.url),path=url.pathname;
  if(request.method!=='GET'&&request.method!=='HEAD')return new Response('Method not allowed',{status:405,headers:{allow:'GET, HEAD','content-type':'text/plain'}});
  syncOnce(env,ctx);
  const area=Object.hasOwn(AREAS,url.searchParams.get('area')||'')?url.searchParams.get('area'):'toowoomba';
  if(path==='/'||path==='/index.html'){
   const [snap,rows]=await Promise.all([getSnapshot(env,ctx,area),listReports(env.PUBLICATIONS,6)]);
   const v=buildView(snap);
   return html(homePage(v,rows),200,v.available&&v.cache!=='stale'?'public, max-age=60':'no-store');
  }
  if(path==='/reports')return html(reportsPage(await listReports(env.PUBLICATIONS,60)),200,'public, max-age=120');
  if(path.startsWith('/bulletin/')){
   let slug;try{slug=decodeURIComponent(path.slice(10));}catch{slug='';}
   if(!/^[a-z0-9-]{1,140}$/.test(slug))return html(errorPage(404,'Report not found'),404,'no-store');
   let r=null;try{r=await env.PUBLICATIONS?.prepare("SELECT slug,issued_aest,published_utc,category,title,summary,body_text,source_notes,area FROM bulletins WHERE slug=? AND status='published'").bind(slug).first();}catch{}
   return r?html(articlePage(r),200,'public, max-age=300'):html(errorPage(404,'Report not found'),404,'no-store');
  }
  if(path==='/api/dashboard'){const snap=await getSnapshot(env,ctx,area);return json(buildView(snap),200,'public, max-age=60');}
  // Kept from v1.0: raw engine glance for one area, and the published bulletin list.
  if(path==='/api/live'){const r=await engineJson(env,'/api/glance?area='+area);return r.ok?json(r.data,200,'public, max-age=240'):json({status:'unavailable',reason:'upstream_unavailable'},503);}
  if(path==='/api/bulletins')return json({status:'ok',bulletins:await listReports(env.PUBLICATIONS,20)},200,'public, max-age=60');
  if(path==='/api/health')return json(await health(env));
  if(path==='/storm-map'||path==='/radar'||path==='/accuracy'||path==='/maps/models')
   return Response.redirect(ENGINE_URL+({'/storm-map':'/storm-map','/radar':'/map?place='+AREAS[area].radar,'/accuracy':'/accuracy','/maps/models':'/dashboard'}[path]),302);
  if(path==='/robots.txt')return new Response('User-agent: *\nAllow: /\n',{headers:{'content-type':'text/plain'}});
  return html(errorPage(404,'Page not found'),404,'no-store');
 },
 async scheduled(controller,env,ctx){
  ctx.waitUntil((async()=>{
   const r=await publishScheduled(env,{scheduledMs:controller.scheduledTime});
   if(r.status!=='not_a_slot')console.log('stormdesk_publish',JSON.stringify(r));
   await syncBundledReports(env.PUBLICATIONS).catch(()=>{});
  })());
 }
};

async function health(env){
 const out={status:'online',site:'StormDesk Pro',version:SITE_VERSION,checked_utc:new Date().toISOString(),
  bindings:{publications:!!env.PUBLICATIONS,engine_service_binding:!!env.ENGINE},
  schedule:'Bulletins 07:00, 12:30 and 17:30 AEST (cron 0,30 2,7,21 * * * UTC)',cache_fresh_seconds:CACHE_FRESH_S};
 const e=await engineJson(env,'/',{timeoutMs:5000});
 out.engine={reachable:e.ok,version:e.data?.version??null,via:env.ENGINE?'service binding':'public URL',error:e.error||null};
 if(env.PUBLICATIONS){
  try{
   await ensureSchema(env.PUBLICATIONS);
   out.publications={
    bulletins:(await env.PUBLICATIONS.prepare("SELECT COUNT(*) AS n FROM bulletins WHERE status='published'").first())?.n??null,
    latest:await env.PUBLICATIONS.prepare("SELECT slug,published_utc FROM bulletins WHERE status='published' ORDER BY published_utc DESC LIMIT 1").first(),
    recent_attempts:(await env.PUBLICATIONS.prepare('SELECT attempted_utc,slot_aest,slug,status,reason FROM publication_log ORDER BY id DESC LIMIT 6').all()).results||[]};
  }catch(err){out.publications={error:String(err?.message||err).slice(0,160)};}
 }
 return out;
}
