// Base-map compliance and failure handling (radar map repair, 21 Dec 2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { basemapConfig, basemapClientScript, MAP_PAGE_HEADERS, OSM_BASEMAP } from '../basemap.js';
import { radarMapHtml } from '../map.js';
import { stormMapHtml } from '../stormmap-page.js';

test('map pages send an accurate origin Referer (OSMF tile policy), not no-referrer',()=>{
  assert.equal(MAP_PAGE_HEADERS['referrer-policy'],'strict-origin-when-cross-origin');
  const idx=readFileSync(new URL('../index.js',import.meta.url),'utf8');
  assert.match(idx,/path==='\/map'\)return new Response\(radarMapHtml\(basemapConfig\(env\)\),\{headers:\{\.\.\.MAP_PAGE_HEADERS\}\}\)/);
  assert.match(idx,/path==='\/storm-map'\)return new Response\(stormMapHtml\(basemapConfig\(env\)\),\{headers:\{\.\.\.MAP_PAGE_HEADERS\}\}\)/);
  for(const f of ['map.js','stormmap-page.js','index.js']) assert.doesNotMatch(readFileSync(new URL('../'+f,import.meta.url),'utf8'),/tile\.openstreetmap\.org/,f+': the tile URL lives in basemap.js only');
});

test('provider is configurable; invalid settings fall back to OpenStreetMap',()=>{
  assert.equal(basemapConfig({}),OSM_BASEMAP);
  const c=basemapConfig({BASEMAP_URL:'https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=K',BASEMAP_ATTRIBUTION:'&copy; OpenStreetMap contributors, &copy; CARTO',BASEMAP_MAX_ZOOM:'20',BASEMAP_NAME:'CARTO Voyager'});
  assert.equal(c.id,'custom'); assert.equal(c.maxZoom,20); assert.equal(c.name,'CARTO Voyager');
  for(const bad of [{BASEMAP_URL:'http://x.example/{z}/{x}/{y}.png',BASEMAP_ATTRIBUTION:'© someone'},
    {BASEMAP_URL:'https://x.example/{z}/{y}.png',BASEMAP_ATTRIBUTION:'© someone'},
    {BASEMAP_URL:'https://x.example/{z}/{x}/{y}.png'},
    {BASEMAP_URL:'https://x.example/{z}/{x}/{y}.png',BASEMAP_ATTRIBUTION:'<img src=x onerror=alert(1)>'},
    {BASEMAP_URL:'https://x.example/{z}/{x}/{y}.png"><script>',BASEMAP_ATTRIBUTION:'© someone'},
    {BASEMAP_URL:'https://x.example/{z}/{x}/{y}.png',BASEMAP_ATTRIBUTION:'© someone',BASEMAP_MAX_ZOOM:'99'}])
    assert.equal(basemapConfig(bad).id,'osm',JSON.stringify(bad));
});

test('pages: attribution shown, provider URL used, BOM radar link, missing map never read as clear weather',()=>{
  const h=radarMapHtml();
  assert.ok(h.includes(JSON.stringify(OSM_BASEMAP.url)));
  assert.match(h,/base map &copy; <a href="https:\/\/www\.openstreetmap\.org\/copyright"/);
  assert.match(h,/Official radar: <a href="https:\/\/www\.bom\.gov\.au\/weather-and-climate\/rain-radar-and-weather-maps"/);
  assert.match(h,/Blank areas are not clear weather/);
  assert.match(h,/Radar imagery for this frame did not load/);
  assert.match(h,/maxNativeZoom:7/,'RainViewer serves zoom 0-7');
  assert.match(h,/frames=d\.frames\.slice\(\)\.sort\(\(a,b\)=>a\.timestamp-b\.timestamp\)/,'frames in time order');
  assert.match(h,/if\(!radarLoading\)loadFrame/,'animation waits for the current frame');
  assert.match(h,/Radar data © <a href="https:\/\/www\.rainviewer\.com\/"/);
  const c=basemapConfig({BASEMAP_URL:'https://tiles.example.org/{z}/{x}/{y}.png',BASEMAP_ATTRIBUTION:'&copy; Example tiles'});
  assert.ok(radarMapHtml(c).includes('"https://tiles.example.org/{z}/{x}/{y}.png"')); assert.match(radarMapHtml(c),/base map &copy; Example tiles/);
  assert.ok(stormMapHtml(c).includes('"https://tiles.example.org/{z}/{x}/{y}.png"'));
  assert.match(stormMapHtml(),/Model data &copy; Open-Meteo\.com/);
});

// Runs the page's base-map code against a minimal Leaflet stand-in.
function harness(fetchImpl){
  const calls={layers:[],removed:0,failed:null,fetches:[]};
  const layer=()=>{const h={};const o={on:(e,f)=>{h[e]=f;return o;},addTo:()=>{calls.layers.push(o);return o;},bringToBack:()=>o,fire:e=>h[e]&&h[e]()};return o;};
  const L={tileLayer:(url,opts)=>{const l=layer();l.url=url;l.opts=opts;return l;},Util:{template:(t,d)=>t.replace(/\{(\w+)\}/g,(_,k)=>d[k])}};
  const map={getZoom:()=>7,getCenter:()=>({lat:-27.5,lng:152}),project:()=>({divideBy:()=>({floor:()=>({x:117,y:73})})}),removeLayer:()=>{calls.removed++;}};
  const ctx={L,map,AbortController,setTimeout,clearTimeout,baseMapFailed:r=>{calls.failed=r;},
    fetch:async(u,o)=>{calls.fetches.push({u,o});return fetchImpl(u,o);}};
  vm.createContext(ctx);
  vm.runInContext(basemapClientScript(OSM_BASEMAP)+';this.addBaseMap=addBaseMap;this.state=()=>({baseState,baseRetries});',ctx);
  return {ctx,calls};
}

test('blocked provider (HTTP 403 "Access blocked" image): no tile layer, failure shown, one probe only',async()=>{
  const {ctx,calls}=harness(async()=>({ok:false,status:403}));
  await ctx.addBaseMap();
  assert.equal(calls.fetches.length,1); assert.equal(calls.fetches[0].u,'https://tile.openstreetmap.org/7/117/73.png');
  assert.equal(calls.fetches[0].o.credentials,'omit');
  assert.equal(calls.layers.length,0,'no tile layer is added, so no further tile requests');
  assert.match(calls.failed,/refused the request \(HTTP 403\)/);
  // One retry from Refresh, then nothing more.
  await ctx.addBaseMap(); await ctx.addBaseMap();
  assert.equal(calls.fetches.length,2,'a single retry, never repeated');
});

test('working provider: one layer with the probe tile reused from the cache; heavy tile errors turn it off',async()=>{
  const {ctx,calls}=harness(async()=>({ok:true,status:200}));
  await ctx.addBaseMap();
  assert.equal(calls.layers.length,1); const l=calls.layers[0];
  assert.equal(l.opts.crossOrigin,'anonymous'); assert.equal(l.opts.maxZoom,19); assert.match(l.opts.attribution,/OpenStreetMap/);
  assert.equal(calls.failed,null);
  l.fire('tileload'); for(let i=0;i<6;i++)l.fire('tileerror');
  assert.match(calls.failed,/map tiles failed to load/); assert.equal(calls.removed,1);
});

test('no response within 15 s, or a provider without CORS headers',async()=>{
  let {ctx,calls}=harness(async()=>{const e=new Error('aborted');e.name='AbortError';throw e;});
  await ctx.addBaseMap(); assert.match(calls.failed,/did not respond/); assert.equal(calls.layers.length,0);
  ({ctx,calls}=harness(async()=>{throw new TypeError('Failed to fetch');}));
  await ctx.addBaseMap(); assert.equal(calls.failed,null); assert.equal(calls.layers.length,1);
  assert.equal(calls.layers[0].opts.crossOrigin,undefined,'loaded without CORS; failures judged by tile errors');
});
