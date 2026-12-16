// Phase 5F: terrain masking for low pressure levels, the gridded smoke-test plan, and the vertical-velocity policy.
// Nothing here sends a request. The smoke test is approval-gated (gridded_pilot) and uses the existing ledger limits.
import { GRID, gridUrl, VARIABLES } from './grid.js';
import { weightOfUrl } from './adapters.js';
import { requireApproval, APPROVALS } from './approvals.js';

const G = 9.80665, RD = 287.05;
/** Surface pressure from MSL pressure, elevation and 2 m temperature (hypsometric, mean-layer temperature). Falls back to the standard atmosphere. */
export function surfacePressure(elev_m, msl_hpa, t2m_c) {
  if (!Number.isFinite(elev_m)) return null;
  if (Number.isFinite(msl_hpa) && Number.isFinite(t2m_c)) { const tm = t2m_c + 273.15 + 0.0065 * elev_m / 2; return msl_hpa * Math.exp(-G * elev_m / (RD * tm)); }
  return 1013.25 * Math.pow(1 - 2.25577e-5 * elev_m, 5.25588);
}
export const MASK_RULES = Object.freeze({ below_ground_margin_hpa: 0, near_surface_hpa: 25,
  note: 'A level is below ground where surface pressure is less than the level; within 25 hPa above the surface it is flagged near-surface (boundary-layer contaminated), kept but labelled.' });

/**
 * Mask a level's fields for one step. fields: {name: 6×6}; elevation: 6×6 m; msl, t2m: 6×6 for that step (optional).
 * Returns masked copies, the per-cell status ('ok' | 'near-surface' | 'below ground' | 'unknown elevation') and counts.
 */
export function maskLevel(level, fields, elevation, { msl = null, t2m = null } = {}) {
  const status = elevation.map((row, i) => row.map((z, j) => {
    const ps = surfacePressure(z, msl?.[i]?.[j], t2m?.[i]?.[j]);
    if (ps === null) return 'unknown elevation';
    if (ps < level + MASK_RULES.below_ground_margin_hpa) return 'below ground';
    return ps - level < MASK_RULES.near_surface_hpa ? 'near-surface' : 'ok';
  }));
  const out = {};
  for (const [k, f] of Object.entries(fields)) out[k] = f.map((row, i) => row.map((x, j) => ['below ground', 'unknown elevation'].includes(status[i][j]) ? null : x));
  const counts = status.flat().reduce((o, s) => { o[s] = (o[s] || 0) + 1; return o; }, {});
  return { level, fields: out, status, counts, rule: MASK_RULES.note };
}
/** Apply to every 925 hPa variable of a parsed grid at one step; derived products (divergence, flux) then see nulls and report 'missing'. */
export function mask925(parsed, step) {
  const names = VARIABLES.map(v => v.name).filter(n => n.endsWith('_925hPa') && parsed.fields[n]);
  const f = Object.fromEntries(names.map(n => [n, parsed.fields[n][step]]));
  return maskLevel(925, f, parsed.elevation_m, { msl: parsed.fields.pressure_msl?.[step], t2m: parsed.fields.temperature_2m?.[step] });
}

// Vertical velocity: Open-Meteo serves vertical_velocity_<level>hPa in m/s, but neither the sign convention nor whether
// it is a converted omega has been confirmed from the provider's documentation (the general docs page lists no such
// variable; checked 16 Dec 2026). Until confirmed it is stored but never interpreted as ascent or descent.
export const VERTICAL_VELOCITY = Object.freeze({ status: 'stored, not interpreted', unit_served: 'm/s (unconfirmed)', sign: 'unconfirmed', checked_utc: '2026-12-16',
  to_verify: ['provider documentation or source code naming the field and sign', 'a known synoptic case where ascent is unambiguous (e.g. heavy frontal rain) checked against the sign'] });
export function interpretVerticalVelocity(x) { throw new Error(`vertical velocity is ${VERTICAL_VELOCITY.status}: sign and units unverified`); }

/** The smoke test: one model, one day, the full 36-point grid. Plan only; running it requires the gridded_pilot approval. */
export function smokeTestPlan({ model = 'ecmwf_ifs025' } = {}) {
  const url = gridUrl(model, { days: 1 }), w = Math.round(weightOfUrl(url) * 100) / 100;
  return { model, days: 1, points: GRID.lats.length * GRID.lons.length, url, weighted: w, reserve: Math.ceil(w * 1.05), approval: 'gridded_pilot', enabled: APPROVALS.gridded_pilot.enabled,
    checks: ['36 locations returned in row-major order (north → south, west → east)', 'the native step matches the audit (3 h for IFS)', 'every variable verified in the support audit is non-null; missing ones stay missing',
      'elevation returned for every cell; 925 hPa masking applied', 'vertical velocity stored, not interpreted', 'ledger reservation settled with actual weight; hourly limit 300 unchanged'],
    stop_if: ['any check fails', 'the reservation would exceed the gridded daily allowance or the hourly limit'] };
}
export function runSmokeTest() { requireApproval('gridded_pilot'); throw new Error('unreachable while the approval is off'); }
