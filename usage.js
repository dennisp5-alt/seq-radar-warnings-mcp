// Measured upstream use (owner request, 5 Dec 2026). Each Open-Meteo attempt is counted per AEST day and tag with
// its weighted cost (locations × max(1, variables × models / 10) × max(1, days / 14), the free-tier rule) and
// Cloudflare cache status: a HIT reached no upstream and costs nothing. HTTP 429 is counted for rate limiting.
export const USAGE_MIGRATION_SQL=['CREATE TABLE IF NOT EXISTS api_usage (day_aest TEXT NOT NULL, host TEXT NOT NULL, tag TEXT NOT NULL, requests INTEGER NOT NULL DEFAULT 0, cache_hits INTEGER NOT NULL DEFAULT 0, weighted REAL NOT NULL DEFAULT 0, errors INTEGER NOT NULL DEFAULT 0, http_429 INTEGER NOT NULL DEFAULT 0, updated_utc TEXT NOT NULL, PRIMARY KEY(day_aest,host,tag))'];
const OPEN_METEO=/(^|\.)open-meteo\.com$/;
/** Pure: weighted calls for one Open-Meteo URL. */
export function weightOfUrl(url){
 const u=new URL(url),q=u.searchParams;
 const locations=Math.max(1,(q.get('latitude')||'').split(',').filter(Boolean).length);
 const vars=['hourly','daily','current','minutely_15'].reduce((n,k)=>n+(q.get(k)?q.get(k).split(',').filter(Boolean).length:0),0);
 const models=Math.max(1,(q.get('models')||'').split(',').filter(Boolean).length);
 const days=Number(q.get('forecast_days')||q.get('past_days')||7)||7;
 return locations*Math.max(1,vars*models/10)*Math.max(1,days/14);
}
/** Pure: a tag from the URL when the caller gave none (so every request lands in a meaningful group). */
export function tagOfUrl(url){
 const u=new URL(url),q=u.searchParams,h=q.get('hourly')||'';
 if(u.hostname.startsWith('ensemble-api'))return 'ensemble_fallback';
 if(u.pathname.includes('/data/'))return 'model_run_metadata';
 if(u.hostname.startsWith('single-runs')||u.hostname.startsWith('historical'))return 'history';
 if(q.get('daily'))return 'outlook';
 if(/freezing_level_height/.test(h)&&/cape/.test(h))return 'severe';
 if(q.get('timeformat')==='unixtime'&&h==='temperature_2m,wind_gusts_10m,precipitation')return 'points_archive';
 if(/precipitation_probability/.test(h))return 'glance';
 return 'other';
}
/** Pure: the row change for one attempt, or null for a host that is not metered. */
export function usageDelta({url,tag,status,cache_status},nowMs=Date.now()){
 let host;try{host=new URL(url).hostname;}catch{return null;}
 if(!OPEN_METEO.test(host))return null;
 const hit=cache_status==='HIT';
 return {day_aest:new Date(nowMs+36e6).toISOString().slice(0,10),host,tag:tag||tagOfUrl(url),requests:hit?0:1,cache_hits:hit?1:0,
  // Model run metadata (/data/…/meta.json) is a static file, not a forecast API call: counted, not weighted.
  weighted:hit||new URL(url).pathname.includes('/data/')?0:Math.round(weightOfUrl(url)*100)/100,errors:status>=400||status===0?1:0,http_429:status===429?1:0};
}
let ensured=false; // the counter can run before any route has migrated the database in this isolate
export async function recordUsage(db,attempt,nowMs=Date.now()){
 const d=usageDelta(attempt,nowMs);if(!d||!db)return;
 if(!ensured){await db.prepare(USAGE_MIGRATION_SQL[0]).run();ensured=true;}
 await db.prepare('INSERT INTO api_usage(day_aest,host,tag,requests,cache_hits,weighted,errors,http_429,updated_utc) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(day_aest,host,tag) DO UPDATE SET requests=requests+excluded.requests,cache_hits=cache_hits+excluded.cache_hits,weighted=weighted+excluded.weighted,errors=errors+excluded.errors,http_429=http_429+excluded.http_429,updated_utc=excluded.updated_utc')
  .bind(d.day_aest,d.host,d.tag,d.requests,d.cache_hits,d.weighted,d.errors,d.http_429,new Date(nowMs).toISOString()).run();
}
/** Read-only summary: per day and tag, with the free-tier context and the two monitored increments. */
export async function usageReport(db,{days=7}={}){
 if(!db)return {status:'no_database'};
 const since=new Date(Date.now()+36e6-days*86400e3).toISOString().slice(0,10);
 const rows=(await db.prepare('SELECT day_aest,host,tag,requests,cache_hits,weighted,errors,http_429 FROM api_usage WHERE day_aest>=? ORDER BY day_aest DESC,tag').bind(since).all()).results||[];
 const byDay={};for(const r of rows){const d=(byDay[r.day_aest]??={day_aest:r.day_aest,weighted:0,requests:0,cache_hits:0,http_429:0,tags:{}});d.weighted+=r.weighted;d.requests+=r.requests;d.cache_hits+=r.cache_hits;d.http_429+=r.http_429;d.tags[r.tag]={requests:r.requests,cache_hits:r.cache_hits,weighted:Math.round(r.weighted*10)/10,errors:r.errors,http_429:r.http_429};}
 for(const d of Object.values(byDay))d.weighted=Math.round(d.weighted*10)/10;
 return {status:'ok',days:Object.values(byDay),
  monitored:{regional_points:'tag points_regional (estimate 14.4 weighted a day at two archive runs)',moisture_fields:'tag severe: each uncached request now has 36 variables, +1.2 weighted per model request over 34',
   surface_extras:'tag glance: with INVESTIGATION_SURFACE_EXTRAS=1 each uncached combined request is 6.0 weighted (4.0 without) and each single-model fallback 1.5 (1.0); 7-day baseline 21-28 Dec implies +16 to +118 weighted a day'},
  free_tier:'Open-Meteo free tier: 10,000 weighted calls a day, 5,000 an hour, 600 a minute, non-commercial. Counts are this Worker\'s own attempts (a Cloudflare cache HIT costs nothing).',
  note:'Started 5 Dec 2026; days before that have no record.'};
}
