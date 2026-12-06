// The search index, fetched the first time the search dialog opens.
import { allSpecies, src } from '../lib/site';
export async function GET() {
  const species = await allSpecies();
  return new Response(JSON.stringify(species.map((s) => ({ id: s.id, en: s.names.en, de: s.names.de, lit: s.names.deLiteral ?? '', sci: s.names.scientific, fam: s.taxonomy.familyCommon, img: s.photos[0] ? src(s.photos[0], 350) : '' }))), { headers: { 'content-type': 'application/json' } });
}
