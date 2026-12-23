import { month } from './app';
import { MONTHS } from './world/season';
import { project } from '../lib/bavproj';
const p = document.querySelector<HTMLElement>('main.p')!, m = month(), here = p.dataset.months!.split(',').map(Number);

/* now */
p.querySelector(`.yr li[data-m="${m}"]`)?.classList.add('now');
if (here.length < 12) p.querySelector('.now')!.textContent = here.includes(m) ? `Around in ${MONTHS[m - 1]}` : `Not around in ${MONTHS[m - 1]}`;

/* the call: one clip, a playhead, and a picture you can press */
const box = p.querySelector<HTMLElement>('.call');
if (box) {
  const dur = +box.dataset.dur!; let a: HTMLAudioElement | null = null, raf = 0;
  const sono = box.querySelector<HTMLElement>('.sono')!, btn = box.querySelector('button')!, star = document.querySelector<HTMLElement>('.star')!;
  const tick = () => { if (!a) return; sono.style.setProperty('--at', `${Math.min(100, (a.currentTime / (a.duration || dur)) * 100)}%`); raf = requestAnimationFrame(tick); };
  const stop = () => { a?.pause(); cancelAnimationFrame(raf); box.classList.remove('playing'); btn.setAttribute('aria-pressed', 'false'); };
  const play = async (at?: number) => { if (!a) { a = new Audio(box.dataset.audio); a.addEventListener('ended', () => { stop(); a!.currentTime = 0; }); } if (at !== undefined) a.currentTime = at; try { await a.play(); } catch { return stop(); } box.classList.add('playing'); btn.setAttribute('aria-pressed', 'true'); cancelAnimationFrame(raf); tick(); };
  btn.addEventListener('click', () => (box.classList.contains('playing') ? stop() : play()));
  sono.addEventListener('click', (e) => { const r = sono.getBoundingClientRect(); play(((e.clientX - r.left) / r.width) * (a?.duration || dur)); });
  addEventListener('pagehide', stop); void star;
}

/* where in Bavaria */
const bav = p.querySelector<HTMLElement>('.bav')!;
new IntersectionObserver(async (es, io) => {
  if (!es.some((e) => e.isIntersecting)) return; io.disconnect();
  const d = await fetch(bav.dataset.occ!).then((r) => r.json()).catch(() => null); if (!d) return;
  const cv = bav.querySelector('canvas')!, svg = bav.querySelector('svg')!.getBoundingClientRect(), q = Math.min(devicePixelRatio, 2);
  cv.width = svg.width * q; cv.height = svg.height * q; cv.style.height = svg.height + 'px';
  const c = cv.getContext('2d')!, s = (svg.width * q) / 206; c.setTransform(s, 0, 0, s, 3 * s, 3 * s); c.fillStyle = getComputedStyle(p).getPropertyValue('--deep');
  const L = Math.log(d.max + 1); for (const [lon, lat, n] of d.cells) { const t = Math.log(n + 1) / L, [x, y] = project(lon, lat); c.globalAlpha = 0.45 + t * 0.55; c.beginPath(); c.arc(x, y, 0.7 + t * 1.6, 0, 6.3); c.fill(); }
}, { rootMargin: '300px' }).observe(bav);

/* along the street: arrow keys and swipes */
const go = (d: 'prev' | 'next') => { location.href = p.dataset[d]!; };
addEventListener('keydown', (e) => { if (document.querySelector('dialog[open]') || e.metaKey || e.altKey || e.ctrlKey) return; if (e.key === 'ArrowRight') go('next'); if (e.key === 'ArrowLeft') go('prev'); });
const hero = p.querySelector<HTMLElement>('.hero')!, star = hero.querySelector<HTMLElement>('.star')!; let x0 = 0, y0 = 0, on = false, dx = 0;
hero.addEventListener('touchstart', (e) => { if (e.touches.length > 1 || e.touches[0].clientX < 28 || e.touches[0].clientX > innerWidth - 28) { on = false; return; } x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; on = true; dx = 0; }, { passive: true });
hero.addEventListener('touchmove', (e) => { if (!on) return; dx = e.touches[0].clientX - x0; const dy = e.touches[0].clientY - y0; if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 12) { on = false; star.style.translate = ''; return; } star.style.translate = `${dx}px 0`; star.style.rotate = `${dx / 40}deg`; }, { passive: true });
hero.addEventListener('touchend', () => { if (!on) return; on = false; if (Math.abs(dx) > innerWidth * 0.22) go(dx < 0 ? 'next' : 'prev'); else { star.style.transition = 'translate .35s, rotate .35s'; star.style.translate = ''; star.style.rotate = ''; setTimeout(() => (star.style.transition = ''), 360); } });
addEventListener('pageshow', () => { star.style.translate = ''; star.style.rotate = ''; });
