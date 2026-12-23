import { startFit } from './fit';
startFit();

/* ---- month: shared by every page of a visit */
export const month = () => { const q = Number(new URLSearchParams(location.search).get('month')); const s = Number(sessionStorage.getItem('month')); return q >= 1 && q <= 12 ? q : s >= 1 && s <= 12 ? s : new Date().getMonth() + 1; };

/* ---- the tapped animal travels from page to page */
addEventListener('click', (e) => {
  const a = (e.target as Element).closest?.('a[data-id]') as HTMLAnchorElement | null;
  if (!a || e.defaultPrevented) return;
  document.querySelectorAll<HTMLElement>('[style*="view-transition-name"]').forEach((x) => (x.style.viewTransitionName = ''));
  const img = a.querySelector('img');
  if (img) { img.style.viewTransitionName = 'animal'; sessionStorage.setItem('last', a.dataset.id!); }
});
addEventListener('pageshow', (e) => { if (e.persisted) setTimeout(() => document.querySelectorAll<HTMLElement>('a[data-id] img[style*="view-transition-name"]').forEach((x) => (x.style.viewTransitionName = '')), 700); });

// a transition the browser skips (a quick second tap, a redirect) is not an error
for (const t of ['pageswap', 'pagereveal']) addEventListener(t, (e) => { const v = (e as any).viewTransition; v?.ready?.catch(() => {}); v?.finished?.catch(() => {}); v?.updateCallbackDone?.catch(() => {}); });

/* ---- search */
type Row = [string, string, string, string, string, number, number];
const dlg = document.querySelector<HTMLDialogElement>('dialog.find')!, input = dlg.querySelector('input')!, hits = dlg.querySelector<HTMLElement>('.hits')!;
const base = document.documentElement.dataset.base!;
let rows: Row[] | null = null;
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss');
const el = (t: string, txt?: string, c?: string) => { const n = document.createElement(t); if (txt) n.textContent = txt; if (c) n.className = c; return n; };
async function show() {
  if (!rows) { try { rows = await (await fetch(base + 'animals.json')).json(); } catch { hits.replaceChildren(el('p', 'The list could not be loaded. Check your connection and try again.')); return; } }
  const q = plain(input.value.trim());
  const m = month();
  const list = q
    ? rows!.map((r) => { const n = [r[1], r[2], r[3]].map(plain); const s = n.some((x) => x.startsWith(q)) ? 0 : n.some((x) => x.split(/[\s-]/).some((y) => y.startsWith(q))) ? 1 : n.some((x) => x.includes(q)) ? 2 : 9; return [s, r] as const; }).filter((x) => x[0] < 9).sort((a, b) => a[0] - b[0]).map((x) => x[1]).slice(0, 60)
    : rows!.filter((r) => (r[6] >> m) & 1 && r[5] <= 2).slice(0, 36);
  hits.replaceChildren(...(list.length ? list.map((r) => {
    const a = el('a') as HTMLAnchorElement; a.href = `${base}species/${r[0]}/`; a.dataset.id = r[0];
    const i = el('img') as HTMLImageElement; i.src = `${base}media/cut/${r[0]}-160.webp`; i.alt = ''; i.loading = 'lazy';
    const d = el('span'); d.append(el('b', r[1]), el('i', r[2])); a.append(i, d); return a;
  }) : [el('p', `Nobody here by the name of “${input.value.trim()}”. Try English, German or Latin.`)]));
}
const open = () => { dlg.showModal(); input.focus(); show(); };
document.querySelectorAll('[data-find]').forEach((b) => b.addEventListener('click', open));
input.addEventListener('input', show);
dlg.querySelector('form')!.addEventListener('submit', (e) => { e.preventDefault(); if ((e as SubmitEvent).submitter) dlg.close(); else hits.querySelector('a')?.click(); });
input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); hits.querySelector('a')?.click(); } });
addEventListener('keydown', (e) => { if (e.key === '/' && !dlg.open && !(e.target as Element).closest('input,textarea')) { e.preventDefault(); open(); } });
