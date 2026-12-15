// Phase 4F: satellite, radar and lightning source registry, metadata and interpretation safeguards. No live downloads:
// satellite_pilot and nci_radar_download stay disabled in dwie/approvals.js. These products stay separate from
// production warnings and official radar displays.
export const REMOTE_SOURCES = Object.freeze({
  himawari: { kind: 'satellite', provider: 'JMA via NOAA Open Data Dissemination (AWS bucket noaa-himawari9; Himawari-8 served as backup after the 11 Oct 2025 Himawari-9 imaging failure)', licence: 'free and open (JMA data distributed by NOAA)', access: 'anonymous S3', status: 'researched; not fetched', approval: 'satellite_pilot' },
  bom_radar_images: { kind: 'radar', provider: 'Bureau of Meteorology', licence: 'BOM copyright; images, not measurements; no redistribution', status: 'existing authorised display only', approval: null },
  nci_radar_l1b: { kind: 'radar', provider: 'Australian Operational Weather Radar Dataset (NCI)', licence: 'to be confirmed', status: 'blocked by licensing confirmation', approval: 'nci_radar_download' },
  lightning: { kind: 'lightning', provider: 'none suitable', licence: 'no free, licence-compatible Australian source confirmed', status: 'deferred (future capability)', approval: null },
});
export const RADARS = Object.freeze({
  mt_stapylton: { name: 'Brisbane (Mt Stapylton)', lat: -27.718, lon: 153.24, doppler: true, availability: 'operational (BOM listing)' },
  marburg: { name: 'Brisbane (Marburg)', doppler: true, availability: 'operational (BOM listing); position to confirm' },
  gympie: { name: 'Gympie (Mt Kanigan)', availability: 'operational (BOM listing); position to confirm' },
  toowoomba: { name: 'Toowoomba', availability: 'listed by BOM; operational status to confirm before use' },
});

/** Satellite image metadata: refused unless the satellite is named (never assumed to be Himawari-9). */
export function satelliteRecord(m) {
  const need = ['satellite', 'sensor', 'channel', 'obs_utc', 'retrieval_utc', 'resolution_km', 'coverage', 'licence', 'processing'];
  const missing = need.filter(k => m?.[k] === undefined || m?.[k] === null || m?.[k] === '');
  if (missing.length) return { ok: false, reason: `satellite metadata missing: ${missing.join(', ')}` };
  if (!/^Himawari-(8|9)$/.test(m.satellite) && !m.satellite_other_ok) return { ok: false, reason: `unrecognised satellite "${m.satellite}"` };
  return { ok: true, record: { ...m, evidence_class: 'observation (remote sensing)', caveats: ['cloud-top brightness temperature, not rainfall or hail', 'parallax displacement of high cloud tops (several km poleward-westward at SEQ latitudes for deep convection)'] } };
}

// Geostationary projection (CGMS LRIT/HRIT normalised geostationary projection), Himawari AHI full disk.
const H = 42164.0, REQ = 6378.137, RPOL = 6356.7523;
/** Line/column of a lat/lon in a full-disk image of `lines` rows (e.g. 5500 for 2 km IR), and its 10-segment index. */
export function fullDiskPosition(lat, lon, { subLon = 140.7, lines = 5500, cfac, lfac } = {}) {
  const rad = Math.PI / 180, c_lat = Math.atan((RPOL * RPOL) / (REQ * REQ) * Math.tan(lat * rad));
  const rl = RPOL / Math.sqrt(1 - ((REQ * REQ - RPOL * RPOL) / (REQ * REQ)) * Math.cos(c_lat) ** 2);
  const r1 = H - rl * Math.cos(c_lat) * Math.cos((lon - subLon) * rad), r2 = -rl * Math.cos(c_lat) * Math.sin((lon - subLon) * rad), r3 = rl * Math.sin(c_lat);
  if (r1 * (r1 - H) + r2 * r2 + r3 * r3 > 0) return { visible: false };   // behind the disk edge
  const rn = Math.sqrt(r1 * r1 + r2 * r2 + r3 * r3), x = Math.atan(-r2 / r1) / rad, y = Math.asin(-r3 / rn) / rad;
  const scale = lines / 17.6;   // the AHI full disk spans about ±8.8° of scan angle
  const col = Math.round(lines / 2 + x * (cfac ?? scale)), line = Math.round(lines / 2 + y * (lfac ?? scale));
  return { visible: true, line, col, segment: Math.min(10, Math.floor((line - 1) / (lines / 10)) + 1) };
}
/** Segments needed for a bounding box (so only those files would be fetched, never routine full disks). */
export function segmentsFor(bbox, o) {
  const s = new Set();
  for (const lat of [bbox.n, bbox.s]) for (const lon of [bbox.w, bbox.e]) { const p = fullDiskPosition(lat, lon, o); if (p.visible) s.add(p.segment); }
  return [...s].sort((a, b) => a - b);
}

/** Cloud-top cooling over a time series of minimum brightness temperatures (K). Never a severe-weather verdict. */
export function cloudTopCooling(series) {
  const s = series.filter(x => Number.isFinite(x.tb_min_k)).sort((a, b) => Date.parse(a.obs_utc) - Date.parse(b.obs_utc));
  if (s.length < 2) return { status: 'unavailable', reason: 'fewer than two images' };
  const a = s[0], b = s.at(-1), mins = (Date.parse(b.obs_utc) - Date.parse(a.obs_utc)) / 60e3;
  const rate = Math.round((b.tb_min_k - a.tb_min_k) / (mins / 15) * 10) / 10;
  return { status: 'ok', cooling_k_per_15min: rate, coldest_k: Math.min(...s.map(x => x.tb_min_k)), signature: rate <= -4 ? 'rapid cloud-top cooling (growing convection)' : 'no rapid cooling',
    caution: 'Cold or cooling cloud tops alone are not proof of severe weather.' };
}
/** Radar reflectivity interpretation: an inferred hazard at most, never a measured hail size, wind speed or tornado. */
export function interpretReflectivity({ max_dbz, echo_top_km }) {
  const inferred = [];
  if (Number.isFinite(max_dbz) && max_dbz >= 55) inferred.push('intense precipitation core; hail possible (inferred, size unknown)');
  else if (Number.isFinite(max_dbz) && max_dbz >= 45) inferred.push('heavy rain core (inferred)');
  if (Number.isFinite(echo_top_km) && echo_top_km >= 12) inferred.push('deep convection (echo top ≥ 12 km)');
  return { class: 'inferred hazard (not a confirmed observation)', inferred, not_inferred: ['hail size', 'damaging wind speed', 'tornado occurrence'] };
}
/** Lightning: radar proxies are labelled as proxies and never stored as lightning detections. */
export function lightningEvidence({ detections, proxy }) {
  if (Array.isArray(detections) && detections.length) return { class: 'lightning detection', source_required: true, ok: false, reason: 'no licensed lightning source is configured' };
  if (proxy) return { class: 'radar proxy (not lightning detection)', value: proxy };
  return { class: 'none', note: 'no lightning information' };
}
