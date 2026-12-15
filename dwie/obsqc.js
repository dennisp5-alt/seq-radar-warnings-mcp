// Phase 4C: observation quality control layer. Adds flags beside the Phase 2 checks (dwie/observations.js
// qualityControl, unchanged). The original reported values are never rewritten: every result carries them as given.
export const OBSQC_VERSION = 'obsqc-1';
const mins = (a, b) => (Date.parse(a) - Date.parse(b)) / 60e3;

/**
 * @param {Array} reports  one station's reports (time_utc, temperature_c, dew_point_c, wind_kmh|wind, pressure fields)
 * @param {{retrievedUtc, cadenceMin, staleMin, station, neighbours?, modelElevationM?}} o
 */
export function qcSeries(reports, { retrievedUtc, cadenceMin = 30, staleMin, station = {}, neighbours = [], modelElevationM = null }) {
  const stale = staleMin ?? cadenceMin * 2.5;
  const sorted = reports.slice().sort((a, b) => Date.parse(a.time_utc) - Date.parse(b.time_utc));
  const seen = new Set(), out = [];
  for (let k = 0; k < sorted.length; k++) {
    const r = sorted[k], f = [], prev = sorted[k - 1];
    if (!r.time_utc || !Number.isFinite(Date.parse(r.time_utc))) f.push('timestamp:unreadable');
    else {
      if (mins(r.time_utc, retrievedUtc) > 10) f.push('timestamp:in_the_future');
      const key = `${r.time_utc}|${r.temperature_c}|${r.dew_point_c}`;
      if (seen.has(r.time_utc)) f.push(seen.has(key) ? 'duplicate:identical' : 'duplicate:conflicting_values_same_time');
      seen.add(r.time_utc); seen.add(key);
      if (prev && mins(r.time_utc, prev.time_utc) > cadenceMin * 2.5) f.push(`missing:gap_${Math.round(mins(r.time_utc, prev.time_utc))}_min`);
    }
    if (Number.isFinite(r.temperature_c) && Number.isFinite(r.dew_point_c) && r.dew_point_c > r.temperature_c + 0.5) f.push('physical:dew_point_above_temperature');
    if (prev && Number.isFinite(r.temperature_c) && Number.isFinite(prev.temperature_c)) {
      const dt = mins(r.time_utc, prev.time_utc);
      if (dt > 0 && dt <= 60 && Math.abs(r.temperature_c - prev.temperature_c) > 8) f.push('jump:temperature');
      if (dt > 0 && dt <= 60 && Number.isFinite(r.dew_point_c) && Number.isFinite(prev.dew_point_c) && Math.abs(r.dew_point_c - prev.dew_point_c) > 8) f.push('jump:dew_point');
    }
    const win = sorted.slice(Math.max(0, k - 5), k + 1);
    if (win.length === 6 && win.every(x => x.temperature_c === r.temperature_c && x.dew_point_c === r.dew_point_c) && mins(r.time_utc, win[0].time_utc) >= 120) f.push('frozen:temperature_and_dew_point_unchanged_2h');
    const qnh = r.qnh_hpa ?? null, msl = r.pressure_msl_hpa ?? null;
    if (qnh !== null && msl !== null && Math.abs(qnh - msl) > 3) f.push('pressure:qnh_and_msl_differ_by_more_than_3_hpa');
    if (r.wind?.variable || r.wind?.calm) f.push('wind:variable_or_calm (direction not usable)');
    if (r.auto && (r.weather || []).some(w => w.code?.startsWith('//'))) f.push('present_weather:not_reported_by_automatic_station');
    out.push({ original: r, flags: f, version: OBSQC_VERSION });
  }
  const last = sorted.at(-1);
  const series = [];
  if (!last) series.push('missing:no_reports');
  else if (mins(retrievedUtc, last.time_utc) > stale) series.push(`stale:latest_${Math.round(mins(retrievedUtc, last.time_utc))}_min_old`);
  if (Number.isFinite(station.elev_m) && Number.isFinite(modelElevationM) && Math.abs(station.elev_m - modelElevationM) > 100) series.push(`elevation:station_${station.elev_m}m_vs_model_${Math.round(modelElevationM)}m`);
  if (station.note) series.push(`exposure:${station.note}`);
  // Neighbour consistency (flag only): latest temperature more than 5 °C from every neighbour after a 6.5 K/km height allowance.
  if (last && Number.isFinite(last.temperature_c) && neighbours.length) {
    const diffs = neighbours.filter(nb => Number.isFinite(nb.temperature_c) && Math.abs(mins(nb.time_utc, last.time_utc)) <= 30)
      .map(nb => last.temperature_c - (nb.temperature_c - 6.5 * ((station.elev_m ?? 0) - (nb.elev_m ?? 0)) / 1000));
    if (diffs.length && diffs.every(d => Math.abs(d) > 5)) series.push('neighbours:conflicts_with_all_neighbours (flag only; may be real local weather)');
  }
  return { reports: out, series_flags: series, usable: out.filter(x => !x.flags.some(f => /^(timestamp|physical|duplicate:conflicting)/.test(f))).map(x => x.original), version: OBSQC_VERSION };
}
