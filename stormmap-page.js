// Storm-environment outlook map page (Phase 6). Leaflet on the same OpenStreetMap base as the radar map.
// The shading is drawn from /api/storm-map; the interpolation below is exported so it can be tested and is
// the exact code the page runs.

// Interpolated class value at a point from the grid (rows south → north, columns west → east).
// Catmull-Rom bicubic over the surrounding 4 × 4 points: it passes exactly through every grid value and
// gives smooth band edges; the result is clamped to the classes' range so it never overshoots. Where any
// of those points is missing it falls back to bilinear over the available corners (missing points are
// never treated as zero); with no corners available the result is null. Pure.
export function valueAt(levels,g,lat,lon){
 const gx=Math.min(g.nlon-1,Math.max(0,(lon-g.lon0)/g.step)),gy=Math.min(g.nlat-1,Math.max(0,(lat-g.lat0)/g.step));
 const c0=Math.floor(gx),r0=Math.floor(gy),fx=gx-c0,fy=gy-r0;
 const at=(r,c)=>{r=Math.min(g.nlat-1,Math.max(0,r));c=Math.min(g.nlon-1,Math.max(0,c));const v=levels[r*g.nlon+c];return v===null||v===undefined?null:v;};
 const cr=(p0,p1,p2,p3,t)=>0.5*(2*p1+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t*t+(-p0+3*p1-3*p2+p3)*t*t*t);
 const rows=[];let complete=true;
 for(let dr=-1;dr<=2&&complete;dr++){const v=[-1,0,1,2].map(dc=>at(r0+dr,c0+dc));if(v.some(x=>x===null))complete=false;else rows.push(cr(v[0],v[1],v[2],v[3],fx));}
 if(complete){const v=cr(rows[0],rows[1],rows[2],rows[3],fy);return Math.min(3,Math.max(0,v));}
 const c1=Math.min(g.nlon-1,c0+1),r1=Math.min(g.nlat-1,r0+1);
 let s=0,w=0;
 for(const [r,c,wt] of [[r0,c0,(1-fx)*(1-fy)],[r0,c1,fx*(1-fy)],[r1,c0,(1-fx)*fy],[r1,c1,fx*fy]]){const v=at(r,c);if(v!==null&&wt>0){s+=v*wt;w+=wt;}}
 if(w===0)return at(Math.round(gy),Math.round(gx));
 return s/w;
}
// Band edges sit halfway between classes, so a band boundary falls midway between differing grid points.
export function bandOf(v){return v===null?null:v>=2.5?3:v>=1.5?2:v>=0.5?1:0;}

export function stormMapHtml(){
return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="color-scheme" content="dark">
<title>Storm Environment Map | Weather Recon</title><link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 64 64%27%3E%3Crect width=%2764%27 height=%2764%27 rx=%2714%27 fill=%27%230A1930%27/%3E%3Ccircle cx=%2732%27 cy=%2732%27 r=%2722%27 fill=%27none%27 stroke=%27%233A86E0%27 stroke-width=%274%27/%3E%3Ccircle cx=%2732%27 cy=%2732%27 r=%2712%27 fill=%27none%27 stroke=%27%233A86E0%27 stroke-width=%273%27/%3E%3Cpath d=%27M32 32 L49 18%27 stroke=%27%237CF4FF%27 stroke-width=%274%27 stroke-linecap=%27round%27/%3E%3Ccircle cx=%2742%27 cy=%2716%27 r=%273.5%27 fill=%27%23E8FBFF%27/%3E%3Ccircle cx=%2732%27 cy=%2732%27 r=%273.5%27 fill=%27%237CF4FF%27/%3E%3C/svg%3E"><meta name="application-name" content="Weather Recon"><meta name="apple-mobile-web-app-title" content="Weather Recon">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<style>
:root{font-family:system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;color-scheme:dark;
--ink:#07111f;--panel:#0d2133;--raised:#142b40;--edge:#294358;--text:#eaf4fa;--muted:#94adbf;--cyan:#5ce0e9;--teal:#4ee3b6;--amber:#ffc36a;--red:#ff7c8a}
*{box-sizing:border-box}html,body{height:100%;margin:0;background:var(--ink);color:var(--text)}
body{display:flex;flex-direction:column;min-height:100dvh}
header{padding:12px 16px 10px;background:var(--panel);border-bottom:1px solid var(--edge)}
.eyebrow{font-size:10px;font-weight:700;letter-spacing:2px;color:var(--cyan)}
header strong{display:block;font-size:18px;font-weight:600;margin-top:2px}
#runs{font-size:11px;color:var(--muted);margin-top:3px;line-height:1.4}
#warn{display:none;padding:9px 16px;background:rgba(255,124,138,.12);border-bottom:1px solid rgba(255,124,138,.35);color:var(--red);font-size:13px;line-height:1.45}
#warn a{color:var(--red)}
#warn .t{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;color:#ffd0d6}
.controls{padding:9px 12px 6px;background:var(--panel);border-bottom:1px solid var(--edge)}
.hazards,.periods{display:flex;gap:7px;overflow-x:auto;padding-bottom:5px;scrollbar-width:none}
.hazards::-webkit-scrollbar,.periods::-webkit-scrollbar{display:none}
.chip{flex:none;font:inherit;font-size:12px;padding:7px 11px;border-radius:999px;border:1px solid rgba(92,224,233,.28);background:rgba(92,224,233,.06);color:var(--muted);cursor:pointer;white-space:nowrap}
.chip[aria-pressed=true]{color:var(--ink);background:var(--cyan);border-color:var(--cyan);font-weight:600}
.periods .chip[aria-pressed=true]{background:var(--teal);border-color:var(--teal)}
#map{flex:1;min-height:max(380px,58dvh);background:#0a1728}
.leaflet-tile-pane{filter:brightness(.62) saturate(.55) contrast(1.08)}
.leaflet-container{font:inherit}
.leaflet-popup-content-wrapper,.leaflet-popup-tip{background:var(--panel);color:var(--text);border:1px solid var(--edge)}
.leaflet-popup-content{margin:11px 13px;font-size:12.5px;line-height:1.5}
.leaflet-tooltip.town{background:transparent;border:0;box-shadow:none;padding:0 0 0 2px;color:var(--text);font-size:11px;font-weight:600;text-shadow:0 0 3px #000,0 0 6px #000,0 0 2px #000;white-space:nowrap}
.leaflet-tooltip.town:before{display:none}
.leaflet-tooltip.town.here{color:var(--cyan);font-size:12px}
.legend{padding:10px 16px 4px;background:var(--panel);border-top:1px solid var(--edge);display:flex;flex-wrap:wrap;gap:6px 14px;font-size:11.5px;color:var(--muted)}
.legend i{display:inline-block;width:14px;height:14px;border-radius:3px;vertical-align:-3px;margin-right:6px;border:1px solid rgba(255,255,255,.18)}
#status{padding:4px 16px 8px;background:var(--panel);font-size:12px;color:var(--muted);line-height:1.45}
details{background:var(--ink);border-top:1px solid var(--edge);padding:10px 16px 16px;font-size:12px;color:var(--muted);line-height:1.55}
summary{color:var(--text);cursor:pointer;font-weight:600}
details p{margin:7px 0}
</style>
</head>
<body>
<header>
 <div class="eyebrow">STORM ENVIRONMENT · EXPERIMENTAL</div>
 <strong id="title">Thunderstorm-environment outlook</strong>
 <div id="runs">Loading model runs…</div>
</header>
<div id="warn" role="alert"></div>
<div class="controls">
 <div class="hazards" id="hazards" role="group" aria-label="Hazard"></div>
 <div class="periods" id="periods" role="group" aria-label="Period"></div>
</div>
<div id="map" aria-label="Map of thunderstorm-environment classes"></div>
<div class="legend" id="legend"></div>
<div id="status">Loading…</div>
<details><summary>How to read this map</summary><div id="method"></div></details>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
(function(){
'use strict';
// The Worker bundler may wrap named inner functions in __name(); define it so the embedded code runs as is.
var __name=function(f){return f;};
${valueAt.toString()}
${bandOf.toString()}
const HAZARDS={organised:'Organised severe',development:'Storm development',hail:'Large hail',wind:'Damaging wind',rain:'Heavy rain'};
const COLOURS=[null,[78,227,182,.30],[255,195,106,.46],[255,124,138,.58]];
const EDGE=[null,[78,227,182,.85],[255,195,106,.95],[255,124,138,1]];
const CENTRES={toowoomba:[-27.56,151.95],warwick:[-28.22,152.03],brisbane:[-27.47,153.03],mooloolah:[-26.77,152.96],kingaroy:[-26.54,151.84]};
const qs=new URLSearchParams(location.search);
const area=CENTRES[qs.get('area')]?qs.get('area'):'toowoomba';
let hazard=HAZARDS[qs.get('hazard')]?qs.get('hazard'):'organised',periodId=null,data=null,overlay=null,gridBox=null;
const el=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const map=L.map('map',{center:CENTRES[area],zoom:7,minZoom:6,maxZoom:10,zoomControl:true});
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors · Model data &copy; Open-Meteo.com'}).addTo(map);
const towns=L.layerGroup().addTo(map),warnLayer=L.layerGroup().addTo(map);
const aest=iso=>new Date(iso).toLocaleString('en-AU',{timeZone:'Australia/Brisbane',weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit',hour12:true});
const mercY=lat=>Math.log(Math.tan(Math.PI/4+lat*Math.PI/360));
const latFromMercY=y=>(2*Math.atan(Math.exp(y))-Math.PI/2)*180/Math.PI;
function period(){return data.periods.find(p=>p.id===periodId)||data.periods[0];}
function render(){
 if(!data||!data.periods||!data.periods.length)return;
 const g=data.grid,p=period(),levels=p.levels[hazard];
 const south=g.lat0-g.step/2,north=g.lat0+(g.nlat-0.5)*g.step,west=g.lon0-g.step/2,east=g.lon0+(g.nlon-0.5)*g.step;
 // Rows are spaced evenly in Web Mercator (as Leaflet draws the image), so every pixel sits at its true latitude.
 const W=Math.round((east-west)/0.01),H=Math.round(W*(mercY(north)-mercY(south))/((east-west)*Math.PI/180));
 const cv=document.createElement('canvas');cv.width=W;cv.height=H;const ctx=cv.getContext('2d'),img=ctx.createImageData(W,H);
 const band=new Int8Array(W*H).fill(-1);
 const y0=mercY(north),dy=(mercY(north)-mercY(south))/H;
 for(let y=0;y<H;y++){const lat=latFromMercY(y0-(y+0.5)*dy);
  for(let x=0;x<W;x++){const b=bandOf(valueAt(levels,g,lat,west+(x+0.5)*(east-west)/W));band[y*W+x]=b===null?-1:b;}}
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const i=y*W+x,b=band[i];if(b<1)continue;
  const edge=(x+1<W&&band[i+1]!==b)||(y+1<H&&band[i+W]!==b)||(x>0&&band[i-1]!==b)||(y>0&&band[i-W]!==b);
  const c=edge?EDGE[b]:COLOURS[b];const o=i*4;img.data[o]=c[0];img.data[o+1]=c[1];img.data[o+2]=c[2];img.data[o+3]=Math.round(c[3]*255);
 }
 ctx.putImageData(img,0,0);
 if(overlay)map.removeLayer(overlay);
 overlay=L.imageOverlay(cv.toDataURL(),[[south,west],[north,east]],{interactive:false,className:'shade'}).addTo(map);
 if(!gridBox)gridBox=L.rectangle([[south,west],[north,east]],{color:'#5ce0e9',weight:1,opacity:.35,fill:false,dashArray:'4 4',interactive:false}).addTo(map);
 const counts=[0,0,0,0];levels.forEach(v=>{if(v!==null)counts[v]++;});
 el('status').textContent=HAZARDS[hazard]+' · '+p.label+' ('+aest(p.from_utc)+' – '+aest(p.to_utc)+'). '+
  (counts[3]?counts[3]+' grid points strongly supportive. ':'')+(counts[2]?counts[2]+' elevated. ':'')+
  (!counts[1]&&!counts[2]&&!counts[3]?'No grid point above limited evidence. ':'')+'Tap the map for a grid point.';
 for(const b of document.querySelectorAll('#hazards .chip'))b.setAttribute('aria-pressed',String(b.dataset.h===hazard));
 for(const b of document.querySelectorAll('#periods .chip'))b.setAttribute('aria-pressed',String(b.dataset.p===p.id));
}
function chips(){
 el('hazards').innerHTML=Object.entries(HAZARDS).map(([k,v])=>'<button class="chip" data-h="'+k+'">'+esc(v)+'</button>').join('');
 el('periods').innerHTML=data.periods.map(p=>'<button class="chip" data-p="'+esc(p.id)+'">'+esc(p.kind==='day'?p.label.replace(/ \\d+ \\w+$/,'')+' (day)':p.label)+'</button>').join('');
 el('hazards').onclick=e=>{const b=e.target.closest('.chip');if(b){hazard=b.dataset.h;render();}};
 el('periods').onclick=e=>{const b=e.target.closest('.chip');if(b){periodId=b.dataset.p;render();}};
}
function legend(){
 const labels=data.level_labels;
 el('legend').innerHTML=[1,2,3].map(l=>'<span><i style="background:rgba('+COLOURS[l].slice(0,3)+','+Math.min(1,COLOURS[l][3]+.25)+')"></i>'+esc(labels[l])+'</span>').join('')+
  '<span><i style="background:transparent"></i>'+esc(labels[0])+' (no shading)</span>';
}
map.on('click',e=>{
 if(!data)return;const g=data.grid,p=period();
 const r=Math.round((e.latlng.lat-g.lat0)/g.step),c=Math.round((e.latlng.lng-g.lon0)/g.step);
 if(r<0||r>=g.nlat||c<0||c>=g.nlon){L.popup().setLatLng(e.latlng).setContent('Outside the mapped area.').openOn(map);return;}
 const k=r*g.nlon+c,lv=p.levels[hazard][k],agree=p.models_at_or_above[hazard][k];
 const per=Object.entries(p.per_model||{}).map(([m,h])=>esc(m)+': '+esc(h[hazard][k]===null?'n/a':data.level_labels[h[hazard][k]])).join('<br>');
 L.popup().setLatLng(g.points[k]).setContent('<b>'+esc(lv===null?'Insufficient information':data.level_labels[lv])+'</b><br>'+esc(HAZARDS[hazard])+' · '+esc(p.label)+
  '<br>Grid point '+Math.abs(g.points[k][0]).toFixed(2)+'°S '+g.points[k][1].toFixed(2)+'°E'+
  (agree!==null?'<br>'+agree+' of '+p.models_reporting[k]+' models at this level or higher':'')+'<br><span style="color:#94adbf">'+per+'</span>').openOn(map);
});
// Main towns are always labelled; the rest get labels from zoom 9, so labels do not collide.
const MAIN_TOWNS=['toowoomba','dalby','warwick','stanthorpe','kingaroy','gympie','brisbane','ipswich','nambour','millmerran','inglewood'];
function drawTowns(){
 towns.clearLayers();
 const zoomed=map.getZoom()>=9;
 for(const t of data.towns||[]){
  const here=t.id===area;
  const m=L.circleMarker([t.latitude,t.longitude],{radius:here?5:3.5,color:here?'#5ce0e9':'#eaf4fa',weight:1.5,fillOpacity:.9,fillColor:here?'#5ce0e9':'#07111f',interactive:false}).addTo(towns);
  if(here||zoomed||MAIN_TOWNS.includes(t.id))m.bindTooltip(esc(t.name),{permanent:true,direction:'right',offset:[6,0],className:'town'+(here?' here':''),opacity:1});
 }
}
map.on('zoomend',()=>{if(data)drawTowns();});
async function warnings(){
 try{
  const w=await (await fetch('/api/warnings?area='+encodeURIComponent(area==='mooloolah'?'sunshine':area))).json();
  const active=(w.warnings||[]).filter(x=>x.active&&['inside_official_polygon','council_area_includes_place','town_named','district_includes_place','possible_regional'].includes(x.relevance));
  for(const x of active)for(const poly of x.polygons||[]){
   const pts=String(poly).trim().split(/\\s+/).map(s=>s.split(',').map(Number)).filter(p=>p.length===2&&p.every(Number.isFinite));
   if(pts.length>=4)L.polygon(pts,{color:'#ff7c8a',weight:2,fill:false,interactive:false}).addTo(warnLayer);
  }
  if(active.length){
   el('warn').style.display='block';
   el('warn').innerHTML='<b>'+active.length+' official BOM warning'+(active.length>1?'s':'')+' in the feed take precedence over this map.</b>'+
    '<span class="t">'+esc(active[0].title.replace(/\\s+/g,' '))+'</span>'+
    (active.length>1?'+'+(active.length-1)+' more · ':'')+'<a href="https://www.bom.gov.au/qld/warnings/" target="_blank" rel="noopener">Open BOM warnings</a>';
  }else if(w.feed_ok===false){el('warn').style.display='block';el('warn').textContent='Warning feeds could not be checked. This is not an all-clear: check BOM warnings.';}
 }catch(e){el('warn').style.display='block';el('warn').textContent='Warning feeds could not be checked. This is not an all-clear: check BOM warnings.';}
}
async function load(){
 try{
  const r=await fetch('/api/storm-map');data=await r.json();
 }catch(e){el('status').textContent='Map data unavailable. Check BOM forecasts and warnings.';return;}
 if(!data.periods||!data.periods.length){
  el('runs').textContent=data.reason||'Map data unavailable.';el('status').textContent=data.status==='building'?'The first map is being prepared. Check back soon.':'Map data unavailable. Check BOM forecasts and warnings.';return;
 }
 const wanted=qs.get('period');periodId=data.periods.some(p=>p.id===wanted)?wanted:data.periods[0].id;
 el('runs').innerHTML=data.models.map(m=>esc(m.label)+' '+(m.used?esc(aest(m.run_init_utc))+' run':'<span style="color:#ffc36a">not used: '+esc(m.reason)+'</span>')).join(' · ')+
  '<br>Built '+esc(aest(data.generated_utc))+' · '+esc(data.status==='ok'?'all three models':data.status==='partial'?'not all models available':'unavailable');
 el('method').innerHTML=[...data.notes,...data.method].map(t=>'<p>'+esc(t)+'</p>').join('')+'<p>'+esc(data.attribution)+'</p>';
 chips();legend();drawTowns();render();
 if(!qs.get('zoom')){const g=data.grid;map.fitBounds([[g.lat0-g.step/2,g.lon0-g.step/2],[g.lat0+(g.nlat-0.5)*g.step,g.lon0+(g.nlon-0.5)*g.step]],{padding:[6,6]});}
}
warnings();load();
})();
</script>
</body>
</html>`;
}
