import { writeFileSync, mkdirSync } from 'node:fs';
const out='capdump/phase8';mkdirSync(out,{recursive:true});
const IDS=['YBWW','YTWB','YBOK','YAMB','YBAF','YBBN','YDAY','YKRY','YWCK','YBSU','YBCG','YSPT','YGAT'];
for(const id of IDS){
 const u=`https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?station=${id}&data=metar&year1=2024&month1=10&day1=1&year2=2026&month2=3&day2=31&tz=Etc/UTC&format=onlycomma&latlon=yes&missing=empty&trace=empty&direct=no&report_type=3&report_type=4`;
 try{const r=await fetch(u,{signal:AbortSignal.timeout(90000)});const x=await r.text();const rows=x.trim().split('\n');
  const ts=rows.filter(l=>/\b(\+|-|VC)?TS/.test(l.split(',').slice(-1)[0]||l)).length;
  const gr=rows.filter(l=>/\bGR\b|\bGS\b/.test(l)).length;
  const g=rows.map(l=>(l.match(/\d{3}\d{2,3}G(\d{2,3})KT/)||[])[1]).filter(Boolean).map(Number);
  console.log('IEM',id,r.status,'rows',rows.length-1,'| first',(rows[1]||'').slice(0,60),'| TS rows',ts,'| hail rows',gr,'| max gust kt',g.length?Math.max(...g):null,'| days ≥49kt',new Set(rows.filter(l=>{const m=l.match(/G(\d{2,3})KT/);return m&&Number(m[1])>=49;}).map(l=>l.split(',')[1].slice(0,10))).size);
  if(rows.length>1)writeFileSync(`${out}/iem_${id}.csv`,x);
 }catch(e){console.log('IEM',id,'error',String(e).slice(0,100));}
}
