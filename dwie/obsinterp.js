// Phase 4C: regional observational interpretation. Every statement is labelled 'observed' (a measured change) or
// 'inferred' (a process the change suggests). Inferences are hypotheses for the investigator, not conclusions.
const last = (s) => s.at(-1), byTime = (s) => s.slice().sort((a, b) => Date.parse(a.time_utc) - Date.parse(b.time_utc));
const at = (s, hoursBack) => { const t = Date.parse(last(s).time_utc) - hoursBack * 3600e3; let best = null; for (const r of s) if (Math.abs(Date.parse(r.time_utc) - t) <= 20 * 60e3) best = r; return best; };
const onshore = (d) => Number.isFinite(d) && d >= 45 && d <= 160;   // NE–SE: onshore for the SEQ coast

/**
 * @param {{[station:string]: {kind:'coastal'|'inland'|'plateau'|'valley', series:Array}}} stations  QC-usable reports only
 * @param {{forecast?: {[station]: {valid_utc, dew_point_c, temperature_c}}, convectiveTempC?: {[station]: number}}} ctx
 */
export function interpretRegion(stations, { forecast = {}, convectiveTempC = {} } = {}) {
  const findings = [];
  const add = (kind, station, text, evidence) => findings.push({ kind, station, text, evidence });
  for (const [st, { kind, series }] of Object.entries(stations)) {
    const s = byTime(series); if (s.length < 2) { add('observed', st, 'too few reports to assess change', {}); continue; }
    const now = last(s), h3 = at(s, 3);
    if (h3 && Number.isFinite(now.pressure_msl_hpa) && Number.isFinite(h3.pressure_msl_hpa)) {
      const dp = Math.round((now.pressure_msl_hpa - h3.pressure_msl_hpa) * 10) / 10;
      add('observed', st, `3-hour pressure tendency ${dp > 0 ? '+' : ''}${dp} hPa`, { from: h3.time_utc, to: now.time_utc });
      if (dp >= 2) add('inferred', st, 'rising pressure: possible ridge or change moving through (hypothesis)', { dp });
    }
    if (h3 && Number.isFinite(now.dew_point_c) && Number.isFinite(h3.dew_point_c)) {
      const dd = Math.round((now.dew_point_c - h3.dew_point_c) * 10) / 10;
      add('observed', st, `3-hour dew-point change ${dd > 0 ? '+' : ''}${dd} °C`, {});
      if (dd <= -3 && kind !== 'coastal') add('inferred', st, 'inland drying: deep mixing or a drier air mass (hypothesis)', { dd });
      if (dd >= 2) add('inferred', st, 'moistening: moisture advection or an onshore change arriving (hypothesis)', { dd });
    }
    if (h3 && Number.isFinite(now.wind_dir_deg) && Number.isFinite(h3.wind_dir_deg) && !onshore(h3.wind_dir_deg) && onshore(now.wind_dir_deg))
      add('observed', st, `wind turned onshore (${h3.wind_dir_deg}° → ${now.wind_dir_deg}°) between ${h3.time_utc} and ${now.time_utc}`, {});
    if (Number.isFinite(convectiveTempC[st]) && Number.isFinite(now.temperature_c)) {
      const gap = Math.round((convectiveTempC[st] - now.temperature_c) * 10) / 10;
      add('observed', st, gap <= 0 ? `temperature has reached the model convective temperature (${convectiveTempC[st]} °C)` : `${gap} °C below the model convective temperature (${convectiveTempC[st]} °C)`, { model_value: true });
    }
    const f = forecast[st];
    if (f && Number.isFinite(f.dew_point_c) && Number.isFinite(now.dew_point_c) && Math.abs(Date.parse(f.valid_utc) - Date.parse(now.time_utc)) <= 30 * 60e3) {
      const e = Math.round((now.dew_point_c - f.dew_point_c) * 10) / 10;
      add('observed', st, `observed dew point ${e > 0 ? '+' : ''}${e} °C versus the forecast for this time`, { forecast: f });
      if (e <= -2) add('inferred', st, 'moisture running below forecast: the forecast instability may be overstated here (scenario-failure signal)', { e });
      if (e >= 2) add('inferred', st, 'moisture running above forecast: instability may be understated here', { e });
    }
  }
  const coast = Object.entries(stations).filter(([, v]) => v.kind === 'coastal').map(([k, v]) => last(byTime(v.series))?.dew_point_c).filter(Number.isFinite);
  const inland = Object.entries(stations).filter(([, v]) => v.kind !== 'coastal').map(([k, v]) => last(byTime(v.series))?.dew_point_c).filter(Number.isFinite);
  if (coast.length && inland.length) {
    const g = Math.round((Math.max(...coast) - Math.min(...inland)) * 10) / 10;
    add('observed', 'region', `coast-to-inland dew-point difference ${g} °C`, {});
    if (g >= 6) add('inferred', 'region', 'coastal moisture has not penetrated inland (hypothesis: a dry line or mixing over the ranges)', { g });
  }
  const tw = stations.toowoomba?.series, ga = stations.gatton?.series;
  if (tw?.length && ga?.length) {
    const a = last(byTime(tw)), b = last(byTime(ga)), hr = (new Date(Date.parse(a.time_utc) + 10 * 3600e3)).getUTCHours();
    if (Math.abs(Date.parse(a.time_utc) - Date.parse(b.time_utc)) <= 30 * 60e3 && (hr >= 20 || hr <= 7) && Number.isFinite(a.temperature_c) && Number.isFinite(b.temperature_c)) {
      const d = Math.round((a.temperature_c - b.temperature_c) * 10) / 10;
      add('observed', 'escarpment', `Toowoomba minus Gatton ${d} °C at night (mixed atmosphere ≈ −3.6 °C)`, {});
      if (d >= -2) add('inferred', 'escarpment', 'Lockyer Valley cold pooling / inversion likely (hypothesis)', { d });
    }
  }
  return { findings, note: "'observed' = measured change; 'inferred' = possible process, unverified." };
}
