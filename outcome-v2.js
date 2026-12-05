// Stage 3C: storm outcome definition, version 2 — forecast-window-respecting (owner-approved 5 Dec 2026).
//
// Version 1 (hazard_outcomes / severe_outcomes) describes the whole AEST calendar day, while the same-day
// forecast is valid only from its 05:30 issue to 24:00. On 29 Nov 2026 every severe warning and the Warwick
// 32.4 mm/h rain came before the issue and were credited as hits. Version 2 judges each archived forecast
// only on its own valid period, and keeps four kinds of evidence apart:
//   - confirmed observed hazards (station measurements, or reports with a time inside the window);
//   - locally relevant official warnings (polygon, council area or town named);
//   - district-wide warnings (district or possible regional match) — warning evidence, never local proof;
//   - unknown (too few stations, too few warning checks, or a report whose time cannot be placed).
// An event before the issue time is excluded and listed; if another qualifying event follows inside the
// window, that later event is used. No local report is ever treated as proof that no storm occurred.
// Version 1 outcomes and every archived forecast stay unchanged; version 2 rows are stored separately,
// insert-once and immutable, once the day is final.
import { CRITERIA, HAZARD_KEYS, YES_LEVEL, maxRainInHour, isCancellationOrFinal, num, utcOfAest, aestDate, MS_H } from './verify-core.js';
import { contingency, scores } from './severe-core.js';
// Same lists as localwarnings.js, kept here so this module (imported by the archive, and so by the engine)
// never pulls in the warning-feed and BOM-forecast modules. A test checks they stay equal.
export const LOCAL_RELEVANCE=Object.freeze(['inside_official_polygon','council_area_includes_place','town_named']);
export const POSSIBLE_RELEVANCE=Object.freeze(['district_includes_place','possible_regional']);

export const OUTCOME_VERSION=2;
export const OUTCOME_FINAL_AFTER_H=60;
const iso=ms=>new Date(ms).toISOString();
const relevanceOf=w=>w.relevance||(String(w.detail||'').match(/^\[([a-z_]+)\]/)?.[1])||'not_matched';
const isSevereTs=w=>/severe thunderstorm/i.test(String(w.detail||w.title||''));
const timeOf=w=>Date.parse(w.observed_utc||w.issued_utc||'');

// Pure: version 2 outcomes for one archived forecast (one day and lead).
// a: {lead, issued_utc, valid_start_utc, valid_end_utc}; stations: [{station,label,rows}] (rows with parsed
// flags); warnings: severe_events rows for the day and the evening before; warningChecks: feed checks that day;
// reports: local_reports rows for the day.
export function windowedOutcomes({day,a,stations=[],warnings=[],warningChecks=0,reports=[]}){
 const ws=Math.max(Date.parse(a.valid_start_utc),Date.parse(a.issued_utc),utcOfAest(day)),we=Date.parse(a.valid_end_utc);
 const windowHalfHours=Math.max(1,Math.round((we-ws)/(30*60000)));
 const inWin=t=>t>=ws&&t<we;
 // Stations: only readings inside the window; coverage relative to the window's length.
 const ev=stations.map(s=>{
  const rows=(s.rows||[]).filter(r=>inWin(Date.parse(r.time_utc))).sort((x,y)=>Date.parse(x.time_utc)-Date.parse(y.time_utc));
  const clean=rows.filter(r=>!(r.flags||[]).some(f=>/implausible|below_mean|station_moved/.test(f)));
  const gusts=clean.filter(r=>num(r.gust_kmh)!==null&&num(r.gust_kmh)>=CRITERIA.severe_gust_kmh).map(r=>({kmh:num(r.gust_kmh),time_utc:r.time_utc}));
  const rain=maxRainInHour(clean); // every increment lies inside the window, so the whole hour is after issue
  let sig=null;
  for(let i=0;i<clean.length&&!sig;i++)for(let j=i+1;j<clean.length;j++){
   const x=clean[i],y=clean[j],dt=(Date.parse(y.time_utc)-Date.parse(x.time_utc))/60000;if(dt>CRITERIA.signature_window_min)break;
   if(num(x.temperature_c)!==null&&num(y.temperature_c)!==null&&num(x.temperature_c)-num(y.temperature_c)>=CRITERIA.signature_temp_drop_c&&(num(y.gust_kmh)??0)>=CRITERIA.signature_gust_kmh){sig=y.time_utc;break;}
  }
  return {station:s.station,label:s.label||s.station,coverage:Math.min(1,new Set(rows.map(r=>Math.floor(Date.parse(r.time_utc)/1800000))).size/windowHalfHours),
   severe_gusts:gusts,max_rain_1h:rain,heavy_rain:rain&&rain.mm>=CRITERIA.heavy_rain_1h_mm?rain:null,signature_utc:sig,any_rain:(rain?.mm??0)>=1};
 });
 const covered=ev.filter(s=>s.coverage>=0.8);
 // Warnings: cancellations out; split by relevance and by time.
 const live=warnings.filter(w=>!isCancellationOrFinal(w.detail||w.title));
 const tag=w=>({time_utc:w.observed_utc||w.issued_utc||null,relevance:relevanceOf(w),severe:isSevereTs(w)});
 const before=live.filter(w=>timeOf(w)<ws).map(tag),inside=live.filter(w=>inWin(timeOf(w))).map(tag);
 const local=inside.filter(w=>LOCAL_RELEVANCE.includes(w.relevance)),district=inside.filter(w=>POSSIBLE_RELEVANCE.includes(w.relevance));
 const checksOk=warningChecks>=24;
 const tri=(list)=>list.length?true:checksOk?false:null;
 // Reports: only those whose time falls inside the window count; a report without a usable time is placed
 // only when the window is the whole day (next-day forecasts), otherwise it is listed as time-unknown.
 const wholeDay=ws<=utcOfAest(day)&&we>=utcOfAest(day)+24*MS_H;
 const placed=reports.filter(r=>r.time_utc?inWin(Date.parse(r.time_utc)):wholeDay);
 const unplaced=reports.filter(r=>!placed.includes(r));
 const rep=k=>placed.filter(r=>r.kind===k);
 const thunder=[...rep('thunder'),...rep('hail'),...rep('lightning')];
 const largeHail=rep('hail').filter(r=>num(r.size_mm)!==null&&num(r.size_mm)>=CRITERIA.large_hail_mm);
 const gustEv=ev.filter(s=>s.severe_gusts.length),rainEv=ev.filter(s=>s.heavy_rain),sigEv=ev.filter(s=>s.signature_utc);
 // "No storm" needs positive evidence of quiet across the window: ≥ 2 well-covered stations, no signature,
 // no rain ≥ 1 mm in an hour, enough warning checks with no local warning, and no storm report. A missing
 // report is never enough on its own.
 const quiet=covered.length>=2&&!sigEv.length&&!ev.some(s=>s.any_rain)&&checksOk&&!local.length&&!thunder.length;
 const o={};
 o.development={observed:thunder.length||sigEv.length?true:quiet?false:null,
  basis:[...thunder.map(r=>'report: '+r.kind+' ('+r.verification+')'),...sigEv.map(s=>'station signature: '+s.label+' '+s.signature_utc)]};
 o.wind={observed:gustEv.length?true:covered.length>=2?false:null,basis:gustEv.map(s=>s.label+' gust '+s.severe_gusts[0].kmh+' km/h at '+s.severe_gusts[0].time_utc+' (measured)')};
 o.rain={observed:rainEv.length?true:covered.length>=2?false:null,basis:rainEv.map(s=>s.label+' '+s.heavy_rain.mm+' mm in an hour to '+s.heavy_rain.to_utc+' (measured)')};
 o.hail={observed:largeHail.length?true:quiet?false:null,basis:largeHail.map(r=>'report: '+r.size_mm+' mm hail ('+r.verification+', '+r.confidence+' confidence)')};
 const sev=[o.wind,o.rain,o.hail];
 o.organised={observed:sev.some(x=>x.observed===true)?true:sev.every(x=>x.observed===false)?false:null,basis:sev.flatMap(x=>x.basis)};
 for(const k of HAZARD_KEYS){
  const sevOnly=k!=='development';
  o[k].local_warning=tri(local.filter(w=>!sevOnly||w.severe));
  o[k].district_warning=tri(district.filter(w=>!sevOnly||w.severe));
  o[k].category=o[k].observed===true?'confirmed_observed':o[k].local_warning===true?'local_warning_only':o[k].district_warning===true?'district_warning_only':o[k].observed===false?'not_observed':'unknown';
 }
 const measured=[...gustEv.map(s=>s.severe_gusts[0].time_utc),...rainEv.map(s=>s.heavy_rain.to_utc)].sort();
 return {status:'ok',day,lead:a.lead,outcome_version:OUTCOME_VERSION,window_from_utc:iso(ws),window_to_utc:iso(we),outcomes:o,
  warnings:{checks:warningChecks,local:local.length,district:district.length,before_issue:before.length},
  excluded:{warnings_before_issue:before,reports_time_unknown:unplaced.map(r=>({id:r.id,kind:r.kind})),
   station_events_before_issue:'readings before '+iso(ws)+' are not used'},
  stations:ev.map(s=>({station:s.station,coverage:Math.round(s.coverage*100)/100,max_rain_1h:s.max_rain_1h?.mm??null,severe_gusts:s.severe_gusts.length,signature_utc:s.signature_utc})),
  first_measured_severe_utc:measured[0]||null,first_signature_utc:sigEv.map(s=>s.signature_utc).sort()[0]||null};
}

// Pure: scores per lead and hazard on version 2 outcomes, against confirmed observations and, separately,
// against local warnings. District-wide warnings are reported but never scored as local events.
export function scoresV2(rows,{min=CRITERIA}={}){
 const res={};
 for(const lead of ['d0','d1']){
  const rs=rows.filter(r=>r.lead===lead);res[lead]={records:rs.length,hazards:{}};
  for(const h of HAZARD_KEYS){
   const pair=src=>rs.map(r=>({forecast:r.levels?.[h]===null||r.levels?.[h]===undefined?null:r.levels[h]>=YES_LEVEL,observed:r.outcomes?.[h]?.[src]??null}));
   const sc=src=>{const s=scores(contingency(pair(src)),min.min_cases,min.min_events);return {...s,status:s.sample==='insufficient_sample'?'insufficient_evidence':'provisional',accuracy:undefined};};
   res[lead].hazards[h]={observed:sc('observed'),local_warning:sc('local_warning'),
    categories:rs.reduce((a,r)=>{const c=r.outcomes?.[h]?.category||'no_outcome';a[c]=(a[c]||0)+1;return a;},{})};
  }
 }
 return res;
}

// Pure: what changed for each case between version 1 (calendar day) and version 2 (forecast window).
export function differences(v1Cases,v2Rows){
 const out=[];
 for(const r of v2Rows){
  const c=v1Cases.find(x=>x.day===r.day&&x.lead===r.lead);if(!c)continue;
  for(const h of HAZARD_KEYS){
   const a=c.outcomes?.[h]?.observed??null,b=r.outcomes?.[h]?.observed??null;
   if(a!==b)out.push({day:r.day,lead:r.lead,hazard:h,v1_observed:a,v2_observed:b,v2_category:r.outcomes[h].category,
    reason:r.excluded.warnings_before_issue.length||a===true&&b!==true?'v1 credited evidence from before the '+r.lead+' issue or outside its window':'evidence inside the window differs'});
  }
 }
 return out;
}

const SQL=['CREATE TABLE IF NOT EXISTS hazard_outcomes_v2 (area TEXT NOT NULL, day_aest TEXT NOT NULL, lead TEXT NOT NULL, outcome_version INTEGER NOT NULL, issued_utc TEXT NOT NULL, window_from_utc TEXT NOT NULL, window_to_utc TEXT NOT NULL, outcomes_json TEXT NOT NULL, warnings_json TEXT NOT NULL, excluded_json TEXT NOT NULL, stations_json TEXT NOT NULL, first_measured_severe_utc TEXT, first_signature_utc TEXT, computed_utc TEXT NOT NULL, PRIMARY KEY(area,day_aest,lead,outcome_version))',
 "CREATE TRIGGER IF NOT EXISTS hazard_outcomes_v2_immutable_u BEFORE UPDATE ON hazard_outcomes_v2 BEGIN SELECT RAISE(ABORT,'verification records are immutable'); END",
 "CREATE TRIGGER IF NOT EXISTS hazard_outcomes_v2_immutable_d BEFORE DELETE ON hazard_outcomes_v2 BEGIN SELECT RAISE(ABORT,'verification records are immutable'); END"];
export const OUTCOME_MIGRATION_SQL=SQL;

// Database only, with the daily verification: version 2 outcomes for final days that lack them (both leads).
export async function finaliseOutcomesV2(db,{area='toowoomba',stations,nowMs=Date.now(),lookbackDays=45,maxDays=20}={}){
 const assessments=(await db.prepare('SELECT valid_day_aest,lead,issued_utc,valid_start_utc,valid_end_utc FROM severe_assessments WHERE area=? AND valid_day_aest>=?').bind(area,aestDate(nowMs-lookbackDays*24*MS_H)).all()).results||[];
 const have=new Set(((await db.prepare('SELECT day_aest,lead FROM hazard_outcomes_v2 WHERE area=? AND outcome_version=?').bind(area,OUTCOME_VERSION).all()).results||[]).map(r=>r.day_aest+'|'+r.lead));
 const final=d=>nowMs>=utcOfAest(d)+24*MS_H+OUTCOME_FINAL_AFTER_H*MS_H;
 const due=assessments.filter(a=>final(a.valid_day_aest)&&!have.has(a.valid_day_aest+'|'+a.lead)).sort((x,y)=>x.valid_day_aest<y.valid_day_aest?-1:1);
 const days=[...new Set(due.map(a=>a.valid_day_aest))].slice(0,maxDays);
 if(!days.length)return {status:'up_to_date'};
 const from=utcOfAest(days[0])-MS_H,to=utcOfAest(days[days.length-1])+25*MS_H;
 const obs=(await db.prepare(`SELECT * FROM obs_records WHERE station IN (${stations.map(()=>'?').join(',')}) AND time_utc>=? AND time_utc<? ORDER BY time_utc`).bind(...stations,iso(from),iso(to)).all()).results||[];
 const q=days.map(()=>'?').join(',');
 const events=(await db.prepare(`SELECT day_aest,kind,ref,observed_utc,detail FROM severe_events WHERE area=? AND day_aest IN (${q})`).bind(area,...days).all()).results||[];
 const checks=(await db.prepare(`SELECT day_aest,checks FROM severe_warning_checks WHERE area=? AND day_aest IN (${q})`).bind(area,...days).all()).results||[];
 const reps=(await db.prepare(`SELECT * FROM local_reports WHERE area=? AND day_aest IN (${q})`).bind(area,...days).all()).results||[];
 const st=stations.map(s=>({station:s,label:s,rows:obs.filter(r=>r.station===s).map(r=>({...r,flags:(()=>{try{return JSON.parse(r.flags||'[]');}catch{return ['unparseable_flags'];}})()}))}));
 const stmts=[];const now=iso(nowMs);
 for(const a of due.filter(x=>days.includes(x.valid_day_aest))){
  const d=a.valid_day_aest;
  const r=windowedOutcomes({day:d,a,stations:st,warnings:events.filter(e=>e.day_aest===d),warningChecks:Number(checks.find(c=>c.day_aest===d)?.checks||0),reports:reps.filter(x=>x.day_aest===d)});
  stmts.push(db.prepare('INSERT OR IGNORE INTO hazard_outcomes_v2(area,day_aest,lead,outcome_version,issued_utc,window_from_utc,window_to_utc,outcomes_json,warnings_json,excluded_json,stations_json,first_measured_severe_utc,first_signature_utc,computed_utc) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
   .bind(area,d,a.lead,OUTCOME_VERSION,a.issued_utc,r.window_from_utc,r.window_to_utc,JSON.stringify(r.outcomes),JSON.stringify(r.warnings),JSON.stringify(r.excluded),JSON.stringify(r.stations),r.first_measured_severe_utc,r.first_signature_utc,now));
 }
 if(typeof db.batch==='function'){for(let i=0;i<stmts.length;i+=50)await db.batch(stmts.slice(i,i+50));}else for(const s of stmts)await s.run();
 return {status:'stored',records:stmts.length,days:days.length};
}
