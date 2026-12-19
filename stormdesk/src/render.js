// Server-rendered HTML for StormDesk Pro. Mobile-first: one column to 899 px, two columns above.
// No client framework; a few lines of script only auto-submit the place picker.
import { sprite, icon, glyph, SKY_NAMES } from './icons.js';
import { LEVEL_NAMES, HAZARD_ROWS, clockAest, whenAest, safeUrl } from './view.js';
import { AREAS, ENGINE_URL } from './data.js';

export const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const BOM_WARNINGS='https://www.bom.gov.au/weather-and-climate/warnings-and-alerts';
const isNum=x=>typeof x==='number'&&Number.isFinite(x);
const deg=x=>isNum(x)?Math.round(x)+'°':'–';
const or=(x,f)=>x===null||x===undefined?'–':f?f(x):x;

const CSS=`
:root{--bg:#0A1726;--bg2:#0D1C2E;--panel:#102236;--panel2:#132943;--line:#203650;--line2:#2B4663;--ink:#E6EEF6;--soft:#C3D2E0;--muted:#8DA3B8;
--blue:#4DA8F0;--blue2:#2F7DC0;--amber:#E3A63B;--warn:#F06A4A;--ok:#52B788;--l0:#2A3E55;--l1:#7E97AE;--l2:#E3A63B;--l3:#F06A4A;
--r:10px;--r2:6px;--num:'Barlow Condensed','Roboto Condensed','Arial Narrow',sans-serif;--sans:'Public Sans',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.45 var(--sans);overflow-x:hidden}
a{color:var(--blue);text-decoration:none}a:hover{text-decoration:underline}:focus-visible{outline:2px solid var(--blue);outline-offset:2px;border-radius:4px}
h1,h2,h3{margin:0;font-weight:650}h2{font:600 19px/1.2 var(--num);letter-spacing:.2px;color:var(--soft)}
.wrap{max-width:1160px;margin:0 auto;padding:0 16px}
.top{position:sticky;top:0;z-index:20;background:rgba(10,23,38,.96);border-bottom:1px solid var(--line);backdrop-filter:blur(8px)}
.bar{display:flex;align-items:center;gap:10px;height:54px}
.brand{display:flex;align-items:center;gap:9px;color:var(--ink);min-width:0;margin-right:auto}.brand:hover{text-decoration:none}
.brand svg{flex:none}.brand b{display:block;font:700 15px/1 var(--num);letter-spacing:1.5px;white-space:nowrap}.brand .l2{display:block;font-size:11px;letter-spacing:3.2px;color:var(--blue);margin-top:2px}.brand small{display:none}
.bom{display:inline-flex;align-items:center;gap:6px;border:1px solid #8a6a2c;background:#2a2316;color:#F3CF8A;border-radius:var(--r2);padding:6px 9px;font-size:12.5px;font-weight:600;white-space:nowrap}
.bom:hover{text-decoration:none;border-color:var(--amber)}
.menu{position:relative}.menu>summary{list-style:none;cursor:pointer;display:grid;place-items:center;width:38px;height:38px;border:1px solid var(--line2);border-radius:var(--r2);color:var(--soft)}
.menu>summary::-webkit-details-marker{display:none}.menu[open]>summary{background:var(--panel2)}
.menu nav{position:absolute;right:0;top:44px;width:230px;background:var(--panel);border:1px solid var(--line2);border-radius:var(--r);padding:6px;box-shadow:0 12px 30px rgba(0,0,0,.45)}
.menu nav a{display:block;padding:10px 12px;border-radius:var(--r2);color:var(--ink);font-size:14.5px}.menu nav a:hover{background:var(--panel2);text-decoration:none}
.menu nav a.off{color:#F3CF8A;border-top:1px solid var(--line);margin-top:4px;border-radius:0 0 var(--r2) var(--r2)}
.inline-nav{display:none}
.place{display:flex;align-items:center;gap:10px;padding:10px 0 4px;flex-wrap:wrap}
.place form{display:flex;align-items:center;gap:8px;margin-right:auto}
.place label{font-size:12.5px;color:var(--muted)}
.place select{background:var(--panel);color:var(--ink);border:1px solid var(--line2);border-radius:var(--r2);padding:7px 30px 7px 10px;font:600 15px var(--sans);appearance:none;
background-image:linear-gradient(45deg,transparent 50%,var(--muted) 50%),linear-gradient(135deg,var(--muted) 50%,transparent 50%);background-position:calc(100% - 15px) 52%,calc(100% - 10px) 52%;background-size:5px 5px;background-repeat:no-repeat}
.place button{background:var(--blue2);color:#fff;border:0;border-radius:var(--r2);padding:8px 12px;font:600 13px var(--sans)}
.stamp{font-size:12.5px;color:var(--muted)}
.notice{border-radius:var(--r2);padding:8px 11px;font-size:13px;margin:8px 0 0;border:1px solid var(--line2);background:var(--bg2);color:var(--soft)}
.notice.stale{border-color:#8a6a2c;color:#F3CF8A;background:#211c12}
.grid{display:grid;gap:12px;padding:12px 0 8px}
.panel{background:var(--panel);border:1px solid var(--line);border-radius:var(--r);padding:12px 13px}
.head{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin-bottom:8px}.head h2{white-space:nowrap}.head .src{font-size:12px;color:var(--muted);text-align:right;min-width:0}
/* Official warnings */
.official{border:1px solid #6f5523;background:#1d1910;border-radius:var(--r);padding:9px 11px;font-size:14px}
.official .tag{display:inline-block;font:700 11.5px/1 var(--sans);color:#1a1307;background:var(--amber);border-radius:4px;padding:3px 6px;margin-right:6px;vertical-align:1px}
.official.active{border-color:var(--warn);background:#2a1513}.official.active .tag{background:var(--warn);color:#fff}
.official p{margin:5px 0 0;font-size:12.5px;line-height:1.4;color:var(--soft)}.official ul{margin:8px 0 0;padding:0;list-style:none}.official li{padding:6px 0;border-top:1px solid rgba(255,255,255,.07);font-size:14px}
.official li small{display:block;color:var(--muted);font-size:12px}
/* Now */
.now{display:grid;grid-template-columns:auto 1fr;gap:4px 14px;align-items:center}
.reading{font:600 64px/0.95 var(--num);letter-spacing:-1px}.reading sup{font-size:30px;vertical-align:top;margin-left:1px;color:var(--soft)}
.reading.fc{color:var(--soft)}
.what{font-size:13px;color:var(--muted)}.what b{color:var(--ink);font-weight:600}
.kind{display:inline-block;font-size:11.5px;font-weight:700;border-radius:4px;padding:2px 6px;margin-bottom:4px}
.kind.obs{background:#123526;color:#8EE0B5}.kind.fc{background:#132c46;color:#9CCBF2}
.facts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:10px;padding-top:10px;border-top:1px solid var(--line)}
.fact small{display:block;font-size:11.5px;color:var(--muted)}.fact b{font:600 18px/1.15 var(--num);letter-spacing:.2px}.fact em{display:block;font-style:normal;font-size:11.5px;color:var(--muted)}
.range{grid-column:1/-1;margin-top:6px}
.range .track{position:relative;height:6px;border-radius:3px;background:linear-gradient(90deg,#2F7DC0,#4DA8F0 45%,#E3A63B)}
.range .mark{position:absolute;top:-4px;width:3px;height:14px;background:var(--ink);border-radius:2px;transform:translateX(-1.5px)}
.range .ends{display:flex;justify-content:space-between;font-size:11.5px;color:var(--muted);margin-top:4px}
.sum{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 12px;margin-top:10px;padding-top:10px;border-top:1px solid var(--line)}
.sum div small{display:block;font-size:11.5px;color:var(--muted)}.sum div small i{font-style:normal;color:#6F879E}.sum div b{font:600 20px/1.1 var(--num)}
.precis{margin:10px 0 0;font-size:13.5px;color:var(--soft)}
/* Day panels */
.days{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.day{background:var(--panel);border:1px solid var(--line);border-radius:var(--r);padding:10px 9px 9px;min-width:0}
.day h3{font:600 15px/1.1 var(--num);letter-spacing:.3px}.day .d{font-size:11.5px;color:var(--muted);margin:1px 0 4px;min-height:14px}
.day .t{display:flex;align-items:center;gap:4px}.day .t b{font:600 30px/1 var(--num)}.day .t .wx{flex:none}
.day .tl{font-size:11px;color:var(--muted);margin-bottom:6px}
.day dl{margin:0;display:grid;gap:4px}.day dl div{display:flex;align-items:baseline;gap:5px;font-size:12.5px;min-width:0}.day dt{color:var(--muted);flex:none}.day dt .glyph{vertical-align:-2px}
.day dd{margin:0;overflow-wrap:anywhere}.day .sky{font-size:12px;color:var(--soft);margin-bottom:6px;min-height:16px}
.chip{display:inline-block;font-size:11px;font-weight:700;border-radius:4px;padding:2px 5px;margin-top:6px}
.chip.l0{background:#1a2b3d;color:var(--muted)}.chip.l1{background:#1e3045;color:#BCD0E2}.chip.l2{background:#3a2c12;color:#F3CF8A}.chip.l3{background:#3d1a14;color:#FFB4A1}
/* Severe matrix */
.sev table{width:100%;border-collapse:collapse}.sev th,.sev td{padding:7px 0;text-align:left;font-size:13.5px;vertical-align:middle}
.sev thead th{font-size:12px;color:var(--muted);font-weight:600;padding-top:0}.sev tbody tr{border-top:1px solid var(--line)}
.sev td.h{color:var(--soft);padding-right:8px}.sev td.v{width:31%}
.meter{display:flex;gap:3px;margin-bottom:3px}.meter i{flex:1;height:6px;border-radius:2px;background:var(--l0)}
.meter.l1 i:nth-child(-n+1){background:var(--l1)}.meter.l2 i:nth-child(-n+2){background:var(--l2)}.meter.l3 i{background:var(--l3)}
.lv{font-size:11.5px;color:var(--muted)}.lv.l2{color:#F3CF8A}.lv.l3{color:#FFB4A1;font-weight:700}
.legend{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:11.5px;color:var(--muted);margin-top:8px}.legend i{display:inline-block;width:14px;height:6px;border-radius:2px;margin-right:4px;vertical-align:1px}
.fine{font-size:12px;color:var(--muted);margin:8px 0 0}
/* Maps */
.maps{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.map{display:block;background:var(--panel2);border:1px solid var(--line);border-radius:var(--r);padding:10px;color:var(--ink);min-width:0}.map:hover{text-decoration:none;border-color:var(--blue2)}
.map .k{display:inline-block;font-size:11px;font-weight:700;border-radius:4px;padding:2px 6px;margin-bottom:6px}
.k.obs{background:#123526;color:#8EE0B5}.k.fc{background:#132c46;color:#9CCBF2}.k.off{background:#3a2c12;color:#F3CF8A}
.map b{display:block;font:600 16px/1.15 var(--num);letter-spacing:.2px}.map span{display:block;font-size:12px;color:var(--muted);margin-top:3px}
.embed{display:none}
/* Reports */
.reports{display:grid;gap:8px}
.rep{display:block;background:var(--panel);border:1px solid var(--line);border-radius:var(--r);padding:10px 12px;color:var(--ink)}.rep:hover{text-decoration:none;border-color:var(--blue2)}
.rep .m{font-size:12px;color:var(--muted)}.rep .m b{color:#F3CF8A;font-weight:600}
.rep h3{font-size:15.5px;line-height:1.3;margin:3px 0 4px}.rep p{margin:0;font-size:13.5px;color:var(--soft);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.rep .go{display:inline-block;font-size:12.5px;color:var(--blue);margin-top:5px;font-weight:600}
.acc{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.acc div small{display:block;font-size:11.5px;color:var(--muted)}.acc div b{font:600 22px/1.1 var(--num)}
.foot{border-top:1px solid var(--line);margin-top:18px;padding:16px 0 28px;font-size:12.5px;color:var(--muted)}.foot p{margin:4px 0;max-width:820px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}.wx{display:inline-block}.glyph{display:inline-block;color:var(--muted)}
@media (min-width:600px){.brand small{display:block;font:500 10.5px/1.2 var(--sans);color:var(--muted);margin-top:3px}.brand .l2{display:inline;font-size:inherit;letter-spacing:inherit;color:inherit;margin:0}.reading{font-size:76px}.days{gap:10px}.day{padding:12px}.maps{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media (min-width:900px){
 .wrap{padding:0 24px}.bar{height:60px}.menu{display:none}.inline-nav{display:flex;gap:4px;align-items:center}
 .inline-nav a{color:var(--soft);font-size:14px;padding:7px 10px;border-radius:var(--r2)}.inline-nav a:hover{background:var(--panel);text-decoration:none}
 .cols{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:16px;align-items:start}
 .embed{display:block;margin-top:8px;border:1px solid var(--line);border-radius:var(--r);overflow:hidden;height:420px;background:#0b1a2a}.embed iframe{border:0;width:100%;height:100%}
 .maps{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@media (max-width:374px){.bom .glyph{display:none}.bom{padding:6px 7px}.reading{font-size:56px}.day .t b{font-size:26px}.day{padding:9px 7px}.facts b{font-size:16px}.bom span{display:none}}
@media (prefers-reduced-motion:reduce){*{scroll-behavior:auto}}
`;
const FONTS='<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=Public+Sans:wght@400;600;700&display=swap">';
const LOGO='<svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true"><rect x=".5" y=".5" width="27" height="27" rx="7" fill="#102236" stroke="#2B4663"/><path d="M6 18.5c3.5-5 7-6 10-3s5 2.5 6.5-1" fill="none" stroke="#4DA8F0" stroke-width="1.8" stroke-linecap="round"/><path d="M6 22.5c3.5-5 7-6 10-3s5 2.5 6.5-1" fill="none" stroke="#2F7DC0" stroke-width="1.8" stroke-linecap="round"/><circle cx="11" cy="9" r="3" fill="#E3A63B"/></svg>';

export function shell({title,body,description='Independent experimental weather analysis for South East Queensland, with official BOM warnings shown separately.',area='toowoomba'}){
 const nav=[['/?area='+encodeURIComponent(area)+'#forecast','Forecast'],['/?area='+encodeURIComponent(area)+'#maps','Radar / Maps'],['/reports','Reports'],['/accuracy','Accuracy']];
 const navLinks=nav.map(([h,t])=>`<a href="${esc(h)}">${t}</a>`).join('');
 return `<!doctype html><html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#0A1726"><meta name="color-scheme" content="dark"><meta name="description" content="${esc(description)}">
<title>${esc(title)}</title><meta name="application-name" content="DWIE Weather"><meta property="og:site_name" content="DWIE Weather">${FONTS}<style>${CSS}</style></head><body>${sprite()}
<header class="top"><div class="wrap bar">
<a class="brand" href="/?area=${esc(area)}" aria-label="DWIE Weather home">${LOGO}<span><b>DWIE <span class="l2">WEATHER</span></b><small>Independent Weather Intelligence</small></span></a>
<nav class="inline-nav" aria-label="Main">${navLinks}</nav>
<a class="bom" href="${BOM_WARNINGS}" rel="noopener" target="_blank" aria-label="Official BOM warnings (opens the Bureau of Meteorology website)">${glyph('ext',13)}BOM warnings</a>
<details class="menu"><summary aria-label="Menu">${'<svg width="20" height="20" aria-hidden="true"><use href="#i-menu"/></svg>'}</summary>
<nav aria-label="Main">${navLinks}<a class="off" href="${BOM_WARNINGS}" rel="noopener" target="_blank">Official BOM warnings</a></nav></details>
</div></header>
<main class="wrap">${body}</main>
<footer class="wrap foot">
<p><b>DWIE Weather</b> (formerly SEQ Weather Intelligence) is an independent, experimental forecasting service. Production forecasts come from the established forecasting system; DWIE (Deep Weather Investigation Engine) investigations are experimental, run separately in shadow mode, and are labelled wherever they appear. It is not affiliated with the Bureau of Meteorology. Official forecasts and warnings come from the <a href="https://www.bom.gov.au/" rel="noopener" target="_blank">Bureau of Meteorology</a>; follow them and emergency services in any emergency.</p>
<p>Observations, official forecasts and warnings © Commonwealth of Australia, Bureau of Meteorology. Model data © <a href="https://open-meteo.com/" rel="noopener" target="_blank">Open-Meteo.com</a> (CC BY 4.0) from ECMWF, NOAA, DWD and the UK Met Office. Radar imagery via RainViewer. Map tiles © OpenStreetMap contributors.</p>
<p>Automated bulletins are written by fixed rules from the data above, not by an AI writer. Times are Australian Eastern Standard Time (AEST, Brisbane).</p>
</footer>
<script>document.querySelectorAll('[data-autosubmit]').forEach(function(s){s.addEventListener('change',function(){s.form.submit()})});document.querySelectorAll('.place button').forEach(function(b){b.hidden=true});</script>
</body></html>`;
}

function placeBar(v){
 const opts=Object.entries(AREAS).map(([id,a])=>`<option value="${id}"${id===v.area?' selected':''}>${esc(a.label)}</option>`).join('');
 return `<div class="place"><form method="get" action="/"><label for="area">Forecast for</label><select id="area" name="area" data-autosubmit>${opts}</select><button type="submit">Show</button></form>
<span class="stamp">${v.updated?'Updated '+esc(v.updated)+' AEST':'Not updated'}</span></div>
${v.cache==='stale'?`<p class="notice stale" role="status">Showing the last good forecast from ${esc(v.stale_age_min)} minutes ago. The weather service did not respond (${esc(v.stale_reason)}).</p>`:''}
${!v.available?`<p class="notice stale" role="status">The forecast is unavailable right now, and there is no recent copy to show. This does not mean the weather is fine: check the Bureau of Meteorology.</p>`:''}
${v.available&&v.partial&&v.cache!=='stale'?`<p class="notice" role="status">Some forecast data is incomplete right now (a source did not respond or a model is using its backup data). Each panel says what it is based on.</p>`:''}`;
}
function officialBlock(v){
 const w=v.warnings;
 if(!w.feed_ok)return `<section class="official" id="warnings" aria-label="Official BOM warnings"><span class="tag">Official BOM</span><b>Warning feed unavailable</b><p>We could not check official warnings just now. Open the <a href="${BOM_WARNINGS}" rel="noopener" target="_blank">BOM warnings page</a> before relying on this forecast.</p></section>`;
 if(w.local.length)return `<section class="official active" id="warnings" aria-label="Official BOM warnings"><span class="tag">Official BOM</span><b>${w.local.length===1?'Warning':w.local.length+' warnings'} for ${esc(v.place)}</b>
<ul>${w.local.map(x=>`<li>${x.url?`<a href="${esc(x.url)}" rel="noopener" target="_blank">${esc(x.title)}</a>`:esc(x.title)}<small>${esc(x.basis)}${x.issued?'. Issued '+esc(x.issued):''}</small></li>`).join('')}</ul>
<p>Follow the official warning. Our storm assessments below are experimental and do not replace it.</p></section>`;
 if(!w.current)return `<section class="official" id="warnings" aria-label="Official BOM warnings"><span class="tag">Official BOM</span><b>Warning status not current</b><p>${w.checked?`The last successful check was ${esc(w.checked)} AEST. `:''}This is not an all-clear. Open the <a href="${BOM_WARNINGS}" rel="noopener" target="_blank">BOM warnings page</a> for current warnings.</p></section>`;
 return `<section class="official" id="warnings" aria-label="Official BOM warnings"><span class="tag">Official BOM</span><b>No warning issued for ${esc(v.place)}</b>
<p>${w.regional_count?`${w.regional_count} warning${w.regional_count>1?'s':''} for the wider district may apply: ${w.regional.map(x=>x.url?`<a href="${esc(x.url)}" rel="noopener" target="_blank">${esc(x.title)}</a>`:esc(x.title)).join('; ')}. `:''}Checked ${esc(w.checked||'recently')} AEST in the BOM and Queensland feeds. Warnings can be issued at any time.</p></section>`;
}
function nowPanel(v){
 const n=v.now,s=v.summary;
 const lo=s?.tonight_min?.bom??s?.tonight_min?.model,hi=s?.today_max?.bom??s?.today_max?.model;
 let range='';
 if(n.kind==='observed'&&isNum(lo)&&isNum(hi)&&hi>lo){
  const pct=Math.max(0,Math.min(100,(n.temp-lo)/(hi-lo)*100));
  range=`<div class="range" aria-hidden="true"><div class="track"><span class="mark" style="left:${pct.toFixed(0)}%"></span></div><div class="ends"><span>Tonight ${deg(lo)}</span><span>Today ${deg(hi)}</span></div></div>`;
 }
 const head=n.kind==='observed'
  ?`<div><span class="kind obs">Observed ${esc(n.time)}</span><div class="reading">${n.temp.toFixed(1)}<sup>°C</sup></div></div>
<div class="what"><b>${esc(v.place)}</b><br>${esc(n.station)}${isNum(n.feels)?'<br>Feels like '+n.feels.toFixed(1)+'°':''}</div>`
  :`<div><span class="kind fc">Forecast</span><div class="reading fc">${isNum(n.temp)?Math.round(n.temp):'–'}<sup>°C</sup></div></div>
<div class="what"><b>${esc(v.place)}</b><br>${esc(n.source)}.<br>${esc(n.reason)}</div>`;
 const facts=n.kind==='observed'?`<div class="facts">
<div class="fact"><small>Humidity</small><b>${or(n.humidity,x=>x+'%')}</b></div>
<div class="fact"><small>Wind${n.calm?'':', km/h'}</small><b>${n.calm?'Calm':isNum(n.wind)?esc(n.wind_dir||'')+' '+n.wind:'–'}</b>${isNum(n.gust)&&n.gust>0?'<em>Gusts '+n.gust+'</em>':''}</div>
<div class="fact"><small>Rain since 9 am</small><b>${or(n.rain9,x=>x+' mm')}</b></div></div>`:'';
 const sum=s?`<div class="sum">
<div><small>Today's max <i>${isNum(s.today_max.bom)?'BOM'+(isNum(s.today_max.model)?' (models '+deg(s.today_max.model)+')':''):'models'}</i></small><b>${deg(s.today_max.bom??s.today_max.model)}</b></div>
<div><small>Tonight's min <i>${isNum(s.tonight_min.bom)?'BOM':'models'}</i></small><b>${deg(s.tonight_min.bom??s.tonight_min.model)}</b></div>
<div><small>Chance of rain <i>${s.rain_chance?'BOM, today':'not supplied'}</i></small><b>${s.rain_chance?s.rain_chance.value+'%':'–'}</b></div>
<div><small>Rainfall <i>${s.rain_amount.bom?'BOM, today':s.rain_amount.model?'models, today':''}</i></small><b>${s.rain_amount.bom?esc(s.rain_amount.bom):s.rain_amount.model?s.rain_amount.model.median+' mm':'–'}</b></div></div>
${s.precis?`<p class="precis">BOM: ${esc(s.precis)}</p>`:''}`:'';
 return `<section class="panel" id="forecast" aria-label="Current weather"><div class="now">${head}${range}</div>${facts}${sum}</section>`;
}
function dayCard(d){
 const sev=isNum(d.storm)?d.storm:null;
 const chip=sev===null?'':`<span class="chip l${sev}">${sev===0?'Storms unlikely':sev===1?'Storm ingredients':sev===2?'Elevated storm risk':'Strong storm signal'}</span>`;
 return `<article class="day" aria-label="${esc(d.title)}"><h3>${esc(d.title)}</h3><div class="d">${esc(d.when||'')}</div>
<div class="t">${icon(d.icon,{size:30,label:SKY_NAMES[d.icon]})}<b>${deg(d.temp)}</b></div><div class="tl">${esc(d.tempLabel)}</div>
<div class="sky">${esc(SKY_NAMES[d.icon])}</div>
<dl><div><dt>${glyph('drop',12)}</dt><dd>${d.rain_chance?d.rain_chance.value+'%':'–'}<br><small class="tl">${d.rain_chance?esc(d.rain_chance.source):'no chance given'}</small></dd></div>
<div><dt>${glyph('drop',12)}</dt><dd>${d.rain_amount?esc(d.rain_amount.text):'–'}${d.rain_amount?'<br><small class="tl">'+esc(d.rain_amount.source)+'</small>':''}</dd></div>
<div><dt>${glyph('wind',12)}</dt><dd>${d.wind?esc((d.wind.dir||'')+' '+d.wind.speed)+' km/h'+(isNum(d.wind.gust)?'<br><small class="tl">gusts to '+d.wind.gust+'</small>':''):'–'}</dd></div></dl>${chip}</article>`;
}
function severePanel(v){
 const s=v.severe;
 if(!s)return `<section class="panel sev" aria-label="Storm environment"><div class="head"><h2>Storm environment</h2></div><p class="fine">The storm assessment is unavailable right now. Check BOM warnings.</p></section>`;
 const cell=(lv)=>{const l=isNum(lv)?lv:null;return `<td class="v"><div class="meter${l?' l'+l:''}" role="img" aria-label="${l===null?'No data':LEVEL_NAMES[l]+' ('+l+' of 3)'}"><i></i><i></i><i></i></div><span class="lv${l?' l'+l:''}">${l===null?'No data':esc(LEVEL_NAMES[l])}</span></td>`;};
 const days=s.days;
 return `<section class="panel sev" aria-label="Storm environment"><div class="head"><h2>Storm environment</h2><span class="src">Experimental, not a warning</span></div>
<table><thead><tr><th scope="col"><span class="sr">Hazard</span></th>${days.map(d=>`<th scope="col">${esc(d.label)}</th>`).join('')}</tr></thead>
<tbody>${HAZARD_ROWS.map(([k,name])=>`<tr><td class="h">${esc(name)}</td>${days.map(d=>cell(d.ok?d.levels[k]:null)).join('')}</tr>`).join('')}</tbody></table>
<div class="legend"><span><i style="background:var(--l0)"></i>0 Limited</span><span><i style="background:var(--l1)"></i>1 Some ingredients</span><span><i style="background:var(--l2)"></i>2 Elevated</span><span><i style="background:var(--l3)"></i>3 Strongly supportive</span></div>
<p class="fine">${s.simple?.what_could_happen?esc(s.simple.what_could_happen)+' ':''}${days[0]?.main_period?'Most important period: '+esc(days[0].main_period)+'. ':''}Confidence: ${esc(s.confidence||'not stated')} (how complete and consistent the evidence is, not a chance of storms). ${s.models}/${s.models_total} models. Valid ${esc(days[0]?.from||'')} to ${esc(days[0]?.to||'')} today${s.issued?', assessed '+esc(s.issued):''}.</p>
<p class="fine">This scale describes how much the forecast atmosphere supports each hazard (0–3). It is not a probability, and it does not show where storms will form.${s.verification?' '+esc(s.verification):''}</p></section>`;
}
function mapsPanel(v){
 const a=AREAS[v.area];
 const tiles=[
  ['obs','Observed','Rain radar',v.radar?'Latest frame '+v.radar.time:'What is falling now',ENGINE_URL+'/map?place='+a.radar],
  ['fc','Forecast','Storm environment map','Next 48 hours, by model',ENGINE_URL+'/storm-map'],
  ['fc','Forecast','Model comparison','ECMWF, GFS and ICON hour by hour',ENGINE_URL+'/dashboard'],
  ['off','Official BOM','Warnings map','Current BOM warning areas',BOM_WARNINGS]];
 return `<section aria-label="Radar and maps" id="maps"><div class="head"><h2>Radar and maps</h2></div>
<div class="maps">${tiles.map(([k,tag,t,s,h])=>`<a class="map" href="${esc(h)}" rel="noopener"${k==='off'?' target="_blank"':''}><span class="k ${k}">${tag}</span><b>${esc(t)}</b><span>${esc(s)}</span></a>`).join('')}</div>
<div class="embed"><iframe src="${esc(ENGINE_URL+'/map?place='+a.radar)}" title="Observed rain radar around ${esc(v.place)}" loading="lazy"></iframe></div></section>`;
}
export function reportItems(rows,nowMs){
 if(!rows.length)return '<p class="fine">No reports have been published yet.</p>';
 return rows.map(r=>`<a class="rep" href="/bulletin/${encodeURIComponent(r.slug)}"><div class="m"><b>${esc(r.category)}</b>&ensp;${esc(AREAS[r.area]?.label||r.area)}, <time datetime="${esc(r.published_utc)}">${esc(whenAest(r.published_utc,nowMs))} AEST</time></div>
<h3>${esc(r.title)}</h3><p>${esc(r.summary)}</p><span class="go">Read report</span></a>`).join('');
}
function accuracyPanel(v){
 const a=v.accuracy;
 const body=a&&isNum(a.archived)?`<div class="acc"><div><small>Forecasts archived</small><b>${a.archived}</b></div><div><small>Checked against observations</small><b>${a.verified}</b></div><div><small>Awaiting outcome</small><b>${a.awaiting}</b></div></div>
<p class="fine">Scores are shown on the accuracy page only after ${a.min_cases?esc(a.min_cases)+' ':'enough '}checked forecasts. Until then there is no accuracy figure to report. Toowoomba area only.</p>`
  :'<p class="fine">The verification archive is not available right now.</p>';
 return `<section class="panel" aria-label="Forecast accuracy"><div class="head"><h2>Forecast accuracy</h2><a class="src" href="/accuracy">Open accuracy page</a></div>${body}</section>`;
}
export function homePage(v,rows,{nowMs=Date.now()}={}){
 const body=`${placeBar(v)}
<div class="grid">${officialBlock(v)}</div>
<div class="cols"><div class="grid">
${v.available?nowPanel(v):''}
${v.days?.length?`<section aria-label="Today, tonight and tomorrow"><div class="days">${v.days.map(dayCard).join('')}</div>
<p class="fine">Temperatures and rain chances are BOM's where BOM gives them; the rest are the median of the forecast models. Rain chance from models is the highest hourly chance in the period.</p></section>`:''}
${severePanel(v)}
</div><div class="grid">
${mapsPanel(v)}
<section aria-label="Latest reports"><div class="head"><h2>Latest reports</h2><a class="src" href="/reports">All reports</a></div><div class="reports">${reportItems(rows.slice(0,4),nowMs)}</div></section>
${accuracyPanel(v)}
</div></div>`;
 return shell({title:`${v.place} weather | DWIE Weather`,body,area:v.area});
}
const paragraphs=t=>String(t||'').split(/\n\s*\n/).filter(Boolean).map(p=>'<p>'+esc(p).replace(/\n/g,'<br>')+'</p>').join('');
export function articlePage(r,{nowMs=Date.now()}={}){
 const body=`<article class="article" style="max-width:700px;margin:18px auto 0">
<p class="fine"><a href="/reports">All reports</a></p>
<p class="fine" style="margin:0"><b style="color:#F3CF8A">${esc(r.category)}</b>&ensp;${esc(AREAS[r.area]?.label||r.area)}</p>
<h1 style="font:600 30px/1.15 var(--num);letter-spacing:.2px;margin:4px 0 8px">${esc(r.title)}</h1>
<p style="color:var(--soft);font-size:16px;margin:0 0 6px">${esc(r.summary)}</p>
<p class="fine">Published <time datetime="${esc(r.published_utc)}">${esc(whenAest(r.published_utc,nowMs))} AEST</time>${r.issued_aest&&r.issued_aest.slice(0,16)!==new Date(Date.parse(r.published_utc)+36e6).toISOString().slice(0,16)?'. Issued '+esc(r.issued_aest.replace('T',' ').slice(0,16))+' AEST':''}</p>
<div style="font-size:16px;line-height:1.65;color:var(--ink);border-top:1px solid var(--line);margin-top:12px;padding-top:6px">${paragraphs(r.body_text)}</div>
<p class="fine">Sources: ${esc(r.source_notes||'not recorded')}</p>
<p class="notice">Independent reporting, not an official warning. For current warnings see the <a href="${BOM_WARNINGS}" rel="noopener" target="_blank">Bureau of Meteorology</a>.</p></article>`;
 return shell({title:`${r.title} | DWIE Weather`,body,description:r.summary,area:AREAS[r.area]?r.area:'toowoomba'});
}
export function reportsPage(rows,{nowMs=Date.now(),log=[]}={}){
 const body=`<div style="max-width:760px;margin:16px auto 0"><div class="head"><h2 style="font-size:24px;color:var(--ink)">Reports</h2><span class="src">Newest first</span></div>
<p class="fine" style="margin-bottom:10px">Automated bulletins are written by fixed rules at 7:00 am, 12:30 pm and 5:30 pm AEST from the BOM forecast (official) and the forecast models (independent). Storm reviews are written from reports we receive and say what they rely on.</p>
<div class="reports">${reportItems(rows,nowMs)}</div></div>`;
 return shell({title:'Reports | DWIE Weather',body});
}
export function errorPage(status,text){
 return shell({title:status+' | DWIE Weather',body:`<div style="max-width:620px;margin:40px auto"><h2 style="font-size:24px;color:var(--ink)">${esc(text)}</h2><p class="fine"><a href="/">Go to the forecast</a></p></div>`});
}
