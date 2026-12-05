// Daily Forecast Briefing and Social Media Publishing (Stage 3D, for review).
// A deterministic, source-aware template system: every sentence comes from data the app already shows (the
// four-model guidance, the BOM town and district forecasts, BOM warnings and the experimental storm
// environment), with its source attributed. No paid AI service and no automatic posting.
// Safeguards are built into the templates, not left to the writer:
//   - storm wording describes the environment, never a probability, and never exceeds the evidence;
//   - a chance of rain is quoted only from BOM; model agreement is described in words ("two of four models");
//   - independent guidance is labelled as operational model guidance, never as the private shadow engine;
//   - experimental assessments are never called warnings; official warnings are attributed to BOM.
const BRANDS=Object.freeze({seq:'SEQ Weather Intelligence',stormdesk:'StormDesk',none:null});
export const FORMATS=Object.freeze(['short','detailed','bulletin','comparison','technical']);
export const PERIODS=Object.freeze(['today','tomorrow','next48','week']);
export const GRAPHIC_SIZES=Object.freeze([[1080,1080],[1080,1350],[1080,1920]]); // prepared for later export; not rendered here
const HASHTAGS=Object.freeze({toowoomba:['#Toowoomba','#DarlingDowns','#QLDweather'],brisbane:['#Brisbane','#BrisbaneWeather','#SEQweather'],
 mooloolah:['#MooloolahValley','#SunshineCoast','#SEQweather'],kingaroy:['#Kingaroy','#SouthBurnett','#QLDweather'],warwick:['#Warwick','#SouthernDowns','#QLDweather']});
const STORM_WORDS=Object.freeze([
 'Thunderstorms are not favoured by the models',
 'An isolated thunderstorm cannot be ruled out',
 'The atmosphere could support thunderstorms',
 'The atmosphere strongly supports thunderstorm development']);
const ORGANISED_WORDS=Object.freeze([null,null,'with some potential for stronger storms','with potential for organised, stronger storms']);
const E={sun:'☀️',cloud:'⛅',rain:'🌦️',storm:'⛈️',temp:'🌡️',warn:'⚠️',wind:'💨'};
const clean=s=>String(s??'').replace(/\s+/g,' ').trim();
const lc=s=>s?s[0].toLowerCase()+s.slice(1):s;
const noDot=s=>String(s||'').replace(/[.\s]+$/,'');
const and=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a[a.length-1];
const deg=x=>x===null||x===undefined?null:Math.round(Number(x))+'°C';
const clock=iso=>{if(!iso)return null;const h=Number(iso.slice(11,13)),m=iso.slice(14,16);return (h%12||12)+(m!=='00'?':'+m:'')+(h<12?' am':' pm');};
const dayName=d=>new Date(d+'T12:00:00+10:00').toLocaleDateString('en-AU',{weekday:'long',day:'numeric',month:'long',timeZone:'Australia/Brisbane'});

// Pure: the facts for one day, from the glance day section, the severe daily record and the warnings feed.
export function dayFacts(day,{severeDaily=[],mode='independent'}={}){
 if(!day)return null;
 const sv=severeDaily.find(d=>d.date_aest===day.date_aest)||null;
 const dev=sv?.levels?.development??null,org=sv?.levels?.organised??null;
 const t=day.temperature||{},b=day.bom||{};
 return {date:day.date_aest,label:day.label||dayName(day.date_aest),
  model_max:t.model_max??null,bom_min:t.bom_min??null,bom_max:t.bom_max??null,
  conditions:clean(day.conditions),model_rain:clean(day.rain?.models),bom_rain_chance:b.chance_of_rain_percent??null,bom_rain_range:b.rain_range??null,
  bom_precis:clean(b.precis),bom_storm:b.storm_mentioned===true,wind:clean(day.wind?.text),gust_note:clean(day.wind?.gust_note),
  storm_level:dev,organised_level:org,storm_period:sv?.main_period?.label||null,storm_where:(sv?.where||[]).slice(0,3),storm_hours:sv?.hours_covered??null,
  explanation:clean(day.explanation),mode};
}
// Pure: storm sentence. Never stronger than the environment class; never a probability.
export function stormSentence(f,{emoji=false}={}){
 if(f.storm_level===null||f.storm_level===undefined)return null;
 let s=STORM_WORDS[Math.max(0,Math.min(3,f.storm_level))];
 if(f.storm_level>=2&&ORGANISED_WORDS[f.organised_level])s+=' '+ORGANISED_WORDS[f.organised_level];
 if(f.storm_level>=1&&f.storm_period)s+=', mainly in the '+f.storm_period.replace(/^\w{3} /,'').toLowerCase();
 return (emoji&&f.storm_level>=1?E.storm+' ':'')+s+'.';
}
function tempLine(f,mode){
 if(mode==='bom'&&f.bom_max!==null)return (f.bom_min!==null?'Min '+deg(f.bom_min)+', max '+deg(f.bom_max):'Max '+deg(f.bom_max))+' (BOM)';
 return f.model_max!==null?'Max around '+deg(f.model_max)+' (model guidance)':null;
}
function rainLine(f,mode){
 const parts=[];
 if(mode==='bom'&&f.bom_rain_chance!==null)parts.push('BOM: '+f.bom_rain_chance+'% chance of rain'+(f.bom_rain_range?', '+f.bom_rain_range:''));
 if(f.model_rain)parts.push('Models: '+lc(noDot(f.model_rain)));
 return parts.length?parts.join('. ')+'.':null;
}
// Pure: the official-warnings line. Attributed to BOM; never an all-clear.
export function warningLine(w){
 const local=w?.local_active??0,regional=w?.regional_active??0;
 const titles=(w?.warnings||[]).filter(x=>x.active!==false&&['inside_official_polygon','council_area_includes_place','town_named'].includes(x.relevance)).map(x=>clean(x.title).replace(/^\d+\/\d+:\d+ EST /,'')).slice(0,2);
 if(local>0)return 'Official BOM warning current for this area: '+(titles.join('; ')||'see bom.gov.au')+'. Follow BOM and emergency services advice.';
 if(regional>0)return 'BOM warnings are current elsewhere in the region. Check bom.gov.au/qld/warnings for your exact location.';
 if(w?.feed_ok===false||!w)return 'The warnings feed could not be checked. Always check bom.gov.au/qld/warnings.';
 return 'No BOM warning matched this area when checked. Warnings can be issued at short notice: check bom.gov.au/qld/warnings.';
}
const sourceLine=mode=>mode==='bom'
 ?'Sources: BOM town and district forecasts and warnings (© Bureau of Meteorology); independent model guidance from ECMWF, GFS, ICON and UKMO via Open-Meteo (CC BY 4.0).'
 :'Independent guidance from operational models (ECMWF, GFS, ICON, UKMO via Open-Meteo, CC BY 4.0), not an official forecast. Warnings © Bureau of Meteorology.';
const disclaimer='Storm wording describes the forecast environment, not a probability. For official forecasts and warnings, see the Bureau of Meteorology.';

// Pure: compose one post. data: {place, glance, severe, warnings, outlook, nowMs}; opts as in the interface.
export function composeBriefing(data,opts={}){
 const o={period:'today',mode:'independent',format:'short',emoji:false,hashtags:true,brand:'seq',...opts};
 if(!FORMATS.includes(o.format))o.format='short';if(!PERIODS.includes(o.period))o.period='today';if(!['independent','bom'].includes(o.mode))o.mode='independent';
 // The comparison format sets independent guidance beside BOM, so it is always labelled as including BOM.
 if(o.format==='comparison')o.mode='bom';
 const g=data.glance||{},place=data.place||{id:'toowoomba',label:'Toowoomba'};
 const sd=data.severe?.daily||[];
 const days=o.period==='today'?[g.today]:o.period==='tomorrow'?[g.tomorrow]:o.period==='next48'?[g.today,g.tomorrow]:[];
 const facts=days.map(d=>dayFacts(d,{severeDaily:sd,mode:o.mode})).filter(Boolean);
 const brand=BRANDS[o.brand]??null;
 const issued=new Date(data.nowMs??Date.now()).toLocaleString('en-AU',{weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit',timeZone:'Australia/Brisbane'})+' AEST';
 const lines=[];const em=k=>o.emoji?E[k]+' ':'';
 const head=(brand?brand+' · ':'')+place.label+(o.format==='bulletin'?' weather bulletin':o.format==='technical'?' forecast briefing':o.format==='comparison'?': independent guidance and BOM':' weather');
 lines.push(head);lines.push('Issued '+issued+(o.mode==='independent'?' · Independent model guidance':' · Includes BOM forecast'));
 if(o.period==='week'){
  const ds=(data.outlook?.days||[]).slice(0,7);
  if(!ds.length)lines.push('The seven-day model outlook is unavailable right now.');
  for(const d of ds){const ms=(d.models||[]).filter(m=>m.status==='ok');if(!ms.length)continue;
   const mx=ms.map(m=>m.max_c).filter(x=>x!==null),rn=ms.map(m=>m.rain_mm).filter(x=>x!==null),wet=rn.filter(x=>x>=1).length;
   lines.push(dayName(d.date_aest).split(' ')[0]+': max '+Math.round(Math.min(...mx))+'–'+Math.round(Math.max(...mx))+'°C, '+(wet?wet+' of '+ms.length+' models '+(wet===1?'shows':'show')+' rain (up to '+Math.round(Math.max(...rn))+' mm)':'models mostly dry'));}
  lines.push('Day-by-day spread of '+((data.outlook?.days?.[0]?.models||[]).length||'the')+' models; later days are less certain.');
 }
 for(const f of facts){
  if(facts.length>1||o.format!=='short')lines.push('');
  if(facts.length>1)lines.push(f.label);
  const tl=tempLine(f,o.mode),rl=rainLine(f,o.mode),st=stormSentence(f,{emoji:o.emoji});
  if(o.format==='short'){
   lines.push([em('cloud')+(f.conditions||'Conditions mixed')+'.',tl?em('temp')+tl+'.':null,st].filter(Boolean).join(' '));
   continue;
  }
  if(o.format==='comparison'){
   lines.push('Independent guidance: '+[noDot(f.conditions),f.model_max!==null?'max around '+deg(f.model_max):null,f.model_rain?lc(noDot(f.model_rain)):null].filter(Boolean).join('; ')+'.');
   lines.push('BOM: '+[f.bom_precis?'“'+f.bom_precis+'”':'forecast unavailable',f.bom_max!==null?'max '+deg(f.bom_max):null,f.bom_rain_chance!==null?f.bom_rain_chance+'% chance of rain':null].filter(Boolean).join('; ')+'.');
   if(st)lines.push('Storm environment (experimental): '+st);
   continue;
  }
  lines.push(em('cloud')+(f.conditions||'Conditions mixed')+'.');
  if(tl)lines.push(em('temp')+tl+'.');
  if(rl)lines.push(em('rain')+rl);
  if(f.wind)lines.push(em('wind')+f.wind+(f.gust_note?' '+f.gust_note:''));
  if(st)lines.push(st+(f.storm_where.length&&f.storm_level>=1?' Strongest signal in the sampled area near '+and(f.storm_where)+'.':''));
  if(o.mode==='bom'&&f.bom_precis)lines.push('BOM town forecast: “'+f.bom_precis+'”');
  if(o.format==='technical'){
   const ag=(days.find(d=>d?.date_aest===f.date)?.agreement?.lines)||[];
   for(const a of ag)lines.push('• '+clean(a));
   if(data.severe?.confidence?.label)lines.push('• Evidence confidence: '+data.severe.confidence.label+' ('+(data.severe.confidence.reasons||[]).join(', ')+'). '+clean(data.severe.confidence.note));
   if(f.storm_hours!==null&&f.storm_hours<24)lines.push('• Storm environment covers '+f.storm_hours+' remaining hours of the day.');
  }
  if(o.format==='bulletin'&&f.explanation)lines.push(f.explanation);
 }
 lines.push('');
 lines.push((o.emoji?E.warn+' ':'')+warningLine(data.warnings));
 if(o.format!=='short'){lines.push(disclaimer);lines.push(sourceLine(o.mode));}
 else lines.push(o.mode==='bom'?'BOM forecast plus model guidance. Not a warning.':'Model guidance, not an official forecast. Not a warning.');
 const tags=HASHTAGS[place.id]||['#QLDweather'];
 const body=lines.join('\n').replace(/\n{3,}/g,'\n\n').trim();
 const text=o.hashtags?body+'\n\n'+tags.join(' '):body;
 return {status:facts.length||o.period==='week'?'ok':'no_forecast_data',options:o,place:{id:place.id,label:place.label},issued_aest:issued,
  text,text_without_hashtags:body,hashtags:tags,characters:text.length,
  safeguards:['storm wording = environment class, not a probability','chance of rain quoted from BOM only','independent = operational model guidance, labelled; shadow engine not used','experimental assessment never called a warning','warnings attributed to BOM; never an all-clear'],
  // Image card (rendered on the phone; nothing is rendered here). A card is seen without the post text, so it
  // carries its own issue time, labels, warning line and attribution.
  graphic:{status:'fields_ready',sizes:GRAPHIC_SIZES.map(([w,h])=>w+'x'+h),fields:{
   brand,place:place.label,issued,mode_label:o.mode==='independent'?'Independent model guidance':'Includes BOM forecast',
   days:facts.map(f=>({label:f.label,max:o.mode==='bom'&&f.bom_max!==null?f.bom_max:f.model_max,min:o.mode==='bom'?f.bom_min:null,
    temp_source:o.mode==='bom'&&f.bom_max!==null?'BOM':'model guidance',conditions:f.conditions,storm_level:f.storm_level,
    storm_text:stormSentence(f),rain_text:rainLine(f,o.mode)})),
   week_lines:o.period==='week'?lines.filter(l=>/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\w*: /.test(l)):[],
   warning:warningLine(data.warnings),
   footer:[o.mode==='bom'?'BOM forecast plus model guidance. Not a warning.':'Model guidance, not an official forecast. Not a warning.',
    'Storm wording describes the environment, not a probability.'],
   attribution:o.mode==='bom'?'Forecast and warnings © Bureau of Meteorology · Models via Open-Meteo (CC BY 4.0)':'Models via Open-Meteo (CC BY 4.0) · Warnings © Bureau of Meteorology'},
   caption:(head+' · '+issued+'\n'+(o.mode==='independent'?'Model guidance, not an official forecast. Not a warning.':'BOM forecast plus model guidance. Not a warning.')+'\nOfficial warnings: bom.gov.au/qld/warnings'+(o.hashtags?'\n\n'+[...tags,'#weather'].join(' '):'')),
   note:'Rendered on the phone at the chosen size. Review before sharing; nothing is posted automatically.'},
  publishing_note:'Review and edit before sharing. Nothing is posted automatically. Check the data terms (Open-Meteo free tier is non-commercial; BOM copyright) before public or commercial use.'};
}

// Assembles the data from the same sources the app already uses, through their existing reuse (glance and
// severe assessment 10 min, warnings 60 s, outlook only for the seven-day period), so generating a post adds
// no upstream requests beyond what opening the app does. Editing, copying and sharing happen on the device.
export async function briefingFor(opts,{place,glance,severe,warnings,outlook,nowMs=Date.now()}){
 const settle=async p=>{try{return await p();}catch(e){return {status:'unavailable',error:String(e?.message||e).slice(0,160)};}};
 const [g,s,w,o]=await Promise.all([settle(glance),settle(severe),settle(warnings),opts.period==='week'?settle(outlook):Promise.resolve(null)]);
 return composeBriefing({place,glance:g,severe:s,warnings:w,outlook:o,nowMs},opts);
}
