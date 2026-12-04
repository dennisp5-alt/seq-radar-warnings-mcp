// Stage 3B: point verification, scoring version 2 (hourly temperature and gust at the Toowoomba station).
//
// Why a new version: version 1 (verification_days, archive.js) asks every model for 24 paired hours on the
// day. The same-day forecast is issued at 05:30 AEST and correctly never scores hours that had already
// passed, so it can only ever have 19 hours (06:00 … 24:00). Version 1 therefore marked every same-day
// temperature and gust day "insufficient_pairs" (17 of 17 days, all four models, at 19 of 24 hours).
//
// Version 2 scores each lead over the hours the forecast could genuinely predict: from the first hour after
// its issue time to the end of the day. The coverage rule is unchanged in spirit: every one of those hours
// must be paired for every model (identical samples), exactly as version 1 requires all 24 for the
// next-day forecast. Nothing is relaxed: a day with one missing hour is still excluded, and now says why.
//
// Records are insert-once and immutable (triggers refuse UPDATE/DELETE), written only once the day is final
// (60 hours after it ends, the same rule as the independent engine, because BOM keeps about 72 hours of
// readings and the archive captures them twice a day). Version 1 rows are left exactly as they are.
import { matchHourly, continuous, aestDate, utcOfAest, num, MS_H } from './verify-core.js';

export const POINT_SCORE_VERSION=2;
export const POINT_FINAL_AFTER_H=60;
// A window shorter than this is not scored at all (a forecast issued late in the day says little).
export const MIN_WINDOW_HOURS=12;
export const POINT_VARIABLES=Object.freeze([['temperature','temp_c','temperature_c'],['gust','gust_kmh','gust_kmh']]);
export const LEAD_WINDOWS=Object.freeze({
 d0:'Same day: the hours after the 05:30 AEST issue (06:00–24:00, 19 hours)',
 d1:'Next day: the whole day (01:00–24:00 valid hours, 24 hours), issued 11:00 AEST the day before'
});
const iso=ms=>new Date(ms).toISOString();

// The scheduled issue slot of each lead (AEST). A record issued anywhere else (a 0.19.2 recovery attempt at
// 07:00 or 12:00, for instance) keeps its real issue time and is reported separately: it has a different
// lead time, so it is never mixed into the scheduled lead's comparison.
export const SCHEDULED_ISSUE=Object.freeze({d0:{at:'05:30',dayOffset:0},d1:{at:'11:00',dayOffset:-1}});
export const ISSUE_TOLERANCE_MS=15*60000;
export function issueSlotOf(lead,issuedUtc,validDay){
 const s=SCHEDULED_ISSUE[lead];if(!s||!issuedUtc||!validDay)return 'unknown';
 const sched=utcOfAest(validDay,s.at)+s.dayOffset*24*MS_H,t=Date.parse(issuedUtc);
 return t>=sched-ISSUE_TOLERANCE_MS&&t<=sched+ISSUE_TOLERANCE_MS?'scheduled':'off_schedule';
}

// Pure: the valid hours a forecast issued at issuedMs can be scored on for the AEST calendar day.
// Hourly values are valid at the end of their hour (01:00 … 24:00); an hour at or before issue is never used.
export function scoringWindow(day,issuedMs){
 const dayFrom=utcOfAest(day),dayTo=dayFrom+24*MS_H;
 const hours=[];
 for(let t=dayFrom+MS_H;t<=dayTo;t+=MS_H)if(t>issuedMs)hours.push(t);
 return {day,from_ms:hours.length?hours[0]:null,to_ms:dayTo,hours};
}

// Pure: a day is final once no further station readings for it can arrive.
export const isFinal=(day,nowMs)=>nowMs>=utcOfAest(day)+24*MS_H+POINT_FINAL_AFTER_H*MS_H;

// Pure: version 2 records for one day from archived forecast points and archived station rows.
// points: forecast_points rows for the day (all models, both leads). obsRows: obs_records rows for the
// station with parsed flags. Returns one record per lead, model and variable, each with its own counts and,
// when not scored, the reason.
export function verifyPointsV2(points,obsRows,day){
 const byLead={};
 for(const p of points||[])((byLead[p.lead]??={})[p.model]??=[]).push(p);
 const out=[];
 const clean=(obsRows||[]).filter(o=>!(o.flags||[]).length);
 for(const [lead,byModel] of Object.entries(byLead)){
  const models=Object.keys(byModel).sort();
  // One issue time per lead (all models normally come from one request). The latest is used, so no model
  // is ever scored on an hour that had already passed when any model in the comparison was archived.
  const issuedMs=Math.max(...models.map(m=>Date.parse(byModel[m][0].issued_utc)));
  const w=scoringWindow(day,issuedMs);
  const expected=w.hours.length;
  for(const [variable,key,obsKey] of POINT_VARIABLES){
   const obsAt=new Set();
   for(const t of w.hours){if(clean.some(o=>num(o[obsKey])!==null&&Math.abs(Date.parse(o.time_utc)-t)<=10*60000))obsAt.add(t);}
   const per={};
   for(const m of models){
    const inWindow=byModel[m].filter(h=>{const t=Date.parse(h.valid_utc);return t>=w.from_ms&&t<=w.to_ms;});
    const fcAt=new Set(inWindow.filter(h=>num(h[key])!==null).map(h=>Date.parse(h.valid_utc)));
    const pairs=matchHourly(inWindow,clean,key,obsKey,{issuedMs});
    per[m]={fcAt,pairs};
   }
   // Identical samples: only the hours every model paired.
   const common=w.hours.filter(t=>models.every(m=>per[m].pairs.some(p=>Date.parse(p.valid_utc)===t)));
   const commonSet=new Set(common);
   for(const m of models){
    const forecastHours=w.hours.filter(t=>per[m].fcAt.has(t)).length;
    const matched=per[m].pairs.length;
    let status='ok',reason=null;
    if(expected<MIN_WINDOW_HOURS){status='window_too_short';reason='only '+expected+' scoreable hours after issue (minimum '+MIN_WINDOW_HOURS+')';}
    else if(forecastHours<expected){status='forecast_incomplete';reason='forecast has '+forecastHours+' of '+expected+' hours';}
    else if(obsAt.size<expected){status='observations_incomplete';reason='station readings for '+obsAt.size+' of '+expected+' hours (±10 min, quality-checked)';}
    else if(common.length<expected){status='common_sample_incomplete';reason='another model is missing hours; models are compared only on identical hours ('+common.length+' of '+expected+')';}
    const s=status==='ok'?continuous(per[m].pairs.filter(p=>commonSet.has(Date.parse(p.valid_utc))),expected):null;
    out.push({lead,model:m,variable,score_version:POINT_SCORE_VERSION,status,reason,
     issued_utc:iso(issuedMs),window_from_utc:w.from_ms===null?null:iso(w.from_ms),window_to_utc:iso(w.to_ms),
     expected_hours:expected,forecast_hours:forecastHours,obs_hours:obsAt.size,matched_hours:matched,common_hours:common.length,
     n:s?s.n:0,mae:s?s.mae:null,bias:s?s.bias:null,rmse:s?s.rmse:null});
   }
  }
 }
 return out;
}

// Pure: model comparison over version 2 records, per lead and variable, on identical samples only.
// Rankings still need minDays days on which every model scored (the existing rule).
export function pointComparisonV2(rows,{minDays=7}={}){
 const out={};
 for(const lead of ['d0','d1'])for(const [variable] of POINT_VARIABLES){
  const all=rows.filter(r=>r.lead===lead&&r.variable===variable);
  // Scheduled issue slot only; off-schedule (recovery) records are counted, never averaged in.
  const rs=all.filter(r=>issueSlotOf(lead,r.issued_utc,r.day_aest)==='scheduled');
  const offSchedule=[...new Set(all.filter(r=>!rs.includes(r)).map(r=>r.day_aest+' (issued '+r.issued_utc+')'))];
  const days=[...new Set(rs.map(r=>r.day_aest))].sort();
  const models=[...new Set(rs.map(r=>r.model))].sort();
  const scoredDays=days.filter(d=>models.every(m=>rs.some(r=>r.day_aest===d&&r.model===m&&r.status==='ok')));
  const reasons={};
  for(const d of days.filter(x=>!scoredDays.includes(x))){
   const st=[...new Set(rs.filter(r=>r.day_aest===d&&r.status!=='ok').map(r=>r.status))].join('+')||'missing_model_record';
   reasons[st]=(reasons[st]||0)+1;
  }
  const per=Object.fromEntries(models.map(m=>{
   const ok=rs.filter(r=>r.model===m&&r.status==='ok'&&scoredDays.includes(r.day_aest));
   const n=ok.reduce((s,r)=>s+Number(r.n||0),0);
   const w=k=>n?Math.round(ok.reduce((s,r)=>s+Number(r[k])*Number(r.n||0),0)/n*100)/100:null;
   return [m,{days:ok.length,pairs:n,mae:w('mae'),bias:w('bias'),rmse:w('rmse')}];
  }));
  const ranked=scoredDays.length>=minDays?models.map(m=>({model:m,mae:per[m].mae})).sort((a,b)=>a.mae-b.mae):null;
  out[lead+':'+variable]={lead,variable,score_version:POINT_SCORE_VERSION,window:LEAD_WINDOWS[lead],units:variable==='temperature'?'°C':'km/h',
   metric:'hourly MAE, bias and RMSE over identical valid hours',days_final:days.length,days_scored:scoredDays.length,
   days_excluded:Object.entries(reasons).map(([k,v])=>({reason:k,days:v})),
   expected_hours_per_day:rs.length?Math.max(...rs.map(r=>Number(r.expected_hours||0))):null,
   models:per,
   off_schedule_days:offSchedule,
   ranking:ranked?{status:'provisional',days:scoredDays.length,ranking:ranked}:{status:'insufficient_evidence',days:scoredDays.length,needed:minDays,ranking:null},
   note:lead==='d0'?'Same-day errors cover 06:00–24:00 only and are not directly comparable with next-day errors over the whole day.':null};
 }
 return out;
}

const SQL_TABLE='CREATE TABLE IF NOT EXISTS point_verification (station TEXT NOT NULL, day_aest TEXT NOT NULL, lead TEXT NOT NULL, model TEXT NOT NULL, variable TEXT NOT NULL, score_version INTEGER NOT NULL, status TEXT NOT NULL, reason TEXT, issued_utc TEXT NOT NULL, window_from_utc TEXT, window_to_utc TEXT NOT NULL, expected_hours INTEGER NOT NULL, forecast_hours INTEGER NOT NULL, obs_hours INTEGER NOT NULL, matched_hours INTEGER NOT NULL, common_hours INTEGER NOT NULL, n INTEGER NOT NULL, mae REAL, bias REAL, rmse REAL, computed_utc TEXT NOT NULL, PRIMARY KEY(station,day_aest,lead,model,variable,score_version))';
export const POINT_MIGRATION_SQL=[SQL_TABLE,
 'CREATE INDEX IF NOT EXISTS point_verification_by_day ON point_verification(station,score_version,day_aest)',
 "CREATE TRIGGER IF NOT EXISTS point_verification_immutable_u BEFORE UPDATE ON point_verification BEGIN SELECT RAISE(ABORT,'verification records are immutable'); END",
 "CREATE TRIGGER IF NOT EXISTS point_verification_immutable_d BEFORE DELETE ON point_verification BEGIN SELECT RAISE(ABORT,'verification records are immutable'); END"];

// Scheduled with the daily verification (database only, no external requests): writes version 2 records
// for final days that do not have them yet, oldest first, at most maxDays per run. Re-running is harmless
// (INSERT OR IGNORE on an immutable table).
export async function finalisePointVerification(db,{station='toowoomba',nowMs=Date.now(),lookbackDays=45,maxDays=20}={}){
 const first=(await db.prepare('SELECT MIN(target_day_aest) AS f FROM forecast_points WHERE station=?').bind(station).first())?.f;
 if(!first)return {status:'no_forecast_archive'};
 const candidates=[];
 for(let k=lookbackDays;k>=1;k--){const d=aestDate(nowMs-k*24*MS_H);if(d>=first&&isFinal(d,nowMs))candidates.push(d);}
 if(!candidates.length)return {status:'nothing_final'};
 const have=new Set(((await db.prepare('SELECT DISTINCT day_aest FROM point_verification WHERE station=? AND score_version=?').bind(station,POINT_SCORE_VERSION).all()).results||[]).map(r=>r.day_aest));
 const due=candidates.filter(d=>!have.has(d)).slice(0,maxDays);
 if(!due.length)return {status:'up_to_date',final_days:candidates.length};
 const from=utcOfAest(due[0])-MS_H,to=utcOfAest(due[due.length-1])+25*MS_H;
 const obs=((await db.prepare('SELECT time_utc,temperature_c,gust_kmh,flags FROM obs_records WHERE station=? AND time_utc>=? AND time_utc<=? ORDER BY time_utc').bind(station,iso(from),iso(to)).all()).results||[])
  .map(r=>({...r,flags:(()=>{try{return JSON.parse(r.flags||'[]');}catch{return ['unparseable_flags'];}})()}));
 const q=due.map(()=>'?').join(',');
 const pts=(await db.prepare(`SELECT model,target_day_aest,lead,valid_utc,issued_utc,temp_c,gust_kmh FROM forecast_points WHERE station=? AND target_day_aest IN (${q})`).bind(station,...due).all()).results||[];
 const now=iso(nowMs);
 const stmts=[];let records=0;
 for(const d of due){
  const recs=verifyPointsV2(pts.filter(p=>p.target_day_aest===d),obs,d);
  for(const r of recs){records++;
   stmts.push(db.prepare('INSERT OR IGNORE INTO point_verification(station,day_aest,lead,model,variable,score_version,status,reason,issued_utc,window_from_utc,window_to_utc,expected_hours,forecast_hours,obs_hours,matched_hours,common_hours,n,mae,bias,rmse,computed_utc) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .bind(station,d,r.lead,r.model,r.variable,r.score_version,r.status,r.reason,r.issued_utc,r.window_from_utc,r.window_to_utc,r.expected_hours,r.forecast_hours,r.obs_hours,r.matched_hours,r.common_hours,r.n,r.mae,r.bias,r.rmse,now));}
 }
 if(typeof db.batch==='function'){for(let i=0;i<stmts.length;i+=50)await db.batch(stmts.slice(i,i+50));}
 else for(const s of stmts)await s.run();
 return {status:'stored',days:due.length,records,first:due[0],last:due[due.length-1]};
}
