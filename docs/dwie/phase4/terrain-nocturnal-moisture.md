# Phase 4E — terrain, nocturnal and GFS moisture research (exploratory)

`terrain-day-1` is unchanged (SHA-256 `55c64aa3bf2e6bf030df5ddded35165af1c39637dfaba969244126f0e783ea5f`, frozen 14 Dec). No night or dew-point terrain correction was introduced; no GFS correction or weighting penalty was introduced. Development period only (15 Nov – 10 Dec); 11 Dec and the hold-out are excluded by `dwie/periods.js` or the same `LAST_VALID` boundary.

## Night (1 am and 4 am AEST, IFS archive profiles, 200 per station)

| Station | Model surface inversion | Most-unstable parcel elevated | Elevated MU CAPE ≥ 250 J/kg | SB CAPE < 50 J/kg | 850 hPa wind ≥ 45 km/h |
| --- | --- | --- | --- | --- | --- |
| Toowoomba | 45 % | 88 % | 17 % | 83 % | 10 % |
| Warwick | 28 % | 81 % | 18 % | 84 % | 10 % |
| Dalby | 35 % | 66 % | 12 % | 74 % | 5 % |
| Gatton | 25 % | 87 % | 17 % | 84 % | 2 % |
| Amberley | 22 % | 74 % | 17 % | 79 % | 1 % |
| Nambour | 19 % | 31 % | 17 % | 79 % | 1 % |
| Brisbane | 2 % | 9 % | 3 % | 53 % | 2 % |

At night inland, surface-based instability is almost always absent while an elevated parcel is the most unstable one; about one night in six has ≥ 250 J/kg of elevated CAPE. Night storm assessment must therefore use elevated (MU) parcels and the low-level jet, not daytime surface-based initiation. GFS night profiles are too few in this archive (4 per station) to compare. This is model behaviour, not verified against night observations.

## GFS daytime dew-point bias — new strata (2,204 matched points)

| Stratum | Bias °C |
| --- | --- |
| GFS's own diagnosed boundary layer < 1,500 m | −1.84 (n 288) |
| 1,500–2,200 m | −2.61 (n 253) |
| ≥ 2,200 m | **−3.81** (n 110) |
| Coastal stations | −1.72 (n 655) |
| Inland stations | −2.40 (n 1,549) |
| Model 850 hPa wind onshore NE–SE | −2.10 (n 966) |
| Model 850 hPa wind westerly | −2.30 (n 698) |

At the same station and time, GFS's diagnosed boundary layer is deeper than IFS's in 79 % of 306 matched cases (median +312 m). The dry bias grows with GFS's own mixing depth and is larger inland. Together with Phase 3 (bias present from the first hours, largest when GFS is also too warm), the over-deep-mixing hypothesis is strengthened, but **causation is not proven**: deep mixing also happens on genuinely hot, dry days, and the observed boundary-layer depth is not measured here.
