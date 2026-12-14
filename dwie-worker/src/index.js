// Isolated DWIE Worker (Phase 3). Development only: not deployed.
// - Writes only to its own database (env.DWIE_DB) through the fixed statements of dwie/store.js.
// - Reads production only through env.EVIDENCE, a private service binding to production's DwieEvidence entrypoint,
//   which offers the predefined, parameterised queries of dwie/evidence.js and nothing else.
// - Refuses to run if it is ever given a binding to production's database.
import { dwieStore } from '../../dwie/store.js';

const json = (o, status = 200) => new Response(JSON.stringify(o, null, 1), { status, headers: { 'content-type': 'application/json' } });

export function assertIsolation(env) {
  const forbidden = Object.keys(env).filter(k => /WEATHER_DB|PRODUCTION_DB|^DB$/.test(k));
  if (forbidden.length) throw new Error(`isolation breach: production database binding present (${forbidden.join(', ')})`);
  if (!env.DWIE_DB) throw new Error('DWIE_DB binding missing');
}

export default {
  async fetch(req, env) {
    try { return await handle(req, env); }
    catch (e) { return json({ error: String(e.message || e) }, 400); }   // refused queries are reported, never silent
  },
};

async function handle(req, env) {
  {
    try { assertIsolation(env); } catch (e) { return json({ error: e.message }, 500); }
    const url = new URL(req.url);
    const store = dwieStore(env.DWIE_DB);
    if (url.pathname === '/health') return json({ ok: true, bindings: Object.keys(env).sort() });
    if (url.pathname === '/investigations' && req.method === 'POST') {
      const b = await req.json();
      const id = `inv-${b.area}-${b.target_day_aest}-${Date.now()}`;
      await store.openInvestigation({ investigation_id: id, area: b.area, target_day_aest: b.target_day_aest, kind: b.kind || 'on_demand', requested_utc: new Date().toISOString(),
        data_cutoff_utc: b.cutoff_utc, registry_version: 'p3', engine_version: 'dwie-0.2', notes: 'emulator' });
      // Read observations up to the cut-off through the private, read-only evidence interface.
      const obs = await env.EVIDENCE.query('observations', { stations: b.stations, from_utc: b.from_utc, to_utc: b.cutoff_utc }, { mode: 'independent', cutoffUtc: b.cutoff_utc });
      await store.addEvidence(id, { evidence_id: 'e001', factor: 'station observations at the cut-off', stance: 'context', scenario: 'development', source_kind: 'observation',
        source_ids: b.stations, families: [], rule: 'inventory', rule_status: 'exploratory', detail: `${obs.length} archived readings` });
      return json({ investigation_id: id, observations_read: obs.length });
    }
    if (url.pathname.startsWith('/investigations/') && req.method === 'GET') {
      const id = decodeURIComponent(url.pathname.split('/')[2]);
      const inv = await env.DWIE_DB.prepare('SELECT investigation_id, area, target_day_aest, status, data_cutoff_utc FROM dwie_investigations WHERE investigation_id = ?').bind(id).first();
      const ev = await env.DWIE_DB.prepare('SELECT evidence_id, factor, stance, detail FROM dwie_evidence WHERE investigation_id = ?').bind(id).all();
      return inv ? json({ ...inv, evidence: ev.results }) : json({ error: 'not found' }, 404);
    }
    return json({ error: 'not found' }, 404);
  }
}
