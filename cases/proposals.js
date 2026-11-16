// Proposed rule changes, evaluated on archived cases against the current rule. Never adopted automatically:
// a change needs better scores over many archived events (see verify-core evaluateCandidate). The summary
// below is recomputed by test/accuracy.test.js from the stored case inputs and must match.
import { hazards } from '../severe-core.js';
export const CANDIDATES={
 hail_fzl_aware:{hazard:'hail',title:'Hail environment: better of lapse-rate and low-freezing-level classes',
  rationale:'Today a favourable freezing level cannot raise the hail class when a lapse rate exists. This candidate lets a low freezing level (≤ 4300 m above ground) count as Elevated hail-growth support even with modest lapse rates.',
  level:ing=>{const h=hazards(ing);if(ing.instability===null||ing.shear===null)return h.hail;
   const fz=ing.fzl_low===null?null:ing.fzl_low?2:1;
   const env=ing.lapse===null?fz:fz===null?ing.lapse:Math.max(ing.lapse,fz);
   if(env===null)return null;
   let dev=ing.lift?ing.instability:Math.min(ing.instability,1);if(ing.capped)dev=Math.max(0,dev-1);if(ing.dry)dev=Math.min(dev,1);
   return Math.min(dev,ing.shear,env);}}
};
export default {
 summary:{status:'insufficient_evidence',adopted:[],
  candidates:[{id:'hail_fzl_aware',title:CANDIDATES.hail_fzl_aware.title,
   cases_evaluated:1,baseline_hail_class:{'2026-11-16':0},candidate_hail_class:{'2026-11-16':2},observed_large_hail:{'2026-11-16':'eyewitness 40–45 mm'},
   result:'Would have turned the 16 Nov hail miss into a hit. Not adopted: one case cannot show whether it also adds false alarms on days without hail. It will be re-evaluated as archived cases accumulate.'}],
  note:'Proposals are tested on archived engine inputs; historical forecasts are never rewritten.'}
};
