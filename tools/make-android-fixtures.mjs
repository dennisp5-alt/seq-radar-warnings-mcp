// Writes Android screenshot fixtures from the backend regression case (Mon 16 Nov 2026, 7:58 am AEST).
// Run: node tools/make-android-fixtures.mjs   (no network; all upstreams mocked)
import { writeFileSync, mkdirSync } from 'node:fs';
import { NOW, BOM, installFetch } from '../test/fixtures-16-17-nov.js';
import { buildGlance } from '../glance.js';
import { severeAssessment } from '../severe.js';
import { classifyWarnings } from '../localwarnings.js';
import { hourlyFor } from '../test/fixtures-16-17-nov.js';
import { readFileSync } from 'node:fs';
import { atmosphereFields } from '../atmosphere.js';

const out='android-app/app/src/test/resources/fixtures';
mkdirSync(out,{recursive:true});
const FIELDS=['temperature_2m','precipitation','wind_speed_10m','wind_direction_10m','wind_gusts_10m','cape','relative_humidity_2m','dew_point_2m','cloud_cover','precipitation_probability'];
const models=[['ecmwf_ifs025','ECMWF',{}],['ncep_gfs_seamless','GFS',{cape:0.8}],['dwd_icon_global','ICON',{cape:1.2}],['ukmo_global_deterministic_10km','UKMO',{cape:1.1}]]
 .map(([model,label,o])=>({model,label,source_kind:'deterministic',fetched_utc:'2026-11-15T21:50:00.000Z',series:hourlyFor(FIELDS,o)}));
const glance=buildGlance({place:{name:'Toowoomba / Darling Downs'},models,bom:BOM,nowMs:NOW});
installFetch({models:{ecmwf_ifs025:{},ncep_gfs_seamless:{cape:0.8},dwd_icon_global:{cape:1.2}}});
const severe=await severeAssessment({area:'toowoomba',nowMs:NOW,useCache:false});
const warnings={status:'feed_retrieved',feed_ok:true,checked_utc:'2026-11-15T21:55:00.000Z',region:'toowoomba',
 warnings:classifyWarnings([
  {title:'15/12:21 EST Minor Flood Warning for the Upper Condamine River',summary:'',areas:[],issued_utc:'2026-11-15T02:21:00.000Z',validity:'current_status_not_verified',source:'rss',polygons:[],url:'https://www.bom.gov.au/qld/warnings/'},
  {title:'15/14:25 EST Heatwave Warning (QLD)',summary:'',areas:[],issued_utc:'2026-11-15T04:25:00.000Z',validity:'current_status_not_verified',source:'rss',polygons:[],url:'https://www.bom.gov.au/qld/warnings/'}],'toowoomba')};
const observations={status:'ok',station:'toowoomba',station_label:'Toowoomba',observed_utc:'2026-11-15T21:30:00.000Z',observation_age_minutes:28,
 latest:{temperature_c:17.4,apparent_temp_c:16.9,dew_point_c:15.4,relative_humidity_percent:88,wind_direction:'WNW',wind_kmh:9,gust_kmh:17,
  rain_since_9am_mm:6.2,pressure_msl_hpa:1011.8,station_name:'Toowoomba'}};
// Extra atmospheric fields from the real Open-Meteo response captured on 16 Nov 2026, at 1 pm AEST.
const REAL=JSON.parse(readFileSync('test/fixtures/atmos/combined-16-nov-2026.json','utf8'));
globalThis.fetch=async u=>{u=new URL(String(u));return new Response(JSON.stringify(u.pathname.endsWith('meta.json')?{last_run_initialisation_time:Date.parse('2026-11-16T00:00:00Z')/1000}:REAL),{status:200});};
const atmosphere=await atmosphereFields({area:'toowoomba',nowMs:Date.parse('2026-11-16T03:00:00Z'),useCache:false});
for(const [n,v] of Object.entries({glance,severe,warnings,observations,atmosphere}))writeFileSync(`${out}/${n}.json`,JSON.stringify(v,null,1));
console.log('wrote',Object.keys({glance,severe,warnings,observations,atmosphere}).join(', '),'to',out);
console.log('today',glance.today.label,'| tomorrow',glance.tomorrow.label,'| next',glance.next_hours.summary.join(' '));
console.log('severe daily',severe.daily.map(d=>d.date_aest+':'+d.levels.organised+':'+(d.main_period?.label||'-')).join(' | '));

// Phase 7: Forecast Accuracy report and the 16 Nov case, produced by the real pipeline on SQLite from the
// saved 16 Nov BOM feeds and the archived 05:30 forecast (same set-up as test/accuracy.test.js).
{
 const { d1 } = await import('../test/d1-sqlite.js');
 const { parseBomRows } = await import('../observations.js');
 const { captureObservations, computeVerification } = await import('../archive.js');
 const { accuracyReport, accuracyCase } = await import('../accuracy.js');
 const CASE = (await import('../cases/2026-11-16-toowoomba.js')).default;
 const db=d1();
 db.raw.exec("CREATE TABLE severe_assessments (area TEXT NOT NULL, valid_day_aest TEXT NOT NULL, lead TEXT NOT NULL, issued_utc TEXT NOT NULL, valid_start_utc TEXT NOT NULL, valid_end_utc TEXT NOT NULL, status TEXT NOT NULL, levels_json TEXT, peak_block_aest TEXT, confidence TEXT, models_json TEXT, evidence_json TEXT, baseline_app INTEGER, baseline_bom INTEGER, missing_json TEXT, PRIMARY KEY(area,valid_day_aest,lead))");
 db.raw.exec("CREATE TABLE severe_events (area TEXT NOT NULL, day_aest TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL, observed_utc TEXT, detail TEXT, logged_utc TEXT NOT NULL, PRIMARY KEY(area,day_aest,kind,ref))");
 db.raw.exec("CREATE TABLE severe_warning_checks (area TEXT NOT NULL, day_aest TEXT NOT NULL, checks INTEGER NOT NULL DEFAULT 0, failures INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(area,day_aest))");
 db.raw.prepare('INSERT INTO severe_assessments VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run('toowoomba','2026-11-16','d0','2026-11-15T19:30:32.278Z','2026-11-15T19:30:32.278Z','2026-11-16T14:00:00.000Z','ok',
  JSON.stringify(CASE.archived_forecast.levels),'2026-11-16T06:00','Moderate',JSON.stringify(Object.entries(CASE.archived_forecast.runs).map(([model,run])=>({model,status:'ok',source_kind:'deterministic',run_init_utc:run}))),'[]',1,1,'[]');
 db.raw.prepare('INSERT INTO severe_events VALUES(?,?,?,?,?,?,?)').run('toowoomba','2026-11-16','bom_severe_thunderstorm_warning','a','2026-11-16T03:10:02.000Z','[town_named] 16/13:10 EST Severe Thunderstorm Warning - Southeast Queensland for parts of Southern Downs, Toowoomba','2026-11-16T03:30:00.000Z');
 db.raw.prepare('INSERT INTO severe_warning_checks VALUES(?,?,?,?)').run('toowoomba','2026-11-16',37,0);
 const bom=s=>JSON.parse(readFileSync(`test/fixtures/cases/bom-2026-11-16-${s}.json`,'utf8')).observations.data;
 const env={WEATHER_DB:db};
 await captureObservations(env,{nowMs:Date.parse('2026-11-16T08:21:00Z'),fetchStation:async s=>({status:'ok',source:'fixture',history:parseBomRows(bom(s),s)})});
 const now=Date.parse('2026-11-17T01:30:00Z');
 await computeVerification(env,{day:'2026-11-16',nowMs:now});
 const accuracy=await accuracyReport(env,{nowMs:now,days:30});
 const accuracyCaseJson=await accuracyCase(env,{id:CASE.id});
 writeFileSync(`${out}/accuracy.json`,JSON.stringify(accuracy,null,1));
 writeFileSync(`${out}/accuracy-case.json`,JSON.stringify(accuracyCaseJson,null,1));
 console.log('accuracy',accuracy.status,'review',accuracy.review.length,'| case',accuracyCaseJson.status);
}
