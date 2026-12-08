// "What's around this month": opens on the visitor's current month.
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS_DE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function initCalendar(_reduced: boolean) {
  document.querySelectorAll<HTMLElement>('[data-calendar]').forEach((root) => {
    if (root.dataset.ready) return; root.dataset.ready = '1';
    const teaser = root.hasAttribute('data-teaser');
    const cards = Array.from(root.querySelectorAll<HTMLElement>('[data-card]'));
    const has = (c: HTMLElement, key: string, m: number) => (c.dataset[key] ?? '').split(' ').includes(String(m));
    const today = new Date().getMonth() + 1;
    const fromUrl = Number(new URLSearchParams(location.search).get('month'));
    let month = !teaser && fromUrl >= 1 && fromUrl <= 12 ? fromUrl : today; let mode = 'present'; let group = '';
    const inGroup = (c: HTMLElement) => !group || c.dataset.group === group;

    const render = () => {
      root.querySelectorAll<HTMLElement>('[data-month-name]').forEach((e) => (e.textContent = MONTHS[month - 1]));
      root.querySelectorAll<HTMLElement>('[data-month-de]').forEach((e) => (e.textContent = MONTHS_DE[month - 1]));
      const score = (c: HTMLElement) => (has(c, 'peak', month) ? 4 : 0) + (has(c, 'passage', month) ? 2 : 0) + (has(c, 'voice', month) ? 1 : 0) + (has(c, 'breeding', month) ? 1 : 0) - ((c.dataset.present ?? '').split(' ').length === 12 ? 1.5 : 0);
      let shown = 0; const away: string[] = [];
      const ranked = [...cards].sort((a, b) => score(b) - score(a));
      ranked.forEach((c) => {
        const li = c.closest('li') as HTMLElement;
        const ok = inGroup(c) && has(c, 'present', month) && (mode === 'present' || has(c, mode, month));
        const show = ok && (!teaser || shown < 6);
        li.hidden = !show; if (show) { shown++; li.style.order = String(shown); }
        if (inGroup(c) && !has(c, 'present', month)) away.push(c.querySelector('.en')!.textContent!);
        const tags = c.querySelector<HTMLElement>('[data-tags]');
        if (tags) { const w = JSON.parse(c.dataset.words || '{}'); const bits = ['peak', 'voice', 'breeding', 'passage'].filter((k) => has(c, k, month)).map((k) => cap(w[k] ?? k)); tags.textContent = bits.length ? bits.join(' · ') : cap(w.present ?? 'present'); }
      });
      if (teaser) return;
      root.querySelectorAll<HTMLElement>('[data-note]').forEach((n) => (n.hidden = Number(n.dataset.note) !== month));
      root.querySelectorAll<HTMLButtonElement>('.month').forEach((b) => { const on = Number(b.dataset.month) === month; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; b.classList.toggle('is-today', Number(b.dataset.month) === today); });
      root.querySelectorAll<HTMLElement>('[data-n]').forEach((b) => { const k = b.dataset.n!; b.textContent = String(cards.filter((c) => inGroup(c) && has(c, 'present', month) && (k === 'present' || has(c, k, month))).length); });
      root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
      const line = root.querySelector<HTMLElement>('[data-away-line]');
      if (line) line.textContent = away.length ? `Away this month: ${away.sort().join(', ')}.` : 'Every species in the journal can be found this month.';
      const none = root.querySelector<HTMLElement>('.none'); if (none) none.hidden = shown > 0;
      const also = root.querySelector<HTMLElement>('[data-also]');
      if (also) {
        let n = 0;
        also.querySelectorAll<HTMLElement>('[data-brief]').forEach((li) => {
          const ok = (!group || li.dataset.group === group) && has(li, 'present', month) && (mode === 'present' || has(li, mode, month));
          li.hidden = !ok; if (ok) n++;
        });
        also.hidden = n === 0;
        const nEl = also.querySelector<HTMLElement>('[data-also-n]'); if (nEl) nEl.textContent = String(n);
      }
    };
    // bar heights: how many species are present each month
    root.querySelectorAll<HTMLButtonElement>('.month').forEach((b) => {
      const m = Number(b.dataset.month); const n = cards.filter((c) => has(c, 'present', m)).length;
      const v = cards.filter((c) => has(c, 'present', m) && has(c, 'voice', m)).length;
      b.querySelector<HTMLElement>('[data-bar]')?.style.setProperty('--h', (n / cards.length).toFixed(3));
      b.title = `${MONTHS[m - 1]}: ${n} species about, ${v} calling`;
      b.addEventListener('click', () => { month = m; history.replaceState(history.state, '', `?month=${m}`); render(); });
      b.addEventListener('keydown', (ev) => {
        if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return;
        month = ((month - 1 + (ev.key === 'ArrowRight' ? 1 : 11)) % 12) + 1; render();
        root.querySelector<HTMLButtonElement>(`.month[data-month="${month}"]`)?.focus();
      });
    });
    root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) => b.addEventListener('click', () => { mode = b.dataset.mode!; render(); }));
    root.querySelectorAll<HTMLButtonElement>('[data-pick-group]').forEach((b) => b.addEventListener('click', () => { group = b.dataset.pickGroup!; root.querySelectorAll('[data-pick-group]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); render(); }));
    const grid = root.querySelector<HTMLElement>('.card-grid'); if (grid) grid.style.display = 'grid';
    render();
  });
}
