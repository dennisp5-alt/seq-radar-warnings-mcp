// Weather Recon Australia rebrand (owner-approved 18 Dec 2026): report15-4 = report15-3 plus the product identity line
// and a branding note. Content, numbers, wording and refinements are those of report15-3 (kept unchanged in
// dwie/report15v3.js); report15-1 and report15-2 also stay unchanged. Frozen records keep their original names.
import { buildReport3 } from './report15v3.js';

export const REPORT_VERSION = 'report15-4';
export const BRAND = Object.freeze({ product: 'Weather Recon Australia', short: 'Weather Recon', abbreviation: 'WRA', tagline: 'Independent Weather Intelligence', engine: 'DWIE — Deep Weather Investigation Engine', attribution: 'Powered by DWIE', formerly: 'SEQ Weather Intelligence' });
export const BRAND_LINE = `${BRAND.product} — ${BRAND.tagline} · ${BRAND.attribution}`;

export function buildReport4(inv, opts = {}) {
  const r = buildReport3(inv, opts);
  const appendices = [...r.appendices, { id: 'D', title: 'Product identity', lines: [`${BRAND.product} (${BRAND.short}, ${BRAND.abbreviation}) was formerly known as ${BRAND.formerly}. Investigations are produced by ${BRAND.engine}.`, 'Branding only: the investigation content above is that of report15-3. Earlier frozen records and reports keep their original names.'] }];
  const lines = r.text.split('\n');
  lines.splice(1, 0, BRAND_LINE);
  const i = lines.findIndex(l => l.startsWith('Source manifest:'));
  lines.splice(i, 0, 'Appendix D. Product identity', ...appendices.at(-1).lines.map(l => `   ${l}`), '');
  const header = { ...r.header, product: BRAND.product, attribution: BRAND.attribution, methodology: { ...r.header.methodology, report: REPORT_VERSION } };
  return { ...r, version: REPORT_VERSION, header, appendices, text: lines.join('\n') };
}
