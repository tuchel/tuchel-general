export function initLocalMap(_reduced: boolean) {
  const root = document.querySelector<HTMLElement>('[data-localmap-root]');
  if (!root || root.dataset.ready) return; root.dataset.ready = '1';
  const spots = Array.from(root.querySelectorAll<SVGGElement>('.spot[data-spot]'));
  const panels = Array.from(root.querySelectorAll<HTMLElement>('[data-panel]'));
  const hint = root.querySelector<HTMLElement>('[data-hint]')!;
  const pick = root.querySelector<HTMLSelectElement>('[data-species-pick]')!;
  const index = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-goto]'));
  let active = ''; let bird = '';
  const birdSpots = () => (bird ? (pick.selectedOptions[0].dataset.spots ?? '').split(' ') : null);
  const render = (scroll = false) => {
    const allowed = birdSpots();
    spots.forEach((s) => { const id = s.dataset.spot!; s.classList.toggle('is-active', id === active); s.classList.toggle('is-faded', !!allowed && !allowed.includes(id)); });
    index.forEach((b) => b.parentElement!.classList.toggle('is-faded', !!allowed && !allowed.includes(b.dataset.goto!)));
    panels.forEach((p) => { p.hidden = p.dataset.panel !== active; p.querySelectorAll<HTMLElement>('[data-bird]').forEach((li) => li.classList.toggle('is-pick', li.dataset.bird === bird)); });
    hint.hidden = !!active;
    if (bird && !active) { hint.hidden = false; hint.textContent = `${pick.selectedOptions[0].textContent!.split(' · ')[0]}: look at the highlighted places.`; }
    else hint.textContent = 'Select a numbered place on the map.';
    const params = new URLSearchParams(); if (active) params.set('place', active); if (bird) params.set('species', bird);
    history.replaceState(history.state, '', params.toString() ? `?${params}` : location.pathname);
    if (scroll && window.matchMedia('(max-width: 900px)').matches) panels.find((p) => !p.hidden)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  // On a phone the map is wider than its frame: bring the chosen place to the middle.
  const pan = root.querySelector<HTMLElement>('[data-map-pan]');
  const center = (smooth: boolean) => {
    if (!pan || pan.scrollWidth <= pan.clientWidth + 1) return;
    const dot = spots.find((s) => s.dataset.spot === active)?.querySelector('.dot'); if (!dot) return;
    const d = dot.getBoundingClientRect(), f = pan.getBoundingClientRect();
    pan.scrollTo({ left: pan.scrollLeft + d.left + d.width / 2 - f.left - f.width / 2, behavior: smooth ? 'smooth' : 'auto' });
  };
  const select = (id: string, scroll = true) => { active = id; render(scroll); };
  spots.forEach((s) => {
    s.addEventListener('click', () => select(s.dataset.spot!));
    s.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); select(s.dataset.spot!); } });
  });
  index.forEach((b) => b.addEventListener('click', () => select(b.dataset.goto!)));
  pick.addEventListener('change', () => { bird = pick.value; const allowed = birdSpots(); if (allowed && !allowed.includes(active)) active = allowed[0] ?? ''; render(); center(!_reduced); });
  const q = new URLSearchParams(location.search);
  const wantBird = q.get('species'); if (wantBird && pick.querySelector(`option[value="${wantBird}"]`)) { pick.value = wantBird; bird = wantBird; }
  const wantPlace = q.get('place');
  active = wantPlace && spots.some((s) => s.dataset.spot === wantPlace) ? wantPlace : bird ? (birdSpots()?.[0] ?? '') : 'park';
  render();
  center(false);
}
