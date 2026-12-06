export function initIndex() {
  const root = document.querySelector<HTMLElement>('[data-index]');
  if (!root || root.dataset.ready) return; root.dataset.ready = '1';
  const grid = root.querySelector<HTMLElement>('[data-grid]')!;
  const items = Array.from(grid.children) as HTMLElement[];
  const input = root.querySelector<HTMLInputElement>('.filter input')!;
  const select = root.querySelector<HTMLSelectElement>('.sort select')!;
  const count = root.querySelector<HTMLElement>('[data-count]')!;
  const none = root.querySelector<HTMLElement>('.none')!;
  const chips = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-habitat]'));
  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const asked = new URLSearchParams(location.search);
  let habitat = asked.get('habitat') ?? '';
  if (asked.get('q')) input.value = asked.get('q')!;
  const apply = () => {
    const q = norm(input.value.trim()); let n = 0;
    for (const li of items) {
      const card = li.querySelector<HTMLElement>('[data-card]')!;
      const ok = (!habitat || card.dataset.habitats!.split(' ').includes(habitat)) && (!q || norm(card.dataset.search!).includes(q));
      li.hidden = !ok; if (ok) n++;
    }
    count.textContent = String(n); none.hidden = n > 0;
    const params = new URLSearchParams(); if (habitat) params.set('habitat', habitat); if (input.value.trim()) params.set('q', input.value.trim());
    history.replaceState(history.state, '', params.toString() ? `?${params}` : location.pathname);
    chips.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.habitat === habitat)));
  };
  const sort = () => {
    const key = select.value === 'de' ? 'de' : select.value === 'family' ? 'fam' : 'name';
    [...items].sort((a, b) => a.dataset[key]!.localeCompare(b.dataset[key]!, 'de')).forEach((li) => grid.appendChild(li));
  };
  chips.forEach((c) => c.addEventListener('click', () => { habitat = c.dataset.habitat ?? ''; apply(); }));
  input.addEventListener('input', apply); select.addEventListener('change', sort);
  apply();
}
