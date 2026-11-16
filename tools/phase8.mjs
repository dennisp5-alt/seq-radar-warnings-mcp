import { writeFileSync, mkdirSync } from 'node:fs';
const out='capdump/phase8';mkdirSync(out,{recursive:true});
const UA={'user-agent':'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36'};
const q=(t,sy,ey,area='QLD',web=false)=>{const p=new URLSearchParams({stormType:t,action:'form',search_area:area,s_day:'1',s_month:'Jan',s_year:String(sy),e_day:'31',e_month:'Dec',e_year:String(ey),output_type:web?'web':'csv',sort_by:'0',sort_by_dir:'desc',submit:'Generate report'});for(let a=0;a<=20;a++)p.append('attributes[]',String(a));return 'https://www.bom.gov.au/australia/stormarchive/storm.php?'+p;};
for(const [t,sy,ey,area] of [['hail',2024,2026,'QLD'],['hail',2023,2023,'QLD'],['hail',2022,2022,'QLD'],['hail',2020,2021,'QLD'],['hail',2024,2026,'N'],['wind',2022,2026,'QLD'],['rain',2022,2026,'QLD']]){
 const r=await fetch(q(t,sy,ey,area),{headers:UA});const x=await r.text();const rows=x.trim().split('\n').filter(l=>/^\d/.test(l));
 console.log('CSV',t,sy,ey,area,r.status,'rows',rows.length,'| newest:',(rows[0]||'').slice(0,160));
 if(rows.length)writeFileSync(`${out}/storm_${t}_${sy}_${ey}_${area}.csv`,x);
}
// Web view, to compare with the CSV (in case CSV export is limited).
const w=await fetch(q('hail',2024,2026,'QLD',true),{headers:UA});const wx=await w.text();
console.log('WEB',w.status,wx.length,(wx.match(/(\d+) (?:records|results|events)[^<]{0,60}/i)||[])[0],(wx.match(/No [^<]{0,80}/)||[])[0]);
writeFileSync(`${out}/storm_hail_web.html`,wx);
