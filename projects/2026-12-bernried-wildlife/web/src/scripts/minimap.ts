// Dots for the small drawn Bavaria maps. A map fetches its bird's occurrence grid and inks it only when it nears the screen.
import { BAV_H, project } from '../lib/bavproj';

const cache = new Map<string, Promise<{ max: number; cells: [number, number, number][] }>>();
const load = (base: string, id: string) => { if (!cache.has(id)) cache.set(id, fetch(`${base}data/occ/${id}.json`).then((r) => r.json())); return cache.get(id)!; };

async function draw(el: HTMLElement) {
  const base = document.body.dataset.base ?? '/';
  const canvas = el.querySelector('canvas')!;
  const data = await load(base, el.dataset.species!).catch(() => null);
  if (!data || !el.isConnected) return;
  const w = el.clientWidth, h = el.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 3);
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d'); if (!ctx) return;
  const s = (w * dpr) / 206; // the drawing is 206 units wide including its margin
  ctx.setTransform(s, 0, 0, s, 3 * s, 3 * s);
  const lmax = Math.log(data.max + 1);
  ctx.fillStyle = '#8a3a1c';
  for (const [lon, lat, n] of data.cells) {
    const t = Math.log(n + 1) / lmax; const [x, y] = project(lon, lat);
    if (y < -3 || y > BAV_H + 3) continue;
    ctx.globalAlpha = 0.5 + t * 0.42;
    ctx.beginPath(); ctx.arc(x, y, 0.55 + t * 1.25, 0, Math.PI * 2); ctx.fill();
  }
  el.classList.add('is-drawn');
}

let io: IntersectionObserver | null = null;
document.addEventListener('astro:before-swap', () => { io?.disconnect(); io = null; });

export function initMinimaps() {
  const els = document.querySelectorAll<HTMLElement>('[data-minimap]:not([data-ready])');
  if (!els.length) return;
  io ??= new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { io!.unobserve(e.target); draw(e.target as HTMLElement); } }, { rootMargin: '500px 0px' });
  els.forEach((el) => { el.dataset.ready = '1'; io!.observe(el); });
}
