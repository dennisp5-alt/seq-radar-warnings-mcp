// Mobile-friendly regional radar map for the existing Cloudflare Worker.
// No personal data, cookies or credentials are required.
export function radarMapHtml() {
return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="color-scheme" content="dark">
<title>Weather Recon | Radar &amp; Warnings</title><link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 64 64%27%3E%3Crect width=%2764%27 height=%2764%27 rx=%2714%27 fill=%27%230A1930%27/%3E%3Ccircle cx=%2732%27 cy=%2732%27 r=%2722%27 fill=%27none%27 stroke=%27%233A86E0%27 stroke-width=%274%27/%3E%3Ccircle cx=%2732%27 cy=%2732%27 r=%2712%27 fill=%27none%27 stroke=%27%233A86E0%27 stroke-width=%273%27/%3E%3Cpath d=%27M32 32 L49 18%27 stroke=%27%237CF4FF%27 stroke-width=%274%27 stroke-linecap=%27round%27/%3E%3Ccircle cx=%2742%27 cy=%2716%27 r=%273.5%27 fill=%27%23E8FBFF%27/%3E%3Ccircle cx=%2732%27 cy=%2732%27 r=%273.5%27 fill=%27%237CF4FF%27/%3E%3C/svg%3E"><meta name="application-name" content="Weather Recon"><meta name="apple-mobile-web-app-title" content="Weather Recon">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<style>
:root{font-family:system-ui,-apple-system,Segoe UI,Arial,sans-serif;color-scheme:dark;--ink:#e9f1fd;--muted:#aabbd0;--navy:#0b1524;--line:#34445a;--bg:#07111f}
*{box-sizing:border-box}html,body{height:100%;margin:0;background:var(--bg);color:var(--ink)}
body{display:flex;flex-direction:column;min-height:100dvh}
header{padding:12px 15px 10px;background:var(--navy);border-bottom:1px solid var(--line)}
header strong{display:block;font-size:17px;letter-spacing:.1px}
header span{font-size:12px;color:var(--muted)}
.controls{padding:9px 12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;background:#101f33;border-bottom:1px solid var(--line)}
select,button,input{font:inherit}select,button{background:#1c324d;color:var(--ink);border:1px solid #50677e;border-radius:9px;padding:8px 10px;min-height:37px}
select{flex:1;min-width:150px;max-width:300px}button{cursor:pointer}button:disabled{opacity:.45;cursor:not-allowed}
#map{height:clamp(300px,55dvh,800px);min-height:300px;flex:1;background:#152239}
.timeline{padding:10px 13px;background:#0e1b2e;border-top:1px solid var(--line)}
.timeline-labels{display:flex;justify-content:space-between;gap:10px;align-items:center;margin-bottom:6px;flex-wrap:wrap}
#frameTime{font-weight:650;font-variant-numeric:tabular-nums}
#age{color:#bed2e8;font-size:12px}
#slider{width:100%;accent-color:#62baf8}
#status{font-size:12px;color:var(--muted);padding-top:5px}
section{padding:11px 14px 15px;background:#0b1728;border-top:1px solid var(--line)}
section h2{font-size:15px;margin:0 0 7px}
#alerts{display:flex;flex-direction:column;gap:8px;max-height:190px;overflow:auto}
.alert{background:#15243a;padding:8px 10px;border-left:3px solid #dcae57;border-radius:6px;font-size:13px}
.alert a{color:#a6d7fb}.alert small{display:block;color:var(--muted);margin-top:3px}
.foot{font-size:11px;color:var(--muted);line-height:1.45;margin:9px 0 0}
.foot a{color:#b1daf6}
.leaflet-control-attribution{font-size:10px!important}
@media (min-width:900px){#map{height:64dvh}section{max-height:350px}}
</style>
</head>
<body>
<header><strong>Weather Recon · Radar</strong><span>Observed radar history · Queensland official warning feeds · Times in AEST (Brisbane)</span></header>
<div class="controls">
<label for="place" style="font-size:12px">Area</label>
<select id="place">
<option value="toowoomba">Toowoomba / Darling Downs</option>
<option value="brisbane">Brisbane / Moreton Bay</option>
<option value="sunshine">Sunshine Coast</option>
<option value="kingaroy">Kingaroy / South Burnett</option>
<option value="seq">All southeast Queensland</option>
</select>
<button id="play" type="button" disabled>Play radar</button>
<button id="refresh" type="button">Refresh</button>
</div>
<div id="map" role="region" aria-label="Southeast Queensland map with past radar imagery"></div>
<div class="timeline">
<div class="timeline-labels"><span id="frameTime">Loading recent radar…</span><span id="age"></span></div>
<input id="slider" type="range" min="0" max="0" step="1" value="0" disabled aria-label="Radar frame time">
<div id="status" aria-live="polite">Checking radar feed…</div>
</div>
<section>
<h2>BOM observed conditions</h2>
<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px">
<label for="station" style="font-size:12px;color:#aabbd0">Observation station</label>
<select id="station" style="font-size:12px">
<option value="toowoomba">Toowoomba</option><option value="wellcamp">Wellcamp Airport</option>
<option value="oakey">Oakey Aero</option><option value="warwick">Warwick</option>
<option value="brisbane">Brisbane Airport</option>
<option value="sunshine">Sunshine Coast Airport</option><option value="kingaroy">Kingaroy</option>
<option value="dalby">Dalby Airport</option><option value="gatton">Gatton</option>
</select></div>
<div id="observed" class="alert">Checking station feed…</div>
<p class="foot">Real measured station observations, not model estimates. Rain since 9am is a running total and resets daily. A station does not represent every nearby suburb. <a id="stormLink" target="_blank" rel="noopener noreferrer" href="/api/storm?area=toowoomba">View free storm diagnostics (JSON)</a>.</p>
</section>
<section>
<h2>Queensland warning-feed entries</h2>
<div id="alerts">Checking official warning feeds…</div>
<p class="foot">Warnings may have expired, been cancelled or apply outside this map. Not an official warning display. Confirm on <a href="https://www.bom.gov.au/weather-and-climate/warnings-and-alerts" target="_blank" rel="noopener noreferrer">BOM warnings</a> or <a href="https://www.disaster.qld.gov.au/current-warnings" target="_blank" rel="noopener noreferrer">Queensland current warnings</a>. Past radar is not a future storm track. Radar data © <a href="https://www.rainviewer.com/" target="_blank" rel="noopener noreferrer">RainViewer</a>; map © OpenStreetMap contributors.</p>
</section>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
(function(){
'use strict';
const places={
toowoomba:{center:[-27.55,151.95],zoom:7},
brisbane:{center:[-27.47,153.03],zoom:7},
sunshine:{center:[-26.66,153.05],zoom:7},
kingaroy:{center:[-26.54,151.84],zoom:7},
seq:{center:[-27.25,152.48],zoom:6}
};
const el=(id)=>document.getElementById(id);
const map=L.map('map',{center:places.toowoomba.center,zoom:7,minZoom:4,maxZoom:10});
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
}).addTo(map);
const radarGroup=L.layerGroup().addTo(map);
let frames=[],radarHost='',frameIndex=0,playing=null,valid=false;
const aest=(unix)=>new Date(unix*1000).toLocaleString('en-AU',{timeZone:'Australia/Brisbane',day:'numeric',month:'short',hour:'numeric',minute:'2-digit',hour12:true});
function stop(){if(playing){clearInterval(playing);playing=null;}el('play').textContent='Play radar';}
function loadFrame(index){
 if(!valid||!frames.length)return;
 frameIndex=Math.min(Math.max(0,index),frames.length-1);
 const f=frames[frameIndex];
 radarGroup.clearLayers();
 L.tileLayer(radarHost+f.path+'/256/{z}/{x}/{y}/2/1_1.png',{
  tileSize:256,maxNativeZoom:7,maxZoom:10,opacity:.75,attribution:'Radar &copy; <a href="https://www.rainviewer.com/">RainViewer</a>',crossOrigin:true
 }).addTo(radarGroup);
 el('slider').value=String(frameIndex);
 el('frameTime').textContent=aest(f.timestamp)+' AEST';
 el('status').textContent='Past observed radar (10-minute frame spacing). Map colours indicate radar returns, not storm severity.';
}
async function getJson(url){
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),12000);
 try{const r=await fetch(url,{cache:'no-store',signal:controller.signal});if(!r.ok)throw new Error('HTTP '+r.status);return await r.json();}finally{clearTimeout(timeout);}
}
async function loadRadar(){
 stop(); el('status').textContent='Refreshing radar frames…';
 try{
  const d=await getJson('/api/radar');
  const age=Number(d.newest_frame_age_minutes);
  valid=d.status==='ok' && Array.isArray(d.frames)&&d.frames.length>0&&d.host==='https://tilecache.rainviewer.com';
  if(!valid)throw new Error(d.error||'Radar unavailable or stale; status: '+String(d.status));
  frames=d.frames; radarHost=d.host;
  el('slider').max=String(frames.length-1);
  el('slider').disabled=false;
  el('play').disabled=false;
  el('age').textContent='Latest frame '+age.toFixed(1)+' min old';
  loadFrame(frames.length-1);
 } catch(e){
  valid=false;frames=[];radarGroup.clearLayers();el('slider').disabled=true;el('play').disabled=true;
  el('frameTime').textContent='Radar currently unavailable';
  el('status').textContent='Unable to verify fresh radar: '+e.message+' — use BOM radar instead.';
  el('age').textContent='';
 }
}
function addLine(parent,text,tag){
 const node=document.createElement(tag||'div');node.textContent=text;parent.appendChild(node);return node;
}
async function loadWarnings(){
 const parent=el('alerts');parent.textContent='Checking official sources…';
 try{
  const loc=el('place').value;
  const d=await getJson('/api/warnings'+(loc==='seq'?'':'?area='+encodeURIComponent(loc)));parent.textContent='';
  if(d.errors && d.errors.length)addLine(parent,'Warning: '+d.errors.length+' official source(s) unavailable. Coverage is incomplete.');
  if(d.status==='unavailable_not_all_clear'){addLine(parent,'Warning status unknown — consult official sources.');return;}
  const list=Array.isArray(d.warnings)?d.warnings:[];
  if(!list.length){addLine(parent,'No feed entries returned. This is not an all-clear.');return;}
  for(const w of list.slice(0,16)){
   const outer=document.createElement('div');outer.className='alert';
   const a=document.createElement('a');a.href=/^https:\\/\\//i.test(w.url||'')?w.url:'https://www.bom.gov.au/weather-and-climate/warnings-and-alerts';a.target='_blank';a.rel='noopener noreferrer';a.textContent=w.title||'Weather warning';outer.appendChild(a);
   const bits=[];if(w.validity)bits.push(w.validity.replace(/_/g,' '));if(w.regional_screen)bits.push(w.regional_screen==='possible_regional_match'?'Possible area relevance (keyword only)':'Area not verified');if(w.issued)bits.push('Published: '+w.issued);
   if(w.areas&&w.areas.length)bits.push('Areas: '+w.areas.slice(0,4).join(', '));
   if(bits.length)addLine(outer,bits.join(' | '),'small');
   parent.appendChild(outer);
  }
 }catch(e){parent.textContent='Warning feeds unavailable: '+e.message+'. Check BOM and Queensland Government pages.';}
}
async function loadObservations(){
 const parent=el('observed');parent.textContent='Checking BOM station feed…';
 const station=el('station').value;
 try{
  const d=await getJson('/api/observations?station='+encodeURIComponent(station));
  parent.textContent='';
  if(!['ok','stale_observations'].includes(d.status)){
   addLine(parent,'Station measurements unavailable — not zero or no rain.');
   if(d.station_page){const a=document.createElement('a');a.href=d.station_page;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Open BOM station observations';parent.appendChild(a);}return;
  }
  const o=d.latest||{};
  const format=(n,unit)=>n===null||n===undefined?'—':String(n)+(unit||'');
  addLine(parent,(d.station_label||'Station')+' · '+d.status.replace(/_/g,' ')+' · '+d.observation_age_minutes+' min old');
  addLine(parent,'Temperature '+format(o.temperature_c,'°C')+' · Dew point '+format(o.dew_point_c,'°C')+' · Humidity '+format(o.relative_humidity_percent,'%'));
  addLine(parent,'Wind '+format(o.wind_kmh,' km/h')+' · Gust '+format(o.gust_kmh,' km/h')+' · Rain since 9am '+format(o.rain_since_9am_mm,' mm'));
  const a=document.createElement('a');a.href=d.station_page;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Verify at BOM';parent.appendChild(a);
 }catch(e){parent.textContent='BOM station data unavailable: '+e.message+'. Consult the official BOM observations page.';}
}
function updateStormLink(){
 const map={toowoomba:'toowoomba',brisbane:'brisbane',sunshine:'mooloolah',kingaroy:'kingaroy',seq:'toowoomba'};
 const v=el('place').value;
 el('stormLink').href='/api/storm?area='+encodeURIComponent(map[v]||(v.indexOf('q:')===0?v:'toowoomba'));
}
el('place').addEventListener('change',function(){const p=places[this.value]||places.toowoomba;map.setView(p.center,p.zoom);updateStormLink();loadWarnings();});
el('slider').addEventListener('input',function(){stop();loadFrame(Number(this.value));});
el('play').addEventListener('click',function(){if(playing){stop();return;}if(!valid)return;el('play').textContent='Pause radar';playing=setInterval(()=>loadFrame((frameIndex+1)%frames.length),850);});
el('station').addEventListener('change',loadObservations);
el('refresh').addEventListener('click',function(){loadRadar();loadWarnings();loadObservations();});
const qs=new URLSearchParams(location.search),selected=qs.get('place');
if(selected&&Object.hasOwn(places,selected)){el('place').value=selected;map.setView(places[selected].center,places[selected].zoom);}
// Phase 9: any Queensland town place from the app (?area=q:roma&lat=&lon=&label=&station=bom:94515).
const qa=qs.get('area')||'',qlat=Number(qs.get('lat')),qlon=Number(qs.get('lon'));
if(/^q:[a-z0-9-]{1,40}$/.test(qa)&&qlat<-9&&qlat>-30&&qlon>137&&qlon<154){
 places[qa]={center:[qlat,qlon],zoom:7};
 const o=document.createElement('option');o.value=qa;o.textContent=(qs.get('label')||qa.slice(2)).slice(0,40);el('place').appendChild(o);
 el('place').value=qa;map.setView(places[qa].center,7);
 const st=qs.get('station')||'';
 if(/^bom:[0-9]{5}$/.test(st)){const so=document.createElement('option');so.value=st;so.textContent=(qs.get('station_label')||'Nearest BOM station').slice(0,40);el('station').appendChild(so);el('station').value=st;}
}
updateStormLink();loadRadar();loadWarnings();loadObservations();
setInterval(()=>{if(!document.hidden){loadRadar();loadWarnings();loadObservations();}},300000);
})();
</script>
</body>
</html>`;
}
