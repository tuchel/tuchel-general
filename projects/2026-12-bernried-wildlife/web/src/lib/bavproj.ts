// One small projection shared by the drawn Bavaria map (built into the page) and the dots laid over it in the browser.
// Equirectangular, squeezed by the cosine of Bavaria's middle latitude; units are a 200-wide drawing.
export const BAV = { lon0: 8.85, lon1: 13.95, lat0: 47.15, lat1: 50.65, k: Math.cos((48.9 * Math.PI) / 180), w: 200 };
const scale = BAV.w / ((BAV.lon1 - BAV.lon0) * BAV.k);
export const BAV_H = (BAV.lat1 - BAV.lat0) * scale;
export const project = (lon: number, lat: number): [number, number] => [(lon - BAV.lon0) * BAV.k * scale, (BAV.lat1 - lat) * scale];
