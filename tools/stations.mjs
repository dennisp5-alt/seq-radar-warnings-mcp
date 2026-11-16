// Which BOM stations and rain gauges near Toowoomba are reachable, and how complete their data is.
import { writeFileSync, mkdirSync } from 'node:fs';
const out='capdump/stations';mkdirSync(out,{recursive:true});
const UA={'user-agent':'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36'};
const T=[-27.56,151.95];
const km=(a,b,c,d)=>{const R=6371,x=(d-b)*Math.PI/180*Math.cos((a+c)/2*Math.PI/180),y=(c-a)*Math.PI/180;return Math.round(R*Math.hypot(x,y));};
const get=async u=>{const r=await fetch(u,{headers:UA});return {status:r.status,text:await r.text()};};
// 1. All Queensland AWS observation links.
const all=await get('https://www.bom.gov.au/qld/observations/qldall.shtml');
console.log('qldall',all.status,all.text.length);
const links=[...new Set([...all.text.matchAll(/\/products\/(IDQ\d{5})\/(IDQ\d{5})\.(\d{5})\.shtml/g)].map(m=>m[1]+'.'+m[3]))];
console.log('stations listed',links.length);
const near=[];
for(const id of links){
 const [p,s]=id.split('.');
 try{const r=await get(`https://www.bom.gov.au/fwo/${p}/${p}.${s}.json`);
  const j=JSON.parse(r.text);const h=j.observations.header[0],d=j.observations.data;
  const lat=d[0]?.lat,lon=d[0]?.lon;const dist=km(T[0],T[1],lat,lon);
  if(dist<=130){
   const day=d.filter(x=>String(x.local_date_time_full).startsWith('20261116'));
   near.push({id,name:h.name,lat,lon,km:dist,rows:d.length,rows16:day.length,gust:day.filter(x=>x.gust_kmh!==null).length,rain:day.filter(x=>x.rain_trace!==null&&x.rain_trace!=='-').length,
    temp:day.filter(x=>x.air_temp!==null).length,max_gust16:Math.max(-1,...day.map(x=>x.gust_kmh??-1)),rain16:day.map(x=>x.rain_trace).filter(x=>x!==null&&x!=='-').slice(0,1)[0]??null});
  }
 }catch(e){}
}
near.sort((a,b)=>a.km-b.km);
for(const n of near)console.log('AWS',n.km+' km',n.id,n.name,'rows',n.rows,'16Nov',n.rows16,'gust',n.gust,'rain',n.rain,'temp',n.temp,'maxgust',n.max_gust16,'rain9',n.rain16);
writeFileSync(`${out}/aws_near.json`,JSON.stringify(near,null,1));
// 2. Flood-warning rainfall pages (rain gauges).
const fl=await get('https://www.bom.gov.au/qld/flood/rain_river.shtml');
console.log('rain_river',fl.status,fl.text.length);
const pages=[...new Set([...fl.text.matchAll(/href="([^"]*(?:rain|IDQ6029|IDQ6039)[^"]*)"/gi)].map(m=>m[1]))].slice(0,60);
console.log('rain links',pages.join(' | ').slice(0,1500));
for(const u of ['https://www.bom.gov.au/qld/flood/condamine.shtml','https://www.bom.gov.au/qld/flood/lockyer.shtml','https://www.bom.gov.au/cgi-bin/wrap_fwo.pl?IDQ60294.html','https://www.bom.gov.au/fwo/IDQ60294/IDQ60294.html','https://www.bom.gov.au/fwo/IDQ60286/IDQ60286.html']){
 try{const r=await get(u);console.log('PAGE',u,r.status,r.text.length,(r.text.match(/<title>([^<]*)/)||[])[1]);if(r.status===200)writeFileSync(`${out}/`+u.replace(/[^a-z0-9]/gi,'_').slice(-60)+'.html',r.text);}catch(e){console.log('PAGE',u,'error',String(e).slice(0,80));}
}
