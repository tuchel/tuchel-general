// The scenery. Everything here is painted by code on canvas, fresh for the month and the window it is seen in.
import { mix, PAPER, type Palette } from './season';

export type Ctx = CanvasRenderingContext2D;
export type Rng = () => number;
export const rng = (seed: number): Rng => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/** A stream of its own for one detail. It costs its parent one number whatever the season, so the picture around it stays put all year. */
const own = (r: Rng): Rng => rng(Math.floor(r() * 4294967296));
const TAU = Math.PI * 2;
const pick = <T,>(r: Rng, a: T[]) => a[Math.floor(r() * a.length)];

/** One brush dab: a short, slightly bent leaf of paint. */
export function dab(c: Ctx, x: number, y: number, len: number, wid: number, ang: number, color: string) {
  const dx = Math.cos(ang), dy = Math.sin(ang), nx = -dy, ny = dx;
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x - (dx * len) / 2, y - (dy * len) / 2);
  c.quadraticCurveTo(x + nx * wid, y + ny * wid, x + (dx * len) / 2, y + (dy * len) / 2);
  c.quadraticCurveTo(x - nx * wid * 0.7, y - ny * wid * 0.7, x - (dx * len) / 2, y - (dy * len) / 2);
  c.fill();
}

/** A blade of grass or a reed leaf, tapering from its foot to its tip. */
export function blade(c: Ctx, x: number, y: number, h: number, lean: number, w: number, color: string) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x - w / 2, y);
  c.quadraticCurveTo(x - w / 2 + lean * 0.25, y - h * 0.6, x + lean, y - h);
  c.quadraticCurveTo(x + w / 2 + lean * 0.3, y - h * 0.55, x + w / 2, y);
  c.fill();
}

/** A soft hill line across the width: a few sine waves with a seeded phase. */
export const ridge = (r: Rng, amp: number, base: number, w: number, rough = 1) => {
  const p = [r() * 9, r() * 9, r() * 9, r() * 9];
  return (x: number) => base + amp * (0.55 * Math.sin((x / w) * 3.1 + p[0]) + 0.3 * Math.sin((x / w) * 7.3 + p[1]) + 0.15 * rough * Math.sin((x / w) * 17 + p[2]));
};

export function fillBelow(c: Ctx, f: (x: number) => number, w: number, h: number, color: string | CanvasGradient) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(-2, h + 2);
  for (let x = -2; x <= w + 6; x += 6) c.lineTo(x, f(x));
  c.lineTo(w + 6, h + 2);
  c.fill();
}

const vgrad = (c: Ctx, y0: number, y1: number, a: string, b: string) => { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; };

/* ------------------------------------------------------------------ Alps */

/** The Alps as seen across the lake: jagged ridges, each peak split into a lit and a shaded face. */
export function alps(c: Ctx, w: number, h: number, p: Palette, seed = 7) {
  const r = rng(seed);
  const range = (base: number, amp: number, step: number, face: string, light: string, foot: string, snowline: number) => {
    amp = Math.min(amp, step * 1.45);
    const peaks: { x: number; y: number; l: [number, number]; r: [number, number] }[] = [];
    let x = -step * 0.6, valley: [number, number] = [x, base];
    while (x < w + step) {
      const run = step * (0.7 + r() * 0.75), big = 0.45 + 0.55 * Math.abs(Math.sin((x / w) * 3.4 + seed)), top = base - amp * big * (0.72 + r() * 0.28);
      const px = x + run * (0.4 + r() * 0.2), next: [number, number] = [x + run, base - amp * big * (0.18 + r() * 0.26)];
      peaks.push({ x: px, y: top, l: valley, r: next }); valley = next; x += run;
    }
    for (const q of peaks) {
      const lean = (q.r[0] - q.l[0]) * 0.1, foot_ = Math.max(q.l[1], q.r[1]) + amp * 0.5;
      // shaded side, with a shoulder on the way down
      const sh = [q.x + (q.r[0] - q.x) * 0.45, q.y + (q.r[1] - q.y) * 0.34];
      c.fillStyle = vgrad(c, base - amp, h, face, foot);
      c.beginPath(); c.moveTo(q.l[0], h); c.lineTo(q.l[0], q.l[1]); c.lineTo(q.x, q.y); c.lineTo(sh[0], sh[1]); c.lineTo(q.r[0], q.r[1]); c.lineTo(q.r[0] + 1, h); c.fill();
      // sunlit side, bounded by a crooked ridge
      const sl = [q.x + (q.l[0] - q.x) * 0.5, q.y + (q.l[1] - q.y) * 0.42], n = 6, end = q.y + (foot_ - q.y) * snowline;
      c.fillStyle = light; c.beginPath(); c.moveTo(q.x, q.y); c.lineTo(sl[0], sl[1]); c.lineTo(q.l[0], q.l[1]);
      const lx = q.l[0], ly = Math.min(end, q.l[1] + amp * 0.12); c.lineTo(lx, ly);
      for (let k = 1; k < 5; k++) c.lineTo(lx + (q.x + lean - lx) * (k / 5), ly + (end - ly) * (k / 5) + (k % 2 ? -1 : 1) * amp * 0.035);
      for (let k = 0; k <= n; k++) { const t = 1 - k / n; c.lineTo(q.x + lean * t + (k % 2 ? 1 : -1) * step * 0.035 * t, q.y + (end - q.y) * t); }
      c.fill();
      // gullies
      c.fillStyle = light; c.globalAlpha = 0.55 * snowline;
      for (let k = 1; k < 4; k++) { const t = 0.16 + k * 0.2, gx = q.x + (q.r[0] - q.x) * t, gy = q.y + (q.r[1] - q.y) * (t * 0.86) + 3, L = amp * (0.1 + r() * 0.16); c.beginPath(); c.moveTo(gx, gy); c.lineTo(gx + step * 0.025, gy + L); c.lineTo(gx + step * 0.055, gy + L * 0.35); c.fill(); }
      c.globalAlpha = 1;
    }
  };
  range(h * 0.72, h * 0.62, w / 8 + 120, p.far, p.farLight, mix(p.far, p.skyLow, 0.75), 0.85);
  range(h * 0.86, h * 0.3, w / 11 + 90, p.near, p.nearLight, mix(p.near, p.skyLow, 0.35), 0.5 + p.snow * 0.3);
}

/** Far shore, wooded hill and the church of Bernried with its onion dome. */
export function village(c: Ctx, w: number, h: number, p: Palette) {
  const r = rng(12), s = Math.min(w, 900) / 900 + 0.35;
  const f = ridge(r, h * 0.07, h * 0.42, w, 0.5);
  fillBelow(c, f, w, h, mix(p.near, p.pine, 0.55));
  for (let x = -10; x < w + 10; x += 5 * s) { const y = f(x); const t = 10 + r() * 22; c.fillStyle = r() < 0.5 ? mix(p.near, p.pine, 0.6) : mix(p.near, p.pine, 0.75); c.beginPath(); c.moveTo(x - 6 * s, y + 5); c.lineTo(x, y - t * s); c.lineTo(x + 6 * s, y + 5); c.fill(); }
  const x = w * (w < 700 ? 0.7 : 0.66), y = h * 0.58, wall = '#fff7ea', shade = '#e3cfc4', roof = mix('#c9634a', '#ffffff', p.snow * 0.85), dome = '#5b9a92';
  const box = (a: number, b: number, ww: number, hh: number, col: string) => { c.fillStyle = col; c.fillRect(x + a * s, y + b * s, ww * s, hh * s); };
  const gable = (a: number, b: number, ww: number, hh: number) => { c.fillStyle = roof; c.beginPath(); c.moveTo(x + a * s, y + b * s); c.lineTo(x + (a + 12) * s, y + (b - hh) * s); c.lineTo(x + (a + ww - 12) * s, y + (b - hh) * s); c.lineTo(x + (a + ww) * s, y + b * s); c.fill(); };
  box(-150, -34, 130, 44, wall); gable(-156, -34, 142, 24); box(14, -30, 90, 40, wall); gable(8, -30, 102, 20);
  for (let i = 0; i < 7; i++) box(-142 + i * 18, -22, 7, 12, '#7a8bb8'); for (let i = 0; i < 4; i++) box(24 + i * 20, -18, 7, 12, '#7a8bb8');
  box(-20, -92, 30, 102, wall); box(0, -92, 10, 102, shade); box(-12, -80, 8, 14, '#5b6a9a'); box(-24, -96, 38, 5, shade);
  c.fillStyle = dome; c.beginPath(); c.moveTo(x - 18 * s, y - 96 * s); c.bezierCurveTo(x - 32 * s, y - 116 * s, x - 12 * s, y - 124 * s, x - 7 * s, y - 136 * s); c.lineTo(x - 3 * s, y - 136 * s); c.bezierCurveTo(x + 2 * s, y - 124 * s, x + 22 * s, y - 116 * s, x + 8 * s, y - 96 * s); c.fill();
  c.strokeStyle = '#d9a93c'; c.lineWidth = 2 * s; c.beginPath(); c.moveTo(x - 5 * s, y - 136 * s); c.lineTo(x - 5 * s, y - 154 * s); c.moveTo(x - 10 * s, y - 148 * s); c.lineTo(x, y - 148 * s); c.stroke();
  const f2 = ridge(r, h * 0.05, h * 0.62, w, 0.4);
  fillBelow(c, f2, w, h, mix(p.meadow, p.near, 0.25));
  for (let i = 0; i < w / 26; i++) { const bx = r() * w, by = f2(bx) + r() * 14; bush(c, r, bx, by, (10 + r() * 16) * s, p, 26); }
  // the brush lifts off before the trees begin
  const end = ridge(r, h * 0.05, h * 0.9, w, 2.2), rag = ridge(r, h * 0.014, 0, w * 0.17, 2);
  c.globalCompositeOperation = 'destination-out'; fillBelow(c, (x) => end(x) + rag(x), w, h, '#000'); c.globalCompositeOperation = 'source-over';
}

/* ------------------------------------------------------------------ trees */

export function bush(c: Ctx, r: Rng, x: number, y: number, R: number, p: Palette, n = 60, tones?: string[]) {
  const t = tones ?? (p.snow > 0.5 ? [p.pine, p.pineLight, '#ffffff'] : [p.leafC, p.leafA, p.leafB]);
  c.fillStyle = t[0]; c.beginPath(); c.ellipse(x, y - R * 0.45, R, R * 0.8, 0, 0, TAU); c.fill();
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, d = Math.sqrt(r()), dx = Math.cos(a) * d * R, dy = Math.sin(a) * d * R * 0.8;
    const up = -dy / R - dx / R * 0.5 + (r() - 0.5) * 0.7;
    dab(c, x + dx, y - R * 0.45 + dy, R * 0.34, R * 0.12, r() * TAU, up > 0.45 ? t[2] : up > -0.1 ? t[1] : t[0]);
  }
}

/** A mass of leaves: dark underneath, lit from the upper left, with loose dabs around the rim. */
export function foliage(c: Ctx, r: Rng, x: number, y: number, R: number, p: Palette, size: number, amount = 1) {
  const n = Math.round((R * R) / (size * size) * 5 * amount);
  const dark = mix(p.leafC, p.deep, 0.45);
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, d = Math.pow(r(), 0.6) * (1 + (r() < 0.08 ? 0.18 : 0)), dx = Math.cos(a) * d * R, dy = Math.sin(a) * d * R * 0.72;
    const k = i / n, up = (-dy * 1.1 - dx * 0.45) / R + (r() - 0.5) * 0.8;
    const col = k < 0.35 ? dark : up > 0.55 ? p.leafB : up > -0.05 ? p.leafA : p.leafC;
    dab(c, x + dx, y + dy, size * (0.9 + r() * 0.7), size * 0.34, a + r() * 1.6, col);
  }
}

export interface Perch { x: number; y: number; s: number }

/** A limb: a tapering, slightly wandering stroke. Returns points along its upper edge. */
export function limb(c: Ctx, r: Rng, x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, p: Palette, sag = 0) {
  const n = Math.max(10, Math.round(Math.hypot(x1 - x0, y1 - y0) / 14)), pts: [number, number, number][] = [];
  const j = [r() * 9, r() * 9], len = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / len, ny = (x1 - x0) / len;
  for (let i = 0; i <= n; i++) {
    const t = i / n, wob = (Math.sin(t * 5 + j[0]) * 0.6 + Math.sin(t * 11 + j[1]) * 0.25) * len * 0.018 + Math.sin(t * Math.PI) * sag;
    pts.push([x0 + (x1 - x0) * t + nx * wob, y0 + (y1 - y0) * t + ny * wob, w0 + (w1 - w0) * t]);
  }
  const edge = (side: number, k = 1) => pts.map(([x, y, w]) => [x + nx * w * 0.5 * side * k, y + ny * w * 0.5 * side * k] as [number, number]);
  const poly = (a: [number, number][], b: [number, number][], col: string) => { c.fillStyle = col; c.beginPath(); a.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); b.slice().reverse().forEach(([x, y]) => c.lineTo(x, y)); c.fill(); };
  const upSide = ny > 0 ? -1 : 1; // whichever edge faces the sky
  poly(edge(1), edge(-1), p.wood);
  poly(edge(upSide), edge(upSide, 0.35), p.woodLight);
  // bark
  c.strokeStyle = mix(p.wood, '#000000', 0.25); c.lineWidth = 1;
  for (let i = 1; i < pts.length - 1; i += 1) if (pts[i][2] > 9 && r() < 0.7) { const [x, y, w] = pts[i], o = (r() - 0.5) * w * 0.6; c.beginPath(); c.moveTo(x + nx * o, y + ny * o); c.lineTo(x + nx * o + (x1 - x0) / len * 12, y + ny * o + (y1 - y0) / len * 12); c.stroke(); }
  return { pts, top: edge(upSide) };
}

function snowOn(c: Ctx, r: Rng, top: [number, number][], widths: number[], amt: number) {
  if (amt < 0.3) return;
  c.fillStyle = '#ffffff'; c.beginPath();
  top.forEach(([x, y], i) => (i ? c.lineTo(x, y + 1) : c.moveTo(x, y + 1)));
  for (let i = top.length - 1; i >= 0; i--) { const [x, y] = top[i]; const k = Math.min(1, i / 2, (top.length - 1 - i) / 2); c.lineTo(x, y - (2 + widths[i] * 0.28 * (0.6 + r() * 0.5)) * k); }
  c.fill();
}

export function twigs(c: Ctx, r: Rng, x: number, y: number, ang: number, len: number, w: number, depth: number, p: Palette, tips: [number, number][]) {
  const x1 = x + Math.cos(ang) * len, y1 = y + Math.sin(ang) * len, bend = (r() - 0.5) * len * 0.3;
  c.strokeStyle = p.wood; c.lineCap = 'round'; c.lineWidth = w;
  const mx = (x + x1) / 2 - Math.sin(ang) * bend, my = (y + y1) / 2 + Math.cos(ang) * bend;
  c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(mx, my, x1, y1); c.stroke();
  if (p.snow > 0.5 && w > 1.2) { c.strokeStyle = '#ffffff'; c.lineWidth = w * 0.45; c.beginPath(); c.moveTo(x, y - w * 0.4); c.quadraticCurveTo(mx, my - w * 0.4, x1, y1 - w * 0.4); c.stroke(); }
  if (depth <= 0) { tips.push([x1, y1]); return; }
  const n = r() < 0.6 ? 2 : 3;
  for (let i = 0; i < n; i++) twigs(c, r, x1, y1, ang + (i - (n - 1) / 2) * (0.45 + r() * 0.35) + (r() - 0.5) * 0.3, len * (0.62 + r() * 0.2), w * 0.64, depth - 1, p, tips);
}

export function conifer(c: Ctx, r: Rng, x: number, base: number, h: number, p: Palette, fade = 0, sky = p.skyLow) {
  const dark = mix(p.pine, sky, fade), light = mix(p.pineLight, sky, fade), wd = h * 0.21;
  c.fillStyle = mix(p.wood, sky, fade); c.fillRect(x - h * 0.012, base - h * 0.9, h * 0.024, h * 0.9);
  const tiers = Math.round(12 + h / 40);
  for (let i = tiers; i >= 0; i--) {
    const t = i / tiers, y = base - h * (1 - t) * 0.97 - h * 0.02, ww = wd * Math.pow(t, 0.85) * (0.85 + r() * 0.3) + 2, hh = h / tiers;
    for (const s of [-1, 1]) {
      for (let k = 0; k < 4; k++) { const q = (k + 1) / 4; dab(c, x + s * ww * q * 0.55, y + hh * (0.2 + q * 0.75), ww * 0.75, hh * 0.5, s > 0 ? 0.42 : Math.PI - 0.42, k < 2 ? dark : r() < 0.4 ? light : dark); }
      if (p.snow > 0.5) dab(c, x + s * ww * 0.5, y + hh * 0.35, ww * 0.85, hh * 0.3, s > 0 ? 0.4 : Math.PI - 0.4, mix('#ffffff', sky, fade * 0.7));
      else dab(c, x + s * ww * 0.45, y + hh * 0.3, ww * 0.6, hh * 0.22, s > 0 ? 0.4 : Math.PI - 0.4, light);
    }
  }
}

/**
 * The treetops. A dark wood behind, crowns in front, and long limbs that cross the picture for animals to sit on.
 * `perches` are real points on the drawn branches.
 */
export function canopy(c: Ctx, w: number, h: number, p: Palette, u: number, rows: number, floorAt = h) {
  const r = rng(31), perches: Perch[] = [], small = w < 700;
  const edge = h * 0.13;
  // treeline against the sky
  for (let layer = 0; layer < 3; layer++) {
    const fade = 0.5 - layer * 0.22, step = (small ? 46 : 74) - layer * 6;
    for (let x = -30 + layer * 17; x < w + 40; x += step * (0.6 + r() * 0.8)) {
      const hh = u * (0.26 + r() * 0.2 + layer * 0.03), base = edge + hh * 0.62 + layer * u * 0.05;
      const t = own(r), crown = own(r);
      if (r() < 0.62) { conifer(c, t, x, base, hh, p, fade, p.skyLow); continue; }
      twigs(c, t, x, base, -Math.PI / 2, hh * 0.24, 5, 5, { ...p, wood: mix(p.wood, p.skyLow, fade) }, []);
      if (p.leaf > 0.3) foliage(c, crown, x, base - hh * 0.34, hh * 0.3, { ...p, leafA: mix(p.leafA, p.skyLow, fade), leafB: mix(p.leafB, p.skyLow, fade), leafC: mix(p.leafC, p.skyLow, fade), deep: mix(p.deep, p.skyLow, fade) }, small ? 8 : 11);
    }
  }
  // the wood behind
  const f = ridge(r, u * 0.03, edge + u * 0.24, w);
  // seen through a lot of air: the wood behind is thin, pale paint
  const deep = mix(p.deep, PAPER, 0.74);
  fillBelow(c, f, w, h, vgrad(c, edge, h, mix(p.deep, PAPER, 0.46 + p.snow * 0.12), deep));
  for (let layer = 0; layer < 3; layer++) {
    const col = mix(deep, layer === 2 ? p.wood : p.deep, layer === 2 ? 0.26 : 0.08 + layer * 0.1);
    if (layer < 2) for (let k = 0; k < (w / (small ? 60 : 84)) * ((h - edge) / u); k++) conifer(c, r, r() * w, edge + u * 0.4 + r() * (h - edge), u * (0.24 + r() * 0.22), { ...p, snow: 0 }, 0.84 - layer * 0.12, deep);
    for (let x = r() * 60; x < w; x += (small ? 62 : 118) * (0.35 + r() * r() * 2)) {
      const tw = (4 + layer * 5) * (0.7 + r() * 0.8) * (small ? 0.8 : 1.2), lean = (r() - 0.5) * 24;
      c.fillStyle = col; c.beginPath(); c.moveTo(x, f(x)); c.lineTo(x + tw, f(x)); c.lineTo(x + tw * 1.25 + lean, h); c.lineTo(x - tw * 0.25 + lean, h); c.fill();
      if (p.snow > 0.5) { c.fillStyle = 'rgba(255,255,255,.13)'; c.beginPath(); c.moveTo(x, f(x)); c.lineTo(x + tw * 0.3, f(x)); c.lineTo(x + tw * 0.2 + lean, h); c.lineTo(x - tw * 0.25 + lean, h); c.fill(); }
    }
  }
  // two great trunks
  const trunks = small ? [w * 0.96, w * 0.02] : [w * 0.93, w * 0.06];
  const leafSize = small ? 13 : 19;
  const soft = { ...p, leafA: mix(p.leafA, deep, 0.6), leafB: mix(p.leafB, deep, 0.45), leafC: mix(p.leafC, deep, 0.6), deep };
  const r2 = own(r);
  if (p.leaf > 0.2) for (let i = 0; i < (small ? 26 : 46) * p.leaf; i++) foliage(c, own(r2), r2() * w, edge + u * 0.3 + r2() * (h - edge - u * 0.5), u * (0.07 + r2() * 0.08), soft, leafSize * 0.8, 0.5);
  trunks.forEach((x, i) => limb(c, r, x + (i ? -8 : 8), h + 20, x + (i ? 14 : -14), edge - u * 0.02, small ? 58 : 104, small ? 3 : 5, p));
  // limbs, alternating sides
  const top = edge + u * 0.34, gap = (floorAt - top) / rows;
  for (let i = 0; i < rows; i++) {
    const right = i % 2 === 0, x0 = right ? w + 10 : -10, reach = small ? 0.9 + r() * 0.12 : 0.7 + r() * 0.2, x1 = right ? w * (1 - reach) : w * reach;
    const y0 = top + gap * (i + 0.75), y1 = y0 - u * (0.02 + r() * 0.05), W0 = small ? 20 : 34;
    // twigs and leaves first, so animals and the limb itself stay in front
    const tips: [number, number][] = [], m = small ? 7 : 12;
    for (let k = 1; k <= m; k++) { const t = k / (m + 0.4), bx = x0 + (x1 - x0) * t, by = y0 + (y1 - y0) * t; twigs(c, r, bx, by, (right ? Math.PI : 0) + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.5) * (right ? 1 : -1) * -1, u * (0.035 + r() * 0.03), small ? 3.4 : 5, 3, p, tips); }
    // each twig keeps its own luck, so the leaves of April are still there in June, among more
    const leaves = own(r), buds = own(r), last = own(r);
    if (p.leaf > 0.2) for (const [tx, ty] of tips) { const t = own(leaves); if (t() < p.leaf * 0.55) foliage(c, t, tx, ty, leafSize * (1.1 + t() * 0.7), p, leafSize * 0.72, 0.75); }
    if (p.blossom > 0.5) for (const [tx, ty] of tips) if (buds() < 0.5 * p.blossom) for (let q = 0; q < 5; q++) { c.fillStyle = buds() < 0.6 ? '#ffd3e2' : '#ffffff'; c.beginPath(); c.arc(tx + (buds() - 0.5) * leafSize * 2, ty + (buds() - 0.5) * leafSize * 2, leafSize * 0.2, 0, TAU); c.fill(); }
    if (p.leaf < 0.3 && p.leaf > 0) for (const [tx, ty] of tips) if (last() < 0.12) dab(c, tx, ty + 4, leafSize * 0.8, leafSize * 0.3, Math.PI / 2 + last() - 0.5, last() < 0.5 ? p.leafA : p.leafB);
    const L = limb(c, r, x0, y0, x1, y1, W0, small ? 5 : 8, p, (r() - 0.5) * 10);
    snowOn(c, own(r), L.top, L.pts.map((q) => q[2]), p.snow);
    const n = small ? 7 : 18;
    for (let k = 0; k < n; k++) { const t = 0.1 + (0.84 * (k + 0.5)) / n, q = L.top[Math.round(t * (L.top.length - 1))]; perches.push({ x: q[0], y: q[1] + 1, s: 1 - t * 0.12 }); }
  }
  return perches;
}

/* ------------------------------------------------------------------ ground */

export type Ground = 'forest' | 'meadow';
/** One terrace of ground, like a strip of stage scenery. `front` paints what stands before the animals' feet. */
export function terrace(back: Ctx, front: Ctx, w: number, h: number, frontH: number, lip: number, p: Palette, kind: Ground, i: number, n: number, u: number) {
  const seed = 100 + i * 17 + (kind === 'forest' ? 0 : 500), small = w < 700;
  // one stream for each layer, so that a layer which only exists in one season moves nothing else
  const [line, edge, ground, snow, bloom, grow, end, feet] = Array.from({ length: 8 }, (_, q) => rng(seed + q * 7919)); let r = edge;
  const f = ridge(line, u * 0.022, lip, w, 0.6), k = n > 1 ? i / (n - 1) : 0;
  const A = kind === 'forest' ? p.floor : p.meadow, B = kind === 'forest' ? p.floorLight : p.meadowLight;
  const base = mix(B, A, 0.25 + k * 0.4);
  // standing plants along the lip
  const tall = u * (kind === 'forest' ? 0.05 : 0.075 + k * 0.03), step = small ? 4.2 : 5.2;
  if (kind === 'forest') {
    for (let x = r() * 60; x < w; x += (small ? 70 : 120) * (0.5 + r())) {
      if (r() < 0.45) fern(back, r, x, f(x) + 6, u * (0.07 + r() * 0.06), p);
      else if (r() < 0.5) bush(back, r, x, f(x) + 8, u * (0.04 + r() * 0.05), p, 70, p.snow > 0.5 ? [p.pine, p.pineLight, '#ffffff'] : [mix(p.leafC, p.deep, 0.4), p.leafC, p.leafA]);
      else { back.fillStyle = p.wood; }
    }
  }
  const stalk = (c: Ctx, x: number, y: number, hh: number, r: Rng) => {
    const lean = (r() - 0.45) * hh * 0.5;
    blade(c, x, y, hh, lean, (small ? 2.6 : 3.6) * (0.7 + r() * 0.8), r() < 0.45 ? p.bladeLight : r() < 0.6 ? p.blade : mix(p.blade, A, 0.5));
    if (kind === 'meadow' && r() < 0.035 + p.bloom * 0.12) flower(c, r, x + lean, y - hh, (small ? 3.4 : 5) * (0.7 + r() * 0.7), p);
  };
  if (kind === 'meadow') for (let x = -5; x < w + 5; x += step) { const t = own(r); if (t() < 0.3 || p.snow < 0.5) stalk(back, x + t() * 4, f(x) + 6, tall * (0.5 + t()), t); }
  fillBelow(back, f, w, h, vgrad(back, lip, lip + u * 0.2, mix(base, A, 0.5), mix(base, PAPER, 0.45)));
  // brushwork on the ground itself
  for (let q = 0; q < (w * h) / (small ? 900 : 1500); q++) {
    const x = ground() * w, y = f(x) + 4 + Math.pow(ground(), 1.3) * (h - lip);
    const r = own(ground);
    if (p.snow > 0.5) dab(back, x, y, 14 + r() * 30, 1.5 + r() * 2.5, (r() - 0.5) * 0.3, r() < 0.55 ? '#ffffff' : mix(A, p.skyTop, 0.12));
    else if (kind === 'forest') dab(back, x, y, 7 + r() * 9, 2.5 + r() * 2, r() * TAU, r() < 0.12 + (p.leafA === p.litterB ? 0 : p.leaf < 0.9 ? 0.25 : 0) ? pick(r, [p.litterA, p.litterB]) : r() < 0.5 ? B : mix(A, p.deep, 0.35));
    else blade(back, x, y + 8, 8 + r() * 16, (r() - 0.5) * 10, 2.4, r() < 0.5 ? B : r() < 0.5 ? p.bladeLight : p.blade);
  }
  r = snow;
  if (p.snow > 0.5) {
    for (let q = 0; q < 3 + w / 400; q++) { const x = r() * w, y = f(x) + (h - lip) * (0.12 + r() * 0.55), R = u * (0.08 + r() * 0.16); back.fillStyle = mix(A, p.skyTop, 0.1); back.beginPath(); back.ellipse(x, y, R, R * 0.13, 0, 0, TAU); back.fill(); back.fillStyle = '#ffffff'; back.beginPath(); back.ellipse(x - R * 0.06, y - R * 0.05, R * 0.95, R * 0.11, 0, 0, TAU); back.fill(); }
    // somebody walked through here earlier
    const kindOf = Math.floor(r() * 3), y0 = lip + (h - lip) * (0.2 + r() * 0.35), slope = (r() - 0.5) * 0.14, stride = small ? 15 : 21; back.fillStyle = mix(A, p.skyTop, 0.42);
    for (let x = -10, k = 0; x < w + 10; x += stride, k++) { const y = y0 + slope * x + Math.sin(x / 90 + i) * 9;
      if (kindOf === 0) { if (k % 3 === 0) for (const [dx, dy] of [[0, -4], [0, 4], [11, -3], [16, 3]]) { back.beginPath(); back.ellipse(x + dx, y + dy, 3.6, 2, 0, 0, TAU); back.fill(); } }
      else if (kindOf === 1) { back.beginPath(); back.ellipse(x, y + (k % 2 ? 3 : -3), 3.4, 2.3, 0, 0, TAU); back.fill(); }
      else { back.strokeStyle = back.fillStyle as string; back.lineWidth = 1.6; back.beginPath(); for (const a of [-0.5, 0, 0.5]) { back.moveTo(x, y + (k % 2 ? 4 : -4)); back.lineTo(x + Math.cos(a) * 8, y + (k % 2 ? 4 : -4) + Math.sin(a) * 6); } back.stroke(); } }
  }
  if (kind === 'meadow' && p.bloom > 0.2) for (let q = 0; q < (w / (small ? 9 : 11)) * p.bloom; q++) { const r = own(bloom), x = r() * w, y = f(x) + 6 + r() * h * 0.5; flower(back, r, x, y, (small ? 2.6 : 3.6) * (0.6 + r() * 0.8), p); }
  if (kind === 'forest' && p.snow < 0.5) for (let q = 0; q < w / (small ? 60 : 85); q++) {
    const r = own(grow), x = r() * w, y = f(x) + (h - lip) * (0.12 + r() * 0.7), k2 = r();
    if (k2 < 0.55) fern(back, r, x, y, u * (0.03 + r() * 0.035), p);
    else if (p.bloom < 0.35) { back.fillStyle = '#fff3df'; back.fillRect(x - 3, y - 12, 6, 13); back.fillStyle = '#cc4f38'; back.beginPath(); back.ellipse(x, y - 12, 12, 9, 0, Math.PI, 0); back.fill(); back.fillStyle = '#fff'; for (const [a, b] of [[-5, -16], [1, -18], [6, -15]]) { back.beginPath(); back.arc(x + a, y + b, 1.6, 0, TAU); back.fill(); } }
    else for (let j = 0; j < 5; j++) flower(back, r, x + (r() - 0.5) * 30, y + (r() - 0.5) * 10, 3, { ...p, flowerA: '#ffffff', flowerB: '#fff08a', flowerC: '#e7c0ff' });
  }
  // the stroke of paint ends here; below it is bare paper
  const e = ridge(end, u * 0.045, lip + u * 0.15, w, 2.2), e2 = ridge(end, u * 0.012, 0, w * 0.17, 2);
  fillBelow(back, (x) => Math.min(e(x) + e2(x), h - 6), w, h, PAPER);
  // in front of the feet
  r = feet;
  const fy = (x: number) => f(x) - lip + frontH * 0.62;
  if (p.snow > 0.5) {
    for (let x = -10; x < w + 10; x += small ? 13 : 18) { front.fillStyle = r() < 0.7 ? '#ffffff' : mix(B, A, 0.5); front.beginPath(); front.ellipse(x, fy(x) + 9 + r() * 4, 16 + r() * 16, 5 + r() * 5, 0, 0, TAU); front.fill(); }
    for (let x = 0; x < w; x += step * 5) if (r() < 0.5) stalk(front, x + r() * 9, fy(x) + 9, tall * (0.35 + r() * 0.75), r);
  } else if (kind === 'meadow') {
    for (let x = -5; x < w + 5; x += step * 0.9) { const t = own(r); stalk(front, x + t() * 4, fy(x) + 12 + t() * 6, tall * (0.22 + t() * (t() < 0.12 ? 1.1 : 0.42)), t); }
  } else {
    for (let x = -5; x < w + 5; x += step * 1.1) { if (r() < 0.55) blade(front, x + r() * 6, fy(x) + 11, u * (0.012 + r() * 0.025), (r() - 0.5) * 12, 3, r() < 0.5 ? p.leafA : p.leafC); else dab(front, x, fy(x) + 6 + r() * 6, 12, 4, r() * TAU, pick(r, [p.litterA, p.litterB, p.leafA, p.leafC])); }
  }
  return (x: number) => f(x) + 5;
}

export function flower(c: Ctx, r: Rng, x: number, y: number, R: number, p: Palette) {
  const col = pick(r, [p.flowerA, p.flowerA, p.flowerB, p.flowerC]), kind = r();
  c.fillStyle = col;
  if (kind < 0.5) { for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + r(); c.beginPath(); c.arc(x + Math.cos(a) * R * 0.7, y + Math.sin(a) * R * 0.6, R * 0.55, 0, TAU); c.fill(); } c.fillStyle = col === p.flowerA ? mix(col, '#40200a', 0.45) : p.flowerA; c.beginPath(); c.arc(x, y, R * 0.42, 0, TAU); c.fill(); }
  else if (kind < 0.8) { c.beginPath(); c.arc(x, y, R * 0.95, Math.PI, 0); c.quadraticCurveTo(x, y + R, x - R * 0.95, y); c.fill(); }
  else for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(x + (r() - 0.5) * R * 0.7, y + i * R * 0.6, R * 0.42, 0, TAU); c.fill(); }
}

export function fern(c: Ctx, r: Rng, x: number, y: number, h: number, p: Palette) {
  const cols = p.snow > 0.5 ? [mix(p.leafA, '#ffffff', 0.25), p.leafC] : [p.leafA, p.leafC, p.leafB];
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i - 2.5) * 0.36 + (r() - 0.5) * 0.15, L = h * (0.75 + r() * 0.4), col = pick(r, cols);
    for (let k = 1; k < 12; k++) { const t = k / 12, bx = x + Math.cos(a) * L * t, by = y + Math.sin(a) * L * t + t * t * L * 0.28; for (const s of [-1, 1]) dab(c, bx + Math.cos(a + s * 1.2) * L * 0.09 * (1 - t), by + Math.sin(a + s * 1.2) * L * 0.09 * (1 - t), L * 0.24 * (1.1 - t), L * 0.035, a + s * 1.05, col); }
  }
}

/* ------------------------------------------------------------------ reeds and water */

export function reeds(c: Ctx, w: number, h: number, p: Palette, u: number, seed: number, density: number, tone = 0, clear = 0) {
  const r = rng(seed), small = w < 700, stems: Perch[] = [];
  const n = (w / (small ? 13 : 19)) * density;
  for (let i = 0; i < n; i++) {
    const x = r() * w; if (clear && Math.abs(x / w - 0.5) < clear * (0.6 + r() * 0.8)) continue;
    const hh = Math.min(h * (0.74 + r() * 0.2), u * (0.5 + r() * 0.42)), lean = (r() - 0.4) * u * 0.07, ww = (small ? 2.4 : 3.6) * (0.8 + r() * 0.5);
    const col = mix(r() < 0.5 ? p.reed : p.reedLight, p.skyLow, tone);
    c.strokeStyle = col; c.lineWidth = ww; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x, h); c.quadraticCurveTo(x, h - hh * 0.6, x + lean, h - hh); c.stroke();
    for (let k = 0; k < 3; k++) { const t = 0.15 + r() * 0.6, sd = r() < 0.5 ? -1 : 1, y = h - hh * t, L = u * (0.13 + r() * 0.12), bx = x + lean * t * t, tipx = bx + sd * L * (0.22 + r() * 0.34), tipy = y - L * (0.78 + r() * 0.2), lw = ww * 1.5;
      c.fillStyle = mix(r() < 0.5 ? p.reed : p.reedLight, p.skyLow, tone); c.beginPath(); c.moveTo(bx, y); c.quadraticCurveTo(bx + sd * L * 0.06, y - L * 0.6, tipx, tipy); c.quadraticCurveTo(bx + sd * L * 0.2 + lw * sd, y - L * 0.42, bx, y + lw * 2); c.fill(); }
    // plume
    const px = x + lean, py = h - hh, pl = mix(p.plume, p.skyLow, tone);
    for (let k = 0; k < 16; k++) { const t = k / 16; dab(c, px + (t * 0.6 + r() * 0.35) * u * 0.02, py - u * 0.05 + t * u * 0.075, u * 0.03, u * 0.005, 1.1 + r() * 0.5, r() < 0.3 ? mix(pl, '#ffffff', 0.35) : pl); }
    if (r() < 0.6 && p.snow > 0.5) { c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(px + 3, py - u * 0.045, u * 0.009, u * 0.014, 0.4, 0, TAU); c.fill(); }
    if (hh > u * 0.6) stems.push({ x: x + lean * 0.4, y: h - hh * (0.35 + r() * 0.4), s: 1 });
  }
  return stems;
}

/** Wet paint at the foot of a sheet runs down instead of ending in a straight line. */
export function drips(c: Ctx, w: number, h: number, u: number, seed: number) {
  const r = rng(seed); c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000';
  for (let x = -4; x < w;) { const wd = 3 + r() * 9, up = u * (0.02 + r() * r() * 0.2); c.beginPath(); c.moveTo(x, h + 2); c.lineTo(x, h - up); c.quadraticCurveTo(x + wd / 2, h - up - wd, x + wd, h - up); c.lineTo(x + wd, h + 2); c.fill(); x += wd * (0.8 + r() * 0.3); }
  c.globalCompositeOperation = 'source-over';
}

/** A strip of stage-set water: scalloped crest, light on the crest, brushwork below. */
export function wave(c: Ctx, w: number, h: number, p: Palette, i: number, n: number, crest: number, last = false) {
  const r = rng(900 + i * 7), k = i / Math.max(1, n - 1), L = w < 700 ? 74 : 118, amp = crest * 0.32;
  const off = r() * L, y = (x: number) => { const t = (((x + off) % L) + L) % L / L; return crest - amp * Math.pow(Math.abs(Math.sin(t * Math.PI)), 0.7) + amp * 0.6; };
  const top = mix(p.waterLight, p.water, 0.25 + k * 0.6), low = mix(p.water, p.waterDark, k);
  c.globalAlpha = last ? 0.9 : 1;
  fillBelow(c, y, w, h, last ? (() => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, low); g.addColorStop(1, low + '00'); return g; })() : vgrad(c, 0, h * 0.8, mix(top, low, 0.4), mix(top, PAPER, 0.75)));
  c.globalAlpha = 1;
  c.strokeStyle = mix(top, '#ffffff', 0.55); c.lineWidth = w < 700 ? 2.5 : 4; c.lineCap = 'round'; c.beginPath();
  for (let x = -2; x <= w; x += 4) (x < 0 ? c.moveTo(x, y(x)) : c.lineTo(x, y(x))); c.stroke();
  c.strokeStyle = mix(top, '#ffffff', 0.2);
  for (let q = 0; q < w / 16; q++) { const x = r() * w, yy = crest + 8 + r() * (h - crest) * (last ? 0.3 : 0.8), l = 12 + r() * 34; c.globalAlpha = last ? 0.35 : 0.55; c.lineWidth = 1 + r() * 2.2; c.beginPath(); c.moveTo(x, yy); c.quadraticCurveTo(x + l / 2, yy - 5, x + l, yy); c.stroke(); }
  c.globalAlpha = 1;
}

/** Stoneworts and pondweed rising from below, darker and bluer with depth. */
export function weeds(c: Ctx, w: number, h: number, p: Palette, u: number, seed: number, sides = true) {
  const r = rng(seed), n = w / (w < 700 ? 11 : 15);
  for (let i = 0; i < n; i++) {
    let t = r(); if (sides) t = t < 0.5 ? Math.pow(t * 2, 1.7) * 0.32 : 1 - Math.pow((1 - t) * 2, 1.7) * 0.32;
    const far = r(), x = t * w, hh = h * (0.25 + r() * 0.62), wd = (w < 700 ? 6 : 10) * (0.6 + r() * 0.8), ph = r() * 6, sway = u * (0.012 + r() * 0.022);
    const col = mix(pick(r, ['#5fa283', '#86b878', '#4f8f87', '#aec67e']), p.mid, 0.12 + far * 0.6), N = 26;
    const at = (q: number) => x + Math.sin(ph + q * (hh / u) * 9) * sway * (0.3 + q);
    c.fillStyle = col; c.beginPath(); c.moveTo(x - wd / 2, h);
    for (let k = 0; k <= N; k++) { const q = k / N; c.lineTo(at(q) - (wd / 2) * (1 - q * q), h - hh * q); }
    for (let k = N; k >= 0; k--) { const q = k / N; c.lineTo(at(q) + (wd / 2) * (1 - q * q), h - hh * q); } c.fill();
    c.strokeStyle = mix(col, '#e6ff9a', 0.22); c.lineWidth = 1.2; c.beginPath(); for (let k = 0; k <= N; k++) { const q = k / N; k ? c.lineTo(at(q) - wd * 0.12, h - hh * q) : c.moveTo(at(q), h); } c.stroke();
    if (i % 3 === 0) for (let k = 2; k < hh / 20; k++) { const q = k / (hh / 20), y = h - hh * q, s = k % 2 ? 1 : -1; dab(c, at(q) + s * wd * 1.3, y, wd * 3 * (1.1 - q * 0.6), wd * 0.6, s > 0 ? -0.5 : Math.PI + 0.5, col); }
  }
}

/** The lake floor: silt, stones and an old rowing boat. */
export function bed(c: Ctx, w: number, h: number, u: number) {
  const r = rng(77), f = ridge(r, u * 0.03, h * 0.55, w, 0.7);
  fillBelow(c, (x) => f(x) - u * 0.05, w, h, '#2a3a66');
  const s = Math.min(1, w / 900) * 0.9 + 0.1, bx = w * 0.66, by = f(bx) - 4;
  c.save(); c.translate(bx, by); c.rotate(-0.13); c.scale(s, s);
  c.fillStyle = '#3f527f'; c.beginPath(); c.moveTo(-190, -52); c.quadraticCurveTo(0, 6, 190, -66); c.quadraticCurveTo(140, 44, 10, 46); c.quadraticCurveTo(-130, 44, -190, -52); c.fill();
  c.strokeStyle = '#5a6e9c'; c.lineWidth = 4; for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(-176 + k * 12, -34 + k * 18); c.quadraticCurveTo(0, 20 + k * 13, 172 - k * 14, -46 + k * 20); c.stroke(); }
  c.fillStyle = '#2a3a66'; c.beginPath(); c.moveTo(-60, 14); c.lineTo(-22, 8); c.lineTo(-30, 34); c.lineTo(-66, 36); c.fill();
  c.restore();
  fillBelow(c, f, w, h, vgrad(c, h * 0.5, h, '#334672', '#1d2848'));
  for (let i = 0; i < w / 14; i++) { const x = r() * w, y = f(x) + r() * h * 0.3, R = 4 + r() * r() * 34 * (0.5 + s * 0.5); c.fillStyle = mix('#506594', '#2f4170', r()); c.beginPath(); c.ellipse(x, y, R, R * 0.62, r() * 0.4, 0, TAU); c.fill(); c.fillStyle = 'rgba(130,170,230,.12)'; c.beginPath(); c.ellipse(x - R * 0.2, y - R * 0.2, R * 0.6, R * 0.28, 0, 0, TAU); c.fill(); }
}
