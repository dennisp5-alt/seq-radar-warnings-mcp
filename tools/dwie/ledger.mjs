// Aggregate experimental API ledger, one file per AEST day, shared by every environment (committed by each run).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dayAest, emptyLedger } from '../../dwie/budget.js';
const DIR = new URL('../../docs/dwie/budget/', import.meta.url).pathname;
export const ledgerPath = (day) => `${DIR}${day}.json`;
export function loadLedger(now = Date.now()) {
  const day = dayAest(now), p = ledgerPath(day);
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : emptyLedger(day);
}
export function saveLedger(ledger) { mkdirSync(DIR, { recursive: true }); writeFileSync(ledgerPath(ledger.day_aest), JSON.stringify(ledger, null, 1)); }
