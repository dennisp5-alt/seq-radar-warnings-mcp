import { resilientJson, reuseFor } from './resilience.js';
import { QLD_STATIONS } from './places-data.js';
// BOM's publicly documented latest-observation JSON feeds.
// Read-only; station codes are fixed to verified BOM pages.
export const STATIONS=Object.freeze({
  toowoomba: {label:'Toowoomba',station:'95551',latitude:-27.54,longitude:151.91},
  wellcamp: {label:'Wellcamp Airport',station:'99435',latitude:-27.55,longitude:151.78},
  oakey: {label:'Oakey Aero',station:'94552',latitude:-27.40,longitude:151.74},
  warwick: {label:'Warwick',station:'94555',latitude:-28.21,longitude:152.10},
  brisbane: {label:'Brisbane Airport',station:'94578',latitude:-27.39,longitude:153.13},
  sunshine: {label:'Sunshine Coast Airport',station:'94569',latitude:-26.60,longitude:153.09},
  // Stage 2 (17 Nov 2026): verification station for the Mooloolah Valley engine area, about 14 km north of the valley.
  nambour: {label:'Nambour',station:'95572',product:'IDQ60801',latitude:-26.64,longitude:152.94},
  kingaroy: {label:'Kingaroy',product:'IDQ60801',station:'94549',latitude:-26.54,longitude:151.84},
  dalby: {label:'Dalby Airport',product:'IDQ60801',station:'94542',latitude:-27.16,longitude:151.26},
  gatton: {label:'Gatton',product:'IDQ60801',station:'94562',latitude:-27.56,longitude:152.28},
  // Added in Phase 7 for verification coverage (station IDs and positions checked against BOM feeds, 16 Nov 2026).
  anduramba: {label:'Anduramba (BOM portable)',product:'IDQ60801',station:'99128',latitude:-27.2,longitude:152.1,portable:true},
  amberley: {label:'Amberley',product:'IDQ60801',station:'94568',latitude:-27.6,longitude:152.7},
  archerfield: {label:'Archerfield',product:'IDQ60801',station:'94575',latitude:-27.6,longitude:153},
  brisbanecity: {label:'Brisbane',product:'IDQ60801',station:'94576',latitude:-27.5,longitude:153},
  greenbank: {label:'Greenbank (Defence)',product:'IDQ60801',station:'94419',latitude:-27.7,longitude:153},
  beaudesert: {label:'Beaudesert',product:'IDQ60801',station:'95575',latitude:-28,longitude:153},
  applethorpe: {label:'Applethorpe',product:'IDQ60801',station:'94553',latitude:-28.6,longitude:152}
});
// Station setting (AR3): descriptive, so a coastal, hinterland or inland reading is never mistaken for another kind of site.
export const STATION_SETTINGS=Object.freeze({
  toowoomba:'elevated inland (Great Dividing Range)',wellcamp:'inland (Darling Downs, airport)',oakey:'inland (Darling Downs, airfield)',
  warwick:'inland (Southern Downs)',brisbane:'coastal (bayside airport)',brisbanecity:'urban (near the Brisbane River)',sunshine:'coastal (airport)',
  nambour:'hinterland',kingaroy:'inland (South Burnett)',dalby:'inland (Darling Downs, airport)',gatton:'inland valley (Lockyer)',
  archerfield:'urban (airport)',amberley:'inland valley (airbase)'
});
const num=(value)=>value===null||value===undefined||value===''||value==='-'?null:(Number.isFinite(Number(value))?Number(value):null);
function bomDate(raw){
  const value=String(raw||'');
  const match=value.match(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?$/);
  if(!match)return null;
  const [,y,mo,d,h,mi,s='00']=match;
  const iso=y+'-'+mo+'-'+d+'T'+h+':'+mi+':'+s+'Z';
  return Number.isFinite(Date.parse(iso))?iso:null;
}
async function fetchBom(url){
  const result=await resilientJson(url,{timeoutMs:7500,retries:1,cacheTtl:180,maxBytes:1700000});
  return result;
}
// BOM observation rows → readings, newest first. Pure; also used by tests on saved feeds.
export function parseBomRows(data,label){
  return (data||[]).map(d=>{
    const time_utc=bomDate(d.aifstime_utc);
    if(!time_utc)return null;
    return {
      time_utc,
      temperature_c:num(d.air_temp),apparent_temp_c:num(d.apparent_t),dew_point_c:num(d.dewpt),
      relative_humidity_percent:num(d.rel_hum),
      wind_direction:d.wind_dir||null,wind_kmh:num(d.wind_spd_kmh),
      gust_kmh:num(d.gust_kmh),rain_since_9am_mm:num(d.rain_trace),
      pressure_msl_hpa:num(d.press_msl),pressure_qnh_hpa:num(d.press_qnh),
      station_name:d.name||label
    };
  }).filter(Boolean).sort((a,b)=>Date.parse(b.time_utc)-Date.parse(a.time_utc));
}
/**
 * Pure (AR3 decisions): the station's own 3-hour MSL pressure change from rows already in the BOM file (no request):
 * latest reading minus the same station's reading nearest to three hours earlier, accepted only within 20 minutes of it.
 */
export function pressureTendency3h(history){
  const now=history?.[0];if(!now||now.pressure_msl_hpa===null)return null;
  const target=Date.parse(now.time_utc)-3*3600e3;
  let best=null;
  for(const r of history.slice(1)){if(r.pressure_msl_hpa===null)continue;const d=Math.abs(Date.parse(r.time_utc)-target);if(d<=20*60e3&&(!best||d<best.d))best={r,d};}
  if(!best)return {value_hpa:null,reason:'no reading from the same station within 20 minutes of three hours earlier'};
  return {value_hpa:Math.round((now.pressure_msl_hpa-best.r.pressure_msl_hpa)*10)/10,from_utc:best.r.time_utc,to_utc:now.time_utc,
    method:'latest MSL pressure minus the same station\'s reading nearest to three hours earlier (within 20 minutes)',type:'derived'};
}
// Curated station key, or bom:<WMO id> for any Queensland station in places-data.js (Phase 9).
export function stationFor(key){
  if(Object.hasOwn(STATIONS,key))return STATIONS[key];
  const m=/^bom:(\d{5})$/.exec(String(key||''));
  const s=m&&QLD_STATIONS.find(x=>x[0]===m[1]);
  return s?{label:s[1],station:s[0],product:s[4],latitude:s[2],longitude:s[3]}:null;
}
// Reused for one minute within an isolate (the snapshot's Now section and health check ask for the same station).
export function stationObservations(key='toowoomba',maxHistory=12){return reuseFor('obs:'+key+':'+maxHistory,60000,()=>stationObservationsFresh(key,maxHistory));}
async function stationObservationsFresh(key='toowoomba',maxHistory=12){
  const station=stationFor(key);
  if(!station)return {status:'invalid_station',available:Object.keys(STATIONS),note:'Any Queensland BOM station is also accepted as bom:<WMO id>.'};
  const checked_utc=new Date().toISOString(),product=station.product||'IDQ60901',feed=product+'.'+station.station;
  const sources=[
    'https://www.bom.gov.au/fwo/'+product+'/'+feed+'.json',
    'https://reg.bom.gov.au/fwo/'+product+'/'+feed+'.json'
  ];
  const errors=[];
  for(const source of sources){
    try{
      const upstream=await fetchBom(source);
      const body=upstream.data;
      const data=body?.observations?.data;
      if(!Array.isArray(data)||!data.length)throw new Error('No observation rows in JSON');
      const history=parseBomRows(data,station.label);
      if(!history.length)throw new Error('No valid UTC observation timestamps');
      const age=Math.round((Date.now()-Date.parse(history[0].time_utc))/60000);
      const isFresh=age>=-5&&age<=90;
      return {
        status:isFresh?'ok':'stale_observations',checked_utc,station:key,station_label:station.label,
        station_page:'https://www.bom.gov.au/products/'+product+'/'+feed+'.shtml',
        station_location:{latitude:station.latitude,longitude:station.longitude},station_setting:STATION_SETTINGS[key]||null,
        feed_location:{latitude:num(data[0]?.lat),longitude:num(data[0]?.lon)},
        observed_utc:history[0].time_utc,observation_age_minutes:age,latest:history[0],pressure_tendency_3h:pressureTendency3h(history),
        history:history.slice(0,Math.min(500,Math.max(0,maxHistory))),
        source,source_attempts:upstream.attempts,source_latency_ms:upstream.latency_ms,source_fetched_utc:upstream.fetched_utc,rows_available:history.length,
        data_type:'BOM automatic weather station readings (not a numerical model)',
        rain_note:'rain_since_9am_mm is a running 9 am local total, NOT a per-hour rain rate; resets daily at 9 am',
        caveat:'BOM automatic observations can contain errors and may be missing or delayed. Station reading is not representative of every neighbourhood.'
      };
    }catch(e){errors.push({source,error:String(e.message||e).slice(0,120)});}
  }
  return {status:'unavailable_not_zero',checked_utc,station:key,station_label:station.label,
    station_page:'https://www.bom.gov.au/products/'+product+'/'+feed+'.shtml',errors,
    note:'Station data unavailable; never infer no rainfall, no wind or clear weather.'};
}
export async function regionalObservations(){
  const ids=Object.keys(STATIONS);
  const results=await Promise.all(ids.map(id=>stationObservations(id,0)));
  return {checked_utc:new Date().toISOString(),status:results.some(x=>x.status==='ok')?'partial_or_complete_observations':'observations_unavailable',
    station_status:results.map(x=>({station:x.station,label:x.station_label,status:x.status,observation_age_minutes:x.observation_age_minutes??null,
      latest:x.latest||null,station_page:x.station_page,errors:x.errors||[]})),
    note:'Station readings may be missing. No station measurement implies anything about an unobserved location.'};
}

// Display fallback for a place's current conditions (20 Dec 2026). When a station's latest reading is stale, missing
// its core values or implausible, the reading of a preferred alternative station is shown instead, if that one passes
// the same checks, and the response names the station that actually reported. Used only by the current-conditions
// views (/api/observations, the app view, the technical briefing). The archive and verification read each station
// directly through stationObservations, so every station's history stays its own.
// Suitability rule for an alternative (paired half-hourly readings, 15 Nov - 10 Dec 2026, about 1,300 pairs each):
// mean absolute temperature difference at most 1.5 °C, mean temperature difference within ±1 °C and mean absolute
// dew-point difference at most 1.5 °C. Readings are shown as measured, never adjusted toward the other station.
//   sunshine -> nambour       T 1.35 (bias -0.67), Td 0.72  suitable (owner's choice for Mooloolah Valley)
//   brisbane -> brisbanecity  T 0.95 (bias +0.48), Td 1.06  suitable
//   brisbane -> archerfield   T 1.12 (bias +0.14), Td 1.23  suitable
//   toowoomba -> wellcamp     T 2.00 (bias +1.81)           not suitable (lower, warmer site); oakey T 2.15
//   warwick -> toowoomba      T 1.59 (bias -1.07)           not suitable; applethorpe T 2.66
//   kingaroy -> dalby         T 2.15 (bias +1.89)           not suitable
export const STATION_FALLBACKS=Object.freeze({
  // Mooloolah Valley's station. Nambour (BOM 95572) is the hinterland alternative: 13.6 km from the valley,
  // where Sunshine Coast Airport (94569) is 22.6 km away on the coast, and 16 km from the airport.
  sunshine:Object.freeze({use:Object.freeze(['nambour']),reason:'hinterland alternative for Mooloolah Valley'}),
  // Brisbane's station is Brisbane Airport (94578). Brisbane (city, 94576) about 11 km south-west, then Archerfield (94575).
  brisbane:Object.freeze({use:Object.freeze(['brisbanecity','archerfield']),reason:'nearest Brisbane stations that read like the airport'}),
  // Brisbane city (BOM 94576) became the Brisbane place's station on the owner's approval (22 Dec 2026), as the better
  // match for central Brisbane's temperature and humidity (1.5 km from the CBD; the airport is 13 km away on the bay).
  // Brisbane Airport is kept as its fallback (owner's choice), then Archerfield. Against the city, 15 Nov - 10 Dec:
  //   brisbanecity -> brisbane     T 0.96 (bias -0.47), Td 1.06  suitable
  //   brisbanecity -> archerfield  T 0.62 (bias -0.35), Td 0.53  suitable
  // Research note (owner, 22 Dec 2026): Archerfield agrees more closely with the city station than the airport does
  // for temperature and dew point. Recorded for future station-specific research; the order stays airport first.
  // No further station-selection changes until rainfall and wind representativeness have also been assessed.
  brisbanecity:Object.freeze({use:Object.freeze(['brisbane','archerfield']),reason:'Brisbane Airport (kept as fallback), then Archerfield'})
});
const PLAUSIBLE=Object.freeze({temperature_c:[-10,50],dew_point_c:[-30,35],relative_humidity_percent:[1,100],
  wind_kmh:[0,250],gust_kmh:[0,300],pressure_msl_hpa:[940,1060],rain_since_9am_mm:[0,1000]});
/** Whether a station response can be shown as current conditions. Pure. */
export function observationQuality(r){
  const problems=[];
  if(!r||r.status!=='ok'){
    problems.push(r?.status==='stale_observations'?'stale: last reading '+r.observation_age_minutes+' min old'
      :r?.status==='unavailable_not_zero'?'unavailable: feed could not be read':'not usable: '+(r?.status||'no response'));
  }
  const l=r?.latest||null;
  if(!l)problems.push('no latest reading');
  else{
    if(l.temperature_c===null||l.temperature_c===undefined)problems.push('missing temperature');
    if((l.relative_humidity_percent??null)===null&&(l.dew_point_c??null)===null)problems.push('missing humidity and dew point');
    for(const [k,[lo,hi]] of Object.entries(PLAUSIBLE)){
      const v=l[k];if(v!==null&&v!==undefined&&(v<lo||v>hi))problems.push('implausible '+k+' '+v);
    }
  }
  return {usable:problems.length===0,problems};
}
const reporting=(key,r)=>{const s=STATIONS[key]||stationFor(key);return s?{key,wmo:s.station,label:r?.station_label||s.label}:{key,wmo:null,label:r?.station_label||key};};
// Field-level rainfall fallback (owner request 21 Dec 2026). A station whose reading is otherwise usable can be missing
// its rain-since-9-am value (Sunshine Coast Airport, 21 Dec: ten readings in a row). The station's own values are kept
// as they are, and its own rain value stays missing. A configured alternative station's rain is offered separately,
// under field_fallbacks.rain_since_9am_mm, with that station's name, BOM number, reading time, age and source. It is
// never written into `latest`, never combined with another station's total, never a forecast and never zero-filled.
// The installed app reads only latest.rain_since_9am_mm, so it keeps showing rain as unavailable: it has no way to
// show the other station beside that one value.
const AEST_MS=10*3600e3;
/** Start of the 9 am-to-9 am rain period a reading belongs to, as 'YYYY-MM-DD' (AEST). A 9:00 reading closes the
 *  previous period: BOM's rain since 9 am resets after it. Pure. */
export function rainPeriodStart(ms){
  const t=new Date(ms+AEST_MS),mins=t.getUTCHours()*60+t.getUTCMinutes()+(t.getUTCSeconds()||t.getUTCMilliseconds()?1:0);
  const day=new Date(Date.UTC(t.getUTCFullYear(),t.getUTCMonth(),t.getUTCDate())-(mins<=540?86400e3:0));
  return day.toISOString().slice(0,10);
}
const aestClock=ms=>new Date(ms).toLocaleString('en-AU',{timeZone:'Australia/Brisbane',hour:'numeric',minute:'2-digit',hour12:true});
/** Whether another station's rain-since-9-am can stand in for a missing value, now. Pure. */
export function alternativeRainCheck(r,nowMs,primaryTimeUtc=null){
  const problems=[],l=r?.latest||null,v=l?.rain_since_9am_mm;
  if(!r||r.status!=='ok')problems.push(r?.status==='stale_observations'?'stale: last reading '+r.observation_age_minutes+' min old':'not usable: '+(r?.status||'no response'));
  if(v===null||v===undefined)problems.push('rain since 9 am missing');
  else if(!(Number.isFinite(v)&&v>=0&&v<=1000))problems.push('implausible rain since 9 am '+v);
  const t=Date.parse(l?.time_utc||r?.observed_utc||'');
  if(!Number.isFinite(t))problems.push('no reading time');
  else{
    if(nowMs-t>90*60e3)problems.push('reading '+Math.round((nowMs-t)/60e3)+' min old');
    if(t-nowMs>5*60e3)problems.push('reading time in the future');
    if(rainPeriodStart(t)!==rainPeriodStart(nowMs))problems.push('reading belongs to the previous 9 am rain period');
    const pt=Date.parse(primaryTimeUtc||'');
    if(Number.isFinite(pt)&&rainPeriodStart(pt)!==rainPeriodStart(t))problems.push('different 9 am rain period from the main station reading');
  }
  return {usable:problems.length===0,problems,time_ms:t};
}
async function rainFieldFallback(key,primary,maxHistory,fetchStation,maxAlternatives,nowMs){
  const plan=STATION_FALLBACKS[key],want=reporting(key,primary),tried=[];
  for(const alt of (plan?.use||[]).slice(0,maxAlternatives)){
    const r=await fetchStation(alt,maxHistory).catch(e=>({status:'unavailable_not_zero',errors:[String(e?.message||e).slice(0,120)]}));
    const c=alternativeRainCheck(r,nowMs,primary?.latest?.time_utc||primary?.observed_utc);
    tried.push({station:alt,status:r?.status??null,problems:c.problems});
    if(!c.usable)continue;
    const got=reporting(alt,r),v=r.latest.rain_since_9am_mm,age=Math.round((nowMs-c.time_ms)/60e3);
    const label=new Date(nowMs+AEST_MS).getUTCHours()<9?'Rain since 9 am yesterday':'Rain since 9 am';
    return {status:'alternative_station',value_mm:v,period_start_aest:rainPeriodStart(c.time_ms)+' 09:00',period_label:label,
      station:alt,station_label:got.label,wmo:got.wmo,observed_utc:new Date(c.time_ms).toISOString(),observation_age_minutes:age,
      source:'BOM automatic weather station '+got.label+' ('+got.wmo+'), measured',
      reason:want.label+' ('+want.wmo+') reports no rain since 9 am in its latest reading',
      display:label+': '+v.toFixed(1)+' mm · Measured at '+got.label+' · '+aestClock(c.time_ms)+' AEST',
      note:'Measured at '+got.label+', not at '+want.label+' or the place itself. Not combined with any other station, and not a forecast. '+
        want.label+"'s own rain value stays missing and is used again as soon as it reports.",tried};
  }
  return {status:'unavailable',value_mm:null,reason:want.label+' ('+want.wmo+') reports no rain since 9 am'+(tried.length?'; no alternative station passed the checks':'; no alternative station is configured'),
    display:'Rain since 9 am: unavailable',tried};
}
/** Current conditions for a station, falling back to its preferred alternative when its own reading is unusable. */
/**
 * The configured alternative stations' own current readings, alongside the place station's (AR3): each as measured, with its
 * setting, never averaged or adjusted. Only for /api/observations with nearby=1 (one cached BOM request per alternative).
 */
export async function nearbyStations(key,fetchStation=stationObservations){
  const plan=STATION_FALLBACKS[key];
  if(!plan)return [];
  return Promise.all(plan.use.slice(0,2).map(async alt=>{
    const r=await fetchStation(alt,0).catch(e=>({status:'unavailable_not_zero',errors:[String(e?.message||e).slice(0,120)]}));
    const st=STATIONS[alt];
    return {station:alt,station_label:st?.label||alt,station_setting:STATION_SETTINGS[alt]||null,role:plan.reason,status:r?.status??null,
      station_location:st?{latitude:st.latitude,longitude:st.longitude}:null,observed_utc:r?.observed_utc??null,
      observation_age_minutes:r?.observation_age_minutes??null,latest:r?.latest||null,quality:observationQuality(r)};
  }));
}
export async function currentObservations(key='toowoomba',maxHistory=0,{fetchStation=stationObservations,maxAlternatives=Infinity,nowMs=Date.now(),nearby=false}={}){
  const primary=await fetchStation(key,maxHistory);
  if(primary?.status==='invalid_station')return primary;
  const q=observationQuality(primary);
  const near=nearby?await nearbyStations(key,fetchStation):null;
  const withNearby=o=>near?{...o,nearby_stations:near.filter(x=>x.station!==o.station),
    nearby_note:'Other stations configured for this place, each as measured, with its setting. Readings are never averaged or adjusted toward each other.'}:o;
  if(q.usable){
    const out=withNearby({...primary,reporting_station:reporting(key,primary)});
    const rain=primary.latest?.rain_since_9am_mm;
    // Only a missing value is filled from elsewhere; a reported 0.0 is a real measurement and stays.
    if(rain===null||rain===undefined)out.field_fallbacks={rain_since_9am_mm:await rainFieldFallback(key,primary,maxHistory,fetchStation,maxAlternatives,nowMs)};
    return out;
  }
  const plan=STATION_FALLBACKS[key];
  const tried=[];
  for(const alt of (plan?.use||[]).slice(0,maxAlternatives)){
    const r=await fetchStation(alt,maxHistory).catch(e=>({status:'unavailable_not_zero',errors:[String(e?.message||e).slice(0,120)]}));
    const aq=observationQuality(r);
    tried.push({station:alt,status:r?.status??null,problems:aq.problems});
    if(!aq.usable)continue;
    const want=reporting(key,primary),got=reporting(alt,r);
    return withNearby({...r,
      station:alt,station_label:got.label,requested_station:key,requested_station_label:want.label,
      reporting_station:got,
      latest:{...r.latest,station_name:got.label+' (standing in for '+want.label+')'},
      fallback:{active:true,requested_station:key,requested_wmo:want.wmo,requested_label:want.label,
        reporting_station:alt,reporting_wmo:got.wmo,reporting_label:got.label,reason:plan.reason,
        requested_problems:q.problems,requested_status:primary?.status??null,
        requested_observed_utc:primary?.observed_utc??null,requested_observation_age_minutes:primary?.observation_age_minutes??null,
        note:'These readings are from '+got.label+' (BOM '+got.wmo+'), because '+want.label+' (BOM '+want.wmo+') is '+q.problems.join('; ')+
          '. Each station keeps its own history; nothing is recorded under the other station.'}});
  }
  // No usable alternative: the station's own response, marked so a reading with no values is never shown as current.
  const missing=primary?.status==='ok'&&!q.usable;
  return withNearby({...primary,...(missing?{status:'missing_observations'}:{}),reporting_station:reporting(key,primary),
    quality:q,...(plan?{fallback:{active:false,requested_station:key,tried}}:{})});
}
