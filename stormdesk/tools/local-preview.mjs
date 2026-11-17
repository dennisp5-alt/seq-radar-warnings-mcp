// Offline preview with synthetic engine data (no network): node tools/local-preview.mjs [port]
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { d1 } from '../../test/d1-sqlite.js';
import worker from '../src/index.js';
import * as F from '../test/fixtures/synthetic.js';
const port=Number(process.argv[2]||8790);
const db=d1();db.raw.exec(readFileSync(new URL('../test/fixtures/seed.sql',import.meta.url),'utf8').replace(/^--.*\n/,''));
const w=process.env.WARN?F.warnings({local:['Severe Thunderstorm Warning for Toowoomba, Lockyer Valley and Southern Downs']}):F.warnings({regional:['Severe Weather Warning for Darling Downs and Granite Belt']});
const env={PUBLICATIONS:db,ENGINE:{fetch:async u=>{const p=new URL(u).pathname;
 const body={'/api/glance':F.glance(),'/api/observations':F.obs({age:process.env.STALE?300:12}),'/api/severe':F.severe(),'/api/warnings':w,'/api/accuracy':F.accuracy,'/api/radar':{status:'ok',frames:[{time_utc:new Date(Date.now()-600000).toISOString()}],newest_frame_age_minutes:10},'/':{version:'0.15.0'}}[p]??{status:'ok'};
 return new Response(JSON.stringify(body));}}};
http.createServer(async(req,res)=>{
 const r=await worker.fetch(new Request('http://localhost'+req.url,{method:req.method}),env,{waitUntil(){}});
 res.writeHead(r.status,Object.fromEntries([...r.headers].filter(([k])=>k!=='content-security-policy')));res.end(Buffer.from(await r.arrayBuffer()));
}).listen(port,()=>console.log('preview on',port));
