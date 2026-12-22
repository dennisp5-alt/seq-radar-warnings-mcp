// Read-only view of the Android app's data for diagnostic tools (MCP get_app_*). Every value comes from the
// same functions behind the routes the app calls (/api/observations, /api/bom-forecast, /api/glance,
// /api/outlook, /api/severe, /api/storm, /api/warnings, /api/radar, /api/accuracy, /api/severe-verification,
// /api/skill-history, /api/engine/skill public view, /api/system-health). No forecast is computed here, and
// the wording the phone builds itself comes from presentation.js, held to the same test vectors as the app.
// Nothing here writes to the database, reads a credential, or reaches the private engine routes.
import { stationObservations, stationFor, currentObservations } from './observations.js';
import { bomForecast } from './bomforecast.js';
import { forecastGlance, glanceModels, GLANCE_MODELS } from './glance.js';
import { dailyOutlook } from './outlook.js';
import { severeAssessment } from './severe.js';
import { severeVerification } from './severe-history.js';
import { stormDiagnostics } from './diagnostics.js';
import { warningRelevance } from './localwarnings.js';
import { radarFrames } from './feeds.js';
import { failureKind } from './resilience.js';
import { accuracyReport } from './accuracy.js';
import { persistentSkillHistory } from './history.js';
import { skillReport } from './engine-skill.js';
import { atmosphereFields } from './atmosphere.js';
import { regionOf, resolveLocation, coverageOf, isCurated, validArea } from './places.js';
import { issuedLine, checkedAest, warningKind, warningStatusLine, scalesLine, periodNow, stormSection, severeDayFor } from './presentation.js';

// The app's curated places, as WeatherPlace.kt defines them (a test checks the two lists match).
export const APP_PLACES=Object.freeze({
 toowoomba:{id:'toowoomba',label:'Toowoomba',region:'Darling Downs',station:'toowoomba',station_label:'Toowoomba BOM station',warning_area:'toowoomba',skill_station:'toowoomba'},
 brisbane:{id:'brisbane',label:'Brisbane',region:'Greater Brisbane',station:'brisbanecity',station_label:'Brisbane BOM station (city)',warning_area:'brisbane',skill_station:'brisbane'},
 mooloolah:{id:'mooloolah',label:'Mooloolah Valley',region:'Sunshine Coast hinterland',station:'sunshine',station_label:'Sunshine Coast Airport BOM station (regional)',warning_area:'sunshine',skill_station:'sunshine'},
 kingaroy:{id:'kingaroy',label:'Kingaroy',region:'South Burnett',station:'kingaroy',station_label:'Kingaroy BOM station',warning_area:'kingaroy',skill_station:'kingaroy'},
 warwick:{id:'warwick',label:'Warwick',region:'Southern Downs',station:'warwick',station_label:'Warwick BOM station',warning_area:'warwick',skill_station:'warwick'}
});
export const SECTIONS=Object.freeze(['place','now','hourly','severe','models','warnings','radar','accuracy','health']);
// Latest Android release published from main (a test keeps this equal to versionName in build.gradle.kts).
// The installed version on a phone is not known here: the app does not send it; its diagnostic report shows it.
export const ANDROID_LATEST_RELEASE='0.9.2';
export const ANDROID_VERSION=ANDROID_LATEST_RELEASE; // kept for existing callers; means the latest release
export const androidInfo=()=>({latest_release:ANDROID_LATEST_RELEASE,
 latest_release_url:'https://github.com/dennisp5-alt/seq-radar-warnings-mcp/releases/tag/seq-weather-android-v'+ANDROID_LATEST_RELEASE,
 installed_version:null,installed_note:'The version installed on a phone is not reported to the server; the app\'s Accuracy tab → Share diagnostic report shows it. Older installs may lack features listed here.'});

/** The place as the app sets it up: curated areas from the app's list, towns as /api/place answers them. */
export function appPlace(area='toowoomba'){
 if(!validArea(area))return null;
 if(isCurated(area))return {...APP_PLACES[area],kind:'curated',coverage:coverageOf(area)};
 const r=regionOf(area);
 const loc=resolveLocation(r.latitude,r.longitude);
 const st=loc.nearest_stations?.[0]||null;
 return {id:area,label:r.name||loc.label,region:loc.district||null,station:st?.id||'',station_label:st?st.label+' BOM station · '+st.distance_km+' km':'No BOM station nearby',
  warning_area:area,skill_station:null,kind:'town',coverage:coverageOf(area)};
}

const ageMin=(iso,nowMs)=>{const t=Date.parse(iso??'');return Number.isFinite(t)?Math.round((nowMs-t)/60000):null;};
const aestNow=ms=>new Date(ms+36e6).toISOString().slice(0,16);
const settle=async(p)=>{try{return await p;}catch(e){return {status:'unavailable',error:String(e?.message||e).slice(0,200)};}};

/**
 * Keeps a section within maxBytes by halving its longest long arrays (hours, frames, warnings, records), and
 * says what was shortened, so a response never silently drops data. Short lists (12 items or fewer, such as
 * the four models, day parts or storm lines) are never cut. The full data stays available through
 * get_app_section.
 */
const KEEP=12;
export function bound(value,maxBytes){
 const out=structuredClone(value);
 const cut=[];
 const size=()=>new TextEncoder().encode(JSON.stringify(out)).length;
 for(let guard=0;guard<200&&size()>maxBytes;guard++){
  let best=null;
  (function walk(v,path){
   if(Array.isArray(v)){if(v.length>KEEP&&(!best||v.length>best.arr.length))best={arr:v,path};v.forEach((x,i)=>walk(x,path+'['+i+']'));}
   else if(v&&typeof v==='object')for(const [k,x] of Object.entries(v))walk(x,path?path+'.'+k:k);
  })(out,'');
  if(!best)break;
  const keep=Math.max(KEEP,Math.floor(best.arr.length/2));
  cut.push({path:best.path,kept:keep,of:best.arr.length});
  best.arr.length=keep;
 }
 const over=size()>maxBytes;
 return cut.length||over?{...out,_truncated:{max_bytes:maxBytes,arrays:cut,...(over?{still_over:true}:{}),note:'Long lists shortened to fit; use get_app_section for this section in full.'}}:out;
}

// One load of every source the app uses, shared by the sections so a snapshot fetches each source once.
async function load(area,env,{need=SECTIONS,technical=false}={}){
 const place=appPlace(area);
 const want=s=>need.includes(s);
 const nowMs=Date.now();
 const glanceP=(want('now')||want('hourly')||want('models'))?settle(forecastGlance({area})):null;
 const severeP=(want('now')||want('severe')||want('models'))?settle(severeAssessment({area})):null;
 const warnP=(want('now')||want('warnings'))?settle(warningRelevance(place.warning_area)):null;
 const [obs,bom,glance,outlook,severe,warnings,radar]=await Promise.all([
  want('now')&&place.station?settle(currentObservations(place.station,0,{maxAlternatives:1})):null,
  want('now')?settle(bomForecast({area})):null,
  glanceP,
  want('now')?settle(dailyOutlook({area,days:7,db:env?.WEATHER_DB})):null,
  severeP,warnP,
  want('radar')?settle(radarFrames()):null]);
 return {place,nowMs,obs,bom,glance,outlook,severe,warnings,radar};
}

// The Now screen's storm section and BOM line for a day, built as GlanceCards.DayCard builds them.
function nowPresentation(d,key){
 const g=d.glance||{},day=g[key]||{},storms=day.storms||{};
 const sev=severeDayFor(d.severe,day.date_aest);
 const sevPeriod=sev?periodNow(sev.periodLabel,sev.periodFrom,sev.periodTo,aestNow(d.nowMs)):null;
 const points=(d.severe?.geography||[]).map(p=>p.name).filter(Boolean);
 const wk=warningKind(d.warnings);
 const label=d.place.label;
 const warningLine=key==='today'&&d.warnings?warningStatusLine(wk.kind,label,checkedAest(Date.parse(d.warnings.checked_utc)||d.nowMs),false):null;
 const section=stormSection({bom:storms.bom??null,models:storms.models??null,organisedLevel:sev?.organised??null,period:sevPeriod,activeWarnings:0,
  bomLines:storms.bom_lines||[],modelsStatus:storms.models_check?.status??null,where:sev?.where||[],severeInsufficient:sev?.insufficient===true,
  warningStatus:warningLine,developmentLevel:sev?.development??null,place:g.bom_town??null,scales:scalesLine(g.bom_town??null,g.bom_district??null,points)});
 return {date_aest:day.date_aest??null,title:day.title??null,bom_issued:issuedLine(g.bom_town??null,g.bom_issued_local??null,d.nowMs),
  headline:day.headline??null,explanation:day.explanation??null,thunderstorms:section,warnings_banner:wk.kind,
  experimental_period_shown:sevPeriod,note:'Text as the Android Now screen builds it (presentation.js mirrors GlanceText/SevereText; shared test vectors). The detail lines sit behind "Model and experimental detail" on the phone.'};
}

const compactPart=p=>({label:p.label,from_aest:p.from_aest,to_aest:p.to_aest,summary:p.summary,rain:p.rain??null,storms:p.storms??null,
 storm_check:p.storm_check?{status:p.storm_check.status,instability_models:p.storm_check.instability_models,trigger_models:p.storm_check.trigger_models,models_without_cape:p.storm_check.models_without_cape}:null,
 pop_max:p.pop_max??null,pop_basis:p.pop_basis??null,models:p.models??[]});

function sectionNow(d){
 const g=d.glance||{},o=d.obs;
 const st=d.place.station?stationFor(d.place.station):null;
 return {
  observations:o?{status:o.status,station:o.station_label||d.place.station_label,station_id:d.place.station||null,
   position:st?{latitude:st.latitude??null,longitude:st.longitude??null}:null,observed_utc:o.observed_utc??null,
   observation_age_minutes:o.observation_age_minutes??ageMin(o.observed_utc,d.nowMs),latest:o.latest??null,error:o.error??o.reason??null,
   ...(o.field_fallbacks?{field_fallbacks:o.field_fallbacks,
     rain_display:o.field_fallbacks.rain_since_9am_mm?.display??null}:{}),
   note:'A nearby BOM station, not the user\'s exact location; missing readings are reported, never zero.'}:{status:'no_station',note:'No BOM station is configured for this place.'},
  bom:d.bom?{status:d.bom.status,town:d.bom.town??null,district:d.bom.district??null,issued_local:d.bom.issued_local??null,district_issued_local:d.bom.district_issued_local??null,
   district_status:d.bom.district_status??null,days:(d.bom.days||[]).slice(0,3).map(x=>({date_aest:x.date_aest,precis:x.precis,min_c:x.min_c??null,max_c:x.max_c??null,
   chance_of_rain_percent:x.chance_of_rain_percent??null,rain_range:x.rain_range??null,storm_sources:x.storm_sources??null,district_text:x.district_text??null}))}:null,
  glance:{status:g.status??'unavailable',checked_utc:g.checked_utc??null,models:g.models??[],models_expected:g.models_expected??null,errors:g.errors??[],
   today:g.today?{title:g.today.title,headline:g.today.headline,explanation:g.today.explanation,bom:g.today.bom??null,storms:g.today.storms??null,agreement:g.today.agreement??null,parts:(g.today.parts||[]).map(compactPart)}:null,
   tomorrow:g.tomorrow?{title:g.tomorrow.title,headline:g.tomorrow.headline,explanation:g.tomorrow.explanation,bom:g.tomorrow.bom??null,storms:g.tomorrow.storms??null,agreement:g.tomorrow.agreement??null,parts:(g.tomorrow.parts||[]).map(compactPart)}:null,
   next_hours:g.next_hours?{summary:g.next_hours.summary,rows:(g.next_hours.rows||[]).slice(0,12)}:null,notes:g.notes??[]},
  outlook:d.outlook?{status:d.outlook.status,days:(d.outlook.days||[]).slice(0,7),note:'Seven-day outlook from ECMWF, GFS and ICON side by side (three models).',
   ...(d.outlook.last_good?{last_good:d.outlook.last_good}:{})}:null,
  presentation:{today:nowPresentation(d,'today'),tomorrow:nowPresentation(d,'tomorrow')}
 };
}

function sectionHourly(d,hours=48){
 const g=d.glance||{};
 return {status:g.status??'unavailable',checked_utc:g.checked_utc??null,hours:(g.hourly||[]).slice(0,hours),
  note:'Each row: model median and range across the models present in that hour; "models" counts them. pop is the mean of the models\' hourly ensemble chance (more than 0.1 mm), not BOM\'s chance of rain.'};
}

function sectionSevere(d,{technical=false}={}){
 const s=d.severe||{};
 const simple={status:s.status??'unavailable',experimental:s.experimental??true,checked_utc:s.checked_utc??null,window_aest:s.window_aest??null,simple:s.simple??null,
  daily:(s.daily||[]).map(x=>({date_aest:x.date_aest,status:x.status,levels:x.levels,labels:x.labels,main_period:x.main_period??null,where:x.where??[]})),
  timing:s.timing?{most_important_period:s.timing.most_important_period,blocks:s.timing.blocks}:null,confidence:s.confidence??null,
  official_warnings:s.official_warnings??null,regional_verification:s.regional_verification??null,coverage:s.coverage??null,disclaimer:s.disclaimer??null};
 if(!technical)return simple;
 return {...simple,assessments:s.assessments??null,models:s.models??[],evidence:s.evidence??[],geography:s.geography??[],observations:s.observations??null,
  radar:s.radar??null,bom_forecast:s.bom_forecast??null,baseline:s.baseline??null,unavailable:s.unavailable??[],thresholds:s.thresholds??null,
  level_scale:s.level_scale??null,method_notes:s.method_notes??[],horizons:s.horizons??null};
}

function sectionWarnings(d){
 const w=d.warnings||{};
 const wk=warningKind(w);
 return {status:w.status??'unavailable',feed_ok:w.feed_ok??null,checked_utc:w.checked_utc??null,area:d.place.warning_area,
  classification:wk.kind,local:wk.local.slice(0,10),possible_regional:wk.regional.slice(0,10),
  warnings:(w.warnings||[]).slice(0,25),errors:w.errors??w.source_errors??[],
  status_line:warningStatusLine(wk.kind,d.place.label,checkedAest(Date.parse(w.checked_utc)||d.nowMs),false),
  note:'Official warnings take precedence. A general chance of thunderstorms is not a warning; no warning found is not an all-clear; a feed that could not be checked is unknown.'};
}

function sectionRadar(d){
 const r=d.radar||{};
 const frames=r.frames||r.past||[];
 return {status:r.status??'unavailable',newest_frame_utc:r.newest_frame_utc??null,newest_frame_age_minutes:r.newest_frame_age_minutes??ageMin(r.newest_frame_utc,d.nowMs),
  frames:frames.slice(-12),frame_count:frames.length,errors:r.errors??[],map_url:'https://seq-radar-warnings-mcp.dennisp5.workers.dev/map',
  note:'RainViewer past radar frames only. Not a predicted storm track and not analysed for storm motion.'};
}

/** Per-model values from the same At a Glance fetch, with run and fallback details. Never blended. */
export async function modelComparison({area='toowoomba',hours=12}={}){
 const place=appPlace(area);
 if(!place)return {status:'invalid_area'};
 const [g,sev]=await Promise.all([settle(forecastGlance({area})),settle(severeAssessment({area}))]);
 const gm=glanceModels(area);   // the series behind that glance (memo), or null if it was not retained
 const nowAest=g.now_aest||aestNow(Date.now());
 const rows=[];
 if(gm){
  for(const m of gm.models){
   const t=m.series.time;const i0=t.findIndex(x=>x>=nowAest);
   if(i0<0)continue;
   for(let i=i0;i<Math.min(t.length,i0+hours);i++){
    const v=k=>m.series[k]?.[i]??null;
    rows.push({model:m.label,time_aest:t[i],temperature_c:v('temperature_2m'),rain_mm:v('precipitation'),pop_percent:v('precipitation_probability'),cape_jkg:v('cape'),
     humidity_percent:v('relative_humidity_2m'),dew_point_c:v('dew_point_2m'),cloud_percent:v('cloud_cover'),wind_kmh:v('wind_speed_10m'),wind_dir_deg:v('wind_direction_10m'),gust_kmh:v('wind_gusts_10m')});
   }
  }
 }
 const runs=(sev.models||[]).map(m=>({model:m.model,label:m.label,status:m.status,source_kind:m.source_kind,run_init_utc:m.run?.run_init_utc??null,run_age_hours:m.run?.age_hours??null,stale:m.run?.stale??null,fetched_utc:m.fetched_utc??null}));
 return {status:g.status??'unavailable',area,place:place.label,checked_utc:g.checked_utc??null,
  models:(g.models||[]).map(m=>({...m,label:m.label})),expected:Object.values(GLANCE_MODELS),errors:g.errors??[],
  per_model_hours:rows,per_model_hours_note:gm?'Values as each model supplied them, for the next '+hours+' hours from '+nowAest+' AEST; null = not supplied (never filled with zero or another model).':'Per-model hours not retained for this glance; call again.',
  per_part:[...(g.today?.parts||[]),...(g.tomorrow?.parts||[])].map(p=>({label:p.label,from_aest:p.from_aest,storm_check:p.storm_check?.per_model??null,models:p.models??[]})),
  agreement:{today:g.today?.agreement??null,tomorrow:g.tomorrow?.agreement??null},
  run_times:{source:'Severe assessment model metadata (same four models; At a Glance itself does not request run times)',models:runs},
  note:'Medians in At a Glance are labelled as medians; this view shows each model on its own.'};
}

// Public accuracy fields only (the same JSON /api/accuracy serves): no database rows beyond the report, no keys.
const accuracySummary=a=>a&&{status:a.status,scope:a.scope??null,checked_utc:a.checked_utc??null,window_days:a.window_days??null,at_a_glance:a.at_a_glance??null,severe:a.severe??null,
 severe_v2:a.severe_v2??null,models_v2:a.models_v2??null,models:a.models??null,evidence_quality:a.evidence_quality??null,diagnostics:a.diagnostics??null,proposals:a.proposals??null,cases:a.cases??null,method:a.method??null};

async function sectionAccuracy(place,env){
 const curated=place.kind==='curated';
 const [acc,sv,skill,engine]=await Promise.all([
  settle(accuracyReport(env,{area:'toowoomba',days:90,readOnly:true})),
  curated?settle(severeVerification(env,{area:place.id,days:90})):null,
  place.skill_station?settle(persistentSkillHistory(env,{station:place.skill_station,days:60})):null,
  ['toowoomba','mooloolah'].includes(place.id)?settle(skillReport(env,{area:place.id})):null]);
 return {accuracy:accuracySummary(acc),severe_verification:sv,skill_history:skill,
  independent_engine:engine?{note:'Public view of /api/engine/skill: coverage and results only where the evidence rules are met (30 matched days before any ranking). Raw engine records stay private.',report:engine}:null,
  note:'Verification is recorded for Toowoomba; the Accuracy screen shows the same report for every place.'};
}

/** get_app_status: versions, sources and freshness, cheaply. */
export async function appStatus({area='toowoomba',health}={}){
 const place=appPlace(area);
 if(!place)return {status:'invalid_area',valid:'curated ids or q:<town id>'};
 const h=health?await settle(health()):null;
 return {status:'ok',service_version:null,android:androidInfo(),place,sections:SECTIONS,
  sources:h?.checks??null,checked_utc:new Date().toISOString(),
  tools:{get_daily_briefing:'Daily Forecast Briefing: short to full technical, independent or with BOM',get_app_snapshot:'every section, bounded',get_app_section:'one section in full',get_app_model_comparison:'each model on its own',get_app_diagnostics:'consistency and freshness checks'},
  access:'Read-only. Same public data the Android app reads; no private engine records, no writes, no credentials.'};
}

export async function appSection({area='toowoomba',section,env,detail='standard',hours=48,health}={}){
 const place=appPlace(area);
 if(!place)return {status:'invalid_area'};
 if(section==='place')return {section,place};
 if(section==='health')return {section,health:health?await settle(health()):null};
 if(section==='accuracy')return {section,place:place.id,...await sectionAccuracy(place,env)};
 if(section==='models'){
  const [cmp,storm]=await Promise.all([modelComparison({area,hours:Math.min(48,hours)}),detail==='technical'?settle(stormDiagnostics({area,model:'all'})):null]);
  return {section,...cmp,storm_diagnostics:storm,storm_diagnostics_note:storm?'The Models screen\'s /api/storm data (CAPE, CIN, lifted index, freezing level, shear per model).':'Add detail=technical for the Models screen\'s per-model storm diagnostics.'};
 }
 const d=await load(area,env,{need:[section]});
 if(section==='now')return {section,place,...sectionNow(d)};
 if(section==='hourly')return {section,place:place.id,...sectionHourly(d,hours)};
 if(section==='severe'){
  const out=sectionSevere(d,{technical:detail==='technical'});
  if(detail==='technical'){const atm=await settle(atmosphereFields({area}));out.atmosphere={status:atm.status,summary:atm.summary??null,checked_utc:atm.checked_utc??null};}
  return {section,place:place.id,...out};
 }
 if(section==='warnings')return {section,place:place.id,...sectionWarnings(d)};
 if(section==='radar')return {section,...sectionRadar(d)};
 return {status:'invalid_section',sections:SECTIONS};
}

/** get_app_snapshot: every section, each bounded, sources loaded once. */
export async function appSnapshot({area='toowoomba',env,sections=['place','now','severe','warnings','radar','health'],sectionBytes=45000,health,version}={}){
 const place=appPlace(area);
 if(!place)return {status:'invalid_area'};
 const d=await load(area,env,{need:sections});
 const out={status:'ok',service_version:version??null,android:androidInfo(),area,place,checked_utc:new Date(d.nowMs).toISOString(),sections:{}};
 for(const s of sections){
  let v;
  if(s==='place')v=place;
  else if(s==='now')v=sectionNow(d);
  else if(s==='hourly')v=sectionHourly(d,12);
  else if(s==='severe')v=sectionSevere(d);
  else if(s==='warnings')v=sectionWarnings(d);
  else if(s==='radar')v=sectionRadar(d);
  else if(s==='health')v=health?await settle(health()):null;
  else if(s==='models')v=await modelComparison({area,hours:6});
  else if(s==='accuracy')v=await sectionAccuracy(place,env);
  else continue;
  out.sections[s]=bound(v,sectionBytes);
 }
 out.freshness=freshness(d);
 out.errors=collectErrors(d);
 out.upstream=upstreamSummary(d,out.errors);
 out.bytes=new TextEncoder().encode(JSON.stringify(out)).length;
 return out;
}

function freshness(d){
 const n=d.nowMs;
 return {observation_age_minutes:d.obs?.observation_age_minutes??null,bom_town_issued_local:d.bom?.issued_local??d.glance?.bom_issued_local??null,
  bom_district_issued_local:d.bom?.district_issued_local??d.glance?.bom_district_issued_local??null,
  glance_retrieved_minutes_ago:ageMin(d.glance?.checked_utc,n),severe_checked_minutes_ago:ageMin(d.severe?.checked_utc,n),
  warnings_checked_minutes_ago:ageMin(d.warnings?.checked_utc,n),
  radar_newest_frame_age_minutes:d.radar?(d.radar.newest_frame_age_minutes??ageMin(d.radar.newest_frame_utc,n)):null,
  radar_checked:!!d.radar};
}
// Statuses that mean a source answered. The warning feeds report "feed_retrieved" when both feeds were read
// (a success, not an error) and "partial_feed_failure" when one failed (kept visible, as partial).
const SUCCESS=Object.freeze({warnings:['feed_retrieved','ok'],radar:['ok']});
const PARTIAL=Object.freeze({warnings:['partial_feed_failure']});
export function collectErrors(d){
 const e=[];
 for(const [k,v] of Object.entries({observations:d.obs,bom:d.bom,glance:d.glance,outlook:d.outlook,severe:d.severe,warnings:d.warnings,radar:d.radar})){
  if(!v)continue;
  const ok=SUCCESS[k]||['ok'],partial=PARTIAL[k]||['partial'];
  if(v.status&&partial.includes(v.status))e.push({source:k,status:v.status,level:'partial',detail:v.error??v.reason??null});
  else if(v.status&&!ok.includes(v.status))e.push({source:k,status:v.status,level:'error',detail:v.error??v.reason??null,kind:failureKind(v.error??v.reason??v.status)});
  for(const x of (v.errors||[]).slice(0,5)){const t=typeof x==='string'?x:(x?.error||JSON.stringify(x));e.push({source:k,detail:String(t).slice(0,200),kind:failureKind(t)});}
 }
 return e;
}
// Upstream failures by kind (timeouts, HTTP 429, skipped after a recent timeout, ...), from the errors above
// and from model fallback reasons. Counts only; never changes what the app shows.
export function upstreamSummary(d,errors){
 const byKind={},bySource={};
 const note=(source,kind)=>{if(!kind)return;byKind[kind]=(byKind[kind]||0)+1;(bySource[source]??=new Set()).add(kind);};
 for(const x of errors)note(x.source,x.kind);
 for(const m of d.glance?.models||[])if(m.fallback_reason)note('glance:'+m.label,m.fallback_reason);
 for(const m of d.severe?.models||[])if(m.source_kind==='ensemble_control_fallback'||m.status==='unavailable')note('severe:'+(m.model||m.label),failureKind(m.reason)||'unavailable');
 return {by_kind:byKind,by_source:Object.fromEntries(Object.entries(bySource).map(([k,v])=>[k,[...v]]))};
}

/**
 * get_app_diagnostics: checks between the data and what the app would show, and source freshness. Findings
 * are observations for a reviewer, not forecasts; "warn" means worth a look, "info" is context.
 */
export async function appDiagnostics({area='toowoomba',env}={}){
 const place=appPlace(area);
 if(!place)return {status:'invalid_area'};
 // Radar is included: it is reused from the last minute when available (one cached request otherwise).
 const d=await load(area,env,{need:['now','severe','warnings','radar']});
 const f=[];const add=(level,id,text,data=null)=>f.push({level,id,text,...(data?{data}:{})});
 const g=d.glance||{};
 // Models
 if(g.models_expected&&(g.models||[]).length<g.models_expected)add('warn','glance_models_missing','At a Glance has '+(g.models||[]).length+' of '+g.models_expected+' models.',{models:(g.models||[]).map(m=>m.label),errors:g.errors});
 for(const m of g.models||[])if(m.source_kind!=='deterministic')add('info','glance_fallback',m.label+' is its ensemble median ('+(m.ensemble_model||'ensemble')+'), not the deterministic run'+(m.fallback_reason?' (deterministic: '+m.fallback_reason.replace(/_/g,' ')+')':'')+'.',m.fallback_detail?{detail:m.fallback_detail}:null);
 // Freshness
 const obsAge=d.obs?.observation_age_minutes;
 if(obsAge!==null&&obsAge!==undefined&&obsAge>90)add('warn','observation_stale','Latest station reading is '+obsAge+' minutes old.');
 if(d.obs&&d.obs.status!=='ok')add('warn','observation_unavailable','Station observations: '+d.obs.status+'.');
 const issuedAge=ageMin(d.bom?.issued_local,d.nowMs);
 if(issuedAge!==null&&issuedAge>18*60)add('warn','bom_old','BOM town forecast issued '+Math.round(issuedAge/60)+' h ago.');
 if(d.bom?.district_status&&d.bom.district_status!=='ok')add('warn','bom_district_unavailable','BOM district forecast could not be read: '+(d.bom.district_reason||'unknown')+'.');
 const glAge=ageMin(g.checked_utc,d.nowMs);
 if(glAge!==null&&glAge>20)add('info','glance_cached','At a Glance was retrieved '+glAge+' minutes ago (10-minute in-memory copy, 15-minute edge cache).');
 // Thunderstorm consistency
 for(const key of ['today','tomorrow']){
  const day=g[key];if(!day)continue;
  const st=day.storms||{};
  const text=JSON.stringify(day);
  if(/No storm ingredients/.test(text))add('warn','overstatement_'+key,key+': contains "No storm ingredients".');
  const districtMentions=(st.bom_lines||[]).some(l=>/district forecast.*“.*(thunder|storm)/i.test(l));
  if(st.bom_status==='none'&&districtMentions)add('warn','bom_status_mismatch_'+key,key+': BOM status is "none" but a district line mentions storms.');
  const sev=severeDayFor(d.severe,day.date_aest);
  const routine=st.models_check?.status;
  if(sev&&routine&&['limited','instability_only'].includes(routine)&&(sev.organised??0)>=1)
   add('info','routine_vs_experimental_'+key,key+': routine model check is "'+routine+'" while the experimental class is '+sev.organised+'. The app explains the difference ("Why these differ").');
  if(routine==='insufficient_data')add('warn','storm_data_missing_'+key,key+': no model supplied CAPE; storm potential cannot be assessed.');
  for(const p of day.parts||[])if(p.pop_max!==null&&p.pop_max!==undefined&&!p.pop_basis)add('warn','pop_unlabelled_'+key,key+' '+p.label+': chance of rain without its basis.');
 }
 // Warnings
 const wk=warningKind(d.warnings);
 if(wk.kind==='feed_down')add('warn','warnings_unknown','Warning feeds could not be checked: status unknown, not an all-clear.');
 if(wk.kind==='local')add('warn','warning_local','A BOM warning includes '+place.label+'.',{titles:wk.local.map(w=>w.title)});
 if(wk.kind==='regional')add('info','warning_regional','A possible regional BOM warning; its area is not confirmed for '+place.label+'.');
 // Severe
 if(d.severe&&d.severe.status!=='ok')add('warn','severe_status','Experimental assessment status: '+d.severe.status+'.');
 for(const m of d.severe?.models||[])if(m.run?.stale)add('warn','severe_model_stale',m.label+' run is stale ('+m.run.age_hours+' h).');
 for(const m of d.severe?.models||[]){
  if(m.status==='unavailable')add('warn','severe_model_unavailable',(m.label||m.model)+' unavailable in the experimental assessment ('+(failureKind(m.reason)||'unknown').replace(/_/g,' ')+').',{reason:m.reason||null});
  else if(m.source_kind==='ensemble_control_fallback')add('info','severe_model_fallback',(m.label||m.model)+' (deterministic: '+(failureKind(m.reason)||'unavailable').replace(/_/g,' ')+').',{reason:m.reason||null});
 }
 return {status:'ok',area,place:place.label,checked_utc:new Date(d.nowMs).toISOString(),findings:f,
  counts:{warn:f.filter(x=>x.level==='warn').length,info:f.filter(x=>x.level==='info').length},
  freshness:freshness(d),errors:collectErrors(d),upstream:upstreamSummary(d,collectErrors(d)),
  note:'Findings compare the data with the app\'s own rules and wording. They are for review, not forecasts or warnings.'};
}
