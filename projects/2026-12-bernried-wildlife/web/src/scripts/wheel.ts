export function initWheels(reduced: boolean) {
  const now = new Date().getMonth() + 1;
  document.querySelectorAll<HTMLElement>('[data-wheel]').forEach((fig) => {
    if (fig.dataset.ready) return; fig.dataset.ready = '1';
    const summary: string[] = JSON.parse(fig.dataset.summary || '[]');
    const readout = fig.querySelector<HTMLElement>('.readout')!;
    const marker = fig.querySelector<SVGGElement>('.now')!;
    const show = (m: number) => {
      readout.textContent = summary[m - 1];
      marker.style.transform = `rotate(${(m - 0.5) * 30}deg)`;
      fig.querySelectorAll('.m').forEach((t) => t.classList.toggle('is-now', Number((t as HTMLElement).dataset.m) === m));
    };
    show(now);
    fig.querySelectorAll<SVGPathElement>('.hit').forEach((h) => {
      const m = Number(h.dataset.m);
      h.addEventListener('pointerenter', () => show(m));
      h.addEventListener('focus', () => show(m));
      h.addEventListener('click', () => show(m));
    });
    fig.querySelector('svg')!.addEventListener('pointerleave', () => show(now));
    if (reduced) { fig.classList.add('is-in'); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { fig.classList.add('is-in'); io.disconnect(); } }, { threshold: 0.35 });
    io.observe(fig);
  });
}
