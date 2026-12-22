// The lake and its places in one flat projection, shared by the map page and the portraits.
import places from '../../../data/places.json';
const P = places as any;
const LON0 = 11.225, LON1 = 11.375, LAT0 = 47.765, LAT1 = 48.005, K = Math.cos((47.88 * Math.PI) / 180);
export const LW = 600, LH = Math.round((LW * (LAT1 - LAT0)) / ((LON1 - LON0) * K));
export const at = (lon: number, lat: number): [number, number] => [((lon - LON0) / (LON1 - LON0)) * LW, ((LAT1 - lat) / (LAT1 - LAT0)) * LH];
const ring = (r: number[][], every = 1) => 'M' + r.filter((_, i) => i % every === 0).map(([a, b]) => at(a, b).map((n) => n.toFixed(1)).join(' ')).join('L') + 'Z';
const polys = (g: any): number[][][] => (g.type === 'Polygon' ? g.coordinates : g.coordinates.flat());
export const lakePath = polys(P.see.geometry).map((r) => ring(r)).join('');
export const osterseenPath = polys(P.osterseen.geometry).map((r) => ring(r)).join('');
export const parkPath = ring(polys(P.park.geometry)[0]), filzPath = ring(polys(P.filz.geometry)[0]), karpfenPath = ring(polys(P.karpfenwinkel.geometry)[0]);
