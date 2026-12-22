// Mooloolah Valley rain-gauge study (owner request 22 Dec 2026). A four-week prospective operational study of
// the four nearest flood-warning rain gauges, run by the Bureau of Meteorology with Sunshine Coast Council:
// Landsborough (4.3 km S), Eudlo (4.5 km N), Bald Knob (4.6 km W, on the range) and Ewen Maddock Dam (5.3 km E).
// It records availability, reporting delay, period consistency and completeness. It changes nothing the app shows.
//
// Rules:
//  - Each gauge's figures are stored separately, exactly as published; a blank cell is stored as null, never zero.
//    Nothing is combined, adjusted or substituted.
//  - Prospective only: a period is stored only if it STARTED at or after the study start, recorded on the first
//    run. The 7-day columns BOM shows are not back-filled.
//  - Separate from DWIE research. These tables (gauge_study_*) are not read by the engine, candidates,
//    verification or any DWIE code, and no outcome table is read here.
//  - Free source with a light load: two public BOM pages, at most once per half hour, and only in half-hours where
//    the warning log is the only other job. Source attribution is stored with every fetch.
//  - Stops by itself after GAUGE_STUDY_DAYS.
import { USER_AGENT } from './resilience.js';

export const GAUGE_STUDY_DAYS=28;
export const GAUGES=Object.freeze([
  {key:'landsborough',name:'Landsborough (Mooloolah River)',km:4.3,dir:'S'},
  {key:'eudlo',name:'Eudlo',km:4.5,dir:'N'},
  {key:'bald_knob',name:'Bald Knob',km:4.6,dir:'W'},
  {key:'ewen_maddock',name:'Ewen Maddock Dam HW',km:5.3,dir:'E'}
]);
export const GAUGE_SOURCES=Object.freeze({
  hourly:'https://reg.bom.gov.au/fwo/IDQ60337.html',   // 1-hour totals, last 8 hours
  daily:'https://reg.bom.gov.au/fwo/IDQ60361.html'     // 24 hours to 9 am, last 7 days, and since 9 am
});
export const GAUGE_ATTRIBUTION='Rainfall data: Bureau of Meteorology flood warning network (operated with Sunshine Coast Council), © Commonwealth of Australia. Unchecked data from automatic equipment.';
const SQL=[
  'CREATE TABLE IF NOT EXISTS gauge_study_meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS gauge_study_fetch (fetched_utc TEXT NOT NULL, product TEXT NOT NULL, http_status INTEGER, issued_utc TEXT, gauges_found INTEGER, error TEXT, source TEXT NOT NULL, PRIMARY KEY(fetched_utc,product))',
  // One row per gauge and period. first_* is when the value was first seen (reporting delay); latest_* tracks
  // later revisions; changes counts how many times the published value changed.
  'CREATE TABLE IF NOT EXISTS gauge_study_obs (gauge_key TEXT NOT NULL, kind TEXT NOT NULL, period_start_utc TEXT NOT NULL, period_end_utc TEXT NOT NULL, first_seen_utc TEXT NOT NULL, first_issued_utc TEXT, first_mm REAL, latest_seen_utc TEXT NOT NULL, latest_issued_utc TEXT, latest_mm REAL, changes INTEGER NOT NULL DEFAULT 0, product TEXT NOT NULL, PRIMARY KEY(gauge_key,kind,period_end_utc))'
];
const MONTHS={Jan:0,Feb:1,Mar:2,Apr:3,May:4,Jun:5,Jul:6,Aug:7,Sep:8,Oct:9,Nov:10,Dec:11,January:0,February:1,March:2,April:3,June:5,July:6,August:7,September:8,October:9,November:10,December:11};
const AEST=10*3600e3;
const text=c=>String(c).replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
const cellsOf=row=>[...row.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map(m=>text(m[1]));
// A published cell: a number, or null for blank or anything else. Never zero for a blank.
export const cellMm=c=>/^\d+(\.\d+)?$/.test(String(c).trim())?Number(c):null;
const aestMs=(y,mo,d,h=0,mi=0)=>Date.UTC(y,mo,d,h,mi)-AEST;
const iso=ms=>new Date(ms).toISOString().replace('.000Z','Z');

/** "Issued at 11:38 AM AEST Tuesday 22 December 2026" -> UTC ms, or null. Pure. */
export function issuedMs(html){
  const m=/Issued at\s+(\d{1,2}):(\d\d)\s*(AM|PM)\s+AEST\s+\w+\s+(\d{1,2})\s+(\w+)\s+(\d{4})/i.exec(String(html));
  if(!m||MONTHS[m[5]]===undefined)return null;
  const h=(Number(m[1])%12)+(m[3].toUpperCase()==='PM'?12:0);
  return aestMs(Number(m[6]),MONTHS[m[5]],Number(m[4]),h,Number(m[2]));
}
/** The four study gauges' rows as published: name -> cells after the name. First match for each name. Pure. */
export function gaugeRows(html){
  const out={};
  for(const r of String(html).matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)){
    const cs=cellsOf(r[1]);
    const g=cs.length>1&&GAUGES.find(x=>x.name===cs[0]);
    if(g&&!out[g.key])out[g.key]=cs.slice(1);
  }
  return out;
}
/** Hourly table -> [{gauge_key, kind:'hour', start, end, mm}]. Hour labels ("4AM") are AEST hours ending, the last
 *  being at or before the issue time; earlier labels that are later in the clock belong to the previous day. Pure. */
export function parseHourly(html){
  const issued=issuedMs(html);if(issued===null)return {issued:null,periods:[]};
  const head=[...String(html).matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map(r=>cellsOf(r[1])).find(cs=>cs.length>=4&&cs.every(c=>/^\d{1,2}(AM|PM)$/i.test(c)));
  if(!head)return {issued,periods:[]};
  const loc=new Date(issued+AEST);
  let dayMs=Date.UTC(loc.getUTCFullYear(),loc.getUTCMonth(),loc.getUTCDate())-AEST,prevHour=null;
  const hours=head.map(l=>{const m=/^(\d{1,2})(AM|PM)$/i.exec(l);return (Number(m[1])%12)+(m[2].toUpperCase()==='PM'?12:0);});
  // Work back from the last column: it ends at or before the issue time.
  const ends=new Array(hours.length);
  for(let i=hours.length-1;i>=0;i--){
    if(prevHour!==null&&hours[i]>=prevHour)dayMs-=86400e3;          // crossed midnight going backwards
    let end=dayMs+hours[i]*3600e3;
    if(i===hours.length-1&&end>issued+5*60e3){dayMs-=86400e3;end-=86400e3;}
    ends[i]=end;prevHour=hours[i];
  }
  const rows=gaugeRows(html),periods=[];
  for(const g of GAUGES){const cs=rows[g.key];if(!cs)continue;
    hours.forEach((_,i)=>periods.push({gauge_key:g.key,kind:'hour',start:ends[i]-3600e3,end:ends[i],mm:cellMm(cs[i]??'')}));}
  return {issued,periods,found:Object.keys(rows).length};
}
/** Daily table -> 24 h to 9 am periods (one per day column) and the running since-9 am total at the issue time. Pure. */
export function parseDaily(html){
  const issued=issuedMs(html);if(issued===null)return {issued:null,periods:[]};
  const all=[...String(html).matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map(r=>cellsOf(r[1]));
  const head=all.find(cs=>cs.length>=5&&cs.every(c=>/^\d{1,2}$/.test(c)));
  if(!head)return {issued,periods:[]};
  const loc=new Date(issued+AEST),y=loc.getUTCFullYear(),mo=loc.getUTCMonth();
  // Day numbers run up to today; a number larger than today's belongs to the previous month.
  const nine=head.map(d=>{const n=Number(d);const m=n>loc.getUTCDate()?mo-1:mo;return aestMs(y,m,n,9);});
  const todayNine=aestMs(y,mo,loc.getUTCDate(),9);
  const rows=gaugeRows(html),periods=[];
  for(const g of GAUGES){const cs=rows[g.key];if(!cs)continue;
    nine.forEach((end,i)=>periods.push({gauge_key:g.key,kind:'day_to_9am',start:end-86400e3,end,mm:cellMm(cs[i]??'')}));
    // The column after the day columns is "Since 9am <today>"; before 9 am it still belongs to yesterday's 9 am.
    const sinceStart=issued>=todayNine?todayNine:todayNine-86400e3;
    periods.push({gauge_key:g.key,kind:'since_9am',start:sinceStart,end:issued,mm:cellMm(cs[nine.length]??'')});
  }
  return {issued,periods,found:Object.keys(rows).length};
}
/** Prospective filter: only periods that started at or after the study start, and not in the future. Pure. */
export const prospective=(periods,startMs,issued)=>periods.filter(p=>p.start>=startMs&&p.end<=issued+5*60e3);

async function fetchPage(url){
  const r=await fetch(url,{headers:{'User-Agent':USER_AGENT,'Accept':'text/html'},signal:AbortSignal.timeout(15000)});
  return {status:r.status,html:r.ok?await r.text():''};
}
/** One study run: both pages, stored per gauge and period. Returns a short status for the scheduled log. */
export async function recordGaugeStudy(env,nowMs=Date.now(),{fetcher=fetchPage}={}){
  const db=env?.WEATHER_DB;if(!db)return {status:'no_database'};
  for(const s of SQL)await db.prepare(s).run();
  await db.prepare('INSERT OR IGNORE INTO gauge_study_meta(k,v) VALUES(?,?)').bind('start_utc',iso(nowMs)).run();
  const start=Date.parse((await db.prepare('SELECT v FROM gauge_study_meta WHERE k=?').bind('start_utc').first())?.v);
  if(!(nowMs<start+GAUGE_STUDY_DAYS*86400e3))return {status:'study_ended',start_utc:iso(start)};
  const fetched=iso(nowMs),out={status:'ok',stored:0};
  for(const [product,url] of Object.entries(GAUGE_SOURCES)){
    let page,parsed={issued:null,periods:[],found:0},error=null;
    try{page=await fetcher(url);parsed=page.status===200?(product==='hourly'?parseHourly(page.html):parseDaily(page.html)):parsed;
      if(page.status!==200)error='HTTP '+page.status;else if(parsed.issued===null)error='issue time not found';}
    catch(e){error=String(e?.message||e).slice(0,120);}
    const stmts=[db.prepare('INSERT OR IGNORE INTO gauge_study_fetch(fetched_utc,product,http_status,issued_utc,gauges_found,error,source) VALUES(?,?,?,?,?,?,?)')
      .bind(fetched,product,page?.status??null,parsed.issued===null?null:iso(parsed.issued),parsed.found||0,error,url)];
    if(parsed.issued!==null)for(const p of prospective(parsed.periods,start,parsed.issued)){
      const issued=iso(parsed.issued);
      stmts.push(db.prepare(`INSERT INTO gauge_study_obs(gauge_key,kind,period_start_utc,period_end_utc,first_seen_utc,first_issued_utc,first_mm,latest_seen_utc,latest_issued_utc,latest_mm,changes,product)
        VALUES(?,?,?,?,?,?,?,?,?,?,0,?)
        ON CONFLICT(gauge_key,kind,period_end_utc) DO UPDATE SET
          changes=changes+(CASE WHEN latest_mm IS excluded.latest_mm THEN 0 ELSE 1 END),
          latest_seen_utc=excluded.latest_seen_utc,latest_issued_utc=excluded.latest_issued_utc,latest_mm=excluded.latest_mm`)
        .bind(p.gauge_key,p.kind,iso(p.start),iso(p.end),fetched,issued,p.mm,fetched,issued,p.mm,product));
    }
    await db.batch(stmts);
    out.stored+=stmts.length-1;out[product]=error||('issued '+(parsed.issued===null?'?':iso(parsed.issued))+', gauges '+parsed.found);
    if(error)out.status='partial';
  }
  return out;
}
