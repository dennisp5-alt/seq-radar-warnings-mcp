// Phase 7B report audit: labelled summary statistics from a frozen investigation, shared by report15-2 and the
// overview screen. Same values as the frozen wording (same rule and quantile function as tools/dwie/target-investigate.mjs);
// only the derivation labels are new. Reads the frozen record directly (no screen imports, no fetching).
import { val } from './contracts.js';

/** The frozen quantile rule (identical to tools/dwie/target-investigate.mjs): linear interpolation, rounded to 0.1. */
export const q = (a, p) => { const v = a.filter(Number.isFinite).sort((x, y) => x - y); if (!v.length) return null; const k = (v.length - 1) * p, lo = Math.floor(k); return Math.round((v[lo] + (v[Math.ceil(k)] - v[lo]) * (k - lo)) * 10) / 10; };

export function summaryStats(inv, { place, day = inv.target }) {
  const E = Object.entries(inv.ensembles || {}).map(([id, e]) => ({ id, family: e.family, research_only: !!e.research_only, d: e.places?.[place]?.days?.[day] })).filter(x => x.d?.tmax);
  const main = E.filter(f => !f.research_only), research = E.filter(f => f.research_only);
  const p5of = (f) => val(f.d.rain_calendar?.raw_exceedance_percent?.ge_5mm);
  const fams = [...new Set(main.map(f => f.family))];
  const famSum = fams.map(fam => { const m = main.filter(f => f.family === fam);
    return { family: fam, ensembles: m.map(f => f.id), ge5_pct: q(m.map(p5of), 0.5), tmax_median_c: q(m.map(f => f.d.tmax[1]), 0.5) }; });
  const p5 = main.map(f => ({ id: f.id, v: p5of(f) })), p5v = p5.map(x => x.v).filter(Number.isFinite), fp = famSum.map(f => f.ge5_pct).filter(Number.isFinite);
  return { place, day, ensembles: main.map(f => f.id), research_excluded: research.map(f => f.id), families: famSum, one_ensemble_per_family: famSum.every(f => f.ensembles.length === 1),
    tmax_c: { value: q(main.map(f => f.d.tmax[1]), 0.5), central_lo: q(main.map(f => f.d.tmax[0]), 0.5), central_hi: q(main.map(f => f.d.tmax[2]), 0.5),
      derivation: 'median of the individual non-research ensembles\' median daily maxima, each ensemble weighted equally', range_derivation: 'median of the ensembles\' P10 and median of their P90 daily maxima (not a pooled member range)' },
    tmin_c: { value: q(main.map(f => f.d.tmin?.[1]), 0.5), derivation: 'median of the ensembles\' median daily minima' },
    rain_median_mm: { value: q(main.map(f => f.d.rain_calendar?.median_mm), 0.5), derivation: 'median of the ensembles\' median calendar-day totals' },
    ge5_individual: { lo: p5v.length ? Math.min(...p5v) : null, hi: p5v.length ? Math.max(...p5v) : null, values: p5 },
    ge5_family: { lo: fp.length ? Math.min(...fp) : null, hi: fp.length ? Math.max(...fp) : null, derivation: 'median of the family\'s ensemble values (equal weight per ensemble, not member-weighted)' } };
}

/** Short labelled statement for the overview (values as frozen; derivations named). */
export function labelledStatement(inv, { place, day = inv.target }) {
  const st = summaryStats(inv, { place, day }), r = (x, u = '') => x === null || x === undefined ? '–' : `${x}${u}`;
  if (st.tmax_c.value === null) return null;
  const fam = st.one_ensemble_per_family ? 'model family (one ensemble each)' : 'family summary';
  const tail = /No timing or local detail/.test(inv.synthesis?.[place]?.lead_statement ?? '') ? ' No timing or local detail at this range.' : '';
  return `Maximum ${r(st.tmax_c.value, ' °C')} (median of ${st.ensembles.length} ensemble medians; central range ${r(st.tmax_c.central_lo)}–${r(st.tmax_c.central_hi, ' °C')} = median P10 to median P90). Raw chance of 5 mm or more: ${r(st.ge5_individual.lo)}–${r(st.ge5_individual.hi, ' %')} across individual ensembles; ${r(st.ge5_family.lo)}–${r(st.ge5_family.hi, ' %')} by ${fam} (uncalibrated).${st.research_excluded.length ? ' Research-only guidance excluded.' : ''}${tail}`;
}
