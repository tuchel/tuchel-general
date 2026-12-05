// Curated local places. Coordinates and outlines come from OpenStreetMap via Nominatim
// (snapshot in data/places.json, written by scripts/fetch-geo.mjs).
import raw from '../../../data/places.json';

type Raw = { lat: number; lon: number; displayName: string; osm: string; geometry?: { type: string; coordinates: any } };
export const rawPlaces = raw as unknown as Record<string, Raw>;

export interface Spot {
  id: string;
  n: number;
  name: string;
  de?: string;
  kind: string;
  blurb: string;
  access: string;
  lat: number;
  lon: number;
  osm: string;
}

const spotText: Omit<Spot, 'lat' | 'lon' | 'osm' | 'n'>[] = [
  { id: 'karpfenwinkel', name: 'Karpfenwinkel', de: 'Naturschutzgebiet Karpfenwinkel', kind: 'Reed bay and litter meadows',
    blurb: 'A sheltered bay north of Bernried with the broadest reed beds on this stretch of shore, backed by wet litter meadows. It is a nature reserve.',
    access: 'Watch from the shore path and stay out of the reeds and meadows, especially from March to July.' },
  { id: 'buchheim', name: 'Buchheim Museum & Höhenried', de: 'Buchheim Museum', kind: 'Parkland and lakeshore',
    blurb: 'The museum stands in the old Höhenried park north of the village: lawns, mature trees and a long lake frontage.',
    access: 'Public paths run through the park and along the shore.' },
  { id: 'steg', name: 'Bernried steamer jetty', de: 'Dampfersteg', kind: 'Open-water viewpoint',
    blurb: 'The landing stage reaches out into deep water and gives the widest view of the open lake from Bernried.',
    access: 'Open all year. In winter bring a telescope and something warm.' },
  { id: 'kloster', name: 'Monastery & village shore', de: 'Kloster Bernried', kind: 'Village, gardens and shore',
    blurb: 'The former Augustinian monastery and the church of St. Martin stand directly on the shore, among old trees, gardens and boathouses.',
    access: 'The shore promenade passes the monastery walls.' },
  { id: 'park', name: 'Bernrieder Park', de: 'Bernrieder Park', kind: 'Old oaks, beeches and natural shore',
    blurb: 'A lakeside landscape park south of the village: solitary veteran oaks and beeches over open meadow, with an unbuilt, tree-lined shore.',
    access: 'Open to walkers all year on marked paths.' },
  { id: 'bahnhof', name: 'Meadows by the station', de: 'Wiesen am Bahnhof', kind: 'Meadow and farmland',
    blurb: 'West of the railway the village gives way to open pasture, hay meadows and hedged fields.',
    access: 'Field tracks lead west from Bernried station.' },
  { id: 'filz', name: 'Bernrieder Filz', de: 'Naturschutzgebiet Bernrieder Filz', kind: 'Raised bog',
    blurb: 'A raised bog in the forest west of the village, a nature reserve. “Filz” is the local word for a bog with stunted pines.',
    access: 'Keep to the tracks; bog vegetation does not survive trampling.' },
  { id: 'nussberger', name: 'Nußberger Weiher', de: 'Nußberger Weiher', kind: 'Pond in open country',
    blurb: 'A pond among fields and woods southwest of Bernried, near the hamlet of Nußberg.',
    access: 'Reached by farm tracks.' },
  { id: 'seeseiten', name: 'Seeseiten shore', de: 'Seeseiten', kind: 'Forest and quiet shore',
    blurb: 'South of the park the shore runs on past the hamlet of Seeseiten, with mixed forest reaching down to the water.',
    access: 'The lakeside path between Bernried and Seeshaupt passes through.' },
  { id: 'seeshaupt', name: 'Seeshaupt bay', de: 'Seeshaupter Bucht', kind: 'Southern end of the lake',
    blurb: 'The shallow southern bay is one of the three areas where most of the lake\'s wintering waterbirds gather, and a noted place for loons and sea ducks in winter.',
    access: 'View from the harbor and the lakeside promenade.' },
  { id: 'stheinrich', name: 'St. Heinrich', de: 'Sankt Heinrich', kind: 'Shallow bay, east shore',
    blurb: 'A village on the southeastern shore, facing Bernried across the water, with shallow margins.',
    access: 'Public shore access in the village.' },
  { id: 'osterseen', name: 'Osterseen', de: 'Osterseen', kind: 'Moor lakes',
    blurb: 'A chain of small moor lakes south of Seeshaupt, set among fens, reed and wet woodland. The Großer Ostersee is the largest.',
    access: 'A circular path links the lakes.' },
];

// Seeshaupt bay is marked at the village's steamer jetty rather than at the municipality centroid, which lies inland.
const pick = (id: string) => rawPlaces[id === 'seeshaupt' ? 'stegSeeshaupt' : id];
export const spots: Spot[] = spotText.map((s, i) => ({ ...s, n: i + 1, lat: pick(s.id).lat, lon: pick(s.id).lon, osm: pick(s.id).osm }));
export const spotById = Object.fromEntries(spots.map((s) => [s.id, s]));

export const villages = [
  { id: 'bernried', name: 'Bernried', major: true }, { id: 'tutzing', name: 'Tutzing' }, { id: 'seeshaupt', name: 'Seeshaupt' },
  { id: 'stheinrich', name: 'St. Heinrich' }, { id: 'ambach', name: 'Ambach' }, { id: 'ammerland', name: 'Ammerland' }, { id: 'seeseiten', name: 'Seeseiten' },
].map((v) => ({ ...v, lat: pick(v.id).lat, lon: pick(v.id).lon }));
