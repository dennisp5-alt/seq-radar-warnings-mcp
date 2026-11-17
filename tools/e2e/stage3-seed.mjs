// Staging only: SQL that seeds a LOCAL staging database (wrangler dev --local) with a synthetic past archive
// for one area — engine snapshots at the scheduled slots, BOM forecasts and station readings for the last
// few days — so the real scheduled scoring job can be exercised on Cloudflare's runtime. Never used against
// production; the run ids are tagged "staging seed" in their inputs.
// Usage: node tools/e2e/stage3-seed.mjs [area] [days] > seed.sql
import { runsFor, observations, bomFor, addDays, aest } from '../../test/stage3-world.js';
const [area='toowoomba',nDays='4']=process.argv.slice(2);
const q=v=>v===null||v===undefined?'NULL':typeof v==='number'?String(v):"'"+String(v).replace(/'/g,"''")+"'";
// The last day the scoring job may score now: a day is final 60 hours after it ends (84 h after it starts).
const last=aest(Date.now()-84*3600000),first=addDays(last,-(Number(nDays)-1));
const out=[],runs=new Map();
for(let d=first;d<=last;d=addDays(d,1)){
 for(const r of runsFor(area,d))runs.set(r.run_id,r);
 const b=bomFor(area,d);
 out.push(`INSERT OR IGNORE INTO bom_forecasts(area,bom_town,bom_issue_utc,bom_issue_local,captured_utc,capture_slot_aest,day_aest,day_index,min_c,max_c,chance_of_rain_percent,rain_min_mm,rain_max_mm,rain_range_text,storm_mentioned,source) VALUES(${[area,'Staging seed',b.bom_issue_utc,b.bom_issue_utc,b.captured_utc,'staging-seed',d,1,b.min_c,b.max_c,b.chance_of_rain_percent,b.rain_min_mm,b.rain_max_mm,b.rain_range_text,b.storm_mentioned,'staging seed (synthetic)'].map(q).join(',')});`);
}
for(const r of runs.values()){
 if(r.issue_slot_aest.slice(0,10)>=aest(Date.now()))continue; // never collide with the live staging run of today
 out.push(`INSERT OR IGNORE INTO engine_runs(run_id,area,issue_slot_aest,issue_utc,engine_version,mode,status,models_json,inputs_json,days_json,text_json,thunder_json,hours,nonce,created_utc) VALUES(${[r.run_id,area,r.issue_slot_aest,r.issue_utc,'staging-seed','shadow',r.status,JSON.stringify(r.models),'{"note":"staging seed (synthetic)"}',JSON.stringify(r.days),'[]',JSON.stringify(r.thunder),r.hours.length,'seed',r.issue_utc].map(q).join(',')});`);
 for(const h of r.hours)out.push(`INSERT OR IGNORE INTO engine_hours(run_id,valid_utc,lead_h,temp,gust,rain,per_model_json) VALUES(${[r.run_id,h.valid_utc,h.lead_h,h.temp,h.gust,h.rain,JSON.stringify(h.per_model)].map(q).join(',')});`);
}
const station=area==='toowoomba'?'toowoomba':'nambour';
for(const o of observations(addDays(first,-1),last))
 out.push(`INSERT OR IGNORE INTO obs_records(station,time_utc,temperature_c,gust_kmh,rain_since_9am_mm,source,fetched_utc,flags) VALUES(${[station,o.time_utc,o.temperature_c,o.gust_kmh,o.rain_since_9am_mm,'staging seed (synthetic)',o.time_utc,'[]'].map(q).join(',')});`);
process.stdout.write(out.join('\n')+'\n');
console.error(`seeded ${area}: days ${first}..${last}, ${runs.size} runs, ${out.length} statements`);
