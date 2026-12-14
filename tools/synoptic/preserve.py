#!/usr/bin/env python3
"""Preserve the original ECMWF IFS and NOAA GFS forecast runs for the December benchmark events.

Runs on GitHub's runners only. For every run it:
  1. reads the run's own GRIB2 index and records the full parameter inventory (the audit: nothing is assumed);
  2. downloads the selected messages by byte range (no whole files);
  3. crops each message to an outer box on the model's native grid (no interpolation, values unchanged);
  4. writes one compressed NetCDF per model run with init time, valid time, lead, source URL and retrieval time.

Original forecasts only. A run that is not found is recorded as missing; nothing is substituted for it.
Resource use (bytes, seconds, peak memory) is measured and written to resources.json.
"""
import json, os, re, sys, time, resource, datetime as dt, concurrent.futures as cf, urllib.request, urllib.error
import numpy as np

OUT = os.environ.get('SYN_OUT', 'data/synoptic')
OUTER = dict(lat_n=-10.0, lat_s=-40.0, lon_w=135.0, lon_e=165.0)   # outer box kept for the wider-domain study
MAIN = dict(lat_n=-25.0, lat_s=-32.5, lon_w=148.5, lon_e=154.0)    # approved regional domain
EVENTS = ['2026-12-07', '2026-12-09', '2026-12-10', '2026-12-11']   # AEST event days
MAX_LEAD_H = 90            # ECMWF 06/18 UTC runs stop at 90 h; same cap for every run and model
LOOKBACK_H = 72            # runs from three days before the event day
MAX_BYTES = int(float(os.environ.get('SYN_MAX_GB', '40')) * 1e9)   # hard download limit for the whole job
PREFIX = os.environ.get('SYN_PREFIX', '')      # 'val_' for the extended-validation archive
MODELS = [m for m in os.environ.get('SYN_MODELS', 'ecmwf,gfs').split(',') if m]
INVENTORY_ONLY = os.environ.get('SYN_INVENTORY_ONLY') == '1'

# Same layout on all three official ECMWF open-data mirrors; tried in order (GitHub's runners sit on Azure).
# Probe 11 Dec: Google serves every December run; Azure needs Planetary Computer's free anonymous read token;
# AWS throttles GitHub's runners (503 SlowDown) and is the last resort.
ECMWF_MIRRORS = ['https://storage.googleapis.com/ecmwf-open-data',
                 'https://ai4edataeuwest.blob.core.windows.net/ecmwf',
                 'https://ecmwf-forecasts.s3.eu-central-1.amazonaws.com']
_AZ = {}


def azure_token():
    if 'tok' not in _AZ:
        try:
            with urllib.request.urlopen('https://planetarycomputer.microsoft.com/api/sas/v1/token/ai4edataeuwest/ecmwf', timeout=30) as r:
                _AZ['tok'] = json.loads(r.read())['token']
        except Exception:
            _AZ['tok'] = ''
    return _AZ['tok']


def signed(url):
    return url + '?' + azure_token() if 'blob.core.windows.net' in url else url
ECMWF_BASE = ECMWF_MIRRORS[0]
GFS_BASE = 'https://noaa-gfs-bdp-pds.s3.amazonaws.com'

# GFS: pgrb2.0p25 holds ~700 messages per step; take only what the diagnostics need.
GFS_PL = r'(1000|975|950|925|900|850|800|750|700|650|600|550|500|450|400|350|300|250|200|150|100) mb'
GFS_KEEP = [re.compile(p) for p in [
    rf':(HGT|TMP|RH|UGRD|VGRD|VVEL|ABSV):{GFS_PL}:',
    r':(PRMSL|MSLET):mean sea level:',
    r':(PRES|HGT|CAPE|CIN|LAND|HPBL|APCP|ACPCP|PWAT|LFTX|4LFTX):surface:',
    r':(TMP|DPT|RH|SPFH):2 m above ground:', r':(UGRD|VGRD|GUST):10 m above ground:', r':GUST:surface:',
    r':(CAPE|CIN):(180-0|90-0|255-0) mb above ground:', r':HLCY:(3000-0|1000-0) m above ground:',
    r':(USTM|VSTM):6000-0 m above ground:', r':PWAT:entire atmosphere',
    r':(TMP|UGRD|VGRD|HGT|PRES):(tropopause|max wind):',
]]

# ECMWF (inventory 11 Dec: 183 messages, ~97 MB per step). Keep 1000-100 hPa and the surface fields the
# diagnostics use; drop 50/10 hPa, z (duplicates gh), wave/snow/sea-ice/radiation accumulations.
ECMWF_PL = {'gh', 't', 'q', 'r', 'u', 'v', 'w', 'vo', 'd'}
ECMWF_PL_LEVELS = {'1000', '925', '850', '700', '600', '500', '400', '300', '250', '200', '150', '100'}
ECMWF_SFC = {'msl', 'sp', '2t', '2d', '10u', '10v', '100u', '100v', '10fg', 'skt', 'mucape', 'tcwv', 'tcw', 'tp', 'cp',
             'lsm', 'tcc', 'lcc', 'mcc', 'hcc', 'mx2t3', 'mn2t3', 'ttr', 'tclw', 'tciw', 'ptype'}

# Extended-validation field set (smaller): only what the soundings, features and diagnostics use.
FIELDSET = os.environ.get('SYN_FIELDSET', 'full')
VAL_ECMWF_PL = {'gh', 't', 'q', 'u', 'v'}
VAL_ECMWF_LEVELS = {'1000', '925', '850', '700', '600', '500', '400', '300', '250', '200'}
VAL_ECMWF_W = {'850', '700', '500'}
VAL_ECMWF_SFC = {'msl', 'sp', '2t', '2d', '10u', '10v', 'mucape', 'tcwv', 'tp', 'lsm'}
VAL_GFS_PL = r'(1000|975|950|925|900|850|800|750|700|650|600|550|500|450|400|350|300|250|200) mb'
if os.environ.get('SYN_GFS_LEVELS') == '14':   # lighter option: 14 levels, still finer than ECMWF below 850 hPa
    VAL_GFS_PL = r'(1000|975|950|925|900|850|800|700|600|500|400|300|250|200) mb'
VAL_GFS_KEEP = [re.compile(p) for p in [
    rf':(HGT|TMP|RH|UGRD|VGRD):{VAL_GFS_PL}:', r':VVEL:(850|700|500) mb:',
    r':PRMSL:mean sea level:', r':(PRES|HGT|CAPE|CIN|LAND|HPBL|APCP|GUST):surface:',
    r':(TMP|DPT):2 m above ground:', r':(UGRD|VGRD):10 m above ground:',
    r':(CAPE|CIN):255-0 mb above ground:', r':(USTM|VSTM):6000-0 m above ground:', r':PWAT:entire atmosphere']]

STATS = dict(bytes=0, requests=0, retries=0, failed=0, t_fetch=0.0, t_crop=0.0)
MODEL_STATS = {}
# Typical delay from initialisation to the last needed step being public (hours). Used only to label a run that is
# absent as 'not yet published' rather than 'missing'; the measured publication time is recorded when present.
PUBLISH_DELAY_H = {'ecmwf': 9, 'gfs': 6}


def utc(s):
    return dt.datetime.strptime(s, '%Y-%m-%dT%H').replace(tzinfo=dt.timezone.utc)


def valid_times():
    """Valid times that matter for each event: 04 AEST to 22 AEST (D-1 18 UTC .. D 12 UTC), every 3 h."""
    out = {}
    for d in EVENTS:
        day = dt.datetime.strptime(d, '%Y-%m-%d').replace(tzinfo=dt.timezone.utc)
        out[d] = [day - dt.timedelta(hours=3) + dt.timedelta(hours=3 * k) for k in range(6)]   # 07-22 AEST
    return out


def plan():
    """Every 6-hourly run from LOOKBACK_H before the first valid time of each event, with its needed steps."""
    vts = valid_times()
    runs = {}
    for d, vs in vts.items():
        first = vs[0] - dt.timedelta(hours=LOOKBACK_H)
        r = first.replace(hour=(first.hour // 6) * 6)
        while r <= vs[-1]:
            for v in vs:
                lead = int((v - r).total_seconds() // 3600)
                # every 6-hourly run within 36 h of the valid time; only 00/12 UTC runs beyond that
                if 0 <= lead <= MAX_LEAD_H and (lead <= 36 or r.hour in (0, 12)):
                    runs.setdefault(r, {}).setdefault(lead, set()).add(d)
            r += dt.timedelta(hours=6)
    return dict(sorted(runs.items()))


CUR_MODEL = [None]


def published(url):
    """Publication time of an object (its Last-Modified header), or None."""
    try:
        req = urllib.request.Request(signed(url), method='HEAD')
        with urllib.request.urlopen(req, timeout=60) as r:
            lm = r.headers.get('Last-Modified')
        return dt.datetime.strptime(lm, '%a, %d %b %Y %H:%M:%S GMT').replace(tzinfo=dt.timezone.utc) if lm else None
    except Exception:
        return None


class BudgetStop(SystemExit):
    pass


class ByteBudget:
    """Phase 2 (owner requirement 14 Dec 2026): stop BEFORE the limit, not after it.

    Every request reserves its expected size before it is sent (the byte range, or a fixed ceiling for index files
    whose size is unknown). Reservations are atomic across the download threads. A request is never sent if
    used + reserved + its reservation would pass the limit. A response is read only up to its reservation: a server
    that ignores the Range header (or sends more than asked) is cut off at the reservation, the bytes actually read are
    counted, and the job stops. Retries reserve again. The ledger records bytes actually transferred, including those
    of failed and partial attempts."""
    UNKNOWN_CAP = 4_000_000      # ceiling reserved for a whole-object read (index files are ~10-60 kB)

    def __init__(self, limit):
        import threading
        self.limit, self.used, self.reserved, self.lock = int(limit), 0, 0, threading.Lock()
        self.refused = 0

    def reserve(self, n):
        with self.lock:
            if self.used + self.reserved + n > self.limit:
                self.refused += 1
                raise BudgetStop(f'download allowance would be exceeded: used {self.used} + reserved {self.reserved} + {n} > {self.limit}; stopping before the request')
            self.reserved += n

    def settle(self, reserved, actual):
        with self.lock:
            self.reserved -= reserved
            self.used += actual


BUDGET = ByteBudget(MAX_BYTES)


def _count(n):
    STATS['bytes'] += n
    if CUR_MODEL[0]:
        MODEL_STATS.setdefault(CUR_MODEL[0], dict(bytes=0, requests=0, failed=0, retries=0))['bytes'] += n


def get(url, rng=None, tries=5):
    expect = (rng[1] - rng[0] + 1) if rng else ByteBudget.UNKNOWN_CAP
    for k in range(tries):
        BUDGET.reserve(expect)                       # before dispatch; raises BudgetStop if it would not fit
        got = 0
        try:
            req = urllib.request.Request(signed(url), headers={'Range': f'bytes={rng[0]}-{rng[1]}'} if rng else {})
            t = time.time()
            with urllib.request.urlopen(req, timeout=120) as r:
                if rng and r.status != 206:
                    # Range not honoured: read nothing more than the reservation allows, then stop the job.
                    chunk = r.read(min(expect, 65536)); got = len(chunk)
                    raise BudgetStop(f'server ignored the byte range (HTTP {r.status}) for {url}; stopping')
                parts = []
                while got < expect:
                    chunk = r.read(min(1 << 20, expect - got))
                    if not chunk:
                        break
                    parts.append(chunk); got += len(chunk)
                if got >= expect and r.read(1):        # more data than reserved: never read past the reservation
                    got += 1
                    raise BudgetStop(f'response longer than its reservation for {url}; stopping')
                b = b''.join(parts)
            STATS['t_fetch'] += time.time() - t
            STATS['requests'] += 1
            if CUR_MODEL[0]:
                MODEL_STATS.setdefault(CUR_MODEL[0], dict(bytes=0, requests=0, failed=0, retries=0))['requests'] += 1
            if rng and got < expect:                   # partial response: counted, then retried with a new reservation
                print('partial response', got, 'of', expect, url, flush=True)
                STATS['retries'] += 1
                continue
            return b
        except urllib.error.HTTPError as e:
            try:
                got += len(e.read(1024))
            except Exception:
                pass
            STATS['failed'] += 1
            if CUR_MODEL[0]:
                MODEL_STATS.setdefault(CUR_MODEL[0], dict(bytes=0, requests=0, failed=0, retries=0))['failed'] += 1
            if e.code in (403, 404, 409):
                if os.environ.get('SYN_VERBOSE'): print('HTTP', e.code, url, flush=True)
                return None
            print('HTTP', e.code, url, flush=True)
            STATS['retries'] += 1; time.sleep(min(60, 2 ** (k + 1)) + np.random.rand())
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
            print('net error', repr(e), url, flush=True)
            STATS['retries'] += 1; time.sleep(min(60, 2 ** (k + 1)) + np.random.rand())
        finally:
            BUDGET.settle(expect, got)
            _count(got)
    raise RuntimeError(f'failed after {tries} tries: {url}')


# ---------- per-model index handling ----------

def ecmwf_url(run, step, base=None):
    base = base or ECMWF_BASE
    stream = 'oper'   # probe 11 Dec: all four daily runs are published as 'oper' (no 'scda' directory)
    return (f"{base}/{run:%Y%m%d}/{run:%H}z/ifs/0p25/{stream}/"
            f"{run:%Y%m%d%H}0000-{step}h-{stream}-fc.grib2")


def ecmwf_index(run, step):
    raw = None
    for base in ECMWF_MIRRORS:
        url = ecmwf_url(run, step, base)
        try:
            raw = get(url.replace('.grib2', '.index'), tries=3)
        except RuntimeError:
            raw = None
        if raw is not None:
            break
    if raw is None:
        return url, None
    url = url  # the mirror that answered; data are byte-identical across mirrors
    items = []
    for line in raw.decode().splitlines():
        if not line.strip():
            continue
        j = json.loads(line)
        if j.get('levtype') not in ('sfc', 'pl'):
            continue
        if FIELDSET == 'validation':
            lvl = j.get('levelist')
            keep = (j['param'] in VAL_ECMWF_SFC) if j['levtype'] == 'sfc' else \
                ((j['param'] in VAL_ECMWF_PL and lvl in VAL_ECMWF_LEVELS) or (j['param'] == 'w' and lvl in VAL_ECMWF_W))
        else:
            keep = (j['param'] in ECMWF_SFC) if j['levtype'] == 'sfc' else (j['param'] in ECMWF_PL and j.get('levelist') in ECMWF_PL_LEVELS)
        items.append(dict(key=f"{j['param']}:{j.get('levtype')}:{j.get('levelist', '')}",
                          off=int(j['_offset']), len=int(j['_length']), skip=not keep))
    return url, items


def gfs_url(run, step):
    return f"{GFS_BASE}/gfs.{run:%Y%m%d}/{run:%H}/atmos/gfs.t{run:%H}z.pgrb2.0p25.f{step:03d}"


def gfs_index(run, step, keep=True):
    url = gfs_url(run, step)
    raw = get(url + '.idx')
    if raw is None:
        return url, None
    lines = [l for l in raw.decode().splitlines() if l.strip()]
    offs = [int(l.split(':')[1]) for l in lines]
    items = []
    for i, l in enumerate(lines):
        end = offs[i + 1] - 1 if i + 1 < len(lines) else None
        parts = l.split(':')
        key = f"{parts[3]}:{parts[4]}"
        pats = VAL_GFS_KEEP if FIELDSET == 'validation' else GFS_KEEP
        if keep and not any(p.search(':' + ':'.join(parts[3:5]) + ':') for p in pats):
            items.append(dict(key=key, off=offs[i], end=end, skip=True))
            continue
        items.append(dict(key=key, off=offs[i], end=end))
    return url, items


# ---------- GRIB decoding and native-grid crop ----------

def crop(buf, box):
    import eccodes as ec
    t = time.time()
    fields = []
    pos = 0
    while pos < len(buf):
        gid = ec.codes_new_from_message(buf[pos:])
        if gid is None:
            break
        try:
            n = ec.codes_get(gid, 'totalLength')
            ni, nj = ec.codes_get(gid, 'Ni'), ec.codes_get(gid, 'Nj')
            la1 = ec.codes_get(gid, 'latitudeOfFirstGridPointInDegrees')
            lo1 = ec.codes_get(gid, 'longitudeOfFirstGridPointInDegrees')
            dj = ec.codes_get(gid, 'jDirectionIncrementInDegrees')
            di = ec.codes_get(gid, 'iDirectionIncrementInDegrees')
            jpos = ec.codes_get(gid, 'jScansPositively')
            vals = ec.codes_get_values(gid).reshape(nj, ni)
            miss = ec.codes_get(gid, 'missingValue')
            lats = la1 + (dj if jpos else -dj) * np.arange(nj)
            lons = (lo1 + di * np.arange(ni)) % 360.0
            jj = np.where((lats <= box['lat_n'] + 1e-6) & (lats >= box['lat_s'] - 1e-6))[0]
            ii = np.where((lons >= box['lon_w'] - 1e-6) & (lons <= box['lon_e'] + 1e-6))[0]
            sub = vals[np.ix_(jj, ii)].astype(np.float32)
            if ec.codes_get(gid, 'bitmapPresent'):
                sub[sub == miss] = np.nan
            lvl_type = ec.codes_get(gid, 'typeOfLevel')
            meta = dict(shortName=ec.codes_get(gid, 'shortName'), name=ec.codes_get(gid, 'name'),
                        units=ec.codes_get(gid, 'units'), typeOfLevel=lvl_type, level=ec.codes_get(gid, 'level'),
                        stepRange=str(ec.codes_get(gid, 'stepRange')), paramId=ec.codes_get(gid, 'paramId'),
                        dataDate=ec.codes_get(gid, 'dataDate'), dataTime=ec.codes_get(gid, 'dataTime'))
            fields.append((meta, lats[jj], lons[ii], sub))
            pos += n
        finally:
            ec.codes_release(gid)
    STATS['t_crop'] += time.time() - t
    return fields


GAP = int(os.environ.get('SYN_GAP_BYTES', str(1_000_000)))


def coalesce(items):
    """Merge byte ranges closer than GAP so a step needs few requests (the extra bytes are read and discarded:
    the decoder only keeps the wanted messages because unwanted ones are filtered after decoding)."""
    rs = []
    for it in items:
        a, b = it['off'], (it['off'] + it['len'] - 1) if 'len' in it else it['end']
        if b is None:
            b = a + 50_000_000
        if rs and a <= rs[-1][1] + 1 + GAP:
            rs[-1][1] = max(rs[-1][1], b)
        else:
            rs.append([a, b])
    return rs


def fetch_step(model, run, step):
    url, items = (ecmwf_index if model == 'ecmwf' else gfs_index)(run, step)
    if items is None:
        return dict(step=step, url=url, missing=True)
    inventory = sorted({i['key'] for i in items})
    want = [i for i in items if not i.get('skip')]
    if INVENTORY_ONLY:
        sel = sum((i['len'] if 'len' in i else (i['end'] or i['off']) - i['off'] + 1) for i in want)
        return dict(step=step, url=url, inventory=inventory, selected=len(want), selected_bytes=sel)
    # Fetch merged ranges, then cut out only the wanted messages: bytes inside a merge gap are never decoded.
    chunks = [(a, b, get(url, (a, b)) or b'') for a, b in coalesce(want)]
    parts = []
    for it in want:
        for a, b, data in chunks:
            if a <= it['off'] <= b:
                start = it['off'] - a
                stop = start + it['len'] if 'len' in it else (it['end'] - a + 1 if it.get('end') is not None else len(data))
                parts.append(data[start:stop]); break
    fields = crop(b''.join(parts), OUTER)
    return dict(step=step, url=url, inventory=inventory, selected=len(want), fields=fields,
                retrieved=dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'))


GFS_SHORT = {'gh': 'HGT', 't': 'TMP', 'r': 'RH', 'u': 'UGRD', 'v': 'VGRD', 'w': 'VVEL', 'absv': 'ABSV'}


# Issuance times (AEST) and the runs genuinely published before them. Measured publication (Google mirror
# Last-Modified, an upper bound; availability probe 11 Dec): ECMWF 00/12 UTC +7.6 h, 06/18 UTC +6.5 h; GFS +3.8 h.
ISSUANCES = (  # label, issue time relative to 00 AEST of day D (h), run relative to 00 UTC of D (h)
    ('previous_day', -6, -24),     # 6 pm the day before: ECMWF 00 UTC D-1 (5:35 pm), GFS 00 UTC D-1 (1:45 pm)
    ('morning', 7, -12),           # 7 am: ECMWF 12 UTC D-1 (5:35 am), GFS 12 UTC D-1 (1:50 am)
    ('afternoon_update', 12, -6),  # noon: ECMWF 18 UTC D-1 (10:30 am), GFS 18 UTC D-1 (7:45 am)
)


def validation_plan(days):
    """Runs per verification day D (AEST date) by issuance. Valid times every 3 h from 01 to 22 AEST on day D
    (D-1 15 UTC .. D 12 UTC), keeping only those after the issuance time, so no forecast is scored on a time it was
    issued after. After-midnight convection on D is therefore covered by the previous-day forecast only.
    DWIE Phase 0 (14 Dec): with SYN_NIGHT=1 (the default for new archives) each issuance also keeps the night that
    follows day D, 01:00 and 04:00 AEST on D+1 (D 15 and 18 UTC), so evening storms that continue past midnight are
    covered by the same forecast. The 127 runs archived before 14 Dec do not contain these two steps."""
    runs = {}
    night = os.environ.get('SYN_NIGHT', '1') == '1'
    for d in days:
        D = dt.datetime.strptime(d, '%Y-%m-%d').replace(tzinfo=dt.timezone.utc)      # 00 UTC of D = 10 AEST
        midnight_aest = D - dt.timedelta(hours=10)
        valids = [D - dt.timedelta(hours=9) + dt.timedelta(hours=3 * k) for k in range(10 if night else 8)]
        for label, issue_h, run_h in ISSUANCES:
            init, issued = D + dt.timedelta(hours=run_h), midnight_aest + dt.timedelta(hours=issue_h)
            for v in valids:
                lead = int((v - init).total_seconds() // 3600)
                if lead >= 0 and v > issued:
                    runs.setdefault(init, {}).setdefault(lead, set()).add(f'{d}|{label}')
    return dict(sorted(runs.items()))


def wanted(model, meta, keys):
    """Is a decoded message one of the selected index entries? (Only needed when byte ranges were merged.)"""
    if model == 'ecmwf':
        if meta['typeOfLevel'] == 'isobaricInhPa':
            return meta['shortName'] in ECMWF_PL and str(meta['level']) in ECMWF_PL_LEVELS
        return meta['shortName'] in ECMWF_SFC
    if meta['typeOfLevel'] == 'isobaricInhPa':
        return f"{GFS_SHORT.get(meta['shortName'], '?')}:{meta['level']} mb" in keys
    return True   # GFS non-pressure-level messages in a merged gap are few and small; kept


def write_run(model, run, steps):
    import xarray as xr
    ok = [s for s in steps if not s.get('missing')]
    if not ok:
        return None
    lat, lon = ok[0]['fields'][0][1], ok[0]['fields'][0][2]
    names = {}
    for s in ok:
        for meta, *_ in s['fields']:
            nm = f"{meta['shortName']}_{meta['typeOfLevel']}_{meta['level']}"
            names.setdefault(nm, meta)
    leads = [s['step'] for s in ok]
    data = {}
    for nm, meta in names.items():
        arr = np.full((len(ok), len(lat), len(lon)), np.nan, np.float32)
        for k, s in enumerate(ok):
            for m, la, lo, v in s['fields']:
                if f"{m['shortName']}_{m['typeOfLevel']}_{m['level']}" == nm and v.shape == arr.shape[1:]:
                    arr[k] = v
        data[nm] = (('lead', 'lat', 'lon'), arr, {k: str(v) for k, v in meta.items()})
    ds = xr.Dataset(data, coords=dict(lead=('lead', np.array(leads, np.int32), {'units': 'hours'}),
                                      valid_time=('lead', np.array([(run + dt.timedelta(hours=h)).strftime('%Y-%m-%dT%H:%MZ') for h in leads])),
                                      lat=lat, lon=lon))
    ds.attrs = dict(model=model, init_time=run.strftime('%Y-%m-%dT%H:%MZ'), grid='native 0.25 deg, cropped, not interpolated',
                    box=json.dumps(OUTER), sources=json.dumps({str(s['step']): s['url'] for s in ok}),
                    retrieved=json.dumps({str(s['step']): s['retrieved'] for s in ok}),
                    licence='ECMWF open data, CC BY 4.0' if model == 'ecmwf' else 'NOAA GFS, US Government public domain',
                    kind='original forecast (not analysis or reanalysis)')
    path = f"{OUT}/{model}/{run:%Y%m%d%H}.nc"
    if (model, run) in MANIFEST_FILE:   # DWIE manifest mode: the archive asset name is fixed by the manifest
        path = f"{OUT}/out/{MANIFEST_FILE[(model, run)]}"
    os.makedirs(os.path.dirname(path), exist_ok=True)
    ds.to_netcdf(path, encoding={v: dict(zlib=True, complevel=4) for v in data})
    return path, os.path.getsize(path), len(names)


MANIFEST_FILE = {}


def manifest_runs(now):
    """DWIE Phase 1 (owner-approved 14 Dec 2026): fetch exactly the steps listed in docs/dwie/archive/manifest.json for
    the parts in SYN_PARTS (e.g. 'A,R:ecmwf,B'; C also needs SYN_C_DAYS). Runs not yet fully published (init + publication
    delay + 1 h) are left for a later batch, so no archive file is ever written from a partly published run."""
    m = json.load(open(os.environ['SYN_MANIFEST']))
    parts = [p for p in os.environ.get('SYN_PARTS', '').split(',') if p]
    cdays = set(filter(None, os.environ.get('SYN_C_DAYS', '').split(',')))
    runs = {}
    for e in m['entries']:
        ok = any(e['part'] == p or p == f"{e['part']}:{e['model']}" for p in parts)
        if e['part'] == 'C':
            ok = ok and all(x.split('|')[0] in cdays for st in e['steps'] for x in st['serves'])
        init = dt.datetime.strptime(e['init_utc'], '%Y-%m-%dT%H:%MZ').replace(tzinfo=dt.timezone.utc)
        if not ok or (now - init).total_seconds() / 3600 < PUBLISH_DELAY_H[e['model']] + 1:
            continue
        runs[(e['model'], init)] = {st['lead_h']: set(st['serves']) for st in e['steps']}
        MANIFEST_FILE[(e['model'], init)] = e['file']
    return dict(sorted(runs.items(), key=lambda kv: kv[0][1]))


def main():
    t0 = time.time()
    now = dt.datetime.now(dt.timezone.utc)
    report_now = now
    since = utc(os.environ['SYN_RUNS_FROM']) if os.environ.get('SYN_RUNS_FROM') else None
    # Runs not yet initialised are never attempted; initialised but unpublished runs are attempted and labelled.
    if os.environ.get('SYN_MANIFEST'):
        runs, done = manifest_runs(now), set(filter(None, os.environ.get('SYN_DONE', '').split(',')))
    elif os.environ.get('SYN_DAYS'):
        runs = validation_plan(os.environ['SYN_DAYS'].split(','))
        if os.environ.get('SYN_SAMPLE_STEPS'):       # small representative test: first N steps of each run
            nsteps = int(os.environ['SYN_SAMPLE_STEPS'])
            runs = {r: dict(list(v.items())[:nsteps]) for r, v in runs.items()}
        done = set(filter(None, os.environ.get('SYN_DONE', '').split(',')))   # completion markers (release assets)
    else:
        runs = plan(); done = set()
    if not os.environ.get('SYN_MANIFEST'):
        runs = {r: v for r, v in runs.items() if r <= now and (since is None or r >= since)}
    if INVENTORY_ONLY:   # audit: one old and one recent run per model (retention check)
        ks = list(runs); runs = {k: runs[k] for k in (ks[0], ks[-1])}
    report = dict(events=EVENTS, outer_box=OUTER, main_box=MAIN, max_lead_h=MAX_LEAD_H, models={})
    for model in MODELS:
        CUR_MODEL[0] = model
        rep = report['models'][model] = dict(runs={}, missing=[], not_yet_published=[], inventory={})
        # Per-model issuance selection (owner-approved plan, 13 Dec: ECMWF all three issuances, GFS morning and
        # afternoon update only). Leads used only by excluded issuances are not fetched.
        allowed = os.environ.get(f'SYN_{model.upper()}_ISSUANCES')
        model_runs = runs
        if os.environ.get('SYN_MANIFEST'):
            model_runs = {r: v for (m, r), v in runs.items() if m == model}
        elif allowed and os.environ.get('SYN_DAYS'):
            keep = set(allowed.split(','))
            model_runs = {}
            for r, v in runs.items():
                kept = {lead: lbl for lead, lbl in v.items() if any(x.split('|')[1] in keep for x in lbl)}
                if kept:
                    model_runs[r] = kept
        for run, steps in model_runs.items():
            leads = sorted(steps)
            if MANIFEST_FILE.get((model, run), f'{PREFIX}{model}_{run:%Y%m%d%H}.nc') in done:
                rep['runs'][f'{run:%Y-%m-%dT%HZ}'] = dict(skipped='already preserved (completion marker)')
                continue
            def safe(s):
                try:
                    return fetch_step(model, run, s)
                except RuntimeError as e:
                    return dict(step=s, url=str(e), missing=True)
            with cf.ThreadPoolExecutor(3) as pool:
                res = list(pool.map(safe, leads))
            miss = [r['step'] for r in res if r.get('missing')]
            if miss:
                age_h = (now - run).total_seconds() / 3600
                (rep['not_yet_published'] if age_h < PUBLISH_DELAY_H[model] + 3 else rep['missing']).append(
                    dict(run=f'{run:%Y-%m-%dT%HZ}', leads=miss, age_h=round(age_h, 1)))
            last_ok = [r for r in res if not r.get('missing')]
            pub = published(last_ok[-1]['url'].replace('.grib2', '.index') if model == 'ecmwf' else last_ok[-1]['url'] + '.idx') if last_ok else None
            for r in res:
                if r.get('inventory') and not rep['inventory']:
                    rep['inventory'] = dict(sample=f"{run:%Y-%m-%dT%HZ}+{r['step']}h", keys=r['inventory'],
                                            selected=r.get('selected'), selected_bytes=r.get('selected_bytes'))
            info = dict(leads=leads, events=sorted({e for s in steps.values() for e in s}), found=len(leads) - len(miss),
                        last_step_published=pub.isoformat() if pub else None,
                        publication_delay_h=round((pub - run).total_seconds() / 3600, 2) if pub else None)
            if not INVENTORY_ONLY:
                w = write_run(model, run, res)
                if w:
                    import hashlib
                    info.update(file=w[0], bytes=w[1], variables=w[2], sha256=hashlib.sha256(open(w[0], 'rb').read()).hexdigest())
            rep['runs'][f'{run:%Y-%m-%dT%HZ}'] = info
            print(model, f'{run:%Y-%m-%dT%HZ}', info.get('found'), '/', len(leads), 'steps', f"{STATS['bytes']/1e9:.2f} GB", flush=True)
    report['per_model'] = MODEL_STATS
    report['resources'] = dict(budget_limit_bytes=BUDGET.limit, refused_reservations=BUDGET.refused, downloaded_bytes=STATS['bytes'], requests=STATS['requests'], retries=STATS['retries'], failed_requests=STATS['failed'],
                               fetch_seconds=round(STATS['t_fetch'], 1), decode_crop_seconds=round(STATS['t_crop'], 1),
                               wall_seconds=round(time.time() - t0, 1),
                               peak_rss_mb=round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024, 1))
    os.makedirs(OUT, exist_ok=True)
    with open(f'{OUT}/preserve-report.json', 'w') as f:
        json.dump(report, f, indent=1)
    print(json.dumps(report['resources']))


def write_stop_report(reason):
    """A stopped job still records every byte it transferred, so the ledger never under-counts."""
    os.makedirs(OUT, exist_ok=True)
    rep = dict(stopped=str(reason), per_model=MODEL_STATS,
               resources=dict(budget_limit_bytes=BUDGET.limit, refused_reservations=BUDGET.refused, downloaded_bytes=STATS['bytes'],
                              requests=STATS['requests'], retries=STATS['retries'], failed_requests=STATS['failed']))
    with open(f'{OUT}/preserve-report.json', 'w') as f:
        json.dump(rep, f, indent=1)
    print(json.dumps(rep['resources']), flush=True)


if __name__ == '__main__':
    try:
        main()
    except BaseException as e:      # BudgetStop, any crash: record actual bytes before exiting
        write_stop_report(e)
        raise
