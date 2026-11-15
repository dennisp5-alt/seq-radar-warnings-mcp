// SEQ Radar & Warnings: read-only Cloudflare Workers MCP and public radar map.
import { McpServer } from '@modelcontextprotocol/server';
import { createMcpHandler } from 'agents/mcp/server';
import { z } from 'zod';
import { radarFrames, radarTile, queenslandWarnings } from './feeds.js';
import { radarMapHtml } from './map.js';

const VERSION='0.3.0';
const MAP_BASE='https://seq-radar-warnings-mcp.dennisp5.workers.dev';
const AREAS=['toowoomba','brisbane','sunshine','kingaroy','seq'];
const asText=(value)=>({content:[{type:'text',text:JSON.stringify(value)}]});
const json=(value)=>new Response(JSON.stringify(value),{headers:{
 'content-type':'application/json; charset=utf-8','cache-control':'no-store',
 'x-content-type-options':'nosniff','access-control-allow-origin':'*'
}});
function createServer(){
 const server=new McpServer({name:'SEQ Radar and Warnings',version:VERSION});
 server.registerTool('get_radar_frames',{
  description:'Return RainViewer observed radar frames (last ~2 hours), UTC timestamps and freshness checks. Never treat these as future radar.',
  inputSchema:{}
 },async()=>asText(await radarFrames()));
 server.registerTool('get_radar_tile',{
  description:'Get RainViewer coordinate-centred past radar image for one latitude/longitude; valid only while the source frame is fresh. Not a map or a forecast.',
  inputSchema:{latitude:z.number().min(-90).max(90),longitude:z.number().min(-180).max(180),zoom:z.number().int().min(0).max(7).optional()}
 },async({latitude,longitude,zoom})=>asText(await radarTile(latitude,longitude,zoom??6)));
 server.registerTool('get_radar_map',{
  description:'Open a mobile-friendly interactive southeast Queensland radar map using recent RainViewer frames, a timeline and Queensland/BOM warning feed entries. This map is supplementary, NOT an official live warning map.',
  inputSchema:{area:z.enum(AREAS).optional()}
 },async({area})=>{
   const feed=await radarFrames();
   return asText({status:feed.status,map_url:MAP_BASE+'/map?place='+(area||'seq'),
     newest_frame_utc:feed.newest_frame_utc||null,frame_age_minutes:feed.newest_frame_age_minutes??null,
     limitations:'Historical radar only (not forecast). Warning feed entries may be stale or superseded; verify at BOM.'});
 });
 server.registerTool('get_queensland_warnings',{
  description:'Read Queensland CAP-AU and BOM RSS warning entries with source errors, issue times and validity flags. WARNING: entries without verified expiry are not proof of active warnings, and zero entries is not an all-clear.',
  inputSchema:{}
 },async()=>asText(await queenslandWarnings()));
 return server;
}
const handler=createMcpHandler(createServer,{route:'/mcp'});
export default {
 async fetch(request,env,ctx){
  const path=new URL(request.url).pathname;
  if(request.method==='GET'&&(path==='/'||path==='/health'))return json({
   service:'SEQ Radar and Warnings MCP',status:'online',version:VERSION,mcp_path:'/mcp',
   radar_map:'/map',data_endpoints:['/api/radar','/api/warnings'],
   disclaimer:'This is server health, not upstream radar or official warning status.'
  });
  if(request.method==='GET'&&path==='/map')return new Response(radarMapHtml(),{
    headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store',
    'x-content-type-options':'nosniff','referrer-policy':'no-referrer'}
  });
  if(request.method==='GET'&&path==='/api/radar')return json(await radarFrames());
  if(request.method==='GET'&&path==='/api/warnings')return json(await queenslandWarnings());
  if(path==='/mcp')return handler(request,env,ctx);
  return new Response('Not found',{status:404});
 }
};
