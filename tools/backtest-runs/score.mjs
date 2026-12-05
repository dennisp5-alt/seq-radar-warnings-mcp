// Scores the cached ECMWF Single Runs against Toowoomba Wellcamp (YBWW) METAR temperatures and writes
// backtest-runs/results.json and docs/BACKTEST_SINGLE_RUNS.md. Separate from live verification.
import { existsSync, readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { parseMetarTemps, scoreRun, latestAvailableRun, issueMs, runParam } from './core.mjs';
import { DIR, targetDays, runFile } from './fetch.mjs';
const plan=JSON.parse(readFileSync(new URL('./plan.json',import.meta.url)));
const obs=[];for(const f of readdirSync(DIR).filter(f=>f.startsWith(`metar_${plan.station.metar}_`)))obs.push(...parseMetarTemps(readFileSync(`${DIR}/${f}`,'utf8')));
obs.sort((a,b)=>a.t-b.t);
const models=plan.mode==='pilot'?[plan.models.primary,plan.models.probe_operational]:[plan.models.primary];
const rows=[],availability=[];
for(const day of targetDays())for(const lead of ['d0','d1'])for(const model of models){
 const run=latestAvailableRun(issueMs(lead,day));const f=runFile(model,run);
 if(!existsSync(f)){rows.push({day,lead,model,run:runParam(run),status:'not_downloaded_yet'});continue;}
 const j=JSON.parse(readFileSync(f));
 if(j.unavailable){availability.push({model,run:runParam(run),reason:j.reason});rows.push({day,lead,model,run:runParam(run),status:'run_unavailable',reason:j.reason});continue;}
 const dayObs=obs.filter(o=>Math.abs(o.t-Date.parse(day+'T00:00:00+10:00'))<=40*3600000);
 rows.push({model,run:runParam(run),grid:{lat:j.latitude,lon:j.longitude,elevation_m:j.elevation},...scoreRun({hourly:j.hourly,obs:dayObs,day,lead})});
}
const budget=existsSync(`${DIR}/budget.json`)?JSON.parse(readFileSync(`${DIR}/budget.json`)):{total:0,days:{}};
const ok=rows.filter(r=>r.status==='ok');
const sum=(m,l)=>{const rs=ok.filter(r=>r.model===m&&r.lead===l);const n=rs.reduce((s,r)=>s+r.matched_hours,0);
 return rs.length?{days:rs.length,hours:n,mae:Math.round(rs.reduce((s,r)=>s+r.mae*r.matched_hours,0)/n*100)/100,bias:Math.round(rs.reduce((s,r)=>s+r.bias*r.matched_hours,0)/n*100)/100}:null;};
const out={generated_utc:new Date().toISOString(),mode:plan.mode,label:'ECMWF only. Not a four-model comparison. Historical backtest, kept separate from live verification and never counted toward the 30-day live threshold.',
 station:plan.station,availability_delay_h:8,weighted_calls:{total:budget.total,by_day:budget.days},
 summary:Object.fromEntries(models.flatMap(m=>['d0','d1'].map(l=>[m+':'+l,sum(m,l)]))),
 statuses:rows.reduce((a,r)=>(a[r.status]=(a[r.status]||0)+1,a),{}),unavailable_runs:availability,rows};
mkdirSync('backtest-runs',{recursive:true});
writeFileSync('backtest-runs/results.json',JSON.stringify(out,null,1));
const tbl=rows.map(r=>`| ${r.day} | ${r.lead} | ${r.model} | ${r.run} | ${r.status} | ${r.expected_hours??''} | ${r.obs_hours??''} | ${r.matched_hours??''} | ${r.mae??''} | ${r.bias??''} |`).join('\n');
writeFileSync('docs/BACKTEST_SINGLE_RUNS.md',`# ECMWF Single Runs backtest (${plan.mode})

Generated ${out.generated_utc} by \`tools/backtest-runs\` (GitHub Actions). **ECMWF only: not a four-model comparison.** Historical results are kept apart from live verification and never count toward the live 30-day threshold.

- **Forecast:** Open-Meteo Single Runs API, one archived run per historical issue: the newest run initialised at least 8 h before the issue time (05:30 AEST same day, 11:00 AEST the day before). No reanalysis and no stitched historical-forecast series.
- **Observed:** Toowoomba Wellcamp Airport (YBWW) METAR temperatures from the Iowa Environmental Mesonet, with the forecast taken at the same point. IEM has no METAR archive for Toowoomba Airport (YTWB, the BOM 95551 site used by live verification), so this is a different site about 13 km west and lower: these results are not the live Toowoomba-station score. METARs report whole degrees, which adds up to ±0.5 °C rounding that the live BOM verification (0.1 °C) does not have. Gust and rain are not scored: METAR gusts are reported only when gusty, and rain amounts are not reliably included.
- **Rule:** the live version 2 rule (hours after issue, every hour must pair within ±10 min). An hour with no METAR is missing, not a pass.
- **Weighted Open-Meteo calls used so far:** ${budget.total} (Open-Meteo weighting, not HTTP requests).

| Model and lead | Days | Hours | MAE °C | Bias °C |
|---|---|---|---|---|
${Object.entries(out.summary).map(([k,v])=>`| ${k} | ${v?.days??0} | ${v?.hours??0} | ${v?.mae??'—'} | ${v?.bias??'—'} |`).join('\n')}

Statuses: ${Object.entries(out.statuses).map(([k,v])=>k+' '+v).join(', ')}.
${availability.length?'\nUnavailable runs:\n'+availability.map(a=>`- ${a.model} ${a.run}: ${a.reason}`).join('\n')+'\n':''}
## Differences from the operational model in the app
- The app archives \`ecmwf_ifs025\` (ECMWF open data at 0.25°, about 25 km). The Single Runs archive holds \`ecmwf_ifs\` (IFS HRES at about 9 km) from March 2024; Open-Meteo lists other models, which may include the 0.25° product, only from 2 April 2026. Grid cells, terrain height and resolution differ, so historical errors describe HRES, not the exact operational feed.
- The 8 h availability rule matches Open-Meteo's 0.25° publication times; HRES publication may differ slightly.
- The live verification uses BOM's 0.1 °C readings at Toowoomba (95551); this uses whole-degree METARs at Wellcamp.
- The bias found here (forecast colder than observed at Wellcamp) is a property of HRES at Wellcamp. It is **not** applied to the operational Toowoomba forecast, and no bias correction exists in production.
- Consumption and coverage: see the weighted-call totals and statuses above. A run-day with incomplete observations is excluded, never counted as valid.

## Rows
| Day | Lead | Model | Run | Status | Expected h | Obs h | Matched h | MAE | Bias |
|---|---|---|---|---|---|---|---|---|---|
${tbl}
`);
console.log(JSON.stringify(out.summary),out.statuses);
