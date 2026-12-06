// One entry point; each page-load wires up whatever is on the page.
// Heavy libraries (GSAP, D3, MapLibre) load only where they are used.
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const base = () => document.body.dataset.base ?? '/';

function initNav() {
  const page = document.querySelector<HTMLElement>('main')?.dataset.current ?? '';
  const cur = page === 'habitats' ? 'map' : page; // the habitats belong to Places
  let sub = false;
  document.querySelectorAll<HTMLElement>('.site-nav [data-nav-sub]').forEach((a) => { const on = a.dataset.navSub === cur; sub ||= on; if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  document.querySelectorAll<HTMLElement>('.site-nav [data-nav]').forEach((a) => {
    const on = a.dataset.nav === cur || (a.dataset.nav === 'more' && sub);
    if (on && a.tagName === 'A') a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    a.classList.toggle('is-current', on);
  });
  const more = document.querySelector<HTMLDetailsElement>('[data-nav-more]');
  if (more) more.open = false;
  if (more && !more.dataset.ready) {
    more.dataset.ready = '1';
    document.addEventListener('click', (ev) => { if (more.open && !more.contains(ev.target as Node)) more.open = false; });
    document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && more.open) { more.open = false; more.querySelector('summary')!.focus(); } });
  }
}

// Hear the German name. Browsers differ in the voices they carry, so the buttons appear only where a German one exists.
let sayWired = false;
function initSay() {
  if (sayWired || !('speechSynthesis' in window)) return; sayWired = true;
  const voice = () => speechSynthesis.getVoices().find((v) => /^de(-|_|$)/i.test(v.lang));
  const check = () => document.documentElement.classList.toggle('can-say', !!voice());
  check(); speechSynthesis.addEventListener?.('voiceschanged', check);
  document.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-say]'); if (!b) return;
    ev.preventDefault(); ev.stopPropagation();
    const u = new SpeechSynthesisUtterance(b.dataset.say!); u.lang = 'de-DE'; const v = voice(); if (v) u.voice = v; u.rate = 0.85;
    u.onstart = () => b.classList.add('is-saying'); u.onend = u.onerror = () => b.classList.remove('is-saying');
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  }, true);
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
// Search lives in the layout, which is replaced on every page turn, so the dialog is looked up
// afresh each time and the listeners sit on the document.
let searchWired = false;
function initSearch() {
  if (searchWired) return;
  searchWired = true;
  const dialog = () => document.querySelector<HTMLDialogElement>('dialog[data-search]');
  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss');
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
  let entries: Entry[] | null = null; let sel = 0, shown: Entry[] = [];
  const render = () => {
    const dlg = dialog(); if (!dlg) return;
    if (!entries) return;
    const input = dlg.querySelector('input')!, list = dlg.querySelector('ul')!;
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
      ? shown.map((e, i) => `<li role="option" aria-selected="${i === sel}"><a href="${base()}species/#${e.id}" tabindex="-1">${e.img ? `<img src="${e.img}" alt="" loading="lazy">` : '<span></span>'}<span class="names"><span class="en">${esc(e.en)}</span> · <span class="de" lang="de">${esc(e.de)}</span>${e.lit ? ` <span class="lit">“${esc(e.lit)}”</span>` : ''}<br><span class="sci">${esc(e.sci)}</span></span></a></li>`).join('')
      : `<li class="empty">Nothing in the journal under that name yet.</li>`;
    list.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  };
  const open = () => {
    const dlg = dialog(); if (!dlg || dlg.open) return; dlg.showModal(); const input = dlg.querySelector('input')!; input.value = ''; sel = 0; render(); input.focus();
    // The index is fetched the first time search opens, not carried by every page.
    if (!entries) fetch(`${base()}search.json`).then((r) => r.json()).then((d: Entry[]) => { entries = d; render(); }).catch(() => {});
  };
  document.addEventListener('click', (ev) => {
    const t = ev.target as HTMLElement; const dlg = dialog();
    if (t.closest('[data-search-open]')) open();
    else if (dlg && (t === dlg || t.closest('dialog[data-search] a'))) dlg.close();
  });
  document.addEventListener('input', (ev) => { if ((ev.target as HTMLElement).closest('dialog[data-search]')) { sel = 0; render(); } });
  document.addEventListener('keydown', (ev) => {
    const t = ev.target as HTMLElement;
    if (t.closest('dialog[data-search]')) {
      if (ev.key === 'ArrowDown') { sel = Math.min(sel + 1, shown.length - 1); render(); ev.preventDefault(); }
      else if (ev.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); render(); ev.preventDefault(); }
      else if (ev.key === 'Escape') { ev.preventDefault(); dialog()?.close(); }
      else if (ev.key === 'Enter' && shown[sel]) { ev.preventDefault(); dialog()?.querySelectorAll('a')[sel]?.click(); }
      return;
    }
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable;
    if ((ev.key === '/' && !typing) || (ev.key === 'k' && (ev.metaKey || ev.ctrlKey))) { ev.preventDefault(); open(); }
  });
}

async function boot() {
  initNav();
  initReveal();
  initSearch();
  initSay();
  const has = (sel: string) => document.querySelector(sel) !== null;
  if (has('[data-scene]')) import('./scene').then((m) => m.initScene(reduced()));
  if (has('[data-audio]')) import('./audio').then((m) => m.initAudio(reduced()));
  if (has('[data-wheel]')) import('./wheel').then((m) => m.initWheels(reduced()));
  if (has('[data-bavaria-map]')) {
    // MapLibre is the heaviest script on the site. On a species page the map sits far down the page,
    // so it loads only as the visitor approaches it.
    const start = () => import('./bavaria').then((m) => m.initBavaria(reduced()));
    const el = document.querySelector<HTMLElement>('[data-bavaria-map]')!;
    if (has('[data-bavaria-picker]') || !('IntersectionObserver' in window)) start();
    else { const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); start(); } }, { rootMargin: '900px 0px' }); io.observe(el); }
  }
  if (has('[data-tree]')) import('./tree').then((m) => m.initTree(reduced()));
  if (has('[data-calendar]')) import('./calendar').then((m) => m.initCalendar(reduced()));
  if (has('[data-localmap]')) import('./localmap').then((m) => m.initLocalMap(reduced()));
  if (has('[data-minimap]')) import('./minimap').then((m) => m.initMinimaps());
  if (has('[data-scroll]')) import('./scroll').then((m) => m.initScroll(reduced()));
  if (has('[data-gallery]')) import('./gallery').then((m) => m.initGallery());
}
document.addEventListener('astro:page-load', boot);
