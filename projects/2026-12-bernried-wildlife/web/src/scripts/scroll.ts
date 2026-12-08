// The continuous scroll: every animal on one page. This orders and filters the spreads, keeps the running
// head and the address in step with the animal on screen, builds the thumb index, and plays calls on request.
import { stopVoices } from './audio';

interface HabitatInfo { id: string; name: string; de: string; short: string; img: string }
type Group = { key: string; label: string; short: string; de?: string; img?: string };
let ac: AbortController | null = null;
document.addEventListener('astro:before-swap', () => { ac?.abort(); ac = null; });

export function initScroll(reduced: boolean) {
  const root = document.querySelector<HTMLElement>('[data-scroll]');
  if (!root || root.dataset.ready) return; root.dataset.ready = '1';
  ac = new AbortController(); const { signal } = ac;
  const list = root.querySelector<HTMLElement>('[data-spreads]')!;
  const all = Array.from(list.querySelectorAll<HTMLElement>('[data-spread]'));
  const rail = root.querySelector<HTMLElement>('[data-rail]')!;
  const none = root.querySelector<HTMLElement>('[data-none]')!;
  const orderSel = root.querySelector<HTMLSelectElement>('[data-order]')!;
  const habitatSel = root.querySelector<HTMLSelectElement>('[data-habitat]')!;
  const tierSel = root.querySelector<HTMLSelectElement>('[data-tier]')!;
  const groupSel = root.querySelector<HTMLSelectElement>('[data-group]')!;
  const q = root.querySelector<HTMLInputElement>('[data-q]')!;
  const listenBtn = root.querySelector<HTMLButtonElement>('[data-listen]')!;
  const viewBtn = root.querySelector<HTMLButtonElement>('[data-view]')!;
  const nowFam = root.querySelector<HTMLElement>('[data-now-fam]')!, nowName = root.querySelector<HTMLElement>('[data-now-name]')!, nowPos = root.querySelector<HTMLElement>('[data-now-pos]')!;
  const habitats: HabitatInfo[] = JSON.parse(root.dataset.habitatInfo || '[]');
  const groupInfo: Record<string, { label: string; de: string; one: string; many: string }> = JSON.parse(root.dataset.groupInfo || '{}');
  const groupIds = Object.keys(groupInfo);
  const bands: { n: number; label: string; short: string; note: string }[] = JSON.parse(root.dataset.bandInfo || '[]');
  const noun = (n: number) => { const g = groupInfo[groupSel.value]; return g ? (n === 1 ? g.one : g.many) : n === 1 ? 'animal' : 'animals'; };
  const month = new Date().getMonth() + 1;
  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const has = (el: HTMLElement, key: string, m: number) => (el.dataset[key] ?? '').split(' ').includes(String(m));
  const behavior: ScrollBehavior = reduced ? 'auto' : 'smooth';

  const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][month - 1];
  all.forEach((a) => {
    const stamp = a.querySelector<HTMLElement>('[data-stamp]'), here = has(a, 'present', month);
    if (stamp) { stamp.textContent = `${here ? 'Here' : 'Away'} in ${MONTH}`; stamp.classList.toggle('is-here', here); }
    a.querySelectorAll<HTMLElement>('.ribbon li').forEach((li, i) => { li.style.setProperty('--m', String(i)); if (Number(li.dataset.m) === month) li.classList.add('is-now'); });
  });

  // ---- ordering -------------------------------------------------------------------------------
  const sizeBand = (len: number): Group => len < 14 ? { key: 's1', label: 'Smaller than a sparrow', short: 'Tiny' } : len < 25 ? { key: 's2', label: 'Sparrow to blackbird', short: 'Small' } : len < 50 ? { key: 's3', label: 'Blackbird to crow', short: 'Medium' } : len < 90 ? { key: 's4', label: 'Crow to goose', short: 'Large' } : { key: 's5', label: 'Larger than a goose', short: 'Huge' };
  const nowRank = (a: HTMLElement) => (has(a, 'present', month) ? (has(a, 'peak', month) ? 0 : 1) : 2);
  const nowGroups: Group[] = [{ key: 'n0', label: 'Most numerous this month', short: 'Peak' }, { key: 'n1', label: 'Also here this month', short: 'Here' }, { key: 'n2', label: 'Away this month', short: 'Away' }];
  const habitatOf = (a: HTMLElement) => { const want = habitatSel.value; const own = a.dataset.habitats!.split(' '); return want && own.includes(want) ? want : own[0]; };
  const byName = (a: HTMLElement, b: HTMLElement) => a.dataset.name!.localeCompare(b.dataset.name!);
  const orders: Record<string, { sort: (a: HTMLElement, b: HTMLElement) => number; group: (a: HTMLElement) => Group }> = {
    now: { sort: (a, b) => nowRank(a) - nowRank(b) || byName(a, b), group: (a) => nowGroups[nowRank(a)] },
    // Common to rare: the band first, then the animals that are about this month, so each band opens with what can be seen now.
    common: { sort: (a, b) => Number(a.dataset.band) - Number(b.dataset.band) || nowRank(a) - nowRank(b) || byName(a, b), group: (a) => { const b = bands[Number(a.dataset.band) - 1]; return { key: `c${b.n}`, label: `${b.label}: ${b.note.toLowerCase()}`, short: b.short }; } },
    group: { sort: (a, b) => groupIds.indexOf(a.dataset.group!) - groupIds.indexOf(b.dataset.group!) || Number(a.dataset.band) - Number(b.dataset.band) || byName(a, b), group: (a) => { const g = groupInfo[a.dataset.group!]; return { key: a.dataset.group!, label: g.label, short: g.label, de: g.de }; } },
    habitat: {
      sort: (a, b) => habitats.findIndex((h) => h.id === habitatOf(a)) - habitats.findIndex((h) => h.id === habitatOf(b)) || byName(a, b),
      group: (a) => { const h = habitats.find((x) => x.id === habitatOf(a)); return h ? { key: h.id, label: h.name, short: h.short, de: h.de, img: h.img } : { key: 'other', label: 'Elsewhere', short: 'Other' }; },
    },
    family: { sort: (a, b) => a.dataset.fam!.localeCompare(b.dataset.fam!), group: (a) => ({ key: a.dataset.order!, label: a.dataset.order!, short: a.dataset.order!.slice(0, 5) }) },
    size: { sort: (a, b) => Number(a.dataset.len) - Number(b.dataset.len) || byName(a, b), group: (a) => sizeBand(Number(a.dataset.len)) },
    name: { sort: byName, group: (a) => { const c = norm(a.dataset.name!)[0].toUpperCase(); return { key: c, label: c, short: c }; } },
    de: { sort: (a, b) => a.dataset.de!.localeCompare(b.dataset.de!, 'de'), group: (a) => { const c = norm(a.dataset.de!)[0].toUpperCase(); return { key: c, label: c, short: c }; } },
  };

  let shown: HTMLElement[] = []; let current: HTMLElement | null = null; let groupOf = new Map<HTMLElement, string>();
  const params = () => {
    const p = new URLSearchParams();
    if (orderSel.value !== 'now') p.set('order', orderSel.value);
    if (groupSel.value) p.set('group', groupSel.value);
    if (habitatSel.value) p.set('habitat', habitatSel.value);
    if (tierSel.value) p.set('tier', tierSel.value);
    if (q.value.trim()) p.set('q', q.value.trim());
    if (root.classList.contains('is-sheet')) p.set('view', 'sheet');
    return p.toString();
  };
  const writeUrl = () => { const p = params(); history.replaceState(history.state, '', location.pathname + (p ? `?${p}` : '') + (current && !root.classList.contains('is-sheet') && window.scrollY > 40 ? `#${current.id}` : '')); };

  const arrange = () => {
    const o = orders[orderSel.value] ?? orders.now;
    const needle = norm(q.value.trim());
    list.querySelectorAll('.sc-group').forEach((g) => g.remove());
    shown = [];
    for (const a of all) {
      const ok = (!groupSel.value || a.dataset.group === groupSel.value) && (!habitatSel.value || a.dataset.habitats!.split(' ').includes(habitatSel.value)) && (!tierSel.value || a.dataset.tier === tierSel.value) && (!needle || norm(a.dataset.search!).includes(needle));
      a.hidden = !ok; if (ok) shown.push(a);
    }
    shown.sort(o.sort);
    const frag = document.createDocumentFragment(); const groups: { g: Group; first: HTMLElement; n: number }[] = []; groupOf = new Map();
    let last = '';
    shown.forEach((a, i) => {
      const g = o.group(a);
      if (g.key !== last) {
        last = g.key;
        const h = document.createElement('h2'); h.className = 'sc-group'; h.dataset.group = g.key;
        if (g.img) { h.classList.add('has-plate'); h.style.backgroundImage = `url(${g.img})`; }
        h.innerHTML = `<span>${g.label}</span>${g.de ? `<span class="de" lang="de">${g.de}</span>` : ''}<small></small>`;
        frag.appendChild(h); groups.push({ g, first: h, n: 0 });
      }
      a.classList.toggle('is-first', groups[groups.length - 1].n === 0);
      groups[groups.length - 1].n++; groupOf.set(a, g.key);
      a.querySelector<HTMLElement>('[data-pos]')!.textContent = `${i + 1} of ${shown.length}`;
      frag.appendChild(a);
    });
    list.appendChild(frag);
    groups.forEach(({ first, n }) => (first.querySelector('small')!.textContent = `${n} ${noun(n)}`));
    none.hidden = shown.length > 0;
    rail.innerHTML = groups.length > 1 ? groups.map(({ g }) => `<button type="button" data-jump="${g.key}" title="${g.label}">${g.short}</button>`).join('') : '';
    rail.hidden = groups.length < 2;
    observe();
  };

  // ---- which bird is on screen ----------------------------------------------------------------
  let io: IntersectionObserver | null = null, arriveIo: IntersectionObserver | null = null;
  const setCurrent = (a: HTMLElement | null) => {
    if (a === current) return; current = a;
    if (!a) { nowFam.textContent = ''; nowName.textContent = ''; nowPos.textContent = ''; return; }
    nowFam.textContent = a.dataset.famname ?? '';
    nowName.innerHTML = ''; nowName.append(a.dataset.name!, ' · '); const de = document.createElement('i'); de.lang = 'de'; de.textContent = a.dataset.de!; nowName.append(de);
    nowPos.textContent = a.querySelector('[data-pos]')?.textContent ?? '';
    const key = groupOf.get(a);
    rail.querySelectorAll<HTMLElement>('button').forEach((b) => { const on = b.dataset.jump === key; b.setAttribute('aria-current', String(on)); if (on && rail.scrollWidth > rail.clientWidth) rail.scrollTo({ left: b.offsetLeft - rail.clientWidth / 2 + b.offsetWidth / 2, behavior }); });
    writeUrl();
    if (listening) voice(a);
  };
  const observe = () => {
    io?.disconnect(); arriveIo?.disconnect();
    io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) setCurrent(e.target as HTMLElement); }, { rootMargin: '-42% 0px -56% 0px' });
    // A plate prints itself each time it is reached, and is blank again once it has left the screen.
    arriveIo = new IntersectionObserver((es) => { for (const e of es) { if (e.intersectionRatio >= 0.4) e.target.classList.add('is-in'); else if (!e.isIntersecting) e.target.classList.remove('is-in'); } }, { threshold: [0, 0.4] });
    shown.forEach((a) => { io!.observe(a); arriveIo!.observe(a); });
  };
  signal.addEventListener('abort', () => { document.documentElement.classList.remove('plates'); document.documentElement.style.scrollPaddingTop = ''; io?.disconnect(); arriveIo?.disconnect(); fadeTo(0, 150, () => player?.pause()); });

  // Spreads off screen are not laid out until needed, so a long jump is corrected once the target has settled.
  const goTo = (el: HTMLElement, smooth = true) => {
    el.scrollIntoView({ block: 'start', behavior: smooth ? behavior : 'instant' });
    // Check until the target has stayed put for three looks in a row.
    let tries = 0, calm = 0; const settle = () => {
      if (signal.aborted || ++tries > 16) return;
      const off = el.getBoundingClientRect().top - (barH() + (parseFloat(getComputedStyle(el).scrollMarginTop) || 0));
      if (Math.abs(off) > 6) { calm = 0; if (!smooth || reduced || tries > 2) window.scrollBy({ top: off, behavior: 'instant' }); } else if (++calm >= 3) { writeUrl(); return; }
      setTimeout(settle, 140);
    };
    setTimeout(settle, smooth && !reduced ? 700 : 60);
  };
  const barH = () => root.querySelector<HTMLElement>('[data-bar]')!.offsetHeight;
  const syncBar = () => { root.style.setProperty('--bar-h', `${barH()}px`); document.documentElement.style.scrollPaddingTop = `${barH()}px`; };

  // ---- listen as you scroll -------------------------------------------------------------------
  // One audio element, unlocked by the visitor's press on the switch, carries every call: phones allow
  // sound only from an element the visitor has started.
  let listening = false; let player: HTMLAudioElement | null = null; let fade = 0;
  const fadeTo = (to: number, ms: number, then?: () => void) => {
    cancelAnimationFrame(fade); if (!player) { then?.(); return; }
    const from = player.volume, t0 = performance.now();
    const step = (now: number) => { const k = Math.min(1, (now - t0) / ms); try { player!.volume = from + (to - from) * k; } catch { /* some phones fix the volume */ } if (k < 1) fade = requestAnimationFrame(step); else then?.(); };
    fade = requestAnimationFrame(step);
  };
  const voice = (a: HTMLElement | null) => {
    if (!player) return;
    const src = a?.dataset.voice;
    root.querySelectorAll('.spread.is-voiced').forEach((x) => x.classList.remove('is-voiced'));
    if (!src) { fadeTo(0, 350, () => player!.pause()); return; }
    const start = () => { if (!listening) return; player!.src = src; player!.volume = 0; player!.play().then(() => { a!.classList.add('is-voiced'); fadeTo(1, 500); }).catch(() => {}); };
    if (!player.paused) fadeTo(0, 250, start); else start();
  };
  const setListening = (on: boolean) => {
    listening = on; listenBtn.setAttribute('aria-pressed', String(on)); root.classList.toggle('is-listening', on);
    if (on) { stopVoices(); player ??= new Audio(); player.preload = 'auto'; voice(current ?? shown[0] ?? null); }
    else { root.querySelectorAll('.spread.is-voiced').forEach((x) => x.classList.remove('is-voiced')); fadeTo(0, 250, () => player?.pause()); }
  };
  listenBtn.addEventListener('click', () => setListening(!listening), { signal });
  document.addEventListener('voice:play', () => { if (listening) setListening(false); }, { signal });

  // ---- controls -------------------------------------------------------------------------------
  const rearrange = (keep = true) => { const at = keep ? current : null; arrange(); if (at && !at.hidden && window.scrollY > 40) goTo(at, false); else { window.scrollTo({ top: Math.min(window.scrollY, root.offsetTop), behavior: 'instant' }); setCurrent(shown[0] ?? null); } writeUrl(); };
  orderSel.addEventListener('change', () => { arrange(); current = null; writeUrl(); window.scrollTo({ top: Math.min(window.scrollY, root.offsetTop), behavior: 'auto' }); if (shown[0]) setCurrent(shown[0]); }, { signal });
  habitatSel.addEventListener('change', () => rearrange(), { signal });
  groupSel.addEventListener('change', () => rearrange(false), { signal });
  tierSel.addEventListener('change', () => rearrange(), { signal });
  q.addEventListener('input', () => rearrange(false), { signal });
  rail.addEventListener('click', (ev) => { const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-jump]'); const h = b && list.querySelector<HTMLElement>(`.sc-group[data-group="${CSS.escape(b.dataset.jump!)}"]`); if (h) goTo(h); }, { signal });

  const setSheet = (on: boolean) => { root.classList.toggle('is-sheet', on); document.documentElement.classList.toggle('plates', !on); viewBtn.setAttribute('aria-pressed', String(on)); viewBtn.textContent = on ? 'Back to the journal' : 'Overview'; if (on && listening) setListening(false); syncBar(); };
  viewBtn.addEventListener('click', () => { const at = current; setSheet(!root.classList.contains('is-sheet')); writeUrl(); if (root.classList.contains('is-sheet')) window.scrollTo({ top: root.offsetTop, behavior: 'auto' }); else if (at) goTo(at, false); }, { signal });

  list.addEventListener('click', (ev) => {
    const t = ev.target as HTMLElement; const a = t.closest<HTMLElement>('[data-spread]'); if (!a) return;
    if (root.classList.contains('is-sheet')) {
      ev.preventDefault();
      // The small plate grows into its spread: the picture is the same element in both views, so the browser can carry it across.
      const open = () => { setSheet(false); setCurrent(a); writeUrl(); goTo(a, false); };
      const pic = a.querySelector<HTMLElement>('.sp-stage');
      if (reduced || !pic || !('startViewTransition' in document)) { open(); return; }
      pic.style.viewTransitionName = 'bird-plate';
      (document as any).startViewTransition(open).finished.finally(() => { pic.style.viewTransitionName = ''; setCurrent(a); goTo(a, false); });
      return;
    }
    // A press on the picture itself turns to the bird's next picture.
    const shotBtns = Array.from(a.querySelectorAll<HTMLButtonElement>('[data-shot]'));
    const b = t.closest<HTMLButtonElement>('[data-shot]') ?? (t.closest('[data-stage]') && shotBtns.length > 1 ? shotBtns[(shotBtns.findIndex((x) => x.getAttribute('aria-pressed') === 'true') + 1) % shotBtns.length] : null);
    if (b) {
      const img = a.querySelector<HTMLImageElement>('.sp-stage img')!;
      a.querySelectorAll('[data-shot]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      a.querySelectorAll<HTMLElement>('[data-credit]').forEach((c) => (c.hidden = c.dataset.credit !== b.dataset.shot));
      const swap = () => { img.srcset = b.dataset.srcset!; img.src = b.dataset.src!; img.alt = b.dataset.alt!; img.width = Number(b.dataset.w); img.height = Number(b.dataset.h); img.className = `fit-${b.dataset.fit}`; img.parentElement!.dataset.fit = b.dataset.fit; const done = () => img.classList.remove('is-swapping'); img.classList.add('is-swapping'); if (img.decode) img.decode().then(done, done); else img.onload = done; };
      if (reduced) swap(); else { img.classList.add('is-swapping'); setTimeout(swap, 180); }
    }
  }, { signal });

  document.addEventListener('keydown', (ev) => {
    const t = ev.target as HTMLElement; if (/^(INPUT|TEXTAREA|SELECT|BUTTON|A|SUMMARY)$/.test(t.tagName) || t.closest('dialog,[role=slider]') || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (root.classList.contains('is-sheet')) return;
    const i = current ? shown.indexOf(current) : -1;
    if (ev.key === 'j' || ev.key === 'ArrowRight') { const n = shown[Math.min(shown.length - 1, i + 1)]; if (n) { goTo(n); ev.preventDefault(); } }
    else if (ev.key === 'k' || ev.key === 'ArrowLeft') { const n = shown[Math.max(0, i - 1)]; if (n) { goTo(n); ev.preventDefault(); } }
    else if (ev.key === ' ' && current) { const p = current.querySelector<HTMLButtonElement>('.play'); if (p) { p.click(); ev.preventDefault(); } }
  }, { signal });
  window.addEventListener('resize', syncBar, { signal, passive: true });

  // ---- first arrangement, from the address ----------------------------------------------------
  const asked = new URLSearchParams(location.search);
  if (asked.get('order') && orders[asked.get('order')!]) orderSel.value = asked.get('order')!;
  if (asked.get('group') && groupInfo[asked.get('group')!]) groupSel.value = asked.get('group')!;
  if (asked.get('habitat') && habitatSel.querySelector(`option[value="${CSS.escape(asked.get('habitat')!)}"]`)) habitatSel.value = asked.get('habitat')!;
  if (asked.get('tier')) tierSel.value = asked.get('tier')!;
  if (asked.get('q')) q.value = asked.get('q')!;
  if (habitatSel.value && !asked.get('order')) orderSel.value = 'name';
  arrange();
  root.classList.add('is-live'); document.documentElement.classList.add('plates');
  syncBar();
  if (asked.get('view') === 'sheet') setSheet(true);
  const toHash = () => {
    const target = location.hash ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
    if (!target?.matches('[data-spread]')) return false;
    if (target.hidden) { groupSel.value = ''; habitatSel.value = ''; tierSel.value = ''; q.value = ''; arrange(); }
    setSheet(false); setCurrent(target); goTo(target, false);
    return true;
  };
  window.addEventListener('hashchange', toHash, { signal });
  // A link to a bird on this page (search results, for one) is answered here: the router's own jump lands short among spreads not yet laid out.
  document.addEventListener('click', (ev) => {
    const a = (ev.target as HTMLElement).closest?.('a[href*="#"]') as HTMLAnchorElement | null;
    if (!a || a.pathname !== location.pathname || ev.metaKey || ev.ctrlKey || ev.shiftKey || !document.getElementById(decodeURIComponent(a.hash.slice(1)))?.matches('[data-spread]')) return;
    ev.preventDefault(); history.pushState(history.state, '', a.hash); toHash();
  }, { signal, capture: true });
  if (!toHash() && shown[0]) setCurrent(shown[0]);
}
