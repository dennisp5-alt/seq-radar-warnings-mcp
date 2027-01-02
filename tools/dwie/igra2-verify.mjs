// Verifies the stored IGRA2 y2d files (no network): parser behaviour, height references, observation times and profile
// completeness. Evidence rule: only soundings with nominal dates <= 2026-12-10 are examined; later soundings (inside the
// sealed hold-out period) are counted by their header line only and their values are not read.
// Usage: node tools/dwie/igra2-verify.mjs docs/dwie/soundings/igra2-<T>
import { readFileSync, writeFileSync, readdirSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseIgra2, soundingToHourly } from '../../dwie/igra2.js';
const dir = process.argv[2], LAST = '2026-12-10';
const src = JSON.parse(readFileSync(join(dir, 'SOURCE.json'), 'utf8'));
const NAMES = { ASM00094578: 'Brisbane Airport', ASM00094510: 'Charleville' };
const STD = [1000, 925, 850, 700, 500, 400, 300, 250, 200, 150, 100];
const Rd = 287.05, g = 9.80665;
const pct = (a, b) => (b ? Math.round(1000 * a / b) / 10 : null);
const q = (arr, p) => { if (!arr.length) return null; const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))]; };
const out = { verifier: 'igra2-verify-1', source: join(dir, 'SOURCE.json'), evidence_rule: `only nominal dates <= ${LAST} examined; later soundings counted from header lines only`, stations: {} };
for (const f of src.files) {
  const zip = join(dir, f.file), sha = createHash('sha256').update(readFileSync(zip)).digest('hex');
  const listed = src.sha256.find(l => l.endsWith(f.file))?.split(/\s+/)[0];
  const tmp = mkdtempSync(join(tmpdir(), 'igra-')); execFileSync('unzip', ['-q', '-o', zip, '-d', tmp]);
  const txt = readFileSync(join(tmp, readdirSync(tmp)[0]), 'utf8');
  // Split by header line; keep only soundings on or before LAST (values of later ones are never parsed).
  const blocks = txt.split(/\n(?=#)/), kept = [], sealedHeaders = [];
  for (const b of blocks) { const h = b.slice(0, 72), date = `${h.slice(13, 17)}-${h.slice(18, 20)}-${h.slice(21, 23)}`; (date <= LAST ? kept : sealedHeaders).push(b); }
  const snds = parseIgra2(kept.join('\n'), { retrievedUtc: src.retrieved_utc, checksum: `sha256:${sha}` });
  const id = snds[0]?.station_id;
  // Parser: declared NUMLEV equals parsed data lines; every header has coordinates; flags recognised.
  const numlevMismatch = snds.filter(s => s.numlev !== s.levels.length).length;
  // Times: release relative to nominal hour (after the day-rollover fix), release hour in AEST.
  const withRel = snds.filter(s => s.release_utc && s.nominal_utc);
  const dMin = withRel.map(s => (Date.parse(s.release_utc) - Date.parse(s.nominal_utc)) / 60000);
  const hours = {}; for (const s of snds) { const k = s.nominal_utc ? s.nominal_utc.slice(11, 13) : '??'; hours[k] = (hours[k] || 0) + 1; }
  const rollover = snds.filter(s => s.release_utc && s.release_utc.slice(0, 10) !== s.nominal_date).length;
  // Heights: GPH is above mean sea level. Surface level GPH, and a hypsometric station-elevation estimate from the
  // surface pressure and the nearest level above it with GPH and temperature (checks the reference is ASL, not AGL).
  const surf = snds.map(s => s.levels.find(l => l.surface)).filter(Boolean);
  const sfcGph = surf.map(l => l.z_m).filter(z => z !== null);
  const elevEst = snds.map(s => {
    const sf = s.levels.find(l => l.surface && l.p_hpa && l.t_c !== null); if (!sf) return null;
    const up = s.levels.find(l => !l.surface && l.p_hpa && l.p_hpa < sf.p_hpa && l.z_m !== null && l.t_c !== null); if (!up) return null;
    const tbar = (sf.t_c + up.t_c) / 2 + 273.15; return up.z_m - Rd * tbar / g * Math.log(sf.p_hpa / up.p_hpa);
  }).filter(x => x !== null);
  // Below-ground: any level with pressure above the surface pressure that carries a temperature.
  const belowGround = snds.filter(s => { const sf = s.levels.find(l => l.surface && l.p_hpa); return sf && s.levels.some(l => !l.surface && l.p_hpa > sf.p_hpa && l.t_c !== null); }).length;
  const belowGroundLevels = snds.flatMap(s => { const sf = s.levels.find(l => l.surface && l.p_hpa); return sf ? s.levels.filter(l => !l.surface && l.p_hpa > sf.p_hpa).map(l => ({ t: l.t_c !== null, z: l.z_m })) : []; });
  // Completeness.
  const top = snds.map(s => Math.min(...s.levels.filter(l => l.p_hpa && l.t_c !== null).map(l => l.p_hpa)));
  const reach = (p) => pct(top.filter(t => t <= p).length, snds.length);
  const stdComplete = Object.fromEntries(STD.map(p => [p, { temperature: pct(snds.filter(s => s.levels.some(l => l.p_hpa === p && l.t_c !== null)).length, snds.length),
    humidity: pct(snds.filter(s => s.levels.some(l => l.p_hpa === p && l.td_c !== null)).length, snds.length), wind: pct(snds.filter(s => s.levels.some(l => l.p_hpa === p && l.ws_ms !== null)).length, snds.length) }]));
  const mapped = snds.map(s => soundingToHourly(s, { levels: [925, 850, 700, 500, 400, 300, 250, 200] }));
  const flags = {}; for (const s of snds) for (const l of s.levels) for (const [k, v] of Object.entries(l.flags)) if (v) flags[`${k}:${v}`] = (flags[`${k}:${v}`] || 0) + 1;
  out.stations[id] = { name: NAMES[id], file: f.file, url: f.url, last_modified: f.http['last-modified'], etag: f.http.etag, sha256: sha, sha256_matches_SOURCE: sha === listed,
    header_sample: snds[0]?.header_raw, data_sources: [...new Set(snds.map(s => `${s.p_src}/${s.np_src}`))],
    coordinates: [...new Set(snds.map(s => `${s.lat},${s.lon}`))],
    soundings_examined: snds.length, first_nominal: snds[0]?.nominal_utc, last_nominal: snds.at(-1)?.nominal_utc, sealed_period_headers_not_read: sealedHeaders.length,
    parser: { numlev_mismatches: numlevMismatch, unknown_nominal_hour: snds.filter(s => !s.nominal_hour_known).length, level_flags: flags },
    times: { nominal_hours_utc: hours, release_time_known_pct: pct(withRel.length, snds.length), release_minutes_unknown: snds.filter(s => s.release_utc && !s.release_minutes_known).length,
      release_minus_nominal_min: { p05: q(dMin, 0.05), median: q(dMin, 0.5), p95: q(dMin, 0.95), min: Math.min(...dMin), max: Math.max(...dMin) },
      releases_on_previous_day: rollover, note: 'IGRA2 stores the nominal date; a release late on the previous day is placed on that day (parser fix 1 Jan 2027).' },
    heights: { reference: 'IGRA2 GPH = geopotential height above mean sea level', surface_level_present_pct: pct(surf.length, snds.length), surface_gph_reported_pct: pct(sfcGph.length, surf.length),
      station_elevation_estimate_m: { median: elevEst.length ? Math.round(q(elevEst, 0.5) * 10) / 10 : null, p05: elevEst.length ? Math.round(q(elevEst, 0.05)) : null, p95: elevEst.length ? Math.round(q(elevEst, 0.95)) : null, n: elevEst.length,
        method: 'hypsometric: nearest level above the surface with GPH and temperature, layer-mean temperature' },
      soundings_with_below_ground_levels_with_temperature: belowGround, below_ground_levels: belowGroundLevels.length, below_ground_levels_with_temperature: belowGroundLevels.filter(l => l.t).length },
    completeness: { reaches_500_hpa_pct: reach(500), reaches_200_hpa_pct: reach(200), reaches_100_hpa_pct: reach(100), standard_levels_pct: stdComplete,
      mapped_to_model_levels_missing: Object.fromEntries([925, 850, 700, 500, 400, 300, 250, 200].map(p => [p, pct(mapped.filter(m => m.missing_levels.includes(p)).length, mapped.length)])) } };
}
writeFileSync(join(dir, 'VERIFICATION.json'), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1).slice(0, 6000));
