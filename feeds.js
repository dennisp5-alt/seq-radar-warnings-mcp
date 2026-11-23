// SEQ Radar & Warnings data providers for Cloudflare Workers.
// These feeds can be unavailable or delayed; never infer an all-clear.
import { USER_AGENT, reuseFor } from './resilience.js';
// One request reuses a feed fetched in the last minute (the snapshot's sections and its health checks used
// to download radar and warnings twice). Official warnings are never reused for longer than this.
export const FEED_REUSE_MS=60000;
import { XMLParser } from 'fast-xml-parser';

export const RAINVIEWER = 'https://api.rainviewer.com/public/weather-maps.json';
// Queensland Government CAP-AU feed. The old publiccontent-qld-alerts host stopped carrying alerts
// (checked 16 Nov 2026); this is the host the feed is published on now.
export const QLD_CAP = 'https://publiccontent-gis-psba-qld-gov-au.s3.ap-southeast-2.amazonaws.com/content/Feeds/StormFloodCycloneWarnings/StormWarnings_capau.xml';
// www.bom.gov.au answers automated requests with 403; reg.bom.gov.au serves the same feed.
export const BOM_RSS = 'https://reg.bom.gov.au/fwo/IDZ00056.warnings_qld.xml';
const BOM_WARNINGS = 'https://www.bom.gov.au/weather-and-climate/warnings-and-alerts';
const QLD_WARNINGS = 'https://www.disaster.qld.gov.au/current-warnings';

const parser = new XMLParser({ ignoreAttributes: false, removeNSPrefix: true, trimValues: true, parseTagValue: false, textNodeName: '#text' });
const stamp = (unix) => new Date(unix * 1000).toISOString();
const now = () => new Date().toISOString();
const arr = (value) => value == null ? [] : (Array.isArray(value) ? value : [value]);
function s(value) {
  if (value == null) return '';
  if (typeof value === 'string' || typeof value === 'number') return String(value).trim();
  if (Array.isArray(value)) return value.map(s).filter(Boolean).join(' ');
  if (typeof value === 'object') return s(value['#text'] ?? value['@_href'] ?? '');
  return '';
}
function ownText(node, ...fields) {
  for (const field of fields) {
    const t = s(node?.[field]);
    if (t) return t;
  }
  return '';
}
async function get(url, type, max = 2_500_000) {
  // Only hard-coded source URLs. One bounded retry on transient failures.
  let last;
  for(let attempt=0;attempt<2;attempt++){
    try{
      const res = await fetch(url, { headers: { 'Accept': type, 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(8500), cf: { cacheTtl: 90, cacheEverything: true } });
      if (!res.ok) {
        const err=new Error('HTTP ' + res.status + ' from source');
        err.retryable=[408,425,429,500,502,503,504].includes(res.status);
        throw err;
      }
      const text = await res.text();
      if (text.length > max) throw Object.assign(new Error('Source response too large'),{retryable:false});
      return text;
    } catch(e) {
      last=e;
      if(e.retryable===false||attempt===1)break;
      await new Promise(resolve=>setTimeout(resolve,220));
    }
  }
  throw last||new Error('Weather source unavailable');
}

export function radarFrames(){return reuseFor('radar-frames',FEED_REUSE_MS,radarFramesFresh);}
async function radarFramesFresh() {
  const checked_utc = now();
  try {
    const json = JSON.parse(await get(RAINVIEWER, 'application/json', 600_000));
    if (json.host !== 'https://tilecache.rainviewer.com') throw new Error('Unrecognized radar tile hostname');
    const frames = arr(json.radar?.past).filter((f) => Number.isInteger(f?.time) && typeof f.path === 'string' && f.path.startsWith('/v2/radar/'));
    frames.sort((a,b)=>a.time-b.time);
    if (!frames.length) throw new Error('No valid historical radar frames');
    const age = Math.round((Date.now()/1000 - frames[frames.length-1].time)/6)/10;
    return {
      status: age >= -2 && age <= 30 ? 'ok' : 'stale_or_future_frame',
      checked_utc,
      newest_frame_utc: stamp(frames[frames.length-1].time),
      newest_frame_age_minutes: age,
      frames: frames.slice(-15).map(f=>({time_utc:stamp(f.time),timestamp:f.time,path:f.path})),
      host: json.host,
      attribution: 'Radar imagery: RainViewer — https://www.rainviewer.com/',
      limitations: 'Past radar frames, not a future nowcast. Zoom 0–7; geographic coverage and feed freshness vary.'
    };
  } catch(e) {
    return { status:'unavailable', checked_utc, error: String(e.message || e).slice(0,300), official_radar:'https://www.bom.gov.au/weather-and-climate/rain-radar-and-weather-maps' };
  }
}

export async function radarTile(latitude, longitude, zoom=6) {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude)>90 || Math.abs(longitude)>180) return {status:'invalid_coordinates'};
  if (!Number.isInteger(zoom) || zoom<0 || zoom>7) return {status:'invalid_zoom', note:'Free RainViewer zoom range 0–7'};
  const result = await radarFrames();
  if (result.status!=='ok') return {status:'unavailable_or_stale', details:result, note:'Never present stale radar as live.'};
  const frame = result.frames[result.frames.length-1];
  const tile = result.host + frame.path + '/512/' + zoom + '/' + latitude.toFixed(5) + '/' + longitude.toFixed(5) + '/2/1_1.png';
  return {status:'ok', url:tile, timestamp_utc:frame.time_utc, frame_age_minutes:result.newest_frame_age_minutes, attribution:result.attribution, limitations:'This is one coordinate-centred image tile, not an animated storm-track map. No rain on a tile does not guarantee no severe weather.'};
}

function collectEntries(root) {
  const found=[];
  function visit(node,depth) {
    if (!node || typeof node!=='object' || depth>9 || found.length>=150) return;
    if (Array.isArray(node)) { for(const n of node) visit(n,depth+1); return; }
    for(const [name,child] of Object.entries(node)) {
      const key=name.split(':').pop().toLowerCase();
      if (['alert','item','entry'].includes(key)) found.push(...arr(child));
      else if (!name.startsWith('@') && typeof child==='object') visit(child,depth+1);
    }
  }
  visit(root,0);
  return found.slice(0,120);
}

function warningValidity(node, info, title, nowMs = Date.now()) {
  const issuedStatus=ownText(node,'status');
  const msgType=ownText(node,'msgType');
  if (/test|exercise|system/i.test(issuedStatus)) return 'test_or_exercise_not_live';
  if (/cancel/i.test(msgType) || /\b(final|cancelled|canceled|cancellation)\b/i.test(title)) return 'final_or_cancellation_notice';
  const expiry=Date.parse(ownText(info,'expires'));
  if(Number.isFinite(expiry))return expiry<=nowMs?'past_stated_expiry':'before_stated_expiry_not_independently_verified';
  return 'current_status_not_verified';
}
// CAP <references>: space-separated "sender,identifier,sent" triples; the identifiers are kept.
function referencedIds(text){
  return String(text||'').trim().split(/\s+/).map(t=>t.split(',')).filter(p=>p.length>=2).map(p=>p[1]).slice(0,40);
}
function officialWarningLink(...candidates) {
  for(const c of candidates) {
    const candidate=s(c);
    if(!/^https?:\/\//i.test(candidate))continue;
    try{
      const parsed=new URL(candidate);
      const host=parsed.hostname.toLowerCase();
      if(host==='bom.gov.au'||host.endsWith('.bom.gov.au')||host==='qld.gov.au'||host.endsWith('.qld.gov.au')){
        parsed.protocol='https:';
        return parsed.toString();
      }
    }catch{}
  }
  return null;
}

// One item per CAP <info> block: a BOM message can carry an active warning and, in a second block,
// the cancellation for other districts. RSS items have no <info> and give one item each.
export function parseWarnings(xml, source, nowMs = Date.now()) {
  const root = parser.parse(xml);
  const nodes=collectEntries(root);
  const seen=new Set(), items=[];
  for (const node of nodes) {
    if (!node || typeof node!=='object') continue;
    const infos = arr(node.info).length ? arr(node.info) : [node];
    const issued=ownText(node,'sent','pubDate','updated','published');
    const identifier=ownText(node,'identifier');
    const references=referencedIds(ownText(node,'references'));
    infos.forEach((info, k) => {
      const areaNodes=arr(info.area);
      const areas=areaNodes.map(a=>ownText(a,'areaDesc')).filter(Boolean).slice(0,20);
      // CAP polygons as supplied ("lat,lon lat,lon …"); validated before use in localwarnings.js.
      const polygons=areaNodes.flatMap(a=>arr(a.polygon).map(p=>s(p))).filter(Boolean).slice(0,10).map(p=>p.slice(0,20000));
      const geocodes=areaNodes.flatMap(a=>arr(a.geocode).map(g=>({name:ownText(g,'valueName'),value:ownText(g,'value')}))).filter(g=>g.value).slice(0,40);
      // Feeds can put line breaks and runs of spaces inside titles; they are collapsed to single spaces.
      const title=(ownText(info,'headline','event') || ownText(node,'title') || 'Weather warning').replace(/\s+/g,' ').trim();
      const summary=(ownText(info,'description') || ownText(node,'description','summary') || '').replace(/\s+/g,' ').trim();
      const id=(identifier || ownText(node,'guid','id') || (title + '|' + issued + '|' + summary.slice(0,20))) + (infos.length>1?'#'+k:'');
      if (seen.has(id)) return;
      seen.add(id);
      const directLink=officialWarningLink(ownText(node,'web'),ownText(info,'web'),ownText(node,'link'),ownText(node,'guid'));
      const originalLink=directLink || (source===QLD_CAP?QLD_WARNINGS:BOM_WARNINGS);
      const parsedIssued=Date.parse(issued);
      items.push({
        title:title.slice(0,200),summary:summary.slice(0,800),areas,issued,
        issued_utc:Number.isFinite(parsedIssued)?new Date(parsedIssued).toISOString():null,
        effective:ownText(info,'effective')||null,expires:ownText(info,'expires'),severity:ownText(info,'severity'),urgency:ownText(info,'urgency'),
        status:ownText(node,'status'),message_type:ownText(node,'msgType'),identifier:identifier||null,references,
        validity:warningValidity(node,info,title,nowMs),direct_warning_link:!!directLink,polygons,geocodes,
        url:originalLink,source
      });
    });
  }
  return items.slice(0,80);
}

export function queenslandWarnings(){return reuseFor('qld-warnings',FEED_REUSE_MS,queenslandWarningsFresh);}
async function queenslandWarningsFresh() {
  const checked_utc=now(), sources_retrieved=[], warnings=[], errors=[];
  const feeds = [[QLD_CAP,'application/xml'],[BOM_RSS,'application/rss+xml']];
  for (const [url, accept] of feeds) {
    try {
      const xml=await get(url,accept);
      const parsed=parseWarnings(xml,url);
      if (!/<\s*(?:\w+:)?(?:alert|rss|feed|alerts|EDXLDistribution)\b/i.test(xml.slice(0,3000))) throw new Error('Unexpected source document format; first bytes: ' + xml.slice(0, 170).replace(/\\s+/g, ' '));
      sources_retrieved.push({source:url, entries:parsed.length, raw_cap_alert_tags:(xml.match(/<(?:[\w.-]+:)?alert(?:\s|>)/gi)||[]).length});
      warnings.push(...parsed);
    } catch(e) { errors.push({source:url, error:String(e.message||e).slice(0,250)}); }
  }
  if (!sources_retrieved.length) return {status:'unavailable_not_all_clear', checked_utc,warnings:[],errors,official_pages:[QLD_WARNINGS,BOM_WARNINGS],note:'WARNING STATUS UNKNOWN. Open official BOM/Queensland warning pages.'};
  return {status:errors.length?'partial_feed_failure':'feed_retrieved', checked_utc,sources_retrieved, total_items:warnings.length,warnings:warnings.sort((a,b)=>(Date.parse(b.issued)||0)-(Date.parse(a.issued)||0)).slice(0,120),errors,official_pages:[QLD_WARNINGS,BOM_WARNINGS], note:'Items may be expired, superseded, or outside your area. Zero entries is NOT an all-clear. Check official maps, warning areas, and expiry before acting.'};
}
