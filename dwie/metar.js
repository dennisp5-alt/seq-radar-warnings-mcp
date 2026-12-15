// Phase 4C: METAR source adapter (fixtures first; live access is approval-gated: dwie/approvals.js metar_live).
// Source: NOAA Aviation Weather Center Data API, https://aviationweather.gov/api/data/metar?ids=...&format=json
// (public, no key, rate-limited per IP). Aviation stations represent their aerodrome, not surrounding suburbs or terrain.
export const METAR_SOURCE = Object.freeze({ id: 'awc-metar', url: 'https://aviationweather.gov/api/data/metar', licence: 'US Government public data (AWC Data API terms)', rate_limit: '100 requests/minute per IP (published)', min_interval_s: 1 });

// verification: 'verified' = checked against a published source in Phase 4; 'to confirm' = confirm from the AWC station
// list on the first approved live fetch (location, elevation and cadence are then recorded, never assumed).
export const METAR_STATIONS = Object.freeze({
  YBWW: { name: 'Toowoomba Wellcamp', region: 'Toowoomba and the Darling Downs', lat: -27.5583, lon: 151.7933, elev_m: 460, cadence_min: 30, auto: true, verification: 'verified (airport data: 1,509 ft; half-hourly AUTO METAR)', note: 'about 12 km west of Toowoomba city on the plateau; not the escarpment edge' },
  YBOK: { name: 'Oakey', region: 'Darling Downs', verification: 'to confirm' },
  YAMB: { name: 'Amberley', region: 'Lockyer Valley and Ipswich', verification: 'to confirm' },
  YBBN: { name: 'Brisbane Airport', region: 'Brisbane', verification: 'to confirm', note: 'coastal airport exposure; not representative of inland suburbs such as Higgins' },
  YBSU: { name: 'Sunshine Coast', region: 'Sunshine Coast', verification: 'to confirm', note: 'coastal; not representative of Mooloolah Valley or the hinterland' },
  YTWB: { name: 'Toowoomba aerodrome', verification: 'no METAR found (nearest report is YBWW)' },
});

const n = (s) => (s.startsWith('M') ? -Number(s.slice(1)) : Number(s));
/** Parse a raw METAR/SPECI. Unparsed groups are kept, never guessed. */
export function parseMetar(raw, { refUtc } = {}) {
  const tokens = raw.trim().replace(/=$/, '').split(/\s+/);
  const out = { raw, type: 'METAR', station: null, time_utc: null, auto: false, wind: null, visibility_m: null, cavok: false, weather: [], clouds: [], temperature_c: null, dew_point_c: null, qnh_hpa: null, rain_since_9am_mm: null, unparsed: [], problems: [] };
  let k = 0;
  if (tokens[k] === 'METAR' || tokens[k] === 'SPECI') out.type = tokens[k++];
  if (/^[A-Z]{4}$/.test(tokens[k] || '')) out.station = tokens[k++]; else out.problems.push('station missing');
  const tm = (tokens[k] || '').match(/^(\d{2})(\d{2})(\d{2})Z$/);
  if (tm) {
    k++; const ref = new Date(refUtc ? Date.parse(refUtc) : Date.now());
    let d = new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), +tm[1], +tm[2], +tm[3]));
    if (d - ref > 2 * 864e5) d = new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth() - 1, +tm[1], +tm[2], +tm[3]));   // previous month
    out.time_utc = d.toISOString().slice(0, 16) + 'Z';
  } else out.problems.push('time missing');
  let rmk = false;
  for (; k < tokens.length; k++) {
    const t = tokens[k];
    if (t === 'RMK') { rmk = true; continue; }
    if (rmk) { const rf = t.match(/^RF(\d{2}\.\d|\d{3})\/(\d{3}\.\d|\d{4})$/); if (rf) out.rain_since_9am_mm = Number(rf[2].includes('.') ? rf[2] : rf[2] / 10); else out.unparsed.push(t); continue; }
    let m;
    if (t === 'AUTO' || t === 'COR') { if (t === 'AUTO') out.auto = true; }
    else if ((m = t.match(/^(\d{3}|VRB)(\d{2,3})(?:G(\d{2,3}))?(KT|MPS)$/))) { const f = m[4] === 'KT' ? 1.852 : 3.6;
      out.wind = { from_deg: m[1] === 'VRB' ? null : +m[1], variable: m[1] === 'VRB', speed_kmh: Math.round(+m[2] * f), gust_kmh: m[3] ? Math.round(+m[3] * f) : null, calm: +m[2] === 0 }; }
    else if ((m = t.match(/^(\d{3})V(\d{3})$/)) && out.wind) out.wind.varying = [+m[1], +m[2]];
    else if (t === 'CAVOK') { out.cavok = true; out.visibility_m = 10000; }
    else if (/^\d{4}$/.test(t) && out.visibility_m === null) out.visibility_m = +t === 9999 ? 10000 : +t;
    else if (/^\/\/(\/\/)?$/.test(t)) out.weather.push({ code: t, meaning: 'present weather not reported (automatic station)' });
    else if ((m = t.match(/^(-|\+|VC)?(TS|SH)?(RA|DZ|GR|GS|SN|FG|BR|HZ|FU|DU|SQ|UP)?$/)) && (m[2] || m[3])) out.weather.push({ code: t, intensity: m[1] || '', descriptor: m[2] || '', phenomenon: m[3] || '' });
    else if ((m = t.match(/^(FEW|SCT|BKN|OVC)(\d{3}|\/\/\/)(CB|TCU|\/\/\/)?$/))) out.clouds.push({ cover: m[1], base_ft: m[2] === '///' ? null : +m[2] * 100, type: m[3] && m[3] !== '///' ? m[3] : null });
    else if (/^(NCD|NSC|SKC|CLR)$/.test(t)) out.clouds.push({ cover: t, base_ft: null });
    else if ((m = t.match(/^(M?\d{2})\/(M?\d{2})?$/))) { out.temperature_c = n(m[1]); out.dew_point_c = m[2] ? n(m[2]) : null; }
    else if ((m = t.match(/^Q(\d{4})$/))) out.qnh_hpa = +m[1];
    else out.unparsed.push(t);
  }
  return out;
}
/** AWC JSON record → the same shape, keeping the raw text as the original. */
export function fromAwcJson(rec) {
  const p = parseMetar(rec.rawOb || '', { refUtc: rec.reportTime || rec.obsTime });
  return { ...p, source: METAR_SOURCE.id, awc: { temp: rec.temp ?? null, dewp: rec.dewp ?? null, altim: rec.altim ?? null, lat: rec.lat ?? null, lon: rec.lon ?? null, elev: rec.elev ?? null } };
}
