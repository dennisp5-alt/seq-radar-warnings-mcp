// Phase 5B: generic saved-target investigation builder (generalises tools/dwie/christmas.mjs, which stays unchanged so
// Christmas v1–v3 remain reproducible). Reads only files already fetched through the ledger; it sends no request.
// Each run freezes a new version (hash + time) before any official forecast is consulted; frozen versions are never
// edited. No BOM forecast, warning or wording, and no external claim, is read here.
//
// usage: node tools/dwie/target-investigate.mjs --target docs/dwie/targets/<id>.json --version vN
//          --det <raw.json.gz>:<summary.json> [--ens <raw.json.gz>:<summary.json> ...] [--previous <investigation.json>]
//        DWIE_OUT overrides the output folder (default docs/dwie/targets/<id>); use /tmp/... for a dry run.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { accumulate, calendarDayAest, bomDayEnding, clusterMembers, extremes } from '../../dwie/ensembles.js';
import { compareScenarios } from '../../dwie/scenarios.js';
import { confidenceSet } from '../../dwie/confidence.js';
import { independentOpinions, CAPABILITIES } from '../../dwie/capabilities.js';
import { leadBand } from '../../dwie/leadtime.js';
import { source } from '../../dwie/registry.js';
import { periodOf } from '../../dwie/periods.js';
import { OFFSHORE_POINTS, ENS_SETS } from '../../dwie/targets.js';
import { compareVersions, explainChanges, NUMERIC_METHOD, EVOLUTION_VERSION } from '../../dwie/evolution.js';
import { buildNarrative, droppedAlternatives, NARRATIVE_VERSION } from '../../dwie/narrative.js';
import { leadStatement, guidanceAt } from '../../dwie/extended.js';

// ---------------- arguments
const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; }, all = (k) => args.flatMap((a, i) => a === k ? [args[i + 1]] : []);
const targetP = opt('--target'), tag = opt('--version'), detArg = opt('--det'), ensArgs = all('--ens'), prevP = opt('--previous');
if (!targetP || !/^docs\/dwie\/targets\/tgt-[a-z0-9-]+\.json$/.test(targetP)) throw new Error('--target must be a saved target under docs/dwie/targets/');
if (!tag || !/^v\d+$/.test(tag)) throw new Error('--version vN required');
if (!detArg && !ensArgs.length) throw new Error('at least one --det or --ens input required');
const TGT = JSON.parse(readFileSync(targetP, 'utf8'));
const PREV = prevP ? JSON.parse(readFileSync(prevP, 'utf8')) : null;
const OUT = process.env.DWIE_OUT || `docs/dwie/targets/${TGT.id}`;
const PLACES = Object.fromEntries(TGT.places.map(p => [p.id, p.name]));
const DAYS = TGT.days_aest, FOCUS = TGT.focus_day;
const OFFSHORE = TGT.offshore ? Object.keys(OFFSHORE_POINTS) : [];
const multi = { startUtc: `${TGT.fetch.start_date}T14:00:00Z`, endUtc: `${DAYS.at(-1)}T14:00:00Z`, kind: 'custom', label: `${DAYS[0]} to ${DAYS.at(-1)} AEST (${DAYS.length} days)` };

const sha = (x) => createHash('sha256').update(x).digest('hex');
const manifest = [];
const readInput = (p, role) => { const b = readFileSync(p); manifest.push({ role, file: p, sha256: sha(b), bytes: b.length }); return b; };
const gz = (p, role) => JSON.parse(gunzipSync(readInput(p, role)));
const js = (p, role) => JSON.parse(readInput(p, role).toString('utf8'));
readInput(targetP, 'target definition'); if (prevP) readInput(prevP, 'previous frozen version');
const q = (a, p) => { const v = a.filter(Number.isFinite).sort((x, y) => x - y); if (!v.length) return null; const k = (v.length - 1) * p, lo = Math.floor(k); return Math.round((v[lo] + (v[Math.ceil(k)] - v[lo]) * (k - lo)) * 10) / 10; };
const aestDay = t => new Date(Date.parse(t) + 10 * 3600e3).toISOString().slice(0, 10), aestHour = t => new Date(Date.parse(t) + 10 * 3600e3).getUTCHours();
const dir16 = d => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(d / 45) % 8];
const afternoon = (times, ix) => ix.find(i => aestHour(times[i]) === 16) ?? ix.find(i => aestHour(times[i]) === 15) ?? ix.find(i => aestHour(times[i]) === 13);

// ---------------- deterministic
const det = {}, accounting = [];
let detSum = null;
if (detArg) {
  const [rawP, sumP] = detArg.split(':'), detRaw = gz(rawP, 'deterministic raw'); detSum = js(sumP, 'deterministic summary');
  if (detSum.target && detSum.target.id !== TGT.id) throw new Error(`deterministic input is for ${detSum.target.id}, not ${TGT.id}`);
  accounting.push({ file: sumP, accounting: detSum.accounting });
  for (const [id, r] of Object.entries(detRaw)) {
    const s = detSum.items[id], places = {};
    if (!r.main) continue;
    (Array.isArray(r.main) ? r.main : [r.main]).forEach((b, k) => {
      const pl = Object.keys(PLACES)[k], h = b.hourly, t = h.time.map(x => x + 'Z'), one = { times: t, members: { precipitation: [h.precipitation] } };
      places[pl] = {};
      for (const d of DAYS) {
        const ix = t.map((x, i) => [x, i]).filter(([x]) => aestDay(x) === d).map(([, i]) => i);
        const v = key => ix.map(i => h[key]?.[i]).filter(Number.isFinite);
        const cal = accumulate(one, calendarDayAest(d)), aft = afternoon(t, ix);
        places[pl][d] = { tmax: v('temperature_2m').length ? Math.max(...v('temperature_2m')) : null, tmin: v('temperature_2m').length ? Math.min(...v('temperature_2m')) : null,
          rain_mm: cal.median_mm, rain_window: cal.actual, rain_exact: cal.exact, rh_min: v('relative_humidity_2m').length ? Math.min(...v('relative_humidity_2m')) : null,
          dew_point_max: v('dew_point_2m').length ? Math.max(...v('dew_point_2m')) : null, gust_max: v('wind_gusts_10m').length ? Math.max(...v('wind_gusts_10m')) : null,
          wind_afternoon: aft !== undefined && Number.isFinite(h.wind_speed_10m?.[aft]) ? `${dir16(h.wind_direction_10m[aft])} ${Math.round(h.wind_speed_10m[aft])} km/h at ${String(aestHour(t[aft])).padStart(2, '0')}:00` : null,
          msl_min: v('pressure_msl').length ? Math.min(...v('pressure_msl')) : null, cape_max: v('cape').length ? Math.max(...v('cape')) : null, step_h: ix.length > 1 ? (Date.parse(t[ix[1]]) - Date.parse(t[ix[0]])) / 3600e3 : null,
          missing: ['relative_humidity_2m', 'dew_point_2m', 'wind_gusts_10m', 'cape'].filter(k2 => !v(k2).length) };
      }
    });
    const off = {};
    if (r.offshore && OFFSHORE.length) (Array.isArray(r.offshore) ? r.offshore : [r.offshore]).forEach((b, k) => { off[OFFSHORE[k]] = { msl_min: Math.min(...b.hourly.pressure_msl.filter(Number.isFinite)), wind_max: Math.max(...b.hourly.wind_speed_10m.filter(Number.isFinite)) }; });
    det[id] = { init_utc: s.init_utc, init_changed_during_fetch: s.init_changed_during_fetch, places, offshore: off };
  }
}

// ---------------- ensembles
const ens = {};
for (const arg of ensArgs) {
  const [rawP, sumP] = arg.split(':'), raw = gz(rawP, 'ensemble raw'), sum = js(sumP, 'ensemble summary');
  if (sum.target && sum.target.id !== TGT.id) throw new Error(`ensemble input is for ${sum.target.id}, not ${TGT.id}`);
  accounting.push({ file: sumP, accounting: sum.accounting });
  for (const [key, e] of Object.entries(raw)) {
    const [id, pl] = key.split('|'), s = sum.items[id];
    if (!PLACES[pl]) continue;
    (ens[id] ??= { init_utc: s.init_utc, family: s.family, research_only: s.research_only, members: source(id).members, places: {} });
    const T = e.members.temperature_2m || [], RH = e.members.relative_humidity_2m || [], WS = e.members.wind_speed_10m || [], WD = e.members.wind_direction_10m || [], MSL = e.members.pressure_msl || [];
    const days = {};
    for (const d of DAYS) {
      const ix = e.times.map((t, i) => [t, i]).filter(([t]) => aestDay(t) === d).map(([, i]) => i);
      const aft = afternoon(e.times, ix);
      const tmax = T.map(m => Math.max(...ix.map(i => m[i]).filter(Number.isFinite))), tmin = T.map(m => Math.min(...ix.map(i => m[i]).filter(Number.isFinite)));
      const cal = accumulate(e, { ...calendarDayAest(d), withMembers: true }), bom = accumulate(e, bomDayEnding(d));
      const totals = (cal.member_totals || []).map(v => v ?? NaN), pmin = MSL.map(m => Math.min(...ix.map(i => m[i]).filter(Number.isFinite)));
      const dirs = aft !== undefined ? Object.entries(WD.map(m => m[aft]).filter(Number.isFinite).reduce((o, x) => { o[dir16(x)] = (o[dir16(x)] || 0) + 1; return o; }, {})).sort((a, b) => b[1] - a[1]) : [];
      const { member_totals, ...calOut } = cal;
      days[d] = { tmax: [q(tmax, 0.1), q(tmax, 0.5), q(tmax, 0.9)], tmin: [q(tmin, 0.1), q(tmin, 0.5), q(tmin, 0.9)], rain_calendar: calOut, rain_bom_day: bom,
        rh_afternoon_median: aft !== undefined && RH.length ? q(RH.map(m => m[aft]), 0.5) : null, wind_afternoon_median_kmh: aft !== undefined ? q(WS.map(m => m[aft]), 0.5) : null,
        wind_dirs: dirs.slice(0, 3).map(([k, n]) => `${k} ${n}`), msl_min: [q(pmin, 0.1), q(pmin, 0.5)], members_msl_below_1000: pmin.filter(x => x < 1000).length,
        clusters: clusterMembers(totals.map((r, j) => [r, tmax[j]]), 2), extremes: extremes(totals), step_h: ix.length > 1 ? (Date.parse(e.times[ix[1]]) - Date.parse(e.times[ix[0]])) / 3600e3 : null };
    }
    ens[id].places[pl] = { members_returned: T.length, days, multi_day: DAYS.length > 1 ? accumulate(e, multi) : null };
  }
}

// ---------------- lead and guidance
const firstInit = [...Object.values(det), ...Object.values(ens)][0].init_utc;
const leadDays = Math.round((Date.parse(FOCUS + 'T00:00:00Z') - Date.parse(firstInit.replace(/Z?$/, 'Z'))) / 86400e3 * 10) / 10;
const leadH = leadDays * 24;
const allEnsIds = Object.keys(CAPABILITIES).filter(id => CAPABILITIES[id].members);
const guidance = guidanceAt(leadDays + 1, allEnsIds);   // +1: the focus day ends a day after its start

// ---------------- rule-based synthesis (no official forecast, no external claim)
const synth = {}, narratives = {};
for (const pl of Object.keys(PLACES)) {
  const E = Object.entries(ens).filter(([, x]) => x.places[pl]).map(([id, x]) => ({ id, fam: x.family, research: x.research_only, d: x.places[pl].days[FOCUS] }));
  const main = E.filter(x => !x.research);
  const tmaxLo = q(main.map(x => x.d.tmax[0]), 0.5), tmaxHi = q(main.map(x => x.d.tmax[2]), 0.5), tmaxMid = q(main.map(x => x.d.tmax[1]), 0.5);
  const tminMid = q(main.map(x => x.d.tmin[1]), 0.5);
  const p5 = main.map(x => ({ id: x.id, v: x.d.rain_calendar.raw_exceedance_percent?.ge_5mm })), p25 = main.map(x => ({ id: x.id, v: x.d.rain_calendar.raw_exceedance_percent?.ge_25mm }));
  const medRain = q(main.map(x => x.d.rain_calendar.median_mm), 0.5);
  const p5v = p5.map(x => x.v).filter(Number.isFinite), p5lo = p5v.length ? Math.round(Math.min(...p5v)) : null, p5hi = p5v.length ? Math.round(Math.max(...p5v)) : null;
  const rainText = !p5v.length ? 'not assessed (no ensemble rainfall)' : p5hi < 20 ? 'mostly dry' : medRain < 5 ? `uncertain: showers possible (${p5lo}–${p5hi} % of members by family give ≥ 5 mm)` : 'a wet day likely';
  const conf = leadDays > 7 ? 'low' : leadDays > 4 ? 'moderate at best' : 'model-dependent';
  const alt = [], supporting = [], limiting = [];
  for (const x of E) {
    if (x.d.rain_calendar.raw_exceedance_percent?.ge_25mm >= 5) alt.push(`heavy rain (≥ 25 mm): ${x.d.rain_calendar.raw_exceedance_percent.ge_25mm} % of ${x.id} members${x.research ? ' (research model)' : ''}`);
    if (x.d.members_msl_below_1000 > 0) alt.push(`${x.d.members_msl_below_1000} ${x.id} members with pressure below 1000 hPa at ${PLACES[pl]}`);
  }
  for (const x of main) if (Math.abs(x.d.tmax[1] - tmaxMid) >= 3) alt.push(`${x.d.tmax[1] > tmaxMid ? 'warmer' : 'cooler'} family: ${x.id} median max ${x.d.tmax[1]} °C vs ${tmaxMid} °C`);
  const detDisagree = [];
  for (const [id, m] of Object.entries(det)) {
    const d = m.places[pl]?.[FOCUS]; if (!d) continue;
    if (Number.isFinite(tmaxHi) && d.tmax >= tmaxHi + 1) { alt.push(`hotter, drier scenario: ${id} ${d.tmax.toFixed(1)} °C, ${d.rain_mm} mm`); detDisagree.push(`${id} deterministic hotter than the ensemble range`); }
    if (Number.isFinite(tmaxLo) && d.tmax <= tmaxLo - 1) { alt.push(`cooler scenario: ${id} ${d.tmax.toFixed(1)} °C`); detDisagree.push(`${id} deterministic cooler than the ensemble range`); }
    if (d.rain_mm >= 25) alt.push(`heavy rain: ${id} ${d.rain_mm} mm`);
  }
  const fams = [...new Set(main.map(x => x.fam))];
  const famMed = fams.map(f => ({ f, t: q(main.filter(x => x.fam === f).map(x => x.d.tmax[1]), 0.5), p: q(main.filter(x => x.fam === f).map(x => x.d.rain_calendar.raw_exceedance_percent?.ge_5mm), 0.5) }));
  if (famMed.length > 1 && famMed.every(x => Math.abs(x.t - tmaxMid) < 2)) supporting.push(`${famMed.length} independent families agree on maximum temperature within 2 °C (${famMed.map(x => `${x.f} ${x.t} °C`).join(', ')})`);
  else if (famMed.length > 1) limiting.push(`families differ on maximum temperature: ${famMed.map(x => `${x.f} ${x.t} °C`).join(', ')}`);
  if (famMed.length > 1 && famMed.every(x => Number.isFinite(x.p)) && Math.max(...famMed.map(x => x.p)) - Math.min(...famMed.map(x => x.p)) <= 20) supporting.push(`families give similar raw chances of ≥ 5 mm (${famMed.map(x => `${x.f} ${x.p} %`).join(', ')})`);
  else if (famMed.length > 1) limiting.push(`families disagree on the chance of ≥ 5 mm (${famMed.map(x => `${x.f} ${x.p ?? '–'} %`).join(', ')})`);
  if (leadDays > 7) limiting.push(`lead about ${leadDays} days: little day-to-day skill`);
  const storms = leadH > 168 ? 'Not assessed for timing or location at this range. Deterministic CAPE is shown only as context.' : leadH > 72 ? 'Storm potential by day only; no timing or location.' : 'See deterministic CAPE and moisture; no observational support at this lead.';
  synth[pl] = { lead_days: leadDays, confidence: conf, leading: Number.isFinite(tmaxMid) ? `Max ${tmaxMid} °C (family medians; typical member range ${tmaxLo}–${tmaxHi} °C), min near ${tminMid} °C; rain ${rainText} (median of family medians ${medRain} mm).` : 'No ensemble guidance for this place and day.',
    families_ge5mm_percent: p5, families_ge25mm_percent: p25, alternatives: alt, supporting, limiting, deterministic_disagreement: detDisagree, thunderstorms: storms };
  const pr = p5v.length ? [p5lo, p5hi] : null;
  synth[pl].lead_statement = leadStatement(leadH, { tmax_median: tmaxMid, tmax_p10: tmaxLo, tmax_p90: tmaxHi, rain_ge5_pct_range: pr, tmax_anomaly_c: null, wet_tendency: null, storm_window: null, guidance }).text;
}
const scen = compareScenarios(Object.entries(det).map(([id, m]) => ({ source: id, rain: Object.fromEntries(Object.keys(PLACES).map(pl => [pl, Object.fromEntries(DAYS.map(d => [d, m.places[pl]?.[d]?.rain_mm]))])), msl_min: Object.fromEntries(OFFSHORE.map(p => [p, m.offshore[p]?.msl_min])) })),
  { places: Object.keys(PLACES), days: DAYS, offshore: OFFSHORE });

const inits = Object.fromEntries([...Object.entries(det), ...Object.entries(ens)].map(([id, x]) => [id, x.init_utc]));
const distinct = [...new Set(Object.values(inits))];
const missingVars = Object.entries(det).map(([id, m]) => [id, [...new Set(Object.values(m.places).flatMap(p => p[FOCUS]?.missing || []))]]).filter(([, v]) => v.length);
const warnings = [
  `Lead time about ${leadDays} days: ${leadBand(leadH).emphasis}.`,
  distinct.length > 1 ? `Models come from different cycles (${distinct.join(', ')}); differences partly reflect timing, not only the atmosphere.` : null,
  'Calendar-day rain totals use native 3- or 6-hourly steps; the actual window is shifted to the nearest native boundary and reported per value.',
  ...missingVars.map(([id, v]) => `${id} lacks ${v.join(', ')} (shown as missing, never filled from another model).`),
  guidance.unavailable.length ? `Ensembles not reaching ${FOCUS}: ${guidance.unavailable.join(', ')}.` : null,
  !Object.keys(ens).some(id => ENS_SETS.ens2.includes(id)) ? 'AI ensembles (AIFS ENS, AIGEFS) and WeatherNext 2 not included in this version.' : null,
  'Ensemble probabilities are raw member fractions, uncalibrated.',
  OFFSHORE.length ? 'Offshore pressure is from deterministic models at three points only; no gridded fields.' : null].filter(Boolean);

// ---------------- evolution against the previous frozen version (cause-classified)
const evolution = {};
if (PREV) {
  for (const pl of Object.keys(PLACES)) {
    const rows = compareVersions(PREV, { version: tag, numeric_methods: { id: NUMERIC_METHOD }, deterministic: det, ensembles: ens, model_cycles: inits }, { place: pl, day: FOCUS });
    evolution[pl] = { rows, explained: explainChanges(rows, { place: pl }), dropped: droppedAlternatives(PREV.synthesis?.[pl]?.alternatives || [], synth[pl].alternatives, rows) };
  }
}

const famsAll = independentOpinions([...Object.keys(det), ...Object.keys(ens).filter(id => !ens[id].research_only)]);
const agreeRain = (() => { const cls = Object.values(synth).flatMap(s => s.families_ge5mm_percent.map(x => x.v >= 50 ? 'wet' : x.v >= 20 ? 'mixed' : 'dry')); const top = Math.max(0, ...['wet', 'mixed', 'dry'].map(c => cls.filter(x => x === c).length)); return cls.length ? Math.round(famsAll.independent_count * top / cls.length) : 0; })();
const confidence = confidenceSet({
  'synoptic pattern': { independentFamilies: famsAll.independent_count, agreeingFamilies: famsAll.independent_count - (scen.kind.scenario > 0 ? 1 : 0), spread: 'moderate' },
  temperature: { independentFamilies: famsAll.independent_count, agreeingFamilies: famsAll.independent_count - (Object.values(synth).some(s => s.deterministic_disagreement.length) ? 1 : 0), spread: 'moderate', disagreement: [...new Set(Object.values(synth).flatMap(s => s.deterministic_disagreement))] },
  'rainfall distribution': { independentFamilies: famsAll.independent_count, agreeingFamilies: agreeRain, spread: 'large', missing: ['observations', 'gridded fields'] },
  'tropical development': { independentFamilies: famsAll.independent_count, agreeingFamilies: famsAll.independent_count, spread: 'moderate', missing: ['ensemble low positions', 'gridded fields'] },
  default: { independentFamilies: famsAll.independent_count, agreeingFamilies: Math.max(1, famsAll.independent_count - 2), spread: 'large', missing: ['observations at the target time'] },
}, leadH);
for (const pl of Object.keys(PLACES)) narratives[pl] = buildNarrative({ place: pl, placeName: PLACES[pl], synthesis: synth[pl], warnings, scenario: Object.keys(det).length > 1 ? scen : null, confidence,
  evolution: PREV ? evolution[pl].explained : null, dropped: PREV ? evolution[pl].dropped : [], leadText: synth[pl].lead_statement });

const builderSha = sha(readFileSync(new URL(import.meta.url)));
const created = new Date().toISOString().slice(0, 16) + 'Z';
const doc = { version: tag, target_id: TGT.id, target_name: TGT.name, builder: { file: 'tools/dwie/target-investigate.mjs', sha256: builderSha }, numeric_methods: { id: NUMERIC_METHOD }, evolution_method: EVOLUTION_VERSION, narrative_method: NARRATIVE_VERSION,
  target: FOCUS, days: DAYS, places: PLACES, hazards: TGT.hazards, created_utc: created, inputs_cutoff_utc: detSum?.ended_utc ?? null,
  period: { focus_day: periodOf(`${FOCUS}T02:00:00Z`), note: 'A prospective forecast. Any verification of a hold-out target date is reserved for Phase 7.' },
  lead_band: leadBand(leadH), guidance, independence: 'No BOM forecast, warning or wording, and no external claim, was retrieved or used. Comparisons happen only after this file is frozen.',
  source_manifest: manifest, model_cycles: inits, independent_families: famsAll, confidence, synthesis: synth, narratives: Object.fromEntries(Object.entries(narratives).map(([k, v]) => [k, { version: v.version, parts: v.parts, labels: v.labels }])),
  evolution: PREV ? { previous_version: PREV.version, places: evolution } : null, scenario_comparison: scen, deterministic: det, ensembles: ens, warnings,
  missing_resources: ['Observed soundings (none retrieved)', 'Gridded regional fields (no allowance)', leadH > 48 ? 'Radar/satellite (not useful at this lead)' : 'Radar/satellite (not integrated)', 'Official forecast (comparison only after freeze)'],
  fetch_accounting: accounting };

// ---------------- markdown
const f1 = v => v === null || v === undefined || Number.isNaN(v) ? '–' : typeof v === 'number' ? (Math.round(v * 10) / 10).toString() : v;
let md = `# ${TGT.name} — independent investigation (${tag})\n\nExperimental. Frozen before any official forecast or external claim was consulted. Focus day ${FOCUS}; lead ≈ ${leadDays} days (${leadBand(leadH).band}).\n\n`;
for (const [pl, name] of Object.entries(PLACES)) {
  const s = synth[pl];
  md += `## ${name}\n\n**Statement for this lead:** ${s.lead_statement}\n\n**Leading scenario (detail):** ${s.leading}\n\n**Alternatives kept:**\n${s.alternatives.length ? s.alternatives.map(a => `- ${a}`).join('\n') : '- none above the listing thresholds'}\n\n**Supporting:** ${s.supporting.join('; ') || '–'}\n\n**Limiting:** ${s.limiting.join('; ') || '–'}\n\n**Thunderstorms:** ${s.thunderstorms}\n\n`;
  md += `### Ensembles, ${FOCUS} (raw member fractions)\n\n| Model | Cycle | Max °C p10/med/p90 | Min °C med | Rain median / p90 mm | ≥5 mm | ≥25 mm | PM RH % | PM wind | Window |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |\n`;
  for (const [id, x] of Object.entries(ens)) { const d = x.places[pl]?.days[FOCUS]; if (!d) continue; const r = d.rain_calendar;
    md += `| ${id}${x.research_only ? ' (research)' : ''} | ${x.init_utc} | ${d.tmax.map(f1).join(' / ')} | ${f1(d.tmin[1])} | ${f1(r.median_mm)} / ${f1(r.p90_mm)} | ${f1(r.raw_exceedance_percent?.ge_5mm)} % | ${f1(r.raw_exceedance_percent?.ge_25mm)} % | ${f1(d.rh_afternoon_median)} | ${f1(d.wind_afternoon_median_kmh)} km/h ${d.wind_dirs.join(', ')} | ${r.actual?.start_aest} → ${r.actual?.end_aest} |\n`; }
  if (Object.keys(det).length) {
    md += `\n### Deterministic models, ${FOCUS}\n\n| Model | Cycle | Max / min °C | Rain mm | Min RH % | Afternoon wind | Gust km/h | MSL min hPa | CAPE J/kg | Missing |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |\n`;
    for (const [id, m] of Object.entries(det)) { const d = m.places[pl]?.[FOCUS]; if (!d) continue;
      md += `| ${id} | ${m.init_utc} | ${f1(d.tmax)} / ${f1(d.tmin)} | ${f1(d.rain_mm)} | ${f1(d.rh_min)} | ${d.wind_afternoon ?? '–'} | ${f1(d.gust_max)} | ${f1(d.msl_min)} | ${f1(d.cape_max)} | ${d.missing.join(', ') || '–'} |\n`; }
  }
  if (DAYS.length > 1) {
    md += `\n### Context ${DAYS[0]} to ${DAYS.at(-1)} (ensemble medians: max °C, rain mm)\n\n| Model | ${DAYS.map(d => d.slice(5)).join(' | ')} | Multi-day rain median / p90 / ≥50 mm |\n| --- | ${DAYS.map(() => '---').join(' | ')} | --- |\n`;
    for (const [id, x] of Object.entries(ens)) { const p = x.places[pl]; if (!p) continue;
      md += `| ${id} | ${DAYS.map(d => `${f1(p.days[d].tmax[1])}, ${f1(p.days[d].rain_calendar.median_mm)}`).join(' | ')} | ${f1(p.multi_day?.median_mm)} / ${f1(p.multi_day?.p90_mm)} / ${f1(p.multi_day?.raw_exceedance_percent?.ge_50mm)} % |\n`; }
  }
  if (PREV) {
    const ev = evolution[pl];
    md += `\n### What changed since ${PREV.version}\n\n${ev.explained.lines.map(l => `- ${l}`).join('\n') || '- no material change'}\n${ev.dropped.map(d => `- No longer supported: ${d.alternative} — ${d.why}`).join('\n')}\n${ev.explained.not_forecast_changes.length ? `\nNot forecast changes: ${ev.explained.not_forecast_changes.join('; ')}.\n` : ''}\n| Model | Variable | From → to | Δ | Classification |\n| --- | --- | --- | --- | --- |\n`;
    for (const r of ev.rows.filter(r => r.classification !== 'no material change')) md += `| ${r.source} | ${r.variable} | ${f1(r.from)} → ${f1(r.to)} | ${f1(r.delta)} | ${r.classification} |\n`;
  }
  md += '\n';
}
if (OFFSHORE.length && Object.keys(scen.pressure || {}).length) {
  md += `## Pressure pattern offshore\n\n| Point | Deterministic MSL minimum (hPa) | Spread | Kind |\n| --- | --- | --- | --- |\n`;
  for (const [pt, p] of Object.entries(scen.pressure)) md += `| ${pt} | ${p.values.map(v => `${v.source} ${f1(v.hpa)}`).join('; ')} | ${p.spread_hpa} | ${p.kind} |\n`;
  md += '\n';
}
if (Object.keys(det).length > 1) md += `## Disagreement\n\nRain place-days: ${scen.kind.scenario} scenario differences, ${scen.kind.numerical} numerical, ${scen.kind.agree} agreeing (deterministic models). Rain peaks differ by ${[...new Set(scen.displacement.map(d => d.type))].join(', ') || 'nothing'}.\n\n${scen.displacement.slice(0, 6).map(d => `- ${d.a} vs ${d.b} (${d.type})`).join('\n')}\n\n`;
md += `## Confidence by dimension (qualitative)\n\n| Dimension | Level | Why |\n| --- | --- | --- |\n${confidence.filter(c => ['synoptic pattern', 'temperature', 'rainfall distribution', 'initiation', 'storm timing', 'storm location', 'severity', 'tropical development', 'established scientific performance'].includes(c.dimension)).map(c => `| ${c.dimension} | ${c.level} | ${c.reason} |`).join('\n')}\n\nIndependent model families: ${famsAll.independent_count} (AI models counted with their parent analyses).\n\n`;
md += `## Data-quality warnings\n\n${warnings.map(w => `- ${w}`).join('\n')}\n\n## Missing resources\n\n${doc.missing_resources.map(w => `- ${w}`).join('\n')}\n\n## Source manifest\n\n| Role | File | SHA-256 |\n| --- | --- | --- |\n${manifest.map(m => `| ${m.role} | ${m.file} | ${m.sha256.slice(0, 16)}… |`).join('\n')}\n\n## Independence\n\n${doc.independence}\n`;

// ---------------- freeze (append-only)
mkdirSync(OUT, { recursive: true });
const frozenP = `${OUT}/FROZEN.json`, frozen = existsSync(frozenP) ? JSON.parse(readFileSync(frozenP, 'utf8')) : { rule: 'Each version is frozen (hash + time) before any official forecast, warning wording or external claim is consulted. Frozen versions are never edited; corrections are new versions.', versions: [] };
if (frozen.versions.some(v => v.version === tag)) throw new Error(`version ${tag} is already frozen`);
if (existsSync(`${OUT}/investigation-${tag}.json`)) throw new Error(`investigation-${tag}.json exists: refusing to overwrite`);
const jsonText = JSON.stringify(doc, null, 1);
writeFileSync(`${OUT}/investigation-${tag}.json`, jsonText); writeFileSync(`${OUT}/investigation-${tag}.md`, md);
frozen.versions.push({ version: tag, target_id: TGT.id, frozen_utc: new Date().toISOString().slice(0, 19) + 'Z', json_sha256: sha(jsonText), md_sha256: sha(md), model_cycles: inits, builder_sha256: builderSha, previous_version: PREV?.version ?? null, bom_retrieved_before_freeze: false, external_claims_read_before_freeze: false });
writeFileSync(frozenP, JSON.stringify(frozen, null, 1));
console.log(md);
