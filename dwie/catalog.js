// Phase 6.1: investigation place and region catalog. Coordinates come only from existing registries:
// the DWIE place registry (dwie/adapters.js) and the BOM Queensland forecast-town list (places-data.js). Regions are
// either named sets of those towns (membership rules stated) or analysis domains (approximate boxes for gridded or
// tropical work, labelled as such, never presented as official boundaries). Unknown names are refused, never guessed.
import { PLACES as DWIE_PLACES } from './adapters.js';
import { QLD_TOWNS, QLD_DISTRICTS } from './towns.js';
import { OFFSHORE_POINTS } from './targets.js';

export const CATALOG_VERSION = 'catalog-1';
const norm = (s) => String(s ?? '').trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
const town = (t) => ({ id: `q:${t[0]}`, name: t[1], lat: t[2], lon: t[3], coords_from: 'BOM Queensland forecast-town list (places-data.js, snapshot dwie/towns.js)', district: QLD_DISTRICTS[t[5]] ?? null, district_aac: t[5] });
const dwie = (id) => ({ id, name: id.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()), lat: DWIE_PLACES[id][0], lon: DWIE_PLACES[id][1], coords_from: 'DWIE place registry (dwie/adapters.js)' });

/** Resolve a single place by DWIE id/name or BOM town name. Returns {place} or {problem}. */
export function resolvePlace(q) {
  const n = norm(q);
  const d = Object.keys(DWIE_PLACES).find(id => norm(id) === n);
  if (d) return { place: dwie(d) };
  const t = QLD_TOWNS.find(t => norm(t[0]) === n || norm(t[1]) === n || `q:${t[0]}` === String(q));
  if (t) return { place: town(t) };
  return { place: null, problem: `${q}: not in the DWIE place registry or the BOM Queensland town list; supply its coordinates and source (coordinates are not guessed)` };
}

const byDistrict = (...aacs) => QLD_TOWNS.filter(t => aacs.includes(t[5])).map(town);
const named = (...ids) => ids.map(id => DWIE_PLACES[id] ? dwie(id) : town(QLD_TOWNS.find(t => t[0] === id)));
const inBox = (b) => ([lat, lon]) => lat <= b.north && lat >= b.south && lon >= b.west && lon <= b.east;
const ARCHIVE_CROP = { north: -10, south: -40, west: 135, east: 165 };
const domain = (name, box, extra = {}) => ({ name, kind: 'analysis domain', box, members: [], definition: 'approximate analysis box (catalog-1); not an official boundary', ...extra,
  coverage: box.west < ARCHIVE_CROP.west || box.east > ARCHIVE_CROP.east || box.north > ARCHIVE_CROP.north || box.south < ARCHIVE_CROP.south ? 'partly outside the 10–40 °S, 135–165 °E archive crop' : 'inside the archive crop',
  offshore_points: Object.entries(OFFSHORE_POINTS).filter(([, p]) => inBox(box)(p)).map(([k]) => k) });

export const REGIONS = Object.freeze({
  darling_downs: { name: 'Darling Downs', kind: 'town set', definition: 'BOM forecast towns of the Darling Downs and Granite Belt district', members: byDistrict('QLD_PW013') },
  lockyer_valley: { name: 'Lockyer Valley', kind: 'town set', definition: 'named BOM forecast towns: Gatton, Laidley', members: named('gatton', 'laidley') },
  sunshine_coast: { name: 'Sunshine Coast', kind: 'town set', definition: 'named: Maroochydore, Nambour, Caloundra (BOM) and Mooloolah Valley (DWIE)', members: named('maroochydore', 'nambour', 'caloundra', 'mooloolah_valley') },
  northern_seq: { name: 'Northern Southeast Queensland', kind: 'town set', definition: 'BOM Southeast Coast district towns north of 27.0 °S', members: byDistrict('QLD_PW015').filter(p => p.lat > -27.0) },
  northern_queensland: { name: 'Northern Queensland', kind: 'town set', definition: 'BOM districts North Tropical Coast and Tablelands, Herbert and Lower Burdekin, Northern Goldfields and Upper Flinders, Central Coast and Whitsundays', members: byDistrict('QLD_PW004', 'QLD_PW005', 'QLD_PW003', 'QLD_PW006') },
  cape_york: { name: 'Cape York', kind: 'town set', definition: 'BOM Peninsula district towns', members: byDistrict('QLD_PW001') },
  gulf_of_carpentaria: domain('Gulf of Carpentaria', { north: -10.7, south: -17.8, west: 135.5, east: 141.9 }, { members: byDistrict('QLD_PW002'), member_note: 'BOM Gulf Country district towns (land side)' }),
  coral_sea: domain('Coral Sea', { north: -10, south: -25, west: 146, east: 160 }),
  northern_nsw: domain('Northern New South Wales', { north: -28.2, south: -29.8, west: 152.0, east: 153.7 }, { member_note: 'no New South Wales towns in the registries; gridded or supplied coordinates only' }),
  northern_australia: domain('Northern Australia (east of 135 °E)', { north: -10, south: -20, west: 135, east: 146 }),
  southwest_pacific: domain('Southwest Pacific (west of 165 °E)', { north: -10, south: -40, west: 155, east: 165 }),
});

export function resolveRegion(q) {
  const n = norm(q);
  const id = Object.keys(REGIONS).find(k => norm(k) === n || norm(REGIONS[k].name) === n);
  return id ? { region: { id, ...REGIONS[id] } } : { region: null, problem: `${q}: not a catalogued region` };
}

/** Everything the location control can offer, with the reason any listed name is not available. */
export function locationOptions(requested = []) {
  const out = { places: [], regions: [], refused: [] };
  for (const q of requested) {
    const r = resolveRegion(q); if (r.region) { out.regions.push({ id: r.region.id, name: r.region.name, kind: r.region.kind, members: r.region.members.length, definition: r.region.definition }); continue; }
    const p = resolvePlace(q); if (p.place) out.places.push(p.place); else out.refused.push({ name: q, reason: p.problem });
  }
  return out;
}
