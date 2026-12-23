import './app';
import { bush, conifer, rng } from './world/paint';
import { mix, palette, type Palette } from './world/season';
import { wash } from './world/wash';
/* ---- one audio desk for the whole page; nothing sounds until someone presses something */
type Voice = { src: AudioBufferSourceNode; gain: GainNode; an: AnalyserNode; el: HTMLElement };
let ctx: AudioContext | null = null, out: DynamicsCompressorNode;
const buf = new Map<string, Promise<AudioBuffer>>(), voices = new Map<HTMLElement, Voice>(), wanted = new Set<HTMLElement>();
function desk() {
  if (!ctx) {
    const ns = (navigator as any).audioSession; if (ns) ns.type = 'playback'; // heard on an iPhone with the ringer off
    ctx = new AudioContext(); out = ctx.createDynamicsCompressor(); out.threshold.value = -20; out.ratio.value = 5; out.connect(ctx.destination);
  }
  if (ctx.state !== 'running') ctx.resume(); return ctx;
}
const load = (f: string) => { let p = buf.get(f); if (!p) { p = fetch(f).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }).then((b) => desk().decodeAudioData(b)); p.catch(() => buf.delete(f)); buf.set(f, p); } return p; };
async function sing(el: HTMLElement, pan = 0) {
  if (wanted.has(el)) return; wanted.add(el); const c = desk(); el.classList.add('wait');
  let b: AudioBuffer; try { b = await load(el.dataset.file!); } catch { wanted.delete(el); el.classList.remove('wait'); return; }
  el.classList.remove('wait'); if (!wanted.has(el) || voices.has(el)) return;
  const src = c.createBufferSource(), gain = c.createGain(), an = c.createAnalyser(), p = c.createStereoPanner(); src.buffer = b; src.loop = true; an.fftSize = 512; p.pan.value = pan;
  gain.gain.setValueAtTime(0, c.currentTime); gain.gain.linearRampToValueAtTime(0.75, c.currentTime + 0.35);
  src.connect(gain).connect(an).connect(p).connect(out); src.start(); voices.set(el, { src, gain, an, el }); el.classList.add('on'); el.setAttribute('aria-pressed', 'true'); pulse(); tally();
}
function hush(el: HTMLElement) {
  wanted.delete(el); el.classList.remove('on', 'wait'); el.setAttribute('aria-pressed', 'false'); el.style.removeProperty('--l'); const v = voices.get(el); if (!v || !ctx) return; voices.delete(el);
  v.gain.gain.cancelScheduledValues(ctx.currentTime); v.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.08); v.src.stop(ctx.currentTime + 0.5); tally();
}
/* every singer moves to its own loudness */
const still = matchMedia('(prefers-reduced-motion: reduce)'); let beat = 0; const data = new Uint8Array(512);
function pulse() { if (beat) return; const f = () => { if (!voices.size) { beat = 0; return; } if (!still.matches) for (const v of voices.values()) { v.an.getByteTimeDomainData(data); let s = 0; for (let i = 0; i < 512; i += 2) { const x = (data[i] - 128) / 128; s += x * x; } const l = Math.min(1, Math.sqrt(s / 256) * 3.6), o = +(v.el.dataset.l ?? 0), n = o + (l - o) * (l > o ? 0.6 : 0.16); v.el.dataset.l = String(n); v.el.style.setProperty('--l', n.toFixed(3)); } beat = requestAnimationFrame(f); }; beat = requestAnimationFrame(f); }

/* ---- the choir */
const bar = document.querySelector<HTMLElement>('.mix')!, n = document.getElementById('n')!, who = document.getElementById('who')!;
function tally() { const L = [...voices.keys()].filter((e) => e.classList.contains('voice')); bar.hidden = !L.length; n.textContent = String(L.length); who.textContent = L.map((e) => e.querySelector('b')!.textContent).join(', '); }
document.querySelectorAll<HTMLElement>('.voice').forEach((v) => v.addEventListener('click', () => { if (playing) stop(); if (!wanted.has(v)) birds.forEach(hush); wanted.has(v) ? hush(v) : sing(v); }));
bar.querySelector('button')!.addEventListener('click', () => [...wanted].forEach(hush));

/* ---- the dawn */
const dawn = document.querySelector<HTMLElement>('.dawn')!, range = dawn.querySelector('input')!, clock = document.getElementById('clock')!, cue = document.getElementById('cue')!, baton = dawn.querySelector<HTMLElement>('.baton')!;
const birds = [...dawn.querySelectorAll<HTMLElement>('.bird')]; let t = -65, playing = false, last = 0;
const START = -65, END = 8, SECONDS = 80;
function draw() {
  dawn.style.setProperty('--t', String(Math.max(0, Math.min(1, (t - START) / (END - START))))); range.value = String(t); dawn.classList.toggle('day', t > -13); const m = Math.round(Math.abs(t));
  clock.textContent = t >= -0.5 && t < 0.5 ? 'Sunrise' : `${m} minute${m === 1 ? '' : 's'} ${t < 0 ? 'before' : 'after'} sunrise`; range.setAttribute('aria-valuetext', clock.textContent);
  const inn = birds.filter((b) => -Number(b.dataset.min) <= t), l = inn[inn.length - 1]; const same = l ? inn.filter((b) => b.dataset.min === l.dataset.min) : [];
  cue.textContent = !l ? 'Too dark. Nobody yet.' : inn.length === birds.length ? 'Everyone is up.' : same.map((b) => `${b.dataset.en}, ${b.dataset.de}`).join('. ') + '.';
}
function cast(sound: boolean) { for (const b of birds) { const on = -Number(b.dataset.min) <= t; if (!on) { if (wanted.has(b)) hush(b); b.classList.remove('on'); } else if (sound) sing(b, (parseFloat(b.style.getPropertyValue('--x')) - 50) / 62); else b.classList.add('on'); } }
function frame(now: number) { if (!playing) return; t = Math.min(END, t + ((now - last) / 1000) * ((END - START) / SECONDS)); last = now; draw(); cast(true); requestAnimationFrame(frame); }
function start() { [...wanted].filter((e) => e.classList.contains('voice')).forEach(hush); if (t >= END) t = START; desk(); birds.forEach((b) => load(b.dataset.file!).catch(() => {})); playing = true; dawn.classList.add('playing'); baton.lastElementChild!.textContent = 'Pause the dawn'; last = performance.now(); requestAnimationFrame(frame); }
function stop() { playing = false; dawn.classList.remove('playing'); baton.lastElementChild!.textContent = 'Play the dawn'; birds.forEach(hush); cast(false); }
baton.addEventListener('click', () => (playing ? stop() : start()));
range.addEventListener('input', () => { t = Number(range.value); draw(); cast(playing); });
birds.forEach((b) => b.addEventListener('click', () => { if (playing) stop(); if (voices.has(b)) { hush(b); cast(false); } else sing(b); }));
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (playing) stop(); [...wanted].forEach(hush); } });
addEventListener('pagehide', () => { stop(); [...wanted].forEach(hush); });

/* a tree under every bird: the higher the perch, the farther back it stands */
const sheets = [...dawn.querySelectorAll<HTMLCanvasElement>('.trees')];
// the same trees twice, once by night and once by day; the day comes up through the night as the sun does
const LIGHT = [['#26315a', '#4d5f8f', '#5a6a99'], ['#4f7f63', '#a5c3a0', '#a3b9d3']];
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
type Tree = { x: number; y: number; w: number; spruce: boolean; far: number };
const tint = (p: Palette, near: string, back: string, f: number): Palette => ({ ...p, pine: mix(near, back, f), pineLight: mix(near, back, f + 0.3), wood: mix(near, back, f) });
/** `y` is where a bird can sit. */
function tree(c: CanvasRenderingContext2D, t: Tree, H: number, near: string, back: string) {
  const r = rng(Math.round(t.x * 7 + t.y)), col = mix(near, back, t.far), light = mix(near, back, Math.min(1, t.far + 0.38)), dark = mix(near, '#1c2540', 0.28 * (1 - t.far));
  if (t.spruce) return conifer(c, r, t.x, H, H - t.y, tint(palette(6), col, light, 0));
  c.fillStyle = dark; c.fillRect(t.x - t.w * 0.09, t.y + t.w, t.w * 0.18, H - t.y);
  // a crown is a heap of smaller crowns, the lowest first
  for (const [dx, dy, R] of [[-0.62, 1.75, 0.62], [0.6, 1.8, 0.64], [0, 1.95, 0.7], [-0.72, 1.1, 0.58], [0.74, 1.15, 0.56], [0.02, 1.2, 0.72], [-0.36, 0.72, 0.56], [0.4, 0.75, 0.54], [0, 0.55, 0.58]]) bush(c, r, t.x + dx * t.w, t.y + dy * t.w, R * t.w, tint(palette(6), near, back, 0), 34, [dark, col, light]);
}
function plant() {
  seed = 7; const W = dawn.clientWidth, H = dawn.clientHeight, u = Math.max(46, W * 0.047), q = Math.min(devicePixelRatio || 1, 1.5), wood: Tree[] = [];
  for (let x = 0; x < W + 40; x += u * 0.95) wood.push({ x: x + rnd() * 20, y: H * (0.68 + rnd() * 0.1), w: u * (0.7 + rnd() * 0.3), spruce: rnd() > 0.5, far: 0.66 });
  const b0 = dawn.getBoundingClientRect().top, P = birds.map((b, i) => { const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.bottom - b0 - Math.min(10, r.height * 0.07), i }; }).sort((a, b) => a.y - b.y);
  P.forEach((p, k) => wood.push({ x: p.x, y: p.y, w: u * (0.95 + (p.i % 3) * 0.14), spruce: p.i % 3 === 0 || (W < 900 && p.y < H * 0.62), far: Math.max(0, 0.42 - (k / P.length) * 0.42) }));
  sheets.forEach((cv, i) => {
    cv.width = W * q; cv.height = H * q; const c = cv.getContext('2d')!, [near, back, hills] = LIGHT[i]; c.scale(q, q);
    c.fillStyle = hills; c.fill(new Path2D(`M0 ${H * 0.66}C${W * 0.12} ${H * 0.58} ${W * 0.22} ${H * 0.62} ${W * 0.33} ${H * 0.6}S${W * 0.53} ${H * 0.54} ${W * 0.67} ${H * 0.59} ${W * 0.9} ${H * 0.63} ${W} ${H * 0.57}V${H}H0Z`));
    for (const t of wood) tree(c, t, H, near, back);
    c.fillStyle = near; c.fill(new Path2D(`M0 ${H * 0.86}Q${W * 0.3} ${H * 0.83} ${W * 0.55} ${H * 0.855}T${W} ${H * 0.845}V${H}H0Z`));
    wash(cv, q, { seed: 3, loose: 0.8 });
  });
}
plant(); let pw = innerWidth; addEventListener('resize', () => { if (innerWidth !== pw) { pw = innerWidth; plant(); } }); 
draw();
