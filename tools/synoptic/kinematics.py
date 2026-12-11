"""Horizontal derivatives on the native latitude-longitude grid and sounding kinematics (shear, Bunkers motion).

Derivatives use the physical distances of a sphere of radius A at each latitude (dx = A cos(lat) dlon, dy = A dlat),
second-order centred differences in the interior (one-sided at the edge), and the metric terms of spherical
coordinates. Values within EDGE points of the box edge are set to NaN so edge differences never reach a chart.
Nothing is interpolated: results stay on the model's own grid.
"""
import numpy as np

A = 6371229.0          # Earth radius used by ECMWF and MetPy's default (m)
OMEGA = 7.292e-5
EDGE = 2               # boundary margin (grid points) blanked after differencing


def _d(field, lat, lon):
    lat_r, lon_r = np.deg2rad(lat), np.deg2rad(lon)
    dfdy = np.gradient(field, lat_r, axis=-2) / A
    dfdx = np.gradient(field, lon_r, axis=-1) / (A * np.cos(lat_r)[:, None])
    return dfdx, dfdy


def _blank(f):
    f = f.copy()
    f[..., :EDGE, :] = np.nan; f[..., -EDGE:, :] = np.nan
    f[..., :, :EDGE] = np.nan; f[..., :, -EDGE:] = np.nan
    return f


def vorticity(u, v, lat, lon):
    """Relative vorticity (s-1): dv/dx - du/dy + u tan(lat)/A."""
    dvdx, _ = _d(v, lat, lon)
    _, dudy = _d(u, lat, lon)
    return _blank(dvdx - dudy + u * np.tan(np.deg2rad(lat))[:, None] / A)


def divergence(u, v, lat, lon):
    """Horizontal divergence (s-1): du/dx + dv/dy - v tan(lat)/A."""
    dudx, _ = _d(u, lat, lon)
    _, dvdy = _d(v, lat, lon)
    return _blank(dudx + dvdy - v * np.tan(np.deg2rad(lat))[:, None] / A)


def flux_divergence(s, u, v, lat, lon):
    """Divergence of the flux s*V; its negative is flux convergence (e.g. moisture-flux convergence)."""
    return divergence(s * u, s * v, lat, lon)


def advection(s, u, v, lat, lon):
    """-V . grad(s)."""
    dsdx, dsdy = _d(s, lat, lon)
    return _blank(-(u * dsdx + v * dsdy))


def coriolis(lat):
    return 2 * OMEGA * np.sin(np.deg2rad(lat))


# ---------------- sounding kinematics ----------------

def _interp_z(z, f, zi):
    return np.interp(zi, z, f, left=np.nan, right=np.nan)


def layer_mean_wind(p, z_agl, u, v, z_bot, z_top, n=200):
    """Pressure-weighted mean wind over a height layer (as MetPy's weighted_continuous_average): the profile is
    interpolated linearly in height onto n points and integrated with the trapezoid rule in pressure."""
    zi = np.linspace(z_bot, z_top, n)
    pi = np.exp(_interp_z(z_agl, np.log(p), zi))
    ui, vi = _interp_z(z_agl, u, zi), _interp_z(z_agl, v, zi)
    if np.isnan(ui).any() or np.isnan(pi).any():
        return None
    w = np.trapezoid(np.ones_like(pi), pi)
    return np.trapezoid(ui, pi) / w, np.trapezoid(vi, pi) / w


def bulk_shear(z_agl, u, v, z_top):
    ut, vt = _interp_z(z_agl, u, z_top), _interp_z(z_agl, v, z_top)
    if np.isnan(ut):
        return None
    return ut - u[0], vt - v[0]


def bunkers(p, z_agl, u, v, deviation=7.5):
    """Bunkers et al. (2000) right- and left-moving supercell motion and the 0-6 km mean wind (m/s).
    Shear vector from the 0-500 m mean wind to the 5.5-6 km mean wind (MetPy's convention). Needs data to 6 km."""
    if z_agl[-1] < 6000:
        return None
    mean = layer_mean_wind(p, z_agl, u, v, 0, 6000)
    low = layer_mean_wind(p, z_agl, u, v, 0, 500)
    high = layer_mean_wind(p, z_agl, u, v, 5500, 6000)
    if None in (mean, low, high):
        return None
    su, sv = high[0] - low[0], high[1] - low[1]
    mag = np.hypot(su, sv)
    if mag == 0:
        return dict(right=mean, left=mean, mean=mean)
    # Southern-hemisphere storms: the 'right' mover deviates to the right of the shear in both hemispheres by
    # definition; the left mover is the favoured supercell in the southern hemisphere.
    du, dv = deviation * sv / mag, -deviation * su / mag
    return dict(right=(mean[0] + du, mean[1] + dv), left=(mean[0] - du, mean[1] - dv), mean=mean)
