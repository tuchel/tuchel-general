import geo from "../data/geo.json";
import { project } from './bavproj';
const g = geo as any;
const path = (pts: number[][]) => { let last = ''; const out: string[] = []; for (const [a, b] of pts) { const s = project(a, b).map((n) => n.toFixed(1)).join(' '); if (s !== last) out.push(s); last = s; } return 'M' + out.join('L') + 'Z'; };
export const bavariaPath = path(g.bavaria[0][0]);
export { BAV_H, project } from './bavproj';
