// Layout checks and screenshots for StormDesk at phone, tablet and desktop widths.
// Usage: node tools/screens.mjs <base-url> <out-dir> [paths...]
// Fails on horizontal overflow, clipped text, elements wider than the viewport, or oversized panels.
import { createRequire } from 'node:module';
const req=createRequire(import.meta.url);
// Locally the full playwright package; in CI playwright-core with the runner's installed Chrome.
const { chromium }=(()=>{try{return req('playwright');}catch{return req('playwright-core');}})();
import { mkdirSync, writeFileSync } from 'node:fs';
const [base='http://localhost:8788',out='screens',...extra]=process.argv.slice(2);
mkdirSync(out,{recursive:true});
const WIDTHS=[[360,780,'360'],[393,852,'393'],[430,932,'430'],[820,1180,'tablet'],[1366,900,'desktop']];
const PATHS=extra.length?extra:['/?area=toowoomba','/?area=mooloolah','/reports','/bulletin/toowoomba-storm-review-2026-11-16'];
const fails=[],notes=[];
const browser=await chromium.launch(process.env.BROWSER_CHANNEL?{channel:process.env.BROWSER_CHANNEL}:{});
for(const [w,h,name] of WIDTHS){
 const ctx=await browser.newContext({viewport:{width:w,height:h},deviceScaleFactor:name==='desktop'||name==='tablet'?1:2,colorScheme:'dark'});
 const page=await ctx.newPage();
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 for(const p of PATHS){
  const res=await page.goto(base+p,{waitUntil:'networkidle',timeout:60000}).catch(e=>({status:()=>0,e}));
  const tag=p.replace(/[^a-z0-9]+/gi,'_').replace(/^_|_$/g,'')||'home';
  if(res.status()!==200){fails.push(`${name} ${p}: HTTP ${res.status()}`);continue;}
  const r=await page.evaluate(()=>{
   const vw=document.documentElement.clientWidth;
   const over=document.documentElement.scrollWidth-vw;
   const wide=[...document.querySelectorAll('body *')].filter(e=>{const b=e.getBoundingClientRect();const cs=getComputedStyle(e);return b.width>0&&cs.position!=='absolute'&&cs.position!=='fixed'&&(b.right>vw+1||b.left<-1)&&!e.closest('svg[width="0"]');})
    .slice(0,5).map(e=>e.tagName.toLowerCase()+'.'+[...e.classList].join('.')+' '+Math.round(e.getBoundingClientRect().right));
   const clipped=[...document.querySelectorAll('h1,h2,h3,b,dd,span,a,p,small,td,th')].filter(e=>{if(e.closest('.rep p')||e.classList.contains('sr'))return false;const cs=getComputedStyle(e);return e.scrollWidth>e.clientWidth+1&&(cs.overflow==='hidden'||cs.textOverflow==='ellipsis'||cs.overflowX==='hidden');})
    .slice(0,5).map(e=>e.tagName.toLowerCase()+': '+e.textContent.trim().slice(0,40));
   const panels=[...document.querySelectorAll('.panel,.day,.map,.rep,.official')].map(e=>({c:e.className,h:Math.round(e.getBoundingClientRect().height)}));
   const tallest=panels.sort((a,b)=>b.h-a.h)[0]||null;
   const firstFold=[...document.querySelectorAll('#forecast,.days')].map(e=>Math.round(e.getBoundingClientRect().top));
   const br=document.querySelector('.brand>span')?.getBoundingClientRect(),bm=document.querySelector('.bom')?.getBoundingClientRect();
   const headerOverlap=br&&bm?Math.round(br.right-bm.left):0;
   return {headerOverlap,over,wide,clipped,tallest,height:document.documentElement.scrollHeight,firstFold,menuItems:document.querySelectorAll('.menu nav a,.inline-nav a').length};
  });
  if(r.over>0)fails.push(`${name} ${p}: horizontal overflow ${r.over}px (${r.wide.join(', ')})`);
  if(r.headerOverlap>0)fails.push(`${name} ${p}: header brand overlaps the BOM button by ${r.headerOverlap}px`);
  if(r.clipped.length)fails.push(`${name} ${p}: clipped text ${r.clipped.join(' | ')}`);
  if(p.startsWith('/?')&&r.tallest&&r.tallest.h>h*1.15&&!/panel sev/.test(r.tallest.c))fails.push(`${name} ${p}: oversized panel ${r.tallest.c} ${r.tallest.h}px`);
  if(r.menuItems<4)fails.push(`${name} ${p}: navigation missing`);
  notes.push(`${name} ${p}: page ${r.height}px, tallest ${r.tallest?.c} ${r.tallest?.h}px, forecast top ${r.firstFold.join('/')}`);
  await page.screenshot({path:`${out}/${name}-${tag}.png`,fullPage:true});
  if(name==='393'&&p.startsWith('/?area=toowoomba'))await page.screenshot({path:`${out}/${name}-${tag}-first-screen.png`,fullPage:false});
 }
 // Mobile menu opens and lists every destination.
 if(w<900){
  await page.goto(base+PATHS[0],{waitUntil:'networkidle'});
  await page.click('.menu summary');
  const items=await page.$$eval('.menu nav a',a=>a.map(x=>x.textContent.trim()));
  if(!['Forecast','Radar / Maps','Reports','Accuracy','Official BOM warnings'].every(t=>items.includes(t)))fails.push(`${name}: menu items ${items.join(', ')}`);
  await page.screenshot({path:`${out}/${name}-menu-open.png`,fullPage:false});
  // Place picker changes the page.
  await Promise.all([page.waitForURL(/area=brisbane/,{timeout:20000}).catch(()=>{}),page.selectOption('#area','brisbane')]);
  if(!/area=brisbane/.test(page.url()))fails.push(`${name}: place picker did not switch to Brisbane (${page.url()})`);
 }
 if(errors.length)fails.push(`${name}: script errors ${errors.join(' | ')}`);
 await ctx.close();
}
await browser.close();
writeFileSync(`${out}/layout-report.txt`,[...notes,'',...(fails.length?fails.map(f=>'FAIL '+f):['PASS all layout checks'])].join('\n')+'\n');
console.log(notes.join('\n'));
if(fails.length){console.log(fails.map(f=>'FAIL '+f).join('\n'));process.exit(1);}
console.log('PASS all layout checks');
