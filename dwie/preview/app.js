// Phase 6 experimental preview. Renders stored dwie-contracts-1 responses from data/bundle.json (built by
// tools/dwie/build-preview.mjs). It draws and formats only: every number comes from the stored contracts, missing
// values show as "–", and nothing here can start a model retrieval. SYNTHETIC fixtures are labelled where shown.
const $ = (s) => document.querySelector(s);
const esc = (x) => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (x, dp = 1, unit = '') => (typeof x === 'number' && Number.isFinite(x) ? `${Math.round(x * 10 ** dp) / 10 ** dp}${unit ? ` ${unit}` : ''}` : '–');
const list = (a, empty = 'None listed') => a?.length ? `<ul>${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : `<p class="missing">${esc(empty)}</p>`;
const table = (head, rows) => `<div class="tablewrap"><table><thead><tr>${head.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td${typeof c === 'object' && c?.num ? ' class="num"' : ''}>${typeof c === 'object' && c !== null ? c.html : esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const N = (x, dp = 1, unit = '') => ({ num: true, html: esc(num(x, dp, unit)) });
const banner = (env) => env?.synthetic ? `<div class="banner synthetic">SYNTHETIC DATA — development fixture, not a real forecast or observation.</div>` : `<div class="banner">${esc(env?.label ?? 'EXPERIMENTAL')}</div>`;

const SCREENS = [['investigate', 'Investigate'], ['atmosphere', 'Atmosphere'], ['soundings', 'Soundings'], ['models', 'Models'], ['ensembles', 'Ensembles'], ['evolution', 'Evolution'],
  ['observations', 'Observations'], ['maps', 'Map layers'], ['tropical', 'Tropical'], ['claims', 'External forecasts'], ['official', 'Independent vs BOM'], ['confidence', 'Confidence'],
  ['sources', 'Sources & usage'], ['report', 'Full report'], ['accuracy', 'Accuracy']];
let B, state = { place: 'mooloolah_valley', version: 'v4', screen: 'investigate' };

async function boot() {
  try { B = await (await fetch('data/bundle.json')).json(); }
  catch { $('#main').innerHTML = '<p class="missing">Stored results could not be read (data/bundle.json missing). Run node tools/dwie/build-preview.mjs.</p>'; return; }
  const h = new URLSearchParams(location.hash.slice(1)); for (const k of ['place', 'version', 'screen']) if (h.get(k)) state[k] = h.get(k);
  $('#place').innerHTML = Object.keys(B.places).map(p => `<option value="${p}">${esc(B.places[p].overview.v4.data.location.name)}</option>`).join('');
  $('#version').innerHTML = Object.keys(B.places[state.place].overview).map(v => `<option>${v}</option>`).join('');
  $('#place').value = state.place; $('#version').value = state.version;
  $('#place').onchange = (e) => go({ place: e.target.value }); $('#version').onchange = (e) => go({ version: e.target.value });
  $('#nav').innerHTML = SCREENS.map(([id, t]) => `<button data-s="${id}">${t}</button>`).join('');
  $('#nav').onclick = (e) => { const s = e.target.closest('button')?.dataset.s; if (s) go({ screen: s }); };
  render();
}
function go(p) { Object.assign(state, p); location.hash = new URLSearchParams(state).toString(); render(); $('#main').focus({ preventScroll: true }); }
const P = () => B.places[state.place], OV = () => P().overview[state.version];
const V = (k) => P()[k][state.version] ?? P()[k];   // per-version stored responses (diagnostics, claims, report)

function render() {
  const ov = OV().data, off = ov.official_warnings;
  $('#official').innerHTML = `<h2>Official warnings — ${esc(off.source)}</h2><p><strong>${esc(off.status)}.</strong> ${esc(off.note)}</p>`;
  $('#target').textContent = `${ov.target.name ?? 'Investigation'} · focus ${ov.target.focus_day}`;
  for (const b of document.querySelectorAll('#nav button')) { if (b.dataset.s === state.screen) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
  $('#main').innerHTML = (VIEWS[state.screen] ?? VIEWS.investigate)();
  for (const b of document.querySelectorAll('[data-go]')) b.onclick = () => go({ screen: b.dataset.go });
  for (const b of document.querySelectorAll('[data-copy]')) b.onclick = () => copy(b.dataset.copy);
}
function copy(kind) {
  const ov = OV().data, rep = V('report').data;
  const text = kind === 'summary' ? ['EXPERIMENTAL — independent investigation, not an official forecast. Official BOM warnings are authoritative.', `${ov.location.name}, ${ov.target.focus_day} (${ov.version.selected}, issued ${ov.issue_utc}):`, ov.summary.labelled_statement ?? ov.summary.statement,
    `Confidence: ${ov.summary.confidence ?? 'not assessed'}.`, 'Probabilities are raw ensemble fractions (uncalibrated). Accuracy: awaiting Phase 7 validation.'].join('\n') : rep.text;
  navigator.clipboard?.writeText(text).then(() => toast('Copied'), () => toast('Copy blocked by the browser'));
}
function toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.append(d); setTimeout(() => d.remove(), 1600); }

// ---------------- charts (drawing only)
function lineChart(series, { yLabel, xs, height = 220, research = new Set() }) {
  const W = 640, H = height, L = 46, R = 150, T = 12, Bm = 28;
  const vals = series.flatMap(s => s.points.map(p => p.value)).filter(v => typeof v === 'number');
  if (!vals.length) return '<p class="missing">No values to plot.</p>';
  const lo = Math.floor(Math.min(...vals) / 5) * 5, hi = Math.ceil(Math.max(...vals) / 5) * 5 || 5;
  const x = (i) => L + (W - L - R) * (xs.length > 1 ? i / (xs.length - 1) : 0.5), y = (v) => T + (H - T - Bm) * (1 - (v - lo) / (hi - lo || 1));
  const cols = ['#5ce0e9', '#4ee3b6', '#ffc36a', '#b9a7ff', '#7eafff', '#ff9ec7'];
  let g = `<line class="axis" x1="${L}" y1="${H - Bm}" x2="${W - R}" y2="${H - Bm}"/>`;
  for (let k = 0; k <= 4; k++) { const v = lo + (hi - lo) * k / 4; g += `<line class="axis" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke-dasharray="2 4"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${Math.round(v)}</text>`; }
  xs.forEach((t, i) => { g += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${esc(t)}</text>`; });
  series.forEach((s, k) => {
    const pts = s.points.map((p, i) => p.value === null ? null : [x(i), y(p.value)]);
    let d = '', pen = false; pts.forEach(p => { if (!p) { pen = false; return; } d += `${pen ? 'L' : 'M'}${p[0]},${p[1]}`; pen = true; });
    const c = cols[k % cols.length], dash = research.has(s.source) ? ' stroke-dasharray="5 4"' : '';
    g += `<path d="${d}" fill="none" stroke="${c}" stroke-width="2"${dash}/>` + pts.filter(Boolean).map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="${c}"/>`).join('');
    const last = [...pts].reverse().find(Boolean); if (last) g += `<text x="${W - R + 8}" y="${last[1] + 4}" style="fill:${c}">${esc(s.source)}${research.has(s.source) ? ' (research)' : ''}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(yLabel)}" width="100%">${g}<text x="${L}" y="${T}" >${esc(yLabel)}</text></svg>`;
}
function skewT(prof) {
  const W = 360, H = 380, L = 40, Bm = 26, T = 10, pTop = 200, pBot = 1050, skew = 0.85;
  const y = (p) => T + (H - T - Bm) * (Math.log(p / pTop) / Math.log(pBot / pTop)), x = (t, p) => L + 10 + (t + 40) * 3 + (H - Bm - y(p)) * skew;
  let g = '', lab = '';
  for (const p of [1000, 850, 700, 500, 300, 200]) { g += `<line class="axis" x1="${L}" x2="${W}" y1="${y(p)}" y2="${y(p)}"/>`; lab += `<text x="${L - 4}" y="${y(p) + (p === 200 ? 10 : 4)}" text-anchor="end">${p}</text>`; }
  for (let t = -100; t <= 40; t += 10) g += `<line class="axis" x1="${x(t, pBot)}" y1="${y(pBot)}" x2="${x(t, pTop)}" y2="${y(pTop)}" stroke-dasharray="2 5"/>` ;
  for (let t = -40; t <= 40; t += 20) if (x(t, pBot) > L && x(t, pBot) < W) lab += `<text x="${x(t, pBot)}" y="${H - 8}" text-anchor="middle">${t}°</text>`;
  if (prof.surface_hpa) g += `<rect x="${L}" y="${y(prof.surface_hpa)}" width="${W - L}" height="${y(pBot) - y(prof.surface_hpa)}" fill="currentColor" opacity="0.08"/><text x="${W - 4}" y="${y(prof.surface_hpa) + 14}" text-anchor="end">below ground (masked)</text>`;
  const line = (k, c) => { const pts = prof.levels.filter(l => l[k] !== null).map(l => `${x(l[k], l.p)},${y(l.p)}`); return pts.length ? `<polyline points="${pts.join(' ')}" fill="none" stroke="${c}" stroke-width="2"/>` : ''; };
  g += line('t', '#ff9e7a') + line('td', '#4ee3b6');
  g = `<clipPath id="sk"><rect x="${L}" y="0" width="${W - L}" height="${H - Bm + 1}"/></clipPath><g clip-path="url(#sk)">${g}</g>`;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Skew-T log-P diagram" width="100%" style="max-width:420px">${g}${lab}</svg><div class="legend"><span>pressure in hPa (log scale), isotherms skewed</span><span><i style="color:#ff9e7a"></i>temperature</span><span><i style="color:#4ee3b6"></i>dew point</span></div>`;
}
function hodograph(pts) {
  if (!pts.length) return '<p class="missing">No wind profile.</p>';
  const S = 200, c = S / 2, m = Math.max(20, ...pts.map(p => Math.hypot(p.u, p.v))), k = (c - 14) / m;
  let g = `<circle class="axis" cx="${c}" cy="${c}" r="${c - 14}" fill="none"/><line class="axis" x1="0" x2="${S}" y1="${c}" y2="${c}"/><line class="axis" y1="0" y2="${S}" x1="${c}" x2="${c}"/>`;
  g += `<polyline points="${pts.map(p => `${c + p.u * k},${c - p.v * k}`).join(' ')}" fill="none" stroke="#5ce0e9" stroke-width="2"/>`;
  g += pts.filter((_, i) => i % 3 === 0).map(p => `<text x="${c + p.u * k + 4}" y="${c - p.v * k}">${p.p}</text>`).join('');
  return `<svg viewBox="0 0 ${S} ${S}" role="img" aria-label="Hodograph (km/h)" width="100%" style="max-width:240px">${g}<text x="4" y="12">${Math.round(m)} km/h ring</text></svg>`;
}

// ---------------- views
const VIEWS = {
  investigate() {
    const ov = OV(), d = ov.data;
    return `${banner(ov)}<p class="screen-title">${esc(d.location.name)} · ${esc(d.target.focus_day)} · version ${esc(d.version.selected)} (issued ${esc(d.issue_utc)})</p>
      <p class="conclusion">${esc(d.summary.labelled_statement ?? d.summary.statement)}</p>${d.summary.labelled_statement ? `<p class="note">Frozen wording: ${esc(d.summary.statement)}</p>` : ''}
      <p class="meta">Lead ${num(d.summary.lead_days, 1)} days (${esc(d.summary.lead_band ?? '–')}) · confidence ${esc(d.summary.confidence ?? 'not assessed')} · ${d.freshness.mixed_cycles ? 'models from different cycles' : 'all models from one cycle'} · status: ${esc(d.status.text)}</p>
      <div class="ledger"><div class="for"><h3>Supporting evidence</h3>${list(d.supporting)}</div><div class="against"><h3>Limiting evidence</h3>${list(d.limiting)}</div></div>
      <div class="block"><h2>Alternative scenarios</h2>${list(d.alternatives)}</div>
      <div class="block"><h2>Important model disagreements</h2>${list(d.disagreements.deterministic, 'No deterministic model outside the ensemble range')}
        ${d.disagreements.scenario_kinds ? `<p class="note">Deterministic rain place-days: ${d.disagreements.scenario_kinds.scenario} scenario-level, ${d.disagreements.scenario_kinds.numerical} numerical, ${d.disagreements.scenario_kinds.agree} agreeing.</p>` : ''}</div>
      <div class="block"><h2>Confidence by dimension</h2>${table(['Dimension', 'Level', 'Why'], d.confidence.map(c => [c.dimension, c.level ?? 'not assessed', c.reason ?? '']))}<p class="note">Never combined into one percentage.</p></div>
      <div class="block"><h2>Regional monitoring areas</h2>${table(['Point', 'Lat', 'Lon', 'Spread', 'Classification'], d.monitoring_areas.map(m => [m.id, N(m.lat, 1), N(m.lon, 1), N(m.spread_hpa, 1, 'hPa'), m.classification]))}</div>
      <div class="block"><h2>Model initialisation times and freshness</h2>${table(['Model', 'Initialised', 'Age at preview time'], d.freshness.cycle_ages_h.map(c => [c.id, c.init_utc, N(c.age_h, 0, 'h')]))}</div>
      <div class="actions">${d.actions.map(a => a.id.startsWith('copy') ? `<button data-copy="${a.id === 'copy_summary' ? 'summary' : 'full'}">${esc(a.label)}</button>` : `<button data-go="${{ full: 'report', atmosphere: 'atmosphere', evolution: 'evolution', models: 'models', observations: 'observations', claims: 'claims' }[a.id]}">${esc(a.label)}</button>`).join('')}</div>`;
  },
  atmosphere() {
    const dg = V('diagnostics'), d = dg.data, s = d.synoptic;
    const na = (o) => o?.status === 'not available' ? `<span class="missing">${esc(o.reason)}</span>` : '';
    return `${banner(dg)}<h1 class="screen-title">Atmospheric analysis — ${esc(s.place)} · ${esc(s.day)}</h1>
      <div class="block"><h2>Mean sea-level pressure (point samples)</h2>${table(['Model', 'Initialised', 'At place', 'Coral Sea N', 'Coral Sea C', 'Tasman N'], s.mean_sea_level_pressure.map(m => [m.model, m.init_utc ?? '–', N(m.place_min, 1, 'hPa'), N(m.offshore_min.coral_sea_north, 1), N(m.offshore_min.coral_sea_central, 1), N(m.offshore_min.tasman_north, 1)]))}<p class="note">${esc(s.mean_sea_level_pressure[0]?.method ?? '')}. ${esc(s.rule)}</p></div>
      <div class="block"><h2>Synoptic features</h2>${table(['Feature', 'Status'], [['Pressure gradients', { html: na(s.pressure_gradients) }], ['Surface troughs', { html: na(s.surface_troughs) }], ['Fronts', { html: na(s.fronts) }], ['Southerly changes', { html: na(s.southerly_changes) }], ['850 hPa circulation', { html: na(s.circulation_850) }], ['500 hPa pattern', { html: na(s.geopotential_500) }], ['Upper troughs and jet', { html: na(s.jet) }], ['Ascent / subsidence', { html: na(s.ascent_subsidence) }], ['Moisture transport and low-level jets', { html: na(s.moisture_transport) }]])}</div>
      <div class="block"><h2>Regional triggers</h2><p class="note">${esc(d.triggers.resolution_note)}</p>${table(['Ingredient', 'Value', 'Stance', 'Basis'], d.triggers.ingredients.map(i => [i.ingredient, N(i.value, 0, i.unit), i.stance, i.basis]))}</div>
      <div class="block"><h2>Severe-weather environment</h2><p class="note">${esc(d.severe.rule)}</p>${table(['Hazard', 'Environmental support', 'Occurrence', 'Evidence'], d.severe.hazards.map(h => [h.hazard, h.environmental_support, h.occurrence, h.evidence]))}</div>`;
  },
  soundings() {
    const env = B.soundings, p = env.data.profiles[0];
    if (!p) return '<p class="missing">No stored profiles.</p>';
    const dg = p.diagnostics || {};
    return `${banner(env)}<h1 class="screen-title">Soundings — ${esc(p.label)}</h1>
      <div class="grid2"><div>${skewT(p)}</div><div>${hodograph(p.hodograph)}<p class="note">Masked below-ground levels: ${p.masked_below_ground_hpa.join(', ') || 'none'} hPa.</p></div></div>
      <div class="block"><h2>Parcel diagnostics (validated module ${esc(dg.method ?? '–')})</h2>${table(['Quantity', 'Value'], [['Mixed-layer CAPE (100 hPa)', N(dg.mlcape_jkg, 0, 'J/kg')], ['Surface-based CAPE', N(dg.sbcape_jkg, 0, 'J/kg')], ['SB CAPE envelope (Td ±1 °C)', dg.sbcape_envelope_jkg ? `${dg.sbcape_envelope_jkg[0]}–${dg.sbcape_envelope_jkg[1]} J/kg` : '–'], ['Most-unstable CAPE', N(dg.mucape_jkg, 0, 'J/kg')], ['CIN', N(dg.cin_jkg, 0, 'J/kg')], ['LCL', N(dg.lcl_hpa, 0, 'hPa')], ['LFC', N(dg.lfc_hpa, 0, 'hPa')], ['Equilibrium level', dg.el_hpa ?? (dg.el_note ? { html: `<span class="missing">${esc(dg.el_note)}</span>` } : '–')], ['Lapse rate 700–500', N(dg.lapse_rates_c_per_km?.['700-500'], 1, '°C/km')], ['Boundary-layer depth (diagnosed)', N(dg.boundary_layer?.diagnosed?.depth_m, 0, 'm')], ['Boundary-layer depth (model)', { html: `<span class="missing">${esc(dg.boundary_layer?.model?.reason ?? '–')}</span>` }], ['Moisture depth', dg.moisture_depth?.top_hpa ?? { html: `<span class="missing">${esc(dg.moisture_depth?.note ?? '–')}</span>` }], ['Entraining CAPE', N(dg.entraining_cape_jkg, 0, 'J/kg')], ['Elevated instability', dg.elevated_instability ?? '–']])}
      <p class="note">Profile kinds are always labelled: original model soundings, observed radiosondes, observation-adjusted model profiles, reanalysis and synthetic fixtures are never mixed.</p></div>`;
  },
  models() {
    const d = V('diagnostics').data.models;
    return `${banner(V('diagnostics'))}<h1 class="screen-title">Model comparison</h1>
      <div class="block"><h2>Conventional models</h2>${table(['Model', 'Status', 'Horizon', 'In this investigation', 'Max °C', 'Rain mm', 'Missing'], d.conventional.map(m => [m.name, m.registry_status, N(m.horizon_days, 1, 'd'), m.in_this_investigation ? `yes (${m.init_utc})` : 'no', N(m.values?.tmax_c), N(m.values?.rain_mm), m.missing_variables.join(', ') || (m.note ?? '–')]))}</div>
      <div class="block"><h2>AI models</h2>${table(['Model', 'Status', 'Parent analysis', 'In this investigation', 'Independence'], d.ai.map(m => [m.name, m.registry_status, m.parent_analysis, m.in_this_investigation ? `yes (${m.init_utc})` : 'no', m.independence]))}
      <p class="note">${esc(d.rule)} Independent families here: ${d.independence.independent_count}.</p></div>`;
  },
  ensembles() {
    const d = V('diagnostics').data.ensembles;
    return `${banner(V('diagnostics'))}<h1 class="screen-title">Ensembles — ${esc(d.place)} · ${esc(d.day)}</h1><p class="note">Probabilities are ${esc(d.probability_label)}.</p>
      ${table(['Model', 'Cycle', 'Lead', 'Members', 'Max °C p10 / median / p90', 'Rain median / p90', 'P(≥5 mm) raw', 'P(≥25 mm) raw', 'Window (AEST)'], d.families.map(f => [`${f.id}${f.research_only ? ' (research)' : ''}`, f.init_utc, N(f.lead_h, 0, 'h'), `${num(f.members_returned, 0)} / ${num(f.members_expected, 0)}`, `${num(f.tmax_c?.p10)} / ${num(f.tmax_c?.median)} / ${num(f.tmax_c?.p90)}`, `${num(f.rain_mm?.median)} / ${num(f.rain_mm?.p90)}`, N(f.exceedance?.ge_5mm?.percent, 1, '%'), N(f.exceedance?.ge_25mm?.percent, 1, '%'), f.accumulation_window ? `${f.accumulation_window.start_aest} → ${f.accumulation_window.end_aest}` : '–']))}`;
  },
  evolution() {
    const ev = P().evolution, d = ev.data, xs = d.versions.map(v => v.version), research = new Set(['google_weathernext2_ensemble']);
    const s5 = d.series.find(s => s.variable === 'rain_ge5_pct'), st = d.series.find(s => s.variable === 'tmax_median_c');
    return `${banner(ev)}<h1 class="screen-title">Forecast evolution — ${esc(d.target.name)} · ${esc(d.place)}</h1>
      <div class="grid2"><div class="block"><h2>Raw chance of 5 mm or more</h2>${lineChart(s5.lines, { yLabel: '% of members (raw, uncalibrated)', xs, research })}</div>
      <div class="block"><h2>Ensemble median maximum temperature</h2>${lineChart(st.lines, { yLabel: '°C', xs, research })}</div></div>
      <p class="note">Gaps mean the model was not in that version. ${esc(d.method)}.</p>
      ${d.changes.map(c => `<div class="block"><h2>${esc(c.from)} → ${esc(c.to)}</h2>${list(c.explained.lines, 'No material change')}
        ${c.newly_available.length ? `<p class="note">Newly available (not a forecast change): ${esc(c.newly_available.join(', '))}</p>` : ''}
        ${c.dropped_scenarios.map(x => `<div class="ev experimental"><strong>No longer supported:</strong> ${esc(x.alternative)} — ${esc(x.why)}</div>`).join('')}
        ${c.explained.not_forecast_changes?.length ? `<p class="note">Not forecast changes: ${esc(c.explained.not_forecast_changes.join('; '))}</p>` : ''}</div>`).join('')}
      <p class="note">${esc(d.persistence.caution)}</p>`;
  },
  observations() {
    const o = B.observations, d = o.data, demo = B.intake_demo;
    return `${banner(o)}<h1 class="screen-title">Observations</h1>
      ${d.stations.map(s => `<div class="block ev observed"><h2>${esc(s.name)}${s.synthetic ? ' — SYNTHETIC' : ''}</h2><p class="meta">${esc(s.source)} · elevation ${num(s.elevation_m, 0, 'm')} · observed ${esc(s.observed_utc)}${s.stale ? ' · stale' : ''}</p>
        ${table(['Quantity', 'Latest', '3-hour trend'], [['Temperature', N(s.latest.temperature_c, 1, '°C'), N(s.trends.temperature_3h, 1, '°C')], ['Dew point' + (s.latest.dew_point_derived ? ' (derived from T and RH)' : ''), N(s.latest.dew_point_c, 1, '°C'), N(s.trends.dew_point_3h, 1, '°C')], ['Relative humidity', N(s.latest.relative_humidity_pct, 0, '%'), '–'], ['Pressure', s.latest.pressure ? `${num(s.latest.pressure.value_hpa, 1, 'hPa')} (${s.latest.pressure.reference})` : '–', N(s.trends.pressure_3h, 1, 'hPa')], ['Wind / gust', `${num(s.latest.wind_kmh, 0)} / ${num(s.latest.gust_kmh, 0)} km/h`, '–']])}
        ${s.quality_flags.map(f => `<p class="note">Quality flag (${esc(f.variable)}): ${esc(f.flag)}</p>`).join('')}</div>`).join('')}
      <div class="block"><h2>Screenshot intake — ${esc(demo.label)}</h2><div class="banner synthetic">SYNTHETIC DATA — development fixture, not a real observation.</div>
        ${table(['Time', 'Temperature', 'RH', 'Station pressure', 'Derived dew point', 'Reduced to MSL'], demo.after.current_values.map((r, i) => [r.time, `${num(r.temperature_c, 1, '°C')}${demo.after.corrections.some(c => c.time === r.time) ? ` (original ${num(demo.after.original_extraction[i].temperature_c, 1)})` : ''}`, N(r.relative_humidity_percent, 0, '%'), N(r.pressure_hpa, 1, 'hPa'), N(demo.after.derived[i].dew_point_c, 1, '°C'), N(demo.after.derived[i].pressure_msl.msl_hpa, 1, 'hPa')]))}
        <p><strong>Moisture check:</strong> ${esc(demo.after.moisture_check?.interpretation ?? '–')} (RH ${num(demo.after.moisture_check?.rh_change_pct, 1, '%')}, dew point ${num(demo.after.moisture_check?.dew_point_change_c, 1, '°C')}).</p>
        ${demo.after.sensor_flags.map(f => `<p class="note">Sensor flag${f.time ? ` ${esc(f.time)}` : ''} (${esc(f.variable)}): ${esc(f.flag)}</p>`).join('')}
        <p class="note">Corrections are logged; the original extraction is kept: ${esc(JSON.stringify(demo.after.corrections))}</p></div>`;
  },
  maps() {
    const m = B.maps.data, pts = m.layers.filter(l => typeof l.lat === 'number' && typeof l.lon === 'number');
    const W = 640, H = 460, box = { n: -14, s: -30, w: 148, e: 160 }, X = (lon) => 40 + (lon - box.w) / (box.e - box.w) * (W - 60), Y = (lat) => 14 + (box.n - lat) / (box.n - box.s) * (H - 44);
    const col = { observed: '#4ee3b6', modelled: '#5ce0e9', inferred: '#7eafff', experimental: '#b9a7ff', official: '#ffc36a' };
    let g = '';
    for (let lat = -14; lat >= -30; lat -= 4) g += `<line class="axis" x1="40" x2="${W - 20}" y1="${Y(lat)}" y2="${Y(lat)}" stroke-dasharray="2 4"/><text x="34" y="${Y(lat) + 4}" text-anchor="end">${-lat}°S</text>`;
    for (let lon = 148; lon <= 160; lon += 4) g += `<line class="axis" y1="14" y2="${H - 30}" x1="${X(lon)}" x2="${X(lon)}" stroke-dasharray="2 4"/><text x="${X(lon)}" y="${H - 12}" text-anchor="middle">${lon}°E</text>`;
    for (const l of pts) { const c = col[l.evidence_type] ?? '#94adbf', x = X(l.lon), y = Y(l.lat);
      g += l.evidence_type === 'observed' ? `<circle cx="${x}" cy="${y}" r="5" fill="${c}"><title>${esc(l.layer)}: ${esc(l.label)} (${esc(l.source)}, observed)</title></circle>`
        : `<circle cx="${x}" cy="${y}" r="6" fill="none" stroke="${c}" stroke-width="2" stroke-dasharray="${l.evidence_type === 'modelled' ? '0' : '3 2'}"><title>${esc(l.layer)}: ${esc(l.label)} (${esc(l.source)}, ${esc(l.evidence_type)})${l.values ? ' — ' + esc(l.values.map(v => `${v.source} ${num(v.hpa, 1)} hPa`).join('; ')) : ''}</title></circle>`;
      g += `<text x="${x + 9}" y="${y + (l.evidence_type === 'observed' ? 16 : -6)}">${esc(l.label)}</text>`; }
    return `${banner(B.maps)}<h1 class="screen-title">Map layers</h1>
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Schematic position plot of investigation layers" width="100%" style="max-width:720px">${g}</svg>
      <p class="note">Schematic position plot (no basemap or coastline is drawn): hollow circles are modelled sample points, filled circles observations (as in the legend below). Hover a symbol for its source. Global-model grids give no street-level precision.</p>
      ${table(['Layer', 'Evidence type', 'Source', 'Where', 'Status'], m.layers.map(l => [l.layer, l.evidence_type, l.source ?? '–', l.lat !== undefined && l.lat !== null ? `${num(l.lat, 2)}, ${num(l.lon, 2)}${l.label ? ` (${l.label})` : ''}` : '–', l.available === false ? l.reason : (l.precision ?? 'shown')]))}
      <div class="block"><h2>Legend rules</h2>${table(['Evidence type', 'Line', 'Marker'], Object.entries(m.legend.styles).map(([k, v]) => [k, v.line, v.marker]))}${table(['Scale', 'Units', 'Palette'], Object.entries(m.legend.scales).map(([k, v]) => [k.replace(/_/g, ' '), v.units, v.palette]))}<p class="note">${esc(m.legend.rule)}</p></div>`;
  },
  tropical() {
    const t = B.tropical.data;
    return `${banner(B.tropical)}<h1 class="screen-title">Tropical monitoring</h1><p class="note">${esc(t.caution)}</p>
      <div class="block"><h2>Status categories</h2>${table(['Category', 'Source', 'State'], t.statuses.map(s => [s.label, s.source, s.state]))}</div>
      <div class="block"><h2>Offshore scenarios (never averaged)</h2>${table(['Point', 'Kind', 'Per model (MSL minimum)', 'Note'], t.scenarios.map(s => [s.point, s.kind, s.per_model.map(m => `${m.source} ${num(m.msl_min_hpa, 1)}`).join('; '), s.note]))}</div>
      <div class="block"><h2>Regions</h2>${table(['Region', 'Kind', 'Coverage'], t.regions.map(r => [r.name, r.kind, r.coverage]))}</div>
      <div class="block"><h2>Fields and drivers</h2>${table(['Item', 'Status'], [...Object.entries(t.fields).map(([k, v]) => [k, v.reason]), ['climate drivers (MJO, ENSO, SOI, IOD)', t.climate_drivers.reason], ['historical case programme', `${t.case_programme.status}: ${t.case_programme.reason}`]])}</div>`;
  },
  claims() {
    const c = V('claims').data;
    return `${banner(V('claims'))}<h1 class="screen-title">External forecast investigation</h1><p class="note">${esc(c.rule)}</p>
      ${table(['Source', 'Class', 'Status', 'Published', 'Claim', 'Origin', 'Problems'], c.claims.map(x => [x.source, x.source_class, x.status, x.published_utc ?? 'missing', x.summary, x.origin, x.problems.join('; ') || '–']))}
      ${c.comparisons.map(r => `<div class="block ev experimental"><h2>Comparison: ${esc(r.claim_ref)} vs frozen ${esc(r.investigation)}</h2>${table(['Claim', 'Support', 'Reasons'], (r.results || []).map(x => [`${x.variable} = ${x.value}`, x.support, x.reasons.join('; ')]))}<p class="note">${esc(r.verification)} · ${esc(r.blind)} · ${esc(r.note)}</p></div>`).join('')}`;
  },
  official() {
    const b = B.bom.data;
    return `${banner(B.bom)}<h1 class="screen-title">Independent forecast versus BOM</h1>${table(['Step', 'Status'], b.sequence.map(s => [`${s.step}. ${s.name}`, s.status]))}
      <div class="block"><h2>Comparison</h2><p><strong>${esc(b.comparison.status)}</strong> — ${esc(b.comparison.reason ?? '')}</p><p class="note">${esc(b.comparison.note ?? '')} Official warnings remain visible at the top of every screen.</p></div>`;
  },
  confidence() {
    const c = V('diagnostics').data.confidence;
    return `${banner(V('diagnostics'))}<h1 class="screen-title">Confidence by dimension</h1>${table(['Dimension', 'Level', 'Why'], c.dimensions.map(d => [d.dimension, d.level ?? 'not assessed', d.reason]))}<p class="note">${esc(c.rule)}</p>
      <div class="block"><h2>What would strengthen or weaken the assessment</h2>${list(c.strengthen_or_weaken)}</div>`;
  },
  sources() {
    const s = B.sources.data, r = B.resources.data;
    return `${banner(B.sources)}<h1 class="screen-title">Sources and usage (stored snapshot; no retrieval)</h1>
      <div class="block"><h2>Model sources</h2>${table(['Model', 'Last successful cycle', 'Age', 'Stale', 'Missing variables'], s.sources.map(x => [x.id, x.last_successful_cycle_utc, N(x.cycle_age_h, 0, 'h'), x.stale ? 'yes' : 'no', x.missing_variables.join(', ') || '–']))}</div>
      <div class="block"><h2>Integrations</h2>${table(['Integration', 'Enabled'], s.integrations.map(i => [i.id, i.enabled ? 'yes' : 'no (approval required)']))}</div>
      <div class="block"><h2>Resources</h2>${table(['Item', 'Value'], [['DWIE weighted calls today', `${num(r.consumption.dwie_weighted, 1)} of ${r.limits.standard_daily_weighted}`], ['Rolling-hour peak (ledger)', `${num(r.rolling_hour_peak.reserved, 0)} reserved / ${num(r.rolling_hour_peak.actual, 0)} actual of ${r.limits.rolling_hour}`], ['Open reservations', r.reservations.open.length], ['Abandoned reservations', r.reservations.abandoned.length], ['Spending halt', r.halt ? JSON.stringify(r.halt) : 'none'], ['Archive remaining', `${num(r.archive.remaining_bytes / 1e9, 2)} GB of 20 GB`], ['Gridded allowance', `${r.limits.gridded_daily_weighted} (approval required)`], ['Shared provider IP counter', r.consumption.shared_provider_ip ? `${num(r.consumption.shared_provider_ip.weighted, 1)} — ${r.consumption.shared_provider_ip.note}` : '–']])}</div>`;
  },
  report() {
    const r = V('report');
    return `${banner(r)}<h1 class="screen-title">Full investigation report (15 parts)</h1><p class="note">${esc(r.data.spec_note)} Renderer ${esc(r.data.report_version ?? 'report15-1')}: presentation corrections only; frozen records unchanged.</p><div class="actions"><button data-copy="full">Copy full investigation</button></div><pre class="report">${esc(r.data.text)}</pre>`;
  },
  accuracy() {
    const a = B.accuracy.data;
    return `${banner(B.accuracy)}<h1 class="screen-title">Accuracy</h1><p class="conclusion">${esc(a.dwie.status)}</p><p class="note">${esc(a.dwie.note)} ${esc(a.production.note)}</p>`;
  },
};
boot();
