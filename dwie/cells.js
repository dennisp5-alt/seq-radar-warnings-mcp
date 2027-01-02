// DWIE stage H prototype: convective cell detection and tracking on a reflectivity grid. RESEARCH ONLY:
// never an operational track, arrival time or warning. Lightning is deferred. Satellite is not used here.
//
// Method (deliberately simple and inspectable, after TITAN / SCIT in outline, not in detail):
//  1. Detect: 8-connected regions ≥ threshold dBZ with at least minPixels; centroid weighted by Z (linear).
//  2. Track: greedy nearest-neighbour matching of consecutive scans, gated by maxSpeedKmh × Δt; a cell carries
//     an id while it keeps matching. Splits and merges are reported, not resolved.
//  3. Motion: least-squares velocity over the cell's last ≤ 4 positions, only with ≥ 3 positions.
//  4. Intensification: change of max dBZ and area over the history, as numbers; no label or threshold.
// evaluate() scores detections against known (synthetic) truth: POD, FAR, CSI, centroid and speed error.
export const CELLS_VERSION = 'dwie-cells-1';

/** grid: {nx, ny, dx_km, values: Float32Array|number[] (dBZ, NaN = no data)} */
export function detect(grid, { threshold = 40, minPixels = 4 } = {}) {
  const { nx, ny, dx_km, values } = grid, seen = new Uint8Array(nx * ny), cells = [];
  for (let s = 0; s < nx * ny; s++) {
    if (seen[s] || !(values[s] >= threshold)) continue;
    const stack = [s], px = []; seen[s] = 1;
    while (stack.length) {
      const k = stack.pop(); px.push(k); const x = k % nx, y = (k / nx) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= nx || Y >= ny) continue;
        const n = Y * nx + X; if (!seen[n] && values[n] >= threshold) { seen[n] = 1; stack.push(n); }
      }
    }
    if (px.length < minPixels) continue;
    let w = 0, cx = 0, cy = 0, mx = -Infinity;
    for (const k of px) { const z = Math.pow(10, values[k] / 10); w += z; cx += z * (k % nx); cy += z * ((k / nx) | 0); if (values[k] > mx) mx = values[k]; }
    cells.push({ x_km: (cx / w + 0.5) * dx_km, y_km: (cy / w + 0.5) * dx_km, area_km2: px.length * dx_km * dx_km, max_dbz: mx, pixels: px.length });
  }
  return cells;
}

const dist = (a, b) => Math.hypot(a.x_km - b.x_km, a.y_km - b.y_km);
/** scans: [{t_ms, grid}] in time order. Returns tracks with histories; nothing is extrapolated. */
export function track(scans, { threshold = 40, minPixels = 4, maxSpeedKmh = 90 } = {}) {
  let next = 1; const tracks = []; let live = [];
  for (const s of scans) {
    const cells = detect(s.grid, { threshold, minPixels });
    const pairs = [];
    for (const tr of live) {
      const last = tr.history[tr.history.length - 1], dtH = (s.t_ms - last.t_ms) / 3600e3, gate = maxSpeedKmh * dtH;
      cells.forEach((c, j) => { const d = dist(last, c); if (d <= gate) pairs.push({ tr, j, d }); });
    }
    pairs.sort((a, b) => a.d - b.d);
    const usedT = new Set(), usedC = new Set(), nextLive = [];
    for (const p of pairs) if (!usedT.has(p.tr) && !usedC.has(p.j)) { usedT.add(p.tr); usedC.add(p.j); p.tr.history.push({ t_ms: s.t_ms, ...cells[p.j] }); nextLive.push(p.tr); }
    for (const p of pairs) if (usedT.has(p.tr) && !usedC.has(p.j)) p.tr.events.push({ t_ms: s.t_ms, type: 'possible split' });
    for (const p of pairs) if (!usedT.has(p.tr) && usedC.has(p.j)) p.tr.events.push({ t_ms: s.t_ms, type: 'possible merge' });
    cells.forEach((c, j) => { if (!usedC.has(j)) { const tr = { id: `c${next++}`, history: [{ t_ms: s.t_ms, ...c }], events: [] }; tracks.push(tr); nextLive.push(tr); } });
    live = nextLive;
  }
  for (const tr of tracks) { tr.motion = motion(tr.history); tr.trend = trend(tr.history); }
  return tracks;
}

export function motion(h) {
  const L = h.slice(-4);
  if (L.length < 3) return { available: false, reason: 'fewer than three positions' };
  const t0 = L[0].t_ms, ts = L.map(p => (p.t_ms - t0) / 3600e3), mt = ts.reduce((a, b) => a + b, 0) / ts.length;
  const fit = (k) => { const m = L.reduce((a, p) => a + p[k], 0) / L.length; let n = 0, d = 0; L.forEach((p, i) => { n += (ts[i] - mt) * (p[k] - m); d += (ts[i] - mt) ** 2; }); return n / d; };
  const u = fit('x_km'), v = fit('y_km');   // grid x east, y south (row order)
  const toward = (Math.atan2(u, -v) * 180 / Math.PI + 360) % 360;
  return { available: true, kmh: Math.round(Math.hypot(u, v) * 10) / 10, toward_deg: Math.round(toward), positions: L.length, note: 'observed motion of past positions; not a forecast track' };
}
export function trend(h) {
  if (h.length < 2) return { available: false, reason: 'one scan only' };
  const a = h[0], b = h[h.length - 1];
  return { available: true, minutes: Math.round((b.t_ms - a.t_ms) / 60000), max_dbz_change: Math.round((b.max_dbz - a.max_dbz) * 10) / 10, area_change_km2: Math.round(b.area_km2 - a.area_km2) };
}

/** truth: per scan [{x_km, y_km}] ; match radius in km. Scores detections scan by scan. */
export function evaluate(scans, truth, { radiusKm = 5, threshold = 40, minPixels = 4 } = {}) {
  let hits = 0, misses = 0, fa = 0; const errs = [];
  scans.forEach((s, i) => {
    const det = detect(s.grid, { threshold, minPixels }), used = new Set();
    for (const t of truth[i]) {
      let best = -1, bd = Infinity; det.forEach((d, j) => { if (!used.has(j)) { const e = dist(d, t); if (e < bd) { bd = e; best = j; } } });
      if (best >= 0 && bd <= radiusKm) { hits++; used.add(best); errs.push(bd); } else misses++;
    }
    fa += det.length - used.size;
  });
  const pod = hits / (hits + misses || 1), far = fa / (hits + fa || 1), csi = hits / (hits + misses + fa || 1);
  return { hits, misses, false_alarms: fa, pod: +pod.toFixed(3), far: +far.toFixed(3), csi: +csi.toFixed(3),
    mean_centroid_error_km: errs.length ? +(errs.reduce((a, b) => a + b, 0) / errs.length).toFixed(2) : null };
}

/** Synthetic reflectivity for tests: Gaussian cells plus optional noise and clutter speckle (seeded). */
export function synthGrid({ nx = 100, ny = 100, dx_km = 1, cells = [], noiseDbz = 0, speckle = 0, seed = 1 }) {
  let s = seed >>> 0; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const v = new Float32Array(nx * ny).fill(NaN);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    let z = 0; for (const c of cells) { const r2 = ((x + 0.5) * dx_km - c.x_km) ** 2 + ((y + 0.5) * dx_km - c.y_km) ** 2; z += Math.pow(10, c.peak_dbz / 10) * Math.exp(-r2 / (2 * c.sigma_km ** 2)); }
    let d = z > 1 ? 10 * Math.log10(z) : NaN;
    if (noiseDbz && Number.isFinite(d)) d += (rnd() - 0.5) * 2 * noiseDbz;
    if (speckle && rnd() < speckle) d = 45 + rnd() * 10;          // isolated clutter pixels
    v[y * nx + x] = d;
  }
  return { nx, ny, dx_km, values: v };
}
