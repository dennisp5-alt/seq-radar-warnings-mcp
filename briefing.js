// Daily Forecast Briefing and Social Media Publishing (Stage 3D, for review).
// A deterministic, source-aware template system: every sentence comes from data the app already shows (the
// four-model guidance, the BOM town and district forecasts, BOM warnings and the experimental storm
// environment), with its source attributed. No paid AI service and no automatic posting.
// Safeguards are built into the templates, not left to the writer:
//   - storm wording describes the environment, never a probability, and never exceeds the evidence;
//   - a chance of rain is quoted only from BOM; model agreement is described in words ("two of four models");
//   - independent guidance is labelled as operational model guidance, never as the private shadow engine;
//   - experimental assessments are never called warnings; official warnings are attributed to BOM.
import { technicalText } from './technical-briefing.js';
// Brand option key 'seq' is kept for compatibility with existing app settings; its label is the new product name.
const BRANDS=Object.freeze({seq:'Weather Recon Australia',stormdesk:'StormDesk',none:null});
export const FORMATS=Object.freeze(['short','detailed','bulletin','comparison','technical','technical_comparison']);
export const PERIODS=Object.freeze(['today','tomorrow','next48','week']);
export const GRAPHIC_SIZES=Object.freeze([[1080,1080],[1080,1350],[1080,1920]]); // drawn on the phone (BriefingCard.kt)
export const PERIOD_LABELS=Object.freeze({today:'Today',tomorrow:'Tomorrow',next48:'Next 48 hours (rolling)',week:'Seven days'});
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

// Pure: the facts for one day, from the glance day section, the severe daily record and the glance hourly rows.
// Independent mode takes nothing from BOM: its explanation is glance's model-only explanation_independent.
export function dayFacts(day,{severeDaily=[],mode='independent',hourly=[],todayAest=null}={}){
 if(!day||!day.date_aest)return null;
 const sv=severeDaily.find(d=>d.date_aest===day.date_aest)||null;
 const dev=sv?.levels?.development??null,org=sv?.levels?.organised??null;
 const t=day.temperature||{},b=day.bom||{};
 // Remaining-day forecast: today's figures start at the current hour, not 06:00.
 const from=day.valid_from_aest||null;
 const remaining=!!(from&&from.slice(0,10)===day.date_aest&&from>day.date_aest+'T06:00'&&(todayAest===null||day.date_aest===todayAest));
 // Overnight minimum from the model medians (midnight to 9 am), only when every one of those hours is present.
 const night=hourly.filter(r=>r.time_aest>=day.date_aest+'T00:00'&&r.time_aest<=day.date_aest+'T09:00');
 const model_min=night.length===10&&night.every(r=>r.models>0&&Number.isFinite(r.temp_c))?Math.min(...night.map(r=>r.temp_c)):null;
 const amounts=(day.rain?.detail||'').match(/Amounts ([\d.]+(?:–[\d.]+)? mm)/)?.[1]||null;
 return {date:day.date_aest,label:day.label||dayName(day.date_aest),remaining,remaining_from:remaining?from:null,
  model_max:Number.isFinite(t.model_max)?t.model_max:null,model_min,bom_min:t.bom_min??null,bom_max:t.bom_max??null,
  conditions:clean(day.conditions),model_rain:clean(day.rain?.models),model_rain_short:clean(day.rain?.models).replace(/\s*\([^)]*\)/g,''),model_rain_amounts:amounts,
  bom_rain_chance:b.chance_of_rain_percent??null,bom_rain_range:b.rain_range??null,
  // After BOM's afternoon issue today's précis can be absent; the town forecast text is the same product.
  bom_precis:clean(b.precis||b.storm_sources?.town?.text||''),bom_storm:b.storm_mentioned===true,wind:clean(day.wind?.text),gust_note:clean(day.wind?.gust_note),
  storm_level:dev,organised_level:org,storm_period:sv?.main_period?.label||null,storm_where:(sv?.where||[]).slice(0,3),storm_hours:sv?.hours_covered??null,
  storm_available:!!sv,explanation:clean(mode==='independent'?day.explanation_independent:day.explanation),mode};
}
// Pure: storm sentence. Never stronger than the environment class; never a probability; timing qualified.
export function stormSentence(f,{emoji=false}={}){
 if(!f.storm_available||f.storm_level===null||f.storm_level===undefined)return 'Storm environment assessment unavailable.';
 let s=STORM_WORDS[Math.max(0,Math.min(3,f.storm_level))];
 if(f.storm_level>=2&&ORGANISED_WORDS[f.organised_level])s+=' '+ORGANISED_WORDS[f.organised_level];
 if(f.storm_level>=1&&f.storm_period){const p=f.storm_period.replace(/^\w{3} /,'').toLowerCase();s+=', mainly in the '+(/\)$/.test(p)?p.replace(/\)$/,'; timing uncertain)'):p+' (timing uncertain)');}
 return (emoji&&f.storm_level>=1?E.storm+' ':'')+s+'.';
}
const validity=f=>f.remaining?f.label+', rest of the day from '+clock(f.remaining_from):f.label+', full day';
function tempLine(f,mode){
 if(mode==='bom'&&f.bom_max!==null)return (f.bom_min!==null?'Min '+deg(f.bom_min)+', max '+deg(f.bom_max):'Max '+deg(f.bom_max))+' (BOM)';
 const bits=[];
 if(f.model_min!==null)bits.push('overnight low around '+deg(f.model_min));
 if(f.model_max!==null)bits.push((f.remaining?'highest remaining around ':'max around ')+deg(f.model_max));
 return bits.length?cap(bits.join(', '))+' (model guidance)':null;
}
const cap=s=>s?s[0].toUpperCase()+s.slice(1):s;
function rainLine(f,mode,{short=false}={}){
 const parts=[];
 if(mode==='bom'&&f.bom_rain_chance!==null)parts.push('BOM: '+f.bom_rain_chance+'% chance of rain'+(f.bom_rain_range?', '+f.bom_rain_range:''));
 const m=short?f.model_rain_short:f.model_rain;
 if(m)parts.push('Models: '+lc(noDot(m))+(f.model_rain_amounts?' (model amounts '+f.model_rain_amounts+')':''));
 return parts.length?parts.join('. ')+'.':'Rain guidance unavailable.';
}
const at=(iso,nowMs)=>{const t=Date.parse(iso??'');return Number.isFinite(t)?clock(new Date(t+36e6).toISOString().slice(0,16)):null;};
// Pure: the official-warnings line. Attributed to BOM; never an all-clear. Every fact is kept together:
// a confirmed local warning stays first even when another source failed; a feed that was not checked, or only
// partly checked, is said to be so alongside any possible regional match. Names the place and the check time.
export function warningLine(w,{place='this area',nowMs=Date.now()}={}){
 const checked=w?.checked_utc?at(w.checked_utc,nowMs):null;
 const age=w?.checked_utc?Math.round((nowMs-Date.parse(w.checked_utc))/60000):null;
 const when=checked?' Checked '+checked+(age!==null&&age>15?' ('+age+' min ago)':'')+'.':'';
 const local=w?.local_active??0,regional=w?.regional_active??0;
 const ok=w?.feed_ok===true&&w?.status!=='unavailable';
 const partial=ok&&String(w.status).startsWith('partial');
 const failedNote=!ok?' Other BOM warning sources couldn’t be checked.':partial?' Some BOM warning sources couldn’t be checked.':'';
 const titles=(w?.warnings||[]).filter(x=>x.active!==false&&['inside_official_polygon','council_area_includes_place','town_named'].includes(x.relevance)).map(x=>clean(x.title).replace(/^\d+\/\d+:\d+ EST /,'')).slice(0,2);
 const regionalLine='A regional warning may apply to '+place+'; check BOM for the official area.';
 if(local>0)return 'Official BOM warning current for '+place+': '+(titles.join('; ')||'see bom.gov.au')+'. Follow BOM and emergency services advice.'+failedNote+(regional>0?' '+regionalLine:'')+when;
 if(!ok)return 'BOM warnings could not be checked just now. Always check bom.gov.au/qld/warnings.';
 if(partial&&regional>0)return 'Some BOM warning sources couldn’t be checked. '+regionalLine+when;
 if(regional>0)return regionalLine+when;
 if(partial)return 'Some BOM warning sources couldn’t be checked; none of those checked matched '+place+'. Check bom.gov.au/qld/warnings.'+when;
 return 'No BOM warning matched '+place+'. Warnings can be issued at short notice: check bom.gov.au/qld/warnings.'+when;
}
const GLANCE_NAMES=['ECMWF','GFS','ICON','UKMO'];
const modelNames=g=>{const n=(g?.models||[]).map(m=>String(m.label||m.model).split(' ')[0]);return n.length?n:GLANCE_NAMES;};
function sourceLine(mode,names){
 const list=and(names);
 return mode==='bom'
  ?'Sources: BOM forecasts and warnings (© Bureau of Meteorology); independent model guidance from '+list+' via Open-Meteo (CC BY 4.0).'
  :'Independent guidance from operational models ('+list+' via Open-Meteo, CC BY 4.0), not an official forecast. Warnings © Bureau of Meteorology.';
}
const disclaimer='Storm wording describes the forecast environment, not a probability. For official forecasts and warnings, see the Bureau of Meteorology.';
const OUTLOOK_LABEL={ecmwf_ifs025:'ECMWF',ncep_gfs_seamless:'GFS',dwd_icon_global:'ICON'};

// Pure: seven-day lines. Model ranges use only values that exist (no Infinity, NaN or invented zero); BOM lines
// only in BOM mode and only from BOM's own seven-day town forecast.
export function weekLines(outlook,bomDays,mode){
 const out=[],ds=(outlook?.days||[]).slice(0,7);
 const used=new Set();
 for(const d of ds){
  const ms=(d.models||[]).filter(m=>m.status==='ok');
  const mx=ms.map(m=>m.max_c).filter(Number.isFinite),mn=ms.map(m=>m.min_c).filter(Number.isFinite),rn=ms.map(m=>m.rain_mm).filter(Number.isFinite);
  ms.forEach(m=>used.add(OUTLOOK_LABEL[m.model]||m.model));
  const name=dayName(d.date_aest).split(' ')[0]+':';
  const bits=[];
  if(mx.length)bits.push('max '+(Math.round(Math.min(...mx))===Math.round(Math.max(...mx))?Math.round(mx[0]):Math.round(Math.min(...mx))+'–'+Math.round(Math.max(...mx)))+'°C');
  if(mn.length)bits.push('min '+(Math.round(Math.min(...mn))===Math.round(Math.max(...mn))?Math.round(mn[0]):Math.round(Math.min(...mn))+'–'+Math.round(Math.max(...mn)))+'°C');
  if(rn.length){const wet=rn.filter(x=>x>=1).length;bits.push(wet?wet+' of '+rn.length+' models '+(wet===1?'shows':'show')+' rain (up to '+Math.round(Math.max(...rn))+' mm)':'models mostly dry');}
  const bom=mode==='bom'?(bomDays||[]).find(b=>b.date_aest===d.date_aest):null;
  const bomBit=bom?' · BOM: '+[bom.precis?noDot(clean(bom.precis)):null,Number.isFinite(bom.min_c)?'min '+Math.round(bom.min_c)+'°C':null,Number.isFinite(bom.max_c)?'max '+Math.round(bom.max_c)+'°C':null,Number.isFinite(bom.chance_of_rain_percent)?bom.chance_of_rain_percent+'% chance of rain':null].filter(Boolean).join(', '):'';
  if(!bits.length&&!bomBit)continue;
  out.push(name+' '+(bits.length?'models '+bits.join(', '):'model guidance unavailable')+bomBit);
 }
 return {lines:out,models:[...used]};
}
// Pure: the rolling 48 hours from the glance hourly medians, rain and storm periods. Reports its actual coverage:
// figures describe only the hours with model data, and nothing is said about the hours without it.
export function rolling48(g){
 const all=g.hourly||[];
 const rows=all.filter(r=>r.models>0);
 if(!rows.length)return null;
 const temps=rows.filter(r=>Number.isFinite(r.temp_c));
 const hi=temps.length?temps.reduce((a,b)=>b.temp_c>a.temp_c?b:a):null,lo=temps.length?temps.reduce((a,b)=>b.temp_c<a.temp_c?b:a):null;
 const gusts=rows.map(r=>r.gust_kmh).filter(Number.isFinite);
 const when=r=>new Date(Date.parse(r.time_aest.slice(0,10)+'T00:00:00Z')).toLocaleDateString('en-AU',{weekday:'short',timeZone:'UTC'})+' '+clock(r.time_aest);
 // Covered spans (consecutive hours with data).
 const spans=[];let cur=null;
 for(const r of all){if(r.models>0){if(cur)cur.last=r;else{cur={first:r,last:r};spans.push(cur);}}else cur=null;}
 const spanLabel=sp=>sp.first===sp.last?when(sp.first):when(sp.first)+'–'+clock(addHour(sp.last.time_aest));
 const fewModels=rows.filter(r=>r.models<2).length;
 const first=all[0].time_aest,last=all[all.length-1].time_aest;
 return {from:first,to:last,hours:all.length,covered_hours:rows.length,complete:rows.length===all.length,covered_spans:spans.map(spanLabel),
  hours_with_one_model:fewModels,
  high:hi?{c:Math.round(hi.temp_c),at:when(hi)}:null,low:lo&&lo!==hi?{c:Math.round(lo.temp_c),at:when(lo)}:null,gust_max:gusts.length?Math.round(Math.max(...gusts)):null,
  rain:(g.rain_periods||[]).map(p=>p.label+' ('+p.max_models+' models'+(p.rain_mm_range?', '+p.rain_mm_range[0]+'–'+p.rain_mm_range[1]+' mm':'')+')'),
  storms:(g.storm_periods||[]).map(p=>p.label+' ('+p.max_models+' models with instability and rain)'),
  window_label:when({time_aest:first})+' to '+when({time_aest:last})};
}
const addHour=t=>new Date(Date.parse(t+':00Z')+3600e3).toISOString().slice(0,16);

// Pure: compose one post. data: {place, glance, severe, warnings, outlook, bom, technical, nowMs}.
export function composeBriefing(data,opts={}){
 const o={period:'today',mode:'independent',format:'short',emoji:false,hashtags:true,brand:'seq',detail:'compact',...opts};
 if(!FORMATS.includes(o.format))o.format='short';if(!PERIODS.includes(o.period))o.period='today';if(!['independent','bom'].includes(o.mode))o.mode='independent';
 // The comparison formats set independent guidance beside BOM, so they are always labelled as including BOM.
 if(o.format==='comparison'||o.format==='technical_comparison')o.mode='bom';
 const g=data.glance||{},place=data.place||{id:'toowoomba',label:'Toowoomba'};
 const nowMs=data.nowMs??Date.now();
 const glanceOk=g.status==='ok'||g.status==='partial';
 const sd=data.severe?.status&&data.severe.status!=='unavailable'?(data.severe.daily||[]):[];
 const dayList=o.period==='today'?[g.today]:o.period==='tomorrow'?[g.tomorrow]:o.period==='next48'?[g.today,g.tomorrow]:[];
 const facts=glanceOk?dayList.map(d=>dayFacts(d,{severeDaily:sd,mode:o.mode,hourly:g.hourly||[],todayAest:g.today_aest??null})).filter(Boolean):[];
 const r48=o.period==='next48'&&glanceOk?rolling48(g):null;
 const wk=o.period==='week'?weekLines(data.outlook,data.bom?.days||[],o.mode):null;
 const hasData=o.period==='week'?wk.lines.length>0:facts.length>0;
 const brand=BRANDS[o.brand]??null;
 const issued=new Date(nowMs).toLocaleString('en-AU',{weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit',timeZone:'Australia/Brisbane'})+' AEST';
 const tech=o.format==='technical'||o.format==='technical_comparison';
 const head=(brand?brand+' · ':'')+place.label+(o.format==='bulletin'?' weather bulletin':tech?' technical forecast briefing':o.format==='comparison'?': independent guidance and BOM':' weather');
 const tags=HASHTAGS[place.id]||['#QLDweather'];
 const wl=warningLine(data.warnings,{place:place.label,nowMs});
 const names=o.period==='week'?(wk.models.length?wk.models:['ECMWF','GFS','ICON']):modelNames(g);
 // No forecast data: say so plainly; no generic weather conclusion and no image card.
 if(!hasData){
  const body=[head,'Issued '+issued,'','Forecast data for '+place.label+' is unavailable right now, so no forecast has been generated.','',wl].join('\n');
  return {status:'no_forecast_data',options:o,place:{id:place.id,label:place.label},issued_aest:issued,text:body,text_without_hashtags:body,hashtags:[],characters:body.length,
   sources:{glance:g.status??'unavailable',severe:data.severe?.status??'unavailable',warnings:data.warnings?.status??'unavailable',outlook:data.outlook?.status??null},
   graphic:{status:'unavailable',sizes:GRAPHIC_SIZES.map(([w,h])=>w+'x'+h),fields:null,note:'No image without forecast data.'},publishing_note:'Nothing to publish.'};
 }
 const lines=[];const em=k=>o.emoji?E[k]+' ':'';
 lines.push(head);lines.push('Issued '+issued+(o.mode==='independent'?' · Independent model guidance':' · Includes BOM forecast'));
 if(g.status==='partial'&&o.period!=='week')lines.push('Note: '+(g.models||[]).length+' of '+(g.models_expected||4)+' models available, or some from ensemble fallbacks.');
 if(o.period==='week'){
  lines.push('Seven-day outlook ('+and(names)+(o.mode==='bom'?', with BOM\'s seven-day town forecast':'')+'):');
  for(const l of wk.lines)lines.push(l);
  lines.push('Day-by-day spread of '+names.length+' models; later days are less certain.'+(o.mode==='bom'&&!(data.bom?.days||[]).length?' BOM\'s seven-day forecast was unavailable.':''));
 }
 if(r48){
  lines.push('');lines.push('Next 48 hours ('+r48.window_label+', model guidance):');
  const inCov=r48.complete?'':' in the covered hours';
  if(!r48.complete)lines.push('Model data covers '+r48.covered_hours+' of '+r48.hours+' hours ('+r48.covered_spans.join('; ')+'). Nothing is inferred for the '+(r48.hours-r48.covered_hours)+' hours without data.');
  if(r48.hours_with_one_model)lines.push(r48.hours_with_one_model+' covered hour'+(r48.hours_with_one_model===1?' has':'s have')+' only one model, so agreement cannot be judged there.');
  lines.push([r48.high?(r48.low?'Highest':'Temperature')+' around '+r48.high.c+'°C ('+r48.high.at+')':null,r48.low?'lowest around '+r48.low.c+'°C ('+r48.low.at+')':null,r48.gust_max!==null?'modelled gusts to '+r48.gust_max+' km/h':null].filter(Boolean).join(', ')+inCov+'.');
  if(r48.rain.length)lines.push('Rain periods where models agree'+inCov+': '+r48.rain.join('; ')+'.');
  else if(r48.complete)lines.push('No period where at least two models agree on rain.');
  else lines.push('No rain agreement found'+inCov+'; the missing hours are not assessed.');
  if(r48.storms.length)lines.push('Storm ingredients (instability with rain)'+inCov+': '+r48.storms.join('; ')+'; timing uncertain.');
 }
 for(const f of facts){
  if(facts.length>1||o.format!=='short')lines.push('');
  if(tech)continue; // the technical body below carries the day detail
  lines.push(validity(f)+':');
  const tl=tempLine(f,o.mode),st=stormSentence(f,{emoji:o.emoji});
  if(o.format==='short'){
   lines.push([em('cloud')+(f.conditions||'Conditions mixed')+'.',tl?em('temp')+tl+'.':null,em('rain')+rainLine(f,o.mode,{short:true}),st].filter(Boolean).join(' '));
   continue;
  }
  if(o.format==='comparison'){
   lines.push('Independent guidance: '+[noDot(f.conditions),f.model_max!==null?'max around '+deg(f.model_max):null,f.model_rain?lc(noDot(f.model_rain)):null].filter(Boolean).join('; ')+'.');
   lines.push('BOM: '+[f.bom_precis?'“'+f.bom_precis+'”':'forecast unavailable',f.bom_max!==null?'max '+deg(f.bom_max):null,f.bom_rain_chance!==null?f.bom_rain_chance+'% chance of rain':null].filter(Boolean).join('; ')+'.');
   lines.push('Storm environment (experimental): '+st);
   continue;
  }
  lines.push(em('cloud')+(f.conditions||'Conditions mixed')+'.');
  if(tl)lines.push(em('temp')+tl+'.');
  lines.push(em('rain')+rainLine(f,o.mode));
  if(f.wind)lines.push(em('wind')+f.wind+(f.gust_note?' '+f.gust_note:''));
  lines.push(st+(f.storm_where.length&&f.storm_level>=1?' Strongest signal in the sampled area near '+and(f.storm_where)+'.':''));
  if(o.mode==='bom'&&f.bom_precis)lines.push('BOM town forecast: “'+f.bom_precis+'”');
  if(o.format==='bulletin'&&f.explanation)lines.push(f.explanation);
 }
 if(tech){
  lines.push('');
  if(data.technical)lines.push(technicalText(data.technical,{mode:o.mode,bomDays:facts,comparison:o.format==='technical_comparison',warningLine:wl,detail:o.detail==='full'?'full':'compact'}));
  else lines.push('Technical data unavailable right now.');
 }
 lines.push('');
 lines.push((o.emoji?E.warn+' ':'')+wl);
 if(o.format!=='short'){lines.push(disclaimer);lines.push(sourceLine(o.mode,names));}
 else lines.push((o.mode==='bom'?'BOM forecast plus model guidance ('+and(names)+')':'Model guidance ('+and(names)+'), not an official forecast')+'. Not a warning. Data: Open-Meteo (CC BY 4.0), BOM.');
 const body=lines.join('\n').replace(/\n{3,}/g,'\n\n').trim();
 const text=o.hashtags?body+'\n\n'+tags.join(' '):body;
 return {status:'ok',options:o,place:{id:place.id,label:place.label},issued_aest:issued,
  text,text_without_hashtags:body,hashtags:tags,characters:text.length,models_used:names,
  sources:{glance:g.status??'unavailable',severe:data.severe?.status??'unavailable',warnings:data.warnings?.status??'unavailable',warnings_checked_utc:data.warnings?.checked_utc??null,outlook:data.outlook?.status??null,bom_week:o.period==='week'&&o.mode==='bom'?(data.bom?.status??'unavailable'):null},
  ...(tech&&data.technical?{technical:data.technical}:{}),
  safeguards:['storm wording = environment class, not a probability; timing qualified','chance of rain quoted from BOM only','independent = operational model guidance, labelled; no BOM input; shadow engine not used','experimental assessment never called a warning','warnings attributed to BOM; never an all-clear; unchecked feed said so','missing values omitted, never invented'],
  // Image card (rendered on the phone; nothing is rendered here). A card is seen without the post text, so it
  // carries its own issue time, validity, labels, warning line and attribution.
  graphic:{status:'fields_ready',sizes:GRAPHIC_SIZES.map(([w,h])=>w+'x'+h),fields:{
   // A 48-hour card shows today and tomorrow only; it says so rather than claim the rolling window.
   brand,place:place.label,issued,mode_label:(o.mode==='independent'?'Independent model guidance':'Includes BOM forecast')+(o.period==='next48'?' · today and tomorrow only (not the full rolling 48 hours)':''),
   period_coverage:o.period==='next48'?'today_and_tomorrow_only':o.period,
   days:facts.map(f=>({label:validity(f),max:o.mode==='bom'&&f.bom_max!==null?f.bom_max:f.model_max,min:o.mode==='bom'?f.bom_min:f.model_min,
    temp_source:o.mode==='bom'&&f.bom_max!==null?'BOM':(f.remaining?'model guidance, rest of day':'model guidance'),conditions:f.conditions,storm_level:f.storm_level,
    storm_text:stormSentence(f),rain_text:rainLine(f,o.mode,{short:true})})),
   week_lines:wk?wk.lines:[],
   warning:wl,
   footer:[o.mode==='bom'?'BOM forecast plus model guidance. Not a warning.':'Model guidance, not an official forecast. Not a warning.',
    'Storm wording describes the environment, not a probability.'],
   attribution:(o.mode==='bom'?'Forecast and warnings © Bureau of Meteorology · Models ('+and(names)+') via Open-Meteo (CC BY 4.0)':'Models ('+and(names)+') via Open-Meteo (CC BY 4.0) · Warnings © Bureau of Meteorology')},
   caption:(head+' · '+issued+'\n'+(o.mode==='independent'?'Model guidance, not an official forecast. Not a warning.':'BOM forecast plus model guidance. Not a warning.')+'\nOfficial warnings: bom.gov.au/qld/warnings'+(o.hashtags?'\n\n'+[...tags,'#weather'].join(' '):'')),
   note:'Rendered on the phone at the chosen size. Review before sharing; nothing is posted automatically.'},
  publishing_note:'Review and edit before sharing. Nothing is posted automatically. Check the data terms (Open-Meteo free tier is non-commercial; BOM copyright) before public or commercial use.'};
}

// Assembles the data from the same sources the app already uses, through their existing reuse (glance and
// severe assessment 10 min, warnings 60 s, outlook and BOM seven-day only for the week period, technical data
// only for technical formats), so generating a post adds no upstream requests beyond what opening the app does.
// A source that throws comes back as {status:'unavailable'} and is treated as unavailable everywhere.
export async function briefingFor(opts,{place,glance,severe,warnings,outlook,bom,technical,nowMs=Date.now()}){
 const settle=async p=>{try{return await p();}catch(e){return {status:'unavailable',error:String(e?.message||e).slice(0,160)};}};
 const week=opts.period==='week',tech=opts.format==='technical'||opts.format==='technical_comparison';
 const bomNeeded=week&&(opts.mode==='bom'||opts.format==='comparison'||opts.format==='technical_comparison');
 const [g,s,w,o,b]=await Promise.all([settle(glance),settle(severe),settle(warnings),week&&outlook?settle(outlook):null,bomNeeded&&bom?settle(bom):null]);
 const t=tech&&technical?await settle(()=>technical({warnings:w,outlook:o,period:opts.period||'today'})):null;
 return composeBriefing({place,glance:g,severe:s,warnings:w,outlook:o,bom:b,technical:t&&t.status!=='unavailable'?t:null,nowMs},opts);
}
