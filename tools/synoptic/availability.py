#!/usr/bin/env python3
"""Archive availability and publication-time probe (status codes and Last-Modified headers only; no data).
For every 00/06/12/18 UTC run from SYN_FROM to SYN_TO, checks ECMWF open data (Google mirror, then Azure) and NOAA
GFS (AWS) for the step-0 and step-48 index files. Last-Modified on a mirror is when that copy was written, which can be
later than the producer's dissemination; it is reported as an upper bound on publication time."""
import json, os, sys, datetime as dt, urllib.request
sys.path.insert(0, os.path.dirname(__file__))
import preserve as P

def head(url):
    try:
        req = urllib.request.Request(P.signed(url), method='HEAD')
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status, r.headers.get('Last-Modified'), int(r.headers.get('Content-Length') or 0)
    except urllib.error.HTTPError as e:
        return e.code, None, 0
    except Exception as e:
        return str(e)[:40], None, 0

def lm(s):
    return dt.datetime.strptime(s, '%a, %d %b %Y %H:%M:%S GMT').replace(tzinfo=dt.timezone.utc) if s else None

a = dt.datetime.strptime(os.environ.get('SYN_FROM', '2026-11-12'), '%Y-%m-%d').replace(tzinfo=dt.timezone.utc)
b = dt.datetime.strptime(os.environ.get('SYN_TO', '2026-12-11'), '%Y-%m-%d').replace(tzinfo=dt.timezone.utc)
out = []
r = a
while r <= b + dt.timedelta(hours=18):
    row = dict(run=f'{r:%Y-%m-%dT%HZ}')
    for step in (0, 48):
        for i, base in enumerate(P.ECMWF_MIRRORS[:2]):
            st, l, n = head(P.ecmwf_url(r, step, base).replace('.grib2', '.index'))
            if st == 200 or i == 1:
                t = lm(l)
                row[f'ecmwf_{step}'] = dict(status=st, mirror=['google', 'azure'][i], last_modified=l,
                                            delay_h=round((t - r).total_seconds() / 3600, 2) if t else None)
                break
        st, l, n = head(P.gfs_url(r, step) + '.idx')
        t = lm(l)
        row[f'gfs_{step}'] = dict(status=st, last_modified=l, delay_h=round((t - r).total_seconds() / 3600, 2) if t else None)
    out.append(row)
    r += dt.timedelta(hours=6)
os.makedirs('data/synoptic', exist_ok=True)
json.dump(out, open('data/synoptic/availability.json', 'w'), indent=1)
ok = lambda k: sum(1 for x in out if x.get(k, {}).get('status') == 200)
print(len(out), 'runs;', {k: ok(k) for k in ('ecmwf_0', 'ecmwf_48', 'gfs_0', 'gfs_48')})
