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
const models=[['ecmwf_ifs025','ECMWF',{}],['ncep_gfs_seamless','GFS',{cape:0.8}],['dwd_icon_global','ICON',{cape:1.2}]]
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
