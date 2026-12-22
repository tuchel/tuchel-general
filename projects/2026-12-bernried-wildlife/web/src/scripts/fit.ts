// Sets each line of a `.fit` block to its full width by choosing the letter width (Anybody runs from 50 to 150 %)
// at one shared height, then nudging the size for whatever is left over.
export function fitBlock(el: HTMLElement) {
  const spans = [...el.children] as HTMLElement[];
  const W = el.clientWidth;
  if (!W || !spans.length) return;
  // data-max: the tallest a line may be, as a share of the window height
  const maxH = innerHeight * (Number(el.dataset.max) || 9);
  if (el.dataset.row && innerWidth >= Number(el.dataset.row)) return fitRow(el, spans, W, maxH);
  el.style.display = ''; el.style.gap = '';
  const lo = 50, hi = 150;
  const at = (s: HTMLElement, st: number) => { s.style.fontStretch = st + '%'; return s.getBoundingClientRect().width; };
  // widths at 100px for the narrowest and widest letters
  const m = spans.map((s) => { s.style.transform = ''; s.style.fontSize = '100px'; return { s, a: at(s, lo), b: at(s, hi) }; });
  // a shared size every line can reach, as near as possible
  const sizes = m.map(({ a, b }) => [(W / b) * 100, (W / a) * 100]);
  let size = Math.min(maxH, Math.max(...sizes.map((x) => x[0]), 0));
  size = Math.min(size, Math.min(...sizes.map((x) => x[1])) * 1.35);
  size = Math.min(size, maxH);
  for (const { s } of m) {
    s.style.fontSize = size + 'px';
    let l = lo, h = hi;
    for (let i = 0; i < 9; i++) { const c = (l + h) / 2; if (at(s, c) > W) h = c; else l = c; }
    const w = at(s, l);
    s.style.fontSize = Math.min((size * W) / w, Math.max(maxH, size) * 1.25) + 'px';
  }
  el.classList.add('ready');
}
/** On wide screens both languages share one line and one letter width. */
function fitRow(el: HTMLElement, spans: HTMLElement[], W: number, maxH: number) {
  el.style.display = 'flex'; el.style.alignItems = 'baseline';
  let size = maxH; const gap = () => size * 0.22 * (spans.length - 1);
  const total = (st: number) => { let t = 0; for (const s of spans) { s.style.fontSize = size + 'px'; s.style.fontStretch = st + '%'; t += s.getBoundingClientRect().width; } return t + gap(); };
  const min = total(50); if (min > W) size *= W / min;
  let l = 50, h = 150; for (let i = 0; i < 9; i++) { const c = (l + h) / 2; if (total(c) > W) h = c; else l = c; }
  const t = total(l); size *= Math.min(1.12, W / t); total(l);
  el.style.gap = size * 0.22 + 'px'; el.classList.add('ready');
}
export function fitAll(root: ParentNode = document) { root.querySelectorAll<HTMLElement>('.fit').forEach(fitBlock); }
export async function startFit() {
  try { await document.fonts.load('900 40px Anybody'); } catch { /* the fallback face still fits */ }
  fitAll();
  let w = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== w) { w = innerWidth; fitAll(); } });
}
