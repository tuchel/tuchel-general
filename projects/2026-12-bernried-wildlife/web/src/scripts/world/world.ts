// The descent: lays out who is at home this month and moves the air, the water and the light as you scroll.
import { month as startMonth } from '../app';
import { between, MONTHS, mix, palette, PAPER, type Palette } from './season';
import { alps, bed, canopy, drips, fillBelow, reeds, ridge, rng, terrace, village, wave, weeds, type Perch } from './paint';
import { airAndWater, weather } from './sky';
import { wash, type Wash } from './wash';
import { cancel, turn, type Sheet } from './turn';

type Fact = [string, string, string, string, string, string, number, number, number, number, number];
interface Animal { id: string; en: string; de: string; line: string; zone: string; pose: string; home: number; band: number; cm: number; w: number; h: number }
const rows: Fact[] = JSON.parse(document.getElementById('rows')!.textContent!);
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
  const view = small ? 1 : Math.max(0.66, Math.min(1.12, W / 1440, U / 800)), k = small ? 15.5 : 23 * view, cm = Math.max(4, Math.min(a.cm, 150)), insect = a.pose === 'flit';
  let s = k * Math.pow(cm, insect ? 0.62 : 0.545);
  if (a.pose === 'fly') s *= 1.18; if (a.pose === 'swim') s *= 1.05;
  return Math.max(small ? 58 : 84 * view, Math.min(s, small ? 205 : 330 * view));
};
const box = (a: Animal, f = 1): [number, number] => { const L = longSide(a) * f, r = a.w / a.h; return r >= 1 ? [L, L / r] : [L * r, L]; };

/* ------------------------------------------------------------------ making things */
type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => void;
let sheets: Sheet[] = [];
function canvas(parent: HTMLElement, left: number, top: number, w: number, h: number, z: number) {
  const cv = document.createElement('canvas'); cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.dataset.made = '';
  cv.style.cssText = `top:${top}px;left:${left}px;width:${w}px;height:${h}px;z-index:${z}`; parent.append(cv); return cv;
}
/** Paint now, and remember how, so that the next month can be painted over this one. */
function lay(on: HTMLCanvasElement[], how: Wash[], draw: Sheet['draw'], keep = true) {
  draw(on.map((cv) => { const c = cv.getContext('2d')!; c.scale(dpr, dpr); return c; })); on.forEach((cv, i) => wash(cv, dpr, how[i]));
  if (keep) sheets.push({ on, how, draw, scale: dpr });
}
function sheet(parent: HTMLElement, top: number, h: number, z: number, draw: Draw, over = 0, how: Wash = {}, keep = true) {
  const w = W + over * 2; lay([canvas(parent, -over, top, w, h, z)], [{ seed: top * 0.013 + z, ...how }], ([c]) => draw(c, w, h), keep);
}

/** A place where animals can be. Their names hang in front of the whole world, so that no grass and no wave covers them. */
interface Stage { id: string; el: HTMLElement; names: HTMLElement; top: number }
const down = (e: HTMLElement | null) => { let y = 0; while (e && e !== world) { y += e.offsetTop; e = e.offsetParent as HTMLElement; } return y; };
function stage(id: string, zone: string, el: HTMLElement, sway = ''): Stage {
  const names = document.createElement('div'), top = down(el); names.className = 'names'; names.dataset.made = ''; names.dataset.z = zone; names.ariaHidden = 'true'; names.style.top = top + 'px'; world.append(names);
  if (sway) for (const e of [el, names]) e.style.animation = sway;
  return { id, el, names, top };
}
function row(parent: HTMLElement, top: number, h: number, z: number, cls = '') {
  const el = document.createElement('div'); el.className = 'strip-row' + cls; el.dataset.made = ''; el.style.cssText = `top:${top}px;height:${h}px;z-index:${z}`; parent.append(el); return el;
}

interface Actor { el: HTMLAnchorElement; note: HTMLElement; st: Stage; a: Animal; x: number; y: number; w: number; h: number; top: number; deep: number; nx: number; ny: number }
let actors: Actor[] = [], old = new Map<string, Actor>(), turning = false;
const seeded = (id: string) => { let h = 7; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0; return rng(h); };
const put = (o: Actor, dy = 0) => { o.el.style.translate = `${o.x.toFixed(1)}px ${(o.y + dy).toFixed(1)}px`; o.note.style.translate = `${o.nx.toFixed(1)}px ${(o.ny + dy).toFixed(1)}px`; };
const stays = (st: Stage, a: Animal) => { const o = old.get(a.id); return o && o.st === st ? o : null; };
function actor(st: Stage, a: Animal, x: number, y: number, w: number, h: number, opt: { flip?: boolean; deep?: number; z?: number } = {}) {
  const was = stays(st, a);
  if (was) { old.delete(a.id); was.x = x; was.y = y; actors.push(was); return was; }
  const r = seeded(a.id), el = document.createElement('a');
  el.className = `an ${a.pose}${opt.flip ? ' flip' : ''}${turning ? ' coming' : ''}`; el.href = `${base}species/${a.id}/`; el.dataset.id = a.id; el.dataset.made = '';
  el.setAttribute('aria-label', `${a.en}, ${a.de}`);
  el.style.cssText = `width:${w.toFixed(1)}px;height:${h.toFixed(1)}px;--v:${r().toFixed(2)};--d:${(-r() * 12).toFixed(1)}s;${opt.z ? `z-index:${opt.z}` : ''}`;
  const s = document.createElement('span'), i = new Image(); i.alt = ''; i.decoding = 'async'; i.loading = 'lazy'; i.width = Math.round(w); i.height = Math.round(h);
  i.src = `${base}media/cut/${a.id}-${Math.max(w, h) * Math.min(devicePixelRatio, 2) > 180 ? 440 : 160}.webp`;
  s.append(i); el.append(s); st.el.append(el);
  const note = document.createElement('em'), de = document.createElement('i'); note.textContent = a.en; de.lang = 'de'; de.textContent = a.de; note.append(de); note.className = turning ? 'coming' : ''; st.names.append(note);
  const o: Actor = { el, note, st, a, x, y, w, h, top: 0, deep: opt.deep ?? 0, nx: x, ny: y + h };
  if (turning) setTimeout(() => { el.classList.remove('coming'); note.classList.remove('coming'); }, TURN + 600);
  actors.push(o); return o;
}

/** Drop animals into a free area so that nobody sits on anybody. Bigger first; whoever was here last month stays. */
function scatter(st: Stage, list: Animal[], y0: number, y1: number, opt: { f?: number; avoid?: Box4[]; deep?: boolean; z?: number } = {}) {
  const placed: Box4[] = (opt.avoid ?? []).slice(), r = rng(5 + month), room = small ? 30 : 38, wide = small ? 74 : 104;
  const keep = (x: number, y: number, w: number, h: number) => { const ww = Math.max(w, wide); placed.push([x + (w - ww) / 2, y, ww, h + room]); };
  for (const a of list) { const o = stays(st, a); if (o) { actor(st, a, o.x, o.y, o.w, o.h); keep(o.x, o.y, o.w, o.h); } }
  for (const a of list.filter((a) => !actors.some((o) => o.a === a)).sort((p, q) => longSide(q) - longSide(p))) {
    const [w, h] = box(a, opt.f ?? 1), ww = Math.max(w, wide), hh = h + room; let best: [number, number] | null = null, score = -1e9;
    for (let k = 0; k < 160; k++) {
      const x = -w * 0.12 + r() * (W - w * 0.76), y = y0 + r() * Math.max(1, y1 - y0 - h), bx = x + (w - ww) / 2;
      let gap = 1e9;
      for (const [px, py, pw, ph] of placed) { const dx = Math.max(px - (bx + ww), bx - (px + pw)), dy = Math.max(py - (y + hh), y - (py + ph)); gap = Math.min(gap, Math.max(dx, dy)); }
      if (gap > score) { score = gap; best = [x, y]; if (gap > 60) break; }
    }
    if (!best) continue;
    keep(best[0], best[1], w, h);
    actor(st, a, best[0], best[1], w, h, { deep: opt.deep ? (r() - 0.35) * 0.34 : 0, flip: r() < 0.5 && !['fly'].includes(a.pose), z: opt.z });
  }
}

/** Feet on the ground: share a crowd out among rows, evenly. From month to month everyone keeps their row and their order in it. */
interface Row { st: Stage; ground: (x: number) => number; sink?: number; z?: number }
function line(places: Row[], list: Animal[], f: number) {
  const inRow: [Animal, number, number][][] = places.map(() => []), sum = places.map(() => 0);
  const add = (i: number, a: Animal) => { const [w, h] = box(a, f); inRow[i].push([a, w, h]); sum[i] += w; };
  const news = list.filter((a) => { const i = places.findIndex((p) => stays(p.st, a)); if (i >= 0) add(i, a); return i < 0; });
  for (const a of news) add(sum.indexOf(Math.min(...sum)), a);
  places.forEach((p, i) => {
    const all = inRow[i].map((x) => [seeded(x[0].id)(), x] as const).sort((q, s) => q[0] - s[0]).map((x) => x[1]); if (!all.length) return;
    const gap = (W * 0.98 - sum[i]) / (all.length + 0.6); let x = W * 0.01 + Math.max(0, gap * 0.8);
    for (const [a, w, h] of all) { actor(p.st, a, x, p.ground(x + w / 2) - h * (1 - (p.sink ?? 0.03)), w, h, { flip: seeded(a.id + '~')() < 0.5, z: p.z }); x += w + gap; }
  });
}

/* ------------------------------------------------------------------ build */
const HEIGHTS: Record<string, number> = { reeds: 1.35, open: 1.15, deep: 1.2 };
let waterY = 0, skyEnd = 0;

type Box4 = [x: number, y: number, w: number, h: number];
function headBox(z: HTMLElement): Box4[] {
  const h = z.querySelector<HTMLElement>('.fit'), p = z.querySelector<HTMLElement>('.head p, .lede'); if (!h) return [];
  const zr = z.getBoundingClientRect(), out: Box4[] = [];
  for (const e of h.children) { const b = e.getBoundingClientRect(); out.push([b.left - zr.left, b.top - zr.top, b.width, b.height * 0.8]); }
  if (p) { const b = p.getBoundingClientRect(); out.push([b.left - zr.left - 6, b.top - zr.top - 6, b.width + 12, b.height + 12]); }
  return out;
}

const atHome = (m: number, z: string, pose?: string) => animals.filter((a) => (a.home >> m) & 1 && a.zone === z && (!pose || pose.split(' ').includes(a.pose)));
/** What the scenery offers: branches to sit on, ground to stand on. It is the same in every month. */
let spots: { perches: Perch[]; stems: Perch[]; high: number; row: Record<string, Row[]>; on: Record<string, Stage> } = {} as any;

/** The landscape. Its shape is made for the busiest month, so that it can stay where it is while the seasons change. */
function scenery() {
  cancel(); document.querySelectorAll('[data-made]').forEach((x) => x.remove()); actors = []; sheets = []; old.clear();
  W = world.clientWidth; U = Math.max(560, Math.min(innerHeight, 1100)); small = W < 700; dpr = Math.min(devicePixelRatio || 1, small ? 1.6 : 1.5);
  world.style.setProperty('--u', U + 'px'); spots = { perches: [], stems: [], high: 0, row: { floor: [], meadow: [], surface: [], reeds: [] }, on: {} };
  // how much of a row the animals may fill: a few at a time are company, a hundred are a crowd
  const share = 0.6;
  const need = (z: string, pose: string | undefined, f: number, fill = share) => Math.max(...MONTHS.map((_, m) => atHome(m + 1, z, pose).reduce((t, a) => t + box(a, f)[0], 0))) / (W * fill);
  const nFloor = Math.max(2, Math.ceil(need('floor', 'stand', small ? 1.02 : 1.1))), nMeadow = Math.max(small ? 3 : 2, Math.ceil(need('meadow', 'stand', small ? 1.02 : 1.1))), nLake = Math.max(4, Math.ceil(need('surface', undefined, small ? 1.12 : 1.05, 0.85)));
  const nTree = Math.max(3, Math.min(small ? 24 : 12, Math.ceil(need('canopy', undefined, small ? 1.02 : 1.05, small ? 0.42 : 0.44))));
  const stepLand = small ? 0.33 : 0.34, stepLake = small ? 0.2 : 0.235, startF = small ? 0.62 : 0.56, startM = small ? 0.66 : 0.62;
  const tall: Record<string, number> = { canopy: (small ? 0.72 : 0.7) + nTree * (small ? 0.25 : 0.3), floor: startF + nFloor * stepLand, meadow: startM + nMeadow * stepLand, surface: (small ? 0.86 : 0.5) + nLake * stepLake };
  // the reeds are as deep as their crowd needs
  const nReeds = Math.max(...MONTHS.map((_, m) => atHome(m + 1, 'reeds').length)); tall.shallows = small ? 2 : 1.6; tall.sky = small ? 2.9 : 2.6; tall.reeds = Math.max(HEIGHTS.reeds, 0.45 + (nReeds * (small ? 21000 : 32000)) / (W * U));
  for (const [k, z] of Object.entries(zones)) if (k !== 'bottom') z.style.setProperty('--h', String(tall[k] ?? HEIGHTS[k]));
  const H = (k: string) => zones[k].offsetHeight;
  for (const k of ['sky', 'canopy', 'reeds', 'shallows', 'open', 'deep']) spots.on[k] = stage(k, k, zones[k]);

  /* sky */
  { const z = zones.sky, h = H('sky'), mh = U * 0.95;
    sheet(z, h - mh * 0.99, mh, 0, (c, w, hh) => alps(c, w, hh, P));
    sheet(z, h - U * 0.42, U * 0.56, 1, (c, w, hh) => village(c, w, hh, P)); }

  /* treetops */
  { const h = H('canopy'); sheet(zones.canopy, -U * 0.17, h + U * (0.17 + startF) + 24, 0, (c, w, hh) => { spots.perches = canopy(c, w, hh, P, U, nTree, h + U * 0.17); }, 0, { merge: 0.9 }); }

  /* forest floor and meadow: terraces */
  const land = (key: 'floor' | 'meadow', n: number, start: number, beyond: number) => {
    const z = zones[key], h = H(key), step = (h - start) / n, th0 = step + U * 0.3, fh = U * 0.17;
    for (let i = 0; i < n; i++) {
      const th = i === n - 1 ? th0 + beyond : th0, el = row(z, start + i * step - th0 * 0.3, th, 2 + i), place: Row = { st: stage(key + i, key, el), ground: () => 0, z: 1 };
      lay([canvas(el, 0, 0, W, th, 0), canvas(el, 0, th0 * 0.3 - fh * 0.62, W, fh, 3)], [{ seed: i * 5.3 + (key === 'floor' ? 0 : 60) }, { seed: i, loose: 0.6 }],
        ([c, front]) => { place.ground = terrace(c, front, W, th, fh, th0 * 0.3, P, key === 'floor' ? 'forest' : 'meadow', i, n, U); });
      spots.row[key].push(place);
    }
    spots.on[key] = stage(key, key, row(z, 0, h, 9));
  };
  land('floor', nFloor, U * startF, U * startM); land('meadow', nMeadow, U * startM, U * 0.42);

  /* reeds */
  { const z = zones.reeds, h = H('reeds');
    // one stand of reeds behind the other, as far up as the page goes
    const bank = (c: CanvasRenderingContext2D, w: number, foot: number, seed: number, density: number, tone: number) => {
      const stems: Perch[] = []; for (let k = Math.max(0, Math.round((foot - U * 0.95) / (U * 0.7))); k >= 0; k--) stems.push(...reeds(c, w, foot - k * U * 0.7, P, U, seed + k * 40, density, Math.min(0.6, tone + k * 0.06))); return stems;
    };
    sheet(z, U * 0.3, h + U * 0.35, 0, (c, w, hh) => { const g = c.createLinearGradient(0, 0, 0, hh); g.addColorStop(0, PAPER); g.addColorStop(0.35, mix(P.waterLight, PAPER, 0.3)); g.addColorStop(0.8, P.waterLight); g.addColorStop(1, PAPER); const f = ridge(rng(8), U * 0.02, U * 0.05, w); fillBelow(c, f, w, hh, g); bank(c, w, h * 0.62, 21, 1.1, 0.5); });
    sheet(z, h * 0.26, h * 0.76, 2, (c, w, hh) => { spots.stems = bank(c, w, hh, 22, 1.25, 0.12); drips(c, w, hh, U, 5); });
    for (let i = 0; i < (small ? 4 : 2); i++) { const y = h * (small ? 0.31 + i * 0.21 : 0.52 + i * 0.42); spots.row.reeds.push({ st: { ...spots.on.reeds, id: 'bank' + i }, ground: () => y, z: 4 + i }); }
    sheet(z, h * 0.5, h * 0.56, 8, (c, w, hh) => { reeds(c, w, hh, P, U * 0.82, 23, small ? 0.85 : 0.75, 0, small ? 0.36 : 0.42); drips(c, w, hh, U, 6); }); }

  /* the lake as a stage set: strips of water, ducks riding between them */
  { const z = zones.surface, h = H('surface'), n = nLake, start = U * (small ? 0.76 : 0.4), step = (h - start) / (n + 1);
    for (let i = 0; i <= n; i++) {
      const last = i === n, crest = small ? 26 : 38, hh = last ? U * 0.34 : step + crest + 8, el = row(z, start + step * (i + 1) - step * 0.42, hh, 2 + i);
      const st = stage('wave' + i, 'surface', el, `rock ${i % 2 ? 8.5 : 7}s ease-in-out infinite ${i % 2 ? 'alternate-reverse' : 'alternate'}`);
      if (!last) spots.row.surface.push({ st, ground: () => crest + (small ? 9 : 15), sink: 0.02, z: 0 });
      sheet(el, 0, hh, 1, (c, w, q) => wave(c, w, q, P, i, n + 1, crest, last), W * 0.03);
    } }

  /* under water */
  { sheet(zones.shallows, 0, H('shallows') * 0.98, 0, (c, w, hh) => weeds(c, w, hh, P, U, 51));
    const b = zones.bottom, bh = b.offsetHeight; sheet(b, bh - U * 0.42, U * 0.42, 0, (c, w, hh) => bed(c, w, hh, U), 0, {}, false); }

  skyEnd = zones.canopy.offsetTop; waterY = zones.shallows.offsetTop;
  air?.size(innerWidth, innerHeight, small ? 0.8 : 0.6); air?.world(innerHeight / U, skyEnd / U, waterY / U, (zones.bottom.offsetTop + U * 0.6) / U, U); air?.colors(P); shown = P; bits.size(innerWidth, innerHeight);
}

/** Who is there this month, and where. */
function cast() {
  old = new Map(actors.map((o) => [o.a.id, o])); actors = [];
  const home = animals.filter((a) => (a.home >> month) & 1), H = (k: string) => zones[k].offsetHeight;
  document.querySelectorAll<HTMLElement>('.tally').forEach((t) => { const z = t.closest<HTMLElement>('.zone')!.dataset.zone!, of = +t.dataset.of!, n = home.filter((a) => a.zone === z).length; t.textContent = n === of ? ` In ${MONTHS[month - 1]} all ${of} are at home.` : n === 0 ? ` In ${MONTHS[month - 1]} none of its ${of} residents show themselves.` : ` In ${MONTHS[month - 1]}, ${n} of ${of} are around.`; });
  $('.now').textContent = ` In ${MONTHS[month - 1]}, ${home.length} of them are around.`;
  // the common ones first
  const who = (z: string, pose?: string) => atHome(month, z, pose).map((a) => [a.band + seeded(a.id)() * 1.6, a] as const).sort((p, q) => p[0] - q[0]).map((x) => x[1]);
  const { on, row } = spots;

  /* sky */
  { const z = zones.sky, st = on.sky, t = $('.title', z).getBoundingClientRect(), zt = z.getBoundingClientRect().top, birds = who('sky');
    // the red kite, or whoever is largest today, crosses the title
    const lead = birds.find((b) => b.id === 'red-kite') ?? birds.find((b) => b.id === 'common-buzzard')!, s = small ? 0.8 : 0.4, lw = W * s, lh = (lw * lead.h) / lead.w;
    const ly = small ? t.bottom - zt + lh * 0.24 : t.bottom - zt - lh * 0.72, lx = small ? W * 0.21 : W * 0.56;
    const o = actor(st, lead, lx, ly, lw, lh, { deep: 0.12, z: 4 }), i = o.el.querySelector('img')!; if (!i.src.endsWith('-lead.webp')) i.src = `${base}media/cut/${lead.id}-lead.webp`;
    scatter(st, birds.filter((b) => b !== lead), t.bottom - zt + 10, H('sky') - U * 0.4, { avoid: [[lx, ly, lw, lh]], deep: true, f: small ? 1.05 : 1 }); }

  /* on branches and stems: whoever sat here stays, the others look for a free place */
  const sit = (st: Stage, list: Animal[], at: Perch[], f: number, foot: number, y0: number, taken: Box4[]) => {
    const r = rng(3 + month), rest = list.filter((a) => { const o = stays(st, a); if (!o) return true; taken.push([o.x, o.y, o.w, o.h]); actor(st, a, o.x, o.y, o.w, o.h); return false; });
    // where every place is taken, the last few move closer to their neighbors
    for (const m of [0.1, 0.24, 0.4]) at.map((p) => ({ ...p, k: r() })).sort((a, b) => a.k - b.k).forEach((p) => { const y = p.y + y0;
      for (let i = 0; i < rest.length; i++) { const a = rest[i], [w, h] = box(a, f), x = p.x - w / 2, t = y - h * foot;
        if (x < -w * 0.15 || x + w > W + w * 0.15 || taken.some(([bx, by, bw, bh]) => x + w * (1 - m) > bx && x + w * m < bx + bw && t + h * (1 - m) > by && t + h * m < by + bh)) continue;
        taken.push([x, t, w, h]); actor(st, a, x, t, w, h, { flip: r() < 0.5, z: 4 }); rest.splice(i, 1); break; } });
    return rest;
  };
  sit(on.canopy, who('canopy'), spots.perches, small ? 1.02 : 1.05, 0.95, -U * 0.17, headBox(zones.canopy));

  for (const key of ['floor', 'meadow'] as const) {
    line(row[key], who(key, 'stand'), small ? 1.02 : 1.1); const z = zones[key];
    const busy = actors.filter((o) => row[key].some((p) => p.st === o.st)).map((o) => [o.x, o.y + o.st.top - z.offsetTop, o.w, o.h] as Box4);
    scatter(on[key], who(key, 'flit'), U * 0.2, H(key) - U * 0.05, { avoid: [...headBox(z), ...busy], z: 5 });
  }

  { const st = on.reeds, h = H('reeds'), taken = headBox(zones.reeds);
    line(row.reeds, who('reeds', 'stand'), 1); taken.push(...actors.filter((o) => o.st.id.startsWith('bank')).map((o) => [o.x, o.y, o.w, o.h] as Box4));
    const left = sit(st, who('reeds', 'sit'), spots.stems, 1.05, 0.7, h * 0.26, taken);
    scatter(st, [...left, ...who('reeds', 'flit'), ...who('reeds', 'fly')], U * 0.2, h * 0.92, { avoid: taken, z: 5 }); }

  line(row.surface, who('surface'), small ? 1.12 : 1.05);
  scatter(on.shallows, who('shallows'), U * 0.12, H('shallows'), { avoid: headBox(zones.shallows), deep: true, z: 4, f: small ? 1.1 : 1.15 });
  scatter(on.open, who('open'), U * 0.42, H('open') - U * 0.05, { avoid: headBox(zones.open), deep: true, z: 4, f: 1.5 });
  scatter(on.deep, who('deep'), U * 0.5, H('deep') - U * 0.1, { avoid: headBox(zones.deep), z: 4, f: small ? 1.55 : 1.6 });

  for (const o of old.values()) { o.el.classList.add('going'); o.note.classList.add('going'); if (here === o) name(null); if (hover === o) hover = null; setTimeout(() => { o.el.remove(); o.note.remove(); }, 1000); }
  old.clear(); for (const o of actors) o.top = o.st.top + o.y;
  world.classList.toggle('snow', P.snow > 0.5); names(); actors.forEach((o) => put(o)); watch(); lastY = -1; ask = true;
}
const mark = () => document.querySelectorAll<HTMLElement>('.strip .year button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.m! === month)));
function build() { P = palette(month); turning = false; scenery(); cast(); mark(); }

/** Write a name beside every animal: under its feet if there is room, otherwise wherever it covers the least. */
function names() {
  type B = [l: number, t: number, r: number, b: number];
  const lap = (a: B, b: B) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const wr = world.getBoundingClientRect(), edge = small ? 6 : 24;
  const heads = [...document.querySelectorAll('.head p, .head .fit > span, .title .fit > span, .lede')].map((e) => { const b = e.getBoundingClientRect(); return [b.left - wr.left, b.top - wr.top, b.right - wr.left, b.bottom - wr.top - (e.matches('p') ? 0 : b.height * 0.2)] as B; });
  const all = actors.map((o) => { const t = o.top; return { o, w: o.note.offsetWidth, h: o.note.offsetHeight, body: [o.x + o.w * 0.1, t + o.h * 0.08, o.x + o.w * 0.9, t + o.h * 0.95] as B, at: null as B | null, near: [] as number[], heads: [] as B[] }; });
  const R = small ? 190 : 300; all.forEach((p, i) => { const zone: B = [p.body[0] - R, p.body[1] - R, p.body[2] + R, p.body[3] + R]; p.near = all.flatMap((q, j) => (j !== i && lap(zone, q.body) ? [j] : [])); p.heads = heads.filter((h) => lap(zone, h)); });
  const order = all.map((_, i) => i).sort((a, b) => all[a].body[1] - all[b].body[1]);
  // a few rounds, so that early choices can still make way for later ones
  for (let round = 0; round < 5; round++) for (const i of order) {
    const p = all[i], { o, w, h } = p, foot = o.a.pose === 'sit' ? (small ? 12 : 20) : o.a.pose === 'stand' ? 11 : 1, area = w * h, mid = o.x + o.w / 2 - w / 2, under = o.top + o.h + foot, over = o.top - h - 1, far = o.w * 0.34 + w * 0.2;
    let best = 1e9; const now = p.at;
    const test = (x: number, y: number, dislike: number) => {
      x = Math.max(edge, Math.min(W - edge - w, x)); const b: B = [x, y, x + w, y + h]; let c = dislike;
      for (const k of p.heads) c += (lap(b, k) / area) * 120;
      c += (lap(b, p.body) / area) * 30;
      for (const j of p.near) { const q = all[j]; c += (lap(b, q.body) / area) * 70; if (q.at) c += (lap(b, q.at) / area) * 110; }
      if (c < best) { best = c; p.at = b; }
    };
    if (now) test(now[0], now[1], 0.4);
    test(mid, under, 0); for (const s of [-1, 1]) { test(mid + s * far * 0.5, under, 0.8); test(mid + s * far, under, 1.6); test(mid + s * far, over, 3.4); }
    test(mid, over, 2.4); const left = o.x - w + o.w * 0.06, right = o.x + o.w * 0.94;
    for (const v of [0.5, 0.8, 0.2]) for (const x of [left, right]) test(x, o.top + o.h * v - h / 2, 3);
    for (const d of [0.45, 0.9]) for (const s of [0, -1, 1]) { test(mid + s * far, under + h * d, 2.5 + d * 2); test(mid + s * far, over - h * d, 4 + d * 2); }
    for (const v of [0.86, 0.12]) test(mid, o.top + o.h * v - h / 2, 2);
  }
  for (const { o, at } of all) { o.nx = at![0]; o.ny = at![1] - o.st.top; }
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
  if (tint) { const k = Math.min(1, (performance.now() - tint.t0) / TURN); shown = between(tint.from, tint.to, k * k * (3 - 2 * k)); air?.colors(shown); lastDraw = -1; if (k === 1) tint = null; }
  if (air && (moved || lastDraw < 0 || (!still && now - lastDraw > 40))) { air.draw(y / U, now / 1000); lastDraw = now; }
  if (!still && y < zones.bottom.offsetTop) bits.draw(dt, now / 1000, month, y - prevY, waterY - y); prevY = y;
  if (moved) {
    const mid = y + innerHeight / 2;
    for (const a of seen) if (a.deep) put(a, (a.top + a.h / 2 - mid) * a.deep);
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
const TURN = still ? 500 : 2800;
let shown = P, tint: { from: Palette; to: Palette; t0: number } | null = null, calm = 0;
function setMonth(m: number) {
  if (m === month) return;
  month = m; sessionStorage.setItem('month', String(m)); mark(); P = palette(m);
  turn(sheets, TURN, () => {
    tint = { from: shown, to: P, t0: performance.now() }; turning = !still; world.classList.toggle('turning', turning); cast(); turning = false;
    clearTimeout(calm); calm = window.setTimeout(() => world.classList.remove('turning'), TURN);
  });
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
