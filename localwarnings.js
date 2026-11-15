// Warning relevance for a selected place. Official CAP polygons decide when they are present and valid;
// otherwise a town named in the warning text, then regional keywords (a *possible* regional warning only).
// Never turns a keyword match into a claim that a place is inside a warning.
import {queenslandWarnings} from './feeds.js';
import {REGIONS as PLACES} from './diagnostics.js';

const AREAS=Object.freeze({
 toowoomba:{place:'toowoomba',towns:['toowoomba'],keywords:['darling downs','granite belt','upper condamine','oakey','wellcamp','warwick','southern downs','lockyer valley','gatton']},
 warwick:{place:'warwick',towns:['warwick'],keywords:['southern downs','stanthorpe','killarney','allora','granite belt','darling downs','upper condamine']},
 brisbane:{place:'brisbane',towns:['brisbane'],keywords:['moreton bay','ipswich','logan','redlands','southeast coast','south east coast','southeast queensland']},
 sunshine:{place:'mooloolah',towns:['mooloolah','sunshine coast'],keywords:['maroochydore','caloundra','noosa','gympie','southeast coast','south east coast']},
 kingaroy:{place:'kingaroy',towns:['kingaroy'],keywords:['south burnett','burnett','nanango','wondai','darling downs']}
});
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
// Pure: classify every warning for one area. Exported for tests.
export function classifyWarnings(items,area){
 const cfg=AREAS[area],place=PLACES[cfg.place];
 const out=items.map(w=>{
  const text=norm([w.title,w.summary,...(w.areas||[])].join(' '));
  const polys=(w.polygons||[]).map(parsePolygon).filter(Boolean);
  const towns=cfg.towns.filter(t=>text.includes(t)),keys=cfg.keywords.filter(k=>text.includes(k));
  let relevance,basis;
  if(polys.length){
   const inside=polys.some(p=>pointInPolygon(place.latitude,place.longitude,p));
   relevance=inside?'inside_official_polygon':'outside_official_polygon';
   basis=inside?'The selected place is inside the official warning polygon.':'The selected place is outside the official warning polygon.';
  }else if(towns.length){relevance='town_named';basis='The warning text names '+towns.join(', ')+'.';}
  else if(keys.length){relevance='possible_regional';basis='Regional keywords only ('+keys.join(', ')+'); exact area not verified.';}
  else{relevance='not_matched';basis='No match for this area in the warning text.';}
  return {...w,relevance,relevance_basis:basis,matched_terms:[...towns,...keys],valid_polygons:polys.length,
   regional_screen:['inside_official_polygon','town_named','possible_regional'].includes(relevance)?'possible_regional_match':'region_not_confirmed_from_feed',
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
 for(const w of out)w.active=!INACTIVE.test(w.validity||'')&&!w.superseded_by&&!w.ended_by_final_notice;
 return out;
}
export async function warningRelevance(area='toowoomba'){
 if(!Object.hasOwn(AREAS,area))return {status:'invalid_area',areas:Object.keys(AREAS)};
 const raw=await queenslandWarnings();
 const results=classifyWarnings(raw.warnings||[],area);
 const order={inside_official_polygon:0,town_named:1,possible_regional:2,outside_official_polygon:3,not_matched:4};
 results.sort((a,b)=>(b.active-a.active)||(order[a.relevance]-order[b.relevance])||((Date.parse(b.issued_utc)||0)-(Date.parse(a.issued_utc)||0)));
 const live=results.filter(w=>w.active);
 return {
   status:raw.status,feed_ok:!String(raw.status).startsWith('unavailable'),checked_utc:raw.checked_utc,region:area,
   local_active:live.filter(w=>['inside_official_polygon','town_named'].includes(w.relevance)).length,
   regional_active:live.filter(w=>w.relevance==='possible_regional').length,
   possible_matches:results.filter(x=>x.regional_screen==='possible_regional_match').length,
   warnings:results,errors:raw.errors,sources_retrieved:raw.sources_retrieved,
   note:'Official CAP polygons are used when present and valid. Otherwise a town named in the warning, then regional keywords, which only mark a possible regional warning. Superseded, final, cancelled and expired notices are inactive. Open official BOM/Queensland pages to confirm.',
   official_pages:raw.official_pages
 };
}
