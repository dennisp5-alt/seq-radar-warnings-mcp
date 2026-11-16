// Pure helpers for the places dataset (tested in test/places.test.js).
export const QLD_BOUNDS=Object.freeze({south:-29.3,north:-9.0,west:137.9,east:153.6});
export const inQld=(lat,lon)=>lat>=QLD_BOUNDS.south&&lat<=QLD_BOUNDS.north&&lon>=QLD_BOUNDS.west&&lon<=QLD_BOUNDS.east;
export function km(a,b,c,d){const R=6371,r=Math.PI/180,x=Math.sin((c-a)*r/2)**2+Math.cos(a*r)*Math.cos(c*r)*Math.sin((d-b)*r/2)**2;return 2*R*Math.asin(Math.sqrt(x));}
const decode=s=>String(s??'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").trim();
const attr=(tag,name)=>{const m=tag.match(new RegExp('\\s'+name+'="([^"]*)"'));return m?decode(m[1]):null;};
export function parseTowns(xml){
 return [...String(xml).matchAll(/<area\s[^>]*type="location"[^>]*>/g)].map(m=>m[0])
  .map(t=>({aac:attr(t,'aac'),name:attr(t,'description'),district:attr(t,'parent-aac')})).filter(t=>t.aac&&t.name);
}
// District areas (type attribute containing "district"), from IDQ11290 and IDQ11295.
export function parseDistricts(...xmls){
 const out={};
 for(const xml of xmls)for(const m of String(xml).matchAll(/<area\s[^>]*type="[^"]*district[^"]*"[^>]*>/g)){const a=attr(m[0],'aac'),d=attr(m[0],'description');if(a&&d)out[a]=d;}
 return out;
}
export function parseStations(xml){
 return [...String(xml).matchAll(/<station\s[^>]*>/g)].map(m=>m[0]).map(t=>({wmo:attr(t,'wmo-id'),label:attr(t,'description')||attr(t,'stn-name'),
  latitude:Number(attr(t,'lat')),longitude:Number(attr(t,'lon')),district:attr(t,'forecast-district-id'),type:attr(t,'type')}))
  .filter(s=>s.wmo&&/^\d{5}$/.test(s.wmo)&&Number.isFinite(s.latitude)&&Number.isFinite(s.longitude));
}
// Choose the Queensland populated place for a BOM town name: Queensland only, populated-place codes first,
// then nearest to the district's station centroid, then largest population.
export function pickGeocode(results,centre){
 const q=results.filter(r=>r.admin1==='Queensland'&&inQld(r.latitude,r.longitude));
 if(!q.length)return null;
 const ppl=q.filter(r=>/^PPL/.test(r.feature_code||''));
 const pool=ppl.length?ppl:q;
 if(centre)return pool.slice().sort((a,b)=>km(a.latitude,a.longitude,centre.lat,centre.lon)-km(b.latitude,b.longitude,centre.lat,centre.lon))[0];
 return pool.slice().sort((a,b)=>(b.population||0)-(a.population||0))[0];
}
