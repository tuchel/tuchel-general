import { month } from './app';
import { MONTHS } from './world/season';
const main = document.querySelector<HTMLElement>('.crowd')!, mob = main.querySelector<HTMLElement>('.mob')!, tell = document.getElementById('tell')!, bar = document.querySelector<HTMLElement>('.sortbar')!;
const base = document.documentElement.dataset.base!;
/* links from the earlier site pointed at species/#<id> */
const old = location.hash.slice(1); if (old && mob.querySelector(`li[data-id="${CSS.escape(old)}"]`)) location.replace(`${base}species/${old}/`);

const fams: string[] = JSON.parse(main.dataset.fams!);
const all = [...mob.children].map((n) => { const el = n as HTMLElement, d = el.dataset; return { el, c: +d.c!, cm: +d.cm!, m: +d.m!, pk: +d.pk!, b: +d.b!, g: d.g!, f: +d.f!, en: el.querySelector('b')!.textContent! }; });
type A = (typeof all)[number];
const GR = [...bar.querySelectorAll<HTMLElement>('[data-group]')].slice(1).map((b) => [b.dataset.group!, b.firstChild!.textContent!.trim()]);
const BAND = ['Everywhere', 'Common', 'Fairly common', 'Scarce', 'Rare'];
const q = new URLSearchParams(location.search);
let sort = q.get('sort') ?? 'color', group = q.get('group') ?? '', m = month();
if (!bar.querySelector(`[data-sort="${CSS.escape(sort)}"]`)) sort = 'color'; if (!GR.some((g) => g[0] === group)) group = '';
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const cap = (t: string, small = '', c = '') => { const l = document.createElement('li'); l.className = `cap ${c}`; l.append(t); if (small) { const s = document.createElement('small'); s.textContent = small; l.append(s); } return l; };
const home = (a: A) => (a.m >> m) & 1;

function list(): HTMLElement[] {
  const L = all.filter((a) => !group || a.g === group), out: HTMLElement[] = [];
  const put = (xs: A[]) => xs.forEach((x) => out.push(x.el));
  const name = (a: A, b: A) => a.en.localeCompare(b.en);
  if (sort === 'size') put(L.sort((a, b) => b.cm - a.cm || name(a, b)));
  else if (sort === 'name') put(L.sort(name));
  else if (sort === 'month') { const h = L.filter(home).sort((a, b) => ((b.pk >> m) & 1) - ((a.pk >> m) & 1) || a.b - b.b || a.c - b.c), w = L.filter((a) => !home(a)).sort((a, b) => a.c - b.c); if (h.length) out.push(cap(`Around in ${MONTHS[m - 1]}`, String(h.length))); put(h); if (w.length) out.push(cap('Not around', `${w.length} gone south, underground or not yet hatched`)); put(w); }
  else if (sort === 'band') BAND.forEach((t, i) => { const x = L.filter((a) => a.b === i + 1).sort((a, b) => a.c - b.c); if (x.length) { out.push(cap(t, String(x.length))); put(x); } });
  else if (sort === 'kind') GR.forEach(([id, t]) => { const x = L.filter((a) => a.g === id).sort((a, b) => a.c - b.c); if (x.length) { out.push(cap(t, String(x.length))); put(x); } });
  else if (sort === 'family') { let f = -1; for (const a of L.sort((a, b) => a.f - b.f || name(a, b))) { if (a.f !== f) out.push(cap(fams[(f = a.f)], '', 'fam')); out.push(a.el); } }
  else put(L.sort((a, b) => a.c - b.c));
  return out;
}
function edge() { const w = innerWidth; for (const a of all) a.el.classList.toggle('flip', a.el.offsetLeft > w * 0.72); }
function apply(move = true) {
  const near = (r: DOMRect) => r.bottom > -300 && r.top < innerHeight + 300;
  const before = new Map(all.map((a) => [a.el, a.el.getBoundingClientRect()]));
  const next = list();
  // Real proportions run from a moth to a stag, so size is drawn on a gentle curve rather than to scale.
  for (const a of all) { a.el.style.setProperty('--s', sort === 'size' ? String(Math.min(2.5, 0.42 * Math.pow(a.cm, 0.34))) : '1'); a.el.classList.toggle('away', sort === 'month' && !home(a)); }
  const y = scrollY; mob.replaceChildren(...next);
  if (move) scrollTo({ top: Math.min(y, sort === 'color' ? y : 0), behavior: 'instant' as ScrollBehavior });
  bar.querySelectorAll<HTMLElement>('[data-sort]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sort === sort)));
  bar.querySelectorAll<HTMLElement>('[data-group]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.group === group)));
  year.hidden = sort !== 'month'; paint();
  tell.textContent = `${next.filter((x) => !x.classList.contains('cap')).length} animals`;
  const u = new URL(location.href); sort === 'color' ? u.searchParams.delete('sort') : u.searchParams.set('sort', sort); group ? u.searchParams.set('group', group) : u.searchParams.delete('group'); history.replaceState(history.state, '', u);
  edge();
  if (!move || calm.matches) return;
  let k = 0;
  for (const el of next) {
    const b = before.get(el), r = el.getBoundingClientRect(); if (!near(r) && !(b && b.width && near(b))) continue;
    const o = { duration: 620 + Math.random() * 260, delay: Math.min(260, k++ * 2.5), easing: 'cubic-bezier(.3,1.25,.4,1)', fill: 'backwards' as FillMode };
    if (!b || !b.width) { el.animate([{ transform: 'scale(0)' }, { transform: 'none' }], o); continue; }
    const dx = b.left - r.left, far = innerHeight * 1.2, dy = Math.max(-far, Math.min(far, b.top - r.top));
    if (dx || dy) el.animate([{ transform: `translate(${dx}px,${dy}px) rotate(${(Math.random() - 0.5) * 24}deg)` }, { transform: 'none' }], o);
  }
}
/* the month strip */
const year = bar.querySelector<HTMLElement>('.year')!;
MONTHS.forEach((t, i) => { const b = document.createElement('button'), s = document.createElement('span'); b.type = 'button'; b.dataset.m = String(i + 1); b.setAttribute('aria-label', t); s.textContent = t.slice(0, 3); b.append(s); year.append(b); });
const paint = () => { const L = all.filter((a) => !group || a.g === group), n = MONTHS.map((_, i) => L.filter((a) => (a.m >> (i + 1)) & 1).length), mx = Math.max(...n, 1); year.querySelectorAll<HTMLElement>('button').forEach((b, i) => { b.style.setProperty('--n', String(n[i] / mx)); b.setAttribute('aria-pressed', String(i + 1 === m)); }); };
year.addEventListener('click', (e) => { const b = (e.target as Element).closest<HTMLElement>('button'); if (!b) return; m = +b.dataset.m!; sessionStorage.setItem('month', String(m)); apply(); });
bar.addEventListener('click', (e) => { const b = (e.target as Element).closest<HTMLElement>('[data-sort],[data-group]'); if (!b) return; if (b.dataset.sort) sort = b.dataset.sort; else group = b.dataset.group!; b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); apply(); });
addEventListener('resize', edge);
if (sort !== 'color' || group) apply(false); else { edge(); paint(); }
