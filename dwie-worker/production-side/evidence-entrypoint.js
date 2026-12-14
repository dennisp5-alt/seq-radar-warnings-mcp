// Production-side private evidence entrypoint (Phase 3 DESIGN, not wired into production). If approved, production's
// index.js would export this class; DWIE's Worker reaches it only through a service binding (never from the internet).
// It exposes ONLY the predefined, parameterised queries of dwie/evidence.js, so the allowlist lives on production's
// side where DWIE cannot widen it. Still software-enforced: production code holds the database binding.
import { WorkerEntrypoint } from 'cloudflare:workers';
import { evidenceReader } from '../../dwie/evidence.js';

export class DwieEvidence extends WorkerEntrypoint {
  async query(name, params, { mode, cutoffUtc } = {}) {
    if (mode === 'operations') throw new Error('operations queries are not offered to DWIE over RPC');
    const reader = evidenceReader(this.env.WEATHER_DB, { mode, cutoffUtc });
    return JSON.parse(JSON.stringify(await reader.query(name, params)));   // plain data only
  }
}
