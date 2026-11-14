// Cloudflare-native Streamable HTTP MCP server, based on the Agents SDK v2 handler.
import { McpServer } from '@modelcontextprotocol/server';
import { createMcpHandler } from 'agents/mcp/server';
import { z } from 'zod';
import { radarFrames, radarTile, queenslandWarnings } from './feeds.js';

const asText = (value) => ({content:[{type:'text',text:JSON.stringify(value)}]});

function createServer() {
  const server = new McpServer({ name: 'SEQ Radar and Warnings', version: '0.2.0' });
  server.registerTool('get_radar_frames', {
    description: 'Retrieve timestamped RainViewer past radar frames and check how current the newest frame is. NOT a radar forecast.',
    inputSchema: {}
  }, async () => asText(await radarFrames()));
  server.registerTool('get_radar_tile', {
    description: 'Get a coordinate-centred RainViewer historical radar tile URL for a location when the frame is fresh; max zoom 7. This is not a complete radar map or future track.',
    inputSchema: {latitude:z.number().min(-90).max(90), longitude:z.number().min(-180).max(180), zoom:z.number().int().min(0).max(7).optional()}
  }, async ({latitude,longitude,zoom})=>asText(await radarTile(latitude,longitude,zoom??6)));
  server.registerTool('get_queensland_warnings', {
    description: 'Retrieve official Queensland CAP and BOM warning RSS entries, explicitly marking unavailable sources. Never treat an empty/error response as an all-clear.',
    inputSchema: {}
  }, async ()=>asText(await queenslandWarnings()));
  return server;
}

const handler = createMcpHandler(createServer, {route:'/mcp'});
export default {
  async fetch(request,env,ctx) {
    const path=new URL(request.url).pathname;
    if (request.method==='GET' && (path==='/' || path==='/health')) {
      return new Response(JSON.stringify({service:'SEQ Radar and Warnings MCP',status:'online',mcp_path:'/mcp',version:'0.2.0',disclaimer:'Read-only prototype; feed health is separate from server health.'}),{headers:{'content-type':'application/json;charset=utf-8','cache-control':'no-store'}});
    }
    if (path !== '/mcp') return new Response('Not found',{status:404});
    // Intentionally public read-only prototype. Add OAuth before sensitive/production use.
    return handler(request,env,ctx);
  }
};
