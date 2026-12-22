// Mooloolah Valley rain-gauge study (owner request 22 Dec 2026). Synthetic pages in BOM's table layout; every
// value here is made up for the test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { GAUGES, issuedMs, parseHourly, parseDaily, prospective, cellMm, recordGaugeStudy, GAUGE_STUDY_DAYS } from '../gauges.js';

const row=(name,cells)=>`<tr><td>${name}</td>${cells.map(c=>`<td>${c}</td>`).join('')}</tr>`;
function hourlyPage(issued,labels,rows){
  return `<html><p>Issued at ${issued}</p><table><tr><th>Station Name</th><th colspan="8">Total Rainfall (mm) for the 1 hour period ending</th></tr>
  <tr>${labels.map(l=>`<th>${l}</th>`).join('')}</tr><tr><th>Mary</th></tr>${rows.join('')}</table></html>`;}
function dailyPage(issued,days,rows){
  return `<html><p>Issued at ${issued}</p><table><tr><th>Station Name</th><th>Total Rainfall (mm) 24 hours to 9am - last 7 days</th><th>Since 9am 5 Jan</th></tr>
  <tr>${days.map(d=>`<th>${d}</th>`).join('')}</tr><tr><th>Maroochy</th></tr>${rows.join('')}</table></html>`;}
const H=['4AM','5AM','6AM','7AM','8AM','9AM','10AM','11AM'];
const HOURLY=hourlyPage('11:38 AM AEST Tuesday 5 January 2027',H,[
  row('Bald Knob',['0','0','1','2','0','4','','0']),
  row('Landsborough (Mooloolah River)',['0','0','0','1','0','2','1','0']),
  row('Landsborough',['','','','','','','','']),                       // a different, empty station of the same name
  row('Ewen Maddock Dam HW',['0','0','0','0','0','1','0','0']),
  row('Eudlo',['0','0','2','3','1','5','2','0']),
  row('Nambour',['9','9','9','9','9','9','9','9'])]);
const DAILY=dailyPage('11:38 AM AEST Tuesday 5 January 2027',['30','31','1','2','3','4','5'],[
  row('Bald Knob',['12','0','3','','0','7','1','4']),
  row('Landsborough (Mooloolah River)',['10','0','2','0','0','6','0','2']),
  row('Ewen Maddock Dam HW',['8','0','1','0','0','5','0','1']),
  row('Eudlo',['11','0','4','0','0','9','2','6'])]);

test('issue time and published cells: a blank is null, never zero',()=>{
  assert.equal(new Date(issuedMs(HOURLY)).toISOString(),'2027-01-05T01:38:00.000Z');
  assert.equal(issuedMs('<p>no time</p>'),null);
  assert.equal(cellMm('0'),0); assert.equal(cellMm('12.5'),12.5); assert.equal(cellMm(''),null); assert.equal(cellMm('-'),null);
});

test('hourly table: four gauges only, each hour ending at the labelled AEST hour, blanks kept as null',()=>{
  const {issued,periods,found}=parseHourly(HOURLY);
  assert.equal(found,4); assert.equal(periods.length,32);
  assert.ok(periods.every(p=>GAUGES.some(g=>g.key===p.gauge_key)),'only the four study gauges');
  const lb=periods.filter(p=>p.gauge_key==='landsborough');
  assert.deepEqual(lb.map(p=>p.mm),[0,0,0,1,0,2,1,0],'Landsborough (Mooloolah River), not the empty Landsborough row');
  const last=lb.at(-1); assert.equal(new Date(last.end).toISOString(),'2027-01-05T01:00:00.000Z'); assert.equal(last.end-last.start,3600e3);
  assert.equal(new Date(lb[0].end).toISOString(),'2027-01-04T18:00:00.000Z','4 am AEST');
  const bk=periods.filter(p=>p.gauge_key==='bald_knob'); assert.equal(bk[6].mm,null,'blank stays null'); assert.ok(issued);
});

test('hourly table across midnight: earlier labels belong to the previous day',()=>{
  const page=hourlyPage('1:10 AM AEST Wednesday 6 January 2027',['6PM','7PM','8PM','9PM','10PM','11PM','12AM','1AM'],[row('Eudlo',['1','2','3','4','5','6','7','8'])]);
  const e=parseHourly(page).periods;
  assert.equal(new Date(e.at(-1).end).toISOString(),'2027-01-05T15:00:00.000Z','1 am AEST 6 Jan');
  assert.equal(new Date(e[6].end).toISOString(),'2027-01-05T14:00:00.000Z','midnight');
  assert.equal(new Date(e[0].end).toISOString(),'2027-01-05T08:00:00.000Z','6 pm AEST 5 Jan');
});

test('daily table: 24 h to 9 am per day (across the month end) and since 9 am at the issue time',()=>{
  const {periods,found}=parseDaily(DAILY); assert.equal(found,4);
  const eu=periods.filter(p=>p.gauge_key==='eudlo');
  const days=eu.filter(p=>p.kind==='day_to_9am');
  assert.equal(days.length,7); assert.equal(new Date(days[0].end).toISOString(),'2026-12-29T23:00:00.000Z','9 am AEST 30 Dec');
  assert.equal(new Date(days.at(-1).end).toISOString(),'2027-01-04T23:00:00.000Z','9 am AEST 5 Jan');
  const since=eu.find(p=>p.kind==='since_9am'); assert.equal(since.mm,6);
  assert.equal(new Date(since.start).toISOString(),'2027-01-04T23:00:00.000Z'); assert.equal(new Date(since.end).toISOString(),'2027-01-05T01:38:00.000Z');
  assert.equal(periods.find(p=>p.gauge_key==='bald_knob'&&p.kind==='day_to_9am'&&p.mm===null)!==undefined,true,'blank day kept as null');
});

test('prospective only: nothing that started before the study start, nothing in the future',()=>{
  const {issued,periods}=parseDaily(DAILY);
  const start=Date.parse('2027-01-03T23:00:00Z');                       // 9 am AEST 4 Jan
  const kept=prospective(periods,start,issued);
  assert.ok(kept.every(p=>p.start>=start));
  assert.deepEqual([...new Set(kept.map(p=>p.kind))].sort(),['day_to_9am','since_9am']);
  assert.equal(kept.filter(p=>p.kind==='day_to_9am').length,4,'only the day to 9 am 5 Jan, for each gauge');
  assert.equal(prospective(periods,issued+60e3,issued).length,0,'a study starting later keeps nothing from this page');
});

// A D1 stand-in over SQLite, so the real SQL (including the upsert) runs.
function d1(){const db=new DatabaseSync(':memory:');
  const st=sql=>{const s={args:[],bind(...a){s.args=a;return s;},async run(){db.prepare(sql).run(...s.args);return {};},
    async first(){return db.prepare(sql).get(...s.args)??null;},async all(){return {results:db.prepare(sql).all(...s.args)};},_exec(){db.prepare(sql).run(...s.args);}};return s;};
  return {raw:db,prepare:st,async batch(list){db.exec('BEGIN');try{for(const s of list)s._exec();db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}return [];}};}

test('a run stores each gauge separately, prospectively, with first-seen time, revisions and fetch log',async()=>{
  const db=d1(),env={WEATHER_DB:db};
  const pages={hourly:HOURLY,daily:DAILY};
  const fetcher=async url=>({status:200,html:/IDQ60337/.test(url)?pages.hourly:pages.daily});
  const t0=Date.parse('2027-01-05T00:00:00Z');                         // study starts 10:00 AEST 5 Jan
  const r=await recordGaugeStudy(env,t0+50*60e3,{fetcher});           // first run 10:50 AEST: sets the start then
  assert.equal(r.status,'ok');
  const start=db.raw.prepare("SELECT v FROM gauge_study_meta WHERE k='start_utc'").get().v;
  assert.equal(start,'2027-01-05T00:50:00Z');
  assert.equal(db.raw.prepare('SELECT COUNT(*) n FROM gauge_study_obs').get().n,0,'nothing started after the study start yet');
  // An hour later the 12PM column has appeared (made up); Eudlo's 11AM value is revised.
  pages.hourly=HOURLY.replace('11:38 AM','12:38 PM').replace(/<th>4AM<\/th>/,'').replace('<th>11AM</th>','<th>11AM</th><th>12PM</th>')
    .replace(row('Eudlo',['0','0','2','3','1','5','2','0']),row('Eudlo',['0','2','3','1','5','2','1','3']));
  const t1=t0+160*60e3, t2=t0+190*60e3;
  await recordGaugeStudy(env,t1,{fetcher});
  let rows=db.raw.prepare("SELECT gauge_key,kind,period_end_utc,first_mm,latest_mm,changes,first_seen_utc FROM gauge_study_obs ORDER BY gauge_key").all();
  assert.deepEqual(rows.map(r=>r.gauge_key),['bald_knob','eudlo','ewen_maddock','landsborough'],'one row per gauge, kept separate');
  assert.ok(rows.every(r=>r.kind==='hour'&&r.period_end_utc==='2027-01-05T02:00:00Z'),'only the hour 11 am-12 pm, which started after the study start');
  assert.equal(rows.find(r=>r.gauge_key==='eudlo').first_mm,3);
  pages.hourly=pages.hourly.replace(row('Eudlo',['0','2','3','1','5','2','1','3']),row('Eudlo',['0','2','3','1','5','2','1','4']));
  await recordGaugeStudy(env,t2,{fetcher});
  const eu=db.raw.prepare("SELECT first_mm,latest_mm,changes,first_seen_utc,latest_seen_utc FROM gauge_study_obs WHERE gauge_key='eudlo'").get();
  assert.deepEqual({...eu},{first_mm:3,latest_mm:4,changes:1,first_seen_utc:new Date(t1).toISOString().replace('.000Z','Z'),latest_seen_utc:new Date(t2).toISOString().replace('.000Z','Z')});
  const f=db.raw.prepare('SELECT product,http_status,gauges_found,error,source FROM gauge_study_fetch ORDER BY fetched_utc,product').all();
  assert.equal(f.length,6); assert.ok(f.every(x=>x.http_status===200&&x.gauges_found===4&&x.error===null));
  assert.ok(f.every(x=>x.source.startsWith('https://reg.bom.gov.au/fwo/IDQ603')));
});

test('a failed page is logged as such and stores no values; the study stops after four weeks',async()=>{
  const db=d1(),env={WEATHER_DB:db},t0=Date.parse('2027-01-05T00:00:00Z');
  const r=await recordGaugeStudy(env,t0,{fetcher:async()=>({status:403,html:''})});
  assert.equal(r.status,'partial'); assert.equal(r.hourly,'HTTP 403');
  assert.equal(db.raw.prepare('SELECT COUNT(*) n FROM gauge_study_obs').get().n,0);
  assert.equal(db.raw.prepare("SELECT COUNT(*) n FROM gauge_study_fetch WHERE error='HTTP 403'").get().n,2);
  let asked=0;
  const end=await recordGaugeStudy(env,t0+GAUGE_STUDY_DAYS*86400e3,{fetcher:async()=>{asked++;return {status:200,html:HOURLY};}});
  assert.equal(end.status,'study_ended'); assert.equal(asked,0,'no requests after the study');
});

test('kept apart from DWIE research: no DWIE or engine code reads the study tables, and the study reads no outcome table',()=>{
  const src=readFileSync(new URL('../gauges.js',import.meta.url),'utf8');
  const tables=[...src.matchAll(/(?:FROM|INTO|TABLE IF NOT EXISTS)\s+([a-z_]+)/g)].map(m=>m[1]);
  assert.ok(tables.length>=5); assert.ok(tables.every(t=>t.startsWith('gauge_study_')),'the study uses only its own tables: '+tables.join(','));
  const files=[];const walk=d=>{for(const f of readdirSync(d)){const p=join(d,f);if(statSync(p).isDirectory()){if(!/node_modules|\.git|android-app/.test(p))walk(p);}else if(/\.(m?js)$/.test(f))files.push(p);}};
  walk(new URL('..',import.meta.url).pathname);
  const users=files.filter(p=>!/gauges(\.test)?\.js$/.test(p)&&/gauge_study_/.test(readFileSync(p,'utf8')));
  assert.deepEqual(users,[],'gauge_study_ tables are used only by gauges.js');
});
