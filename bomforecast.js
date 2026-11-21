import { USER_AGENT } from './resilience.js';
import { regionOf, isTownArea } from './places.js';
// BOM's official town forecasts (product IDQ11295) and public district forecasts (IDQ10606).
// (IDQ11290, used before v0.17.0, is the coastal waters forecast and has no district wording.)
// www.bom.gov.au refuses automated requests, so these come from BOM's reg.bom.gov.au mirror of the
// same public products. Default BOM copyright terms apply: credit BOM, personal non-commercial use.
export const PRECIS_URL='https://reg.bom.gov.au/fwo/IDQ11295.xml';
export const DISTRICT_URL='https://reg.bom.gov.au/fwo/IDQ10606.xml';
// The app's areas and the BOM forecast town used for each. Mooloolah Valley has no forecast of its
// own, so it uses Nambour, the nearest listed town in a similar low-lying setting.
export const BOM_TOWNS=Object.freeze({
 toowoomba:{town:'Toowoomba'},brisbane:{town:'Brisbane'},
 mooloolah:{town:'Nambour',note:'No BOM forecast for Mooloolah Valley; Nambour is the nearest listed town.'},
 kingaroy:{town:'Kingaroy'},warwick:{town:'Warwick'}
});

const decode=s=>String(s??'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").trim();
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const element=(block,type)=>{const m=block.match(new RegExp('<element type="'+type+'"[^>]*>([^<]*)</element>'));return m?decode(m[1]):null;};
const text=(block,type)=>{const m=block.match(new RegExp('<text type="'+type+'"[^>]*>([^<]*)</text>'));return m?decode(m[1]):null;};
const num=v=>v===null||v===''||!Number.isFinite(Number(v))?null:Number(v);
const issued=(xml,tag)=>{const m=xml.match(new RegExp('<'+tag+'[^>]*>([^<]*)</'+tag+'>'));return m?m[1].trim():null;};

/** One town's forecast days from the precis XML, values exactly as BOM gives them. */
export function parsePrecis(xml,town){
 const area=xml.match(new RegExp('<area aac="([^"]+)" description="'+esc(town)+'" type="location" parent-aac="([^"]+)">([\\s\\S]*?)</area>'));
 if(!area)return null;
 const days=[];
 const re=/<forecast-period index="(\d+)" start-time-local="([^"]+)" end-time-local="([^"]+)"[^>]*>([\s\S]*?)<\/forecast-period>/g;
 let m;
 while((m=re.exec(area[3]))){
  const block=m[4],range=element(block,'precipitation_range');
  const parts=range?range.match(/(\d+(?:\.\d+)?)\s*to\s*(\d+(?:\.\d+)?)/):null;
  const precis=text(block,'precis');
  const chance=text(block,'probability_of_precipitation');
  days.push({
   index:Number(m[1]),date_aest:m[2].slice(0,10),start_local:m[2],end_local:m[3],
   precis,chance_of_rain_percent:chance?num(chance.replace('%','')):null,
   rain_range:range,rain_min_mm:parts?num(parts[1]):null,rain_max_mm:parts?num(parts[2]):null,
   min_c:num(element(block,'air_temperature_minimum')),max_c:num(element(block,'air_temperature_maximum')),
   icon_code:num(element(block,'forecast_icon_code')),storm_mentioned:/storm/i.test(precis||'')
  });
 }
 return {aac:area[1],district_aac:area[2],issued_local:issued(xml,'issue-time-local'),
  next_issue_local:issued(xml,'next-routine-issue-time-local'),days};
}

/** The district's worded forecast for each day, where the district product has one, with the product's own issue time. */
export function parseDistrict(xml,aac){
 const area=xml.match(new RegExp('<area aac="'+esc(aac)+'" description="([^"]+)"[^>]*>([\\s\\S]*?)</area>'));
 if(!area)return null;
 const out={name:decode(area[1]),issued_local:issued(xml,'issue-time-local'),days:{}};
 const re=/<forecast-period[^>]*start-time-local="([^"]+)"[^>]*>([\s\S]*?)<\/forecast-period>/g;
 let m;
 while((m=re.exec(area[2]))){
  const words=text(m[2],'forecast');
  if(words)out.days[m[1].slice(0,10)]=words;
 }
 return out;
}

// Thunderstorm wording, exactly as BOM wrote it. Only the presence of the word is detected; BOM's own
// sentence (with any area or time it names) is kept verbatim and never rephrased or strengthened.
const STORM_WORD=/thunder|storm/i;
export const stormSentences=text=>String(text??'').split(/(?<=[.!?])\s+/).map(x=>x.trim()).filter(x=>x&&STORM_WORD.test(x));
/**
 * Source-aware thunderstorm status for one day: the town forecast and the district forecast separately.
 * status: 'mentioned' | 'not_mentioned' | 'unavailable'. "not_mentioned" means only that BOM's wording
 * does not mention thunderstorms; it never means thunderstorms cannot occur.
 */
export function stormSources({town,precis,townIssued,district,districtText,districtIssued,districtChecked}){
 const townStatus=precis===null||precis===undefined||precis===''?'unavailable':STORM_WORD.test(precis)?'mentioned':'not_mentioned';
 const districtStatus=!districtChecked||!districtText?'unavailable':STORM_WORD.test(districtText)?'mentioned':'not_mentioned';
 return {
  town:{status:townStatus,source:'BOM town forecast (IDQ11295)',place:town||null,text:precis??null,issued_local:townIssued||null},
  district:{status:districtStatus,source:'BOM public district forecast (IDQ10606)',place:district||null,
   text:districtText??null,storm_sentences:districtStatus==='mentioned'?stormSentences(districtText):[],issued_local:districtIssued||null,
   reason:districtStatus==='unavailable'?(!districtChecked?'District forecast could not be retrieved.':'District forecast has no wording for this day.'):null}
 };
}

async function getXml(url){
 let last;
 for(let attempt=0;attempt<2;attempt++){
  try{
   const res=await fetch(url,{headers:{accept:'application/xml','user-agent':USER_AGENT},
     signal:AbortSignal.timeout(9000),cf:{cacheEverything:true,cacheTtl:900}});
   if(!res.ok)throw new Error('BOM HTTP '+res.status);
   const xml=await res.text();
   if(xml.length>3_000_000)throw new Error('BOM response too large');
   if(!xml.includes('<product'))throw new Error('Not a BOM forecast product');
   return xml;
  }catch(e){last=e;}
 }
 throw last;
}

export async function bomForecast({area='toowoomba'}={}){
 const checked_utc=new Date().toISOString(),place=BOM_TOWNS[area]??(isTownArea(area)?{town:regionOf(area).town}:null);
 if(!place)return {status:'invalid_area',valid_areas:Object.keys(BOM_TOWNS),note:'Any Queensland BOM forecast town is also accepted as q:<town id> (see /api/places).'};
 const official_page='https://www.bom.gov.au/places/qld/'+place.town.toLowerCase().replace(/\s+/g,'-')+'/forecast/';
 let precis;
 try{
  precis=parsePrecis(await getXml(PRECIS_URL),place.town);
  if(!precis||!precis.days.length)throw new Error(place.town+' not found in the BOM town forecasts');
 }catch(e){
  return {status:'unavailable',checked_utc,town:place.town,official_page,reason:String(e.message||e).slice(0,160),
   note:'BOM forecast unavailable here. Open the official BOM page; missing data is not fine weather.'};
 }
 let district=null,districtError=null;
 try{district=parseDistrict(await getXml(DISTRICT_URL),precis.district_aac);if(!district)districtError='District '+precis.district_aac+' not found in the BOM district forecasts';}
 catch(e){districtError=String(e.message||e).slice(0,160);}
 return {
  status:'ok',checked_utc,source:'Bureau of Meteorology',town:place.town,town_note:place.note||null,
  issued_local:precis.issued_local,next_issue_local:precis.next_issue_local,aac:precis.aac,district_aac:precis.district_aac,district:district?.name||null,
  district_issued_local:district?.issued_local||null,district_status:district?'ok':'unavailable',district_reason:districtError,
  // storm_mentioned stays the town précis only (archived and verified as BOM's baseline); storm_sources adds the district.
  days:precis.days.map(d=>{const district_text=district?.days?.[d.date_aest]||null;
   return {...d,district_text,storm_sources:stormSources({town:place.town,precis:d.precis,townIssued:precis.issued_local,
    district:district?.name||null,districtText:district_text,districtIssued:district?.issued_local||null,districtChecked:!!district})};}),
  official_page,
  note:'Official BOM forecast, retrieved automatically. Warnings take priority: check BOM warnings during severe weather.',
  attribution:'Forecast © Commonwealth of Australia, Bureau of Meteorology.'
 };
}
