// Fetches the staging Worker's payloads, checks their shape and saves them for the UI check.
// Usage: node tools/e2e/check-api.mjs http://localhost:8787 e2e
import { writeFileSync, mkdirSync } from 'node:fs';
const [base='http://localhost:8787',out='e2e']=process.argv.slice(2);
const timed=async(label,f)=>{const t=Date.now();const r=await f();console.log('  '+label+' '+(Date.now()-t)+' ms');return r;};
mkdirSync(out,{recursive:true});
const fails=[],get=async p=>{const r=await fetch(base+p);const j=await r.json();writeFileSync(`${out}/api${p.replace(/[/?=&]/g,'_')}.json`,JSON.stringify(j,null,1));return j;};
const ok=(c,m)=>{if(!c)fails.push(m);console.log((c?'PASS ':'FAIL ')+m);};
import { readFileSync } from 'node:fs';
const want=JSON.parse(readFileSync('package.json','utf8')).version;
const h=await get('/health');ok(h.version===want,'staging Worker reports this branch\'s version '+want+' (got '+h.version+')');
const g=await timed('glance',()=>get('/api/glance?area=toowoomba'));
console.log('  glance status',g.status,'models',(g.models||[]).map(m=>m.label+':'+m.source_kind).join(', '),'errors',JSON.stringify(g.errors||[]).slice(0,300));
ok(g.today&&g.tomorrow,'glance has today and tomorrow sections');
const todayLocal=new Date(Date.now()+10*3600000).toISOString().slice(0,10);
ok(g.today?.date_aest===todayLocal,'glance today is the Brisbane date '+todayLocal+' (got '+g.today?.date_aest+')');
ok(g.tomorrow?.date_aest>g.today?.date_aest,'tomorrow follows today');
ok((g.hourly||[]).length===48,'48 hourly rows');
ok(g.next_hours?.summary?.length>0,'12-hour summary present');
// 21 Nov 2026 repair: BOM thunderstorm wording from the town and district forecasts separately, with live BOM data.
console.log('  live BOM storm lines today:',JSON.stringify(g.today?.storms?.bom_lines),'| status',g.today?.storms?.bom_status,'| district',g.bom_district,g.bom_district_status,g.bom_district_issued_local);
console.log('  live model storm check today:',g.today?.storms?.models_check?.status,'|',g.today?.storms?.models);
ok(g.bom_status!=='ok'||(Array.isArray(g.today?.storms?.bom_lines)&&g.today.storms.bom_lines.length>=2),'BOM storm wording comes as town and district lines');
ok(g.bom_status!=='ok'||['town','district_only','none','unknown'].includes(g.today?.storms?.bom_status),'BOM storm status is one of town, district_only, none, unknown');
ok(!/No storm ingredients/.test(JSON.stringify(g)),'no "No storm ingredients" overstatement anywhere in the glance');
// 0.18.0: four models in At a Glance, from one combined request.
console.log('  live glance models:',(g.models||[]).map(m=>m.label+':'+m.source_kind).join(', '),'| expected',g.models_expected,'| storm check',JSON.stringify(g.today?.storms?.models_check?.per_model||{}));
ok(g.models_expected===4,'glance expects four models');
ok((g.models||[]).some(m=>m.model==='ukmo_global_deterministic_10km'),'UKMO present in the live glance');
ok(['ingredients','instability_only','limited','insufficient_data'].includes(g.today?.storms?.models_check?.status),'model storm status is one of the four defined states');
ok(g.bom_status!=='ok'||g.bom_district_status!=='ok'||!!g.bom_district_issued_local,'district forecast issue time present when the district forecast was read');
const s=await timed('severe',()=>get('/api/severe?area=toowoomba'));
console.log('  severe status',s.status,'daily',(s.daily||[]).length,'models',(s.models||[]).map(m=>m.model+':'+m.status+':'+(m.source_kind||'')+':'+String(m.reason||'').slice(0,120)).join(' | '));
ok(Array.isArray(s.daily)&&s.daily.length>0&&s.daily.every(d=>d.valid_from_utc&&d.valid_to_utc),'severe daily entries with validity');
ok(s.daily?.[0]?.date_aest===todayLocal,'first severe day is today');
const at=await timed('atmosphere',()=>get('/api/atmosphere?area=toowoomba'));
// A slow Open-Meteo from CI is reported as a skip with its reason, not as a failure of this branch.
const upstreamSlow=at.status==='unavailable'&&/timed out|timeout|recently slow/i.test(JSON.stringify(at.errors||[]));
if(upstreamSlow)console.log('SKIP atmosphere fields: Open-Meteo slow from CI '+JSON.stringify(at.errors).slice(0,160));
else ok(at.status==='ok'||at.status==='partial','atmosphere fields '+at.status+' '+JSON.stringify(at.errors||[]).slice(0,160));
for(const m of at.models||[])console.log('  atmosphere',m.label,m.status,m.fields?Object.entries(m.fields).map(([k,v])=>k.replace(/_height|_2m|_integrated/g,'')+'='+v).join(' '):m.reason);
ok((at.models||[]).every(m=>m.status!=='ok'||(m.unit_issues||[]).length===0),'atmosphere units as expected');
if(!upstreamSlow)ok((at.hourly||[]).length===48&&at.today?.date_aest===todayLocal,'atmosphere has 48 hours and today is '+todayLocal);
// Retrieval details are always present; a refresh straight after a fetch is declined (no extra upstream call).
ok(['live','last_good','none'].includes(at.retrieval?.mode),'atmosphere says how it was retrieved ('+at.retrieval?.mode+' '+(at.retrieval?.retrieved_utc||'')+')');
const atR=await get('/api/atmosphere?area=toowoomba&refresh=1');
ok(atR.refresh?.accepted===false&&atR.refresh.retry_after_s>0&&atR.refresh.retry_after_s<=60,'atmosphere refresh within a minute is declined ('+JSON.stringify(atR.refresh)+')');
ok(atR.status===at.status,'declined refresh still returns the same data ('+atR.status+')');
const acc=await timed('accuracy',()=>get('/api/accuracy?area=toowoomba&days=90'));
ok(['ok','no_records_yet'].includes(acc.status)&&acc.at_a_glance&&acc.severe?.d0&&acc.models,'accuracy report served ('+acc.status+')');
ok(Object.values(acc.severe?.d0?.hazards||{}).every(h=>h.observed.status!=='provisional'||h.observed.cases>=30),'no severe score shown below 30 cases');
const accCase=await get('/api/accuracy/case?id=2026-11-16-toowoomba');
ok(accCase.status==='ok'&&accCase.reports?.length>=5,'16 Nov case served with its reports');
const accDay=await get('/api/accuracy/day?date=2026-11-16');
ok(['ok','no_records'].includes(accDay.status),'historical day view served ('+accDay.status+')');
const w=await get('/api/warnings?area=toowoomba');
ok(typeof w.feed_ok==='boolean','warnings report feed_ok ('+w.feed_ok+')');
ok((w.warnings||[]).every(x=>x.relevance&&typeof x.active==='boolean'),'every warning has relevance and active');
const active=(w.warnings||[]).filter(x=>x.active).map(x=>x.relevance+': '+x.title);
console.log('Active warnings for Toowoomba:',active.length?active.join(' | '):'none');
const o=await get('/api/observations?station=toowoomba');ok(o.status==='ok'||o.status==='stale_observations','observations '+o.status);
// Phase 9: a location out west resolves to a BOM town, and every per-place endpoint serves it.
const pl=await get('/api/place?lat=-26.57&lon=148.79');
ok(pl.status==='ok'&&pl.area==='q:roma'&&pl.coverage?.severe_verified===false,'location near Roma resolves to q:roma ('+pl.area+')');
ok((await get('/api/place?lat=-27.6&lon=151.9')).area==='toowoomba','location near Toowoomba keeps the curated area');
ok((await get('/api/place?lat=-33.9&lon=151.2')).status==='outside_coverage','Sydney is outside coverage');
const rg=await timed('glance roma',()=>get('/api/glance?area=q:roma'));
ok(rg.today&&(rg.hourly||[]).length===48,'Roma glance has today and 48 hours ('+rg.status+')');
const rs=await timed('severe roma',()=>get('/api/severe?area=q:roma'));
console.log('  roma severe',rs.status,'points',(rs.geography||[]).length,'models',(rs.models||[]).map(m=>m.model+':'+m.status).join(' '));
ok(Array.isArray(rs.daily)&&rs.daily.length>0&&rs.regional_verification?.verified===false,'Roma severe served and labelled not verified');
ok((rs.daily||[]).every(d=>d.backtest===null||d.backtest===undefined),'no Toowoomba backtest numbers shown for Roma');
const rb=await get('/api/bom-forecast?area=q:roma');ok(rb.status==='ok'&&rb.town==='Roma','Roma BOM forecast ('+rb.status+')');
ok(rb.status!=='ok'||rb.district==='Maranoa and Warrego'&&rb.days.some(d=>typeof d.district_text==='string'&&d.district_text.length>10),'BOM district wording present (IDQ10606): '+rb.district);
const rw=await get('/api/warnings?area=q:roma');ok(typeof rw.feed_ok==='boolean','Roma warnings served');
const st=(await get('/api/place?lat=-26.57&lon=148.79')).nearest_stations?.[0];
if(st){const ro=await get('/api/observations?station='+st.id);ok(ro.status==='ok'||ro.status==='stale_observations','nearest station to Roma '+st.label+' '+ro.status);}
else ok(false,'place response lists nearest stations');
writeFileSync(`${out}/expected.json`,JSON.stringify({today_label:g.today?.label,tomorrow_label:g.tomorrow?.label,
 next_first:g.next_hours?.summary?.[0],severe_headline:s.simple?.what_could_happen,
 warning_titles:(w.warnings||[]).filter(x=>x.active).map(x=>x.title),feed_ok:w.feed_ok},null,1));
if(fails.length){console.log(fails.length+' API check(s) failed');process.exit(1);}
