import { deepProfile } from './deep-profile.js';
import { CANDIDATE_SLOTS, candidateMode, runCandidate } from './candidate/job.js';
import { AFTERNOON_SLOTS, AVAILABILITY_SLOTS, afternoonMode, afternoonRefresh, logAvailability } from './afternoon.js';
import { runEngine, engineReport, engineMode, ENGINE_SLOTS, issueSlot } from './engine.js';
import { captureBaseline, matchedRecords, BASELINE_AREAS } from './baseline.js';
import { scoreEngine } from './engine-score.js';
import { skillReport, verifiedDay, issueAsStored } from './engine-skill.js';
import { engineAuthorised, restrictedResponse, RESTRICTED_PATHS } from './engine-access.js';
import { resolveLocation, placeList } from './places.js';
import { env as workerEnv, waitUntil } from 'cloudflare:workers';
import { setUpstreamRecorder } from './resilience.js';
import { recordUsage, usageReport } from './usage.js';
// Every Open-Meteo attempt is counted (after the response, never delaying it); a failed count is ignored.
setUpstreamRecorder(a=>{try{if(workerEnv?.WEATHER_DB)waitUntil(recordUsage(workerEnv.WEATHER_DB,a).catch(()=>{}));}catch{}});
import { modelApiHealth } from './resilience.js';
// SEQ Weather Intelligence 0.4: read-only forecasts, radar, observations, warnings and verification.
// Uses openly accessible feeds only. No user secrets, payments or background paid APIs.
import { McpServer } from '@modelcontextprotocol/server';
import { createMcpHandler } from 'agents/mcp/server';
import { z } from 'zod';
import { radarFrames,radarTile,queenslandWarnings } from './feeds.js';
import { radarMapHtml } from './map.js';
import { basemapConfig, MAP_PAGE_HEADERS } from './basemap.js';
import { dashboardHtml } from './dashboard.js';
import { stationObservations,regionalObservations, currentObservations } from './observations.js';
import { stormDiagnostics } from './diagnostics.js';
import { verifyModelRun } from './verification.js';
import { verificationSummary } from './verification-summary.js';
import { scheduledDailyArchive,persistentSkillHistory,persistentReliabilityHistory } from './history.js';
import { warningRelevance } from './localwarnings.js';
import { dailyOutlook } from './outlook.js';
import { recordGaugeStudy } from './gauges.js';
import { bomForecast } from './bomforecast.js';
import { severeAssessment,SAMPLING } from './severe.js';
import { severeVerification,logWarnings,recordSevere,verifyOutcomes,RECOVERY_SLOTS } from './severe-history.js';
import { captureObservations, captureForecastPoints, computeVerification, migrate } from './archive.js';
import { accuracyReport, accuracyDay, accuracyCase } from './accuracy.js';
import { accuracyHtml } from './accuracy-page.js';
import { aestDate } from './severe-core.js';
import { forecastGlance } from './glance.js';
import { atmosphereFields } from './atmosphere.js';
import { stormMap, refreshStormMap } from './stormmap.js';
import { stormMapHtml } from './stormmap-page.js';
import { appStatus, appSnapshot, appSection, modelComparison, appDiagnostics, SECTIONS, APP_PLACES } from './appview.js';
import { briefingFor, FORMATS as BRIEFING_FORMATS, PERIODS as BRIEFING_PERIODS } from './briefing.js';
import { technicalData } from './technical-briefing.js';
// Daily Forecast Briefing (route and connector): the app's own sources through their reuse windows.
async function dailyBriefing(area,opts,env){
 const place=APP_PLACES[area];
 if(!place)return {status:'invalid_area',areas:Object.keys(APP_PLACES)};
 return briefingFor(opts,{place,glance:()=>forecastGlance({area}),severe:()=>severeAssessment({area}),
  warnings:()=>warningRelevance(place.warning_area),outlook:()=>dailyOutlook({area,days:7,db:env?.WEATHER_DB}),bom:()=>bomForecast({area}),
  technical:({warnings,outlook,period})=>technicalData({area,place,env,warnings,outlook,period})});
}

const VERSION='0.20.3';
// Towns shown on the storm-environment map: every severe sampling point, once.
const STORM_MAP_CRON='5-55/10 * * * *';
const MAP_TOWNS=(()=>{const seen=new Map();for(const cfg of Object.values(SAMPLING))for(const p of cfg.points)if(!seen.has(p.id))seen.set(p.id,{id:p.id,name:p.name,latitude:p.latitude,longitude:p.longitude});return [...seen.values()];})();
const MAP_BASE='https://seq-radar-warnings-mcp.dennisp5.workers.dev';
const AREAS=['toowoomba','brisbane','sunshine','kingaroy','seq'];
const STATIONS=['toowoomba','wellcamp','oakey','warwick','brisbane','sunshine','kingaroy','dalby','gatton'];
const FORECAST_AREAS=['toowoomba','brisbane','mooloolah','kingaroy','warwick'];
// Curated area ids, or q:<town id> for any Queensland BOM forecast town (see /api/places).
const AREA_ARG=z.string().regex(/^([a-z]+|q:[a-z0-9-]+)$/).describe('Curated area (toowoomba, brisbane, mooloolah, kingaroy, warwick) or q:<town id> for any Queensland BOM forecast town, e.g. q:roma');
const MODELS=['ecmwf_ifs025','ncep_gfs_seamless','dwd_icon_global'];
const asText=(v)=>({content:[{type:'text',text:JSON.stringify(v)}]});
const json=v=>new Response(JSON.stringify(v),{headers:{
 'content-type':'application/json; charset=utf-8','cache-control':'no-store',
 'x-content-type-options':'nosniff','access-control-allow-origin':'*'
}});
const isGet=req=>req.method==='GET';
async function deepHealth(){
 const out=await Promise.allSettled([
  radarFrames(),queenslandWarnings(),stationObservations('toowoomba',0),modelApiHealth(),
  // lightweight Open-Meteo check belongs to the diagnostics endpoint; do not fetch 3 models here
 ]);
 const fields=['radar','warnings','toowoomba_observations','open_meteo_api'];
 const checks={};out.forEach((x,i)=>{
  const v=x.status==='fulfilled'?x.value:{status:'error',error:String(x.reason)};
  checks[fields[i]]={status:v.status,updated_utc:v.newest_frame_utc||v.observed_utc||v.checked_utc||null,
   age_minutes:v.newest_frame_age_minutes??v.observation_age_minutes??null,
   source_errors:v.errors||[],source_attempts:v.source_attempts??null,source_latency_ms:v.source_latency_ms??null,entries:v.total_items??null};
 });
 return {service:'SEQ Weather Intelligence',version:VERSION,checked_utc:new Date().toISOString(),
  history_storage:workerEnv?.WEATHER_DB?'configured':'not_configured',checks,
  note:'These checks do not verify every forecast model. Unknown/unavailable is never an official all-clear.'};
}
function createServer(){
 const mcp=new McpServer({name:'SEQ Radar and Warnings',version:VERSION});
 mcp.registerTool('get_radar_frames',{
  description:'Fetch RainViewer observed radar frames, frame UTC times and freshness. Past frames only; not forecast.',inputSchema:{}
 },async()=>asText(await radarFrames()));
 mcp.registerTool('get_radar_tile',{
  description:'Get one coordinate-centred past RainViewer radar image URL when fresh (zoom max 7); not a full storm map or future track.',
  inputSchema:{latitude:z.number().min(-90).max(90),longitude:z.number().min(-180).max(180),zoom:z.number().int().min(0).max(7).optional()}
 },async({latitude,longitude,zoom})=>asText(await radarTile(latitude,longitude,zoom??6)));
 mcp.registerTool('get_radar_map',{
  description:'Link to interactive RainViewer historical radar map for southeast Queensland with BOM/QLD warning feed entries and station observations. Supplementary, not an official alert map.',
  inputSchema:{area:z.enum(AREAS).optional()}
 },async({area})=>{
  const result=await radarFrames();
  return asText({status:result.status,map_url:MAP_BASE+'/map?place='+(area||'seq'),
   newest_frame_utc:result.newest_frame_utc||null,frame_age_minutes:result.newest_frame_age_minutes??null,
   note:'Past radar only; read official BOM warnings separately.'});
 });
 mcp.registerTool('get_queensland_warnings',{
  description:'Retrieve Queensland CAP-AU and BOM RSS official warning-feed entries, source errors and lifecycle indicators. Feed entries are not proof of currently active local warnings.',
  inputSchema:{}
 },async()=>asText(await queenslandWarnings()));
 mcp.registerTool('get_area_warning_screen',{
  description:'Screen warning headlines/area text against Toowoomba, Brisbane, Sunshine Coast or Kingaroy keywords, but RETAIN unmatched warnings and never claim exact geographic warning coverage.',
  inputSchema:{area:z.union([z.enum(['toowoomba','warwick','brisbane','sunshine','kingaroy']),AREA_ARG]).optional()}
 },async({area})=>asText(await warningRelevance(area||'toowoomba')));
 mcp.registerTool('get_bom_station_observations',{
  description:'Get real recent BOM station readings from nine SEQ/Darling Downs locations, including temperatures, dewpoint, gusts and rainfall since 9am. Include timestamp, station age and errors; not modelled weather.',
  inputSchema:{station:z.enum(STATIONS).optional(),history_rows:z.number().int().min(0).max(80).optional()}
 },async({station,history_rows})=>asText(await stationObservations(station||'toowoomba',history_rows??12)));
 mcp.registerTool('get_regional_bom_observations',{
  description:'Compare latest BOM readings across the Darling Downs, South Burnett, Sunshine Coast and Brisbane, with explicit stale or unavailable station status.',
  inputSchema:{}
 },async()=>asText(await regionalObservations()));
 mcp.registerTool('get_storm_diagnostics',{
  description:'Analyse forecast CAPE, CIN, lifted index, freezing level, environmental gusts, precipitation and pressure-layer vector wind shear for 1–3 free ECMWF/GFS/ICON models. No storm warning/probability.',
  inputSchema:{area:AREA_ARG.optional(),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),model:z.enum(['all',...MODELS]).optional()}
 },async(args)=>asText(await stormDiagnostics(args)));
 mcp.registerTool('verify_recent_model_run',{
  description:'Use Open-Meteo archived Single Runs and BOM 72h station readings to score historical temperature and wind gust errors; rainfall verified only when the full model 9am-to-hour accumulation aligns with a BOM measurement; otherwise unavailable.',
  inputSchema:{station:z.enum(STATIONS).optional(),model:z.enum(MODELS).optional(),run_utc:z.string(),target_day_aest:z.string()}
 },async(args)=>asText(await verifyModelRun(args)));
 mcp.registerTool('compare_recent_model_accuracy',{
  description:'Compare ECMWF, GFS and ICON archived forecast-run error against actual BOM station observations for yesterday or the day before. Ranks models only when at least eight identical hours can be compared.',
  inputSchema:{station:z.enum(STATIONS).optional(),day:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()}
 },async(args)=>asText(await verificationSummary(args)));
 mcp.registerTool('open_weather_dashboard',{
  description:'Get the link to the mobile-friendly SEQ weather dashboard showing model graphs, observed station readings, Queensland warning feeds and manual forecast skill reports.',
  inputSchema:{}
 },async()=>asText({status:'available',url:MAP_BASE+'/dashboard',version:VERSION,
   note:'Read-only dashboard. Accuracy reports saved locally in the browser only. Not an official warning system.'}));
 mcp.registerTool('get_long_term_model_skill',{
  description:'Read optional Cloudflare D1 persistent forecast verification history. Reports matched sample counts and 7+ common-day thresholds; if free database not configured, clearly returns not_configured.',
  inputSchema:{station:z.enum(['toowoomba','brisbane','kingaroy','sunshine','warwick']).optional(),days:z.number().int().min(7).max(180).optional()}
 },async(args)=>asText(await persistentSkillHistory(workerEnv,args)));
 mcp.registerTool('get_long_term_source_reliability',{
  description:'Read optional D1 daily provider availability snapshots with correct sampled-success denominators; not continuous availability. Returns not_configured if database not linked.',
  inputSchema:{days:z.number().int().min(7).max(180).optional()}
 },async(args)=>asText(await persistentReliabilityHistory(workerEnv,args)));
 mcp.registerTool('get_bom_forecast',{
  description:'Official BOM town forecast for Toowoomba, Brisbane, Nambour (for Mooloolah Valley), Kingaroy or Warwick: each day\'s précis, chance of rain, rain range, min/max and BOM district wording. Retrieved automatically from BOM\'s public product.',
  inputSchema:{area:AREA_ARG.optional()}
 },async(args)=>asText(await bomForecast(args)));
 mcp.registerTool('get_daily_outlook',{
  description:'Seven-day daily outlook from ECMWF, GFS and ICON side by side: max/min temperature, rain total and peak gust per model. Model guidance only, not an official forecast or a chance of rain.',
  inputSchema:{area:AREA_ARG.optional(),days:z.number().int().min(2).max(7).optional()}
 },async(args)=>asText(await dailyOutlook(args)));
 mcp.registerTool('get_forecast_at_a_glance',{
  description:'Plain-English forecast for the next few hours, tonight and tomorrow (morning, afternoon, evening, overnight) from ECMWF, GFS, ICON and UKMO hourly values with the official BOM town forecast. Says where models agree or differ. Guidance, not an official forecast or a probability.',
  inputSchema:{area:AREA_ARG.optional()}
 },async({area})=>asText(await forecastGlance({area:area||'toowoomba'})));
 mcp.registerTool('get_forecast_accuracy',{
  description:'Forecast verification for Toowoomba from the pre-event archive: severe-weather contingency scores (POD, FAR, CSI, bias) by lead time with observed hazards and BOM warnings kept separate, timing errors, ECMWF/GFS/ICON temperature, gust and 9 am rainfall-day errors on identical samples, observation coverage and quality, recurring-error diagnostics and case studies. Scores read "insufficient evidence" until enough cases exist.',
  inputSchema:{days:z.number().int().min(7).max(365).optional()}
 },async({days})=>asText(await accuracyReport(workerEnv,{days:days||90})));
 mcp.registerTool('get_storm_environment_map',{
  description:'EXPERIMENTAL thunderstorm-environment outlook map data for south-east Queensland and the Darling Downs: classes (Limited evidence → Strongly supportive environment) for development, organised severe, hail, wind and heavy rain on a 0.5° grid for each 6-hour block and day over 48 h, from ECMWF, GFS and ICON combined at the same grid point and valid hour, with model run times and agreement. Not a probability or a warning; BOM warnings take precedence. Interactive map at /storm-map.',
  inputSchema:{}
 },async()=>asText(await stormMap(workerEnv,{towns:MAP_TOWNS})));
 mcp.registerTool('get_atmospheric_fields',{
  description:'Extra model fields for the next 48 h from ECMWF, GFS and ICON via Open-Meteo: wet-bulb temperature, total column water vapour (precipitable water), ICON convective cloud base and top, ECMWF precipitation type, freezing level and the convective share of precipitation, with units, run times and which model supplies each field. Descriptive values only; not a risk level.',
  inputSchema:{area:AREA_ARG.optional()}
 },async({area})=>asText(await atmosphereFields({area:area||'toowoomba'})));
 mcp.registerTool('get_severe_weather_assessment',{
  description:'EXPERIMENTAL severe-thunderstorm environment assessment for the next 48 h: development, organised severe, large hail, damaging wind and heavy rain classes (Limited evidence → Strongly supportive environment, or Insufficient information) from ECMWF/GFS/ICON at several sampled points around the area, with valid-time aligned evidence, value types, field coverage, model run times, BOM observations and BOM warnings. Not a probability or a warning; BOM warnings take precedence.',
  inputSchema:{area:AREA_ARG.optional()}
 },async({area})=>asText(await severeAssessment({area:area||'toowoomba'})));
 mcp.registerTool('get_severe_weather_verification',{
  description:'Verification of the experimental severe-storm assessment against BOM warnings and station observations, compared with the existing app rule and the BOM forecast on the same days. Reports hits, misses, false alarms, POD/FAR/CSI and sample sufficiency; no success rate is claimed without enough cases.',
  inputSchema:{area:z.enum(['toowoomba']).optional(),days:z.number().int().min(7).max(365).optional()}
 },async(args)=>asText(await severeVerification(workerEnv,{area:args.area||'toowoomba',days:args.days||90})));
 // Read-only view of the Android app (appview.js): the same functions and data the app's routes use, with the
 // phone's own wording reproduced by presentation.js. No writes, no credentials, no private engine records.
 const RO={readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:true};
 const APP_AREA=AREA_ARG.optional().describe('Place as the app selects it: toowoomba (default), brisbane, mooloolah, kingaroy, warwick, or q:<town id> such as q:roma');
 mcp.registerTool('get_app_status',{
  title:'App status',
  description:'SEQ Weather Intelligence app: backend and Android versions, the selected place as the app sets it up (station, warning area, coverage), source health with timestamps, and the read-only tools available. Start here.',
  inputSchema:{area:APP_AREA},annotations:RO
 },async({area})=>asText({...await appStatus({area:area||'toowoomba',health:deepHealth}),service_version:VERSION}));
 mcp.registerTool('get_app_snapshot',{
  title:'App snapshot',
  description:'Everything the app shows for a place in one bounded response: Now screen (station observations with age, official BOM town and district forecast with issue times, At a Glance today/tomorrow/next 12 hours from ECMWF, GFS, ICON and UKMO, 7-day outlook, and the exact thunderstorm wording the phone builds), experimental severe assessment (simple view), official warnings with their classification, radar frame metadata, source health, freshness and errors. Optional sections: hourly, models, accuracy. Long arrays are shortened and marked; use get_app_section for any section in full.',
  inputSchema:{area:APP_AREA,sections:z.array(z.enum(SECTIONS)).min(1).max(SECTIONS.length).optional().describe('Default: place, now, severe, warnings, radar, health')},annotations:RO
 },async({area,sections})=>asText(await appSnapshot({area:area||'toowoomba',env:workerEnv,sections:sections||undefined,health:deepHealth,version:VERSION})));
 mcp.registerTool('get_app_section',{
  title:'App section',
  description:'One app section in full. now: Now screen data and wording. hourly: 48 h of model median rows. severe: experimental assessment (detail=technical adds per-model contributions, evidence at each sampled town, ingredients, thresholds, missing fields and the atmosphere fields). models: each model on its own (detail=technical adds the Models screen storm diagnostics). warnings, radar, accuracy (verification, skill history, public engine skill view with the 30-matched-day rule), health, place.',
  inputSchema:{area:APP_AREA,section:z.enum(SECTIONS),detail:z.enum(['standard','technical']).optional(),hours:z.number().int().min(1).max(48).optional()},annotations:RO
 },async({area,section,detail,hours})=>asText(await appSection({area:area||'toowoomba',section,env:workerEnv,detail:detail||'standard',hours:hours||48,health:deepHealth})));
 mcp.registerTool('get_app_model_comparison',{
  title:'App model comparison',
  description:'At a Glance models side by side, never blended: each of ECMWF, GFS, ICON and UKMO hour by hour (temperature, rain, ensemble chance of rain, CAPE, humidity, dew point, cloud, wind, gusts) as supplied, per-part values per model, deterministic or ensemble-fallback source, missing models and errors, model agreement lines, and model run times with age and staleness.',
  inputSchema:{area:APP_AREA,hours:z.number().int().min(1).max(48).optional()},annotations:RO
 },async({area,hours})=>asText(await modelComparison({area:area||'toowoomba',hours:hours||12})));
 mcp.registerTool('get_app_diagnostics',{
  title:'App diagnostics',
  description:'Consistency and freshness checks for review: missing or fallback models, stale observations, old BOM issues, unreadable district forecast, wording that overstates (for example "No storm ingredients"), BOM status against its own lines, routine versus experimental storm assessments, unlabelled probabilities, warning feed state, and stale model runs. Findings, not forecasts.',
  inputSchema:{area:APP_AREA},annotations:RO
 },async({area})=>asText(await appDiagnostics({area:area||'toowoomba',env:workerEnv})));
 mcp.registerTool('get_daily_briefing',{
  title:'Daily forecast briefing',
  description:'The Daily Forecast Briefing exactly as the app generates it (read-only; nothing is posted). Formats: short, detailed, bulletin, comparison, technical (full meteorological briefing: observations and 3-hour trends, regional stations, each of ECMWF, GFS, ICON and UKMO hourly, CAPE, CIN, lifted index, freezing level, precipitable water, shear, lapse rate, vertical velocity, run and retrieval times, fallbacks, disagreements, missing fields, freshness, local verification, radar metadata and warnings) and technical_comparison (the same beside BOM). mode independent uses model guidance only (no BOM input); mode bom adds BOM\'s forecast. Periods: today (rest of today), tomorrow (full day), next48 (rolling 48 hours), week (seven days; hourly data and diagnostics cover the first 48 hours, then the daily outlook). Private engine predictions and shadow diagnostics are never included.',
  inputSchema:{area:z.enum(Object.keys(APP_PLACES)).optional(),format:z.enum(BRIEFING_FORMATS).optional(),period:z.enum(BRIEFING_PERIODS).optional(),
   mode:z.enum(['independent','bom']).optional(),hashtags:z.boolean().optional(),
   detail:z.enum(['compact','full']).optional().describe('Technical formats: compact = every 3 hours (default); full = every hour with every field (wind direction, cloud, both shears, vertical velocity, ...)')},annotations:RO
 },async({area,format,period,mode,hashtags,detail})=>asText(await dailyBriefing(area||'toowoomba',{format:format||'technical',period:period||'today',mode:mode||'independent',hashtags:hashtags??false,emoji:false,brand:'none',detail:detail||'compact'},workerEnv)));
 mcp.registerTool('get_weather_system_health',{
  description:'Check radar, Queensland warning sources and real Toowoomba BOM station availability with source timestamps and explicit failures; not an all-clear.',
  inputSchema:{}
 },async()=>asText(await deepHealth()));
 return mcp;
}
const handler=createMcpHandler(createServer,{route:'/mcp'});
export default {
 async fetch(request,env,ctx){
  const url=new URL(request.url),path=url.pathname;
  if(isGet(request)&&(path==='/'||path==='/health'))return json({
    service:'SEQ Radar and Warnings MCP',status:'online',version:VERSION,mcp_path:'/mcp',
    history_storage:env?.WEATHER_DB?'configured':'not_configured',
    radar_map:'/map',dashboard:'/dashboard',storm_map:'/storm-map',accuracy:'/accuracy',data_endpoints:['/api/usage','/api/accuracy','/api/accuracy/day','/api/accuracy/case','/api/place','/api/places','/api/engine','/api/engine/matched','/api/engine/skill','/api/engine/day','/api/engine/issue','/api/glance','/api/briefing','/api/atmosphere','/api/storm-map','/api/severe','/api/severe-verification','/api/bom-forecast','/api/outlook','/api/radar','/api/warnings','/api/observations','/api/storm','/api/verification-summary','/api/system-health','/api/skill-history','/api/reliability-history'],
    disclaimer:'Online server health does not guarantee upstream weather feeds.'
  });
  if(isGet(request)&&path==='/dashboard')return new Response(dashboardHtml(),{
    headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store',
      'x-content-type-options':'nosniff','referrer-policy':'no-referrer'}
  });
  if(isGet(request)&&path==='/accuracy')return new Response(accuracyHtml(),{
   headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store',
     'x-content-type-options':'nosniff','referrer-policy':'no-referrer'}
  });
  // Map pages send their origin as the Referer: the OSMF tile policy requires it (see basemap.js). Other pages keep
  // no-referrer, and outbound links on every page carry rel="noreferrer".
  if(isGet(request)&&path==='/storm-map')return new Response(stormMapHtml(basemapConfig(env)),{headers:{...MAP_PAGE_HEADERS}});
  if(isGet(request)&&path==='/map')return new Response(radarMapHtml(basemapConfig(env)),{headers:{...MAP_PAGE_HEADERS}});
  // One visitor can't run the free upstream sources out of their limits for everyone else.
  if((path.startsWith('/api/')||path==='/mcp')&&env?.LIMITER){
    const who=request.headers.get('cf-connecting-ip')||'unknown';
    const {success}=await env.LIMITER.limit({key:who});
    if(!success)return new Response(JSON.stringify({status:'rate_limited',
      note:'Too many requests from this address. Wait a minute. This is not a weather all-clear.'}),
      {status:429,headers:{'content-type':'application/json; charset=utf-8','retry-after':'60','cache-control':'no-store'}});
  }
  if(isGet(request)&&path==='/api/radar')return json(await radarFrames());
  if(isGet(request)&&path==='/api/bom-forecast')
    return json(await bomForecast({area:url.searchParams.get('area')||'toowoomba'}));
  if(isGet(request)&&path==='/api/outlook')
    return json(await dailyOutlook({area:url.searchParams.get('area')||'toowoomba',days:url.searchParams.get('days')||7,db:env?.WEATHER_DB,save:true}));
  if(isGet(request)&&path==='/api/warnings'){
    const area=url.searchParams.get('area');
    return json(area?await warningRelevance(area):await queenslandWarnings());
  }
  if(isGet(request)&&path==='/api/observations'){
    const station=url.searchParams.get('station')||'toowoomba';
    // Current conditions: a stale or empty station falls back to its preferred alternative (observations.js), named in
    // the response. fallback=0 returns the station's own reading unchanged (station pickers, diagnostics).
    return json(station==='all'?await regionalObservations():url.searchParams.get('fallback')==='0'?await stationObservations(station,0):await currentObservations(station,0));
  }
  // Raw experimental engine forecasts and per-day records: private (engine-access.js). Checked before any work.
  if(isGet(request)&&RESTRICTED_PATHS.includes(path)&&!(await engineAuthorised(request,env)))return restrictedResponse();
  if(isGet(request)&&path==='/api/engine/matched')
    return json(await matchedRecords(env,{area:url.searchParams.get('area')||'toowoomba',day:url.searchParams.get('day')}));
  if(isGet(request)&&path==='/api/engine/skill'){
    // Public: coverage and results that meet the evidence rules. Authorised callers also get the internal
    // provisional diagnostics; their responses are never cached. Public reports are kept at the edge for an hour.
    const q=Object.fromEntries(['area','from','to','days','lead','variable','model','min_coverage'].map(k=>[k,url.searchParams.get(k)]));
    if(await engineAuthorised(request,env))return json(await skillReport(env,q,Date.now(),{authorised:true}));
    const key=new Request(url.origin+'/__engine_skill_cache'+url.search+'&h='+Math.floor(Date.now()/3600000));
    const cache=globalThis.caches?.default;
    const hit=cache?await cache.match(key).catch(()=>null):null;
    if(hit)return new Response(hit.body,{headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','access-control-allow-origin':'*','x-engine-skill-cache':'hit'}});
    const res=json(await skillReport(env,q));
    if(cache)ctx.waitUntil(cache.put(key,new Response(res.clone().body,{headers:{'content-type':'application/json; charset=utf-8','cache-control':'max-age=3600'}})).catch(()=>{}));
    return res;
  }
  if(isGet(request)&&path==='/api/engine/day')
    return json(await verifiedDay(env,{area:url.searchParams.get('area')||'toowoomba',day:url.searchParams.get('day')}));
  if(isGet(request)&&path==='/api/engine/issue')
    return json(await issueAsStored(env,{run_id:url.searchParams.get('run_id')}));
  if(isGet(request)&&path==='/api/engine')
    return json(await engineReport(env,{area:url.searchParams.get('area')||'toowoomba',limit:url.searchParams.get('limit')||1}));
  if(isGet(request)&&path==='/api/place'){
    // Approximate device location → place id. Not logged or stored; rounded to 0.1° before use.
    return json(resolveLocation(url.searchParams.get('lat'),url.searchParams.get('lon')));
  }
  if(isGet(request)&&path==='/api/places')return json(placeList());
  if(isGet(request)&&path==='/api/storm'){
    const area=url.searchParams.get('area')||'toowoomba';
    return json(await stormDiagnostics({area,date:url.searchParams.get('date'),model:url.searchParams.get('model')||'all'}));
  }
  // Stage 3D (for review): Daily Forecast Briefing and social-media text. Curated places only.
  if(isGet(request)&&path==='/api/usage'){
    const days=Math.max(1,Math.min(30,Number(url.searchParams.get('days'))||7));
    await migrate(env.WEATHER_DB);return json(await usageReport(env.WEATHER_DB,{days}));
  }
  if(isGet(request)&&path==='/api/briefing'){
    const sp=url.searchParams,area=sp.get('area')||'toowoomba',place=APP_PLACES[area];
    if(!place)return json({status:'invalid_area',areas:Object.keys(APP_PLACES)});
    const opts={period:sp.get('period')||'today',mode:sp.get('mode')||'independent',format:sp.get('format')||'short',
     emoji:sp.get('emoji')==='1',hashtags:sp.get('hashtags')!=='0',brand:sp.get('brand')||'seq',detail:sp.get('detail')==='full'?'full':'compact'};
    return json(await dailyBriefing(area,opts,env));
  }
  if(isGet(request)&&path==='/api/glance')
    return json(await forecastGlance({area:url.searchParams.get('area')||'toowoomba'}));
  if(isGet(request)&&path==='/api/accuracy')
    return json(await accuracyReport(env,{area:url.searchParams.get('area')||'toowoomba',days:url.searchParams.get('days')||90}));
  if(isGet(request)&&path==='/api/accuracy/day')
    return json(await accuracyDay(env,{date:url.searchParams.get('date'),area:url.searchParams.get('area')||'toowoomba'}));
  if(isGet(request)&&path==='/api/accuracy/case')
    return json(await accuracyCase(env,{id:url.searchParams.get('id')||'2026-11-16-toowoomba'}));
  if(isGet(request)&&path==='/api/storm-map')
    return json(await stormMap(env,{towns:MAP_TOWNS}));
  if(isGet(request)&&path==='/api/atmosphere')
    return json(await atmosphereFields({area:url.searchParams.get('area')||'toowoomba',refresh:url.searchParams.get('refresh')==='1'}));
  // Optional, user-initiated deep profile (contract deep-profile-1). OFF unless DEEP_PROFILE is "on"; never called by the
  // app's normal refreshes or any scheduled job. See deep-profile.js for its cache and daily budget.
  if(isGet(request)&&path==='/api/deep-profile')
    return json(await deepProfile(env,{area:url.searchParams.get('area')||'toowoomba',models:url.searchParams.get('models')}));
  if(isGet(request)&&path==='/api/severe')
    return json(await severeAssessment({area:url.searchParams.get('area')||'toowoomba'}));
  if(isGet(request)&&path==='/api/severe-verification')
    return json(await severeVerification(env,{area:url.searchParams.get('area')||'toowoomba',days:Number(url.searchParams.get('days')||90)}));
  if(isGet(request)&&path==='/api/verification-summary')
    return json(await verificationSummary({
      station:url.searchParams.get('station')||'toowoomba',
      day:url.searchParams.get('day')
    }));
  if(isGet(request)&&path==='/api/skill-history')
    return json(await persistentSkillHistory(env,{station:url.searchParams.get('station')||'toowoomba',days:Number(url.searchParams.get('days')||60)}));
  if(isGet(request)&&path==='/api/reliability-history')
    return json(await persistentReliabilityHistory(env,{days:Number(url.searchParams.get('days')||30)}));
  if(isGet(request)&&path==='/api/system-health')return json(await deepHealth());
  if(path==='/mcp')return handler(request,env,ctx);
  return new Response('Not found',{status:404});
 },
 async scheduled(controller,env,ctx){
   if(!env.WEATHER_DB)return;
   // Separate 10-minute trigger for the storm-environment map, so its work never shares an invocation
   // with the warning log.
   if(controller.cron===STORM_MAP_CRON){
     ctx.waitUntil(refreshStormMap(env,{towns:MAP_TOWNS}).then(r=>console.log('seq_storm_map',JSON.stringify(r))).catch(e=>console.log('seq_storm_map_error',String(e?.message||e).slice(0,160))));
     return;
   }
   // One half-hourly trigger. Each run logs BOM thunderstorm warnings; set times add the daily jobs,
   // spread out so no single run exceeds the free plan's subrequest limit.
   const t=new Date(controller.scheduledTime||Date.now()),slot=t.getUTCHours()*2+Math.floor(t.getUTCMinutes()/30);
   const warnings=logWarnings(env);
   const jobs=[['warnings',warnings]];
   if(slot===1){ // 00:30 UTC = 10:30 AEST
     jobs.push(['daily_archive',scheduledDailyArchive(env)]);
     jobs.push(['severe_outcomes',verifyOutcomes(env,aestDate(Date.now()-86400000))]);
   }
   if(slot===2){jobs.push(['severe_d1',recordSevere(env,'d1')]);jobs.push(['points_d1',captureForecastPoints(env,'d1')]);}  // 01:00 UTC = 11:00 AEST, for tomorrow
   if(slot===39){jobs.push(['severe_d0',recordSevere(env,'d0')]);jobs.push(['points_d0',captureForecastPoints(env,'d0')]);} // 19:30 UTC = 05:30 AEST, for today
   // Stage 3B: one later chance for an issue slot that stored nothing (own invocation, so its own request
   // budget). A database read only when the first attempt worked; the real issue time is recorded.
   for(const [lead,s] of Object.entries(RECOVERY_SLOTS))if(slot===s){
     jobs.push(['severe_'+lead+'_recovery',recordSevere(env,lead,t.getTime(),{attempt:'recovery',onlyIfMissing:true}).then(r=>({status:r.map(x=>x.status).join(' ')}))]);
     jobs.push(['points_'+lead+'_recovery',captureForecastPoints(env,lead,{nowMs:t.getTime(),onlyIfMissing:true})]);
   }
   // Phase 7: station history (BOM keeps about 72 h) twice a day, then yesterday's verification after its
   // 9 am rainfall day has closed.
   if(slot===3)jobs.push(['verification',captureObservations(env).then(o=>computeVerification(env).then(v=>({status:v.status+' (point v2: '+(v.point_v2||'n/a')+')',day:v.day,obs:o.map(x=>x.station+':'+x.status).join(' ')})))]); // 01:30 UTC = 11:30 AEST
   // Stage 1 independent engine, shadow mode only, in its own slots (06:00 and 18:00 AEST). Off unless
   // ENGINE_MODE=shadow; isolated by allSettled, so a failure cannot affect the jobs above.
   if(ENGINE_SLOTS[slot]!==undefined||env.ENGINE_TEST_ANY_SLOT==='1'){
     // Starts only after the warning log has finished and been stored, so even if this run were stopped
     // for CPU time, the warning log for this half hour is already saved.
     if(engineMode(env).mode==='shadow'){
       const engine=warnings.catch(()=>null).then(()=>runEngine(env,{scheduledMs:t.getTime(),slot}));
       jobs.push(['engine',engine]);
       // Stage 2: the official BOM forecast current at this slot, archived only after the engine has stored
       // its own snapshot, so nothing from BOM can reach the engine's calculation.
       const slotAest=issueSlot(t.getTime(),slot,{anySlot:env.ENGINE_TEST_ANY_SLOT==='1'});
       // Only in the four engine slots (or any slot on staging); never on the other half-hours.
       if(slotAest){
        const areas=ENGINE_SLOTS[slot]&&env.ENGINE_TEST_ANY_SLOT!=='1'?[ENGINE_SLOTS[slot].area]:Object.keys(BASELINE_AREAS);
        jobs.push(['baseline',engine.catch(()=>null).then(()=>Promise.all(areas.map(a=>captureBaseline(env,{area:a,slotAest}))))]);
       }
     }
   }
   // Stage 3 afternoon refresh test (owner-approved 8 Dec 2026): experimental d0_pm/d1_pm in the candidate table
   // only, after warnings, budget-guarded; run availability logged from free metadata. Off unless AFTERNOON_REFRESH=on.
   if(afternoonMode(env)==='on'){
    // Availability is logged first so an early attempt (13:00, 14:00) sees this slot's runs; 14:30 is the final attempt.
    const avail=AVAILABILITY_SLOTS.includes(slot)?logAvailability(env,t.getTime()):Promise.resolve();
    if(AVAILABILITY_SLOTS.includes(slot))jobs.push(['run_availability',avail]);
    if(AFTERNOON_SLOTS.includes(slot))jobs.push(['afternoon_pm',Promise.all([warnings.catch(()=>null),avail.catch(()=>null)]).then(()=>afternoonRefresh(env,t.getTime(),{slot}))]);
   }
   // Stage 2 candidate engine (owner-approved 8 Dec 2026): shadow only, own slots before the production records,
   // off unless CANDIDATE_ENGINE=shadow (not set in wrangler.jsonc). Never read by the app.
   if(CANDIDATE_SLOTS[slot]&&candidateMode(env)==='shadow')jobs.push(['candidate_'+CANDIDATE_SLOTS[slot],warnings.catch(()=>null).then(()=>runCandidate(env,CANDIDATE_SLOTS[slot],t.getTime()))]);
   // Stage 3: verification records for closed days, after the 11:30 observation capture (02:30 UTC = 12:30 AEST).
   // Database work only (no external requests); on staging it also runs on any half hour.
   if(engineMode(env).mode==='shadow'&&(slot===5||env.ENGINE_TEST_ANY_SLOT==='1'))jobs.push(['engine_scoring',scoreEngine(env,{nowMs:t.getTime()})]);
   if(slot===27)jobs.push(['observations',captureObservations(env).then(o=>({status:'stored',stations:o.length}))]); // 13:30 UTC = 23:30 AEST
   // Mooloolah Valley rain-gauge study (owner request 22 Dec 2026): only in half-hours where the warning log is the
   // only other job, so busy runs keep their request budget. Two public BOM pages; stops by itself after 4 weeks.
   if(jobs.length===1)jobs.push(['gauge_study',recordGaugeStudy(env,t.getTime())]);
   ctx.waitUntil(Promise.allSettled(jobs.map(j=>j[1])).then(results=>{
     console.log('seq_weather_scheduled',JSON.stringify(results.map((r,i)=>({job:jobs[i][0],status:r.status,
       value:r.status==='fulfilled'?(Array.isArray(r.value?.results)&&jobs[i][0]==='engine'
        ?r.value.status+' '+r.value.results.map(x=>x.area+':'+x.status+(x.reason?' ('+String(x.reason).slice(0,100)+')':'')).join(' ') // per-area outcome, for diagnosis
        :(r.value?.status||r.value)):String(r.reason?.message||r.reason).slice(0,150)}))));
   }));
 }
};
