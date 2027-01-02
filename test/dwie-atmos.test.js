// DWIE atmospheric expansion (1 Jan 2027): stage D–F diagnostics checked against MetPy on identical inputs,
// unavailability rules, and the stage H cell-tracking prototype on synthetic scans. Research only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dcape, srh, lcl, wetBulbNormand, thetaE, moistLapse, atmosDiagnostics, heightTendency, coastHinterland, profilePoints, stormMotions, SRH_NOTE, DCAPE_NOTE } from '../dwie/atmos.js';
import { detect, track, evaluate, synthGrid } from '../dwie/cells.js';

const cases = JSON.parse(readFileSync(new URL('../docs/dwie/atmos/cases.json', import.meta.url))).cases;
const ref = Object.fromEntries(JSON.parse(readFileSync(new URL('../docs/dwie/atmos/metpy-reference.json', import.meta.url))).cases.map(c => [c.id, c]));

test('DCAPE, LCL, wet bulb and SRH agree with MetPy 1.7.1 on the same four model profiles', () => {
  assert.equal(cases.length, 4);
  for (const c of cases) {
    const r = ref[c.id], s = c.pts[0], m = { available: true, ...c.motion, kmh: 0, from_deg: 0 };
    assert.ok(Math.abs(dcape(c.pts).j_per_kg - r.dcape) <= Math.max(5, 0.01 * r.dcape), `${c.id} DCAPE ${dcape(c.pts).j_per_kg} vs ${r.dcape}`);
    assert.ok(Math.abs(lcl(s.p, s.t, s.td).p - r.lcl_hpa) <= 1.0, `${c.id} LCL`);
    assert.ok(Math.abs(wetBulbNormand(s.p, s.t, s.td) - r.surface_wet_bulb_c) <= 0.05, `${c.id} wet bulb`);
    assert.ok(Math.abs(srh(c.wpts, c.elevation, 1000, m, { minInside: 1 }).m2_s2 - r.srh_1000) <= 2, `${c.id} SRH 0-1 km`);
    assert.ok(Math.abs(srh(c.wpts, c.elevation, 3000, m, { minInside: 1 }).m2_s2 - r.srh_3000) <= 2, `${c.id} SRH 0-3 km`);
  }
});

test('thermodynamic building blocks behave physically', () => {
  assert.ok(Math.abs(thetaE(1000, 20, 20) - 335.56) < 0.1);           // MetPy equivalent_potential_temperature: 335.56 K
  assert.ok(Math.abs(moistLapse(1000, 20, 500) - -8.48) < 0.05);        // MetPy moist_lapse: -8.48 °C
  assert.ok(wetBulbNormand(1000, 30, 10) > 10 && wetBulbNormand(1000, 30, 10) < 30);
});

test('missing data is unavailable with a reason, never zero', () => {
  const c = cases[0];
  assert.equal(dcape(c.pts.slice(0, 2)).available, false);
  assert.equal(dcape(c.pts.map(p => ({ ...p, td: null }))).available, false);
  assert.equal(srh(c.wpts, c.elevation, 3000, { available: false, reason: 'winds do not cover 0-6 km above ground' }).available, false);
  assert.match(srh(c.wpts.filter(w => w.z - c.elevation < 900), c.elevation, 1000, { available: true, u: 0, v: 0 }).reason, /do not reach/);
  // only the 10 m wind and 3 km: no level inside 0-1 km
  const sparse = [c.wpts[0], c.wpts.find(w => w.z - c.elevation > 1000)];
  assert.match(srh(sparse, c.elevation, 1000, { available: true, u: 0, v: 0 }).reason, /no wind level/);
  // pressure levels give only one or two winds inside 0-1 km: helicity there is refused, not estimated
  assert.match(srh(c.wpts, c.elevation, 1000, { available: true, u: 0, v: 0 }).reason, /too coarse/);
});

test('a full diagnostic step labels storm motion, coarse sampling and below-ground levels', () => {
  const raw = { time: ['2026-12-14T00:00', '2026-12-14T12:00'] };
  const h = { temperature_2m: [30, 30], dew_point_2m: [18, 18], surface_pressure: [960, 960], wind_speed_10m: [15, 15], wind_direction_10m: [90, 90], geopotential_height_500hPa: [5850, 5800] };
  const L = [1000, 925, 850, 700, 600, 500, 400, 300, 250, 200], T = [27, 26, 20, 9, 1, -8, -19, -33, -42, -53], Z = [100, 780, 1500, 3120, 4350, 5800, 7450, 9500, 10800, 12300];
  L.forEach((p, k) => { h[`temperature_${p}hPa`] = [T[k], T[k]]; h[`relative_humidity_${p}hPa`] = [70, 70]; h[`geopotential_height_${p}hPa`] = h[`geopotential_height_${p}hPa`] || [Z[k], Z[k]]; h[`wind_speed_${p}hPa`] = [20 + k * 8, 20 + k * 8]; h[`wind_direction_${p}hPa`] = [60 + k * 25, 60 + k * 25]; });
  const d = atmosDiagnostics(h, 1, { elevation: 450, levels: L, times: raw.time });
  assert.deepEqual(d.levels_below_ground, [1000]);
  assert.equal(d.dcape.available, true);
  for (const [k, v] of Object.entries(d.srh_0_3km.by_motion)) if (v.available) assert.equal(v.storm_motion.assumption, k);
  assert.equal(d.srh_0_3km.interpretation, SRH_NOTE);
  assert.equal(d.height_tendency_500.changes['12h'].m, -50);
  assert.equal(d.height_tendency_500.changes['24h'].available, false);
  assert.equal(d.experimental, true);
});

test('height tendency refuses interpolated steps', () => {
  const t = ['2026-12-14T00:00', '2026-12-14T12:00'];
  const r = heightTendency({ geopotential_height_500hPa: [5850, 5830] }, t, 1, { hours: [12], native: [true, false] });
  assert.equal(r.changes['12h'].available, false);
});

test('coast–hinterland contrast never places a boundary', () => {
  const now = Date.parse('2026-12-14T05:00Z'), o = '2026-12-14T04:30Z';
  const r = coastHinterland([
    { name: 'Coast A', setting: 'coastal', wind_from_deg: 100, wind_kmh: 20, t: 27, td: 21, observed_utc: o },
    { name: 'Inland B', setting: 'hinterland', wind_from_deg: 300, wind_kmh: 10, t: 33, td: 15, observed_utc: o }], { nowMs: now });
  assert.match(r.statement, /position is not determined/);
  assert.match(r.rule, /never a boundary position/);
  assert.equal(coastHinterland([{ name: 'Old', setting: 'coastal', t: 25, observed_utc: '2026-12-14T01:00Z' }], { nowMs: now }).available, false);
});

// ---- Stage H: synthetic cell tracking.
const scan = (k, extra = {}) => ({ t_ms: Date.parse('2026-12-14T05:00Z') + k * 6 * 60000,
  grid: synthGrid({ cells: [{ x_km: 20 + k * 4, y_km: 50, peak_dbz: 50 + k, sigma_km: 3 }, { x_km: 70, y_km: 20 + k * 2, peak_dbz: 48, sigma_km: 2.5 }], ...extra }) });

test('cells are detected, tracked and given an observed motion (no forecast track)', () => {
  const scans = [0, 1, 2, 3, 4].map(k => scan(k));
  const tr = track(scans);
  assert.equal(tr.length, 2);
  const a = tr.find(t => t.history[0].x_km < 40);
  assert.equal(a.history.length, 5);
  assert.ok(Math.abs(a.motion.kmh - 40) < 3, `speed ${a.motion.kmh}`);       // 4 km per 6 min = 40 km/h
  assert.ok(Math.abs(a.motion.toward_deg - 90) <= 3);                      // eastward
  assert.match(a.motion.note, /not a forecast/);
  assert.ok(a.trend.max_dbz_change > 0);
});

test('detection is scored with POD, FAR, CSI and centroid error, including clutter', () => {
  const truth = [0, 1, 2, 3].map(k => [{ x_km: 20 + k * 4, y_km: 50 }, { x_km: 70, y_km: 20 + k * 2 }]);
  const clean = evaluate([0, 1, 2, 3].map(k => scan(k)), truth);
  assert.equal(clean.pod, 1); assert.equal(clean.far, 0);
  assert.ok(clean.mean_centroid_error_km < 1);
  const noisy = evaluate([0, 1, 2, 3].map(k => scan(k, { noiseDbz: 3, speckle: 0.01, seed: 7 + k })), truth, { minPixels: 4 });
  assert.equal(noisy.pod, 1);
  const loose = evaluate([0, 1, 2, 3].map(k => scan(k, { speckle: 0.05, seed: 3 + k })), truth, { minPixels: 1 });
  assert.ok(loose.false_alarms > 0 && loose.far > 0, 'single-pixel clutter must count as false alarms when the size filter is off');
  assert.equal(detect(synthGrid({ cells: [] })).length, 0);
});

test('storm motions are labelled assumed or observed, left and right are distinct, observed needs a source', () => {
  const c = cases[0];
  const m = stormMotions(c.wpts, c.elevation);
  assert.equal(m.bunkers_left.kind, 'assumed'); assert.equal(m.bunkers_right.kind, 'assumed'); assert.equal(m.mean_wind_0_6km.kind, 'assumed');
  assert.match(m.bunkers_left.label, /left-moving/); assert.match(m.bunkers_right.label, /right-moving/);
  assert.notEqual(m.bunkers_left.from_deg, m.bunkers_right.from_deg);
  assert.equal(m.observed.available, false);
  assert.equal(stormMotions(c.wpts, c.elevation, { observed: { kmh: 30, from_deg: 250 } }).observed.available, false, 'an observed motion without source and time is refused');
  const o = stormMotions(c.wpts, c.elevation, { observed: { kmh: 30, from_deg: 250, source: 'radar track (fixture)', observed_utc: '2026-12-14T05:00Z' } }).observed;
  assert.equal(o.kind, 'observed'); assert.equal(o.source, 'radar track (fixture)');
  const s3 = srh(c.wpts, c.elevation, 3000, m.bunkers_right);
  if (s3.available) { assert.equal(s3.storm_motion.kind, 'assumed'); assert.match(s3.storm_motion.label, /right-moving/); }
});

test('helicity and DCAPE carry their interpretation and provenance, and never forecast rotation or wind', () => {
  const c = cases[0], m = stormMotions(c.wpts, c.elevation);
  const s3 = srh(c.wpts, c.elevation, 3000, m.bunkers_left);
  assert.equal(s3.available, true);
  assert.match(s3.interpretation, /not a forecast that storms will form or rotate/);
  assert.ok(s3.provenance.interpolated.some(x => x.at_agl_m === 3000 && x.between.length === 2));
  const d = dcape(c.pts);
  assert.equal(d.interpretation, DCAPE_NOTE);
  assert.match(d.interpretation, /Not a forecast of damaging wind/);
  assert.ok(d.provenance.direct.length >= 2);
  const everything = JSON.stringify(cases.map(k => { const { wpts, pts } = k; const mm = stormMotions(wpts, k.elevation); return [dcape(pts), srh(wpts, k.elevation, 3000, mm.bunkers_left), mm]; }));
  assert.doesNotMatch(everything, /hail_size|hailsize|arrival|eta_min|gust_kmh|wind_gust_forecast/i);
  for (const k of ['rotat', 'tornado']) assert.doesNotMatch(JSON.stringify(s3.storm_motion), new RegExp(k));
});

test('0-1 km helicity stays unavailable at pressure-level resolution for every motion', () => {
  for (const c of cases) {
    const m = stormMotions(c.wpts, c.elevation);
    for (const k of ['bunkers_left', 'bunkers_right', 'mean_wind_0_6km']) if (m[k].available) assert.equal(srh(c.wpts, c.elevation, 1000, m[k]).available, false, `${c.id} ${k}`);
  }
});

// ---- IGRA2 parser fixes found by the 1 Jan 2027 acquisition (NOAA open data excerpt, nominal 1 Jan 2026 00Z).
import { parseIgra2, releaseUtc } from '../dwie/igra2.js';
test('IGRA2 release times are placed on the correct day and header metadata is preserved', () => {
  assert.equal(releaseUtc('2026', '01', '01', '00', '2318').utc, '2025-12-31T23:18Z');   // late release for the 00Z flight
  assert.equal(releaseUtc('2026', '07', '30', '12', '1115').utc, '2026-07-30T11:15Z');
  assert.equal(releaseUtc('2026', '07', '30', '23', '0010').utc, '2026-07-31T00:10Z');   // release just after midnight
  assert.equal(releaseUtc('2026', '07', '30', '00', '9999').utc, null);
  assert.equal(releaseUtc('2026', '07', '30', '00', '2399').minutes_known, false);
  const txt = ['#ASM00094578 2026 01 01 00 2318    3 ncdc-gts ncdc-gts -273917  1531292',
    '21 -9999 101100B-9999   268B-9999    90   150    26 ',
    '10 -9999 100000   100B  246B-9999    90    65    46 ',
    '10 -9999  92500   780B  210B-9999    95    70    51 '].join('\n');
  const [s] = parseIgra2(txt, { retrievedUtc: '2027-01-01T03:41:32Z', checksum: 'sha256:x' });
  assert.equal(s.nominal_utc, '2026-01-01T00:00Z'); assert.equal(s.release_utc, '2025-12-31T23:18Z');
  assert.equal(s.numlev, 3); assert.equal(s.levels.length, 3); assert.equal(s.p_src, 'ncdc-gts');
  assert.match(s.header_raw, /^#ASM00094578 2026 01 01 00 2318/); assert.match(s.height_reference, /above mean sea level/);
  assert.equal(s.levels[0].surface, true); assert.equal(s.levels[0].p_hpa, 1011); assert.equal(s.levels[0].z_m, null); assert.equal(s.levels[0].t_c, 26.8);
  assert.equal(s.levels[1].major, 'standard pressure level'); assert.equal(s.levels[1].z_m, 100); assert.equal(s.levels[1].td_c, 15.6);
});
