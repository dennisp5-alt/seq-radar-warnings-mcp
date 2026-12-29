// Isolated diagnostic (never merged): one get_daily_briefing call, the same as check-mcp.mjs's
// "full hourly technical copy for tomorrow", reporting which of its three conditions fails.
const base=process.argv[2]||'http://127.0.0.1:8787';
const r=await fetch(base+'/mcp',{method:'POST',headers:{'content-type':'application/json','accept':'application/json, text/event-stream','mcp-protocol-version':'2025-06-18'},
 body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'get_daily_briefing',arguments:{area:'toowoomba',format:'technical',period:'tomorrow',detail:'full'}}})});
const t=await r.text();let msg=null;
for(const line of t.split('\n'))if(line.startsWith('data:')){try{msg=JSON.parse(line.slice(5));}catch{}}
if(!msg){try{msg=JSON.parse(t);}catch{}}
const v=JSON.parse(msg.result.content[0].text);const x=v.text||'';
console.log('status',v.status,'bytes',x.length);
console.log('A validity:',/VALIDITY: tomorrow, full day/.test(x),JSON.stringify(x.split('\n')[0]));
console.log('B hourly header:',/HOURLY BY MODEL, EVERY HOUR/.test(x));
console.log('C "from <digit>":',/from \d+/.test(x));
const lines=x.split('\n');const i=lines.findIndex(l=>l.startsWith('HOURLY BY MODEL'));
console.log('--- hourly section (first 40 lines) ---');console.log(lines.slice(i,i+40).join('\n'));
console.log('--- models in per_model_hours ---',JSON.stringify([...new Set((v.technical?.per_model_hours||[]).map(r=>r.model))]));
const wd=(v.technical?.per_model_hours||[]).reduce((a,r)=>{a[r.model]=a[r.model]||{n:0,dir:0};a[r.model].n++;if(r.wind_dir_deg!=null)a[r.model].dir++;return a;},{});
console.log('--- rows / rows with wind_dir_deg ---',JSON.stringify(wd));
console.log('--- window ---',JSON.stringify(v.technical?.window_aest));
