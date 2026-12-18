// Forecast Accuracy web page (Phase 7). Reads /api/accuracy, /api/accuracy/day and /api/accuracy/case.
// No external libraries; same palette as the app and the storm map.
export function accuracyHtml(){
return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="color-scheme" content="dark">
<title>Forecast Accuracy | Weather Recon</title><link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 64 64%27%3E%3Crect width=%2764%27 height=%2764%27 rx=%2714%27 fill=%27%230A1930%27/%3E%3Ccircle cx=%2732%27 cy=%2732%27 r=%2722%27 fill=%27none%27 stroke=%27%233A86E0%27 stroke-width=%274%27/%3E%3Ccircle cx=%2732%27 cy=%2732%27 r=%2712%27 fill=%27none%27 stroke=%27%233A86E0%27 stroke-width=%273%27/%3E%3Cpath d=%27M32 32 L49 18%27 stroke=%27%237CF4FF%27 stroke-width=%274%27 stroke-linecap=%27round%27/%3E%3Ccircle cx=%2742%27 cy=%2716%27 r=%273.5%27 fill=%27%23E8FBFF%27/%3E%3Ccircle cx=%2732%27 cy=%2732%27 r=%273.5%27 fill=%27%237CF4FF%27/%3E%3C/svg%3E"><meta name="application-name" content="Weather Recon"><meta name="apple-mobile-web-app-title" content="Weather Recon">
<style>
:root{font-family:system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;color-scheme:dark;
--ink:#07111f;--panel:#0d2133;--raised:#142b40;--edge:#294358;--text:#eaf4fa;--muted:#94adbf;--cyan:#5ce0e9;--teal:#4ee3b6;--amber:#ffc36a;--red:#ff7c8a}
*{box-sizing:border-box}html,body{margin:0;background:var(--ink);color:var(--text)}
main{max-width:980px;margin:0 auto;padding:16px 16px 40px}
.eyebrow{font-size:10px;font-weight:700;letter-spacing:2px;color:var(--cyan);text-transform:uppercase}
h1{font-size:24px;font-weight:600;margin:3px 0 4px}h2{font-size:18px;font-weight:600;margin:0 0 10px}
.sub{color:var(--muted);font-size:12.5px;line-height:1.5}
section{margin-top:22px}
.card{background:var(--panel);border:1px solid rgba(41,67,88,.8);border-radius:18px;padding:16px;margin-top:10px}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px}
.tile{background:var(--panel);border:1px solid rgba(41,67,88,.8);border-radius:16px;padding:13px}
.tile b{display:block;font-size:26px;font-weight:600;margin-top:4px;font-variant-numeric:tabular-nums}
.tile span{font-size:10px;letter-spacing:1px;color:var(--muted);text-transform:uppercase}
.pill{display:inline-block;font-size:11px;padding:4px 9px;border-radius:999px;border:1px solid;white-space:nowrap}
.ok{color:var(--teal);border-color:rgba(78,227,182,.35);background:rgba(78,227,182,.08)}
.warn{color:var(--amber);border-color:rgba(255,195,106,.35);background:rgba(255,195,106,.08)}
.bad{color:var(--red);border-color:rgba(255,124,138,.35);background:rgba(255,124,138,.08)}
.na{color:var(--muted);border-color:rgba(148,173,191,.3)}
table{width:100%;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums}
th{font-size:10px;letter-spacing:1px;text-transform:uppercase;color:var(--muted);font-weight:600;text-align:left;padding:6px 6px;border-bottom:1px solid var(--edge)}
td{padding:7px 6px;border-bottom:1px solid rgba(41,67,88,.5);vertical-align:top}
.scroll{overflow-x:auto}
.seg{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 2px}
.seg button,select,input{font:inherit;font-size:12.5px;background:var(--raised);color:var(--text);border:1px solid var(--edge);border-radius:999px;padding:7px 12px}
.seg button[aria-pressed=true]{background:var(--cyan);color:var(--ink);border-color:var(--cyan);font-weight:600}
.bar{height:7px;border-radius:9px;background:rgba(148,173,191,.18);overflow:hidden;margin-top:5px}.bar i{display:block;height:100%;background:var(--teal)}
.row{display:flex;gap:10px;align-items:baseline;justify-content:space-between;flex-wrap:wrap}
.lvl{display:inline-block;min-width:18px;text-align:center;border-radius:6px;padding:1px 5px;font-size:12px;font-weight:600}
.l0{background:rgba(148,173,191,.15);color:var(--muted)}.l1{background:rgba(78,227,182,.18);color:var(--teal)}.l2{background:rgba(255,195,106,.2);color:var(--amber)}.l3{background:rgba(255,124,138,.22);color:var(--red)}
ul{margin:6px 0;padding-left:18px}li{margin:4px 0;line-height:1.5;font-size:13px}
.evidence{font-size:12px;color:var(--muted)}
a{color:var(--cyan)}
</style>
</head>
<body><main>
<div class="eyebrow">Forecast accuracy · verification</div>
<h1>How accurate are our forecasts?</h1>
<div class="sub" id="head">Loading…</div>
<div class="sub" id="scope" style="margin-top:6px"></div>
<div class="seg" id="win"><button data-d="30">30 days</button><button data-d="90" aria-pressed="true">90 days</button><button data-d="365">1 year</button></div>

<section><h2>At a glance</h2><div class="tiles" id="tiles"></div><div class="card" id="storms"></div></section>
<section><h2>Severe-weather forecasts</h2><div class="sub">Forecast “yes” = Elevated potential or higher. <b>Observed</b> uses measurements and reports only; <b>Warned</b> compares with BOM warnings, which are not proof that severe weather occurred.</div>
 <div class="seg" id="lead"></div><div class="seg" id="src"></div><div class="card scroll" id="severe"></div><div class="card" id="timing"></div></section>
<section><h2>Model comparison</h2><div class="sub">ECMWF, GFS, ICON and UKMO (from 17 Nov 2026) at the Toowoomba station, compared only on hours every model has. Rankings need enough such days.</div><div class="card scroll" id="models"></div>
<div class="sub" style="margin-top:12px"><b>Version 2 (from 0.19.2)</b>: temperature and gust scored over the hours each forecast could predict. The same-day forecast is issued at 05:30, so it is scored on 06:00–24:00; version 1 above asks it for all 24 hours and so can never score it. Both versions are kept.</div><div class="card scroll" id="models2"></div></section>
<section><h2>Severe-weather review</h2><div class="sub">Each archived forecast beside what was observed. ✓ observed · ✗ not observed · ? unknown.</div><div class="card scroll" id="review"></div></section>
<section><h2>Forecast history</h2><div class="sub">Pick a day to see the forecast exactly as it was archived before the day, and what happened, side by side.</div>
 <div class="seg"><input type="date" id="date" aria-label="Day"><button id="go">Show</button></div><div id="day"></div></section>
<section><h2>Case study</h2><div id="case"></div></section>
<section><h2>Evidence quality</h2><div class="card scroll" id="quality"></div></section>
<section><h2>Recurring errors and proposals</h2><div class="card" id="diag"></div></section>
<section><h2>Method</h2><div class="card sub" id="method"></div></section>
</main>
<script>
(function(){
'use strict';
const el=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const HZ={development:'Thunderstorms',organised:'Severe storms',hail:'Large hail',wind:'Damaging wind',rain:'Heavy rain'};
const LV=['Limited evidence','Some supportive ingredients','Elevated potential','Strongly supportive environment'];
const MODELS={ecmwf_ifs025:'ECMWF',ncep_gfs_seamless:'GFS',dwd_icon_global:'ICON',ukmo_global_deterministic_10km:'UKMO'};
const aest=iso=>iso?new Date(iso).toLocaleString('en-AU',{timeZone:'Australia/Brisbane',day:'numeric',month:'short',hour:'numeric',minute:'2-digit',hour12:true}):'—';
const lvl=v=>v===null||v===undefined?'<span class="lvl l0">–</span>':'<span class="lvl l'+v+'" title="'+esc(LV[v])+'">'+v+'</span>';
const mark=v=>v===true?'<span class="pill ok">✓</span>':v===false?'<span class="pill na">✗</span>':'<span class="pill na">?</span>';
const fmt=(x,d=2)=>x===null||x===undefined?'—':Number(x).toFixed(d);
let rep=null,days=90,lead='d0',src='observed';
function status(s){return s==='insufficient_evidence'?'<span class="pill warn">Insufficient evidence</span>':s==='provisional'?'<span class="pill ok">Provisional</span>':'<span class="pill na">'+esc(s)+'</span>';}
function seg(id,items,cur,cb){el(id).innerHTML=items.map(([k,v])=>'<button data-k="'+k+'" aria-pressed="'+(k===cur)+'">'+esc(v)+'</button>').join('');
 el(id).onclick=e=>{const b=e.target.closest('button');if(b){cb(b.dataset.k);}};}
function render(){
 const r=rep,g=r.at_a_glance;
 el('head').textContent='Toowoomba · checked '+aest(r.checked_utc)+' · last '+r.window_days+' days. Scores need '+g.criteria.min_cases+' matched cases and '+g.criteria.min_events+' observed events before they are shown.';
 el('tiles').innerHTML=[['Archived forecasts',g.archived_forecasts],['Verified',g.verified_forecasts],['Awaiting outcome',g.awaiting_outcome],['Timing cases scored',g.timing_scored],['Days of station data',g.observation_days]]
  .map(([k,v])=>'<div class="tile"><span>'+esc(k)+'</span><b>'+esc(v)+'</b></div>').join('');
 const s=g.storm_forecasts;
 el('storms').innerHTML='<div class="row"><b>Thunderstorm forecasts (same day)</b>'+status(s.status)+'</div><div class="tiles" style="margin-top:10px">'+
  [['Correct: storms',s.hits,'ok'],['Missed storms',s.misses,'bad'],['False alarms',s.false_alarms,'warn'],['Correct: no storms',s.correct_negatives,'ok']]
  .map(([k,v,c])=>'<div class="tile"><span>'+k+'</span><b class="'+c+'" style="background:none;border:0">'+v+'</b></div>').join('')+'</div>';
 seg('lead',[['d0','Same day'],['d1','Next day']],lead,k=>{lead=k;render();});
 seg('src',[['observed','Against observed'],['warned','Against BOM warnings']],src,k=>{src=k;render();});
 const L=r.severe[lead];
 el('severe').innerHTML='<div class="sub">'+esc(L.label)+' · '+L.records+' archived, '+L.with_outcome+' with outcomes</div><table><tr><th>Hazard</th><th>Hits</th><th>Misses</th><th>False alarms</th><th>Correct negatives</th><th>POD</th><th>FAR</th><th>CSI</th><th>Bias</th><th></th></tr>'+
  Object.entries(L.hazards).map(([h,x])=>{const v=x[src];return '<tr><td>'+esc(x.label)+'</td><td>'+v.hits+'</td><td>'+v.misses+'</td><td>'+v.false_alarms+'</td><td>'+v.correct_negatives+'</td><td>'+fmt(v.pod,2)+'</td><td>'+fmt(v.far,2)+'</td><td>'+fmt(v.csi,2)+'</td><td>'+fmt(v.bias,2)+'</td><td>'+status(v.status)+'</td></tr>';}).join('')+'</table>'+
  '<div class="sub" style="margin-top:8px">Unknown outcomes are skipped, not counted as correct. POD = hits ÷ observed events; FAR = false alarms ÷ forecast events; CSI = hits ÷ (hits + misses + false alarms); bias = forecast ÷ observed events.</div>';
 const T=L.timing;
 el('timing').innerHTML='<div class="row"><b>Timing of the peak period</b>'+status(T.status)+'</div><div class="sub">'+T.scored_cases+' case(s) with a measured event time. '+
  (T.cases.length?'Hours after the forecast peak period ends (0 = inside it): '+T.cases.map(x=>(x>0?'+':'')+x).join(', ')+'.':'')+
  (T.mean_signed_hours!==null?' Mean '+T.mean_signed_hours+' h; mean absolute '+T.mean_absolute_hours+' h.':'')+' Eyewitness and approximate times are not scored.</div>';
 el('scope').innerHTML=r.scope?'<span class="pill warn">'+esc(r.scope.label)+'</span> '+esc(r.scope.note):'';
 const v2=r.models_v2&&r.models_v2.comparison?Object.values(r.models_v2.comparison):[];
 el('models2').innerHTML=!v2.length||!r.models_v2.records?'<span class="evidence">No version 2 records yet: they are written once a day is final (60 hours after it ends).</span>':
  '<table><tr><th>Variable</th><th>Lead and hours</th><th>Days scored</th>'+Object.values(MODELS).map(m=>'<th>'+m+' MAE / bias</th>').join('')+'<th>Ranking</th></tr>'+
  v2.map(m=>'<tr><td>'+esc(m.variable==='temperature'?'Temperature':'Wind gust')+' ('+esc(m.units)+')</td><td>'+esc(m.window)+'</td><td>'+m.days_scored+' / '+m.days_final+
   (m.days_excluded.length?'<div class="evidence">'+m.days_excluded.map(x=>esc(x.reason.replace(/_/g,' '))+': '+x.days).join('; ')+'</div>':'')+'</td>'+
   Object.keys(MODELS).map(k=>{const x=m.models[k];return '<td>'+(x&&x.days?fmt(x.mae,1)+' / '+(x.bias>0?'+':'')+fmt(x.bias,1)+'<div class="evidence">'+x.days+' d, '+x.pairs+' h</div>':'<span class="evidence">no scored days</span>')+'</td>';}).join('')+
   '<td>'+(m.ranking.status==='provisional'?m.ranking.ranking.map(x=>MODELS[x.model]).join(' < '):status('insufficient_evidence')+'<div class="evidence">'+m.ranking.days+' of '+m.ranking.needed+' days</div>')+'</td></tr>').join('')+'</table>';
 const mk=Object.values(r.models);
 el('models').innerHTML='<table><tr><th>Variable</th><th>Lead</th><th>Days</th>'+Object.values(MODELS).map(m=>'<th>'+m+' MAE / bias</th>').join('')+'<th>Ranking</th></tr>'+
  mk.map(m=>'<tr><td>'+esc({temperature:'Temperature',gust:'Wind gust',rainfall_day:'Rainfall (9 am day)'}[m.variable])+' ('+esc(m.units)+')</td><td>'+(m.lead==='d0'?'Same day':'Next day')+'</td><td>'+m.common_days+' / '+m.days+'</td>'+
   Object.keys(MODELS).map(k=>{const x=m.models[k];return '<td>'+(x&&x.days?fmt(x.mae,1)+' / '+(x.bias>0?'+':'')+fmt(x.bias,1)+'<div class="evidence">'+x.days+' d, '+x.pairs+' pairs</div>':'<span class="evidence">no scored days</span>')+'</td>';}).join('')+
   '<td>'+(m.ranking.status==='provisional'?m.ranking.ranking.map(x=>MODELS[x.model]).join(' < '):status('insufficient_evidence')+'<div class="evidence">'+m.ranking.days+' of '+m.ranking.needed+' days</div>')+'</td></tr>').join('')+'</table>';
 el('review').innerHTML=r.review.length?'<table><tr><th>Day</th><th>Lead</th>'+Object.values(HZ).map(h=>'<th>'+h+'</th>').join('')+'<th>Peak period</th><th>Timing</th></tr>'+
  r.review.map(c=>'<tr><td><a href="#" data-day="'+c.day+'">'+esc(c.day)+'</a></td><td>'+c.lead+'</td>'+Object.keys(HZ).map(h=>'<td>'+lvl(c.levels[h])+' '+(c.outcomes?mark(c.outcomes[h].observed)+(c.outcomes[h].warned?' <span class="pill warn" title="BOM warning">W</span>':''):'<span class="evidence">pending</span>')+'</td>').join('')+
   '<td>'+(c.peak_block_aest?esc(c.peak_block_aest.slice(11))+'–'+String(Number(c.peak_block_aest.slice(11,13))+6).padStart(2,'0')+':00':'—')+(c.tied_peak_blocks?'<div class="evidence">tied: '+c.tied_peak_blocks.map(b=>b.slice(11)).join(', ')+'</div>':'')+'</td><td>'+
   (c.timing.status==='scored'?(c.timing.signed_hours>0?'+':'')+c.timing.signed_hours+' h':'<span class="evidence">'+esc(c.timing.status.replace(/_/g,' '))+'</span>')+'</td></tr>').join('')+'</table><div class="evidence" style="margin-top:6px">Numbers are the forecast class (0–3); W = a BOM severe thunderstorm warning named the area.</div>':'<div class="sub">No archived forecasts yet.</div>';
 el('review').onclick=e=>{const a=e.target.closest('a[data-day]');if(a){e.preventDefault();el('date').value=a.dataset.day;showDay();}};
 const q=r.evidence_quality;
 el('quality').innerHTML='<table><tr><th>BOM station</th><th>Readings</th><th>Coverage</th><th>Flagged</th><th>Latest</th></tr>'+q.stations.map(s=>'<tr><td>'+esc(s.label||s.station)+(s.in_area?' <span class="pill ok">area</span>':'')+(s.portable?' <span class="pill na">portable</span>':'')+'</td><td>'+s.readings+'</td><td>'+(s.coverage===null?'—':Math.round(s.coverage*100)+'%<div class="bar"><i style="width:'+Math.round(s.coverage*100)+'%"></i></div>')+'</td><td>'+s.flagged+'</td><td>'+aest(s.latest_utc)+'</td></tr>').join('')+'</table>'+
  '<div class="sub" style="margin-top:8px">'+q.area_stations+' stations marked <b>area</b> (within about 80 km) count for Toowoomba; the rest are archived for other areas. '+'Warning feed: '+q.warning_feed.checks+' checks over '+q.warning_feed.days+' days, '+q.warning_feed.failures+' failed; '+q.warning_feed.days_under_24_checks+' day(s) with fewer than 24 checks (warnings on those days count as unknown).</div>'+
  (q.reports.length?'<div style="margin-top:10px"><b>Reports</b><ul>'+q.reports.map(x=>'<li>'+esc(x.day_aest)+' · <b>'+esc(x.kind.replace(/_/g,' '))+'</b> · '+esc(x.verification.replace(/_/g,' '))+', '+esc(x.confidence)+' confidence — '+esc(x.description)+'</li>').join('')+'</ul></div>':'')+
  '<ul class="evidence">'+q.notes.map(n=>'<li>'+esc(n)+'</li>').join('')+'</ul>';
 el('diag').innerHTML='<ul>'+r.diagnostics.map(d=>'<li><b>'+esc(d.title)+'</b> — '+(d.count?d.count+' case(s): '+esc(d.cases.join(', '))+' · <span class="pill '+(d.status==='repeated_pattern'?'bad':'warn')+'">'+(d.status==='repeated_pattern'?'Repeated':'Seen, too few cases')+'</span><div class="evidence">Likely cause: '+esc(d.likely_cause)+'</div>':'<span class="evidence">not seen</span>')+'</li>').join('')+'</ul>'+
  '<b>Proposed changes</b>'+r.proposals.candidates.map(c=>'<div class="sub" style="margin-top:6px"><b>'+esc(c.title)+'</b> — '+esc(c.result)+'</div>').join('')+'<div class="evidence" style="margin-top:6px">'+esc(r.proposals.note)+'</div>';
 el('method').innerHTML='<ul>'+r.method.map(m=>'<li>'+esc(m)+'</li>').join('')+'</ul>';
}
async function showDay(){
 const d=el('date').value;if(!d)return;
 el('day').innerHTML='<div class="card sub">Loading '+esc(d)+'…</div>';
 const x=await (await fetch('/api/accuracy/day?date='+encodeURIComponent(d))).json();
 if(x.status!=='ok'){el('day').innerHTML='<div class="card sub">No archived forecast or records for '+esc(d)+'.</div>';return;}
 const f=x.forecast.assessments,o=x.observed;
 el('day').innerHTML='<div class="card"><div class="eyebrow">As forecast</div>'+(f.length?f.map(a=>'<div style="margin-top:8px"><b>'+(a.lead==='d0'?'Same day':'Next day')+'</b> · issued '+aest(a.issued_utc)+(a.issued_before_valid?'':' <span class="pill bad">issued late: not scored</span>')+' · '+esc(a.confidence||'')+
   '<div style="margin-top:6px">'+Object.entries(HZ).map(([k,v])=>esc(v)+' '+lvl(a.levels[k])).join(' · ')+'</div>'+
   (a.blocks.length?'<div class="evidence" style="margin-top:4px">Blocks: '+a.blocks.map(b=>b.start.slice(11)+' '+lvl(b.levels.organised)).join(' ')+'</div>':'<div class="evidence">Block classes not archived for this record (archived before Phase 7).</div>')+'</div>').join(''):'<div class="sub">No archived forecast for this day.</div>')+
  (x.forecast.model_points.length?'<div class="evidence" style="margin-top:8px">Model points: '+x.forecast.model_points.map(p=>esc(MODELS[p.model])+' '+p.lead+' run '+aest(p.run_init_utc)+', max '+fmt(p.temp_max,1)+' °C, gust '+fmt(p.gust_max,0)+' km/h').join(' · ')+'</div>':'')+'</div>'+
  '<div class="card"><div class="eyebrow">What happened</div>'+(o.outcomes?'<div style="margin-top:6px">'+Object.entries(HZ).map(([k,v])=>esc(v)+' '+mark(o.outcomes[k].observed)).join(' · ')+'</div><ul class="evidence">'+Object.values(o.outcomes).flatMap(z=>z.basis||[]).filter((v,i,a)=>a.indexOf(v)===i).map(b=>'<li>'+esc(b)+'</li>').join('')+'</ul>':'<div class="sub">Outcome not computed yet (it is judged after the day and its 9 am rainfall day end).</div>')+
  (o.warnings.length?'<b>BOM warnings logged</b> <span class="evidence">(warning evidence, not observations)</span><ul class="evidence">'+o.warnings.map(w=>'<li>'+aest(w.issued_utc)+' — '+esc(w.text)+(w.cancellation?' <span class="pill na">cancellation</span>':'')+'</li>').join('')+'</ul>':'')+
  (o.reports.length?'<b>Reports</b><ul class="evidence">'+o.reports.map(r=>'<li>'+esc(r.verification.replace(/_/g,' '))+': '+esc(r.description)+'</li>').join('')+'</ul>':'')+'</div>';
}
async function loadCase(){
 const c=await (await fetch('/api/accuracy/case')).json();
 if(c.status!=='ok')return;
 el('case').innerHTML='<div class="card"><div class="row"><b>'+esc(c.title)+'</b><span class="pill warn">'+esc(c.label)+'</span></div>'+
  '<div class="sub" style="margin-top:6px">Archived forecast issued '+aest(c.archived_forecast.issued_utc)+' ('+esc(c.archived_forecast.valid)+'). '+esc(c.archived_forecast.next_day_record)+'</div>'+
  '<table style="margin-top:8px"><tr><th>Hazard</th><th>Forecast</th><th>Observed</th><th>Result</th></tr>'+c.assessment.map(a=>'<tr><td>'+esc(HZ[a.hazard]||'Timing')+'</td><td>'+esc(a.forecast)+'</td><td class="evidence">'+esc(a.observed)+'</td><td>'+esc(a.result)+'</td></tr>').join('')+'</table>'+
  '<b style="display:block;margin-top:12px">Measured (BOM stations)</b><ul class="evidence">'+c.measured.facts.map(f=>'<li>'+esc(f)+'</li>').join('')+'</ul>'+
  '<b>Findings</b><ul>'+c.findings.map(f=>'<li><b>'+esc(f.title)+'.</b> '+esc(f.evidence)+'<div class="evidence">'+esc(f.status)+'</div></li>').join('')+'</ul>'+
  '<b>Reports</b><ul class="evidence">'+c.reports.map(r=>'<li>'+esc(r.verification.replace(/_/g,' '))+' ('+esc(r.confidence)+'): '+esc(r.description)+'</li>').join('')+'</ul>'+
  '<b>Not scored</b><ul class="evidence">'+c.not_scored.map(n=>'<li>'+esc(n)+'</li>').join('')+'</ul></div>';
}
async function load(){
 try{rep=await (await fetch('/api/accuracy?days='+days)).json();}catch(e){el('head').textContent='Accuracy data unavailable.';return;}
 if(rep.status!=='ok'&&rep.status!=='no_records_yet'){el('head').textContent='Accuracy data unavailable: '+(rep.error||rep.status);return;}
 render();
}
el('win').onclick=e=>{const b=e.target.closest('button');if(!b)return;days=Number(b.dataset.d);for(const x of el('win').children)x.setAttribute('aria-pressed',String(x===b));load();};
el('go').onclick=showDay;el('date').value='2026-11-16';
load();loadCase();showDay();
})();
</script>
</body></html>`;
}
