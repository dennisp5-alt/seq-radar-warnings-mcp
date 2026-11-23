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
        station_location:{latitude:station.latitude,longitude:station.longitude},
        feed_location:{latitude:num(data[0]?.lat),longitude:num(data[0]?.lon)},
        observed_utc:history[0].time_utc,observation_age_minutes:age,latest:history[0],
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
