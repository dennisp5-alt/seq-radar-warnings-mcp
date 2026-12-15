// Christmas Day 2026 target-date investigation (Phase 3, experimental). Rebuilds every number from the raw model
// files already fetched (no new API calls), with rule-based wording so the result is reproducible, then FREEZES it
// (SHA-256 + time) before any official forecast is retrieved. BOM forecasts and warnings are not inputs.
// Usage: node tools/dwie/christmas.mjs <tag> <det-raw.json.gz> <det-summary.json> <ens-raw.json.gz>:<ens-summary.json> [...]
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { accumulate, calendarDayAest, bomDayEnding, clusterMembers, extremes } from '../../dwie/ensembles.js';
import { compareScenarios } from '../../dwie/scenarios.js';
import { confidenceSet } from '../../dwie/confidence.js';
import { independentOpinions } from '../../dwie/capabilities.js';
import { leadBand } from '../../dwie/leadtime.js';
import { source } from '../../dwie/registry.js';

const argv = process.argv.slice(2), prevIdx = argv.indexOf('--previous');
const PREV = prevIdx >= 0 ? JSON.parse(readFileSync(argv[prevIdx + 1], 'utf8')) : null;
if (prevIdx >= 0) argv.splice(prevIdx, 2);
const [tag, detRawP, detSumP, ...ensArgs] = argv;
const OUT = process.env.DWIE_OUT || 'docs/dwie/christmas';   // DWIE_OUT=/tmp/... for a dry run that freezes nothing in the repo
const DAYS = ['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'], TARGET = '2026-12-25';
const PLACES = { mooloolah_valley: 'Mooloolah Valley', toowoomba: 'Toowoomba' };
const OFFSHORE = ['coral_sea_north', 'coral_sea_central', 'tasman_north'];
const gz = p => JSON.parse(gunzipSync(readFileSync(p)));
const q = (a, p) => { const v = a.filter(Number.isFinite).sort((x, y) => x - y); if (!v.length) return null; const k = (v.length - 1) * p, lo = Math.floor(k); return Math.round((v[lo] + (v[Math.ceil(k)] - v[lo]) * (k - lo)) * 10) / 10; };
const aestDay = t => new Date(Date.parse(t) + 10 * 3600e3).toISOString().slice(0, 10), aestHour = t => new Date(Date.parse(t) + 10 * 3600e3).getUTCHours();
const dir16 = d => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(d / 45) % 8];
const multi = { startUtc: '2026-12-23T14:00:00Z', endUtc: '2026-12-27T14:00:00Z', kind: 'custom', label: '24–27 Dec AEST (4 days)' };

// ---------------- deterministic
const detRaw = gz(detRawP), detSum = JSON.parse(readFileSync(detSumP, 'utf8'));
const det = {};
for (const [id, r] of Object.entries(detRaw)) {
  const s = detSum.items[id], places = {};
  (Array.isArray(r.main) ? r.main : [r.main]).forEach((b, k) => {
    const pl = Object.keys(PLACES)[k], h = b.hourly, t = h.time.map(x => x + 'Z'), ens1 = { times: t, members: { precipitation: [h.precipitation] } };
    places[pl] = {};
    for (const d of DAYS) {
      const ix = t.map((x, i) => [x, i]).filter(([x]) => aestDay(x) === d).map(([, i]) => i);
      const v = key => ix.map(i => h[key]?.[i]).filter(Number.isFinite);
      const cal = accumulate(ens1, calendarDayAest(d)), aft = ix.find(i => aestHour(t[i]) === 16) ?? ix.find(i => aestHour(t[i]) === 15) ?? ix.find(i => aestHour(t[i]) === 13);
      places[pl][d] = { tmax: v('temperature_2m').length ? Math.max(...v('temperature_2m')) : null, tmin: v('temperature_2m').length ? Math.min(...v('temperature_2m')) : null,
        rain_mm: cal.median_mm, rain_window: cal.actual, rain_exact: cal.exact, rh_min: v('relative_humidity_2m').length ? Math.min(...v('relative_humidity_2m')) : null,
        dew_point_max: v('dew_point_2m').length ? Math.max(...v('dew_point_2m')) : null, gust_max: v('wind_gusts_10m').length ? Math.max(...v('wind_gusts_10m')) : null,
        wind_afternoon: aft !== undefined && Number.isFinite(h.wind_speed_10m?.[aft]) ? `${dir16(h.wind_direction_10m[aft])} ${Math.round(h.wind_speed_10m[aft])} km/h at ${String(aestHour(t[aft])).padStart(2, '0')}:00` : null,
        msl_min: v('pressure_msl').length ? Math.min(...v('pressure_msl')) : null, cape_max: v('cape').length ? Math.max(...v('cape')) : null, step_h: (Date.parse(t[ix[1]]) - Date.parse(t[ix[0]])) / 3600e3,
        missing: ['relative_humidity_2m', 'dew_point_2m', 'wind_gusts_10m', 'cape'].filter(k2 => !v(k2).length) };
    }
  });
  const off = {};
  (Array.isArray(r.offshore) ? r.offshore : [r.offshore]).forEach((b, k) => { off[OFFSHORE[k]] = { msl_min: Math.min(...b.hourly.pressure_msl.filter(Number.isFinite)), wind_max: Math.max(...b.hourly.wind_speed_10m.filter(Number.isFinite)) }; });
  det[id] = { init_utc: s.init_utc, init_changed_during_fetch: s.init_changed_during_fetch, places, offshore: off };
}

// ---------------- ensembles
const ens = {}, fetched = [];
for (const arg of ensArgs) {
  const [rawP, sumP] = arg.split(':'), raw = gz(rawP), sum = JSON.parse(readFileSync(sumP, 'utf8'));
  fetched.push({ file: sumP, accounting: sum.accounting });
  for (const [key, e] of Object.entries(raw)) {
    const [id, pl] = key.split('|'), s = sum.items[id];
    (ens[id] ??= { init_utc: s.init_utc, family: s.family, research_only: s.research_only, members: source(id).members, places: {} });
    const T = e.members.temperature_2m || [], RH = e.members.relative_humidity_2m || [], WS = e.members.wind_speed_10m || [], WD = e.members.wind_direction_10m || [], MSL = e.members.pressure_msl || [];
    const days = {};
    for (const d of DAYS) {
      const ix = e.times.map((t, i) => [t, i]).filter(([t]) => aestDay(t) === d).map(([, i]) => i);
      const aft = ix.find(i => aestHour(e.times[i]) === 16) ?? ix.find(i => aestHour(e.times[i]) === 15) ?? ix.find(i => aestHour(e.times[i]) === 13);
      const tmax = T.map(m => Math.max(...ix.map(i => m[i]).filter(Number.isFinite))), tmin = T.map(m => Math.min(...ix.map(i => m[i]).filter(Number.isFinite)));
      const cal = accumulate(e, { ...calendarDayAest(d), withMembers: true }), bom = accumulate(e, bomDayEnding(d));
      const totals = (cal.member_totals || []).map(v => v ?? NaN), pmin = MSL.map(m => Math.min(...ix.map(i => m[i]).filter(Number.isFinite)));
      const dirs = aft !== undefined ? Object.entries(WD.map(m => m[aft]).filter(Number.isFinite).reduce((o, x) => { o[dir16(x)] = (o[dir16(x)] || 0) + 1; return o; }, {})).sort((a, b) => b[1] - a[1]) : [];
      const { member_totals, ...calOut } = cal;
      days[d] = { tmax: [q(tmax, 0.1), q(tmax, 0.5), q(tmax, 0.9)], tmin: [q(tmin, 0.1), q(tmin, 0.5), q(tmin, 0.9)], rain_calendar: calOut, rain_bom_day: bom,
        rh_afternoon_median: aft !== undefined && RH.length ? q(RH.map(m => m[aft]), 0.5) : null, wind_afternoon_median_kmh: aft !== undefined ? q(WS.map(m => m[aft]), 0.5) : null,
        wind_dirs: dirs.slice(0, 3).map(([k, n]) => `${k} ${n}`), msl_min: [q(pmin, 0.1), q(pmin, 0.5)], members_msl_below_1000: pmin.filter(x => x < 1000).length,
        clusters: clusterMembers(totals.map((r, j) => [r, tmax[j]]), 2), extremes: extremes(totals), step_h: (Date.parse(e.times[ix[1]]) - Date.parse(e.times[ix[0]])) / 3600e3 };
    }
    ens[id].places[pl] = { members_returned: T.length, days, multi_day: accumulate(e, multi) };
  }
}

// ---------------- rule-based synthesis (no BOM input)
const leadDays = Math.round((Date.parse(TARGET + 'T00:00:00Z') - Date.parse(Object.values(det)[0].init_utc.replace(/Z?$/, 'Z'))) / 86400e3 * 10) / 10;
const famOf = id => ens[id].family;
const synth = {};
for (const pl of Object.keys(PLACES)) {
  const E = Object.entries(ens).filter(([, x]) => x.places[pl]).map(([id, x]) => ({ id, fam: famOf(id), research: x.research_only, d: x.places[pl].days[TARGET] }));
  const main = E.filter(x => !x.research);
  const tmaxLo = q(main.map(x => x.d.tmax[0]), 0.5), tmaxHi = q(main.map(x => x.d.tmax[2]), 0.5), tmaxMid = q(main.map(x => x.d.tmax[1]), 0.5);
  const tminMid = q(main.map(x => x.d.tmin[1]), 0.5);
  const p5 = main.map(x => ({ id: x.id, v: x.d.rain_calendar.raw_exceedance_percent?.ge_5mm })), p25 = main.map(x => ({ id: x.id, v: x.d.rain_calendar.raw_exceedance_percent?.ge_25mm }));
  const medRain = q(main.map(x => x.d.rain_calendar.median_mm), 0.5);
  const p5v = p5.map(x => x.v).filter(Number.isFinite), p5lo = Math.round(Math.min(...p5v)), p5hi = Math.round(Math.max(...p5v));
  const rainText = p5hi < 20 ? 'mostly dry' : medRain < 5 ? `uncertain: showers possible (${p5lo}–${p5hi} % of members by family give ≥ 5 mm)` : 'a wet day likely';
  const conf = leadDays > 7 ? 'low' : leadDays > 4 ? 'moderate at best' : 'model-dependent';
  const alt = [];
  for (const x of E) {
    if (x.d.rain_calendar.raw_exceedance_percent?.ge_25mm >= 5) alt.push(`heavy rain (≥ 25 mm): ${x.d.rain_calendar.raw_exceedance_percent.ge_25mm} % of ${x.id} members${x.research ? ' (research model)' : ''}`);
    if (x.d.members_msl_below_1000 > 0) alt.push(`${x.d.members_msl_below_1000} ${x.id} members with pressure below 1000 hPa at ${PLACES[pl]}`);
  }
  for (const x of main) if (Math.abs(x.d.tmax[1] - tmaxMid) >= 3) alt.push(`${x.d.tmax[1] > tmaxMid ? 'warmer' : 'cooler'} family: ${x.id} median max ${x.d.tmax[1]} °C vs ${tmaxMid} °C`);
  for (const [id, m] of Object.entries(det)) { const d = m.places[pl][TARGET]; if (d.tmax >= tmaxHi + 1) alt.push(`hotter, drier scenario: ${id} ${d.tmax.toFixed(1)} °C, ${d.rain_mm} mm`); if (d.rain_mm >= 25) alt.push(`heavy rain: ${id} ${d.rain_mm} mm`); }
  synth[pl] = { lead_days: leadDays, confidence: conf, leading: `Max ${tmaxMid} °C (family medians; typical member range ${tmaxLo}–${tmaxHi} °C), min near ${tminMid} °C; rain ${rainText} (median of family medians ${medRain} mm).`,
    families_ge5mm_percent: p5, families_ge25mm_percent: p25, alternatives: alt, thunderstorms: 'Not assessed for timing or location at this range. Deterministic CAPE is shown only as context.' };
}
const scen = compareScenarios(Object.entries(det).map(([id, m]) => ({ source: id, rain: Object.fromEntries(Object.keys(PLACES).map(pl => [pl, Object.fromEntries(DAYS.map(d => [d, m.places[pl][d].rain_mm]))])), msl_min: Object.fromEntries(OFFSHORE.map(p => [p, m.offshore[p]?.msl_min])) })),
  { places: Object.keys(PLACES), days: DAYS, offshore: OFFSHORE });

const inits = Object.fromEntries([...Object.entries(det), ...Object.entries(ens)].map(([id, x]) => [id, x.init_utc]));
const distinct = [...new Set(Object.values(inits))];
const warnings = [
  `Lead time about ${leadDays} days: day-to-day detail at this range has little skill; treat everything as scenario guidance.`,
  distinct.length > 1 ? `Models come from different cycles (${distinct.join(', ')}); differences partly reflect timing, not only the atmosphere.` : null,
  'Calendar-day rain totals use native 3- or 6-hourly steps; the actual window is shifted to the nearest native boundary and reported per value.',
  'AIGFS lacks 2 m humidity, gusts and CAPE; AIFS lacks gusts and CAPE (shown as missing, never filled from another model).',
  'ICON EPS (7.5 days), MOGREPS-G (8 days) and GEM GDPS (10 days) do not reach 25 Dec.',
  Object.keys(ens).some(id => ens[id].research_only) ? null : 'AI ensembles (AIFS ENS, AIGEFS) and WeatherNext 2 not yet included in this version.',
  'Ensemble probabilities are raw member fractions, uncalibrated.',
  'Offshore pressure is from deterministic models at three points only; no gridded fields.',
  'The ChatGPT functional reference was not supplied, so the format follows the brief directly.'].filter(Boolean);
// ---------------- Phase 4: changes since the previous frozen version, confidence by dimension, lead policy
const CLS = (mm) => !Number.isFinite(mm) ? null : mm < 1 ? 'dry' : mm < 5 ? 'light' : mm < 25 ? 'wet' : 'heavy';
const changes = [];
if (PREV) {
  for (const pl of Object.keys(PLACES)) {
    for (const [id, x] of Object.entries(ens)) {
      const a = PREV.ensembles?.[id]?.places?.[pl]?.days?.[TARGET], b = x.places[pl]?.days?.[TARGET]; if (!a || !b) continue;
      const ca = CLS(a.rain_calendar?.median_mm), cb = CLS(b.rain_calendar?.median_mm);
      const p5a = a.rain_calendar?.raw_exceedance_percent?.ge_5mm, p5b = b.rain_calendar?.raw_exceedance_percent?.ge_5mm;
      const sameWindow = a.rain_calendar?.actual?.start_aest === b.rain_calendar?.actual?.start_aest;
      changes.push({ place: pl, source: id, from_init: PREV.ensembles[id].init_utc, to_init: x.init_utc,
        rain_median_class: `${ca} → ${cb}`, ge5mm_percent: `${p5a} → ${p5b}`, tmax_median: `${a.tmax?.[1]} → ${b.tmax?.[1]} °C`,
        wind_dirs: `${(a.wind_dirs || []).join(', ')} → ${(b.wind_dirs || []).join(', ')}`, comparable_window: sameWindow });
    }
    for (const [id, m] of Object.entries(det)) {
      const a = PREV.deterministic?.[id]?.places?.[pl]?.[TARGET], b = m.places[pl][TARGET]; if (!a) continue;
      changes.push({ place: pl, source: id, from_init: PREV.deterministic[id].init_utc, to_init: m.init_utc, rain_class: `${CLS(a.rain_mm)} → ${CLS(b.rain_mm)}`, tmax: `${a.tmax} → ${b.tmax} °C`, deterministic: true });
    }
  }
}
const fams = independentOpinions([...Object.keys(det), ...Object.keys(ens).filter(id => !ens[id].research_only)]);
const leadH = leadDays * 24;
const confidence = confidenceSet({
  'synoptic pattern': { independentFamilies: fams.independent_count, agreeingFamilies: fams.independent_count - (scen.kind.scenario > 0 ? 1 : 0), spread: 'moderate' },
  temperature: { independentFamilies: fams.independent_count, agreeingFamilies: fams.independent_count - 1, spread: 'moderate', disagreement: ['GFS deterministic hotter and drier'] },
  'rainfall distribution': { independentFamilies: fams.independent_count, agreeingFamilies: 2, spread: 'large', missing: ['observations', 'gridded fields'] },
  'tropical development': { independentFamilies: fams.independent_count, agreeingFamilies: fams.independent_count, spread: 'moderate', missing: ['ensemble low positions', 'gridded fields'] },
  default: { independentFamilies: fams.independent_count, agreeingFamilies: Math.max(1, fams.independent_count - 2), spread: 'large', missing: ['observations at the target time'] },
}, leadH);
const doc = { version: tag, builder: 'tools/dwie/christmas.mjs (Phase 4 builder; v1 and v2 were built by the Phase 3 builder at b53c75b / f93b83e)',
  lead_band: leadBand(leadH), changes_since_previous: PREV ? { previous_version: PREV.version, items: changes } : null, independent_families: fams, confidence, target: TARGET, places: PLACES, created_utc: new Date().toISOString().slice(0, 16) + 'Z', inputs_cutoff_utc: detSum.ended_utc,
  independence: 'No BOM forecast, warning or wording was retrieved or used. The BOM comparison happens only after this file is frozen.',
  model_cycles: inits, synthesis: synth, scenario_comparison: scen, deterministic: det, ensembles: ens, warnings,
  missing_resources: ['Observed soundings (none retrieved)', 'Gridded regional fields (no allowance)', 'Radar/satellite (out of range for a 10-day forecast)', 'BOM official forecast (does not reach 25 Dec yet; comparison pending after freeze)'],
  fetch_accounting: fetched.concat([{ file: detSumP, accounting: detSum.accounting }]) };

// ---------------- markdown
const f1 = v => v === null || v === undefined || Number.isNaN(v) ? '–' : typeof v === 'number' ? (Math.round(v * 10) / 10).toString() : v;
let md = `# Christmas Day 2026 — independent investigation (${tag})\n\nExperimental. Frozen before any official forecast was retrieved. Lead time ≈ ${leadDays} days. **Confidence: ${synth.mooloolah_valley.confidence}.**\n\n`;
for (const [pl, name] of Object.entries(PLACES)) {
  const s = synth[pl];
  md += `## ${name}\n\n**Leading scenario:** ${s.leading}\n\n**Alternatives kept:**\n${s.alternatives.length ? s.alternatives.map(a => `- ${a}`).join('\n') : '- none above the listing thresholds'}\n\n**Thunderstorms:** ${s.thunderstorms}\n\n`;
  md += `### Ensembles, 25 Dec (raw member fractions)\n\n| Model | Cycle | Max °C p10/med/p90 | Min °C med | Rain median / p90 mm | ≥5 mm | ≥25 mm | PM RH % | PM wind | Window |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |\n`;
  for (const [id, x] of Object.entries(ens)) { const d = x.places[pl]?.days[TARGET]; if (!d) continue; const r = d.rain_calendar;
    md += `| ${id}${x.research_only ? ' (research)' : ''} | ${x.init_utc} | ${d.tmax.map(f1).join(' / ')} | ${f1(d.tmin[1])} | ${f1(r.median_mm)} / ${f1(r.p90_mm)} | ${f1(r.raw_exceedance_percent?.ge_5mm)} % | ${f1(r.raw_exceedance_percent?.ge_25mm)} % | ${f1(d.rh_afternoon_median)} | ${f1(d.wind_afternoon_median_kmh)} km/h ${d.wind_dirs.join(', ')} | ${r.actual?.start_aest} → ${r.actual?.end_aest} |\n`; }
  md += `\n### Deterministic models, 25 Dec\n\n| Model | Cycle | Max / min °C | Rain mm | Min RH % | Afternoon wind | Gust km/h | MSL min hPa | CAPE J/kg | Missing |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |\n`;
  for (const [id, m] of Object.entries(det)) { const d = m.places[pl][TARGET];
    md += `| ${id} | ${m.init_utc} | ${f1(d.tmax)} / ${f1(d.tmin)} | ${f1(d.rain_mm)} | ${f1(d.rh_min)} | ${d.wind_afternoon ?? '–'} | ${f1(d.gust_max)} | ${f1(d.msl_min)} | ${f1(d.cape_max)} | ${d.missing.join(', ') || '–'} |\n`; }
  md += `\n### Context 24–27 Dec (ensemble family medians: max °C, rain mm)\n\n| Model | ${DAYS.map(d => d.slice(5)).join(' | ')} | 4-day rain median / p90 / ≥50 mm |\n| --- | ${DAYS.map(() => '---').join(' | ')} | --- |\n`;
  for (const [id, x] of Object.entries(ens)) { const p = x.places[pl]; if (!p) continue;
    md += `| ${id} | ${DAYS.map(d => `${f1(p.days[d].tmax[1])}, ${f1(p.days[d].rain_calendar.median_mm)}`).join(' | ')} | ${f1(p.multi_day.median_mm)} / ${f1(p.multi_day.p90_mm)} / ${f1(p.multi_day.raw_exceedance_percent?.ge_50mm)} % |\n`; }
  md += '\n';
}
md += `## Pressure pattern and tropical signals\n\n| Point | Deterministic MSL minimum, 23–27 Dec (hPa) | Spread | Kind |\n| --- | --- | --- | --- |\n`;
for (const [pt, p] of Object.entries(scen.pressure)) md += `| ${pt} | ${p.values.map(v => `${v.source} ${f1(v.hpa)}`).join('; ')} | ${p.spread_hpa} | ${p.kind} |\n`;
const deepest = Object.entries(scen.pressure).flatMap(([pt, p]) => p.values.map(v => ({ pt, ...v }))).sort((a, b) => a.hpa - b.hpa)[0];
md += `\nDeepest offshore value: ${deepest.source} ${f1(deepest.hpa)} hPa at ${deepest.pt}. No model shows a low below 1000 hPa at these points${scen.alternatives.some(a => /tropical/.test(a.type)) ? ' — except as listed in the alternatives' : ''}. Ensemble members below 1000 hPa at the two places: ${Object.entries(ens).map(([id, x]) => `${id} ${Object.values(x.places).map(p => p.days[TARGET].members_msl_below_1000).reduce((a, b) => a + b, 0)}`).join(', ')}.\n\n`;
md += `## Disagreement\n\nRain place-days: ${scen.kind.scenario} scenario differences, ${scen.kind.numerical} numerical, ${scen.kind.agree} agreeing (deterministic models). Rain peaks differ by ${[...new Set(scen.displacement.map(d => d.type))].join(', ') || 'nothing'}.\n\n${scen.displacement.slice(0, 6).map(d => `- ${d.a} vs ${d.b} (${d.type})`).join('\n')}\n\n`;
if (PREV) {
  md += `## Changes since ${PREV.version}\n\n| Place | Model | Cycles | Rain (median class) | ≥ 5 mm | Max °C (median) | Comparable window |\n| --- | --- | --- | --- | --- | --- | --- |\n`;
  for (const c of changes.filter(c => !c.deterministic)) md += `| ${PLACES[c.place]} | ${c.source} | ${c.from_init} → ${c.to_init} | ${c.rain_median_class} | ${c.ge5mm_percent} % | ${c.tmax_median} | ${c.comparable_window ? 'yes' : 'no (window shifted)'} |\n`;
  md += `\nDeterministic: ${changes.filter(c => c.deterministic).map(c => `${PLACES[c.place]} ${c.source} rain ${c.rain_class}, max ${c.tmax}`).join('; ')}.\n\n`;
}
md += `## Confidence by dimension (qualitative)\n\n| Dimension | Level | Why |\n| --- | --- | --- |\n${confidence.filter(c => ['synoptic pattern', 'temperature', 'rainfall distribution', 'initiation', 'storm timing', 'storm location', 'severity', 'tropical development', 'established scientific performance'].includes(c.dimension)).map(c => `| ${c.dimension} | ${c.level} | ${c.reason} |`).join('\n')}\n\nIndependent model families: ${fams.independent_count} (AI models counted with their parent analyses). Lead band: ${leadBand(leadH).band} — ${leadBand(leadH).emphasis}.\n\n`;
md += `## Data-quality warnings\n\n${warnings.map(w => `- ${w}`).join('\n')}\n\n## Missing resources\n\n${doc.missing_resources.map(w => `- ${w}`).join('\n')}\n\n## Independence\n\n${doc.independence}\n`;

mkdirSync(OUT, { recursive: true });
const jsonText = JSON.stringify(doc, null, 1), sha = x => createHash('sha256').update(x).digest('hex');
writeFileSync(`${OUT}/investigation-${tag}.json`, jsonText); writeFileSync(`${OUT}/investigation-${tag}.md`, md);
const frozenP = `${OUT}/FROZEN.json`, frozen = existsSync(frozenP) ? JSON.parse(readFileSync(frozenP, 'utf8')) : { rule: 'Each version is frozen (hash + time) before any BOM forecast or warning wording is retrieved. Frozen versions are never edited; corrections are new versions.', versions: [] };
if (frozen.versions.some(v => v.version === tag)) throw new Error(`version ${tag} is already frozen`);
frozen.versions.push({ version: tag, frozen_utc: new Date().toISOString().slice(0, 19) + 'Z', json_sha256: sha(jsonText), md_sha256: sha(md), model_cycles: inits, bom_retrieved_before_freeze: false });
writeFileSync(frozenP, JSON.stringify(frozen, null, 1));
console.log(md);
