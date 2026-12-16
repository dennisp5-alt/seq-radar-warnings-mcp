// Phase 5: rolling-hour audit of the durable ledger. For every API reservation, the 60 minutes ending at its creation
// are summed two ways: as the ledger saw it at reservation time (earlier runs at actual if settled, this run at its
// reserved amount) and as finally spent (actual for all). Peaks of both are reported with their times.
export function rollingHourAudit(reservations, { limit = 300 } = {}) {
  const api = Object.entries(reservations).filter(([, r]) => r.kind === 'api').map(([id, r]) => ({ id, t: Date.parse(r.created_utc), ...r })).sort((a, b) => a.t - b.t);
  const rows = api.map((r) => {
    const win = api.filter(x => x.t > r.t - 3600e3 && x.t <= r.t);
    const atReservation = win.reduce((a, x) => a + (x.id === r.id ? x.amount : (x.status === 'settled' ? x.actual : x.amount)), 0);
    const actual = win.reduce((a, x) => a + (x.status === 'settled' ? x.actual : x.amount), 0);
    return { run_id: r.id, created_utc: r.created_utc, runs_in_window: win.map(x => x.id), at_reservation: Math.round(atReservation * 100) / 100, actual: Math.round(actual * 100) / 100 };
  });
  const peak = (k) => rows.reduce((m, x) => (x[k] > (m?.[k] ?? -1) ? x : m), null);
  return { rows, peak_at_reservation: peak('at_reservation'), peak_actual: peak('actual'), limit, within_limit: rows.every(x => x.at_reservation <= limit && x.actual <= limit) };
}
