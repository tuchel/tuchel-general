// One entry point; each page-load wires up whatever is on the page.
// Heavy libraries (GSAP, D3, MapLibre) load only where they are used.
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const base = () => document.body.dataset.base ?? '/';

function initNav() {
  const cur = document.querySelector<HTMLElement>('main')?.dataset.current ?? '';
  document.querySelectorAll<HTMLAnchorElement>('.site-nav a').forEach((a) => {
    if (a.dataset.nav === cur) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

function initReveal() {
  const els = document.querySelectorAll<HTMLElement>('.reveal:not(.is-in)');
  if (reduced() || !('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('is-in')); return; }
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { (e.target as HTMLElement).classList.add('is-in'); io.unobserve(e.target); }
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
  els.forEach((e, i) => { e.style.transitionDelay = `${Math.min(i % 6, 5) * 60}ms`; io.observe(e); });
}

interface Entry { id: string; en: string; de: string; lit: string; sci: string; fam: string; img: string }
let searchWired = false;
function initSearch() {
  if (searchWired) return;
  const dlg = document.querySelector<HTMLDialogElement>('dialog[data-search]');
  const idx = document.getElementById('search-index');
  if (!dlg || !idx) return;
  searchWired = true;
  const entries: Entry[] = JSON.parse(idx.textContent || '[]');
  const input = dlg.querySelector('input')!;
  const list = dlg.querySelector('ul')!;
  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss');
  let sel = 0, shown: Entry[] = [];
  const render = () => {
    const q = norm(input.value.trim());
    const scored = entries.map((e) => {
      const fields = [e.en, e.de, e.sci, e.lit, e.fam].map(norm);
      let score = 0;
      if (!q) score = 1;
      else fields.forEach((f, i) => {
        if (f.startsWith(q)) score = Math.max(score, 10 - i);
        else if (f.split(/[\s-]/).some((w) => w.startsWith(q))) score = Math.max(score, 7 - i);
        else if (f.includes(q)) score = Math.max(score, 4 - i * 0.5);
      });
      return { e, score };
    }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score || a.e.en.localeCompare(b.e.en));
    shown = scored.slice(0, q ? 12 : 8).map((x) => x.e);
    sel = Math.min(sel, Math.max(shown.length - 1, 0));
    list.innerHTML = shown.length
      ? shown.map((e, i) => `<li role="option"><a href="${base()}species/${e.id}/" aria-selected="${i === sel}">${e.img ? `<img src="${e.img}" alt="" loading="lazy">` : '<span></span>'}<span class="names"><span class="en">${e.en}</span> · <span class="de">${e.de}</span><br><span class="sci">${e.sci}</span></span></a></li>`).join('')
      : `<li class="empty">Nothing in the journal under that name yet.</li>`;
  };
  const open = () => { if (!dlg.open) { dlg.showModal(); input.value = ''; sel = 0; render(); input.focus(); } };
  document.addEventListener('click', (ev) => {
    const t = ev.target as HTMLElement;
    if (t.closest('[data-search-open]')) open();
    else if (t === dlg) dlg.close();
    else if (t.closest('dialog[data-search] a')) dlg.close();
  });
  document.addEventListener('keydown', (ev) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((ev.target as HTMLElement).tagName);
    if ((ev.key === '/' && !typing) || (ev.key === 'k' && (ev.metaKey || ev.ctrlKey))) { ev.preventDefault(); open(); }
  });
  input.addEventListener('input', () => { sel = 0; render(); });
  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'ArrowDown') { sel = Math.min(sel + 1, shown.length - 1); render(); ev.preventDefault(); }
    else if (ev.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); render(); ev.preventDefault(); }
    else if (ev.key === 'Enter' && shown[sel]) { ev.preventDefault(); list.querySelectorAll('a')[sel]?.click(); }
  });
}

async function boot() {
  initNav();
  initReveal();
  initSearch();
  const has = (sel: string) => document.querySelector(sel) !== null;
  if (has('[data-scene]')) import('./scene').then((m) => m.initScene(reduced()));
  if (has('[data-audio]')) import('./audio').then((m) => m.initAudio(reduced()));
  if (has('[data-wheel]')) import('./wheel').then((m) => m.initWheels(reduced()));
  if (has('[data-bavaria-map]')) import('./bavaria').then((m) => m.initBavaria(reduced()));
  if (has('[data-tree]')) import('./tree').then((m) => m.initTree(reduced()));
  if (has('[data-calendar]')) import('./calendar').then((m) => m.initCalendar(reduced()));
  if (has('[data-localmap]')) import('./localmap').then((m) => m.initLocalMap(reduced()));
  if (has('[data-index]')) import('./index-filter').then((m) => m.initIndex());
  if (has('[data-gallery]')) import('./gallery').then((m) => m.initGallery());
}
document.addEventListener('astro:page-load', boot);
