// Phase 8 backtest: pure functions (tested in test/backtest.test.js).
// Observed truth comes from airport METARs (Iowa Environmental Mesonet archive): automatic stations
// report TS (lightning within about 10 NM) and VCTS (10–30 NM) from lightning detection, with exact times.
// Hail cannot be detected by these stations, so hail is not backtested.
import { pointHours, alignedConsensus, persistentLevel, maxLevel, blockOf, HAZARDS, combineModels } from '../../severe-core.js';

export const MS_H=3600000;
export const aest=ms=>new Date(ms+10*MS_H).toISOString().slice(0,16);
export const AREA_AIRPORTS=Object.freeze({YBWW:'Toowoomba Wellcamp',YBOK:'Oakey',YDAY:'Dalby',YAMB:'Amberley',YWCK:'Warwick',YTWB:'Toowoomba'});
// Forecast window of the same-day assessment: 05:00 to midnight AEST.
export const WINDOW=Object.freeze({from:'05:00',hours:19});
export const GUST_SEVERE_KT=49; // 90 km/h

// One METAR line → {station, time_ms, ts, vcts, gust_kt}. Remarks (RMK, RETS) are ignored for present weather.
export function parseMetar(station,validUtc,text){
 // Present weather sits before the temperature/dew-point group (e.g. "29/14"); anything after it
 // (pressure, RF rain, RETS recent weather, VCTS-N/… direction remarks) is not current weather.
 const raw=String(text||'');
 const cut=raw.search(/\s(M?\d{2}|\/\/)\/(M?\d{2}|\/\/)(\s|$)/);
 const body=(cut>0?raw.slice(0,cut):raw.split(/\sRMK\s/)[0]).replace(/\sRE[A-Z]+/g,' ');
 const ts=/(^|\s)[+-]?TS[A-Z]*(\s|$)/.test(body);
 const vcts=/(^|\s)VCTS(\s|$)/.test(body);
 const g=body.match(/\b(?:\d{3}|VRB)\d{2,3}G(\d{2,3})KT\b/);
 return {station,time_ms:Date.parse(validUtc.replace(' ','T')+':00Z'),ts,vcts,gust_kt:g?Number(g[1]):null};
}
export function parseIemCsv(text){
 const lines=String(text||'').trim().split('\n');
 const out=[];
 for(const l of lines.slice(1)){
  const p=l.split(',');if(p.length<5)continue;
  out.push(parseMetar(p[0],p[1],p.slice(4).join(',')));
 }
 return out;
}
// Observed outcome for day D's forecast window, from all area airports. Thunderstorm = TS or VCTS at any
// airport. "No thunderstorm" only when at least two airports reported for at least 80 % of the window's
// half-hours and none reported a thunderstorm; otherwise unknown.
export function observedDay(obs,day){
 const from=Date.parse(day+'T'+WINDOW.from+':00+10:00'),to=from+WINDOW.hours*MS_H;
 const inWin=obs.filter(o=>o.time_ms>=from&&o.time_ms<to);
 const byStation={};
 for(const o of inWin)(byStation[o.station]??=[]).push(o);
 const covered=Object.entries(byStation).filter(([,os])=>new Set(os.map(o=>Math.floor(o.time_ms/1800000))).size>=0.8*WINDOW.hours*2).map(([s])=>s);
 const storms=inWin.filter(o=>o.ts||o.vcts).sort((a,b)=>a.time_ms-b.time_ms);
 const gusts=inWin.filter(o=>o.gust_kt!==null&&o.gust_kt>=GUST_SEVERE_KT);
 return {day,airports:Object.keys(byStation),covered,
  thunderstorm:storms.length?true:covered.length>=2?false:null,
  first_thunder_utc:storms[0]?new Date(storms[0].time_ms).toISOString():null,first_thunder_station:storms[0]?.station||null,
  thunder_at:storms[0]?(storms[0].ts?'TS':'VCTS'):null,
  severe_gust:gusts.length?true:covered.length>=2?false:null,max_gust_kt:inWin.reduce((m,o)=>o.gust_kt!==null&&o.gust_kt>(m??-1)?o.gust_kt:m,null)};
}

// Engine on one day from model hourly data: perModel = {model: [loc per sampling point]}.
// Returns daily levels, block levels and peak periods (earliest of tied blocks, and by evidence).
export function engineDay(perModel,day,{models=Object.keys(perModel)}={}){
 const fromAest=day+'T'+WINDOW.from,toAest=new Date(Date.parse(day+'T00:00:00Z')+24*MS_H).toISOString().slice(0,10)+'T00:00';
 const rows=models.filter(m=>perModel[m]).map(m=>perModel[m].map(loc=>loc?pointHours(loc.hourly,loc.elevation,fromAest,toAest):[]));
 const usable=rows.filter(pts=>pts.some(r=>r.length&&r.some(x=>x.hazards.development!==null)));
 if(usable.length<2)return {status:'too_few_models',models_used:usable.length};
 const cons=alignedConsensus(usable);
 const blocks=[...new Set(cons.flatMap(hs=>hs.map(x=>blockOf(x.time_aest))))].sort();
 const bl=blocks.map(b=>{
  const lv=Object.fromEntries(HAZARDS.map(h=>[h,maxLevel(cons.map(hs=>persistentLevel(hs.filter(x=>blockOf(x.time_aest)===b).map(x=>x.levels[h]))))]));
  // Evidence: point-hours at or above the block's development level (for tie-breaking).
  const top=lv.development??0;
  const support=cons.reduce((s,hs)=>s+hs.filter(x=>blockOf(x.time_aest)===b&&(x.levels.development??-1)>=top&&top>=1).length,0);
  return {start:b,levels:lv,support};
 });
 const levels=Object.fromEntries(HAZARDS.map(h=>[h,maxLevel(bl.map(b=>b.levels[h]))]));
 const rank=b=>[(b.levels.organised??-1),(b.levels.development??-1)];
 const better=(a,b)=>{const x=rank(a),y=rank(b);return y[0]>x[0]||(y[0]===x[0]&&y[1]>x[1]);};
 const top=bl.length?bl.reduce((p,b)=>better(p,b)?b:p):null;
 const tied=top?bl.filter(b=>rank(b)[0]===rank(top)[0]&&rank(b)[1]===rank(top)[1]):[];
 const hasPeak=top&&(top.levels.development??0)>=1;
 const byEvidence=tied.length?tied.reduce((p,b)=>b.support>p.support?b:p):null;
 return {status:'ok',models_used:usable.length,levels,blocks:bl,
  peak_earliest:hasPeak?top.start:null,peak_evidence:hasPeak?byEvidence.start:null,tied:tied.length};
}
// Hours from a 6-hour block to an event: 0 inside, positive after its end, negative before its start.
export function blockError(blockStart,eventIso){
 if(!blockStart||!eventIso)return null;
 const a=Date.parse(blockStart+':00+10:00'),b=a+6*MS_H,t=Date.parse(eventIso);
 return Math.round((t<a?(t-a)/MS_H:t>=b?(t-b)/MS_H:0)*10)/10;
}
// Contingency and scores for forecast "yes" at or above a level.
export function contingencyAt(pairs,level){
 const c={hits:0,misses:0,false_alarms:0,correct_negatives:0,unknown:0};
 for(const p of pairs){
  if(p.level===null||p.level===undefined||p.observed===null||p.observed===undefined){c.unknown++;continue;}
  const f=p.level>=level,o=p.observed;
  if(f&&o)c.hits++;else if(!f&&o)c.misses++;else if(f&&!o)c.false_alarms++;else c.correct_negatives++;
 }
 const r=(a,b)=>b?Math.round(a/b*1000)/1000:null;
 const n=c.hits+c.misses+c.false_alarms+c.correct_negatives;
 return {...c,cases:n,events:c.hits+c.misses,pod:r(c.hits,c.hits+c.misses),far:r(c.false_alarms,c.hits+c.false_alarms),
  csi:r(c.hits,c.hits+c.misses+c.false_alarms),bias:r(c.hits+c.false_alarms,c.hits+c.misses),
  pofd:r(c.false_alarms,c.false_alarms+c.correct_negatives)};
}
// Observed frequency by forecast class (reliability of the classes).
export function byClass(pairs){
 const out={};
 for(const l of [0,1,2,3]){const s=pairs.filter(p=>p.level===l&&p.observed!==null&&p.observed!==undefined);
  out[l]={days:s.length,observed:s.filter(p=>p.observed).length,frequency:s.length?Math.round(s.filter(p=>p.observed).length/s.length*1000)/1000:null};}
 return out;
}
// Paired comparison of two methods on the same days (McNemar counts): where they disagree, who was right.
export function paired(a,b){
 let aOnly=0,bOnly=0;
 for(let i=0;i<a.length;i++){const x=a[i],y=b[i];if(x.observed===null||x.level===null||y.level===null)continue;
  const ax=(x.level>=2)===x.observed,by=(y.level>=2)===y.observed;if(ax&&!by)aOnly++;if(by&&!ax)bOnly++;}
 return {baseline_right_candidate_wrong:aOnly,candidate_right_baseline_wrong:bOnly};
}
