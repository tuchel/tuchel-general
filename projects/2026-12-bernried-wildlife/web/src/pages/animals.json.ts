import { neighbors } from '../lib/neighbors';
/** Search rows: id, English, German, scientific, group, commonness, months at home as bits 1 to 12. */
export async function GET() {
  const rows = (await neighbors()).map((s) => [s.id, s.names.en, s.names.de, s.names.scientific, s.group, s.band, s.phenology.present.reduce((a, m) => a | (1 << m), 0)]);
  return new Response(JSON.stringify(rows), { headers: { 'content-type': 'application/json' } });
}
