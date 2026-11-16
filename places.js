// Places: the five curated areas plus any Queensland town with an official BOM forecast (Phase 9).
// A device location is rounded to 0.1° (about 10 km) by the app before it is sent, and is snapped here to a
// curated area (within CURATED_RADIUS_KM of its centre) or to the nearest BOM forecast town. Only the
// resulting place id is used afterwards, so responses are cached per town and no position is stored.
import { QLD_TOWNS, QLD_STATIONS, QLD_DISTRICTS } from './places-data.js';

export const REGIONS=Object.freeze({
 toowoomba:{name:'Toowoomba / Darling Downs',latitude:-27.56056,longitude:151.95386},
 brisbane:{name:'Brisbane',latitude:-27.47,longitude:153.03},
 mooloolah:{name:'Mooloolah Valley / Sunshine Coast',latitude:-26.76551,longitude:152.95871},
 kingaroy:{name:'Kingaroy / South Burnett',latitude:-26.54,longitude:151.84},
 warwick:{name:'Warwick / Southern Downs',latitude:-28.21,longitude:152.10}
});
// Curated area → its BOM forecast district (for labels) and the app's warning-area id.
const CURATED_DISTRICT=Object.freeze({toowoomba:'QLD_PW013',warwick:'QLD_PW013',brisbane:'QLD_PW015',mooloolah:'QLD_PW015',kingaroy:'QLD_PW014'});
export const CURATED_RADIUS_KM=25;
export const QLD_BOUNDS=Object.freeze({south:-29.3,north:-9.0,west:137.9,east:153.6});
// Features that exist only for curated areas (fixed grids, verified stations, archived forecasts).
export const CURATED_ONLY=Object.freeze(['storm_map','accuracy','backtest_context','skill_history']);

export function km(a,b,c,d){const R=6371,r=Math.PI/180,x=Math.sin((c-a)*r/2)**2+Math.cos(a*r)*Math.cos(c*r)*Math.sin((d-b)*r/2)**2;return 2*R*Math.asin(Math.sqrt(x));}
const r1=x=>Math.round(x*10)/10;
const TOWN_BY_ID=new Map(QLD_TOWNS.map(t=>[t[0],t]));
const townObj=t=>({id:t[0],name:t[1],latitude:t[2],longitude:t[3],aac:t[4],district_aac:t[5],district:QLD_DISTRICTS[t[5]]||null});
const stationObj=s=>({wmo:s[0],label:s[1],latitude:s[2],longitude:s[3],product:s[4],district_aac:s[5]});

export const isTownArea=area=>typeof area==='string'&&area.startsWith('q:')&&TOWN_BY_ID.has(area.slice(2));
export const isCurated=area=>Object.hasOwn(REGIONS,area);
export const validArea=area=>isCurated(area)||isTownArea(area);

// The place an area id refers to: {name, latitude, longitude, kind, …} or null.
export function regionOf(area){
 if(isCurated(area))return {...REGIONS[area],id:area,kind:'curated',district_aac:CURATED_DISTRICT[area],district:QLD_DISTRICTS[CURATED_DISTRICT[area]]||null};
 if(!isTownArea(area))return null;
 const t=townObj(TOWN_BY_ID.get(area.slice(2)));
 return {name:t.name,latitude:t.latitude,longitude:t.longitude,id:area,kind:'town',town:t.name,aac:t.aac,district_aac:t.district_aac,district:t.district};
}
export const nearestTowns=(lat,lon,{limit=5,maxKm=Infinity}={})=>QLD_TOWNS.map(t=>({...townObj(t),distance_km:Math.round(km(lat,lon,t[2],t[3]))}))
 .filter(t=>t.distance_km<=maxKm).sort((a,b)=>a.distance_km-b.distance_km).slice(0,limit);
export const nearestStations=(lat,lon,{limit=3,maxKm=120}={})=>QLD_STATIONS.map(s=>({...stationObj(s),distance_km:Math.round(km(lat,lon,s[2],s[3]))}))
 .filter(s=>s.distance_km<=maxKm).sort((a,b)=>a.distance_km-b.distance_km).slice(0,limit);

// Device location → place. Input must already be approximate; it is rounded again to 0.1° here.
export function resolveLocation(latitude,longitude){
 const lat=Number(latitude),lon=Number(longitude);
 if(!Number.isFinite(lat)||!Number.isFinite(lon))return {status:'invalid_location',reason:'lat and lon must be numbers'};
 const la=r1(lat),lo=r1(lon);
 if(la<QLD_BOUNDS.south||la>QLD_BOUNDS.north||lo<QLD_BOUNDS.west||lo>QLD_BOUNDS.east)
  return {status:'outside_coverage',rounded:{latitude:la,longitude:lo},reason:'This service covers Queensland only (BOM Queensland forecasts, warnings and stations).'};
 const curated=Object.entries(REGIONS).map(([id,p])=>({id,distance_km:km(la,lo,p.latitude,p.longitude)})).sort((a,b)=>a.distance_km-b.distance_km)[0];
 const town=nearestTowns(la,lo,{limit:1})[0];
 const pick=curated.distance_km<=CURATED_RADIUS_KM?curated.id:'q:'+town.id;
 const place=regionOf(pick);
 return {status:'ok',area:pick,kind:place.kind,label:place.kind==='curated'?place.name:town.name,district:place.district,
  rounded:{latitude:la,longitude:lo},centre:{latitude:place.latitude,longitude:place.longitude},distance_km:Math.round(place.kind==='curated'?curated.distance_km:town.distance_km),
  coverage:coverageOf(pick),
  nearest_stations:nearestStations(place.latitude,place.longitude,{limit:3,maxKm:150}).map(s=>({id:'bom:'+s.wmo,label:s.label,distance_km:s.distance_km})),
  bom_page:place.kind==='curated'?null:'https://www.bom.gov.au/places/qld/'+town.name.toLowerCase().replace(/\s+/g,'-')+'/forecast/',
  note:place.kind==='curated'?'Within '+CURATED_RADIUS_KM+' km of a fully supported area.':'Nearest town with an official BOM forecast. Some features cover South East Queensland only.'};
}
// What works for a place, for honest labels in the app.
export function coverageOf(area){
 const curated=isCurated(area);
 return {forecast:true,bom_forecast:true,warnings:true,radar:true,observations:true,severe:true,
  severe_verified:curated,storm_map:curated,accuracy:area==='toowoomba',backtest_context:area==='toowoomba',
  note:curated?null:'Severe-storm rules and the backtest come from the Toowoomba area; they have not been verified for '+(regionOf(area)?.district||'this region')+'. The storm map and accuracy pages cover South East Queensland only.'};
}
// Searchable list for a place picker (curated first, then towns by name).
export function placeList(){
 return {curated:Object.entries(REGIONS).map(([id,p])=>({id,label:p.name})),
  towns:QLD_TOWNS.map(t=>({id:'q:'+t[0],label:t[1],district:QLD_DISTRICTS[t[5]]||null}))};
}

// Severe-assessment sampling for a town place: the town plus one BOM forecast town in each compass sector,
// about 55 km out (25–90 km, or up to 120 km on the coast). Otherwise a point 60 km out, unless it is over the sea.
// Mirrors the curated areas' design: points 30–80 km apart so model grid cells differ.
const bearing=(a,b,c,d)=>{const r=Math.PI/180,y=Math.sin((d-b)*r)*Math.cos(c*r),x=Math.cos(a*r)*Math.sin(c*r)-Math.sin(a*r)*Math.cos(c*r)*Math.cos((d-b)*r);return (Math.atan2(y,x)/r+360)%360;};
const SECTORS=[['north',0],['east',90],['south',180],['west',270]];
function offset(lat,lon,brg,dist){const R=6371,r=Math.PI/180,d=dist/R,b=brg*r,la=lat*r,lo=lon*r;
 const la2=Math.asin(Math.sin(la)*Math.cos(d)+Math.cos(la)*Math.sin(d)*Math.cos(b));
 const lo2=lo+Math.atan2(Math.sin(b)*Math.sin(d)*Math.cos(la),Math.cos(d)-Math.sin(la)*Math.sin(la2));
 return [Math.round(la2/r*1e4)/1e4,Math.round(lo2/r*1e4)/1e4];}
// Coarse Queensland coastline, to keep a raw offset point off the sea: east-coast longitude by latitude
// (linear between knots), and the Gulf of Carpentaria as the area north of 17.6°S and west of 141.6°E.
const EAST_COAST=[[-10.7,142.6],[-12,143.3],[-13.5,143.6],[-14.5,144.5],[-15.5,145.3],[-16.9,145.8],[-18.3,146.0],[-19.3,146.8],
 [-20,148.2],[-21.1,149.2],[-22.5,150.7],[-23.4,150.9],[-24.9,152.4],[-25.3,152.9],[-26.4,153.1],[-27.5,153.4],[-28.2,153.6],[-29.3,153.6]];
export function isSea(lat,lon){
 if(lat>-17.6&&lon<141.6)return true;
 for(let i=0;i<EAST_COAST.length-1;i++){const [a1,o1]=EAST_COAST[i],[a2,o2]=EAST_COAST[i+1];
  if(lat<=a1&&lat>=a2)return lon>o1+(o2-o1)*(lat-a1)/(a2-a1);}
 return false;
}
export function samplingFor(area){
 const p=regionOf(area);
 if(!p||p.kind!=='town')return null;
 const towns=nearestTowns(p.latitude,p.longitude,{limit:80,maxKm:120}).filter(t=>t.distance_km>=25);
 const points=[{id:p.id.slice(2),name:p.name,sector:'centre',latitude:p.latitude,longitude:p.longitude}];
 for(const [name,deg] of SECTORS){
  const inSector=towns.filter(t=>{const b=bearing(p.latitude,p.longitude,t.latitude,t.longitude);return Math.abs(((b-deg+540)%360)-180)<=45;})
   .sort((a,b)=>Math.abs(a.distance_km-55)-Math.abs(b.distance_km-55));
  const [rla,rlo]=offset(p.latitude,p.longitude,deg,60);
  const rawOk=!isSea(rla,rlo);
  // A town 25–90 km out is preferred; beyond 90 km only when a raw point would be over the sea.
  if(inSector.length&&(inSector[0].distance_km<=90||!rawOk)){const t=inSector[0];points.push({id:t.id,name:t.name,sector:name+' · '+t.distance_km+' km',latitude:t.latitude,longitude:t.longitude});}
  else{const [la,lo]=[rla,rlo];
   if(rawOk&&la>=QLD_BOUNDS.south&&la<=QLD_BOUNDS.north&&lo>=QLD_BOUNDS.west&&lo<=QLD_BOUNDS.east)
    points.push({id:p.id.slice(2)+'-'+name,name:'60 km '+name+' of '+p.name,sector:name+' · 60 km',latitude:la,longitude:lo});}
 }
 return {label:p.name+(p.district?' · '+p.district:''),warning_area:area,bom_area:area,
  stations:nearestStations(p.latitude,p.longitude,{limit:3,maxKm:120}).map(s=>'bom:'+s.wmo),points,dynamic:true};
}
