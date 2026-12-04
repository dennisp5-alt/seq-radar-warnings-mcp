// ECMWF Single Runs backtest (Stage 3C pilot): pure helpers, tested in test/backtest-runs.test.js.
// Historical forecasts only: each archived issue uses the newest ECMWF run that was genuinely available at
// that issue time (initialisation + availability delay). No reanalysis, no stitched "historical forecast"
// series. Results are kept apart from live verification and are ECMWF only, never a four-model comparison.
export const MS_H=3600000;
export const utcOfAest=(date,hhmm='00:00')=>Date.parse(date+'T'+hhmm+':00+10:00');
export const aestDate=ms=>new Date(ms+10*MS_H).toISOString().slice(0,10);
// The app's two archived issue slots: same day at 05:30 AEST, next day at 11:00 AEST the day before.
export const ISSUES=Object.freeze({d0:{at:'05:30',dayOffset:0},d1:{at:'11:00',dayOffset:-1}});
export const issueMs=(lead,day)=>utcOfAest(day,ISSUES[lead].at)+ISSUES[lead].dayOffset*24*MS_H;
// ECMWF IFS runs at 00, 06, 12 and 18 UTC. Open-Meteo published the 0.25° runs our live archive used 7.0–7.8 h
// after initialisation (meta.json last_run_availability_time, Nov 2026); 8 h is used so a run is never credited
// before it could have been downloaded. Conservative by up to an hour.
export const AVAILABILITY_DELAY_H=8;
export function latestAvailableRun(issue,{delayH=AVAILABILITY_DELAY_H,cycles=[0,6,12,18]}={}){
 const latest=issue-delayH*MS_H;
 const d=new Date(latest);const day=Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate());
 for(let k=0;k<3;k++)for(const c of [...cycles].reverse()){const t=day-k*24*MS_H+c*MS_H;if(t<=latest)return t;}
 return null;
}
export const runParam=ms=>new Date(ms).toISOString().slice(0,16); // e.g. 2024-11-20T06:00
// Open-Meteo weighting (pricing page): an API call is weighted by locations, by variables in tens and by
// days in fortnights; an HTTP request is not one call. Counted before every request.
export function weightOf({locations=1,variables=1,days=1}){
 return locations*Math.max(1,variables/10)*Math.max(1,days/14);
}
// Budget: weighted calls per UTC day, per invocation, and a stop after repeated HTTP 429.
export class Budget{
 constructor(state={},{perDay=300,perRun=150,max429=2,now=()=>Date.now()}={}){
  this.state={days:{},total:0,...state};this.perDay=perDay;this.perRun=perRun;this.max429=max429;this.now=now;this.run=0;this.consecutive429=0;this.stopped=null;
 }
 get today(){return new Date(this.now()).toISOString().slice(0,10);}
 canSpend(w){if(this.stopped)return false;return this.run+w<=this.perRun&&(this.state.days[this.today]||0)+w<=this.perDay;}
 spend(w){this.run+=w;this.state.total+=w;this.state.days[this.today]=(this.state.days[this.today]||0)+w;}
 status(code){
  if(code===429){this.consecutive429++;if(this.consecutive429>=this.max429)this.stopped='paused after '+this.consecutive429+' consecutive HTTP 429 responses';}
  else this.consecutive429=0;
 }
}
// IEM METAR CSV (data=tmpc): station,valid,tmpc. Automatic METARs report whole degrees.
export function parseMetarTemps(csv){
 const out=[];
 for(const line of String(csv).trim().split('\n').slice(1)){
  const [,valid,tmpc]=line.split(',');
  const v=Number(tmpc);if(!valid||tmpc===''||tmpc===undefined||!Number.isFinite(v))continue;
  out.push({t:Date.parse(valid.replace(' ','T')+':00Z'),v});
 }
 return out.sort((a,b)=>a.t-b.t);
}
// Score one archived run for one valid day and lead, on the hours after the historical issue time, with the
// same rule as live point verification v2 (every expected hour must pair; ±10 min). An hour without a METAR is
// missing, never a pass: the day is then excluded with its counts.
export function scoreRun({hourly,obs,day,lead}){
 const issue=issueMs(lead,day),from=utcOfAest(day),to=from+24*MS_H;
 const hours=[];for(let t=from+MS_H;t<=to;t+=MS_H)if(t>issue)hours.push(t);
 const fc=new Map();(hourly?.time||[]).forEach((s,i)=>{const t=typeof s==='number'?s*1000:Date.parse(s.length===16?s+':00Z':s);const v=hourly.temperature_2m?.[i];if(v!==null&&v!==undefined)fc.set(t,v);});
 const pairs=[];let fcN=0,obN=0;
 for(const t of hours){
  const f=fc.get(t);if(f!==undefined)fcN++;
  let best=null;for(const o of obs){const d=Math.abs(o.t-t);if(d<=10*60000&&(!best||d<best.d))best={...o,d};if(o.t>t+10*60000)break;}
  if(best)obN++;
  if(f!==undefined&&best)pairs.push(f-best.v);
 }
 const n=pairs.length,expected=hours.length;
 const status=fcN<expected?'forecast_incomplete':obN<expected?'observations_incomplete':'ok';
 const r=x=>Math.round(x*100)/100;
 return {day,lead,issue_utc:new Date(issue).toISOString(),expected_hours:expected,forecast_hours:fcN,obs_hours:obN,matched_hours:n,status,
  mae:status==='ok'?r(pairs.reduce((s,x)=>s+Math.abs(x),0)/n):null,bias:status==='ok'?r(pairs.reduce((s,x)=>s+x,0)/n):null};
}
