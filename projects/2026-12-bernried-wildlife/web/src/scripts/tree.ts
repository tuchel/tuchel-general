// Family tree: a radial dendrogram drawn in ink. Zoom and pan with d3-zoom; labels gain
// detail as the visitor zooms in (genus names appear from 1.5x).
import { hierarchy, cluster, select, zoom, zoomIdentity, linkRadial, transition, type HierarchyPointNode, type ZoomBehavior } from 'd3';
void transition; // keeps selection.transition() in the bundle

interface Node { name: string; rank: string; common?: string; id?: string; de?: string; en?: string; img?: string; children?: Node[] }
type P = HierarchyPointNode<Node>;

const MIN_R = 380; // smallest radius of the species ring
const LEAF_GAP = 31; // px between neighbouring medallions on the ring
const RING: Record<string, number> = { kingdom: 0, class: 0.2, order: 0.44, family: 0.67, genus: 0.85, species: 1 };
const SVGNS = 'http://www.w3.org/2000/svg';

export function initTree(reduced: boolean) {
  const host = document.querySelector<HTMLElement>('[data-tree]');
  if (!host || host.dataset.ready) return; host.dataset.ready = '1';
  const data: Node = JSON.parse(host.querySelector('script')!.textContent!);
  const base = document.body.dataset.base ?? '/';
  const caption = document.querySelector<HTMLElement>('[data-tree-caption]');
  const captionIdle = caption?.innerHTML ?? '';

  const root = hierarchy(data);
  cluster<Node>().size([Math.PI * 2, 1]).separation((a, b) => (a.parent === b.parent ? 1 : a.parent?.parent === b.parent?.parent ? 1.25 : a.parent?.parent?.parent === b.parent?.parent?.parent ? 1.6 : 3))(root);
  // The ring grows with the number of species so medallions never overlap.
  const angles = root.leaves().map((l) => (l as P).x).sort((a, b) => a - b);
  const minGap = Math.min(...angles.slice(1).map((a, i) => a - angles[i]));
  const R = Math.max(MIN_R, Math.ceil(LEAF_GAP / minGap));
  const nodes = root.descendants() as P[];
  nodes.forEach((n) => { n.y = R * (RING[n.data.rank] ?? 1); n.x += 0.06; });
  const xy = (n: { x: number; y: number }) => [Math.sin(n.x) * n.y, -Math.cos(n.x) * n.y];

  const svg = select(host).append('svg').attr('width', '100%').attr('height', '100%').attr('aria-hidden', 'false');
  const defs = svg.append('defs');
  defs.append('clipPath').attr('id', 'tree-thumb').append('circle').attr('r', 12.5);
  const view = svg.append('g').attr('class', 'view');

  // Faint guide rings, one per rank.
  view.append('g').attr('class', 'guides').selectAll('circle').data([RING.class, RING.order, RING.family, RING.genus, RING.species]).join('circle')
    .attr('r', (d) => d * R).attr('fill', 'none').attr('stroke', '#b9a98a').attr('stroke-width', 0.6).attr('stroke-dasharray', '1 5').attr('opacity', 0.8);
  const rankLabels: [string, number][] = [['Class', RING.class], ['Order', RING.order], ['Family', RING.family], ['Genus', RING.genus]];
  view.append('g').attr('class', 'rank-labels').selectAll('text').data(rankLabels).join('text')
    .attr('x', 0).attr('y', (d) => -d[1] * R + 2.6).attr('text-anchor', 'middle').text((d) => d[0]);

  const link = linkRadial<unknown, P>().angle((d) => d.x).radius((d) => d.y);
  const links = view.append('g').attr('class', 'links').selectAll('path').data(root.links()).join('path')
    .attr('d', (d) => { if (d.source.depth === 0) { const [x, y] = xy(d.target as P); return `M0,0L${x.toFixed(1)},${y.toFixed(1)}`; } return link({ source: d.source, target: d.target } as any); })
    .attr('data-depth', (d) => d.target.depth);

  const g = view.append('g').attr('class', 'nodes').selectAll<SVGGElement, P>('g').data(nodes).join('g')
    .attr('class', (d) => `node rank-${d.data.rank}`)
    .attr('transform', (d) => { const [x, y] = xy(d); return `translate(${x.toFixed(1)},${y.toFixed(1)})`; });

  g.filter((d) => d.data.rank !== 'species').append('circle').attr('r', (d) => (d.data.rank === 'kingdom' ? 6 : d.data.rank === 'class' ? 5 : d.data.rank === 'order' ? 4 : d.data.rank === 'family' ? 3 : 2));

  // Inner labels sit beside their node, turned to follow the branch.
  const flip = (d: P) => d.x > Math.PI;
  const rot = (d: P) => (d.x * 180) / Math.PI - 90 + (flip(d) ? 180 : 0);
  // Orders are lettered along their spoke; families along the branch (inward when the family
  // fans out into several genera, outward otherwise); genera beside their node.
  const inward = (d: P) => d.data.rank === 'class' || d.data.rank === 'order' || (d.data.rank === 'family' && (d.children?.length ?? 0) > 1);
  g.filter((d) => d.data.rank === 'class' || d.data.rank === 'order' || d.data.rank === 'family').append('text')
    .attr('class', 'inner')
    .attr('transform', (d) => `rotate(${rot(d).toFixed(1)})`)
    .attr('x', (d) => (inward(d) ? -1 : 1) * (flip(d) ? -1 : 1) * (d.data.rank === 'order' ? 9 : 8)).attr('y', 3.2)
    .attr('text-anchor', (d) => (inward(d) !== flip(d) ? 'end' : 'start'))
    .text((d) => (d.data.rank === 'family' || d.data.rank === 'class' ? (d.data.common ?? d.data.name) : d.data.name));
  g.filter((d) => d.data.rank === 'genus').append('text')
    .attr('class', 'inner')
    .attr('transform', (d) => `rotate(${rot(d).toFixed(1)})`)
    .attr('x', (d) => (flip(d) ? -6 : 6)).attr('y', -4.5)
    .attr('text-anchor', (d) => (flip(d) ? 'end' : 'start'))
    .text((d) => d.data.name);
  g.filter((d) => d.data.rank === 'kingdom').append('text').attr('class', 'root-label').attr('y', 22).attr('text-anchor', 'middle').text('Animalia');

  // Species: portrait medallion, English name, German name.
  const leaves = g.filter((d) => d.data.rank === 'species');
  leaves.each(function (d) {
    const a = document.createElementNS(SVGNS, 'a');
    a.setAttribute('href', `${base}species/#${d.data.id}`);
    a.setAttribute('aria-label', `${d.data.en}, ${d.data.de}, ${d.data.name}`);
    const inner = select(a).append('g').attr('transform', `rotate(${rot(d).toFixed(1)})`);
    const dir = flip(d) ? -1 : 1;
    const med = inner.append('g').attr('transform', `translate(${dir * 16},0) rotate(${(-rot(d)).toFixed(1)})`);
    med.append('circle').attr('r', 13.6).attr('class', 'medal');
    if (d.data.img) med.append('image').attr('href', d.data.img).attr('x', -17).attr('y', -12.5).attr('width', 34).attr('height', 25).attr('preserveAspectRatio', 'xMidYMid slice').attr('clip-path', 'url(#tree-thumb)');
    med.append('circle').attr('r', 12.5).attr('class', 'medal-ring');
    const anchor = flip(d) ? 'end' : 'start';
    inner.append('text').attr('class', 'en').attr('x', dir * 35).attr('y', -1.5).attr('text-anchor', anchor).text(d.data.en ?? '');
    inner.append('text').attr('class', 'de').attr('x', dir * 35).attr('y', 12).attr('text-anchor', anchor).attr('lang', 'de').text(d.data.de ?? '');
    this.appendChild(a);
  });

  // Lineage highlight on hover and keyboard focus.
  const say = (d: P | null) => {
    if (!caption) return;
    if (!d) { caption.innerHTML = captionIdle; return; }
    const line = d.ancestors().reverse().map((n) => (n.data.rank === 'species' ? `<i>${n.data.name}</i>` : n.data.rank === 'genus' ? `<i>${n.data.name}</i>` : n.data.name + (n.data.common && n.data.rank !== 'kingdom' ? ` <i>(${n.data.common.toLowerCase()})</i>` : '')));
    const tail = d.data.rank === 'species' ? ` · <b>${d.data.en} · ${d.data.de}</b>` : ` · <b>${d.leaves().length} ${d.leaves().length === 1 ? 'species' : 'species'} in the journal</b>`;
    caption.innerHTML = line.join(' › ') + tail;
  };
  const light = (d: P | null) => {
    const on = new Set<P>(d ? [...d.ancestors(), ...d.descendants()] : []);
    host.classList.toggle('has-focus', !!d);
    g.classed('is-on', (n) => on.has(n));
    links.classed('is-on', (l) => on.has(l.target as P) && on.has(l.source as P));
    say(d);
  };
  let pinned: P | null = null;
  g.on('pointerenter', (_e, d) => light(d)).on('pointerleave', () => light(pinned));
  g.on('focusin', (_e, d) => light(d)).on('focusout', () => light(pinned));

  // Zoom and pan.
  const size = () => host.getBoundingClientRect();
  const extent = R + 178;
  const fit = () => { const r = size(); const k = Math.min(r.width, r.height - 30) / (extent * 2); return zoomIdentity.translate(r.width / 2, (r.height - 30) / 2 + 4).scale(k); };
  const z: ZoomBehavior<SVGSVGElement, unknown> = zoom<SVGSVGElement, unknown>().scaleExtent([0.15, 5]).on('zoom', (ev) => {
    view.attr('transform', ev.transform.toString());
    host.classList.toggle('is-close', ev.transform.k >= 1.25);
    host.classList.toggle('is-far', ev.transform.k < 0.62);
  });
  svg.call(z as any).on('dblclick.zoom', null);
  const dur = reduced ? 0 : 900;
  const go = (t: typeof zoomIdentity, d = dur) => (d ? svg.transition().duration(d).call(z.transform as any, t) : svg.call(z.transform as any, t));
  const focusOn = (d: P, k = 1.7) => { const r = size(); const [x, y] = xy({ x: d.x, y: d.y * 0.86 }); go(zoomIdentity.translate(r.width / 2 - x * k, (r.height - 30) / 2 - y * k).scale(k)); };

  // Every screen opens on the whole tree. A press on an order, family or genus brings that branch to fill the view.
  const start = fit;
  svg.call(z.transform as any, start());
  const frame = (d: P) => {
    const pts = d.descendants().map((n) => xy(n as P)).concat([xy(d)]); const pad = d.data.rank === 'genus' ? 150 : 190;
    const x0 = Math.min(...pts.map((p) => p[0])) - pad, x1 = Math.max(...pts.map((p) => p[0])) + pad, y0 = Math.min(...pts.map((p) => p[1])) - pad, y1 = Math.max(...pts.map((p) => p[1])) + pad;
    const r = size(); const k = Math.min(5, r.width / (x1 - x0), (r.height - 30) / (y1 - y0));
    go(zoomIdentity.translate(r.width / 2 - ((x0 + x1) / 2) * k, (r.height - 30) / 2 - ((y0 + y1) / 2) * k).scale(k));
  };
  g.filter((d) => d.data.rank !== 'species' && d.data.rank !== 'kingdom').style('cursor', 'pointer').on('click', (_e, d) => { pinned = d; light(d); frame(d); });

  document.querySelectorAll<HTMLButtonElement>('[data-tree-zoom]').forEach((b) => b.addEventListener('click', () => (reduced ? svg.call(z.scaleBy as any, Number(b.dataset.treeZoom)) : svg.transition().duration(350).call(z.scaleBy as any, Number(b.dataset.treeZoom)))));
  document.querySelector('[data-tree-reset]')?.addEventListener('click', () => { pinned = null; light(null); go(fit()); });
  host.addEventListener('keydown', (ev) => {
    if (ev.target !== host) return;
    const step = 60; const move: Record<string, [number, number]> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (move[ev.key]) { svg.call(z.translateBy as any, ...move[ev.key]); ev.preventDefault(); }
    else if (ev.key === '+' || ev.key === '=') svg.call(z.scaleBy as any, 1.3);
    else if (ev.key === '-') svg.call(z.scaleBy as any, 1 / 1.3);
    else if (ev.key === '0') go(fit());
  });
  let lastW = size().width;
  const ro = new ResizeObserver(() => { const w = size().width; if (Math.abs(w - lastW) > 40) { lastW = w; svg.call(z.transform as any, pinned ? fit() : start()); } });
  ro.observe(host);
  document.addEventListener('astro:before-swap', () => ro.disconnect(), { once: true });

  // Drawing in: branches are inked outward from the center, then names appear.
  if (!reduced) {
    links.each(function (d) {
      const len = (this as SVGPathElement).getTotalLength();
      select(this).attr('stroke-dasharray', `${len} ${len}`).attr('stroke-dashoffset', len)
        .transition().delay(150 + (d.target.depth - 1) * 420 + d.target.x * 40).duration(700).attr('stroke-dashoffset', 0)
        .on('end', function () { select(this).attr('stroke-dasharray', null).attr('stroke-dashoffset', null); });
    });
    g.style('opacity', 0).transition().delay((d) => 250 + d.depth * 420 + d.x * 40).duration(600).style('opacity', 1).on('end', function () { (this as SVGGElement).style.removeProperty('opacity'); });
  }

  // Arriving from a species page: show that bird's lineage.
  const want = new URLSearchParams(location.search).get('focus');
  const target = want ? nodes.find((n) => n.data.id === want) : null;
  if (target) { pinned = target; window.setTimeout(() => { light(target); focusOn(target); }, reduced ? 0 : 1900); }
}
