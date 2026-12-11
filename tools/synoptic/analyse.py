#!/usr/bin/env python3
"""Synoptic Phase 1 prototype: charts, soundings, hodographs and validation from the preserved original runs.

Inputs: NetCDF runs written by preserve.py (native 0.25 deg grid, outer box 10-40 S, 135-165 E).
Outputs (SYN_OUT, default out/phase1): PNG charts, soundings.json, validation.json, resources in run log.
Every chart states model, initialisation, valid time, lead, units, coverage and that no interpolation is applied.
Derivatives are taken on the outer box (boundary margin) and only then cropped to the approved regional domain.
Parcels use the existing validated JavaScript code (candidate/v2, candidate/v3) through parcels.mjs.
Forecast guidance only: no observations and no BOM products are used here.
"""
import glob, json, os, subprocess, sys, textwrap, time, datetime as dt
import numpy as np
import xarray as xr
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import cartopy.crs as ccrs
import cartopy.feature as cfeature
import metpy.calc as mpcalc
from metpy.units import units
from metpy.plots import SkewT, Hodograph

sys.path.insert(0, os.path.dirname(__file__))
import kinematics as K

IN = os.environ.get('SYN_IN', 'data/synoptic')
OUT = os.environ.get('SYN_OUT', 'out/phase1')
MAIN = dict(lat_n=-25.0, lat_s=-32.5, lon_w=148.5, lon_e=154.0)
TOWNS = {'Toowoomba': (-27.56, 151.95), 'Dalby': (-27.18, 151.26), 'Gatton': (-27.56, 152.28)}
LABELS = {'Brisbane': (-27.47, 153.03), 'Roma': (-26.57, 148.79), 'Goondiwindi': (-28.55, 150.31), 'Warwick': (-28.21, 152.03),
          'Kingaroy': (-26.54, 151.84), 'Moree': (-29.47, 149.84), 'Armidale': (-30.51, 151.67), 'Gympie': (-26.19, 152.67),
          'Coffs Harbour': (-30.30, 153.11), **TOWNS}
EVENTS = {'2026-12-07': 'severe hail, heavy rain', '2026-12-09': 'thunderstorm, probable gust front, small hail',
          '2026-12-10': 'towering cumulus, no local thunderstorm', '2026-12-11': 'conditional; outcome pending'}
AEST = dt.timedelta(hours=10)
G0, RD, EPS = 9.80665, 287.04, 0.622
VALID_HOURS = [0, 3, 6]         # UTC on the event day = 10, 13, 16 AEST (sounding times)
CHART_HOUR = 6                  # 16 AEST for the charts


# ---------------- data access ----------------

class Run:
    def __init__(self, path):
        self.ds = xr.open_dataset(path)
        self.model = self.ds.attrs['model']
        self.init = dt.datetime.strptime(self.ds.attrs['init_time'], '%Y-%m-%dT%H:%MZ').replace(tzinfo=dt.timezone.utc)
        self.lat, self.lon = self.ds.lat.values, self.ds.lon.values
        self.idx = {}
        for name, v in self.ds.data_vars.items():
            self.idx.setdefault((v.attrs.get('shortName'), v.attrs.get('typeOfLevel'), str(v.attrs.get('level'))), name)

    def lead_index(self, valid):
        lead = int((valid - self.init).total_seconds() // 3600)
        w = np.where(self.ds.lead.values == lead)[0]
        return (int(w[0]), lead) if w.size else (None, lead)

    def get(self, k, short, tol=None, level=None):
        """Field by GRIB shortName (list = alternatives), typeOfLevel (None = any) and level."""
        shorts = short if isinstance(short, (list, tuple)) else [short]
        for s in shorts:
            for (sn, tl, lv), name in self.idx.items():
                if sn == s and (tol is None or tl == tol) and (level is None or lv == str(level)):
                    return self.ds[name].values[k].astype(np.float64)
        return None

    def has(self, short, tol=None, level=None):
        shorts = short if isinstance(short, (list, tuple)) else [short]
        return any(sn in shorts and (tol is None or tl == tol) and (level is None or lv == str(level)) for (sn, tl, lv) in self.idx)

    def levels(self, short='t'):
        return sorted({int(lv) for (sn, tl, lv) in self.idx if sn == short and tl == 'isobaricInhPa'}, reverse=True)

    def pl(self, k, short, p):
        return self.get(k, short, 'isobaricInhPa', p)


def surface(run, k):
    """Surface fields common to both models, with model-specific names resolved."""
    f = dict(
        msl=run.get(k, ['msl', 'prmsl']),
        sp=run.get(k, 'sp', 'surface'),
        t2=run.get(k, '2t'), td2=run.get(k, '2d'),
        u10=run.get(k, '10u'), v10=run.get(k, '10v'),
        orog=run.get(k, ['orog', 'gh'], 'surface'),
    )
    for x in ('msl', 'sp'):
        if f[x] is not None:
            f[x] = f[x] / 100.0
    for x in ('t2', 'td2'):
        if f[x] is not None:
            f[x] = f[x] - 273.15
    if f['orog'] is None and f['msl'] is not None and f['sp'] is not None:
        # ECMWF open data has no surface geopotential: hypsometric height from msl and sp (stated as derived).
        z = RD * (f['t2'] + 273.15) / G0 * np.log(f['msl'] / f['sp'])
        for _ in range(3):
            z = RD * (f['t2'] + 273.15 + 0.0065 * z / 2) / G0 * np.log(f['msl'] / f['sp'])
        f['orog'], f['orog_method'] = z, 'derived (hypsometric from msl and surface pressure)'
    else:
        f['orog_method'] = 'model orography'
    return f


def td_from_q(q, p):
    e = q * p / (EPS + (1 - EPS) * q)
    x = np.log(np.maximum(e, 1e-6) / 6.112)
    return 243.5 * x / (17.67 - x)


def td_from_rh(t, rh):
    e = np.clip(rh, 0.1, 100) / 100 * 6.112 * np.exp(17.67 * t / (t + 243.5))
    x = np.log(e / 6.112)
    return 243.5 * x / (17.67 - x)


def level_fields(run, k, p):
    t = run.pl(k, 't', p)
    if t is None:
        return None
    t = t - 273.15
    q = run.pl(k, 'q', p)
    rh = run.pl(k, 'r', p)
    td = td_from_q(q, p) if q is not None else (td_from_rh(t, rh) if rh is not None else None)
    return dict(t=t, td=td, rh=rh, q=q, u=run.pl(k, 'u', p), v=run.pl(k, 'v', p), gh=run.pl(k, 'gh', p),
                w=run.pl(k, 'w', p), vo=run.pl(k, 'vo', p), d=run.pl(k, 'd', p), absv=run.pl(k, 'absv', p))


def theta_e(p, t, td):
    """Bolton (1980) eq. 43, as MetPy and candidate/v2."""
    e = 6.112 * np.exp(17.67 * td / (td + 243.5)); r = EPS * e / (p - e)
    T, Td = t + 273.15, td + 273.15
    Tl = 1 / (1 / (Td - 56) + np.log(T / Td) / 800) + 56
    thl = T * (1000 / (p - e)) ** 0.2854 * (T / Tl) ** (0.28 * r)
    return thl * np.exp((3036 / Tl - 1.78) * r * (1 + 0.448 * r))


def crop_idx(lat, lon, box):
    jj = np.where((lat <= box['lat_n'] + 1e-6) & (lat >= box['lat_s'] - 1e-6))[0]
    ii = np.where((lon >= box['lon_w'] - 1e-6) & (lon <= box['lon_e'] + 1e-6))[0]
    return jj, ii


def nearest(lat, lon, la, lo):
    j, i = int(np.abs(lat - la).argmin()), int(np.abs(lon - lo).argmin())
    dist = 111.2 * np.hypot(lat[j] - la, (lon[i] - lo) * np.cos(np.deg2rad(la)))
    return j, i, float(lat[j]), float(lon[i]), round(float(dist), 1)


# ---------------- parcels through the validated JS code ----------------

def profile_row(run, k, j, i, sfc, levels, rid):
    h = {'temperature_2m': [sfc['t2'][j, i]], 'dew_point_2m': [sfc['td2'][j, i]], 'surface_pressure': [sfc['sp'][j, i]]}
    u, v = sfc['u10'][j, i], sfc['v10'][j, i]
    h['wind_speed_10m'] = [float(np.hypot(u, v) * 3.6)]; h['wind_direction_10m'] = [float((270 - np.degrees(np.arctan2(v, u))) % 360)]
    for p, L in levels.items():
        h[f'temperature_{p}hPa'] = [L['t'][j, i]]
        h[f'dew_point_{p}hPa'] = [None if L['td'] is None else L['td'][j, i]]
        h[f'geopotential_height_{p}hPa'] = [L['gh'][j, i]]
        if L['u'] is not None:
            h[f'wind_speed_{p}hPa'] = [float(np.hypot(L['u'][j, i], L['v'][j, i]) * 3.6)]
            h[f'wind_direction_{p}hPa'] = [float((270 - np.degrees(np.arctan2(L['v'][j, i], L['u'][j, i]))) % 360)]
    h = {kk: [None if (x is None or not np.isfinite(x)) else float(x) for x in vv] for kk, vv in h.items()}
    return dict(id=rid, h=h, elevation=float(sfc['orog'][j, i]), levels=sorted(levels, reverse=True))


def run_parcels(rows, samples=False):
    os.makedirs('/tmp/syn', exist_ok=True)
    src, dst = '/tmp/syn/in.json', '/tmp/syn/out.json'
    json.dump(rows, open(src, 'w'))
    subprocess.run(['node', 'tools/synoptic/parcels.mjs', src, dst] + (['--samples'] if samples else []), check=True)
    return {r['id']: r for r in json.load(open(dst))}


# ---------------- charts ----------------

def base_map(ax, box, title, foot):
    ax.set_extent([box['lon_w'], box['lon_e'], box['lat_s'], box['lat_n']], ccrs.PlateCarree())
    if not os.environ.get('SYN_NO_COAST'):   # local tests without Natural Earth access
        ax.add_feature(cfeature.COASTLINE.with_scale('10m'), lw=0.7)
        ax.add_feature(cfeature.STATES.with_scale('10m'), lw=0.5, ls=':')
    for n, (la, lo) in LABELS.items():
        if box['lat_s'] <= la <= box['lat_n'] and box['lon_w'] <= lo <= box['lon_e']:
            ax.plot(lo, la, 'k.', ms=3, transform=ccrs.PlateCarree())
            ax.text(lo + 0.06, la + 0.05, n, fontsize=6.5, transform=ccrs.PlateCarree())
    gl = ax.gridlines(draw_labels=True, lw=0.2, color='grey'); gl.top_labels = gl.right_labels = False
    gl.xlabel_style = gl.ylabel_style = {'size': 7}
    narrow = ax.get_figure().get_figwidth() / max(1, len(ax.get_figure().axes)) < 6
    ax.set_title(textwrap.fill(title, 55 if narrow else 80), fontsize=8.5, loc='left')
    ax.text(0, -0.08, '\n'.join(textwrap.fill(x, 85 if narrow else 120) for x in foot.split('\n')), fontsize=6, transform=ax.transAxes, va='top')


def footer(run, lead, valid, units_txt, extra=''):
    return (f"{run.model.upper()} run {run.init:%Y-%m-%d %H UTC} | valid {valid:%Y-%m-%d %H UTC} "
            f"({(valid + AEST):%a %d %b %H:%M} AEST) | lead {lead} h | {units_txt}\n"
            f"Native 0.25 deg grid, no interpolation (contouring only). Forecast guidance, not observations. {extra}")


def barbs(ax, lon, lat, u, v, step=3, **kw):
    ax.barbs(lon[::step], lat[::step], (u * 1.94384)[::step, ::step], (v * 1.94384)[::step, ::step], length=4.5,
             lw=0.4, transform=ccrs.PlateCarree(), **kw)


def save(fig, name):
    os.makedirs(OUT, exist_ok=True)
    fig.savefig(f'{OUT}/{name}.png', dpi=130, bbox_inches='tight'); plt.close(fig)
    return f'{name}.png'


def charts(run, k, lead, valid, tag, derived):
    """Regional charts for one model run and valid time. Returns file names and notes on unavailable diagnostics."""
    files, missing = [], []
    lat, lon = run.lat, run.lon
    jj, ii = crop_idx(lat, lon, MAIN)
    la, lo = lat[jj], lon[ii]
    C = lambda a: None if a is None else a[np.ix_(jj, ii)]
    sfc = derived['sfc']
    proj = ccrs.PlateCarree()

    def fig1():
        return plt.subplots(figsize=(6.6, 6.6), subplot_kw={'projection': proj})

    # 1 MSLP and 10 m wind
    fig, ax = fig1()
    cs = ax.contour(lo, la, C(sfc['msl']), levels=np.arange(980, 1040, 1), colors='k', linewidths=0.6, transform=proj)
    ax.clabel(cs, fmt='%d', fontsize=6)
    barbs(ax, lo, la, C(sfc['u10']), C(sfc['v10']), step=2)
    base_map(ax, MAIN, f'Mean sea-level pressure (hPa, 1 hPa interval) and 10 m wind (kn) - {tag}',
             footer(run, lead, valid, 'hPa; kn'))
    files.append(save(fig, f'{tag}_01_mslp'))

    # 2 Temperature and dew point
    fig, axs = plt.subplots(1, 2, figsize=(11, 5.6), subplot_kw={'projection': proj})
    for ax, key, cm, rng, nm in ((axs[0], 't2', 'RdYlBu_r', np.arange(10, 42, 1), '2 m temperature (C)'),
                                 (axs[1], 'td2', 'BrBG', np.arange(-4, 26, 1), '2 m dew point (C)')):
        m = ax.contourf(lo, la, C(sfc[key]), levels=rng, cmap=cm, extend='both', transform=proj)
        plt.colorbar(m, ax=ax, shrink=0.7, pad=0.02)
        base_map(ax, MAIN, f'{nm} - {tag}', footer(run, lead, valid, 'C'))
    files.append(save(fig, f'{tag}_02_t2_td2'))

    # 3 Surface convergence and moisture-flux convergence (10 m wind, 2 m specific humidity)
    fig, ax = fig1()
    conv = -C(derived['div10']) * 1e5
    mfc = -C(derived['mfc2']) * 1e7
    m = ax.contourf(lo, la, conv, levels=np.arange(-8, 8.5, 1), cmap='PuOr_r', extend='both', transform=proj)
    plt.colorbar(m, ax=ax, shrink=0.7, label='10 m convergence (1e-5 s-1, positive = convergence)')
    cs = ax.contour(lo, la, mfc, levels=[2, 4, 8, 16], colors='darkgreen', linewidths=0.7, transform=proj)
    ax.clabel(cs, fmt='%d', fontsize=6)
    barbs(ax, lo, la, C(sfc['u10']), C(sfc['v10']), step=3, color='0.3')
    base_map(ax, MAIN, f'Surface convergence and moisture-flux convergence (green, 1e-7 kg kg-1 s-1) - {tag}',
             footer(run, lead, valid, '1e-5 s-1; 1e-7 kg kg-1 s-1', 'Centred differences with latitude-dependent spacing; 2-point edge margin removed.'))
    files.append(save(fig, f'{tag}_03_convergence'))

    # 4 850 hPa moisture and wind
    L = derived['lv'].get(850)
    if L:
        fig, ax = fig1()
        m = ax.contourf(lo, la, C(L['td']), levels=np.arange(-10, 22, 1), cmap='BrBG', extend='both', transform=proj)
        plt.colorbar(m, ax=ax, shrink=0.7, label='850 hPa dew point (C)')
        te = C(theta_e(850, L['t'], L['td']))
        cs = ax.contour(lo, la, te, levels=np.arange(300, 370, 3), colors='firebrick', linewidths=0.6, transform=proj)
        ax.clabel(cs, fmt='%d', fontsize=6)
        mask = C(derived['below'][850])
        if mask.any():
            ax.contourf(lo, la, mask.astype(float), levels=[0.5, 1.5], colors='none', hatches=['////'], transform=proj)
        barbs(ax, lo, la, C(L['u']), C(L['v']), step=2)
        base_map(ax, MAIN, f'850 hPa dew point, theta-e (red, K) and wind (kn) - {tag}',
                 footer(run, lead, valid, 'C; K; kn', 'Hatched: 850 hPa at or below the model surface.'))
        files.append(save(fig, f'{tag}_04_850'))

    # 5 700 hPa humidity, temperature, vertical velocity
    L = derived['lv'].get(700)
    if L and L['rh'] is not None:
        fig, ax = fig1()
        m = ax.contourf(lo, la, C(L['rh']), levels=np.arange(0, 101, 10), cmap='YlGnBu', transform=proj)
        plt.colorbar(m, ax=ax, shrink=0.7, label='700 hPa relative humidity (%)')
        cs = ax.contour(lo, la, C(L['t']), levels=np.arange(-10, 20, 1), colors='firebrick', linewidths=0.5, transform=proj)
        ax.clabel(cs, fmt='%d', fontsize=6)
        if L['w'] is not None:
            ax.contour(lo, la, C(L['w']), levels=[-1.0, -0.5, -0.2], colors='blue', linewidths=1.0, transform=proj)
            ax.contour(lo, la, C(L['w']), levels=[0.2, 0.5, 1.0], colors='orange', linewidths=0.8, linestyles='--', transform=proj)
        else:
            missing.append('700 hPa vertical velocity')
        base_map(ax, MAIN, f'700 hPa RH, temperature (red, C) and vertical velocity - {tag}',
                 footer(run, lead, valid, '%; C; Pa s-1', 'Blue: ascent -0.2/-0.5/-1 Pa s-1; orange dashed: descent.'))
        files.append(save(fig, f'{tag}_05_700'))

    # 6 500 hPa height, temperature, wind, relative vorticity
    L = derived['lv'].get(500)
    if L:
        fig, ax = fig1()
        zeta = C(derived['vort500']) * 1e5
        m = ax.contourf(lo, la, zeta, levels=np.arange(-12, 13, 2), cmap='RdBu', extend='both', transform=proj)
        plt.colorbar(m, ax=ax, shrink=0.7, label='500 hPa relative vorticity (1e-5 s-1; negative = cyclonic in SH)')
        cs = ax.contour(lo, la, C(L['gh']) / 10, levels=np.arange(540, 600, 2), colors='k', linewidths=0.8, transform=proj)
        ax.clabel(cs, fmt='%d', fontsize=6)
        cs = ax.contour(lo, la, C(L['t']), levels=np.arange(-20, 0, 1), colors='firebrick', linewidths=0.4, linestyles='--', transform=proj)
        ax.clabel(cs, fmt='%d', fontsize=6)
        barbs(ax, lo, la, C(L['u']), C(L['v']), step=3)
        base_map(ax, MAIN, f'500 hPa height (dam), temperature (C) and relative vorticity - {tag}',
                 footer(run, lead, valid, 'dam; C; 1e-5 s-1; kn', 'Vorticity computed from u and v with latitude-dependent spacing.'))
        files.append(save(fig, f'{tag}_06_500'))

    # 7 Upper jet and divergence (250 hPa)
    L = derived['lv'].get(250)
    if L:
        fig, ax = fig1()
        spd = C(np.hypot(L['u'], L['v'])) * 1.94384
        m = ax.contourf(lo, la, spd, levels=np.arange(40, 161, 10), cmap='Purples', extend='max', transform=proj)
        plt.colorbar(m, ax=ax, shrink=0.7, label='250 hPa wind speed (kn)')
        dv = C(derived['div250']) * 1e5
        ax.contour(lo, la, dv, levels=[1, 2, 4], colors='green', linewidths=0.9, transform=proj)
        ax.contour(lo, la, dv, levels=[-4, -2, -1], colors='brown', linewidths=0.7, linestyles='--', transform=proj)
        barbs(ax, lo, la, C(L['u']), C(L['v']), step=3)
        base_map(ax, MAIN, f'250 hPa jet and divergence (green +1/+2/+4, brown dashed convergence; 1e-5 s-1) - {tag}',
                 footer(run, lead, valid, 'kn; 1e-5 s-1'))
        files.append(save(fig, f'{tag}_07_jet'))

    # 8 CAPE and CIN (computed with the validated parcel code) beside the provider's own CAPE
    if derived.get('grid_parcels') is not None:
        G = derived['grid_parcels']
        fig, axs = plt.subplots(1, 2, figsize=(11, 5.6), subplot_kw={'projection': proj})
        m = axs[0].contourf(lo, la, G['mu_cape'], levels=[0, 100, 250, 500, 1000, 1500, 2000, 3000, 4000, 6000], cmap='YlOrRd', extend='max', transform=proj)
        plt.colorbar(m, ax=axs[0], shrink=0.7, label='computed MU CAPE (J/kg)')
        cs = axs[0].contour(lo, la, -G['sb_cin'], levels=[25, 75, 200], colors=['0.6', '0.35', 'k'], linewidths=[0.6, 0.9, 1.2], transform=proj)
        axs[0].clabel(cs, fmt='%d', fontsize=6)
        base_map(axs[0], MAIN, f'Computed MU CAPE; surface-based CIN contours 25/75/200 J/kg - {tag}',
                 footer(run, lead, valid, 'J/kg', 'candidate/v2 parcels (MetPy-validated), virtual temperature, model levels only.'))
        prov = derived.get('provider_cape')
        if prov is not None:
            m = axs[1].contourf(lo, la, C(prov[0]), levels=[0, 100, 250, 500, 1000, 1500, 2000, 3000, 4000, 6000], cmap='YlOrRd', extend='max', transform=proj)
            plt.colorbar(m, ax=axs[1], shrink=0.7, label=f'provider {prov[1]} (J/kg)')
            if prov[2] is not None:
                cs = axs[1].contour(lo, la, -C(prov[2]), levels=[25, 75, 200], colors=['0.6', '0.35', 'k'], linewidths=[0.6, 0.9, 1.2], transform=proj)
            base_map(axs[1], MAIN, f'Provider {prov[1]}' + (' and provider CIN' if prov[2] is not None else ' (no CIN in this product)') + f' - {tag}',
                     footer(run, lead, valid, 'J/kg', 'Model output as published, for comparison.'))
        files.append(save(fig, f'{tag}_08_cape_cin'))
    return files, missing


def outer_chart(run, k, lead, valid, tag, derived):
    """Wider view (outer box) for troughs, fronts and moisture transport approaching the regional domain."""
    lat, lon = run.lat, run.lon
    proj = ccrs.PlateCarree()
    box = dict(lat_n=lat.max(), lat_s=lat.min(), lon_w=lon.min(), lon_e=lon.max())
    fig, ax = plt.subplots(figsize=(8, 7.4), subplot_kw={'projection': proj})
    L850, L500 = derived['lv'].get(850), derived['lv'].get(500)
    if L850 and L850['q'] is not None:
        flux = np.hypot(L850['q'] * L850['u'], L850['q'] * L850['v']) * 1000
        flux = np.where(derived['below'][850], np.nan, flux)
        m = ax.contourf(lon, lat, flux, levels=[25, 50, 75, 100, 150, 200, 300], cmap='Greens', extend='max', transform=proj)
        plt.colorbar(m, ax=ax, shrink=0.65, label='850 hPa moisture flux (g kg-1 m s-1)')
    elif L850 and L850['rh'] is not None:
        m = ax.contourf(lon, lat, np.where(derived['below'][850], np.nan, L850['rh']), levels=[70, 80, 90, 100], cmap='Greens', transform=proj)
        plt.colorbar(m, ax=ax, shrink=0.65, label='850 hPa RH (%)')
    cs = ax.contour(lon, lat, derived['sfc']['msl'], levels=np.arange(980, 1040, 2), colors='0.25', linewidths=0.5, transform=proj)
    ax.clabel(cs, fmt='%d', fontsize=6)
    if L500:
        cs = ax.contour(lon, lat, L500['gh'] / 10, levels=np.arange(540, 600, 3), colors='blue', linewidths=1.0, transform=proj)
        ax.clabel(cs, fmt='%d', fontsize=6)
    ax.add_patch(plt.Rectangle((MAIN['lon_w'], MAIN['lat_s']), MAIN['lon_e'] - MAIN['lon_w'], MAIN['lat_n'] - MAIN['lat_s'],
                               fill=False, ec='red', lw=1.2, transform=proj))
    base_map(ax, box, f'Outer view: MSLP (grey, hPa), 500 hPa height (blue, dam), 850 hPa moisture flux - {tag}',
             footer(run, lead, valid, 'hPa; dam; g kg-1 m s-1', 'Red box: approved regional domain.'))
    return save(fig, f'{tag}_00_outer')


def sounding_figure(name, prof, samples, kin, tag, foot):
    P = np.array([l['p'] for l in prof]); T = np.array([l['t'] for l in prof])
    Td = np.array([np.nan if l['td'] is None else l['td'] for l in prof])
    fig = plt.figure(figsize=(10, 6.4))
    skew = SkewT(fig, rotation=45, subplot=(1, 2, 1))
    skew.plot(P, T, 'r', lw=1.6); skew.plot(P, Td, 'g', lw=1.6)
    for key, col in (('sb', 'k'), ('mu', 'm')):
        if samples and samples.get(key):
            s = np.array(samples[key], dtype=float)
            skew.plot(s[:, 0], s[:, 1], color=col, lw=1, ls='--', label=f'{key.upper()} parcel')
    ws = np.array([np.nan if l['ws'] is None else l['ws'] for l in prof]) / 3.6
    wd = np.array([np.nan if l['wd'] is None else l['wd'] for l in prof])
    u, v = mpcalc.wind_components(ws * units('m/s'), wd * units.deg)
    ok = np.isfinite(u.m)
    skew.plot_barbs(P[ok], u.to('knots')[ok], v.to('knots')[ok], length=6)
    skew.plot_dry_adiabats(lw=0.4, alpha=0.4); skew.plot_moist_adiabats(lw=0.4, alpha=0.4); skew.plot_mixing_lines(lw=0.4, alpha=0.4)
    skew.ax.set_ylim(1050, 100); skew.ax.set_xlim(-30, 45); skew.ax.legend(fontsize=7, loc='upper right')
    skew.ax.set_title(f'{name} - {tag}', fontsize=9, loc='left')
    ax2 = fig.add_subplot(1, 2, 2)
    z = np.array([l['z'] for l in prof], float); zagl = z - z[0]
    h = Hodograph(ax2, component_range=30); h.add_grid(increment=10)
    sel = ok & (zagl <= 10000)
    h.plot_colormapped(u.m[sel], v.m[sel], zagl[sel])
    if kin.get('bunkers'):
        b = kin['bunkers']
        for key, mk, lab in (('right', 'v', 'RM'), ('left', '^', 'LM'), ('mean', 's', '0-6 km mean')):
            ax2.plot(*b[key], mk, color='k', ms=6); ax2.annotate(lab, b[key], fontsize=7, xytext=(4, 4), textcoords='offset points')
    if kin.get('gfs_storm_motion'):
        ax2.plot(*kin['gfs_storm_motion'], 'x', color='red', ms=7); ax2.annotate('GFS USTM/VSTM', kin['gfs_storm_motion'], fontsize=6, color='red')
    ax2.set_xlabel('u (m/s)'); ax2.set_ylabel('v (m/s)')
    txt = '\n'.join(f'{k}: {v}' for k, v in kin.get('text', {}).items())
    ax2.text(0.02, 0.02, txt, transform=ax2.transAxes, fontsize=6.5, va='bottom', family='monospace',
             bbox=dict(fc='white', alpha=0.85, lw=0))
    ax2.set_title('Hodograph 0-10 km AGL (colour = height), m/s', fontsize=9, loc='left')
    fig.text(0.01, 0.005, foot, fontsize=6.2)
    return save(fig, f'{tag}_snd_{name}')


# ---------------- per run and valid time ----------------

def derive(run, k):
    sfc = surface(run, k)
    lv = {}
    for p in run.levels('t'):
        L = level_fields(run, k, p)
        if L and L['gh'] is not None and L['u'] is not None:
            lv[p] = L
    below = {p: (p >= sfc['sp'] - 5) for p in lv}
    lat, lon = run.lat, run.lon
    q2 = None
    if sfc['td2'] is not None:
        e = 6.112 * np.exp(17.67 * sfc['td2'] / (sfc['td2'] + 243.5)); q2 = EPS * e / (sfc['sp'] - (1 - EPS) * e)
    d = dict(sfc=sfc, lv=lv, below=below,
             div10=K.divergence(sfc['u10'], sfc['v10'], lat, lon),
             mfc2=K.flux_divergence(q2, sfc['u10'], sfc['v10'], lat, lon) if q2 is not None else None)
    if 500 in lv:
        d['vort500'] = K.vorticity(lv[500]['u'], lv[500]['v'], lat, lon)
    if 250 in lv:
        d['div250'] = K.divergence(lv[250]['u'], lv[250]['v'], lat, lon)
    if run.has('mucape'):
        d['provider_cape'] = (run.get(k, 'mucape'), 'ECMWF MUCAPE', None)
    elif run.has('cape'):
        mu = None
        for (sn, tl, lvl), name in run.idx.items():
            if sn == 'cape' and tl == 'pressureFromGroundLayer' and lvl in ('25500', '255'):
                mu = run.ds[name].values[k]
        cin = run.get(k, 'cin', 'surface')
        d['provider_cape'] = (mu if mu is not None else run.get(k, 'cape', 'surface'),
                              'GFS CAPE 255-0 hPa (most unstable)' if mu is not None else 'GFS surface CAPE', cin)
    return d


def validate_fields(run, k, d):
    """Own derivatives against the provider's spectral fields (ECMWF vo/d, GFS absolute vorticity)."""
    lat, lon = run.lat, run.lon
    jj, ii = crop_idx(lat, lon, MAIN)
    out = {}

    def cmp(own, prov, name):
        a, b = own[np.ix_(jj, ii)], prov[np.ix_(jj, ii)]
        m = np.isfinite(a) & np.isfinite(b)
        if m.sum() < 10:
            return
        out[name] = dict(r=round(float(np.corrcoef(a[m], b[m])[0, 1]), 3), rmse_1e5=round(float(np.sqrt(np.mean((a[m] - b[m]) ** 2))) * 1e5, 2),
                         provider_std_1e5=round(float(np.std(b[m])) * 1e5, 2), n=int(m.sum()))
    for p in (850, 500, 250):
        L = d['lv'].get(p)
        if not L:
            continue
        own_v = K.vorticity(L['u'], L['v'], lat, lon); own_d = K.divergence(L['u'], L['v'], lat, lon)
        if L['vo'] is not None:
            cmp(own_v, L['vo'], f'vorticity_{p}_vs_ECMWF_vo')
        if L['d'] is not None:
            cmp(own_d, L['d'], f'divergence_{p}_vs_ECMWF_d')
        if L['absv'] is not None:
            cmp(own_v, L['absv'] - K.coriolis(lat)[:, None], f'vorticity_{p}_vs_GFS_absv_minus_f')
    # terrain masking: levels at or below the model surface inside the regional domain
    out['below_ground_points'] = {str(p): int(d['below'][p][np.ix_(jj, ii)].sum()) for p in (1000, 975, 950, 925, 900, 850) if p in d['below']}
    out['orography'] = d['sfc']['orog_method']
    return out


def metpy_check(prof):
    """CAPE/CIN for the same model-level profile with MetPy (validation of the JS parcels on real model profiles)."""
    P = np.array([l['p'] for l in prof]) * units.hPa; T = np.array([l['t'] for l in prof]) * units.degC
    Td = np.array([np.nan if l['td'] is None else l['td'] for l in prof]) * units.degC
    ok = np.isfinite(Td.m)
    P, T, Td = P[ok], T[ok], Td[ok]
    try:
        sb = mpcalc.surface_based_cape_cin(P, T, Td)
        mu = mpcalc.most_unstable_cape_cin(P, T, Td)
        return dict(sb_cape=round(float(sb[0].m), 1), sb_cin=round(float(sb[1].m), 1), mu_cape=round(float(mu[0].m), 1), mu_cin=round(float(mu[1].m), 1))
    except Exception as e:  # noqa
        return dict(error=str(e)[:120])


def main():
    t0 = time.time()
    files = sorted(glob.glob(f'{IN}/*/*.nc'))
    runs = {}
    for f in files:
        r = Run(f); runs.setdefault(r.model, {})[r.init] = r
    report = dict(charts={}, soundings={}, validation={}, missing={}, runs_used={})
    only = os.environ.get('SYN_EVENTS')
    for day, label in EVENTS.items():
        if only and day not in only.split(','):
            continue
        D = dt.datetime.strptime(day, '%Y-%m-%d').replace(tzinfo=dt.timezone.utc)
        for model, rr in runs.items():
            # primary run: the latest run available before the morning of the event day (initialised by 18 UTC the day before)
            cands = [r for i, r in rr.items() if i <= D - dt.timedelta(hours=6)]
            if not cands:
                report['missing'][f'{day}/{model}'] = 'no run initialised by 18 UTC the day before'
                continue
            run = max(cands, key=lambda r: r.init)
            tag = f'{day}_{model}'
            report['runs_used'][tag] = f'{run.init:%Y-%m-%dT%HZ}'
            valid = D + dt.timedelta(hours=CHART_HOUR)
            k, lead = run.lead_index(valid)
            if k is None:
                report['missing'][tag] = f'lead {lead} h not preserved'
                continue
            d = derive(run, k)
            # gridded parcels over the regional domain
            jj, ii = crop_idx(run.lat, run.lon, MAIN)
            rows = [profile_row(run, k, j, i, d['sfc'], d['lv'], f'{j},{i}') for j in jj for i in ii]
            P = run_parcels(rows)
            g = lambda key, sub: np.array([[(P[f'{j},{i}'].get(key) or {}).get(sub, np.nan) if P[f'{j},{i}']['ok'] else np.nan for i in ii] for j in jj], float)
            d['grid_parcels'] = dict(mu_cape=g('mu', 'cape'), sb_cin=g('sb', 'cin'), ml_cin=g('ml', 'cin'))
            fs, miss = charts(run, k, lead, valid, tag, d)
            fs.insert(0, outer_chart(run, k, lead, valid, tag, d))
            report['charts'][tag] = fs
            if miss:
                report['missing'][tag] = miss
            report['validation'][tag] = validate_fields(run, k, d)
            # soundings at the three towns, 10/13/16 AEST
            for town, (la, lo) in TOWNS.items():
                j, i, gla, glo, dist = nearest(run.lat, run.lon, la, lo)
                for vh in VALID_HOURS:
                    v = D + dt.timedelta(hours=vh)
                    kk, ld = run.lead_index(v)
                    if kk is None:
                        continue
                    dd = d if kk == k else derive(run, kk)
                    row = profile_row(run, kk, j, i, dd['sfc'], dd['lv'], 'x')
                    res = run_parcels([row], samples=True)['x']
                    if not res['ok']:
                        report['soundings'][f'{tag}_{town}_{vh:02d}Z'] = dict(error=res['reason']); continue
                    prof = res['profile']
                    z = np.array([l['z'] for l in prof], float); zagl = z - z[0]
                    ws = np.array([np.nan if l['ws'] is None else l['ws'] for l in prof]) / 3.6
                    wd = np.array([np.nan if l['wd'] is None else l['wd'] for l in prof])
                    uu = -ws * np.sin(np.deg2rad(wd)); vv = -ws * np.cos(np.deg2rad(wd))
                    pp = np.array([l['p'] for l in prof], float)
                    m = np.isfinite(uu)
                    kin = {}
                    b = K.bunkers(pp[m], zagl[m], uu[m], vv[m])
                    if b:
                        kin['bunkers'] = {kx: [round(float(c), 1) for c in vx] for kx, vx in b.items()}
                    for depth in (1000, 3000, 6000):
                        s = K.bulk_shear(zagl[m], uu[m], vv[m], depth)
                        if s:
                            kin[f'shear_0_{depth // 1000}km_ms'] = round(float(np.hypot(*s)), 1)
                    us, vs = run.get(kk, 'ustm'), run.get(kk, 'vstm')
                    if us is not None and vs is not None:
                        kin['gfs_storm_motion'] = [round(float(us[j, i]), 1), round(float(vs[j, i]), 1)]
                    mp = metpy_check(prof)
                    summary = dict(grid_point=[gla, glo], distance_km=dist, valid_aest=f'{(v + AEST):%Y-%m-%d %H:%M}', lead_h=ld,
                                   p_sfc=res['p_sfc'], below_ground=res['below_ground'], sb=res['sb'], ml=res['ml'], mu=res['mu'],
                                   stable_layers=res['stable_layers'], convective_temperature=res['convective_temperature'],
                                   kinematics=kin, metpy=mp, profile=prof)
                    report['soundings'][f'{tag}_{town}_{vh:02d}Z'] = summary
                    if vh == CHART_HOUR:
                        kin['text'] = {'SB CAPE/CIN': f"{res['sb']['cape']}/{res['sb']['cin']}",
                                       'ML CAPE/CIN': f"{(res['ml'] or {}).get('cape')}/{(res['ml'] or {}).get('cin')}",
                                       'MU CAPE/CIN': f"{res['mu']['cape']}/{res['mu']['cin']}",
                                       'MetPy SB/MU CAPE': f"{mp.get('sb_cape')}/{mp.get('mu_cape')}",
                                       '0-6 km shear': f"{kin.get('shear_0_6km_ms')} m/s",
                                       'grid point': f'{gla:.2f},{glo:.2f} ({dist} km)'}
                        foot = footer(run, ld, v, 'C; m/s', f'Nearest grid point {gla:.2f}, {glo:.2f} ({dist} km from {town}); model levels only, levels below the surface removed.')
                        report['charts'][tag].append(sounding_figure(town, prof, res.get('samples'), kin, tag, foot))
            print(tag, 'done', round(time.time() - t0, 1), 's', flush=True)
    report['resources'] = dict(wall_seconds=round(time.time() - t0, 1))
    os.makedirs(OUT, exist_ok=True)
    json.dump(report, open(f'{OUT}/phase1-report.json', 'w'), indent=1, default=float)


if __name__ == '__main__':
    main()
