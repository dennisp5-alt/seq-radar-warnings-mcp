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

/** The district's worded forecast for each day, where the district product has one. */
export function parseDistrict(xml,aac){
 const area=xml.match(new RegExp('<area aac="'+esc(aac)+'" description="([^"]+)"[^>]*>([\\s\\S]*?)</area>'));
 if(!area)return null;
 const out={name:decode(area[1]),days:{}};
 const re=/<forecast-period[^>]*start-time-local="([^"]+)"[^>]*>([\s\S]*?)<\/forecast-period>/g;
 let m;
 while((m=re.exec(area[2]))){
  const words=text(m[2],'forecast');
  if(words)out.days[m[1].slice(0,10)]=words;
 }
 return out;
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
 let district=null;
 try{district=parseDistrict(await getXml(DISTRICT_URL),precis.district_aac);}catch{}
 return {
  status:'ok',checked_utc,source:'Bureau of Meteorology',town:place.town,town_note:place.note||null,
  issued_local:precis.issued_local,next_issue_local:precis.next_issue_local,aac:precis.aac,district_aac:precis.district_aac,district:district?.name||null,
  days:precis.days.map(d=>({...d,district_text:district?.days?.[d.date_aest]||null})),
  official_page,
  note:'Official BOM forecast, retrieved automatically. Warnings take priority: check BOM warnings during severe weather.',
  attribution:'Forecast © Commonwealth of Australia, Bureau of Meteorology.'
 };
}
