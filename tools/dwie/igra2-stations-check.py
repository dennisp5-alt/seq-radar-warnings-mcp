"""Cross-checks the IGRA2 station list against the stored soundings (no network). Writes docs/dwie/soundings/STATIONS.json.
Usage: python3 -I tools/dwie/igra2-stations-check.py"""
import json, math
F = 'docs/dwie/soundings/igra2-stations-20270101T0754Z/igra2-station-list.txt'
V = json.load(open('docs/dwie/soundings/igra2-20270101T0341Z/VERIFICATION.json'))['stations']
rows, skipped = {}, []
for n, l in enumerate(open(F), 1):
    sid = l[0:11].strip()
    if not sid or not l[12:20].strip():
        skipped.append({'line': n, 'text': l.rstrip('\n').strip()}); continue
    rows[sid] = dict(id=sid, lat=float(l[12:20]), lon=float(l[21:30]), elev_m=float(l[31:37]), state=l[38:40].strip(), name=l[41:71].strip(),
                     first_year=int(l[72:76]), last_year=int(l[77:81]), n_obs=int(l[82:88]))
def km(a, b, c, e):
    p = math.radians
    return 2 * 6371 * math.asin(math.sqrt(math.sin(p(c - a) / 2) ** 2 + math.cos(p(a)) * math.cos(p(c)) * math.sin(p(e - b) / 2) ** 2))
out = {'source': 'docs/dwie/soundings/igra2-stations-20270101T0754Z/SOURCE.json', 'lines_parsed': len(rows), 'lines_skipped': skipped, 'stations': {}}
for sid in ['ASM00094578', 'ASM00094510']:
    r, v = rows[sid], V[sid]
    est = v['heights']['station_elevation_estimate_m']
    out['stations'][sid] = {'station_list': r, 'data_header_coordinates': v['coordinates'],
        'coordinates_match': all(abs(float(c.split(',')[0]) - r['lat']) < 0.001 and abs(float(c.split(',')[1]) - r['lon']) < 0.001 for c in v['coordinates']),
        'hypsometric_elevation_estimate_m': est, 'estimate_minus_listed_m': round(est['median'] - r['elev_m'], 1), 'last_sounding_examined': v['last_nominal']}
out['stations_within_400_km_of_brisbane'] = sorted([dict(id=k, name=r['name'], km=round(km(-27.3917, 153.1292, r['lat'], r['lon'])), first=r['first_year'], last=r['last_year'])
    for k, r in rows.items() if km(-27.3917, 153.1292, r['lat'], r['lon']) < 400], key=lambda x: x['km'])
out['brisbane_gap'] = ('The station list (last modified 28 Dec 2026) still gives BRISBANE AERO ASM00094578 a last year of 2026, and no other station within 400 km '
    'offers a replacement identifier, so the gap after 30 Jul 2026 is not an identifier change inside IGRA2. Whether soundings stopped, were not '
    'transmitted, or are not yet ingested by NCEI cannot be determined from IGRA2; the Bureau\'s own upper-air records would be needed.')
json.dump(out, open('docs/dwie/soundings/STATIONS.json', 'w'), indent=1)
print(json.dumps(out, indent=1))
