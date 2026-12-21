// Read-only live feed check for the release-readiness review (GET only, no credentials, a few requests).
// Checks that forecasts, observations, radar and official warnings are live and fresh in production, and that
// the public StormDesk site renders. Usage: node tools/prodcheck/feeds.mjs <engine-url> <stormdesk-url>
const [engine = 'https://seq-radar-warnings-mcp.dennisp5.workers.dev', site = 'https://seq-weather-stormdesk.dennisp5.workers.dev'] = process.argv.slice(2);
const fails = [], ok = (c, m) => { if (!c) fails.push(m); console.log((c ? 'PASS ' : 'FAIL ') + m); }, info = (m) => console.log('INFO ' + m);
const UA = { 'user-agent': 'seq-weather production check' };
const get = async (p) => { const t = Date.now(); try { const r = await fetch(engine + p, { headers: UA }); let j = null; try { j = await r.json(); } catch {} return { status: r.status, json: j, ms: Date.now() - t }; } catch (e) { return { status: 0, error: String(e), ms: Date.now() - t }; } };
const ageMin = (iso) => iso ? Math.round((Date.now() - Date.parse(iso)) / 60000) : null;
const h = await get('/health'); ok(h.status === 200 && h.json?.status === 'online', 'engine health online'); info('engine version ' + h.json?.version);
for (const area of ['toowoomba', 'brisbane']) {
  const f = await get('/api/bom-forecast?area=' + area);
  ok(f.status === 200 && Array.isArray(f.json?.days) && f.json.days.length > 0, `BOM forecast ${area}: ${f.json?.status}, ${f.json?.days?.length ?? 0} days`);
  info(`BOM forecast ${area}: issued ${f.json?.issued_utc ?? f.json?.issue_time_utc ?? '?'}; first day ${f.json?.days?.[0]?.date_aest}`);
  const g = await get('/api/glance?area=' + area + '&v=' + Date.now());
  ok(g.status === 200 && g.json?.today && (g.json?.models || []).length >= 3, `model forecast (At a Glance) ${area}: ${g.json?.status}, models ${(g.json?.models || []).map((m) => m.label).join('/')}`);
  const o = await get('/api/outlook?area=' + area); ok(o.status === 200 && (o.json?.days || []).length > 0, `7-day outlook ${area}: ${o.json?.status}${o.json?.reason ? ' (' + o.json.reason + ')' : ''}${o.json?.last_good ? '; last good copy offered: ' + o.json.last_good.label : ''}`);
  // A saved copy is never presented as live: only under last_good, labelled, with the top-level status unavailable.
  if (o.json?.last_good) ok(o.json.status === 'unavailable' && o.json.last_good.status === 'cached_not_live' && /^Saved model outlook retrieved .* ago\)\. Not live/.test(o.json.last_good.label) && !o.json.days, `7-day outlook ${area}: saved copy labelled with its time and age, not shown as live`);
  const w = await get('/api/warnings?area=' + area);
  const wAge = ageMin(w.json?.checked_utc);
  ok(w.status === 200 && w.json?.feed_ok === true && wAge !== null && wAge <= 5, `official warnings ${area}: ${w.json?.status}, feed_ok ${w.json?.feed_ok}, checked ${wAge} min ago, sources ${(w.json?.sources_retrieved || []).length}, errors ${(w.json?.errors || []).length}`);
  info(`warnings ${area}: local active ${w.json?.local_active}, regional active ${w.json?.regional_active}, entries ${(w.json?.warnings || []).length}`);
}
for (const st of ['toowoomba', 'brisbane', 'oakey', 'kingaroy', 'warwick']) {
  const o = await get('/api/observations?station=' + st); const j = o.json || {}; const fb = j.fallback?.active === true;
  ok(o.status === 200 && j.status === 'ok' && j.observation_age_minutes <= 90 && j.reporting_station?.wmo && (!fb || /standing in for/.test(j.latest?.station_name || '')),
    `observations ${st}: ${j.status}, reported by ${j.reporting_station?.label} (${j.reporting_station?.wmo})${fb ? ' standing in: ' + (j.fallback.requested_problems || []).join('; ') : ''}, ${j.observation_age_minutes} min old, ${j.latest?.temperature_c}°C`);
}
// Mooloolah Valley's current conditions (station=sunshine, as the installed app asks): a usable reading from the
// station that actually reported, named in the response; Nambour stands in when Sunshine Coast Airport is unusable.
{ const o = await get('/api/observations?station=sunshine'); const j = o.json || {}; const fb = j.fallback?.active === true;
  ok(o.status === 200 && j.status === 'ok' && j.observation_age_minutes <= 90 && typeof j.latest?.temperature_c === 'number' && j.reporting_station?.wmo && (!fb || /standing in for Sunshine Coast Airport/.test(j.latest?.station_name || '')),
    `observations Mooloolah Valley: ${j.status}, reported by ${j.reporting_station?.label} (${j.reporting_station?.wmo})${fb ? ', standing in for Sunshine Coast Airport: ' + (j.fallback.requested_problems || []).join('; ') : ''}, ${j.observation_age_minutes} min old, ${j.latest?.temperature_c}°C`);
  // Field-level rain: the station's own rain value is never filled from elsewhere; another station's rain is offered
  // separately, attributed, and only when the station's own value is missing.
  if (j.status === 'ok' && !fb) { const rf = j.field_fallbacks?.rain_since_9am_mm, own = j.latest?.rain_since_9am_mm;
    ok(own !== null && own !== undefined ? !rf : !!rf && (rf.status === 'unavailable' || (rf.status === 'alternative_station' && rf.station !== 'sunshine' && rf.observation_age_minutes <= 90 && /^Rain since 9 am( yesterday)?: [\d.]+ mm · Measured at .+ · .+ AEST$/.test(rf.display))),
      `observations Mooloolah Valley rain: ${own !== null && own !== undefined ? own + ' mm measured at ' + j.reporting_station?.label : rf ? (rf.display || rf.status) + (rf.observation_age_minutes != null ? ' (' + rf.observation_age_minutes + ' min old)' : '') : 'missing, no fallback block'}`); }
  const raw = await get('/api/observations?fallback=0&station=sunshine');
  ok(raw.status === 200 && raw.json?.station === 'sunshine' && raw.json?.fallback === undefined, `observations sunshine raw (fallback=0): own station only, ${raw.json?.status}, ${raw.json?.observation_age_minutes} min old`); }
const r = await get('/api/radar');
ok(r.status === 200 && r.json?.status === 'ok' && r.json?.newest_frame_age_minutes <= 30, `radar: ${r.json?.status}, newest frame ${r.json?.newest_frame_age_minutes} min old, ${(r.json?.frames || []).length} frames`);
for (const area of ['toowoomba', 'mooloolah']) {
  const sv = await get('/api/severe?area=' + area);
  const simple = sv.json?.simple, dis = simple?.model_disagreement;
  ok(sv.status === 200 && typeof simple?.main_hazards === 'string' && Array.isArray(dis), `severe ${area}: ${sv.json?.status}, summary present, model_disagreement array (${Array.isArray(dis) ? dis.length : 'missing'})`);
  ok(Array.isArray(dis) && dis.every((d) => d.basis === 'model_guidance' && d.official_warning === false && Array.isArray(d.models) && d.models.length >= 1 && (d.combined_level === null || d.combined_level < 2)), `severe ${area}: every disclosure is model guidance, not an official warning, and above the combined level only`);
  if (Array.isArray(dis) && dis.length) ok(/Official warnings: /.test(simple.main_hazards) && /Model support: /.test(simple.main_hazards), `severe ${area}: disclosure states model support and the official-warning position`);
  const ow = sv.json?.official_warnings || {};
  if (Array.isArray(dis) && dis.length && ((ow.local_warnings || []).length || (ow.possible_regional_warnings || []).length)) ok(/takes precedence over this model guidance/.test(simple.main_hazards), `severe ${area}: a current BOM warning (local or district) is named as taking precedence over the model notes`);
  if (Array.isArray(dis) && dis.length) ok(!/other models do not|Outlier/.test(simple.main_hazards), `severe ${area}: one-model notes say the other models rate it lower, not that they show nothing`);
  ok(sv.json?.assessments && ['development', 'hail', 'wind', 'rain'].every((h) => h in sv.json.assessments), `severe ${area}: combined levels present (development ${sv.json?.assessments?.development?.level}, wind ${sv.json?.assessments?.wind?.level}, rain ${sv.json?.assessments?.rain?.level})`);
  { const dev = sv.json?.assessments?.development?.level; const want = typeof dev === 'number' && dev >= 2; ok(simple?.storm_rain_caveat === want && /Storm rain: models often underestimate it/.test(simple?.main_hazards || '') === want, `severe ${area}: storm-rain caveat ${want ? 'shown' : 'not shown'} at development level ${dev}`); }
  { const ow = sv.json?.official_warnings || {}; const age = ow.checked_utc ? (Date.now() - Date.parse(ow.checked_utc)) / 60000 : null;
    ok(age !== null && age <= 3, `severe ${area}: official warnings checked ${age === null ? 'at an unknown time' : age.toFixed(1) + ' min ago'} (the cached model assessment is ${sv.json?.checked_utc ? ((Date.now() - Date.parse(sv.json.checked_utc)) / 60000).toFixed(1) + ' min' : 'of unknown'} old)`);
    if (ow.status === 'partial_feed_failure' && !(ow.local_warnings || []).length && !(ow.possible_regional_warnings || []).length) ok(!/No active BOM warning matched/.test(ow.text || ''), `severe ${area}: a partial feed failure is not reported as a completed check`); }
  info(`severe ${area} main_hazards: ${String(simple?.main_hazards || '').slice(0, 400)}`);
}
const sh = await get('/api/system-health'); info('system health: ' + JSON.stringify(sh.json?.summary ?? sh.json?.status ?? sh.status).slice(0, 300));
try {
  const s = await fetch(site + '/?area=toowoomba', { headers: UA }); const html = await s.text();
  ok(s.status === 200 && /Official BOM/.test(html), 'StormDesk home renders with the official-warning block (' + s.status + ')');
  const m = html.match(/<b>(No warning issued[^<]*|Warning feed unavailable|Warning status not current|\d* ?[Ww]arnings? for [^<]*)<\/b>/); info('StormDesk warning block: ' + (m ? m[1] : 'not found'));
  const u = html.match(/Updated ([^<]+) AEST/); info('StormDesk updated: ' + (u ? u[1] : '?'));
} catch (e) { ok(false, 'StormDesk reachable: ' + e); }
console.log(fails.length ? `\n${fails.length} check(s) failed` : '\nAll live feed checks passed'); process.exit(fails.length ? 1 : 0);
