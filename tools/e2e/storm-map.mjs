// Staging check for the storm-environment map: runs the map's scheduled job against live Open-Meteo
// until all models are stored and the map is built, checks the API, then screenshots the real page.
// Usage: node tools/e2e/storm-map.mjs http://localhost:8787 e2e
import { writeFileSync, mkdirSync } from 'node:fs';
const [base='http://localhost:8787',out='e2e']=process.argv.slice(2);
mkdirSync(out,{recursive:true});
const fails=[],ok=(c,m)=>{if(!c)fails.push(m);console.log((c?'PASS ':'FAIL ')+m);};
const cron=encodeURIComponent('5-55/10 * * * *');
const log=[];
// Each scheduled run finishes in the background (waitUntil), so wait for its result to show in the API
// before starting the next one, as the real 10-minute trigger would.
const progress=m=>JSON.stringify([m.status,m.served,(m.models||[]).map(x=>[x.run_init_utc,x.refresh_bands_done,x.used])]);
// 12 band fetches plus up to one rebuild per completed model and per AEST hour change need up to 16 steps; 24 leaves room
// for a few provider errors (each a separate, labelled step) without changing what passes. The loop stops at success.
for(let i=0;i<24;i++){
 const before=progress(await (await fetch(base+'/api/storm-map')).json());
 const t=Date.now();const r=await fetch(base+'/__scheduled?cron='+cron);
 let now=before,m;
 for(let w=0;w<40&&now===before;w++){await new Promise(z=>setTimeout(z,1000));m=await (await fetch(base+'/api/storm-map')).json();now=progress(m);}
 log.push(r.status+' '+Math.round((Date.now()-t)/1000)+' s');
 if(m&&m.status==='ok'&&m.served==='stored')break;
}
console.log('  scheduled runs:',log.join(' | '));
const map=await (await fetch(base+'/api/storm-map')).json();
writeFileSync(`${out}/storm-map.json`,JSON.stringify(map,null,1));
ok(map.status==='ok','storm map built from all three models (status '+map.status+(map.reason?': '+map.reason:'')+')');
for(const m of map.models||[])console.log('  ',m.label,m.used?'used':'NOT USED: '+m.reason,'run',m.run_init_utc,'grid offset ≤',m.max_grid_offset_km,'km');
ok((map.models||[]).filter(m=>m.model==='ecmwf_ifs025').every(m=>m.max_grid_offset_km<=1),'ECMWF grid points coincide with the map grid (≤ 1 km)');
ok((map.models||[]).every(m=>!m.used||m.max_grid_offset_km<=10),'GFS and ICON nearest cells within 10 km');
const todayLocal=new Date(Date.now()+10*3600000).toISOString().slice(0,10);
ok(map.periods?.some(p=>p.kind==='day'&&p.id==='d'+todayLocal),'map has today ('+todayLocal+')');
ok(map.periods?.every(p=>p.from_utc&&p.to_utc&&p.levels.organised.length===map.grid.points.length),'every period has UTC bounds and a value slot per grid point');
const p=map.periods?.find(x=>x.kind==='block');
if(p)for(let r=map.grid.nlat-1;r>=0;r--)console.log('   ',p.label.padEnd(30),p.levels.organised.slice(r*map.grid.nlon,(r+1)*map.grid.nlon).map(x=>x??'.').join(' '));

// Screenshots of the real page (preinstalled Chrome on the runner).
let chromium;try{({chromium}=await import('playwright-core'));}catch(e){console.log('playwright-core missing:',e.message);}
if(chromium){
 const browser=await chromium.launch({channel:'chrome'});
 const page=await browser.newPage({viewport:{width:412,height:892},deviceScaleFactor:2});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 // Pick the period with the most shaded points so the screenshot shows the shading.
 const best=(map.periods||[]).map(x=>({id:x.id,n:x.levels.organised.filter(v=>v>=1).length})).sort((a,b)=>b.n-a.n)[0];
 for(const [name,q] of [['storm-map-first',''],['storm-map-busiest',best?'&period='+best.id:''],['storm-map-development',best?'&hazard=development&period='+best.id:'']]){
  await page.goto(base+'/storm-map?area=toowoomba'+q,{waitUntil:'networkidle'});
  await page.waitForTimeout(2500);
  await page.screenshot({path:`${out}/${name}.png`});
 }
  // Phase 7 accuracy page.
 await page.goto(base+'/accuracy',{waitUntil:'networkidle'});await page.waitForTimeout(1500);
 await page.screenshot({path:`${out}/accuracy-page.png`,fullPage:true});
 const head=await page.locator('#head').innerText();
 console.log('  accuracy page:',head.slice(0,160));
 ok(!/unavailable/i.test(head),'accuracy page rendered');
 await page.goto(base+'/storm-map?area=toowoomba',{waitUntil:'networkidle'});await page.waitForTimeout(2000);
 const text=await page.locator('#status').innerText();
 console.log('  page status line:',text);
 ok(/Tap the map/.test(text),'map page rendered its shading and status line');
 ok(errors.length===0,'no script errors on the map page '+errors.join(' | ').slice(0,200));
 await browser.close();
}
if(fails.length){console.log(fails.length+' storm map check(s) failed');process.exit(1);}
