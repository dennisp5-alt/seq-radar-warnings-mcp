#!/usr/bin/env python3
"""DWIE Phase 1 archive extension: the exact download manifest (owner-approved 14 Dec 2026: package A+B+C within an
absolute additional 20 GB, plus recovery of the missing 14 Nov runs where affordable).

Writes docs/dwie/archive/manifest.json: every model run, issuance, valid time and forecast step to be fetched, with
the archive file each lands in. preserve.py (SYN_MANIFEST) fetches exactly these steps and nothing else.
No network access here: planning only.

Parts
  A  night steps (01:00 and 04:00 AEST on D+1) for the 26 archived days, ECMWF, all three issuances.
     Stored as separate supplement files (prefix valn_) so the 127 archived runs are never rewritten.
  B  forward days 11-24 Dec, ECMWF, all three issuances, with night steps (prefix val_).
  C  forward days 11-24 Dec, GFS 7 am issuance with night steps, only on days selected BY FORECAST before the
     outcome is known: ECMWF 7 am run (12 UTC D-1) MUCAPE maximum over the Downs box at 10-22 AEST >= 1000 J/kg.
     Candidates are listed here; the selection is recorded in selection-C.json before any C download.
  R  recovery of the runs that were never archived for 15 Nov: 12 and 18 UTC 14 Nov (7 am and noon issuances),
     ECMWF first (cheap), GFS only if the remaining allowance allows after C.
"""
import datetime as dt, json, os, sys
sys.path.insert(0, os.path.dirname(__file__))

MB_PER_STEP = {'ecmwf': 29.6e6, 'gfs': 72.6e6}      # measured in the Phase 1 validation batches (14-level GFS)
BUDGET = 20e9
ISSUANCES = (('previous_day', -6, -24), ('morning', 7, -12), ('afternoon_update', 12, -6))   # as preserve.py


def plan(days, night=True):
    runs = {}
    for d in days:
        D = dt.datetime.strptime(d, '%Y-%m-%d').replace(tzinfo=dt.timezone.utc)
        midnight = D - dt.timedelta(hours=10)
        valids = [D - dt.timedelta(hours=9) + dt.timedelta(hours=3 * k) for k in range(10 if night else 8)]
        for label, issue_h, run_h in ISSUANCES:
            init, issued = D + dt.timedelta(hours=run_h), midnight + dt.timedelta(hours=issue_h)
            for v in valids:
                lead = int((v - init).total_seconds() // 3600)
                if lead >= 0 and v > issued:
                    runs.setdefault(init, {}).setdefault(lead, set()).add(f'{d}|{label}')
    return runs


def days(a, b):
    s, e = dt.date.fromisoformat(a), dt.date.fromisoformat(b)
    return [(s + dt.timedelta(n)).isoformat() for n in range((e - s).days + 1)]


def aest(t):
    return (t + dt.timedelta(hours=10)).strftime('%Y-%m-%d %H:%M')


def entries(part, model, runs, issuances, prefix, keep=lambda r, lead: True):
    out = []
    for init in sorted(runs):
        steps = {lead: lbl for lead, lbl in runs[init].items() if any(x.split('|')[1] in issuances for x in lbl) and keep(init, lead)}
        if not steps:
            continue
        out.append(dict(part=part, model=model, init_utc=init.strftime('%Y-%m-%dT%H:%MZ'), file=f'{prefix}{model}_{init:%Y%m%d%H}.nc',
                        steps=[dict(lead_h=lead, valid_utc=(init + dt.timedelta(hours=lead)).strftime('%Y-%m-%dT%H:%MZ'),
                                    valid_aest=aest(init + dt.timedelta(hours=lead)), serves=sorted(steps[lead]))
                               for lead in sorted(steps)]))
    return out


def main():
    archived = days('2026-11-15', '2026-12-10')
    forward = days('2026-12-11', '2026-12-24')
    all3 = {'previous_day', 'morning', 'afternoon_update'}
    r_runs = {dt.datetime(2026, 11, 14, 12, tzinfo=dt.timezone.utc), dt.datetime(2026, 11, 14, 18, tzinfo=dt.timezone.utc)}

    full_old, day_old = plan(archived, True), plan(archived, False)
    night_only = {i: {l: s for l, s in v.items() if l not in day_old.get(i, {})} for i, v in full_old.items()}
    A = entries('A', 'ecmwf', night_only, all3, 'valn_', keep=lambda i, l: i not in r_runs)
    B = entries('B', 'ecmwf', plan(forward), all3, 'val_')
    C = entries('C', 'gfs', plan(forward), {'morning'}, 'val_')
    R15 = {i: v for i, v in plan(['2026-11-15']).items() if i in r_runs}
    R = entries('R', 'ecmwf', R15, all3, 'val_') + entries('R', 'gfs', R15, {'morning', 'afternoon_update'}, 'val_')

    def size(es):
        return sum(len(e['steps']) * MB_PER_STEP[e['model']] for e in es)

    def summ(es):
        return dict(runs=len(es), steps=sum(len(e['steps']) for e in es), est_bytes=round(size(es)))

    c_day = {}
    for e in C:
        d = e['steps'][0]['serves'][0].split('|')[0]
        c_day[d] = dict(init_utc=e['init_utc'], steps=len(e['steps']), est_bytes=round(size([e])))
    reserved = size(A) + size(B) + size([e for e in R if e['model'] == 'ecmwf'])
    m = dict(
        created_utc=dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'),
        approval='Owner approval 14 Dec 2026 (Revised DWIE Phase 0 Report - Review and Approval, section 3)',
        budget_bytes=int(BUDGET), measured_bytes_per_step=MB_PER_STEP,
        rules=dict(
            hard_stop='The job cap is min(remaining allowance, batch cap) and the downloader stops the moment downloaded bytes pass it.',
            preservation='The 127 archived runs (val_*.nc) are never rewritten: night steps go to separate valn_ files; uploads never overwrite an existing asset.',
            c_selection='GFS 7 am run (12 UTC D-1) fetched for day D only if the ECMWF 7 am run (12 UTC D-1) has MUCAPE max over the Downs box (27.0-28.3 S... see box) >= 1000 J/kg at any of 10, 13, 16, 19, 22 AEST on D. Decided from the forecast before the outcome is examined.',
            downs_box=dict(lat_s=-28.3, lat_n=-26.8, lon_w=151.0, lon_e=152.3),
            order='A, R(ECMWF), B as runs are published; C after its selection; R(GFS) last, only if the remaining allowance covers it with 5% kept for retries.',
            availability='Forward runs are fetched only once published; days up to 24 Dec need runs to 18 UTC 23 Dec, so the last forward batch runs by hand after 24 Dec. No schedule.'),
        summary=dict(A=summ(A), B=summ(B), C_all_candidates=summ(C), R_ecmwf=summ([e for e in R if e['model'] == 'ecmwf']),
                     R_gfs=summ([e for e in R if e['model'] == 'gfs']),
                     reserved_A_B_Recmwf_bytes=round(reserved),
                     left_for_C_and_Rgfs_bytes=round(BUDGET / 1.05 - reserved)),
        c_candidates=c_day,
        entries=A + R + B + C)
    m['rules']['c_selection'] = ('GFS 7 am run (12 UTC D-1) fetched for day D only if the ECMWF 7 am run (12 UTC D-1) has MUCAPE maximum over '
                                 'the Downs box (26.8-28.3 S, 151.0-152.3 E) >= 1000 J/kg at any of 10, 13, 16, 19 or 22 AEST on D. '
                                 'Decided from the forecast before the outcome is examined; if more days qualify than the allowance covers, '
                                 'the earliest qualifying days are taken.')
    os.makedirs('docs/dwie/archive', exist_ok=True)
    json.dump(m, open('docs/dwie/archive/manifest.json', 'w'), indent=1)
    print(json.dumps(m['summary'], indent=1))


if __name__ == '__main__':
    main()
