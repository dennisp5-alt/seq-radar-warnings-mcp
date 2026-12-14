// DWIE Phase 0: the research code merged for review must not reach production.
// 1. No production or candidate module imports the synoptic research tools or candidate/v3.
// 2. The research workflows have no schedule and never run on pushes to main.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const SKIP = new Set(['node_modules', '.git', 'tools', 'docs', 'test', 'stormdesk', 'android-app', 'backtest', 'backtest-candidate', 'backtest-runs', '.github',
  'dwie']);  // DWIE is research code with its own isolation tests (test/dwie-phase1.test.js)

function jsFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...jsFiles(p));
    else if (name.endsWith('.js') || name.endsWith('.mjs')) out.push(p);
  }
  return out;
}

test('production and candidate code do not import research code', () => {
  const files = jsFiles(ROOT).filter(f => !f.includes('/candidate/v3/'));
  assert.ok(files.length > 20, 'found the production modules');
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    assert.ok(!/from\s+['"][^'"]*tools\/synoptic/.test(src), `${f} imports tools/synoptic`);
    assert.ok(!/from\s+['"][^'"]*v3\/(initiation|engine)/.test(src), `${f} imports candidate/v3`);
  }
});

test('research workflows are not scheduled and do not run on main', () => {
  for (const wf of ['synoptic-analyse.yml', 'synoptic-phase1.yml', 'synoptic-validation.yml', 'dwie-phase0-extract.yml']) {
    const y = readFileSync(join(ROOT, '.github/workflows', wf), 'utf8');
    assert.ok(!/^\s*schedule:/m.test(y), `${wf} has a schedule`);
    const branches = [...y.matchAll(/branches:\s*\[([^\]]*)\]/g)].map(m => m[1]);
    for (const b of branches) assert.ok(!/\bmain\b/.test(b), `${wf} runs on main`);
  }
});
