export function initGallery() {
  const root = document.querySelector<HTMLElement>('[data-gallery]');
  const dlg = root?.querySelector<HTMLDialogElement>('dialog.lightbox');
  if (!root || !dlg || root.dataset.ready) return; root.dataset.ready = '1';
  const img = dlg.querySelector('img')!;
  root.addEventListener('click', (ev) => {
    const t = ev.target as HTMLElement;
    const z = t.closest<HTMLElement>('[data-zoom]');
    const phone = matchMedia('(max-width: 700px)').matches;
    if (z) { img.src = z.dataset.zoom!; img.alt = z.querySelector('img')?.alt ?? ''; dlg.classList.remove('is-zoomed'); dlg.showModal(); }
    else if (t === img && phone) {
      // On a phone the enlarged picture already fills the width, so a tap magnifies it and the finger pans.
      const fx = (ev as MouseEvent).offsetX / img.clientWidth, fy = (ev as MouseEvent).offsetY / img.clientHeight;
      const on = dlg.classList.toggle('is-zoomed');
      if (on) requestAnimationFrame(() => dlg.scrollTo({ left: fx * dlg.scrollWidth - dlg.clientWidth / 2, top: fy * dlg.scrollHeight - dlg.clientHeight / 2, behavior: 'instant' }));
    }
    else if (t === dlg || t.closest('dialog.lightbox button') || t === img) dlg.close();
  });
}
