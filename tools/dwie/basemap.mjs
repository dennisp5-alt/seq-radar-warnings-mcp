#!/usr/bin/env node
// Phase 7B: builds the offline regional coastline for the experimental app from Natural Earth 1:10m land
// (public domain; redistributed as TopoJSON by the world-atlas npm package, ISC licence). Run once, offline afterwards:
//   mkdir /tmp/ne && cd /tmp/ne && npm install world-atlas@2.0.2 topojson-client@3
//   node tools/dwie/basemap.mjs /tmp/ne/node_modules
// Output: dwie/android/app/src/main/assets/dwie/basemap.json (clipped to the regional box, simplified). No network use.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const mods = process.argv[2]; if (!mods) { console.error('usage: basemap.mjs <node_modules with world-atlas and topojson-client>'); process.exit(2); }
const require = createRequire(join(mods, 'x.js')), { feature } = require('topojson-client');
const srcPath = join(mods, 'world-atlas/land-10m.json'), raw = readFileSync(srcPath), topo = JSON.parse(raw);
const BOX = { w: 145.5, e: 161.5, s: -31.5, n: -12.5 }, TOL = 0.012;
const clip = (ring) => {   // Sutherland–Hodgman against the four box edges
  const edges = [[p => p[0] >= BOX.w, (a, b) => [BOX.w, a[1] + (b[1] - a[1]) * (BOX.w - a[0]) / (b[0] - a[0])]], [p => p[0] <= BOX.e, (a, b) => [BOX.e, a[1] + (b[1] - a[1]) * (BOX.e - a[0]) / (b[0] - a[0])]],
    [p => p[1] >= BOX.s, (a, b) => [a[0] + (b[0] - a[0]) * (BOX.s - a[1]) / (b[1] - a[1]), BOX.s]], [p => p[1] <= BOX.n, (a, b) => [a[0] + (b[0] - a[0]) * (BOX.n - a[1]) / (b[1] - a[1]), BOX.n]]];
  let out = ring;
  for (const [inside, cut] of edges) { const inp = out; out = []; for (let i = 0; i < inp.length; i++) { const a = inp[(i + inp.length - 1) % inp.length], b = inp[i];
    if (inside(b)) { if (!inside(a)) out.push(cut(a, b)); out.push(b); } else if (inside(a)) out.push(cut(a, b)); } if (!out.length) break; }
  return out;
};
const dp = (pts, tol) => { if (pts.length < 3) return pts; let k = 0, dm = 0; const [a, b] = [pts[0], pts.at(-1)];
  for (let i = 1; i < pts.length - 1; i++) { const p = pts[i], d = Math.abs((b[1] - a[1]) * p[0] - (b[0] - a[0]) * p[1] + b[0] * a[1] - b[1] * a[0]) / (Math.hypot(b[1] - a[1], b[0] - a[0]) || 1); if (d > dm) { dm = d; k = i; } }
  return dm > tol ? [...dp(pts.slice(0, k + 1), tol).slice(0, -1), ...dp(pts.slice(k), tol)] : [a, b]; };
// Closed rings start and end at the same point, which would collapse the line simplification; split at the farthest point.
const dpRing = (pts, tol) => { const a = pts[0]; let m = 0, dm = -1; pts.forEach((p, i) => { const d = Math.hypot(p[0] - a[0], p[1] - a[1]); if (d > dm) { dm = d; m = i; } });
  return m === 0 ? pts : [...dp(pts.slice(0, m + 1), tol).slice(0, -1), ...dp(pts.slice(m), tol)]; };
const land = feature(topo, topo.objects.land), rings = [];
for (const f of land.features ?? [land]) { const g = f.geometry; const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  for (const poly of polys) { const lons = poly[0].map(q => q[0]); if (Math.max(...lons) - Math.min(...lons) > 180) continue;   // antimeridian-wrapped rings (e.g. Fiji, Antarctica) would draw false strips
    const r = clip(poly[0]); if (r.length < 3) continue; const s = dpRing(r, TOL).map(([x, y]) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]); if (s.length >= 4) rings.push(s); } }
rings.sort((a, b) => b.length - a.length);
const out = { source: 'Natural Earth 1:10m land, version 4.1.0 (public domain), via world-atlas 2.0.2 land-10m.json (ISC)', source_sha256: createHash('sha256').update(raw).digest('hex'),
  licence: 'Natural Earth: public domain (naturalearthdata.com/about/terms-of-use); world-atlas packaging: ISC', box: BOX, simplification_deg: TOL, accuracy: 'coastline generalised to about 1–2 km; schematic reference only', rings };
const dest = join(process.cwd(), 'dwie/android/app/src/main/assets/dwie/basemap.json');
writeFileSync(dest, JSON.stringify(out));
console.log(`rings ${rings.length}, points ${rings.reduce((s, r) => s + r.length, 0)}, bytes ${JSON.stringify(out).length}`);
