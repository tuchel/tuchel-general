// Lists every bird species with GBIF records within 12 km of Bernried since 2000, with record counts,
// and marks which ones the journal covers and at which tier. This is the list the species were chosen from.
// Usage: node scripts/local-species.mjs [minRecords]
import { getJson, loadSpecies } from './lib.mjs';

const CENTRE = { lat: 47.86787, lon: 11.29318, radiusKm: 12 };
const min = Number(process.argv[2] ?? 1);
const q = `classKey=212&geoDistance=${CENTRE.lat},${CENTRE.lon},${CENTRE.radiusKm}km&year=2000,2026`;
const facets = (await getJson(`https://api.gbif.org/v1/occurrence/search?${q}&facet=speciesKey&facetLimit=500&limit=0`)).facets[0].counts;
const species = await loadSpecies();
const byKey = new Map();
for (const s of species) {
  const m = await getJson(`https://api.gbif.org/v1/species/match?name=${encodeURIComponent(s.names.scientific)}&kingdom=Animalia`);
  byKey.set(m.speciesKey ?? m.usageKey, s);
}
const rows = [];
for (const f of facets) {
  if (f.count < min) continue;
  const t = await getJson(`https://api.gbif.org/v1/species/${f.name}`);
  const s = byKey.get(Number(f.name));
  rows.push([f.count, t.canonicalName ?? t.scientificName ?? String(f.name), s ? `${s.tier ?? 'full'}  ${s.id}` : '-']);
}
for (const [n, name, tier] of rows) console.log(String(n).padStart(6), name.padEnd(32), tier);
const covered = rows.filter((r) => r[2] !== '-').length;
console.log(`\n${rows.length} species with at least ${min} record(s); ${covered} in the journal.`);
