import { month } from './app';
import { MONTHS } from './world/season';
type Who = [string, string, number, number, number, number, number, number];
const chart = document.querySelector<HTMLElement>('.chart')!, D = JSON.parse(chart.dataset.json!) as { w: number; h: number; stops: { id: string; x: number; y: number; reach: number; who: string[] }[]; who: Record<string, Who> };
const base = document.documentElement.dataset.base!, stage = chart.querySelector<HTMLElement>('.stage')!, svg = chart.querySelector<SVGSVGElement>('.land')!, lake = chart.querySelector<SVGPathElement>('#lake')!, folk = chart.querySelector<HTMLElement>('.folk')!;
const secs = [...chart.querySelectorAll<HTMLElement>('.stop')], pins = [...chart.querySelectorAll<HTMLElement>('.pins a')], marks = [...pins, ...chart.querySelectorAll<HTMLElement>('.names span')].map((el) => ({ el, x: +el.dataset.x!, y: +el.dataset.y! }));
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let m = month(), W = 0, H = 0, wide = true, at = -1, cam = { x: 0, y: 0, s: 1 };

/* the land through the year: white, then green, then straw, then rust */
const SEASON = [['#e6ebf2', '#c3d2da', '#d3d3dc', '#6d9cc0'], ['#e6ebf2', '#c3d2da', '#d3d3dc', '#6d9cc0'], ['#dbe0b4', '#a9bf87', '#cdc09b', '#69a3c4'], ['#cfdf9f', '#94b974', '#c6c98d', '#5fa6c2'], ['#c0d68c', '#7faa66', '#b7c67f', '#57a5be'], ['#bcd189', '#76a162', '#b1c07b', '#4fa1bb'], ['#ccd48a', '#7fa463', '#bbbe77', '#4c9db9'], ['#dcd890', '#93ab66', '#c6b979', '#4f9cb8'], ['#e6d596', '#b1ab66', '#cfb079', '#5a9ab6'], ['#ecc98d', '#d08f58', '#cb9b67', '#5f95b4'], ['#e0d0b7', '#b89a7c', '#c4ae92', '#6a94b3'], ['#e6ebf2', '#c3d2da', '#d3d3dc', '#6d9cc0']];

/* where the camera stands for a stop: the place sits in the free part of the window, beside or above its card */
function view(i: number) {
  if (i <= 0) { const s = (H - (wide ? 96 : 118)) / (D.h * 0.97); return { s, x: wide ? W * 0.7 - 0.52 * D.w * s : W * 0.56 - 0.47 * D.w * s, y: wide ? 14 : 46 }; }
  const p = D.stops[i - 1], s = Math.min(wide ? W * 0.62 : W, H * (wide ? 0.95 : 0.6)) / p.reach; return { s, x: (wide ? W * 0.655 : W * 0.5) - p.x * s, y: H * (wide ? 0.5 : 0.34) - p.y * s };
}
function draw() {
  svg.setAttribute('viewBox', `${-cam.x / cam.s} ${-cam.y / cam.s} ${W / cam.s} ${H / cam.s}`);
  svg.style.setProperty('--gx', `${cam.x.toFixed(1)}px`); svg.style.setProperty('--gy', `${cam.y.toFixed(1)}px`); // the grain of the paint travels with the land
  // crowded pins make room for each other
  const P = marks.slice(0, pins.length).map((k) => ({ x: cam.x + k.x * cam.s, y: cam.y + k.y * cam.s })), gap = wide ? 42 : 35;
  for (let n = 0; n < 24; n++) for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const dx = P[j].x - P[i].x, dy = P[j].y - P[i].y, d = Math.hypot(dx, dy) || 1; if (d < gap) { const q = (gap - d) / d / 2.2; P[i].x -= dx * q; P[i].y -= dy * q; P[j].x += dx * q; P[j].y += dy * q; } }
  P.forEach((p, i) => { pins[i].style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`; });
  for (const k of marks.slice(pins.length)) k.el.style.transform = `translate(${(cam.x + k.x * cam.s).toFixed(1)}px,${(cam.y + k.y * cam.s).toFixed(1)}px)`;
  for (const a of folk.children as unknown as HTMLElement[]) a.style.transform = `translate(${(cam.x + +a.dataset.x! * cam.s).toFixed(1)}px,${(cam.y + +a.dataset.y! * cam.s).toFixed(1)}px)`;
}
const mixv = (a: typeof cam, b: typeof cam, t: number) => { const s = a.s * Math.pow(b.s / a.s, t), k = a.s === b.s ? t : (s - a.s) / (b.s - a.s) * (a.s / s) * (b.s / a.s); return { s, x: a.x + (b.x - a.x) * Math.min(1, k), y: a.y + (b.y - a.y) * Math.min(1, k) }; };
/* zooms keep the point between both views steady instead of sliding past it */
function steer() {
  const mid = innerHeight * (wide ? 0.5 : 0.62); let i = 0, f = 0;
  const c = secs.map((s, k) => { const r = s.getBoundingClientRect(); return k === 0 && scrollY < 4 ? mid : wide ? r.top + r.height / 2 : r.bottom - innerHeight * 0.3; });
  while (i < secs.length - 1 && c[i + 1] <= mid) i++;
  if (i < secs.length - 1 && c[i] <= mid) f = (mid - c[i]) / (c[i + 1] - c[i]);
  let e = Math.max(0, Math.min(1, (f - 0.28) / 0.44)); e = e * e * (3 - 2 * e); const a = view(i), b = view(Math.min(secs.length - 1, i + 1));
  cam = e === 0 ? a : e === 1 ? b : mixv(a, b, e);
  draw(); const now = e < 0.22 ? i : e > 0.78 ? i + 1 : -2; if (now !== at) { at = now; people(); }
}

/* who is out there: animals of the water stand on the water, everyone else on land */
const SPOTS: [number, number][] = [[-0.3, -0.16], [0.02, -0.27], [0.33, -0.14], [-0.36, 0.2], [0.31, 0.24], [-0.05, 0.36], [0.15, 0.05], [-0.17, 0.08], [-0.13, -0.36], [0.2, -0.38], [0.44, 0.06], [0.16, 0.44], [-0.24, 0.42], [-0.46, 0.02]];
function people() {
  for (const a of [...folk.children] as HTMLElement[]) { a.classList.add('bye'); setTimeout(() => a.remove(), calm.matches ? 0 : 240); }
  pins.forEach((p, i) => p.classList.toggle('cur', i === at - 1)); if (at < 1) return;
  const p = D.stops[at - 1], v = view(at), box = Math.min(wide ? W * 0.64 : W * 1.02, H * (wide ? 0.86 : 0.58)), max = wide ? 7 : 5;
  const list = p.who.map((id) => [id, D.who[id]] as const).filter(([, w]) => (w[2] >> m) & 1).sort((a, b) => ((b[1][3] >> m) & 1) - ((a[1][3] >> m) & 1) || a[1][4] - b[1][4]);
  // a mixed company: no more than two in a row from the same half
  const wet = list.filter((x) => x[1][5]), dry = list.filter((x) => !x[1][5]), pick: typeof list = []; while (pick.length < max && (wet.length || dry.length)) { const from = pick.length % 2 ? (dry.length ? dry : wet) : (wet.length ? wet : dry); pick.push(from.shift()!); }
  const free = SPOTS.map(([dx, dy]) => { const x = p.x + (dx * box) / v.s * (wide ? 1.12 : 0.86), y = p.y + (dy * box) / v.s * (wide ? 0.95 : 0.86) + 24 / v.s, q = svg.createSVGPoint(); q.x = x; q.y = y - 14 / v.s; const sy = v.y + y * v.s; return { x, y, w: lake.isPointInFill(q) ? 1 : 0, ok: sy > 150 && sy < H * (wide ? 0.88 : 0.6) }; }).filter((s) => s.ok);
  pick.forEach(([id, w], i) => {
    let k = free.findIndex((s) => s.w === w[5]); if (k < 0) k = 0; const s = free.splice(k, 1)[0]; if (!s) return;
    const near = free.filter((o) => Math.hypot((o.x - s.x) * v.s, (o.y - s.y) * v.s) < box * 0.2); near.forEach((o) => free.splice(free.indexOf(o), 1));
    const size = box * (wide ? 0.2 : 0.23) * Math.sqrt(Math.min(2.4, Math.max(0.5, w[6]))) * Math.min(1.15, 0.62 + Math.log10(Math.max(3, w[7])) * 0.24);
    const a = document.createElement('a'), f = document.createElement('figure'), g = document.createElement('img'), c = document.createElement('figcaption'), de = document.createElement('i');
    a.href = `${base}species/${id}/`; a.dataset.id = id; a.dataset.x = String(s.x); a.dataset.y = String(s.y); a.style.cssText = `--w:${size.toFixed(0)}px;--i:${i}`; g.src = `${base}media/cut/${id}-440.webp`; g.alt = ''; g.width = 440; g.height = Math.round(440 / w[6]); de.lang = 'de'; de.textContent = w[1]; c.append(w[0], de); f.append(g, c); a.append(f); folk.append(a);
  });
  draw();
}

/* the month */
const year = document.querySelector<HTMLElement>('.mstrip .year')!, everyone = Object.values(D.who), count = MONTHS.map((_, i) => everyone.filter((w) => (w[2] >> (i + 1)) & 1).length), top = Math.max(...count);
MONTHS.forEach((t, i) => { const b = document.createElement('button'), s = document.createElement('span'); b.type = 'button'; b.dataset.m = String(i + 1); b.setAttribute('aria-label', t); b.style.setProperty('--n', String(count[i] / top)); s.textContent = t.slice(0, 3); b.append(s); year.append(b); });
function dress() {
  const c = SEASON[m - 1]; ['--landc', '--parkc', '--bogc', '--lakec'].forEach((k, i) => chart.style.setProperty(k, c[i]));
  year.querySelectorAll<HTMLElement>('button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.m! === m)));
  D.stops.forEach((s) => { const sec = document.getElementById(s.id)!; let n = 0; sec.querySelectorAll<HTMLElement>('.here li').forEach((l) => { const on = (D.who[l.dataset.w!][2] >> m) & 1; l.classList.toggle('away', !on); n += on; }); sec.querySelector('.tally')!.textContent = `${n} to look for in ${MONTHS[m - 1]}`; });
}
year.addEventListener('click', (e) => { const b = (e.target as Element).closest<HTMLElement>('button'); if (!b) return; m = +b.dataset.m!; sessionStorage.setItem('month', String(m)); dress(); people(); });
pins.forEach((p, i) => p.addEventListener('click', (e) => { e.preventDefault(); history.replaceState(history.state, '', p.getAttribute('href')); secs[i + 1].scrollIntoView({ behavior: calm.matches ? 'instant' as ScrollBehavior : 'smooth' }); }));

function size() { W = stage.clientWidth; H = stage.clientHeight; wide = innerWidth >= 900; at = -3; steer(); }
let tick = 0; addEventListener('scroll', () => { if (!tick) tick = requestAnimationFrame(() => { tick = 0; steer(); }); }, { passive: true });
let lw = 0; addEventListener('resize', () => { if (innerWidth !== lw || Math.abs(stage.clientHeight - H) > 2) { lw = innerWidth; size(); } });
dress(); size();
