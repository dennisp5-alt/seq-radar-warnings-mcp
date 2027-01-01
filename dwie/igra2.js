// Phase 4D: IGRA2 (NOAA NCEI Integrated Global Radiosonde Archive v2) parser and matched profile comparison.
// Live retrieval is approval-gated (approvals.igra2_fetch) and not reachable from this workspace's network.
// Format: IGRA2 data files, fixed width (header '#' lines; data lines with pressure in Pa, temperature in tenths °C,
// RH in tenths %, dew-point depression in tenths °C, wind direction °, speed tenths m/s; -9999 missing, -8888 removed).
export const IGRA2 = Object.freeze({ archive: 'IGRA2', station_id: 'ASM00094578', wmo: '94578', name: 'Brisbane Airport',
  url: 'https://www.ncei.noaa.gov/data/integrated-global-radiosonde-archive/access/data-y2d/ASM00094578-data-beg2026.txt.zip', licence: 'NOAA open data (cite IGRA2)',
  note: 'y2d file names change with the year (beg2021 until 2025, beg2026 on 1 Jan 2027): fetches read the directory listing first' });

const num = (s, scale = 1) => { const v = parseInt(s, 10); return v === -9999 || v === -8888 || Number.isNaN(v) ? null : v / scale; };
/** Release time (HHMM, UTC) placed on the right calendar day: IGRA2 stores the NOMINAL date, and a flight for 00 UTC is
 *  often released late the previous day (e.g. nominal 1 Jan 00Z, release 2318 = 31 Dec 23:18 UTC). Minutes '99' are
 *  unknown; hour '99' means the release time is unknown. */
export function releaseUtc(y, mo, d, hh, rel) {
  if (!/^\d{4}$/.test(rel) || rel.slice(0, 2) === '99') return { utc: null, minutes_known: false };
  const rh = +rel.slice(0, 2), mm = rel.slice(2) === '99' ? 0 : +rel.slice(2);
  if (rh > 23 || mm > 59) return { utc: null, minutes_known: false };
  let t = Date.UTC(+y, +mo - 1, +d, rh, mm);
  if (/^\d{2}$/.test(hh) && +hh <= 23) { const nom = Date.UTC(+y, +mo - 1, +d, +hh); if (t - nom > 12 * 3600e3) t -= 86400e3; else if (nom - t > 12 * 3600e3) t += 86400e3; }
  return { utc: new Date(t).toISOString().slice(0, 16) + 'Z', minutes_known: rel.slice(2) !== '99' };
}
export function parseIgra2(text, { retrievedUtc, checksum } = {}) {
  const out = []; let cur = null;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    if (line[0] === '#') {
      const id = line.slice(1, 12).trim(), y = line.slice(13, 17), mo = line.slice(18, 20), d = line.slice(21, 23), hh = line.slice(24, 26), rel = line.slice(27, 31);
      const hourKnown = /^\d{2}$/.test(hh) && +hh <= 23;
      const nominal = hourKnown ? `${y}-${mo}-${d}T${hh}:00Z` : null;
      const r = releaseUtc(y, mo, d, hh, rel);
      cur = { station_id: id, nominal_utc: nominal, nominal_date: `${y}-${mo}-${d}`, nominal_hour_known: hourKnown, release_utc: r.utc, release_time_known: r.utc !== null, release_minutes_known: r.minutes_known,
        numlev: num(line.slice(32, 36)), p_src: line.slice(37, 45).trim(), np_src: line.slice(46, 54).trim(),
        lat: num(line.slice(55, 62), 1e4), lon: num(line.slice(63, 71), 1e4), header_raw: line, levels: [], retrieval_utc: retrievedUtc ?? null, checksum: checksum ?? null, archive: 'IGRA2',
        height_reference: 'geopotential height above mean sea level (IGRA2 GPH); subtract the station elevation for heights above ground' };
      out.push(cur); continue;
    }
    if (!cur) continue;
    const p = num(line.slice(9, 15)), pflag = line[15] ?? ' ', gph = num(line.slice(16, 21)), zflag = line[21] ?? ' ', t = num(line.slice(22, 27), 10), tflag = line[27] ?? ' ';
    const rh = num(line.slice(28, 33), 10), dpd = num(line.slice(34, 39), 10), wd = num(line.slice(40, 45)), ws = num(line.slice(46, 51), 10);
    const lt1 = line[0], lt2 = line[1];
    cur.levels.push({ type: line.slice(0, 2).trim(), major: lt1 === '1' ? 'standard pressure level' : lt1 === '2' ? 'other pressure level' : lt1 === '3' ? 'non-pressure level' : 'unknown',
      surface: lt2 === '1', tropopause: lt2 === '2', etime_s: (() => { const e = num(line.slice(3, 8)); return e === null ? null : Math.floor(e / 100) * 60 + (e % 100); })(),
      p_hpa: p === null ? null : p / 100, z_m: gph, t_c: t, td_c: t !== null && dpd !== null ? Math.round((t - dpd) * 10) / 10 : null, rh, wd, ws_ms: ws, flags: { p: pflag.trim(), z: zflag.trim(), t: tflag.trim() } });
  }
  return out;
}

/** Interpolate a sounding to standard pressure levels (log-p, no extrapolation) in the library's hourly-array shape. */
export function soundingToHourly(snd, { levels = [1000, 925, 850, 700, 600, 500, 400, 300, 250, 200], surface }) {
  const L = snd.levels.filter(l => l.p_hpa !== null && l.t_c !== null).sort((a, b) => b.p_hpa - a.p_hpa);
  const interp = (p, key) => { for (let k = 0; k < L.length - 1; k++) { const a = L[k], b = L[k + 1]; if (p <= a.p_hpa && p >= b.p_hpa && a[key] !== null && b[key] !== null) return a[key] + (b[key] - a[key]) * Math.log(a.p_hpa / p) / Math.log(a.p_hpa / b.p_hpa); } return null; };
  const h = { temperature_2m: [surface?.t_c ?? L[0]?.t_c ?? null], dew_point_2m: [surface?.td_c ?? L[0]?.td_c ?? null], surface_pressure: [surface?.p_hpa ?? L[0]?.p_hpa ?? null] };
  const missing = [];
  for (const p of levels) {
    const t = interp(p, 't_c'), td = interp(p, 'td_c'), z = interp(p, 'z_m');
    if (t === null) missing.push(p);
    h[`temperature_${p}hPa`] = [t]; h[`dew_point_${p}hPa`] = [td]; h[`geopotential_height_${p}hPa`] = [z];
    const w = L.filter(l => l.ws_ms !== null && l.wd !== null), wi = (k) => { for (let j = 0; j < w.length - 1; j++) { const a = w[j], b = w[j + 1]; if (p <= a.p_hpa && p >= b.p_hpa) return a[k] + (b[k] - a[k]) * Math.log(a.p_hpa / p) / Math.log(a.p_hpa / b.p_hpa); } return null; };
    const ws = wi('ws_ms'); h[`wind_speed_${p}hPa`] = [ws === null ? null : ws * 3.6]; h[`wind_direction_${p}hPa`] = [wi('wd')];
  }
  return { h, missing_levels: missing, top_hpa: L.at(-1)?.p_hpa ?? null };
}

/** Matching rules: time difference and whether the sounding can speak for the afternoon environment. */
export function matchSounding(snd, validUtc) {
  const rel = snd.release_utc ?? snd.nominal_utc, dh = (Date.parse(validUtc) - Date.parse(rel)) / 3600e3;
  const hourAest = (new Date(Date.parse(rel) + 10 * 3600e3)).getUTCHours();
  return { time_difference_h: Math.round(dh * 10) / 10, matched: Math.abs(dh) <= 1.5, release_hour_aest: hourAest,
    afternoon_applicable: hourAest >= 12 && hourAest <= 17,
    note: hourAest >= 18 || hourAest <= 4 ? 'evening/night flight: does not verify the afternoon instability environment'
      : hourAest < 12 ? 'morning flight: pre-convective, before most daytime heating (a starting state, not the afternoon environment)' : 'afternoon flight' };
}

/** Level-by-level differences (model − observed) and inversion layers on common standard levels. */
export function compareProfiles(obsH, modelH, levels = [1000, 925, 850, 700, 600, 500, 400, 300]) {
  const rows = levels.map(p => {
    const o = (k) => obsH[`${k}_${p}hPa`]?.[0] ?? null, m = (k) => modelH[`${k}_${p}hPa`]?.[0] ?? null;
    const d = (k) => (Number.isFinite(o(k)) && Number.isFinite(m(k)) ? Math.round((m(k) - o(k)) * 10) / 10 : null);
    return { p, dT: d('temperature'), dTd: d('dew_point'), dWs_kmh: d('wind_speed') };
  });
  const inversions = (H) => { const out = []; for (let k = 0; k < levels.length - 1; k++) { const a = H[`temperature_${levels[k]}hPa`]?.[0], b = H[`temperature_${levels[k + 1]}hPa`]?.[0]; if (Number.isFinite(a) && Number.isFinite(b) && b > a) out.push(`${levels[k]}–${levels[k + 1]} hPa`); } return out; };
  return { rows, inversions: { observed: inversions(obsH), model: inversions(modelH) } };
}
