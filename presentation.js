// The Now screen's wording that the Android app builds on the phone (GlanceText.kt, SevereText.kt),
// reproduced here so read-only diagnostic tools can show what the app shows. Not a second forecast: these
// functions only format values the app already receives. Both implementations are held to the same test
// vectors (android-app/app/src/test/resources/fixtures/presentation-vectors.json), checked by the Node tests
// and by the Android unit tests, so a change on one side fails until the other matches.

export const WHY_DIFFERENT='Why these differ: the routine check looks at one grid point near the town, in ECMWF, GFS, ICON and UKMO, '+
 'for hours with both CAPE ≥ 500 J/kg and rain. The experimental assessment samples several places across the region and weighs '+
 'instability, shear and lift separately, so it can find supportive conditions the routine check does not. Neither says storms will or won\'t form.';

const ZONE_MS=10*3600000; // Australia/Brisbane, no daylight saving
const pad=n=>String(n).padStart(2,'0');
const local=ms=>{const d=new Date(ms+ZONE_MS);return {y:d.getUTCFullYear(),mo:d.getUTCMonth(),d:d.getUTCDate(),h:d.getUTCHours(),mi:d.getUTCMinutes(),wd:d.getUTCDay()};};
const WD=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const clock12=(h,mi)=>(h%12||12)+':'+pad(mi)+(h<12?' am':' pm');

/** GlanceText.issuedLine: "BOM Toowoomba town forecast · issued 11:43 am · 3 h ago" (weekday when not today). */
export function issuedLine(town,issuedLocal,nowMs){
 const t=Date.parse(issuedLocal??'');
 if(!issuedLocal||Number.isNaN(t))return null;
 const a=local(t),n=local(nowMs);
 const day=a.y===n.y&&a.mo===n.mo&&a.d===n.d?'':WD[a.wd]+' ';
 const mins=Math.max(0,Math.floor((nowMs-t)/60000));
 const age=mins<60?mins+' min ago':mins<48*60?Math.floor(mins/60)+' h ago':Math.floor(mins/1440)+' days ago';
 return 'BOM '+(town?town+' ':'')+'town forecast · issued '+day+clock12(a.h,a.mi)+' · '+age;
}

/** WeatherRepository.timeAest: "2:40 PM AEST" as the phone formats it, then am/pm lower-cased as the warnings line does. */
export const checkedAest=ms=>{if(!ms||ms<=0)return null;const a=local(ms);return clock12(a.h,a.mi)+' AEST';};

const LOCAL_RELEVANCE=new Set(['inside_official_polygon','council_area_includes_place','town_named']);
const POSSIBLE_RELEVANCE=new Set(['district_includes_place','possible_regional']);
const INACTIVE=/final|cancel|test|past_stated_expiry/i;
/** SevereScreen.warningItems + SevereText.banner: the warning feed as the phone classifies it. */
export function warningKind(payload){
 const feedOk=!!payload&&!String(payload.status||'').startsWith('unavailable')&&(!('feed_ok' in payload)||payload.feed_ok===true);
 if(!feedOk)return {kind:'feed_down',local:[],regional:[]};
 const items=(payload.warnings||[]).map(w=>{const regionalMatch=w.regional_screen==='possible_regional_match';
  return {title:w.title||'',issued_utc:w.issued_utc||'',validity:w.validity||'',regionalMatch,
   relevance:w.relevance||(regionalMatch?'possible_regional':null),active:typeof w.active==='boolean'?w.active:null};});
 const live=items.filter(it=>(it.active??(it.regionalMatch&&!INACTIVE.test(it.validity)))&&it.relevance!==null);
 const byIssued=(a,b)=>String(b.issued_utc).localeCompare(String(a.issued_utc));
 const localW=live.filter(it=>LOCAL_RELEVANCE.has(it.relevance)).sort(byIssued);
 const regional=live.filter(it=>POSSIBLE_RELEVANCE.has(it.relevance)).sort(byIssued);
 return {kind:localW.length?'local':regional.length?'regional':'none',local:localW,regional};
}

/** SevereText.warningStatusLine. */
export function warningStatusLine(kind,place,checked,cached){
 if(kind==='feed_down')return 'Official warnings: could not be checked. This is not an all-clear; check BOM warnings directly.';
 if(kind==='local')return 'Official warnings: a BOM warning includes '+place+' (see the banner above). It takes precedence.';
 if(kind==='regional')return 'Official warnings: a possible regional BOM warning; check whether it reaches '+place+'.';
 return 'Official warnings: none found for '+place+' in the BOM feeds'+(checked?' checked at '+checked:'')+(cached?' (saved data)':'')+
  '. A general chance of thunderstorms is not a warning, and no warning does not mean storms cannot develop.';
}

/** GlanceText.scalesLine. */
export function scalesLine(town,district,points){
 return 'Scales: '+[town?'BOM town forecast ('+town+')':null,district?'BOM district forecast (the whole '+district+' district)':null,
  'routine models (one grid point near '+(town??'the town')+', grids about 10–25 km)',
  points?.length?'experimental assessment ('+points.join(', ')+')':null].filter(Boolean).join('; ')+'. None is a forecast for a particular suburb or street.';
}

/** GlanceText.periodNow: a started experimental block reads "until 6 pm"; a finished one is dropped. */
export function periodNow(label,fromAest,toAest,nowAest){
 if(label===null||label===undefined)return null;
 if(!fromAest||!toAest||fromAest.length<16||toAest.length<16)return label;
 if(nowAest<fromAest)return label;
 if(nowAest>=toAest)return null;
 const h=Number(toAest.slice(11,13));
 if(!Number.isFinite(h))return label;
 return 'until '+(h===0?'midnight':h===12?'midday':((h+11)%12+1)+' '+(h<12?'am':'pm'));
}

const MODEL_PREFIX=/^(Models?|One model|Some models|No storm|Insufficient|Current model|Most models|ECMWF|GFS|ICON|UKMO)/;
/** GlanceText.stormSection: the Now screen's thunderstorm section, line for line. */
export function stormSection({bom=null,models=null,organisedLevel=null,period=null,activeWarnings=0,bomLines=[],modelsStatus=null,
 where=[],severeInsufficient=false,warningStatus=null,developmentLevel=null,place=null,scales=null}={}){
 const alert=activeWarnings>0?'A BOM warning in the feed matches this area. It takes precedence: check it now.':warningStatus;
 const alertStrong=activeWarnings>0||(warningStatus?.includes('warning includes')??false);
 const official=bomLines.length?bomLines:[bom??'BOM forecast unavailable.'];
 const modelLine=models===null?null:MODEL_PREFIX.test(models)?models:'Models: '+models;
 const whereText=where.length?' Most support near '+where.join(', ')+'.':'';
 const experimental=severeInsufficient?'Experimental regional assessment: insufficient model data for this day, so no class is given.':
  organisedLevel===null?null:
  organisedLevel>=2?'Experimental regional assessment: the environment could support organised severe storms'+(period?', mainly '+period:'')+'.'+whereText+' Exact location and timing remain uncertain.':
  organisedLevel===1?'Experimental regional assessment: some ingredients for organised storms, but not a strong setup'+(period?', mainly '+period:'')+'.'+whereText+' It describes the environment, not a chance of storms.':
  'Experimental regional assessment: little support for organised severe storms.';
 const routineWeak=modelsStatus==='limited'||modelsStatus==='instability_only';
 const supportive=!severeInsufficient&&((organisedLevel??0)>=1||(developmentLevel??0)>=1);
 const summary=routineWeak&&supportive?'Routine forecast models show limited agreement on thunderstorm development. The experimental regional assessment identifies '+
  'some supportive atmospheric conditions'+(period?', mainly '+period:'')+'. Isolated storms remain possible, but confidence in development'+(place?' at '+place:' here')+' is limited.':null;
 const why=routineWeak&&supportive?WHY_DIFFERENT:null;
 const shown=summary===null?[modelLine,experimental].filter(x=>x!==null):[];
 const details=[...(summary!==null?[modelLine,experimental].filter(x=>x!==null):[]),...[why,scales].filter(x=>x!==null)];
 return {alert,alert_strong:alertStrong,summary,official,shown,details};
}

/** The experimental day for the Now card, as GlanceCards.severeDay reads it from /api/severe. */
export function severeDayFor(severe,dateAest){
 // GlanceText.severeForDay: the entry whose valid period lies within that Brisbane day.
 const start=Date.parse(dateAest+'T00:00:00+10:00'),end=start+86400000;
 const d=(severe?.daily||[]).find(x=>{const f=Date.parse(x.valid_from_utc),t=Date.parse(x.valid_to_utc);
  return Number.isFinite(f)&&Number.isFinite(t)&&f<end&&t>start&&f>=start&&t<=end;});
 if(!d)return null;
 const lv=d.levels||{};
 return {date:d.date_aest,development:lv.development??null,organised:lv.organised??null,periodLabel:d.main_period?.label??null,
  where:d.where||[],insufficient:d.status==='insufficient_hours'||severe?.status==='insufficient_environmental_data',
  periodFrom:d.main_period?.from_aest??null,periodTo:d.main_period?.to_aest??null};
}
