// Quiet life for the landing plate. Everything here is slow; with reduced motion nothing moves.
import { gsap } from 'gsap';
import { MotionPathPlugin } from 'gsap/MotionPathPlugin';
gsap.registerPlugin(MotionPathPlugin);

let ctx: gsap.Context | null = null;
document.addEventListener('astro:before-swap', () => { ctx?.revert(); ctx = null; });

const baked: string[] = [];
document.addEventListener('astro:before-swap', () => { baked.splice(0).forEach((u) => URL.revokeObjectURL(u)); });
async function bake(svg: SVGSVGElement) {
  const vb = svg.viewBox.baseVal; const scale = Math.min(2, (window.devicePixelRatio || 1) * (svg.getBoundingClientRect().width / vb.width));
  const defs = Array.from(svg.querySelectorAll('defs')).map((d) => d.outerHTML).join('');
  const targets = Array.from(svg.querySelectorAll<SVGGraphicsElement>('[filter]')).filter((el) => !el.closest('defs') && !el.hasAttribute('transform') && !el.style.transform);
  for (const el of targets) {
    if (!svg.isConnected) return;
    const b = el.getBBox(); if (!b.width || !b.height) continue;
    const pad = /soft/.test(el.getAttribute('filter')!) ? Math.max(b.width * 0.3, 40) : 16;
    const x = Math.floor(b.x - pad), y = Math.floor(b.y - pad), w = Math.ceil(b.width + pad * 2), h = Math.ceil(b.height + pad * 2);
    const pw = Math.round(w * scale), ph = Math.round(h * scale); if (pw * ph > 6e6) continue; // very large washes keep their filter
    const img = new Image(); img.decoding = 'async';
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${pw}" height="${ph}">${defs}${el.outerHTML}</svg>`);
    await img.decode();
    const cv = document.createElement('canvas'); cv.width = pw; cv.height = ph; cv.getContext('2d')!.drawImage(img, 0, 0, pw, ph);
    const blob = await new Promise<Blob | null>((r) => cv.toBlob(r)); if (!blob || !el.isConnected) continue;
    const href = URL.createObjectURL(blob); baked.push(href);
    const pic = document.createElementNS('http://www.w3.org/2000/svg', 'image');
    pic.setAttribute('x', String(x)); pic.setAttribute('y', String(y)); pic.setAttribute('width', String(w)); pic.setAttribute('height', String(h)); pic.setAttribute('href', href);
    if (el.getAttribute('class')) pic.setAttribute('class', el.getAttribute('class')!);
    await pic.decode?.().catch(() => {});
    el.replaceWith(pic);
  }
}

export function initScene(reduced: boolean) {
  const svg = document.querySelector<SVGSVGElement>('svg[data-scene]');
  const wrap = svg?.closest<HTMLElement>('.scene');
  if (!svg || !wrap || svg.dataset.ready) return; svg.dataset.ready = '1';
  // On small screens the plate is wider than the screen; start the visitor in the middle of it.
  const scroller = wrap.querySelector<HTMLElement>('.scene-scroll');
  if (scroller && scroller.scrollWidth > scroller.clientWidth) scroller.scrollLeft = (scroller.scrollWidth - scroller.clientWidth) * 0.56;
  // On a phone the labels would cover the drawing, so only the pin nearest the middle of the screen shows its label.
  const spots = Array.from(wrap.querySelectorAll<HTMLElement>('.hotspot'));
  const near = () => {
    if (!scroller) return; const mid = scroller.scrollLeft + scroller.clientWidth / 2; let best: HTMLElement | null = null, d = Infinity;
    for (const h of spots) { const x = h.offsetLeft; if (Math.abs(x - mid) < d) { d = Math.abs(x - mid); best = h; } }
    spots.forEach((h) => h.classList.toggle('is-near', h === best));
  };
  near(); scroller?.addEventListener('scroll', near, { passive: true });
  // The plate keeps Bernried's own time of day and season, whatever the visitor's clock says. ?time= and ?month= preview the others.
  {
    const ask = new URLSearchParams(location.search);
    const now = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', hour: 'numeric', minute: 'numeric', month: 'numeric', hour12: false }).formatToParts(new Date()).map((p) => [p.type, Number(p.value)]));
    const month = Math.min(12, Math.max(1, Number(ask.get('month')) || now.month)), h = (now.hour % 24) + now.minute / 60;
    // Sunrise and sunset on the Bernried clock, mid-month, to the nearest quarter hour.
    const SUN = [[8, 16.75], [7.25, 17.5], [6.5, 18.5], [6.5, 20], [5.5, 20.75], [5.25, 21.25], [5.5, 21], [6.25, 20.25], [6.75, 19.25], [7.5, 18.25], [7.25, 16.5], [8, 16.25]][month - 1];
    const time = ask.get('time') ?? (h < SUN[0] - 0.6 || h > SUN[1] + 0.6 ? 'night' : h < SUN[0] + 0.7 ? 'dawn' : h > SUN[1] - 0.8 ? 'dusk' : 'day');
    wrap.dataset.time = time; wrap.dataset.season = month <= 2 || month === 12 ? 'winter' : month <= 5 ? 'spring' : month <= 8 ? 'summer' : 'autumn';
  }
  // The birds on the plate answer back: a press makes the bird move, plays its call and raises its name with a way in.
  const react: Record<string, () => void> = {};
  const castEl = wrap.querySelector<HTMLElement>('[data-cast]'), card = wrap.querySelector<HTMLElement>('[data-bird-card]'), box = wrap.querySelector<HTMLElement>('.scene-box');
  if (castEl && card && box) {
    const cast: { sel: string; id: string; en: string; de: string; audio: string }[] = JSON.parse(castEl.dataset.cast || '[]');
    const voice = new Audio(); let hide = 0;
    const off = () => { voice.pause(); card.classList.remove('is-up'); };
    document.addEventListener('astro:before-swap', off, { once: true });
    const call = (c: (typeof cast)[number], el: SVGGraphicsElement) => {
      react[c.sel]?.();
      const r = el.getBoundingClientRect(), b = box.getBoundingClientRect();
      card.querySelector('[data-bird-en]')!.textContent = c.en; card.querySelector('[data-bird-de]')!.textContent = c.de;
      card.querySelector<HTMLAnchorElement>('[data-bird-link]')!.href = `${document.body.dataset.base ?? '/'}species/#${c.id}`;
      card.hidden = false;
      card.style.left = `${Math.min(Math.max(r.left + r.width / 2 - b.left, 90), b.width - 90)}px`; card.style.top = `${Math.max(r.top - b.top, 70)}px`;
      requestAnimationFrame(() => card.classList.add('is-up'));
      if (c.audio) { voice.src = c.audio; voice.currentTime = 0; voice.play().catch(() => {}); }
      clearTimeout(hide); hide = window.setTimeout(() => card.classList.remove('is-up'), 9000);
    };
    for (const c of cast) {
      const el = svg.querySelector<SVGGraphicsElement>(c.sel); if (!el) continue;
      const bb = el.getBBox(), hit = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      hit.setAttribute('x', String(bb.x - 10)); hit.setAttribute('y', String(bb.y - 10)); hit.setAttribute('width', String(bb.width + 20)); hit.setAttribute('height', String(bb.height + 20)); hit.setAttribute('fill', 'transparent');
      el.appendChild(hit); el.style.cursor = 'pointer'; el.style.pointerEvents = 'all';
      el.addEventListener('click', (ev) => { ev.stopPropagation(); call(c, el); });
      castEl.querySelector(`[data-bird-btn="${c.sel}"]`)?.addEventListener('click', () => call(c, el));
    }
    wrap.addEventListener('click', (ev) => { if (!(ev.target as HTMLElement).closest('[data-bird-card]')) off(); });
  }
  wrap.classList.add('is-live'); // lifts the pre-script hold on the layers (see index.astro)
  if (reduced) { wrap.classList.add('is-in'); return; }

  ctx = gsap.context(() => {
    const q = (s: string) => Array.from(svg.querySelectorAll<SVGElement>(s));

    // The plate assembles: layers settle from back to front, then the labels are inked.
    const layers = q('[data-depth]');
    gsap.from(layers, { opacity: 0, y: (i) => 10 + i * 3, duration: 1.5, ease: 'power2.out', stagger: 0.09, clearProps: 'opacity', onComplete: () => wrap.classList.add('is-in') });
    gsap.delayedCall(0.9, () => wrap.classList.add('is-in'));

    // Water: three sets of engraved lines drift against each other.
    q('.water').forEach((w, i) => gsap.to(w, { x: i % 2 ? -26 : 26, duration: 9 + i * 3, ease: 'sine.inOut', yoyo: true, repeat: -1 }));
    // Clouds and the distant flock
    q('.cloud').forEach((c, i) => gsap.to(c, { x: 50 + i * 20, duration: 60 + i * 15, ease: 'none', yoyo: true, repeat: -1 }));
    gsap.fromTo('.far-flock', { x: 420, y: 170, opacity: 0 }, { x: 760, y: 120, opacity: 0.75, duration: 46, ease: 'none', repeat: -1, repeatDelay: 14 });

    // Reeds: each clump sways from its foot, slightly out of phase with its neighbors.
    q('.reed-clump').forEach((c) => {
      const phase = Number(c.dataset.phase) || 0;
      gsap.set(c, { transformOrigin: '50% 100%' });
      gsap.fromTo(c, { rotation: -1.1, skewX: -0.8 }, { rotation: 1.5, skewX: 1.2, duration: 3.6 + (phase % 3) * 0.7, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: -phase * 0.55 });
    });
    // Oak crowns breathe very slightly
    q('.oak').forEach((o, i) => { gsap.set(o, { transformOrigin: '50% 100%' }); gsap.to(o, { rotation: 0.35, duration: 6 + i, ease: 'sine.inOut', yoyo: true, repeat: -1 }); });

    // Swans drift; the grebe dives and comes up somewhere else.
    gsap.to('.swan-a', { x: '-=70', duration: 38, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    gsap.to('.swan-a', { y: '+=2.5', duration: 2.8, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    gsap.to('.swan-b', { x: '+=46', duration: 44, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    gsap.to('.raft', { x: 24, duration: 30, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    gsap.to('.sail', { x: '+=120', duration: 120, ease: 'none', yoyo: true, repeat: -1 });

    const grebe = svg.querySelector<SVGGElement>('.grebe')!, body = grebe.querySelector('.grebe-body')!, rings = grebe.querySelectorAll('.ring');
    const places = [[470, 640], [560, 600], [420, 690], [650, 640], [520, 660]]; let gi = 0;
    const ripple = (targets: NodeListOf<Element> | Element[]) => gsap.fromTo(targets, { attr: { rx: 6, ry: 1.2 }, opacity: 0.9 }, { attr: { rx: 46, ry: 7 }, opacity: 0, duration: 2.2, ease: 'power1.out', stagger: 0.45 });
    let diving = false;
    const dive = (once = false) => {
      if (diving) { if (!once) gsap.delayedCall(6, dive); return; } diving = true;
      const tl = gsap.timeline({ onComplete: () => { diving = false; if (!once) gsap.delayedCall(5 + Math.random() * 6, dive); } });
      tl.to(body, { rotation: 28, y: 10, opacity: 0, duration: 0.55, ease: 'power2.in', transformOrigin: '50% 50%' })
        .add(() => { ripple(rings); }, '<0.25')
        .add(() => { gi = (gi + 1 + Math.floor(Math.random() * 3)) % places.length; gsap.set(grebe, { x: places[gi][0], y: places[gi][1] }); }, '+=3.4')
        .add(() => { ripple(rings); })
        .fromTo(body, { rotation: -14, y: 8, opacity: 0 }, { rotation: 0, y: 0, opacity: 1, duration: 0.7, ease: 'back.out(2)' }, '<0.1');
    };
    gsap.delayedCall(4, dive);

    // The kite circles over the meadow.
    gsap.to('.kite', { motionPath: { path: 'M1150 222 C1185 196 1240 204 1236 234 C1230 262 1170 260 1144 246 C1124 234 1130 230 1150 222', autoRotate: false }, duration: 32, ease: 'none', repeat: -1 });
    gsap.to('.kite use', { rotation: 9, transformOrigin: '50% 50%', duration: 4, ease: 'sine.inOut', yoyo: true, repeat: -1 });

    // A gull crosses now and then, wings beating slowly.
    const gull = svg.querySelector<SVGGElement>('.gull-fly')!;
    gsap.set(gull, { opacity: 0 });
    gsap.to(gull.querySelectorAll('.wing'), { scaleY: -0.5, transformOrigin: '50% 85%', duration: 0.46, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    const cross = () => {
      const ltr = Math.random() > 0.5; const y0 = 250 + Math.random() * 90;
      gsap.set(gull, { scaleX: ltr ? -0.7 : 0.7, scaleY: 0.7, opacity: 1 });
      gsap.fromTo(gull, { x: ltr ? -80 : 1680, y: y0 }, { x: ltr ? 1680 : -80, y: y0 + (Math.random() - 0.5) * 120, duration: 24, ease: 'none', onComplete: () => { gsap.set(gull, { opacity: 0 }); gsap.delayedCall(8 + Math.random() * 10, cross); } });
      gsap.to(gull, { y: '+=14', duration: 2.6, ease: 'sine.inOut', yoyo: true, repeat: 8 });
    };
    gsap.delayedCall(6, cross);

    // The kingfisher: mostly still, a bob of the head, and once in a while a dive.
    const kf = svg.querySelector<SVGGElement>('.kingfisher')!, splash = svg.querySelectorAll('.splash .ring');
    gsap.to(kf, { y: '-=1.6', duration: 0.25, ease: 'power1.inOut', yoyo: true, repeat: -1, repeatDelay: 2.4 });
    let plunging = false;
    const plunge = (once = false) => {
      if (plunging) { if (!once) gsap.delayedCall(12, plunge); return; } plunging = true;
      const tl = gsap.timeline({ onComplete: () => { plunging = false; if (!once) gsap.delayedCall(16 + Math.random() * 14, plunge); } });
      tl.to(kf, { x: 700, y: 846, rotation: 70, duration: 0.42, ease: 'power2.in', transformOrigin: '50% 50%' })
        .set(kf, { opacity: 0 })
        .add(() => { ripple(splash as any); })
        .set(kf, { opacity: 1, rotation: -40 }, '+=0.7')
        .to(kf, { x: 640, y: 748, rotation: 0, duration: 0.7, ease: 'power2.out' });
    };
    gsap.delayedCall(11, plunge);

    // The woodpecker hitches up the trunk and slips back down.
    gsap.to('.woodpecker', { y: '-=46', duration: 7, ease: 'steps(9)', yoyo: true, repeat: -1, repeatDelay: 3 });
    // The heron shifts its weight.
    gsap.to('.heron', { rotation: -2.5, transformOrigin: '40% 100%', duration: 5, ease: 'sine.inOut', yoyo: true, repeat: -1, repeatDelay: 4 });

    // What each bird does when pressed.
    const hop = (sel: string, vars: gsap.TweenVars) => () => gsap.to(sel, { ...vars, yoyo: true, repeat: 1, overwrite: 'auto' });
    react['.kingfisher'] = () => plunge(true);
    react['.grebe'] = () => dive(true);
    react['.heron'] = hop('.heron', { rotation: -9, duration: 0.5, ease: 'power2.out', transformOrigin: '40% 100%' });
    react['.swan-a'] = hop('.swan-a use', { rotation: -7, y: -5, duration: 0.6, ease: 'sine.inOut', transformOrigin: '50% 100%' });
    react['.swan-b'] = hop('.swan-b use', { rotation: -7, y: -4, duration: 0.6, ease: 'sine.inOut', transformOrigin: '50% 100%' });
    react['.woodpecker'] = () => gsap.fromTo('.woodpecker use', { x: 0 }, { x: -2.2, duration: 0.035, ease: 'none', yoyo: true, repeat: 23 });
    react['.kite'] = hop('.kite use', { scale: 1.5, rotation: -18, duration: 0.9, ease: 'sine.inOut', transformOrigin: '50% 50%' });
    react['.post-gull'] = hop('.post-gull', { y: '-=9', rotation: -8, duration: 0.3, ease: 'power2.out', transformOrigin: '50% 100%' });
    react['.raft'] = hop('.raft', { y: -3, duration: 0.25, ease: 'sine.inOut' });

    // Parallax: layers shift with the pointer, the near ones most.
    const setters = layers.map((l) => ({ d: Number(l.dataset.depth) || 0, x: gsap.quickTo(l, 'x', { duration: 1.4, ease: 'power3.out' }), y: gsap.quickTo(l, 'y', { duration: 1.4, ease: 'power3.out' }) }));
    const onMove = (ev: PointerEvent) => {
      if (ev.pointerType === 'touch') return;
      const r = wrap.getBoundingClientRect(); const nx = (ev.clientX - r.left) / r.width - 0.5, ny = (ev.clientY - r.top) / r.height - 0.5;
      setters.forEach((s) => { s.x(-nx * s.d * 1100); s.y(-ny * s.d * 420); });
    };
    wrap.addEventListener('pointermove', onMove);
    // On a phone the plate is swiped sideways instead: the layers slide past each other as it moves.
    const onSwipe = () => {
      if (!scroller) return; const span = scroller.scrollWidth - scroller.clientWidth; if (span <= 0) return;
      const nx = scroller.scrollLeft / span - 0.5;
      setters.forEach((s) => s.x(-nx * s.d * 1100));
    };
    scroller?.addEventListener('scroll', onSwipe, { passive: true });
    // The hand-drawn wobble is an SVG filter, and the browser redoes every filter on every animated frame. Once the plate
    // has assembled, each filtered shape is drawn once to a picture and swapped in; the plate looks the same and costs far less.
    const idle = (fn: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 200));
    gsap.delayedCall(2.6, () => idle(() => { bake(svg).catch(() => { /* the filters stay; nothing is lost */ }); }));
    // Pause everything while the plate is off screen.
    const io = new IntersectionObserver(([e]) => { gsap.globalTimeline.paused(!e.isIntersecting); if (e.isIntersecting) gsap.ticker.wake(); else gsap.ticker.sleep(); }, { threshold: 0.02 });
    io.observe(wrap);
    return () => { wrap.removeEventListener('pointermove', onMove); scroller?.removeEventListener('scroll', onSwipe); io.disconnect(); gsap.globalTimeline.paused(false); gsap.ticker.wake(); };
  }, svg);
}
