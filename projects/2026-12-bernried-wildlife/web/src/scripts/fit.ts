// Lettering that fills its column. Every line of a `.fit` block shares one size: as large as the longest line allows,
// but never taller than `data-max` of the window. From `data-row` pixels on, both languages share one line.
export function fitBlock(el: HTMLElement) {
  const spans = [...el.children] as HTMLElement[], W = el.clientWidth;
  if (!W || !spans.length) return;
  const maxH = innerHeight * (Number(el.dataset.max) || 9), row = !!el.dataset.row && innerWidth >= Number(el.dataset.row), gap = 0.27;
  el.classList.toggle('row', row);
  spans.forEach((s) => (s.style.fontSize = '100px'));
  const widths = spans.map((s) => s.getBoundingClientRect().width);
  const need = row ? widths.reduce((a, b) => a + b, 0) + gap * 100 * (spans.length - 1) : Math.max(...widths);
  let size = Math.min(maxH, ((W * 0.985) / need) * 100);
  // the German name is never written larger than the English one above it
  const above = el.previousElementSibling; if (above?.classList.contains('fit')) size = Math.min(size, parseFloat((above.firstElementChild as HTMLElement).style.fontSize) || size);
  spans.forEach((s) => (s.style.fontSize = size.toFixed(1) + 'px'));
  el.style.columnGap = row ? (size * gap).toFixed(1) + 'px' : '';
  el.classList.add('ready');
}
export function fitAll(root: ParentNode = document) { root.querySelectorAll<HTMLElement>('.fit').forEach(fitBlock); }
export async function startFit() {
  try { await document.fonts.load('40px Fondamento'); } catch { /* the fallback face still fits */ }
  fitAll();
  let w = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== w) { w = innerWidth; fitAll(); } });
}
