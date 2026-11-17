// Phase 5A: extra atmospheric fields from the existing Open-Meteo connection (ECMWF, GFS, ICON).
// Descriptive only: values, units, times and which model supplies what. No new risk thresholds and no
// change to the severe assessment. Availability is decided from the data each time, never assumed.
//
// Verified by a live probe on 16 Nov 2026 (Toowoomba, docs/ATMOSPHERE_FIELDS.md):
//  - wet_bulb_temperature_2m: all three models; Open-Meteo derives it from 2 m temperature and humidity.
//  - total_column_integrated_water_vapour: ECMWF and GFS; ICON returns nulls.
//  - convective_cloud_base / _top: ICON only; -500 means "no convective cloud" (base and top together).
//  - precipitation_type: ECMWF only (ECMWF ptype codes); it stays "rain" in dry hours, so it is only
//    reported for hours with precipitation.
//  - freezing_level_height (supplementary, hail-relevant): GFS and ICON; ECMWF returns nulls.
//  - rain vs showers split: GFS and ICON; ECMWF puts everything in rain (showers always 0).
import { resilientJson, isTimeout } from './resilience.js';
import { REGIONS, regionOf } from './places.js';
import { runInfo } from './severe.js';

export const ATMOS_MODELS=Object.freeze({ecmwf_ifs025:'ECMWF',ncep_gfs_seamless:'GFS',dwd_icon_global:'ICON'});
export const ATMOS_FIELDS=Object.freeze(['wet_bulb_temperature_2m','total_column_integrated_water_vapour','convective_cloud_base',
 'convective_cloud_top','precipitation_type','freezing_level_height','precipitation','rain','showers']);
// Units expected from Open-Meteo for each field; a different unit in a response is reported, not converted.
export const EXPECTED_UNITS=Object.freeze({wet_bulb_temperature_2m:'°C',total_column_integrated_water_vapour:'kg/m²',
 convective_cloud_base:'m',convective_cloud_top:'m',precipitation_type:'',freezing_level_height:'m',precipitation:'mm',rain:'mm',showers:'mm'});
export const NO_CONVECTIVE_CLOUD=-500;
// Models whose rain/showers fields are a real large-scale/convective split. ECMWF via Open-Meteo puts all
// precipitation in "rain" (showers 0 even in convective hours; probe 16 Nov 2026), so it is not split.
export const SPLIT_MODELS=Object.freeze(['ncep_gfs_seamless','dwd_icon_global']);
export const PTYPE_MIN_MM=0.1; // precipitation type is only meaningful in an hour with at least this much precipitation
// ECMWF precipitation type codes (ECMWF parameter ptype). There is no hail category.
export const PTYPE=Object.freeze({0:'none',1:'rain',3:'freezing rain',5:'snow',6:'wet snow',7:'rain and snow',8:'ice pellets',12:'freezing drizzle'});

export const FIELD_INFO=Object.freeze({
 wet_bulb_c:{label:'Wet-bulb temperature (2 m)',unit:'°C',source:'wet_bulb_temperature_2m',
  note:'Derived by Open-Meteo from each model\'s 2 m temperature and humidity, so it is not independent of them. A surface value: it is not the wet-bulb freezing level used for hail.'},
 tcwv_kg_m2:{label:'Total column water vapour (precipitable water)',unit:'kg/m²',source:'total_column_integrated_water_vapour',
  note:'Water vapour in the whole air column. 1 kg/m² equals 1 mm of precipitable water. Describes moisture available to rain; it is not a rain amount.'},
 conv_base_m:{label:'Convective cloud base',unit:'m above sea level',source:'convective_cloud_base',
  note:'From ICON\'s convection scheme. Heights are treated as above mean sea level (DWD definition; consistent with a dew-point check at Toowoomba). Toowoomba sits about 600–700 m above sea level.'},
 conv_top_m:{label:'Convective cloud top',unit:'m above sea level',source:'convective_cloud_top',
  note:'From ICON\'s convection scheme: how deep the modelled convection reaches. One model\'s parameterisation, not an observed cloud top.'},
 conv_depth_m:{label:'Convective cloud depth',unit:'m',source:'convective_cloud_top − convective_cloud_base',note:'Top minus base, only when ICON shows convective cloud.'},
 ptype:{label:'Precipitation type',unit:'',source:'precipitation_type',
  note:'ECMWF only, and only for hours with at least '+PTYPE_MIN_MM+' mm. Categories are rain, snow, freezing rain and similar; ECMWF has no hail category.'},
 freezing_level_m:{label:'Freezing level',unit:'m above sea level',source:'freezing_level_height',
  note:'Height of the 0 °C level (Open-Meteo: altitude above sea level). Supplementary field, relevant to whether hail melts before reaching the ground. GFS and ICON only.'},
 showers_share:{label:'Convective share of precipitation',unit:'%',source:'showers ÷ (rain + showers)',
  note:'Share of modelled precipitation from the convection scheme (showers) rather than large-scale rain. GFS and ICON only; ECMWF does not split it in Open-Meteo.'}
});

const num=x=>x!==null&&x!==undefined&&Number.isFinite(Number(x))?Number(x):null;
const r1=x=>x===null?null:Math.round(x*10)/10;
const MS_H=3600000;
const aestIso=ms=>new Date(ms+10*MS_H).toISOString().slice(0,16);
const utcIso=ms=>new Date(ms).toISOString().slice(0,16)+'Z';

// One model's values at one hour, with missing values and sentinels resolved. Pure.
export function hourValues(get,{split=true}={}){
 const base=num(get('convective_cloud_base')),top=num(get('convective_cloud_top'));
 let convective=null,cb=null,ct=null;
 if(base!==null&&top!==null){
  if(base===NO_CONVECTIVE_CLOUD||top===NO_CONVECTIVE_CLOUD)convective=false;
  else if(top>=base){convective=true;cb=base;ct=top;}
 }
 const precip=num(get('precipitation')),rain=num(get('rain')),showers=num(get('showers'));
 const code=num(get('precipitation_type'));
 let ptype=null;
 if(code!==null&&precip!==null)ptype=precip>=PTYPE_MIN_MM?(PTYPE[code]??'unknown code '+code):'no precipitation';
 const total=split&&rain!==null&&showers!==null?rain+showers:null;
 return {wet_bulb_c:r1(num(get('wet_bulb_temperature_2m'))),tcwv_kg_m2:r1(num(get('total_column_integrated_water_vapour'))),
  convective_cloud:convective,conv_base_m:cb,conv_top_m:ct,conv_depth_m:convective?ct-cb:null,
  ptype,freezing_level_m:num(get('freezing_level_height')),precip_mm:precip,rain_mm:split?rain:null,showers_mm:split?showers:null,
  showers_share:total!==null&&total>=PTYPE_MIN_MM?Math.round(100*showers/total):null};
}

// Which fields a model actually supplied in this response (never assumed from the probe). Pure.
export function availability(hourly,model,suffix){
 const out={};
 for(const f of ATMOS_FIELDS){
  const arr=hourly?.[suffix?f+'_'+model:f];
  const n=Array.isArray(arr)?arr.filter(x=>num(x)!==null).length:0;
  const len=Array.isArray(hourly?.time)?hourly.time.length:0;
  out[f]=n===0?'not_supplied':n===len?'available':'partial';
 }
 return out;
}

const maxBy=(rows,k)=>rows.reduce((b,r)=>r[k]!==null&&(b===null||r[k]>b[k])?r:b,null);
const minBy=(rows,k)=>rows.reduce((b,r)=>r[k]!==null&&(b===null||r[k]<b[k])?r:b,null);
// Daily facts for one model over a window of hourly rows. Values are reported, never graded. Pure.
export function summarise(rows){
 const pick=(r,k)=>r?{value:r[k],at_aest:r.valid_aest,at_utc:r.valid_utc}:null;
 const conv=rows.filter(r=>r.convective_cloud!==null);
 const ptypes={};
 for(const r of rows)if(r.ptype&&r.ptype!=='no precipitation')ptypes[r.ptype]=(ptypes[r.ptype]||0)+1;
 const tcwvMax=maxBy(rows,'tcwv_kg_m2'),tcwvMin=minBy(rows,'tcwv_kg_m2');
 const rain=rows.reduce((s,r)=>r.rain_mm===null?s:s+r.rain_mm,0),show=rows.reduce((s,r)=>r.showers_mm===null?s:s+r.showers_mm,0);
 const split=rows.some(r=>r.rain_mm!==null&&r.showers_mm!==null);
 return {
  hours:rows.length,
  wet_bulb_max:pick(maxBy(rows,'wet_bulb_c'),'wet_bulb_c'),
  tcwv_max:pick(tcwvMax,'tcwv_kg_m2'),tcwv_min:pick(tcwvMin,'tcwv_kg_m2'),
  convective_cloud_hours:conv.length?conv.filter(r=>r.convective_cloud).length:null,
  conv_top_max:pick(maxBy(rows,'conv_top_m'),'conv_top_m'),
  conv_base_at_top_max:maxBy(rows,'conv_top_m')?.conv_base_m??null,
  conv_depth_max:pick(maxBy(rows,'conv_depth_m'),'conv_depth_m'),
  freezing_level_min:pick(minBy(rows,'freezing_level_m'),'freezing_level_m'),
  ptype_hours:Object.keys(ptypes).length?ptypes:(rows.some(r=>r.ptype)?{}:null),
  showers_share:split&&rain+show>=PTYPE_MIN_MM?Math.round(100*show/(rain+show)):null,
  precip_total_mm:split||rows.some(r=>r.precip_mm!==null)?r1(rows.reduce((s,r)=>s+(r.precip_mm??0),0)):null
 };
}

const clock=a=>{if(!a)return '';const h=Number(a.slice(11,13));return h===0?'midnight':h===12?'midday':(h%12)+(h<12?' am':' pm');};
const listOf=a=>a.length<=1?a.join(''):a.slice(0,-1).join(', ')+' and '+a[a.length-1];
// Plain factual lines for a day section. Every number is from the data, with its model and time. Pure.
export function describeDay(perModel){
 const lines=[];
 const tc=perModel.filter(m=>m.summary?.tcwv_max);
 if(tc.length)lines.push('Precipitable water peaks at '+listOf(tc.map(m=>Math.round(m.summary.tcwv_max.value)+' mm ('+m.label+', '+clock(m.summary.tcwv_max.at_aest)+')'))+'.');
 const wb=perModel.filter(m=>m.summary?.wet_bulb_max);
 if(wb.length)lines.push('Wet-bulb temperature at its highest: '+listOf(wb.map(m=>Math.round(m.summary.wet_bulb_max.value)+' °C ('+m.label+')'))+'.');
 const ic=perModel.find(m=>m.summary?.convective_cloud_hours!==null&&m.summary?.convective_cloud_hours!==undefined);
 if(ic){
  const s=ic.summary;
  lines.push(s.convective_cloud_hours===0?ic.label+' shows no convective cloud in this period.':
   ic.label+' shows convective cloud in '+s.convective_cloud_hours+' of '+s.hours+' hours'+(s.conv_top_max?', with tops up to '+(s.conv_top_max.value/1000).toFixed(1)+' km around '+clock(s.conv_top_max.at_aest):'')+'.');
 }
 const fz=perModel.filter(m=>m.summary?.freezing_level_min);
 if(fz.length)lines.push('Freezing level at its lowest: '+listOf(fz.map(m=>(m.summary.freezing_level_min.value/1000).toFixed(1)+' km ('+m.label+')'))+' above sea level.');
 const pt=perModel.find(m=>m.summary?.ptype_hours);
 if(pt){const k=Object.keys(pt.summary.ptype_hours);lines.push(k.length?pt.label+' precipitation type: '+listOf(k.map(t=>t+' ('+pt.summary.ptype_hours[t]+' h)'))+'.':pt.label+' shows no precipitation, so no precipitation type.');}
 const sh=perModel.filter(m=>m.summary?.showers_share!==null&&m.summary?.showers_share!==undefined);
 if(sh.length)lines.push('Share from convective showers: '+listOf(sh.map(m=>m.summary.showers_share+'% ('+m.label+')'))+'.');
 return lines;
}

function decode(data,model,suffix){
 const h=data?.hourly;
 if(!Array.isArray(h?.time))return null;
 const key=f=>suffix?f+'_'+model:f;
 const units={};
 for(const f of ATMOS_FIELDS){const u=data.hourly_units?.[key(f)];units[f]=u===undefined||u==='undefined'?null:u;}
 const times=h.time.map(t=>typeof t==='number'?t*1000:Date.parse(t.endsWith('Z')?t:t+'Z'));
 const avail=availability(h,model,suffix);
 if(Object.values(avail).every(v=>v==='not_supplied'))return null;
 return {times,units,avail,get:(i,f)=>h[key(f)]?.[i]??null};
}

// Pure assembly, exported for tests.
export function buildAtmosphere({place,fetched,runs,nowMs,errors=[]}){
 const start=Math.floor(nowMs/MS_H)*MS_H;
 const hoursIdx=Array.from({length:48},(_,k)=>start+k*MS_H);
 const todayDate=aestIso(nowMs).slice(0,10);
 const tomorrowDate=aestIso(nowMs+24*MS_H).slice(0,10);
 const models=Object.entries(ATMOS_MODELS).map(([model,label],i)=>{
  const f=fetched[model];
  if(!f)return {model,label,status:'unavailable',reason:f===undefined?'no response':'no hourly data',fields:null,rows:[],run:runs?.[i]||null};
  const unitIssues=ATMOS_FIELDS.filter(x=>f.avail[x]!=='not_supplied'&&f.units[x]!==null&&f.units[x]!==EXPECTED_UNITS[x]).map(x=>x+': got '+f.units[x]);
  const rows=hoursIdx.map(t=>{const i=f.times.indexOf(t);return {valid_utc:utcIso(t),valid_aest:aestIso(t),...(i<0?hourValues(()=>null):hourValues(x=>f.get(i,x),{split:SPLIT_MODELS.includes(model)}))};});
  return {model,label,status:'ok',fields:SPLIT_MODELS.includes(model)?f.avail:{...f.avail,showers:'not_split'},units:f.units,unit_issues:unitIssues,rows,run:runs?.[i]||null,fetched_utc:f.fetched_utc,from_cache:!!f.from_cache,grid:f.grid};
 });
 const daySection=(title,date)=>{
  const fromMs=Math.max(start,Date.parse(date+'T00:00:00Z')-10*MS_H),toMs=Date.parse(date+'T00:00:00Z')+14*MS_H;
  const per=models.filter(m=>m.status==='ok').map(m=>({model:m.model,label:m.label,
   summary:summarise(m.rows.filter(r=>{const t=Date.parse(r.valid_utc);return t>=fromMs&&t<toMs;}))}));
  return {title,date_aest:date,valid_from_utc:utcIso(fromMs),valid_to_utc:utcIso(toMs),valid_from_aest:aestIso(fromMs),valid_to_aest:aestIso(toMs),
   models:per,lines:describeDay(per)};
 };
 const ok=models.filter(m=>m.status==='ok');
 return {
  status:ok.length===3?'ok':ok.length?'partial':'unavailable',
  area_name:place.name,latitude:place.latitude,longitude:place.longitude,
  generated_utc:new Date(nowMs).toISOString(),now_aest:aestIso(nowMs),
  today:daySection('Today',todayDate),tomorrow:daySection('Tomorrow',tomorrowDate),
  models:models.map(({rows,...m})=>m),
  hourly:hoursIdx.map((t,k)=>({valid_utc:utcIso(t),valid_aest:aestIso(t),
   models:Object.fromEntries(models.filter(m=>m.status==='ok').map(m=>[m.label,(({valid_utc,valid_aest,...v})=>v)(m.rows[k])]))})),
  field_info:FIELD_INFO,
  errors,
  notes:['Descriptive model output only. These fields are not combined into a risk level and do not change the severe assessment.',
   'Each field is shown only for models that supply it; "not supplied" means the model returned no values, not zero.',
   'ECMWF arrives every 3 hours at this resolution; Open-Meteo interpolates to hourly. ICON and GFS are hourly.',
   'Values are at the model grid point nearest the area, not a station observation. Official BOM warnings take precedence.'],
  attribution:'Model data © Open-Meteo.com (CC BY 4.0) from ECMWF, NOAA and DWD.'
 };
}

// One combined request for the three models. Returns the raw Open-Meteo response so it can be kept as
// the last good copy and decoded again later for a different "now".
async function fetchRaw(place,nowMs=Date.now()){
 const u=new URL('https://api.open-meteo.com/v1/forecast');
 for(const [k,v]of Object.entries({latitude:String(place.latitude),longitude:String(place.longitude),hourly:ATMOS_FIELDS.join(','),
  models:Object.keys(ATMOS_MODELS).join(','),forecast_days:'3',timezone:'GMT',timeformat:'unixtime'}))u.searchParams.set(k,v);
 const r=await resilientJson(u.toString(),{timeoutMs:6000,retries:0,cacheTtl:900,maxBytes:1500000,skipIfSlow:true,markSlowOnTimeout:true});
 if(r.data?.error)throw new Error('Open-Meteo: '+String(r.data.reason||'error').slice(0,100));
 // Retrieval time on the same clock as the request (the real clock in production).
 return {data:r.data,fetched_utc:new Date(nowMs).toISOString()};
}
function decodeRaw(raw,{fromCache=false}={}){
 const out={};
 for(const m of Object.keys(ATMOS_MODELS)){
  const d=decode(raw.data,m,true);
  out[m]=d?{...d,fetched_utc:raw.fetched_utc,from_cache:fromCache,grid:{latitude:raw.data.latitude,longitude:raw.data.longitude,elevation_m:raw.data.elevation}}:null;
 }
 return out;
}

// Reliability (17 Nov 2026). The Open-Meteo "slow host" mark is shared by every request to
// api.open-meteo.com in a Worker isolate (glance, severe, atmosphere), so a timeout in a heavier request
// used to make Atmosphere return "unavailable" for five minutes even when a good response from minutes
// earlier existed. Now:
//  - the last good response per area is kept (in memory and in the edge cache) and served, clearly dated,
//    for up to ATMOS_MAX_AGE_MS when an update is skipped or fails;
//  - a failed update is not repeated for FAIL_HOLD_MS (the slow mark still covers timeouts for 5 min);
//  - a model missing from a fresh response is filled from the last good copy, marked with its own time;
//  - a manual refresh is allowed at most once per REFRESH_MIN_MS per area and still respects the slow mark.
export const ATMOS_FRESH_MS=10*60000;     // normal reuse window (unchanged)
export const ATMOS_MAX_AGE_MS=180*60000;  // last good copy shown for up to 3 h: models update every 3-6 h, and 45+ of the 48 hours stay ahead of "now"
export const FAIL_HOLD_MS=60000;
export const REFRESH_MIN_MS=60000;
const lastGood=new Map(), failUntil=new Map(), lastAttempt=new Map(), memo=new Map();
const cacheKey=area=>new Request('https://atmosphere.cache/v1/'+area);
export function resetAtmosphereState(){lastGood.clear();failUntil.clear();lastAttempt.clear();memo.clear();}
async function readLast(area,cache){
 if(lastGood.has(area))return lastGood.get(area);
 try{const r=await cache?.match(cacheKey(area));if(r){const v=await r.json();lastGood.set(area,v);return v;}}catch{}
 return null;
}
async function saveLast(area,raw,cache){
 lastGood.set(area,raw);
 try{await cache?.put(cacheKey(area),new Response(JSON.stringify(raw),{headers:{'content-type':'application/json','cache-control':'public, max-age='+ATMOS_MAX_AGE_MS/1000}}));}catch{}
}

export async function atmosphereFields({area='toowoomba',nowMs=Date.now(),useCache=true,refresh=false,cache=globalThis.caches?.default}={}){
 const place=regionOf(area);
 if(!place)return {status:'invalid_area',valid_areas:Object.keys(REGIONS)};
 const key=area+':'+Math.floor(nowMs/ATMOS_FRESH_MS);
 // Manual refresh: at most once a minute per area; otherwise it behaves like a normal request.
 let refreshInfo=null;
 if(refresh){
  const since=nowMs-(lastAttempt.get(area)??-Infinity);
  refreshInfo=since>=REFRESH_MIN_MS?{accepted:true}:{accepted:false,retry_after_s:Math.ceil((REFRESH_MIN_MS-since)/1000),reason:'Updated less than a minute ago.'};
 }
 const forceTry=refresh&&refreshInfo.accepted;
 if(useCache&&!forceTry&&memo.has(key))return withRefresh(memo.get(key),refreshInfo);
 const errors=[];
 let raw=null,attempted=false;
 const held=(failUntil.get(area)?.until??0)>nowMs;
 if(held&&!forceTry)errors.push(failUntil.get(area).reason+' (not retried until '+new Date(failUntil.get(area).until).toISOString().slice(11,19)+' UTC)');
 else{
  attempted=true;lastAttempt.set(area,nowMs);
  try{raw=await fetchRaw(place,nowMs);failUntil.delete(area);}
  catch(e){const reason=String(e.message||e).slice(0,160);errors.push(reason);
   // A skip caused by the shared slow mark already has its own 5-minute hold; real failures get one here.
   // Timeouts are covered by the shared 5-minute slow mark; other failures (HTTP errors, bad data) get a 1-minute hold.
   if(!e.skipped&&!isTimeout(e))failUntil.set(area,{until:nowMs+FAIL_HOLD_MS,reason});}
 }
 const runs=await Promise.all(Object.keys(ATMOS_MODELS).map(m=>runInfo(m,nowMs).catch(()=>null)));
 const last=await readLast(area,cache);
 const lastAge=last?nowMs-Date.parse(last.fetched_utc):null;
 const lastUsable=last&&lastAge>=0&&lastAge<=ATMOS_MAX_AGE_MS;
 let fetched,retrieval;
 if(raw){
  fetched=decodeRaw(raw);
  // Fill a model missing from this response from the last good copy (its own time is shown).
  if(lastUsable){const old=decodeRaw(last,{fromCache:true});for(const m of Object.keys(fetched))if(!fetched[m]&&old[m])fetched[m]=old[m];}
  retrieval={mode:'live',retrieved_utc:raw.fetched_utc,age_minutes:0};
 }else if(lastUsable){
  fetched=decodeRaw(last,{fromCache:true});
  retrieval={mode:'last_good',retrieved_utc:last.fetched_utc,age_minutes:Math.round(lastAge/60000),max_age_minutes:ATMOS_MAX_AGE_MS/60000,
   reason:errors[0]||'update not attempted'};
 }else{
  fetched={};
  retrieval={mode:'none',retrieved_utc:last?.fetched_utc??null,age_minutes:lastAge===null?null:Math.round(lastAge/60000),max_age_minutes:ATMOS_MAX_AGE_MS/60000,
   reason:errors[0]||'no data',note:last?'The last good copy is older than '+ATMOS_MAX_AGE_MS/3600000+' hours, so it is not shown.':null};
 }
 const result=buildAtmosphere({place,fetched,runs,nowMs,errors});
 result.retrieval={...retrieval,update_attempted:attempted};
 if(raw&&Object.values(decodeRaw(raw)).some(Boolean))await saveLast(area,raw,cache);
 if(useCache&&raw&&result.status!=='unavailable'){memo.clear();memo.set(key,result);}
 return withRefresh(result,refreshInfo);
}
const withRefresh=(r,info)=>info?{...r,refresh:info}:r;
