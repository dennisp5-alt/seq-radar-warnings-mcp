// Stage 3C: shadow diagnostics change nothing in the assessment, and their storage is small.
import test from 'node:test';
import assert from 'node:assert/strict';
import { NOW, hourlyFor } from './fixtures-16-17-nov.js';
import { resetSlowHosts } from '../resilience.js';
import { severeAssessment } from '../severe.js';
import { storeDiagnostics } from '../severe-history.js';
import { migrate } from '../archive.js';
import { d1 } from './d1-sqlite.js';

function install(){
 globalThis.fetch=async(input)=>{const url=new URL(String(input));const send=b=>new Response(JSON.stringify(b),{status:200});
  if(url.pathname.endsWith('/static/meta.json'))return send({last_run_initialisation_time:NOW/1000-6*3600});
  if(url.hostname==='api.open-meteo.com'){const fields=url.searchParams.get('hourly').split(',');const n=url.searchParams.get('latitude').split(',').length;
   return send(Array.from({length:n},()=>({latitude:-27.5,longitude:151.9,elevation:600,hourly:hourlyFor(fields,{})})));}
  return new Response('x',{status:404});};
}
test('withDiagnostics leaves every class, peak and confidence identical; diagnostics are small',async()=>{
 resetSlowHosts();install();
 const a=await severeAssessment({nowMs:NOW,useCache:false});
 resetSlowHosts();install();
 const b=await severeAssessment({nowMs:NOW,useCache:false,withDiagnostics:true});
 const strip=x=>JSON.stringify({final:x.final??x.levels,timing:x.timing,confidence:x.confidence,status:x.status,evidence:x.evidence});
 assert.equal(strip(a),strip(b),'assessment unchanged');
 const ok=b.models.filter(m=>m.shadow_diagnostics&&!m.shadow_diagnostics.error);
 assert.ok(ok.length>=1);
 const db=d1();await migrate(db);
 const n=await storeDiagnostics(db,b,'2026-11-17','d1',NOW);
 assert.equal(n,ok.length);
 const bytes=db.raw.prepare('SELECT SUM(LENGTH(hours_json)+LENGTH(fields_json)) AS b FROM severe_diagnostics').get().b;
 console.log('diagnostics bytes for one archived assessment:',bytes,'(',n,'models)');
 // Version 2 keeps per-point rows for provenance: about 70 kB per assessment, about 50 MB a year at two a day.
 assert.ok(bytes<80000,'under 80 kB per assessment');
});
