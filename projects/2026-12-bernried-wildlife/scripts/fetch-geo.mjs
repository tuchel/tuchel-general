// Snapshot of map geometry and verified place coordinates.
//   Bavaria + German states: github.com/isellsoap/deutschlandGeoJSON (from BKG open data)
//   Rivers and lakes: Natural Earth 10m (public domain)
//   Places and local outlines: OpenStreetMap via Nominatim (ODbL)
import fs from 'node:fs/promises';
import path from 'node:path';
import { ROOT, WEB, DATA, getJson, download, writeJson, readJson, requireWeb } from './lib.mjs';

const shapefile = requireWeb('shapefile');
const AdmZip = requireWeb('adm-zip');

const round = (n, d = 4) => Number(n.toFixed(d));
function simplifyRing(pts, tol) {
  if (pts.length < 5) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let max = 0, idx = -1;
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
    for (let i = a + 1; i < b; i++) {
      const d = len < 1e-9 ? Math.hypot(pts[i][0] - ax, pts[i][1] - ay) : Math.abs(dy * pts[i][0] - dx * pts[i][1] + bx * ay - by * ax) / len;
      if (d > max) { max = d; idx = i; }
    }
    if (max > tol && idx > 0) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const simp = (ring, tol, d = 4) => simplifyRing(ring, tol).map(([x, y]) => [round(x, d), round(y, d)]);
const polys = (geom) => (geom.type === 'Polygon' ? [geom.coordinates] : geom.type === 'MultiPolygon' ? geom.coordinates : []);
const lines = (geom) => (geom.type === 'LineString' ? [geom.coordinates] : geom.type === 'MultiLineString' ? geom.coordinates : []);

// ---------- Bavaria and neighbours ----------
const BBOX = [7.6, 46.3, 15.2, 51.4]; // generous frame around Bavaria
const inBox = ([x, y]) => x >= BBOX[0] && x <= BBOX[2] && y >= BBOX[1] && y <= BBOX[3];

const statesFile = await download('https://raw.githubusercontent.com/isellsoap/deutschlandGeoJSON/main/2_bundeslaender/3_mittel.geo.json', 'geo/bundeslaender.json');
const states = JSON.parse(await fs.readFile(statesFile, 'utf8'));
const bav = states.features.find((f) => /Bayern/.test(f.properties.name ?? f.properties.NAME_1 ?? ''));
if (!bav) throw new Error('Bayern not found');
const bavaria = polys(bav.geometry).map((p) => p.map((r) => simp(r, 0.004))).filter((p) => p[0].length > 8);
const otherStates = states.features.filter((f) => f !== bav)
  .flatMap((f) => polys(f.geometry).map((p) => simp(p[0], 0.01, 3)))
  .filter((r) => r.length > 6 && r.some(inBox));

const worldFile = await download('https://cdn.jsdelivr.net/npm/world-atlas@2/countries-50m.json', 'geo/countries-50m.json');
const topo = JSON.parse(await fs.readFile(worldFile, 'utf8'));
// Minimal TopoJSON decode (arcs are delta-encoded and quantised).
function decodeArc(i) {
  const arc = topo.arcs[i < 0 ? ~i : i]; const { scale, translate } = topo.transform;
  let x = 0, y = 0; const out = arc.map(([dx, dy]) => { x += dx; y += dy; return [x * scale[0] + translate[0], y * scale[1] + translate[1]]; });
  return i < 0 ? out.reverse() : out;
}
const ringOf = (arcs) => arcs.flatMap((a, k) => { const pts = decodeArc(a); return k ? pts.slice(1) : pts; });
const wanted = new Set(['Austria', 'Czechia', 'Switzerland', 'Italy', 'Liechtenstein', 'France']);
const countries = [];
for (const g of topo.objects.countries.geometries) {
  if (!wanted.has(g.properties.name)) continue;
  const ps = g.type === 'Polygon' ? [g.arcs] : g.arcs;
  for (const p of ps) { const r = simp(ringOf(p[0]), 0.01, 3); if (r.some(inBox)) countries.push({ name: g.properties.name, ring: r }); }
}

async function naturalEarth(name) {
  const zipPath = await download(`https://naciscdn.org/naturalearth/10m/physical/${name}.zip`, `geo/${name}.zip`);
  const zip = new AdmZip(zipPath);
  const shp = zip.getEntry(`${name}.shp`).getData(); const dbf = zip.getEntry(`${name}.dbf`).getData();
  const src = await shapefile.open(shp, dbf, { encoding: 'utf-8' }); const feats = [];
  for (;;) { const r = await src.read(); if (r.done) break; feats.push(r.value); }
  return feats;
}
const riverNames = /^(Donau|Danube|Isar|Inn|Main|Lech|Salzach|Altm[uü]hl|Regen|Naab|Iller|Rhein|Rhine|Neckar|Elbe|Vltava|Saale|Amper|Loisach|W[oö]rnitz|Regnitz|Pegnitz|Tauber)$/i;
const rivers = [];
for (const src of ['ne_10m_rivers_lake_centerlines', 'ne_10m_rivers_europe']) {
  for (const f of await naturalEarth(src)) {
    if (!f.geometry) continue;
    const name = f.properties.name ?? f.properties.NAME ?? f.properties.name_en ?? '';
    for (const l of lines(f.geometry)) {
      if (!l.some(inBox)) continue;
      rivers.push({ name, major: riverNames.test(name) && /Donau|Danube|Main|Inn|Isar|Rh/i.test(name), line: simp(l, 0.006, 3) });
    }
  }
}
const lakes = [];
for (const src of ['ne_10m_lakes', 'ne_10m_lakes_europe']) {
  for (const f of await naturalEarth(src)) {
    if (!f.geometry) continue;
    for (const p of polys(f.geometry)) if (p[0].some(inBox)) lakes.push({ name: f.properties.name ?? '', ring: simp(p[0], 0.002, 3) });
  }
}

// ---------- Places (Nominatim) ----------
const placeQueries = {
  // Bavaria map labels
  muenchen: { q: 'München, Bayern', label: 'Munich', kind: 'city' },
  nuernberg: { q: 'Nürnberg, Bayern', label: 'Nuremberg', kind: 'city' },
  augsburg: { q: 'Augsburg, Bayern', label: 'Augsburg', kind: 'city' },
  regensburg: { q: 'Regensburg, Bayern', label: 'Regensburg', kind: 'city' },
  wuerzburg: { q: 'Würzburg, Bayern', label: 'Würzburg', kind: 'city' },
  passau: { q: 'Passau, Bayern', label: 'Passau', kind: 'city' },
  ingolstadt: { q: 'Ingolstadt, Bayern', label: 'Ingolstadt', kind: 'city' },
  garmisch: { q: 'Garmisch-Partenkirchen, Bayern', label: 'Garmisch', kind: 'city' },
  // Local map
  bernried: { q: 'Bernried am Starnberger See', kind: 'village' },
  kloster: { q: 'St. Martin, Bernried am Starnberger See', kind: 'spot' },
  bahnhof: { q: 'Bahnhof Bernried', kind: 'spot' },
  nussberger: { q: 'Nußberger Weiher', kind: 'spot' },
  bahnhofSeeshaupt: { q: 'Bahnhof Seeshaupt', kind: 'rail' },
  bahnhofTutzing: { q: 'Bahnhof Tutzing', kind: 'rail' },
  ostersee2: { q: 'Fohnsee, Iffeldorf', kind: 'water', polygon: true },
  muensing: { q: 'Münsing', kind: 'village' },
  stegSeeshaupt: { q: 'Dampfersteg Seeshaupt', kind: 'spot' },
  park: { q: 'Bernrieder Park, Bernried am Starnberger See', kind: 'spot', polygon: true },
  buchheim: { q: 'Buchheim Museum, Bernried am Starnberger See', kind: 'spot' },
  steg: { q: 'Dampfersteg Bernried', kind: 'spot' },
  hoehenried: { q: 'Höhenried, Bernried am Starnberger See', kind: 'spot' },
  karpfenwinkel: { q: 'Karpfenwinkel, Tutzing', kind: 'spot', polygon: true },
  filz: { q: 'Bernrieder Filz', kind: 'spot', polygon: true },
  seeshaupt: { q: 'Seeshaupt', kind: 'village' },
  stheinrich: { q: 'Sankt Heinrich, Münsing', kind: 'village' },
  osterseen: { q: 'Großer Ostersee', kind: 'spot', polygon: true },
  tutzing: { q: 'Tutzing', kind: 'village' },
  seeseiten: { q: 'Seeseiten, Seeshaupt', kind: 'village' },
  ambach: { q: 'Ambach, Münsing', kind: 'village' },
  ammerland: { q: 'Ammerland, Münsing', kind: 'village' },
  roseninsel: { q: 'Roseninsel, Feldafing', kind: 'spot' },
  starnberg: { q: 'Starnberg', kind: 'village' },
  see: { q: 'Starnberger See', kind: 'lake', polygon: true },
};
const placesFile = path.join(DATA, 'places.json');
const places = await readJson(placesFile, {});
for (const [id, spec] of Object.entries(placeQueries)) {
  if (places[id]?.query === spec.q) continue;
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=3&countrycodes=de&q=${encodeURIComponent(spec.q)}${spec.polygon ? '&polygon_geojson=1&polygon_threshold=0.0002' : ''}`;
  const res = await getJson(url);
  const hit = spec.polygon ? res.find((r) => r.geojson && r.geojson.type !== 'Point') ?? res[0] : res[0];
  if (!hit) { console.warn('NOT FOUND', id, spec.q); continue; }
  places[id] = {
    query: spec.q, kind: spec.kind, label: spec.label, lat: round(+hit.lat, 5), lon: round(+hit.lon, 5),
    displayName: hit.display_name, osm: `${hit.osm_type}/${hit.osm_id}`, category: `${hit.category}/${hit.type}`,
    geometry: spec.polygon && hit.geojson && hit.geojson.type !== 'Point' ? hit.geojson : undefined,
  };
  console.log(id, places[id].lat, places[id].lon, places[id].category, '|', hit.display_name.slice(0, 70), hit.geojson?.type ?? '');
}
await writeJson(placesFile, places);

await writeJson(path.join(WEB, 'src/data/geo.json'), { bbox: BBOX, bavaria, otherStates, countries, rivers, lakes });
console.log('bavaria rings', bavaria.length, 'points', bavaria.flat(2).length, '| states', otherStates.length, '| countries', countries.length, '| rivers', rivers.length, '| lakes', lakes.map((l) => l.name).join(', '));
