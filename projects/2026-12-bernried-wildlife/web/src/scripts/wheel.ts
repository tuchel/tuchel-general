export function initWheels(reduced: boolean) {
  const now = new Date().getMonth() + 1;
  document.querySelectorAll<HTMLElement>('[data-wheel]').forEach((fig) => {
    if (fig.dataset.ready) return; fig.dataset.ready = '1';
    const summary: string[] = JSON.parse(fig.dataset.summary || '[]');
    const readout = fig.querySelector<HTMLElement>('.readout')!;
    const marker = fig.querySelector<SVGGElement>('.now')!;
    const svg = fig.querySelector<SVGSVGElement>('svg')!; let at = now;
    const show = (m: number) => {
      at = m; readout.textContent = summary[m - 1];
      svg.setAttribute('aria-valuenow', String(m)); svg.setAttribute('aria-valuetext', summary[m - 1]);
      fig.querySelectorAll('.hit').forEach((h) => h.classList.toggle('is-on', Number((h as HTMLElement).dataset.m) === m));
      marker.style.transform = `rotate(${(m - 0.5) * 30}deg)`;
      fig.querySelectorAll('.m').forEach((t) => t.classList.toggle('is-now', Number((t as HTMLElement).dataset.m) === m));
    };
    show(now);
    fig.querySelectorAll<SVGPathElement>('.hit').forEach((h) => {
      const m = Number(h.dataset.m);
      h.addEventListener('pointerenter', () => show(m));
      h.addEventListener('click', () => show(m));
    });
    svg.addEventListener('pointerleave', () => show(now));
    // One tab stop for the wheel; arrow keys walk the months.
    svg.addEventListener('keydown', (ev) => {
      const to = ev.key === 'ArrowRight' || ev.key === 'ArrowDown' ? (at % 12) + 1 : ev.key === 'ArrowLeft' || ev.key === 'ArrowUp' ? ((at + 10) % 12) + 1 : ev.key === 'Home' ? 1 : ev.key === 'End' ? 12 : 0;
      if (to) { ev.preventDefault(); show(to); }
    });
    if (reduced) { fig.classList.add('is-in'); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { fig.classList.add('is-in'); io.disconnect(); } }, { threshold: 0.35 });
    io.observe(fig);
  });
}
