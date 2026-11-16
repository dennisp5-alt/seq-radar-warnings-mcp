// Warning relevance for a selected place. Official CAP polygons decide when they are present and valid;
// otherwise a town named in the warning text, then regional keywords (a *possible* regional warning only).
// Never turns a keyword match into a claim that a place is inside a warning.
import {queenslandWarnings} from './feeds.js';
import {REGIONS as PLACES,regionOf,isTownArea,nearestTowns} from './places.js';

// BOM AMOC area codes seen in real CAP messages (15 Nov 2026): QLD_ME010 = Toowoomba council area,
// QLD_ME011 = Southern Downs, QLD_PW013 = Darling Downs and Granite Belt district, QLD_PW015 = Southeast
// Coast district. Codes not confirmed from real messages are left out rather than guessed.
const AREAS=Object.freeze({
 toowoomba:{place:'toowoomba',label:'Toowoomba',towns:['toowoomba'],council:['QLD_ME010'],district:{QLD_PW013:'Darling Downs and Granite Belt'},keywords:['darling downs','granite belt','upper condamine','oakey','wellcamp','warwick','southern downs','lockyer valley','gatton']},
 warwick:{place:'warwick',label:'Warwick',towns:['warwick'],council:['QLD_ME011'],district:{QLD_PW013:'Darling Downs and Granite Belt'},keywords:['southern downs','stanthorpe','killarney','allora','granite belt','darling downs','upper condamine']},
 brisbane:{place:'brisbane',label:'Brisbane',towns:['brisbane'],council:[],district:{QLD_PW015:'Southeast Coast'},keywords:['moreton bay','ipswich','logan','redlands','southeast coast','south east coast','southeast queensland']},
 sunshine:{place:'mooloolah',label:'Mooloolah',towns:['mooloolah','sunshine coast'],council:[],district:{QLD_PW015:'Southeast Coast'},keywords:['maroochydore','caloundra','noosa','gympie','southeast coast','south east coast']},
 kingaroy:{place:'kingaroy',label:'Kingaroy',towns:['kingaroy'],council:[],district:{},keywords:['south burnett','burnett','nanango','wondai','darling downs']}
});
// Relevance kinds: the first set counts as covering the place; the second only as possibly relevant.
export const LOCAL_RELEVANCE=Object.freeze(['inside_official_polygon','council_area_includes_place','town_named']);
export const POSSIBLE_RELEVANCE=Object.freeze(['district_includes_place','possible_regional']);
const norm=t=>String(t||'').toLowerCase().replace(/\s+/g,' ').trim();

// A CAP polygon "lat,lon lat,lon …" as [[lat,lon]…], or null if it is not a usable closed ring in Australia.
export function parsePolygon(text){
 const pts=String(text||'').trim().split(/\s+/).map(p=>p.split(',').map(Number)).filter(p=>p.length===2&&p.every(Number.isFinite));
 if(pts.length<4)return null;
 if(!pts.every(([la,lo])=>la>=-45&&la<=-9&&lo>=110&&lo<=155))return null;
 const [a,b]=[pts[0],pts[pts.length-1]];
 if(Math.abs(a[0]-b[0])>1e-4||Math.abs(a[1]-b[1])>1e-4)return null;
 return pts;
}
export function pointInPolygon(lat,lon,poly){
 let inside=false;
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const [yi,xi]=poly[i],[yj,xj]=poly[j];
  if(((yi>lat)!==(yj>lat))&&(lon<(xj-xi)*(lat-yi)/(yj-yi)+xi))inside=!inside;
 }
 return inside;
}
// Same warning product across issues: issue-time prefix and issue words removed.
export function warningKey(w){
 return norm(w.title).replace(/^\d{1,2}\/\d{1,2}:\d{2}\s*[a-z]{3,4}\s*/,'').replace(/\b(initial|final|updated?|renewal|revised|cancellation|cancelled|minor|moderate|major)\b/g,'').replace(/\s+/g,' ').trim()+'|'+(w.source||'');
}
const INACTIVE=/final|cancel|past_stated_expiry|test_or_exercise/;
// Warning matching for a BOM forecast town (Phase 9): the town and BOM towns within 25 km named in the text,
// its BOM forecast district code, and the district name as a regional keyword. No council codes (not
// confirmed for most of Queensland), so polygons, then towns, then the district decide.
export function warningConfig(area){
 if(Object.hasOwn(AREAS,area))return AREAS[area];
 if(!isTownArea(area))return null;
 const p=regionOf(area);
 const near=nearestTowns(p.latitude,p.longitude,{limit:6,maxKm:25}).map(t=>norm(t.name));
 return {place:area,label:p.name,position:{latitude:p.latitude,longitude:p.longitude},whole_words:true,
  towns:[...new Set([norm(p.town),...near])],council:[],district:p.district_aac&&p.district?{[p.district_aac]:p.district}:{},
  keywords:p.district?[norm(p.district)]:[]};
}
// Pure: classify every warning for one area. Exported for tests.
export function classifyWarnings(items,area){
 const cfg=warningConfig(area),place=cfg.position||PLACES[cfg.place];
 const out=items.map(w=>{
  const text=norm([w.title,w.summary,...(w.areas||[])].join(' '));
  const polys=(w.polygons||[]).map(parsePolygon).filter(Boolean);
  const has=t=>cfg.whole_words?new RegExp('\\b'+t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\b').test(text):text.includes(t);
  const towns=cfg.towns.filter(has),keys=cfg.keywords.filter(has);
  const codes=(w.geocodes||[]).map(g=>g.value);
  const council=codes.filter(c=>cfg.council.includes(c)),district=codes.filter(c=>cfg.district[c]);
  let relevance,basis;
  if(polys.length){
   const inside=polys.some(p=>pointInPolygon(place.latitude,place.longitude,p));
   relevance=inside?'inside_official_polygon':'outside_official_polygon';
   basis=inside?'The selected place is inside the official warning polygon.':'The selected place is outside the official warning polygon.';
  }else if(council.length){relevance='council_area_includes_place';basis='The official warning area code includes the '+cfg.label+' council area ('+council.join(', ')+').';}
  else if(towns.length){relevance='town_named';basis='The warning text names '+towns.join(', ')+'.';}
  else if(district.length){relevance='district_includes_place';basis='Issued for parts of the '+district.map(c=>cfg.district[c]).join(', ')+' district, which includes '+cfg.label+'; it may not cover '+cfg.label+' itself.';}
  else if(keys.length){relevance='possible_regional';basis='Regional keywords only ('+keys.join(', ')+'); exact area not verified.';}
  else{relevance='not_matched';basis='No match for this area in the warning text.';}
  return {...w,relevance,relevance_basis:basis,matched_terms:[...towns,...keys],valid_polygons:polys.length,
   regional_screen:[...LOCAL_RELEVANCE,...POSSIBLE_RELEVANCE].includes(relevance)?'possible_regional_match':'region_not_confirmed_from_feed',
   issue_time_missing:!w.issued_utc};
 });
 // Superseded: within one product, an older issue is replaced by the newest; a final notice ends it.
 const groups=new Map();
 for(const w of out){const k=warningKey(w);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(w);}
 for(const ws of groups.values()){
  const timed=ws.filter(w=>w.issued_utc).sort((a,b)=>Date.parse(b.issued_utc)-Date.parse(a.issued_utc));
  const newest=timed[0];
  for(const w of timed.slice(1))w.superseded_by=newest.issued_utc;
  if(newest&&INACTIVE.test(newest.validity||''))for(const w of ws)w.ended_by_final_notice=w!==newest||undefined;
 }
 // CAP references: a newer message that references an older one replaces it; a cancellation ends it.
 const byId=new Map();
 for(const w of out)if(w.identifier){if(!byId.has(w.identifier))byId.set(w.identifier,[]);byId.get(w.identifier).push(w);}
 for(const w of out)for(const ref of (w.references||[]))for(const old of (byId.get(ref)||[])){
  if(old===w||(old.issued_utc&&w.issued_utc&&Date.parse(old.issued_utc)>=Date.parse(w.issued_utc)))continue;
  old.superseded_by=old.superseded_by&&old.superseded_by>w.issued_utc?old.superseded_by:w.issued_utc;
  old.superseded_basis='CAP references';
 }
 for(const w of out)w.active=!INACTIVE.test(w.validity||'')&&!w.superseded_by&&!w.ended_by_final_notice;
 return out;
}
export async function warningRelevance(area='toowoomba'){
 if(!warningConfig(area))return {status:'invalid_area',areas:Object.keys(AREAS),note:'Any Queensland BOM forecast town is also accepted as q:<town id>.'};
 const raw=await queenslandWarnings();
 const results=classifyWarnings(raw.warnings||[],area);
 const order={inside_official_polygon:0,council_area_includes_place:1,town_named:2,district_includes_place:3,possible_regional:4,outside_official_polygon:5,not_matched:6};
 results.sort((a,b)=>(b.active-a.active)||(order[a.relevance]-order[b.relevance])||((Date.parse(b.issued_utc)||0)-(Date.parse(a.issued_utc)||0)));
 const live=results.filter(w=>w.active);
 return {
   status:raw.status,feed_ok:!String(raw.status).startsWith('unavailable'),checked_utc:raw.checked_utc,region:area,
   local_active:live.filter(w=>LOCAL_RELEVANCE.includes(w.relevance)).length,
   regional_active:live.filter(w=>POSSIBLE_RELEVANCE.includes(w.relevance)).length,
   possible_matches:results.filter(x=>x.regional_screen==='possible_regional_match').length,
   warnings:results,errors:raw.errors,sources_retrieved:raw.sources_retrieved,
   note:'Official CAP polygons are used when present and valid. Otherwise a town named in the warning, then regional keywords, which only mark a possible regional warning. Superseded, final, cancelled and expired notices are inactive. Open official BOM/Queensland pages to confirm.',
   official_pages:raw.official_pages
 };
}
