// Base-map tile provider for the Leaflet pages (/map radar, /storm-map). The radar overlay (RainViewer) is a separate
// layer and is not configured here.
//
// 21 Dec 2026: OpenStreetMap refused every base-map tile (HTTP 403, an "Access blocked" image) because the pages were
// served with `Referrer-Policy: no-referrer`. The OSMF tile usage policy requires websites to send an accurate Referer
// and not to set a restrictive Referrer-Policy (https://operations.osmfoundation.org/policies/tiles/). The map pages
// now send their origin only (`strict-origin-when-cross-origin`): an accurate Referer with no path or query.
//
// Another provider can be configured with Worker variables, without code changes:
//   BASEMAP_URL          https template with {z}, {x} and {y} (a {s} or {r} placeholder is allowed), e.g. a keyed
//                        CARTO or Stadia URL. Keys in it are visible to visitors, as browser map keys always are.
//   BASEMAP_ATTRIBUTION  the provider's required attribution (HTML), shown on the map.
//   BASEMAP_MAX_ZOOM     the provider's native maximum zoom (default 19).
//   BASEMAP_NAME         a short name for diagnostics.
// An invalid setting falls back to OpenStreetMap, so a typo can't leave the map without a base layer.

export const OSM_BASEMAP = Object.freeze({
  id: 'osm',
  name: 'OpenStreetMap standard tiles',
  url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
  licence: 'Map data ODbL (OpenStreetMap contributors); tiles provided by the OSMF under its tile usage policy, no cost, no SLA',
  policy: 'https://operations.osmfoundation.org/policies/tiles/'
});

/** The base-map provider for this deployment: OpenStreetMap unless valid BASEMAP_* variables say otherwise. */
export function basemapConfig(env = {}) {
  const url = String(env?.BASEMAP_URL || '').trim();
  if (!url) return OSM_BASEMAP;
  const attribution = String(env?.BASEMAP_ATTRIBUTION || '').trim();
  const zoom = Number(env?.BASEMAP_MAX_ZOOM ?? 19);
  const ok = /^https:\/\/[a-z0-9.{}-]+(?::\d+)?\/[^\s"'<>`\\]*$/i.test(url) && ['{z}', '{x}', '{y}'].every(p => url.includes(p))
    && attribution.length >= 3 && !/<script|javascript:|on\w+=/i.test(attribution) && Number.isInteger(zoom) && zoom >= 8 && zoom <= 22;
  if (!ok) return { ...OSM_BASEMAP, config_note: 'BASEMAP_* variables invalid; using OpenStreetMap' };
  return Object.freeze({ id: 'custom', name: String(env?.BASEMAP_NAME || 'Configured base map').slice(0, 60), url, maxZoom: zoom, attribution,
    licence: 'As configured (BASEMAP_ATTRIBUTION)', policy: null });
}

/** Response headers for pages that load third-party map tiles. The origin is sent as the Referer (tile policies). */
export const MAP_PAGE_HEADERS = Object.freeze({
  'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin'
});

/**
 * Client script fragment (runs inside the page's IIFE; needs `L` and a Leaflet map). Adds the base layer after one
 * status probe of the first tile in view. An OSM block arrives as a valid "Access blocked" PNG with a 403 status,
 * which an <img> displays and Leaflet never reports, so only the probe can tell. If the probe or most tiles fail, the
 * layer is removed and not requested again until the person refreshes (one retry), and `onFail` is called.
 */
export function basemapClientScript(cfg, mapVar = 'map', onFail = 'baseMapFailed') {
  const c = JSON.stringify({ url: cfg.url, maxZoom: cfg.maxZoom, attribution: cfg.attribution, name: cfg.name }).replace(/</g, '\\u003c');
  return `
const BASEMAP=${c};
let baseLayer=null,baseState='loading',baseRetries=0,baseLoaded=0,baseErrors=0;
function baseTileUrl(){const z=Math.max(0,Math.min(BASEMAP.maxZoom,Math.round(${mapVar}.getZoom()))),p=${mapVar}.project(${mapVar}.getCenter(),z).divideBy(256).floor();
 return L.Util.template(BASEMAP.url,{z:z,x:p.x,y:p.y,s:'a',r:''});}
function baseFail(reason){if(baseState==='failed')return;baseState='failed';if(baseLayer){${mapVar}.removeLayer(baseLayer);baseLayer=null;}${onFail}(reason);}
async function addBaseMap(){
 if(baseLayer||baseRetries>1)return; baseRetries++; baseState='loading'; baseLoaded=0; baseErrors=0;
 // The probe is the tile in the middle of the view, which the layer then takes from the browser cache.
 let cors=true;
 try{const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),15000);
  try{const r=await fetch(baseTileUrl(),{mode:'cors',credentials:'omit',cache:'default',signal:ctl.signal});
   if(!r.ok){baseFail('the map provider refused the request (HTTP '+r.status+')');return;}}
  finally{clearTimeout(t);}
 }catch(e){
  if(e&&e.name==='AbortError'){baseFail('the map provider did not respond');return;}
  // No status readable (offline, or a provider without CORS headers): load the tiles plainly and judge by tile errors.
  cors=false;
 }
 const opts={maxZoom:BASEMAP.maxZoom,attribution:BASEMAP.attribution,updateWhenIdle:true,keepBuffer:1,className:'basemap'};
 if(cors)opts.crossOrigin='anonymous';
 baseLayer=L.tileLayer(BASEMAP.url,opts);
 baseLayer.on('tileload',function(){baseLoaded++;if(baseState==='loading')baseState='ok';});
 baseLayer.on('tileerror',function(){baseErrors++;if(baseErrors>=6&&baseErrors>baseLoaded)baseFail('map tiles failed to load');});
 baseLayer.addTo(${mapVar});baseLayer.bringToBack();
}
`;
}
