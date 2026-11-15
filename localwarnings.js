// Warning relevance *screening* only. CAP polygons and official warning status take precedence.
// Never convert a region keyword match into a claim that a particular property is within a warning.
import {queenslandWarnings} from './feeds.js';
const REGIONS=Object.freeze({
 toowoomba:['toowoomba','darling downs','granite belt','upper condamine','oakey','wellcamp','warwick','southern downs','lockyer valley','gatton'],
 warwick:['warwick','southern downs','stanthorpe','killarney','allora','granite belt','darling downs','upper condamine'],
 brisbane:['brisbane','moreton bay','ipswich','logan','redlands','southeast coast','south east coast','southeast queensland'],
 sunshine:['sunshine coast','mooloolah','maroochydore','caloundra','noosa','gympie','southeast coast','south east coast'],
 kingaroy:['kingaroy','south burnett','burnett','nanango','wondai','darling downs']
});
export async function warningRelevance(area='toowoomba'){
 if(!Object.hasOwn(REGIONS,area))return {status:'invalid_area',areas:Object.keys(REGIONS)};
 const raw=await queenslandWarnings();
 const entries=raw.warnings||[];
 const results=entries.map(w=>{
   const text=[w.title,w.summary,...(w.areas||[])].join(' ').toLowerCase();
   const keywords=REGIONS[area].filter(k=>text.includes(k));
   const signal=keywords.length?'possible_regional_match':'region_not_confirmed_from_feed';
   return {...w,regional_screen:signal,matched_terms:keywords};
 });
 results.sort((a,b)=>{
   const match=x=>x.regional_screen==='possible_regional_match'?0:1;
   return match(a)-match(b) || (Date.parse(b.issued)||0)-(Date.parse(a.issued)||0);
 });
 return {
   status:raw.status,checked_utc:raw.checked_utc,region:area,
   possible_matches:results.filter(x=>x.regional_screen==='possible_regional_match').length,
   warnings:results,errors:raw.errors,sources_retrieved:raw.sources_retrieved,
   note:'Keyword screening is not official geographic intersection. Unmatched or unknown-scope warnings are retained, not discarded. Open official BOM/Queensland maps to verify exact affected areas and current status.',
   official_pages:raw.official_pages
 };
}
