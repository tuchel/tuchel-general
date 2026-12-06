// Snapshot of GBIF occurrence data per species:
//   - density grid over Bavaria (GBIF v2 map tiles, square bins, clipped to the state outline)
//   - records per month in Bavaria and within 8 km of Bernried
// Output: web/public/data/occ/<id>.json (grid) and web/src/data/occurrence-summary.json
import path from 'node:path';
import { WEB, loadSpecies, getJson, politeFetch, writeJson, readJson, requireWeb } from './lib.mjs';

const { VectorTile } = requireWeb('@mapbox/vector-tile');
const { PbfReader } = requireWeb('pbf');

const Z = 7, SQUARE = 128, EXTENT = 4096;
const YEARS = '2000,2026';
const BERNRIED = { lat: 47.86787, lon: 11.29318, radiusKm: 12 };
const geo = await readJson(path.join(WEB, 'src/data/geo.json'));
const ring = geo.bavaria[0][0];
const inBavaria = (x, y) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
const lon2x = (lon) => ((lon + 180) / 360) * 2 ** Z;
const lat2y = (lat) => ((1 - Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** Z;
const x2lon = (x) => (x / 2 ** Z) * 360 - 180;
const y2lat = (y) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** Z))) * 180) / Math.PI;
const [w, s, e, n] = [8.9, 47.2, 13.9, 50.6];
const tiles = [];
for (let x = Math.floor(lon2x(w)); x <= Math.floor(lon2x(e)); x++) for (let y = Math.floor(lat2y(n)); y <= Math.floor(lat2y(s)); y++) tiles.push([x, y]);

const monthCounts = (facets) => {
  const out = Array(12).fill(0);
  for (const c of facets?.[0]?.counts ?? []) out[Number(c.name) - 1] = c.count;
  return out;
};

const summaryFile = path.join(WEB, 'src/data/occurrence-summary.json');
const summary = await readJson(summaryFile, {});
const only = process.argv[2];
// LOCAL_ONLY=1 refreshes just the records near Bernried (one request per species), keeping the Bavaria grids.
if (process.env.LOCAL_ONLY) {
  for (const sp of await loadSpecies()) {
    const s = summary[sp.id]; if (!s || (only && sp.id !== only)) continue;
    const loc = await getJson(`https://api.gbif.org/v1/occurrence/search?taxonKey=${s.gbifKey}&geoDistance=${BERNRIED.lat},${BERNRIED.lon},${BERNRIED.radiusKm}km&year=${YEARS}&facet=month&facetLimit=12&limit=0`);
    s.local = { records: loc.count, byMonth: monthCounts(loc.facets), radiusKm: BERNRIED.radiusKm };
    console.log(sp.id.padEnd(28), String(loc.count).padStart(6), 'local');
  }
  summary._meta = { ...summary._meta, centre: BERNRIED };
  await writeJson(summaryFile, summary);
  process.exit(0);
}
for (const sp of await loadSpecies()) {
  if (only && sp.id !== only) continue;
  if (summary[sp.id] && !process.env.REFRESH) continue;
  const match = await getJson(`https://api.gbif.org/v1/species/match?name=${encodeURIComponent(sp.names.scientific)}&kingdom=${sp.taxonomy.kingdom}`);
  const key = match.usageKey;
  if (!key) { console.warn('no GBIF match', sp.id); continue; }
  const cells = [];
  let max = 0;
  for (const [tx, ty] of tiles) {
    const res = await politeFetch(`https://api.gbif.org/v2/map/occurrence/density/${Z}/${tx}/${ty}.mvt?taxonKey=${key}&bin=square&squareSize=${SQUARE}&year=${YEARS}`);
    if (!res.ok) continue;
    const buf = Buffer.from(await res.arrayBuffer());
    if (!buf.length) continue;
    const layer = new VectorTile(new PbfReader(buf)).layers.occurrence;
    if (!layer) continue;
    for (let i = 0; i < layer.length; i++) {
      const f = layer.feature(i);
      const g = f.loadGeometry()[0];
      const xs = g.map((p) => p.x), ys = g.map((p) => p.y);
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
      if (cx < 0 || cy < 0 || cx >= EXTENT || cy >= EXTENT) continue; // tile buffer
      const lon = x2lon(tx + cx / EXTENT), lat = y2lat(ty + cy / EXTENT);
      if (!inBavaria(lon, lat)) continue;
      const total = f.properties.total;
      max = Math.max(max, total);
      cells.push([Number(lon.toFixed(4)), Number(lat.toFixed(4)), total]);
    }
  }
  const bav = await getJson(`https://api.gbif.org/v1/occurrence/search?taxonKey=${key}&gadmGid=DEU.2_1&year=${YEARS}&facet=month&facetLimit=12&limit=0`);
  const loc = await getJson(`https://api.gbif.org/v1/occurrence/search?taxonKey=${key}&geoDistance=${BERNRIED.lat},${BERNRIED.lon},${BERNRIED.radiusKm}km&year=${YEARS}&facet=month&facetLimit=12&limit=0`);
  await writeJson(path.join(WEB, `public/data/occ/${sp.id}.json`), { cellDeg: Number(((360 / 2 ** Z) * (SQUARE / EXTENT)).toFixed(5)), max, cells });
  summary[sp.id] = {
    gbifKey: key, gbifName: match.scientificName,
    bavaria: { records: bav.count, byMonth: monthCounts(bav.facets), cells: cells.length },
    local: { records: loc.count, byMonth: monthCounts(loc.facets), radiusKm: BERNRIED.radiusKm },
  };
  summary._meta = { snapshot: new Date().toISOString().slice(0, 10), years: YEARS, source: 'GBIF.org occurrence search and map API', centre: BERNRIED };
  await writeJson(summaryFile, summary);
  console.log(sp.id.padEnd(28), String(bav.count).padStart(7), 'Bavaria', String(cells.length).padStart(5), 'cells', String(loc.count).padStart(6), 'local');
}
