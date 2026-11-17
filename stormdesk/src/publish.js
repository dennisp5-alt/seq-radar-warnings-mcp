// Automatic bulletins: 07:00, 12:30 and 17:30 AEST for Toowoomba. Written by fixed rules from the engine's
// read-only API: BOM's forecast and warnings (official) and the model and storm-environment guidance
// (independent, experimental). Every attempt is logged; a bulletin is never published from stale or
// missing model guidance, and each slot is published at most once. There is no public publishing route.
import { engineJson } from './data.js';
import { LEVEL_NAMES, HAZARD_ROWS, clockAest, dayAest } from './view.js';
import { BUNDLED_REPORTS } from '../reports/index.js';

export const SLOTS=Object.freeze({'07:00':'morning','12:30':'afternoon','17:30':'evening'});
export const TITLES=Object.freeze({morning:'Morning forecast',afternoon:'Afternoon update',evening:'Evening outlook'});
export const MAX_MODEL_AGE_MIN=180;   // model guidance older than this at issue time is stale
export const RETRY_MS=60000;
const MS_H=3600000;

export const SCHEMA=[
 "CREATE TABLE IF NOT EXISTS bulletins (slug TEXT PRIMARY KEY, issued_aest TEXT NOT NULL, published_utc TEXT NOT NULL, updated_utc TEXT NOT NULL, area TEXT NOT NULL, category TEXT NOT NULL, title TEXT NOT NULL, summary TEXT NOT NULL, body_text TEXT NOT NULL, source_notes TEXT, status TEXT NOT NULL DEFAULT 'published')",
 "CREATE INDEX IF NOT EXISTS idx_bulletins_published ON bulletins(status, published_utc DESC)",
 "CREATE TABLE IF NOT EXISTS publication_log (id INTEGER PRIMARY KEY AUTOINCREMENT, attempted_utc TEXT NOT NULL, slot_aest TEXT NOT NULL, slug TEXT, status TEXT NOT NULL, reason TEXT, sources_json TEXT)"
];
export async function ensureSchema(db){for(const q of SCHEMA)await db.prepare(q).run();}

export function slotOf(scheduledMs){
 const t=new Date(scheduledMs+10*MS_H).toISOString();
 const hm=t.slice(11,16),slot=SLOTS[hm];
 return slot?{slot,day:t.slice(0,10),at:t.slice(0,16)}:null;
}
const ageMin=(iso,nowMs)=>{const ms=Date.parse(iso);return Number.isFinite(ms)?Math.round((nowMs-ms)/60000):null;};
const isNum=x=>typeof x==='number'&&Number.isFinite(x);

// Source checks at issue time. Returns {ok, reason, checks}.
export function checkSources({glance,severe,warnings},nowMs){
 const checks=[];
 if(!glance||!glance.today||glance.status==='unavailable')return {ok:false,reason:'model forecast unavailable',checks};
 const models=(glance.models||[]);
 if(models.length<2)return {ok:false,reason:'fewer than two forecast models available',checks};
 const ages=models.map(m=>ageMin(m.fetched_utc,nowMs)).filter(x=>x!==null);
 const oldest=ages.length?Math.max(...ages):null;
 if(oldest===null)return {ok:false,reason:'model data has no fetch time',checks};
 if(oldest>MAX_MODEL_AGE_MIN)return {ok:false,reason:`model data is ${oldest} minutes old (limit ${MAX_MODEL_AGE_MIN})`,checks};
 checks.push(`models: ${models.map(m=>m.label+(m.source_kind==='deterministic'?'':' ('+m.source_kind.replace(/_/g,' ')+')')).join(', ')}; fetched within ${oldest} min`);
 checks.push(glance.bom_status==='ok'?`BOM forecast issued ${glance.bom_issued_local||'time not given'}`:'BOM forecast unavailable at issue');
 checks.push(warnings&&warnings.feed_ok?'official warning feeds checked':'official warning feeds unavailable at issue');
 checks.push(severe&&Array.isArray(severe.daily)?`storm environment assessed (${severe.status})`:'storm environment unavailable at issue');
 return {ok:true,checks};
}

const sentence=s=>s?String(s).trim().replace(/\s+/g,' ').replace(/([^.!?])$/,'$1.'):null;
// The bulletin text. Pure; every line comes from a named source.
export function composeBulletin({glance,severe,warnings,slot,day,at,nowMs}){
 const t=glance.today,tm=glance.tomorrow,b=t.bom,bt=tm?.bom;
 const area='Toowoomba';
 const label=dayAest(new Date(Date.parse(day+'T12:00:00+10:00')).toISOString());
 const title=`${TITLES[slot]}: ${area}, ${label}`;
 const official=[];
 if(b){
  const bits=[sentence(b.precis)];
  if(isNum(b.max_c))bits.push(`Maximum ${b.max_c}°${isNum(b.min_c)?', minimum '+b.min_c+'°':''}.`);
  if(isNum(b.chance_of_rain_percent))bits.push(`Chance of rain ${b.chance_of_rain_percent}%${b.rain_range?' ('+b.rain_range+')':''}.`);
  if(b.storm_mentioned)bits.push('BOM forecasts thunderstorms.');
  official.push('Official BOM forecast for today'+(glance.bom_issued_local?' (issued '+glance.bom_issued_local+')':'')+': '+bits.filter(Boolean).join(' '));
 }else official.push('Official BOM forecast: not available when this bulletin was prepared.');
 const live=(warnings?.warnings||[]).filter(w=>w.active&&['inside_official_polygon','council_area_includes_place','town_named'].includes(w.relevance));
 const regional=(warnings?.warnings||[]).filter(w=>w.active&&['district_includes_place','possible_regional'].includes(w.relevance));
 official.push(!warnings||!warnings.feed_ok?'Official warnings: the warning feeds could not be checked. See the BOM website.'
  :live.length?`Official warnings in force for ${area}: ${live.map(w=>w.title).join('; ')}. Follow the official warning.`
  :`Official warnings: none issued for ${area} when checked${warnings.checked_utc?' at '+clockAest(warnings.checked_utc):''}${regional.length?'; '+regional.length+' for the wider district may apply ('+regional.map(w=>w.title).join('; ')+')':''}. Warnings can be issued at any time.`);
 const model=[];
 model.push('Independent model guidance (experimental): '+[sentence(t.explanation),sentence(t.rain?.models),sentence(t.wind?.text)].filter(Boolean).join(' '));
 const d0=(severe?.daily||[]).find(d=>d.date_aest===t.date_aest),d1=(severe?.daily||[]).find(d=>d.date_aest===tm?.date_aest);
 const sev=d=>d&&d.status==='ok'?HAZARD_ROWS.map(([k,n])=>`${n.toLowerCase()} ${isNum(d.levels[k])?d.levels[k]+' ('+LEVEL_NAMES[d.levels[k]].toLowerCase()+')':'no data'}`).join(', '):null;
 if(sev(d0))model.push(`Storm environment today, on the 0–3 support scale (not a probability): ${sev(d0)}.${d0.main_period?' Most important period: '+d0.main_period.label+'.':''} Confidence: ${severe.confidence?.label||'not stated'}.`);
 else model.push('Storm environment: not available when this bulletin was prepared.');
 const tomorrow=[];
 if(tm){
  const tb=bt?[sentence(bt.precis),isNum(bt.max_c)?'Maximum '+bt.max_c+'°.':null,isNum(bt.chance_of_rain_percent)?'Chance of rain '+bt.chance_of_rain_percent+'%.':null].filter(Boolean).join(' '):null;
  tomorrow.push('Tomorrow: '+[tb?'BOM: '+tb:null,'Models: '+[sentence(tm.explanation),sentence(tm.rain?.models)].filter(Boolean).join(' '),sev(d1)?'Storm environment: '+sev(d1)+'.':null].filter(Boolean).join(' '));
 }
 const summary=(b?.precis?'BOM: '+sentence(b.precis)+' ':'')+(d0&&isNum(d0.levels?.development)?'Storm environment: '+LEVEL_NAMES[d0.levels.development].toLowerCase()+' (experimental).':'')||'Updated forecast for Toowoomba.';
 const sources=`Prepared ${at.replace('T',' ')} AEST by fixed rules, not by a person or an AI writer. Official: BOM forecast and warnings. Independent: ${(glance.models||[]).map(m=>m.label).join(', ')} via Open-Meteo, and the SEQ Weather Intelligence storm-environment assessment.`;
 const body=[...official,...model,...tomorrow,'This bulletin is experimental guidance, not an official forecast or warning. Check the Bureau of Meteorology for current warnings.'].join('\n\n');
 return {title,summary:summary.slice(0,300),body,sources};
}

// One scheduled attempt. Never throws; returns the log entry.
export async function publishScheduled(env,{scheduledMs=Date.now(),nowMs=null,retryMs=RETRY_MS}={}){
 const s=slotOf(scheduledMs);
 if(!s)return {status:'not_a_slot'};
 const db=env.PUBLICATIONS;
 if(!db)return {status:'no_database'};
 const slug=`forecast-toowoomba-${s.day}-${s.slot}`;
 const log=async(status,reason,sources)=>{try{await db.prepare('INSERT INTO publication_log(attempted_utc,slot_aest,slug,status,reason,sources_json) VALUES(?,?,?,?,?,?)')
  .bind(new Date().toISOString(),s.at,slug,status,reason||null,sources?JSON.stringify(sources):null).run();}catch{}return {status,reason,slug};};
 try{
  await ensureSchema(db);
  if(await db.prepare('SELECT 1 AS x FROM bulletins WHERE slug=?').bind(slug).first())return log('duplicate','already published for this slot');
  const get=()=>Promise.all(['/api/glance?area=toowoomba','/api/severe?area=toowoomba','/api/warnings?area=toowoomba'].map(p=>engineJson(env,p,{timeoutMs:20000})));
  let [g,sv,w]=await get();
  if(!g.ok){await new Promise(r=>setTimeout(r,retryMs));[g,sv,w]=await get();}
  const now=nowMs??Date.now();
  const data={glance:g.ok?g.data:null,severe:sv.ok?sv.data:null,warnings:w.ok?w.data:null};
  const check=checkSources(data,now);
  const sources={glance:g.ok?'ok':g.error,severe:sv.ok?'ok':sv.error,warnings:w.ok?'ok':w.error,checks:check.checks};
  if(!check.ok)return log('failed_not_published',check.reason,sources);
  const b=composeBulletin({...data,...s,nowMs:now});
  const published=new Date(now).toISOString();
  const r=await db.prepare("INSERT OR IGNORE INTO bulletins(slug,issued_aest,published_utc,updated_utc,area,category,title,summary,body_text,source_notes,status) VALUES(?,?,?,?,?,?,?,?,?,?,'published')")
   .bind(slug,s.at+'+10:00',published,published,'toowoomba','Automated forecast',b.title,b.summary,b.body,b.sources+' Checks: '+check.checks.join('; ')+'.').run();
  return log(r.meta?.changes?'published':'duplicate',r.meta?.changes?null:'already published for this slot',sources);
 }catch(e){return log('failed_error',String(e?.message||e).slice(0,200));}
}

// Reports added through a reviewed pull request (reports/index.js) are inserted once; existing slugs are
// never overwritten. This is the authorised route for reports written elsewhere (for example in ChatGPT).
export async function syncBundledReports(db){
 if(!db||!BUNDLED_REPORTS.length)return 0;
 await ensureSchema(db);
 let n=0;
 for(const r of BUNDLED_REPORTS){
  const res=await db.prepare("INSERT OR IGNORE INTO bulletins(slug,issued_aest,published_utc,updated_utc,area,category,title,summary,body_text,source_notes,status) VALUES(?,?,?,?,?,?,?,?,?,?,'published')")
   .bind(r.slug,r.issued_aest,r.published_utc,r.published_utc,r.area,r.category,r.title,r.summary,r.body_text,r.source_notes||null).run();
  n+=res.meta?.changes||0;
 }
 return n;
}
export function validateReport(r){
 const errs=[];
 for(const k of ['slug','issued_aest','published_utc','area','category','title','summary','body_text'])if(!r[k]||typeof r[k]!=='string')errs.push(k+' missing');
 if(r.slug&&!/^[a-z0-9-]{8,120}$/.test(r.slug))errs.push('slug must be lowercase letters, digits and hyphens');
 if(r.published_utc&&!Number.isFinite(Date.parse(r.published_utc)))errs.push('published_utc not a date');
 if(r.summary&&r.summary.length>320)errs.push('summary longer than 320 characters');
 if(!r.source_notes)errs.push('source_notes required (what the report relies on)');
 return errs;
}
