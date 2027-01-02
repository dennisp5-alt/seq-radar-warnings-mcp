// Pre-registered date selection for the model-versus-sounding pilot (no network, no model data read).
// Rule (fixed before any model request): per station, the latest two COMPLETE 00Z soundings with nominal dates from
// 2026-04-03 (Single Runs archive start for non-ECMWF models, +1 day) to 2026-12-10 (evidence rule), at least 14 days
// apart. Complete = temperature and dew point at 850, 700 and 500 hPa, wind at 850 and 500 hPa, temperature to 200 hPa.
// The model run compared is the 12Z run of the previous day (12 h lead), so it cannot have assimilated that sounding.
import { readFileSync, readdirSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseIgra2 } from '../../dwie/igra2.js';
const DIR = 'docs/dwie/soundings/igra2-20270101T0341Z', FIRST = '2026-04-03', LAST = '2026-12-10';
const out = {};
for (const f of readdirSync(DIR).filter(x => x.endsWith('.zip'))) {
  const tmp = mkdtempSync(join(tmpdir(), 'igra-')); execFileSync('unzip', ['-q', '-o', join(DIR, f), '-d', tmp]);
  const txt = readFileSync(join(tmp, readdirSync(tmp)[0]), 'utf8');
  const blocks = txt.split(/\n(?=#)/).filter(b => { const d = `${b.slice(13, 17)}-${b.slice(18, 20)}-${b.slice(21, 23)}`; return d >= FIRST && d <= LAST && b.slice(24, 26) === '00'; });
  const s = parseIgra2(blocks.join('\n'));
  const lv = (x, p) => x.levels.find(l => l.p_hpa === p);
  const complete = s.filter(x => [850, 700, 500].every(p => lv(x, p)?.t_c != null && lv(x, p)?.td_c != null) && [850, 500].every(p => lv(x, p)?.ws_ms != null) && lv(x, 200)?.t_c != null);
  const pick = []; for (const x of [...complete].reverse()) { if (!pick.length || (Date.parse(pick.at(-1).nominal_utc) - Date.parse(x.nominal_utc)) >= 14 * 86400e3) pick.push(x); if (pick.length === 2) break; }
  out[s[0]?.station_id ?? f] = { candidates_00z: s.length, complete_00z: complete.length, selected: pick.map(x => ({ nominal_utc: x.nominal_utc, release_utc: x.release_utc,
    model_run_utc: new Date(Date.parse(x.nominal_utc) - 12 * 3600e3).toISOString().slice(0, 16), lead_hours: 12 })) };
}
console.log(JSON.stringify(out, null, 1));
