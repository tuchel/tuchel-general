export function initGallery() {
  const root = document.querySelector<HTMLElement>('[data-gallery]');
  const dlg = root?.querySelector<HTMLDialogElement>('dialog.lightbox');
  if (!root || !dlg || root.dataset.ready) return; root.dataset.ready = '1';
  const img = dlg.querySelector('img')!;
  root.addEventListener('click', (ev) => {
    const t = ev.target as HTMLElement;
    const z = t.closest<HTMLElement>('[data-zoom]');
    if (z) { img.src = z.dataset.zoom!; img.alt = z.querySelector('img')?.alt ?? ''; dlg.showModal(); }
    else if (t === dlg || t.closest('dialog.lightbox button') || t === img) dlg.close();
  });
}
