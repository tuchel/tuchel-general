// The descent: lays out who is at home this month and moves the air, the water and the light as you scroll.
import { month as startMonth } from '../app';
import { MONTHS, mix, palette, PAPER, type Palette } from './season';
import { alps, bed, canopy, drips, fillBelow, reeds, ridge, rng, terrace, village, wave, weeds, type Perch } from './paint';
import { airAndWater, weather } from './sky';
import { wash, type Wash } from './wash';

type Row = [string, string, string, string, string, string, number, number, number, number, number];
interface Animal { id: string; en: string; de: string; line: string; zone: string; pose: string; home: number; band: number; cm: number; w: number; h: number }
const rows: Row[] = JSON.parse(document.getElementById('rows')!.textContent!);
const animals: Animal[] = rows.map(([id, en, de, line, zone, pose, home, band, cm, w, h]) => ({ id, en, de, line, zone, pose, home, band, cm, w, h }));
const base = document.documentElement.dataset.base!;
const world = document.getElementById('world')!, $ = <T extends HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s)!;
const zones = Object.fromEntries([...document.querySelectorAll<HTMLElement>('.zone')].map((z) => [z.dataset.zone!, z]));
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

let month = startMonth(), P: Palette = palette(month), W = 0, U = 0, small = true, dpr = 1;
const air = airAndWater($('#air') as unknown as HTMLCanvasElement, still), bits = weather($('#weather') as unknown as HTMLCanvasElement);

/* ------------------------------------------------------------------ sizes */
// Bigger animals are bigger, but the scale is squeezed so that a wren and an eagle fit the same world.
const longSide = (a: Animal) => {
  const k = small ? 15.5 : 23, cm = Math.max(4, Math.min(a.cm, 150)), insect = a.pose === 'flit';
  let s = k * Math.pow(cm, insect ? 0.62 : 0.545);
  if (a.pose === 'fly') s *= 1.18; if (a.pose === 'swim') s *= 1.05;
  return Math.max(small ? 58 : 84, Math.min(s, small ? 205 : 330));
};
const box = (a: Animal, f = 1): [number, number] => { const L = longSide(a) * f, r = a.w / a.h; return r >= 1 ? [L, L / r] : [L * r, L]; };

/* ------------------------------------------------------------------ making things */
function sheet(parent: HTMLElement, top: number, h: number, z: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, over = 0, how: Wash = {}) {
  const cv = document.createElement('canvas'), w = W + over * 2, q = dpr;
  cv.width = Math.round(w * q); cv.height = Math.round(h * q);
  cv.style.cssText = `top:${top}px;left:${-over}px;width:${w}px;height:${h}px;z-index:${z}`;
  const c = cv.getContext('2d')!; c.scale(q, q); draw(c, w, h); wash(cv, q, { seed: top * 0.013 + z, ...how }); parent.append(cv); cv.dataset.made = '';
  return cv;
}
interface Actor { el: HTMLAnchorElement; a: Animal; x: number; y: number; w: number; h: number; top: number; deep: number }
let actors: Actor[] = [];
const seeded = (id: string) => { let h = 7; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0; return rng(h); };
function actor(parent: HTMLElement, a: Animal, x: number, y: number, w: number, h: number, opt: { flip?: boolean; deep?: number; z?: number } = {}) {
  const r = seeded(a.id), el = document.createElement('a');
  el.className = `an ${a.pose}${opt.flip ? ' flip' : ''}`; el.href = `${base}species/${a.id}/`; el.dataset.id = a.id; el.dataset.made = '';
  el.setAttribute('aria-label', `${a.en}, ${a.de}`);
  el.style.cssText = `width:${w.toFixed(1)}px;height:${h.toFixed(1)}px;translate:${x.toFixed(1)}px ${y.toFixed(1)}px;--v:${r().toFixed(2)};--d:${(-r() * 12).toFixed(1)}s;${opt.z ? `z-index:${opt.z}` : ''}`;
  const s = document.createElement('span'), i = new Image(); i.alt = ''; i.decoding = 'async'; i.loading = 'lazy'; i.width = Math.round(w); i.height = Math.round(h);
  i.src = `${base}media/cut/${a.id}-${Math.max(w, h) * Math.min(devicePixelRatio, 2) > 180 ? 440 : 160}.webp`;
  s.append(i); el.append(s); parent.append(el);
  const note = document.createElement('em'), de = document.createElement('i'); note.ariaHidden = 'true'; note.textContent = a.en; de.lang = 'de'; de.textContent = a.de; note.append(de); el.append(note);
  actors.push({ el, a, x, y, w, h, top: 0, deep: opt.deep ?? 0 });
  return el;
}

/** Drop animals into a free area so that nobody sits on anybody. Bigger first; returns who found no room. */
function scatter(parent: HTMLElement, list: Animal[], y0: number, y1: number, opt: { f?: number; pad?: number; avoid?: [number, number, number, number][]; deep?: boolean; z?: number } = {}) {
  const placed: [number, number, number, number][] = (opt.avoid ?? []).slice(), pad = opt.pad ?? 0.86, r = rng(5 + month);
  for (const a of list.slice().sort((p, q) => longSide(q) - longSide(p))) {
    const [w, h] = box(a, opt.f ?? 1); let best: [number, number] | null = null, score = -1e9;
    for (let k = 0; k < 70; k++) {
      const x = -w * 0.12 + r() * (W - w * 0.76), y = y0 + r() * Math.max(1, y1 - y0 - h);
      let gap = 1e9;
      for (const [px, py, pw, ph] of placed) { const dx = Math.max(px - (x + w), x - (px + pw)), dy = Math.max(py - (y + h), y - (py + ph)); gap = Math.min(gap, Math.max(dx, dy)); }
      if (gap > score) { score = gap; best = [x, y]; if (gap > 90) break; }
    }
    if (!best || (placed.length && score < -Math.min(w, h) * (1 - pad))) continue;
    placed.push([best[0], best[1], w, h]);
    actor(parent, a, best[0], best[1], w, h, { deep: opt.deep ? (r() - 0.35) * 0.34 : 0, flip: r() < 0.5 && !['fly'].includes(a.pose), z: opt.z });
  }
}

/** Feet on a line: fill a row from one side to the other. Returns those left over. */
function line(parent: HTMLElement, list: Animal[], ground: (x: number) => number, opt: { sink?: number; z?: number; f?: number; from?: number } = {}) {
  const rest: Animal[] = []; let x = opt.from ?? W * 0.02; const r = rng(list.length + 3 + month);
  const row: [Animal, number, number][] = [];
  let sum = 0;
  for (const a of list) { const [w, h] = box(a, opt.f ?? 1); if (sum + w * 0.94 < W * 0.98 - x) { row.push([a, w, h]); sum += w; } else rest.push(a); }
  const gap = Math.max(-8, (W - x - sum) / (row.length + 0.6)); x += gap * (0.2 + r() * 0.6);
  for (const [a, w, h] of row) { actor(parent, a, x, ground(x + w / 2) - h * (1 - (opt.sink ?? 0.03)), w, h, { flip: r() < 0.5, z: opt.z }); x += w + gap; }
  return rest;
}

/* ------------------------------------------------------------------ build */
const HEIGHTS: Record<string, number> = { sky: 2.4, reeds: 1.35, shallows: 1.45, open: 1.15, deep: 1.2 };
let ROWS: Record<string, number> = {};
let waterY = 0, skyEnd = 0, total = 0;

function headBox(z: HTMLElement): [number, number, number, number][] {
  const h = z.querySelector<HTMLElement>('.fit'), p = z.querySelector<HTMLElement>('.head p, .lede'); if (!h) return [];
  const zr = z.getBoundingClientRect(), out: [number, number, number, number][] = [];
  for (const e of h.children) { const b = e.getBoundingClientRect(); out.push([b.left - zr.left, b.top - zr.top, b.width, b.height * 0.8]); }
  if (p) { const b = p.getBoundingClientRect(); out.push([b.left - zr.left - 6, b.top - zr.top - 6, b.width + 12, b.height + 12]); }
  return out;
}

function build() {
  document.querySelectorAll('[data-made]').forEach((x) => x.remove()); actors = [];
  W = world.clientWidth; U = Math.max(560, Math.min(innerHeight, 1100)); small = W < 700; dpr = Math.min(devicePixelRatio || 1, small ? 2 : 1.5);
  world.style.setProperty('--u', U + 'px');
  P = palette(month); world.classList.toggle('snow', P.snow > 0.5);
  const home = animals.filter((a) => (a.home >> month) & 1);
  const who = (z: string, pose?: string) => { const r = rng(40 + month); return home.filter((a) => a.zone === z && (!pose || pose.split(' ').includes(a.pose))).map((a) => [a.band + r() * 1.6, a] as const).sort((p, q) => p[0] - q[0]).map((x) => x[1]); };

  // As many branches, terraces and waves as the crowd needs, and no more.
  const need = (l: Animal[], f = 1) => l.reduce((t, a) => t + box(a, f)[0], 0) / (W * 0.93);
  const nFloor = Math.max(2, Math.ceil(need(who('floor', 'stand'), small ? 1.02 : 1.1))), nMeadow = Math.max(small ? 3 : 2, Math.ceil(need(who('meadow', 'stand'), small ? 1.02 : 1.1))), nLake = Math.max(4, Math.ceil(need(who('surface'), small ? 1.12 : 1.05)) + 1);
  const nTree = Math.max(3, Math.min(small ? 12 : 6, Math.ceil(need(who('canopy'), small ? 1.02 : 1.05) * (small ? 1.25 : 1.35))));
  const stepLand = small ? 0.235 : 0.3, stepLake = small ? 0.2 : 0.235, startF = small ? 0.62 : 0.56, startM = small ? 0.66 : 0.62;
  ROWS = { canopy: (small ? 0.72 : 0.7) + nTree * (small ? 0.23 : 0.29), floor: startF + nFloor * stepLand, meadow: startM + nMeadow * stepLand, surface: (small ? 0.62 : 0.5) + nLake * stepLake };
  for (const [k, z] of Object.entries(zones)) if (k !== 'bottom') z.style.setProperty('--h', String(ROWS[k] ?? HEIGHTS[k]));
  const H = (k: string) => zones[k].offsetHeight;

  /* sky */
  { const z = zones.sky, h = H('sky'), mh = U * 0.95;
    sheet(z, h - mh * 0.99, mh, 0, (c, w, hh) => alps(c, w, hh, P));
    sheet(z, h - U * 0.42, U * 0.56, 1, (c, w, hh) => village(c, w, hh, P));
    const t = $('.title', z).getBoundingClientRect(), zt = z.getBoundingClientRect().top, birds = who('sky');
    // the red kite, or whoever is largest today, crosses the title
    const lead = birds.find((b) => b.id === 'red-kite') ?? birds.find((b) => b.id === 'common-buzzard')!, s = small ? 0.8 : 0.4, lw = W * s, lh = (lw * lead.h) / lead.w;
    const fit = $('.title .fit', z).getBoundingClientRect(), ly = small ? t.bottom - zt + lh * 0.24 : t.bottom - zt - lh * 0.72, lx = small ? W * 0.21 : W * 0.56;
    actor(z, lead, lx, ly, lw, lh, { deep: 0.12, z: 4 }).querySelector('img')!.src = `${base}media/cut/${lead.id}-lead.webp`;
    scatter(z, birds.filter((b) => b !== lead).slice(0, small ? 13 : 24), t.bottom - zt + 10, h - U * 0.4, { avoid: [[lx, ly, lw, lh]], deep: true, f: small ? 1.05 : 1 }); }

  /* treetops */
  { const z = zones.canopy, h = H('canopy'); let perches: Perch[] = []; const n = nTree;
    sheet(z, -U * 0.17, h + U * (0.17 + startF) + 24, 0, (c, w, hh) => { perches = canopy(c, w, hh, P, U, n, h + U * 0.17); }, 0, { merge: 0.9 });
    const list = who('canopy'), taken: [number, number, number, number][] = headBox(z), r = rng(3 + month);
    perches.map((p) => ({ ...p, k: r() })).sort((a, b) => a.k - b.k).forEach((p) => {
      const y = p.y - U * 0.17;
      for (let i = 0; i < list.length; i++) { const a = list[i], [w, hh] = box(a, small ? 1.02 : 1.05), x = p.x - w / 2, t = y - hh * 0.95;
        if (x < -w * 0.15 || x + w > W + w * 0.15 || taken.some(([bx, by, bw, bh]) => x + w * 0.9 > bx && x + w * 0.1 < bx + bw && t + hh * 0.92 > by && t + hh * 0.08 < by + bh)) continue;
        taken.push([x, t, w, hh]); actor(z, a, x, t, w, hh, { flip: r() < 0.5, z: 4 }); list.splice(i, 1); break; }
    }); }

  /* forest floor and meadow: terraces */
  const land = (key: 'floor' | 'meadow', n: number, start: number, beyond: number) => {
    const z = zones[key], h = H(key), step = (h - start) / n, th0 = step + U * 0.3, fh = U * 0.17; let stand = who(key, 'stand');
    const rowsOf = Math.max(1, Math.ceil(stand.length / n));
    for (let i = 0; i < n; i++) {
      const th = i === n - 1 ? th0 + beyond : th0, top = start + i * step - th0 * 0.3; let g = (_: number) => 0;
      const row = document.createElement('div'); row.className = 'strip-row'; row.dataset.made = ''; row.style.cssText = `top:${top}px;height:${th}px;z-index:${2 + i}`; z.append(row);
      const front = document.createElement('canvas'), q = dpr; front.width = W * q; front.height = fh * q; const fc = front.getContext('2d')!; fc.scale(q, q);
      sheet(row, 0, th, 0, (c, w, hh) => { g = terrace(c, fc, w, hh, fh, th0 * 0.3, P, key === 'floor' ? 'forest' : 'meadow', i, n, U); });
      const take = stand.splice(0, small ? Math.max(rowsOf, 4) : Math.max(rowsOf, 9));
      const rest = line(row, take, g, { z: 1, f: small ? 1.02 : 1.1 }); stand.push(...rest);
      front.style.cssText = `top:${th0 * 0.3 - fh * 0.62}px;width:${W}px;height:${fh}px;z-index:3`; wash(front, q, { seed: i, loose: 0.6 }); row.append(front);
    }
    const flit = who(key, 'flit'), top = document.createElement('div'); top.className = 'strip-row'; top.dataset.made = ''; top.style.cssText = `top:0;height:${h}px;z-index:9`; z.append(top);
    const busy = actors.filter((a) => a.el.closest('.zone') === z).map((a) => { const o = (a.el.parentElement as HTMLElement).offsetTop; return [a.x, a.y + o, a.w, a.h] as [number, number, number, number]; });
    scatter(top, flit.slice(0, small ? 20 : 34), start * 0.35, h - U * 0.05, { avoid: [...headBox(z), ...busy], z: 5 });
  };
  land('floor', nFloor, U * startF, U * startM); land('meadow', nMeadow, U * startM, U * 0.42);

  /* reeds */
  { const z = zones.reeds, h = H('reeds'); let stems: Perch[] = [];
    sheet(z, U * 0.3, h + U * 0.35, 0, (c, w, hh) => { const g = c.createLinearGradient(0, 0, 0, hh); g.addColorStop(0, PAPER); g.addColorStop(0.35, mix(P.waterLight, PAPER, 0.3)); g.addColorStop(0.8, P.waterLight); g.addColorStop(1, PAPER); const f = ridge(rng(8), U * 0.02, U * 0.05, w); fillBelow(c, f, w, hh, g); reeds(c, w, h * 0.62, P, U, 21, 1.1, 0.5); });
    sheet(z, h * 0.26, h * 0.76, 2, (c, w, hh) => { stems = reeds(c, w, hh, P, U, 22, 1.25, 0.12); drips(c, w, hh, U, 5); });
    const r = rng(9 + month), sit = who('reeds', 'sit'), stand = who('reeds', 'stand'), taken = headBox(z);
    stems.map((s) => ({ ...s, k: r() })).sort((a, b) => a.k - b.k).forEach((s) => { const a = sit[0]; if (!a) return; const [w, hh] = box(a, 1.05), x = s.x - w / 2, y = s.y + h * 0.26 - hh * 0.7; if (x < 0 || x + w > W || taken.some(([bx, by, bw, bh]) => x + w > bx && x < bx + bw && y + hh > by && y < by + bh)) return; taken.push([x, y, w, hh]); sit.shift(); actor(z, a, x, y, w, hh, { z: 4, flip: r() < 0.5 }); });
    let left = stand; for (let i = 0; i < (small ? 4 : 2) && left.length; i++) { const yy = h * (small ? 0.62 + i * 0.12 : 0.76 + i * 0.2); const before = actors.length; left = line(z, left, () => yy, { z: 4 + i }); actors.slice(before).forEach((a) => taken.push([a.x, a.y, a.w, a.h])); }
    scatter(z, [...who('reeds', 'flit').slice(0, small ? 16 : 30), ...who('reeds', 'fly')], U * 0.2, h * 0.92, { avoid: taken, z: 5 });
    sheet(z, h * 0.5, h * 0.56, 8, (c, w, hh) => { reeds(c, w, hh, P, U * 0.82, 23, small ? 0.85 : 0.75, 0, small ? 0.36 : 0.42); drips(c, w, hh, U, 6); }); }

  /* the lake as a stage set: strips of water, ducks riding between them */
  { const z = zones.surface, h = H('surface'), n = nLake, start = U * (small ? 0.52 : 0.4), step = (h - start) / n; let list = who('surface');
    for (let i = 0; i < n; i++) {
      const last = i === n - 1, crest = small ? 26 : 38, hh = last ? U * 0.34 : step + crest + 8, top = start + step * (i + 1) - step * 0.42, row = document.createElement('div');
      row.className = 'strip-row rock'; row.dataset.made = ''; row.style.cssText = `top:${top}px;height:${hh}px;z-index:${2 + i}`; z.append(row);
      const take = list.splice(0, small ? 3 : 7);
      list.push(...line(row, take, () => crest + (small ? 9 : 15), { sink: 0.02, z: 0, f: small ? 1.12 : 1.05 }));
      const cv = sheet(row, 0, hh, 1, (c, w, q) => wave(c, w, q, P, i, n, crest, last), W * 0.03); void cv;
    } }

  /* under water */
  { const z = zones.shallows, h = H('shallows');
    sheet(z, 0, h * 0.98, 0, (c, w, hh) => weeds(c, w, hh, P, U, 51));
    scatter(z, who('shallows').slice(0, small ? 17 : 24), U * 0.12, h, { avoid: headBox(z), deep: true, z: 4, f: small ? 1.1 : 1.15 });
    scatter(zones.open, who('open'), U * 0.42, H('open') - U * 0.05, { avoid: headBox(zones.open), deep: true, z: 4, f: small ? 1.5 : 1.5 });
    scatter(zones.deep, who('deep'), U * 0.5, H('deep') - U * 0.1, { avoid: headBox(zones.deep), z: 4, f: small ? 1.55 : 1.6 });
    const b = zones.bottom, bh = b.offsetHeight; sheet(b, bh - U * 0.42, U * 0.42, 0, (c, w, hh) => bed(c, w, hh, U)); }

  /* numbers */
  skyEnd = zones.canopy.offsetTop; waterY = zones.shallows.offsetTop; total = zones.bottom.offsetTop + zones.bottom.offsetHeight;
  for (const a of actors) { let y = a.y, e = a.el.parentElement as HTMLElement; while (e && e !== world) { y += e.offsetTop; e = e.offsetParent as HTMLElement; } a.top = y; }
  document.querySelectorAll<HTMLElement>('.tally').forEach((t) => { const z = t.closest<HTMLElement>('.zone')!.dataset.zone!, of = +t.dataset.of!, n = home.filter((a) => a.zone === z).length; t.textContent = n === of ? ` In ${MONTHS[month - 1]} all ${of} are at home.` : n === 0 ? ` In ${MONTHS[month - 1]} none of its ${of} residents show themselves.` : ` In ${MONTHS[month - 1]}, ${n} of ${of} are around.`; });
  $('.now').textContent = ` In ${MONTHS[month - 1]}, ${home.length} of them are around.`;
  document.querySelectorAll<HTMLElement>('.strip .year button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.m! === month)));
  air?.size(innerWidth, innerHeight, small ? 0.8 : 0.6); air?.world(innerHeight / U, skyEnd / U, waterY / U, (zones.bottom.offsetTop + U * 0.6) / U, U); air?.colors(P); bits.size(innerWidth, innerHeight);
  notes(); watch(); lastY = -1; ask = true;
}

/** Keep the names that have room. Where the page is crowded, the strip at the bottom still says who is who. */
function notes() {
  type Box = { l: number; t: number; r: number; b: number; z: Element | null };
  const box = (el: Element, dx = 0, dy = 0): Box => { const b = el.getBoundingClientRect(); return { l: b.left + b.width * dx, r: b.right - b.width * dx, t: b.top + b.height * dy, b: b.bottom - b.height * dy, z: el.closest('.zone') }; };
  const hit = (a: Box, b: Box) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
  const bodies = actors.map((a) => box(a.el.querySelector('span')!, 0.12, 0.1)), names = actors.map((a) => box(a.el.querySelector('em')!, 0.02, 0.06));
  const kept: Box[] = [...document.querySelectorAll('.head p, .head .fit > span, .title .fit > span, .lede')].map((e) => box(e));
  const edge = world.getBoundingClientRect().left + (small ? 8 : 20);
  actors.map((a, i) => i).sort((p, q) => bodies[p].t - bodies[q].t).forEach((i) => {
    const n = names[i], out = n.l < edge || n.r > edge + W - (small ? 16 : 40) || kept.some((k) => hit(k, n)) || bodies.some((b, j) => j !== i && hit(b, n));
    actors[i].el.querySelector('em')!.classList.toggle('away', out); if (!out) kept.push(n);
  });
}

/* ------------------------------------------------------------------ living */
let seen = new Set<Actor>(), io: IntersectionObserver | null = null;
function watch() {
  io?.disconnect(); seen = new Set(); const by = new Map(actors.map((a) => [a.el, a]));
  io = new IntersectionObserver((es) => es.forEach((e) => { const a = by.get(e.target as HTMLAnchorElement)!; e.target.classList.toggle('on', e.isIntersecting); e.isIntersecting ? seen.add(a) : seen.delete(a); ask = true; }), { rootMargin: '12% 0px' });
  actors.forEach((a) => io!.observe(a.el));
}

// height over the water, by place in the world
function altitude(y: number) {
  const o = (k: string) => zones[k].offsetTop, S: [number, number][] = [[0, 1200], [o('canopy') - U * 0.6, 120], [o('canopy') + U * 0.2, 32], [o('floor'), 9], [o('meadow'), 6], [o('reeds'), 2], [o('surface'), 0], [o('shallows'), 0], [o('open'), -9], [o('deep'), -52], [o('bottom') + U * 0.2, -127.8]];
  for (let i = 1; i < S.length; i++) if (y <= S[i][0]) { const [a, b] = [S[i - 1], S[i]]; return a[1] + (b[1] - a[1]) * ((y - a[0]) / Math.max(1, b[0] - a[0])); }
  return -127.8;
}
const NAMES: Record<string, string> = Object.fromEntries(Object.entries(zones).map(([k]) => [k, k === 'sky' ? 'Sky' : k === 'bottom' ? 'The bottom' : zones[k].querySelector('h2 span')!.textContent!]));
const alt = $('#alt'), where = $('#where'), sub = $<HTMLAnchorElement>('#sub');
let here: Actor | null = null, hover: Actor | null = null, lastY = -1, ask = true, lastPick = 0, lastDraw = 0, prev = performance.now(), prevY = scrollY;

function name(a: Actor | null) {
  if (a === here) return; here?.el.classList.remove('here'); here = a; if (!a) return; a.el.classList.add('here');
  sub.href = a.el.href; sub.dataset.id = a.a.id; $('b', sub).textContent = a.a.en; $('i', sub).textContent = a.a.de; $('span', sub).textContent = a.a.line;
}
function frame(now: number) {
  requestAnimationFrame(frame);
  if (document.hidden) return;
  const y = scrollY, moved = y !== lastY, dt = Math.min(0.05, (now - prev) / 1000); prev = now;
  if (air && (moved || (!still && now - lastDraw > 40))) { air.draw(y / U, now / 1000); lastDraw = now; }
  if (!still && y < zones.bottom.offsetTop) bits.draw(dt, now / 1000, month, y - prevY, waterY - y); prevY = y;
  if (moved) {
    const mid = y + innerHeight / 2;
    for (const a of seen) if (a.deep) a.el.style.translate = `${a.x.toFixed(1)}px ${(a.y + (a.top + a.h / 2 - mid) * a.deep).toFixed(1)}px`;
    const m = altitude(mid); alt.textContent = Math.abs(m) < 0.5 ? '0 m' : `${m > 0 ? '+' : '−'}${Math.abs(m) >= 127.7 && m < 0 ? '127.8' : Math.round(Math.abs(m)).toLocaleString('en-US')} m`;
    let z = 'sky'; for (const k in zones) if (zones[k].offsetTop <= mid) z = k; where.textContent = NAMES[z];
    lastY = y; ask = true;
  }
  if (ask && now - lastPick > 90) {
    lastPick = now; ask = false;
    if (!hover) { const cx = innerWidth / 2, cy = y + innerHeight * 0.47; let best: Actor | null = null, d = 1e9; for (const a of seen) { const dy = a.top + a.h / 2 + (a.deep ? (a.top + a.h / 2 - y - innerHeight / 2) * a.deep : 0) - cy, q = Math.hypot((a.x + a.w / 2 - cx) * 0.55, dy) - Math.min(a.w, a.h) * 0.3; if (q < d) { d = q; best = a; } } if (best && d < innerHeight * 0.42) name(best); }
  }
}
world.addEventListener('pointerover', (e) => { if (e.pointerType !== 'mouse') return; const el = (e.target as Element).closest('.an'); hover = actors.find((a) => a.el === el) ?? null; if (hover) name(hover); else ask = true; });
world.addEventListener('focusin', (e) => { const a = actors.find((x) => x.el === (e.target as Element).closest('.an')); if (a) name(a); });

/* ------------------------------------------------------------------ month, size, way up */
async function setMonth(m: number) {
  if (m === month) return; const z = Object.keys(zones).filter((k) => zones[k].offsetTop <= scrollY + 5).pop()!, off = (scrollY - zones[z].offsetTop) / zones[z].offsetHeight;
  month = m; sessionStorage.setItem('month', String(m));
  const go = () => { build(); scrollTo({ top: zones[z].offsetTop + off * zones[z].offsetHeight, behavior: 'instant' as ScrollBehavior }); if (air) air.draw(scrollY / U, performance.now() / 1000); };
  const d = document as any; if (d.startViewTransition && !still) { const v = d.startViewTransition(go); v.finished?.catch?.(() => {}); } else go();
}
$('.strip .year').addEventListener('click', (e) => { const b = (e.target as Element).closest<HTMLElement>('button'); if (b) setMonth(+b.dataset.m!); });
$('#up').addEventListener('click', (e) => {
  e.preventDefault(); if (still) return scrollTo(0, 0);
  const from = scrollY, t0 = performance.now(), T = 7000; let stop = false; const quit = () => (stop = true);
  addEventListener('wheel', quit, { once: true, passive: true }); addEventListener('touchstart', quit, { once: true, passive: true });
  const step = (t: number) => { if (stop) return; const k = Math.min(1, (t - t0) / T), q = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; scrollTo({ top: from * (1 - q), behavior: 'instant' as ScrollBehavior }); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step);
});
let rw = innerWidth, rt = 0;
addEventListener('resize', () => { if (Math.abs(innerWidth - rw) < 2 && innerWidth < 900) { air?.size(innerWidth, innerHeight, 0.8); air?.world(innerHeight / U, skyEnd / U, waterY / U, (zones.bottom.offsetTop + U * 0.6) / U, U); bits.size(innerWidth, innerHeight); lastY = -1; return; } rw = innerWidth; clearTimeout(rt); rt = window.setTimeout(build, 200); });

Promise.all([document.fonts.load('40px Fondamento'), document.fonts.load('20px "La Belle Aurore"')]).catch(() => {}).then(() => requestAnimationFrame(() => {
  build(); requestAnimationFrame(frame);
  if (history.scrollRestoration === 'auto') { const s = sessionStorage.getItem('depth'); if (s && performance.getEntriesByType('navigation')[0] && (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming).type === 'back_forward') scrollTo({ top: +s, behavior: 'instant' as ScrollBehavior }); }
}));
addEventListener('pagehide', () => sessionStorage.setItem('depth', String(scrollY)));
