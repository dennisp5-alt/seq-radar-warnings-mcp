// Zero-dependency mobile weather intelligence dashboard.
// HTML is self-contained; all weather data comes from existing read-only endpoints.
export function dashboardHtml(){
return String.raw`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#0b1525"><title>Weather Recon Australia | Dashboard</title><link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 64 64%27%3E%3Crect width=%2764%27 height=%2764%27 rx=%2714%27 fill=%27%230A1930%27/%3E%3Ccircle cx=%2732%27 cy=%2732%27 r=%2722%27 fill=%27none%27 stroke=%27%233A86E0%27 stroke-width=%274%27/%3E%3Ccircle cx=%2732%27 cy=%2732%27 r=%2712%27 fill=%27none%27 stroke=%27%233A86E0%27 stroke-width=%273%27/%3E%3Cpath d=%27M32 32 L49 18%27 stroke=%27%237CF4FF%27 stroke-width=%274%27 stroke-linecap=%27round%27/%3E%3Ccircle cx=%2742%27 cy=%2716%27 r=%273.5%27 fill=%27%23E8FBFF%27/%3E%3Ccircle cx=%2732%27 cy=%2732%27 r=%273.5%27 fill=%27%237CF4FF%27/%3E%3C/svg%3E"><meta name="application-name" content="Weather Recon"><meta name="apple-mobile-web-app-title" content="Weather Recon">
<style>
:root{color-scheme:dark;--bg:#08121f;--panel:#111f31;--panel2:#16283d;--line:#2c4058;--ink:#eaf3ff;--muted:#a9bfd6;--cyan:#64c5f5;--yellow:#f3bd62;--green:#68d3ab;--red:#f08482;font-family:system-ui,-apple-system,Roboto,Segoe UI,sans-serif}
*{box-sizing:border-box}html,body{margin:0;min-height:100%;background:var(--bg);color:var(--ink)}a{color:#a8dfff}
main{max-width:1250px;margin:auto;padding:0 13px 34px}
header{border-bottom:1px solid var(--line);padding:17px 15px;background:#0e1c2c}header>div{max-width:1250px;margin:auto}
h1{font-size:22px;font-weight:750;letter-spacing:-.4px;margin:0 0 5px}h2{font-size:18px;margin:0 0 12px}h3{font-size:15px;margin:0 0 8px}
.sub{font-size:12px;color:var(--muted)}.status{font-size:12px;padding-top:7px;color:var(--muted)}
.topbar{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:9px;margin:14px 0}
label{font-size:12px;color:var(--muted);display:block;margin-bottom:5px}
select,input,button{font:inherit;color:var(--ink);border:1px solid #455d77;border-radius:10px;min-height:40px}
select,input{width:100%;padding:8px 10px;background:#15283d}button{cursor:pointer;background:#1c3852;padding:8px 14px}
button.main{background:#176c9f;border-color:#277eae;font-weight:650}button:disabled{opacity:.5}
.tabs{display:flex;overflow-x:auto;gap:7px;margin:13px 0;padding-bottom:5px}
.tabs button{white-space:nowrap;background:#14263c;border-color:#32475f;font-size:13px}
.tabs button[aria-selected=true]{background:#276287;border-color:#63b7df}
.panel{border:1px solid var(--line);background:var(--panel);border-radius:14px;padding:13px;margin-bottom:12px;box-shadow:0 2px 14px #0001}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:9px;margin-bottom:13px}
.metric{padding:14px;background:#112539;border:1px solid var(--line);border-radius:12px;min-height:97px}
.metric b{font-size:24px;display:block;margin:8px 0 3px;font-variant-numeric:tabular-nums}
.metric small{color:var(--muted);font-size:11px}
.pills{display:flex;gap:7px;flex-wrap:wrap}
.pill{background:#1f354a;border:1px solid #3e5369;border-radius:999px;padding:4px 9px;font-size:12px}
.ok{color:var(--green)}.warn{color:var(--yellow)}.bad{color:var(--red)}
.table-scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:13px;min-width:510px}th,td{padding:10px 8px;text-align:left;border-bottom:1px solid var(--line)}th{font-size:12px;color:var(--muted);font-weight:600}td.num{text-align:right;font-variant-numeric:tabular-nums}
.flex{display:flex;align-items:center;gap:9px;flex-wrap:wrap}.grow{flex:1}
.chart-holder{min-height:215px;background:#0c1c2b;border-radius:10px;padding:9px}
.chart{width:100%;height:235px;display:block}.legend{display:flex;gap:13px;flex-wrap:wrap;font-size:12px;color:var(--muted)}
.legend i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:5px}.note{font-size:12px;color:var(--muted);line-height:1.5}
.warning-card{border-left:3px solid var(--yellow);background:#192c40;padding:9px 11px;border-radius:5px;margin:7px 0;font-size:13px}
.warning-card a{font-weight:600}.warning-card small{display:block;color:var(--muted);margin-top:5px}
section[hidden]{display:none}.foot{font-size:12px;color:var(--muted);line-height:1.65;margin:13px 0}
button:hover{filter:brightness(1.12)}
@media(min-width:800px){h1{font-size:27px}.dashboard-cols{display:grid;grid-template-columns:1.45fr 1fr;gap:12px}.panel{padding:18px}.chart{height:285px}}
</style></head><body>
<header><div><h1>Weather Recon Australia</h1><div class="sub">Numerical models · BOM observations · official warning feeds · southeastern Queensland</div></div></header>
<main>
<div class="topbar">
<div><label for="area">Forecast region</label><select id="area"><option value="toowoomba">Toowoomba / Darling Downs</option><option value="brisbane">Brisbane</option><option value="mooloolah">Sunshine Coast / Mooloolah Valley</option><option value="kingaroy">Kingaroy / South Burnett</option><option value="warwick">Warwick / Southern Downs</option></select></div>
<div><label for="day">Forecast day (AEST)</label><input id="day" type="date"></div>
<div><label for="station">BOM observation station</label><select id="station">
<option value="toowoomba">Toowoomba</option><option value="wellcamp">Wellcamp Airport</option><option value="oakey">Oakey Aero</option><option value="warwick">Warwick</option><option value="gatton">Gatton</option><option value="dalby">Dalby Airport</option><option value="kingaroy">Kingaroy</option><option value="brisbane">Brisbane Airport</option><option value="sunshine">Sunshine Coast Airport</option></select></div>
<div style="display:flex;align-items:end"><button class="main" id="refresh" style="width:100%">Refresh weather</button></div>
</div>
<div class="flex" style="margin-bottom:8px"><span class="pill" id="forecastState">Forecast not loaded</span><span class="pill" id="obsState">Observations not loaded</span><span class="sub" id="refreshTime"></span></div>
<div class="tabs" role="tablist" aria-label="Weather dashboard sections"><button type="button" aria-selected="true" data-tab="forecast">Forecast models</button><button type="button" aria-selected="false" data-tab="observations">Actual observations & warnings</button><button type="button" aria-selected="false" data-tab="verification">Forecast accuracy & health</button></div>
<section id="tab-forecast">
<div class="grid">
<div class="metric"><small>Peak model CAPE</small><b id="peakCape">—</b><small>J/kg · instability, not a warning</small></div>
<div class="metric"><small>Largest model rain total</small><b id="maxRain">—</b><small>mm · model grid, 11 am–8 pm</small></div>
<div class="metric"><small>Maximum proxy shear</small><b id="maxShear">—</b><small>km/h · 850–500 hPa wind difference</small></div>
<div class="metric"><small>Observed station gust</small><b id="obsGust">—</b><small id="obsGustLabel">Awaiting BOM observation</small></div>
</div>
<div class="panel"><div class="flex" style="justify-content:space-between;margin-bottom:9px"><h2 style="margin:0">Hourly model comparison</h2><select id="variable" style="width:auto;min-width:138px"><option value="cape_jkg">CAPE (J/kg)</option><option value="precipitation_mm">Rainfall (mm/h)</option><option value="shear_850_to_500hpa_kmh">850–500 hPa shear (km/h)</option><option value="environmental_gust_kmh">Environmental gust (km/h)</option></select></div>
<div class="chart-holder"><svg id="chart" class="chart" role="img" aria-label="Hourly numerical model comparison" viewBox="0 0 800 265" preserveAspectRatio="none"></svg></div><div class="legend" id="legend"></div><p class="note">ECMWF, NOAA GFS and DWD ICON are separate model predictions. Pressure-layer shear is a diagnostic proxy, not an observed 0–6 km bulk-shear measurement. Thunderstorm gusts may exceed predicted background gusts.</p></div>
<div class="panel"><h2>Model detail and source health</h2><div id="modelTable" class="table-scroll">Loading numerical guidance…</div><div class="note" id="modelNote"></div></div>
<div class="panel"><div class="flex" style="justify-content:space-between"><h3 style="margin:0">Forecast accuracy</h3><a href="/accuracy" target="_blank" rel="noopener noreferrer">Open the accuracy report</a></div><p class="note">How archived forecasts compared with BOM measurements and reports: severe-weather scores, timing, model errors and evidence quality. Scores show as insufficient evidence until enough cases exist.</p></div>
<div class="panel"><div class="flex" style="justify-content:space-between"><h3 style="margin:0">Historical radar</h3><a href="/map" target="_blank" rel="noopener noreferrer">Open interactive radar</a></div><p class="note">RainViewer shows past radar returns, not future radar nowcasts. Check BOM radar and warnings during severe weather.</p></div>
</section>
<section id="tab-observations" hidden><div class="dashboard-cols"><div><div class="panel"><h2>Observed station conditions</h2><div id="observationDetails">Loading BOM data…</div></div></div><div><div class="panel"><h2>Queensland official warning-feed entries</h2><div id="warningDetails">Loading warnings…</div><p class="note">A matching area keyword does not prove your address is within the warning polygon. Open the linked official warning to confirm its present status.</p></div></div></div></section>
<section id="tab-verification" hidden>
<div class="panel"><h2>Check how models performed</h2><p class="note">This compares individually archived ECMWF/GFS/ICON runs against actual BOM station measurements. Results only refer to one station and one day. The same-hour rule prevents misleading model rankings.</p>
<div class="flex" style="margin:10px 0"><label for="verifyDay" style="margin:0">Observed day (AEST)</label><input id="verifyDay" type="date" style="width:190px"><button class="main" id="verify">Run verification</button><button id="export">Export saved CSV</button></div>
<div id="verificationResult">Choose yesterday or the day before and press Run verification.</div>
<div class="note" id="savedCount" style="padding-top:8px"></div></div>
<div class="panel"><div class="flex" style="justify-content:space-between"><h2 style="margin:0">Multi-day forecast skill</h2><button id="history">Load long-term history</button></div>
<p class="note">Automatic daily accuracy records become available after a free Cloudflare D1 database is attached. Until then, manual verification and CSV downloads still work. No paid service is required.</p>
<div id="skillHistory">No stored long-term history loaded.</div>
<div id="reliabilityHistory" style="margin-top:12px"></div></div>
<div class="panel"><h2>Upstream feed diagnostics</h2><button id="health">Check source health</button><div id="healthResults" style="margin-top:10px">Radar, warning and station status can be checked independently.</div></div>
</section>
<p class="foot">Data: BOM (station observations and official warnings), Queensland Government CAP-AU, Open-Meteo models (ECMWF, NOAA, DWD), and RainViewer. <strong>Not an official weather-warning service.</strong> Always follow <a href="https://www.bom.gov.au/weather-and-climate/warnings-and-alerts" target="_blank" rel="noopener noreferrer">BOM warnings</a>. Source outages, incomplete station readings and missing model fields are shown explicitly. Dashboard weather refresh is manual. Optional automated history requires D1 setup; until then, saved verification results remain in this browser. © Data providers under applicable licences.</p>
</main>
<script>
(function(){
'use strict';
const $=id=>document.getElementById(id), colour=['#65c8f8','#f1b768','#73d7aa'],models=['ecmwf_ifs025','ncep_gfs_seamless','dwd_icon_global'],names=['ECMWF','GFS','ICON'];
const state={forecast:null,observed:null,warnings:null,verification:null};
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const display=(v,unit='',digits=0)=>v===null||v===undefined||!Number.isFinite(Number(v))?'—':Number(v).toFixed(digits)+unit;
const aestDay=()=>new Date(Date.now()+10*3600000).toISOString().slice(0,10);
const offsetDate=(day,n)=>new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const utcTime=s=>{const d=new Date(s);return Number.isNaN(d.getTime())?'Time unknown':d.toLocaleString('en-AU',{timeZone:'Australia/Brisbane',day:'numeric',month:'short',hour:'numeric',minute:'2-digit',hour12:true})+' AEST';};
const hasValue=x=>x!==null&&x!==undefined&&Number.isFinite(Number(x));
async function getJson(path,timeoutMs=30000){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
 try{const response=await fetch(path,{cache:'no-store',signal:controller.signal});if(!response.ok)throw Error('HTTP '+response.status);return await response.json();}
 finally{clearTimeout(timer);}
}
function status(id,message,kind=''){const el=$(id);el.textContent=message;el.className='pill '+kind;}
function modelRows(){const data=state.forecast;return (data&&Array.isArray(data.models)?data.models:[]);}
function plot(){
 const variable=$('variable').value,series=modelRows().filter(x=>x.status==='ok').map(m=>({name:names[Math.max(0,models.indexOf(m.model))],colour:colour[Math.max(0,models.indexOf(m.model))],values:(m.hourly||[]).filter(r=>hasValue(r[variable])).map(r=>({hour:String(r.time_aest||'').slice(11,16),value:Number(r[variable])}))}));
 const svg=$('chart');svg.textContent=''; const NS='http://www.w3.org/2000/svg';
 const add=(tag,atts,text)=>{const e=document.createElementNS(NS,tag);for(const [k,v]of Object.entries(atts||{}))e.setAttribute(k,String(v));if(text!==undefined)e.textContent=String(text);svg.appendChild(e);return e;};
 const hours=[...new Set(series.flatMap(s=>s.values.map(x=>x.hour)))].filter(h=>/^\d\d:\d\d$/.test(h)).sort();
 const all=series.flatMap(s=>s.values.map(v=>v.value)).filter(Number.isFinite);
 if(!all.length){add('text',{x:28,y:120,fill:'#b7cbe1','font-size':20},'No valid model data available');$('legend').textContent='';return;}
 const max=Math.max(1,...all)*1.14,left=66,right=775,top=14,bottom=226;
 const x=h=>left+(Math.max(0,hours.indexOf(h))/Math.max(1,hours.length-1))*(right-left);
 const y=v=>bottom-(v/max)*(bottom-top);
 for(let i=0;i<=4;i++){const yy=top+(bottom-top)*i/4;add('line',{x1:left,x2:right,y1:yy,y2:yy,stroke:'#314458','stroke-width':1});
 add('text',{x:57,y:yy+4,fill:'#a8bfd5','font-size':13,'text-anchor':'end'},display(max*(1-i/4),'',0));}
 hours.forEach((h,i)=>{if(i%2===0||i===hours.length-1)add('text',{x:x(h),y:253,fill:'#b0c3d7','font-size':13,'text-anchor':'middle'},h);});
 series.forEach(s=>{
  const pts=s.values.filter(p=>hours.includes(p.hour)).sort((a,b)=>a.hour.localeCompare(b.hour));
  if(!pts.length)return;
  add('polyline',{points:pts.map(p=>x(p.hour)+','+y(p.value)).join(' '),fill:'none',stroke:s.colour,'stroke-width':3,'stroke-linejoin':'round','stroke-linecap':'round'});
  pts.forEach(p=>add('circle',{cx:x(p.hour),cy:y(p.value),r:3,fill:s.colour}));
 });
 $('legend').innerHTML=series.map(s=>'<span><i style="background:'+s.colour+'"></i>'+safe(s.name)+'</span>').join('');
}
function renderForecast(){
 const d=state.forecast;
 if(!d){return;}
 const ok=modelRows().filter(m=>m.status==='ok');
 const maxi=field=>{const v=ok.map(m=>Number(m[field])).filter(Number.isFinite);return v.length?Math.max(...v):null;};
 $('peakCape').textContent=display(maxi('max_cape_jkg'));
 $('maxRain').textContent=display(maxi('afternoon_precipitation_mm'),' mm',1);
 $('maxShear').textContent=display(maxi('max_shear_850_to_500hpa_kmh'),' km/h',0);
 status('forecastState',d.status==='ok'?'3 models available':d.status==='partial'?'Partial model coverage':'Model service unavailable',d.status==='ok'?'ok':'warn');
 const table='<table><thead><tr><th>Model</th><th>CAPE peak</th><th>Rain</th><th>Shear proxy</th><th>Provider</th></tr></thead><tbody>'+
  modelRows().map(m=>'<tr><td>'+safe(m.model_label||m.model)+'</td><td>'+display(m.max_cape_jkg)+'</td><td>'+display(m.afternoon_precipitation_mm,' mm',1)+'</td><td>'+display(m.max_shear_850_to_500hpa_kmh,' km/h')+'</td><td>'+safe(m.status==='ok'?'OK ('+(m.source_attempts||1)+' attempts)':'Unavailable')+'</td></tr>').join('')+'</tbody></table>';
 $('modelTable').innerHTML=table;
 $('modelNote').textContent=(d.source_status_note||'')+' · As retrieved '+utcTime(d.checked_utc)+'. Missing variables are not zero. No individual model initialization timestamp was supplied.';
 plot();
}
function renderObs(){
 const d=state.observed;
 if(!d){return;}
 const ready=d.status==='ok'||d.status==='stale_observations',o=d.latest||{};
 status('obsState',ready?(d.status==='ok'?'BOM measured · fresh':'BOM measured · stale'):'BOM station unavailable',d.status==='ok'?'ok':'warn');
 $('obsGust').textContent=ready?display(o.gust_kmh,' km/h'):'—';
 $('obsGustLabel').textContent=ready?safe(d.station_label||'Station')+' · '+d.observation_age_minutes+' min old':'No verified station measurement';
 const rows=[['Temperature',display(o.temperature_c,'°C',1)],['Dew point',display(o.dew_point_c,'°C',1)],['Relative humidity',display(o.relative_humidity_percent,'%')],['Wind',display(o.wind_kmh,' km/h')],['Wind gust',display(o.gust_kmh,' km/h')],['Rain since 9am',display(o.rain_since_9am_mm,' mm',1)]];
 $('observationDetails').innerHTML=ready?
 '<div class="pills"><span class="pill '+(d.status==='ok'?'ok':'warn')+'">'+safe(d.status.replace(/_/g,' '))+'</span><span class="pill">'+safe(utcTime(d.observed_utc))+'</span></div><div class="table-scroll"><table><tbody>'+
 rows.map(([k,v])=>'<tr><td>'+safe(k)+'</td><td class="num">'+safe(v)+'</td></tr>').join('')+
 '</tbody></table></div><p class="note">Rain since 9 am is cumulative; it is not an hourly rate. <a href="'+safe(d.station_page||'#')+'" target="_blank" rel="noopener noreferrer">BOM station source</a></p>':
 '<p class="warn">Station feed is unavailable or stale. Missing measurements must not be treated as zero.</p>';
}
function renderWarnings(){
 const d=state.warnings,el=$('warningDetails');
 if(!d){el.textContent='Warnings not loaded';return;}
 const errors=Array.isArray(d.errors)?d.errors:[],w=Array.isArray(d.warnings)?d.warnings:[];
 let html=errors.length?'<p class="warn">Warning source failure: '+errors.length+' provider(s). Coverage incomplete.</p>':'';
 if(!w.length)html+='<p class="warn">No warning-feed entries. This is NOT an official all-clear.</p>';
 for(const item of w.slice(0,10)){
  const flag=item.validity==='final_or_cancellation_notice'?'Final or cancellation notice':item.regional_screen==='possible_regional_match'?'Possible area match':'Area unverified';
  html+='<div class="warning-card"><a href="'+safe(item.url||'https://www.bom.gov.au/weather-and-climate/warnings-and-alerts')+'" target="_blank" rel="noopener noreferrer">'+safe(item.title||'Warning entry')+'</a><small>'+safe(flag)+' · '+safe(utcTime(item.issued_utc||item.issued))+'</small></div>';
 }
 el.innerHTML=html;
}
function renderVerification(){
 const d=state.verification,el=$('verificationResult');
 if(!d)return;
 if(!Array.isArray(d.comparisons)){el.innerHTML='<p class="warn">'+safe(d.note||d.status||'Verification not available')+'</p>';return;}
 const rows=d.comparisons.map(m=>'<tr><td>'+safe(names[Math.max(0,models.indexOf(m.model))])+'</td><td>'+safe(m.status)+'</td><td class="num">'+(m.matched_hours||0)+'</td><td class="num">'+display(m.temperature_mae_c,'°C',1)+'</td><td class="num">'+display(m.gust_mae_kmh,' km/h',1)+'</td><td>'+safe(m.rainfall?.status||'unavailable')+'</td></tr>').join('');
 const fair=d.fair_comparison||{},temp=fair.temperature||{};
 const winner=temp.status==='rankable_for_this_sample_only'?
   'Lowest temperature MAE for common hours: '+safe(names[Math.max(0,models.indexOf(temp.lowest_sample_mae_model))])+'. This does not establish long-term superiority.':
   'No model winner declared. '+safe(temp.note||'More common observation hours are required.');
 el.innerHTML='<div class="pills"><span class="pill">'+safe(d.target_day_aest||'')+'</span><span class="pill">'+safe(d.runs_with_observation_pairs)+' models with matches</span><span class="pill">'+safe((d.model_run_initialization_utc||''))+' run</span></div><div class="table-scroll"><table><thead><tr><th>Model</th><th>Status</th><th>Hours</th><th>Temp MAE</th><th>Gust MAE</th><th>Rain check</th></tr></thead><tbody>'+rows+'</tbody></table></div><p class="note">'+winner+'</p>';
}
function renderHealth(d){
 if(!d||!d.checks){$('healthResults').textContent='Source checks unavailable';return;}
 $('healthResults').innerHTML='<div class="table-scroll"><table><thead><tr><th>Source</th><th>Status</th><th>Age</th></tr></thead><tbody>'+
 Object.entries(d.checks).map(([name,v])=>'<tr><td>'+safe(name.replace(/_/g,' '))+'</td><td>'+safe(v.status||'unknown')+'</td><td>'+display(v.age_minutes,' min',1)+'</td></tr>').join('')+'</tbody></table></div><p class="note">Checked '+safe(utcTime(d.checked_utc))+'; a healthy server is not an all-clear.</p>';
}
const DBKEY='seq-weather-verified-local-v1';
function saved(){try{return JSON.parse(localStorage.getItem(DBKEY)||'[]')||[]}catch{return [];}}
function updateCount(){const n=saved().length;$('savedCount').textContent=n+' manually verified date/station snapshots saved in this browser only (maximum 60). No background data collection.';}
function store(d){
 try{
  const arr=saved(),entry={saved_utc:new Date().toISOString(),station:d.station,target_day_aest:d.target_day_aest,run:d.model_run_initialization_utc,comparisons:d.comparisons};
  const key=x=>x.station+'|'+x.target_day_aest+'|'+x.run;
  const kept=arr.filter(x=>key(x)!==key(entry));kept.unshift(entry);
  localStorage.setItem(DBKEY,JSON.stringify(kept.slice(0,60)));updateCount();
 }catch{$('savedCount').textContent='Browser storage unavailable; you can still inspect the result.';}
}
function exportCsv(){
 const entries=saved();if(!entries.length){alert('No locally saved verification results. Run a comparison first.');return;}
 const rows=[['saved_utc','station','date_aest','model_run_utc','model','status','matched_hours','temperature_mae_c','temperature_bias_c','gust_mae_kmh','gust_bias_kmh','rain_status','forecast_rain_mm','observed_rain_mm','rain_error_mm','rain_window_aest']];
 for(const r of entries)for(const m of r.comparisons||[])rows.push([r.saved_utc,r.station,r.target_day_aest,r.run,m.model,m.status,m.matched_hours,m.temperature_mae_c,m.temperature_mean_error_c,m.gust_mae_kmh,m.gust_mean_error_kmh,m.rainfall?.status||'',m.rainfall?.forecast_accumulation_mm,m.rainfall?.bom_observed_since9am_mm,m.rainfall?.forecast_minus_observation_mm,m.rainfall?.forecast_window_aest]);
 const csv=rows.map(row=>row.map(x=>'"'+String(x??'').replace(/"/g,'""')+'"').join(',')).join('\n');
 const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download='seq-weather-verification.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function loadForecast(){
 status('forecastState','Loading forecast…');$('refreshTime').textContent='';
 try{
  state.forecast=await getJson('/api/storm?area='+encodeURIComponent($('area').value)+'&date='+encodeURIComponent($('day').value),32000);
  renderForecast();
 }catch(e){state.forecast=null;status('forecastState','Forecast failed','bad');$('modelTable').textContent='Forecast provider unavailable: '+e.message; $('modelNote').textContent='Use official BOM guidance. Missing model data is not evidence of clear weather.';}
}
async function loadObs(){
 status('obsState','Loading BOM station…');
 try{state.observed=await getJson('/api/observations?station='+encodeURIComponent($('station').value),30000);renderObs();}
 catch(e){state.observed=null;status('obsState','Station feed failed','bad');$('observationDetails').textContent='Measured observations unavailable: '+e.message;}
}
async function loadWarnings(){
 try{state.warnings=await getJson('/api/warnings?area='+encodeURIComponent($('area').value==='mooloolah'?'sunshine':$('area').value==='warwick'?'toowoomba':$('area').value),20000);renderWarnings();}
 catch(e){$('warningDetails').textContent='Warning feeds unavailable: '+e.message+'. Check official BOM warnings.';}
}
async function refresh(){
 $('refresh').disabled=true;
 await Promise.allSettled([loadForecast(),loadObs(),loadWarnings()]);
 $('refresh').disabled=false;
 $('refreshTime').textContent='Refreshed '+utcTime(new Date().toISOString());
}
async function checkAccuracy(){
 $('verify').disabled=true;$('verificationResult').textContent='Retrieving archived runs and matching BOM observations…';
 try{
  const url='/api/verification-summary?station='+encodeURIComponent($('station').value)+'&day='+encodeURIComponent($('verifyDay').value);
  state.verification=await getJson(url,45000);renderVerification();
  if(state.verification.runs_with_observation_pairs>0)store(state.verification);
 }catch(e){$('verificationResult').textContent='Verification unavailable: '+e.message+'. No result saved.';}
 finally{$('verify').disabled=false;}
}
async function checkHealth(){
 $('health').disabled=true;$('healthResults').textContent='Checking source timestamps and availability…';
 try{renderHealth(await getJson('/api/system-health',27000));}
 catch(e){$('healthResults').textContent='Health check failed: '+e.message;}
 finally{$('health').disabled=false;}
}
async function loadPersistentHistory(){
 $('history').disabled=true;
 $('skillHistory').textContent='Checking saved model history…';
 $('reliabilityHistory').textContent='';
 try{
  const [skill,reliability]=await Promise.all([getJson('/api/skill-history?station='+encodeURIComponent($('station').value)+'&days=60',19000),getJson('/api/reliability-history?days=30',19000)]);
  if(skill.status==='not_configured'){
   $('skillHistory').innerHTML='<p class="warn">Permanent history is not configured yet. Our existing manual CSV accuracy comparison still works. Add a free D1 database to enable daily automated evidence gathering.</p>';
  }else if(!Array.isArray(skill.model_summaries)){
   $('skillHistory').textContent='Model history unavailable: '+(skill.error||skill.status);
  }else{
   const rows=skill.model_summaries.map(m=>'<tr><td>'+safe(names[Math.max(0,models.indexOf(m.model))])+'</td><td class="num">'+display(m.days_recorded)+'</td><td class="num">'+display(m.temperature?.mae,'°C',2)+'</td><td class="num">'+display(m.gust?.mae,' km/h',2)+'</td><td class="num">'+display(m.temperature?.hours)+'</td></tr>').join('');
   $('skillHistory').innerHTML='<div class="pills"><span class="pill">'+safe(skill.ranking_status||'')+'</span><span class="pill">'+display(skill.common_verified_days)+' common days</span></div><div class="table-scroll"><table><thead><tr><th>Model</th><th>Days</th><th>Temp MAE</th><th>Gust MAE</th><th>Hours</th></tr></thead><tbody>'+rows+'</tbody></table></div><p class="note">'+safe(skill.note||'Model rankings require verified common-day coverage.')+'</p>';
  }
  if(reliability.status==='not_configured')$('reliabilityHistory').textContent='Automatic daily source-health history will begin after D1 is connected.';
  else if(Array.isArray(reliability.source_metrics)){
   const rows=reliability.source_metrics.map(m=>'<tr><td>'+safe(m.source)+'</td><td class="num">'+display(m.successful_checks)+' / '+display(m.checks)+'</td><td class="num">'+display(m.sampled_success_rate_percent,'%',1)+'</td></tr>').join('');
   $('reliabilityHistory').innerHTML='<h3>Daily sampled provider availability</h3><div class="table-scroll"><table><thead><tr><th>Source</th><th>Successes</th><th>Sampled rate</th></tr></thead><tbody>'+rows+'</tbody></table></div><p class="note">These are daily samples, not continuous uptime monitoring.</p>';
  }else $('reliabilityHistory').textContent='Reliability history unavailable: '+(reliability.error||reliability.status);
 }catch(e){$('skillHistory').textContent='History fetch unavailable: '+e.message;}
 finally{$('history').disabled=false;}
}
document.querySelectorAll('.tabs button').forEach(btn=>btn.addEventListener('click',()=>{
 document.querySelectorAll('.tabs button').forEach(b=>b.setAttribute('aria-selected',b===btn?'true':'false'));
 document.querySelectorAll('section[id^="tab-"]').forEach(s=>s.hidden=s.id!=='tab-'+btn.dataset.tab);
}));
$('variable').addEventListener('change',plot);
$('refresh').addEventListener('click',refresh);
$('area').addEventListener('change',()=>Promise.allSettled([loadForecast(),loadWarnings()]));
$('day').addEventListener('change',loadForecast);
$('station').addEventListener('change',loadObs);
$('verify').addEventListener('click',checkAccuracy);
$('health').addEventListener('click',checkHealth);
$('history').addEventListener('click',loadPersistentHistory);
$('export').addEventListener('click',exportCsv);
const today=aestDay();$('day').value=offsetDate(today,1);$('day').min=today;$('day').max=offsetDate(today,2);
$('verifyDay').value=offsetDate(today,-1);$('verifyDay').min=offsetDate(today,-2);$('verifyDay').max=offsetDate(today,-1);
updateCount();refresh();
})();
</script></body></html>`;
}
