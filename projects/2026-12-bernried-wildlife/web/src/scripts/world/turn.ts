// One season turns into the next. The new picture is painted out of sight; then it soaks through the old one in growing
// patches, the way snow gives way to a meadow: first the ground, a little later the leaves and the flowers.
import { distance, enqueue, forget, hold, NOISE, paint, type Wash } from './wash';

/** Sheets that are drawn together, and how. */
export interface Sheet { on: HTMLCanvasElement[]; scale: number; how: Wash[]; draw: (c: CanvasRenderingContext2D[]) => void }

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D a,b; uniform vec2 size,at; uniform float q,t,seed,high; out vec4 o;
${NOISE}
vec4 S(sampler2D s,vec2 p){return texture(s,p/size);}
float sat(vec4 c){return max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));}
void main(){
  vec2 p=vec2(gl_FragCoord.x,size.y-gl_FragCoord.y), w=(p+at)/q+seed*53.;
  vec2 wob=vec2(fbm(w*.03),fbm(w*.03+40.))-.47;
  // patches are taller than wide, as if the water ran down the page
  float f=fbm(w*vec2(.0085,.0055)+wob*.5)*.72+fbm(w*.035+9.)*.28, order=clamp((f-.24)/.46,0.,1.);
  float gr=tooth(w*1.6);
  vec4 A=S(a,p), B=S(b,p);
  // what is brighter in color than the picture before it comes out last: leaves, blossom, flowers
  float late=smoothstep(.10,.42,sat(B)-sat(A))*.30, soft=.24;
  float k=smoothstep(0.,1.,(t*(1.+soft+.30)-order-late+(gr-.5)*.10)/soft);
  float edge=k*(1.-k)*4.;
  // the wet front carries pigment along and blurs whatever it reaches
  vec2 run=(wob*22.+vec2(0.,-5.))*q*edge*.5;
  A=S(a,p+run*k); B=S(b,p+run*(1.-k));
  vec4 c=mix(A,B,k); float al=max(c.a,.001); vec3 rgb=c.rgb/al; rgb-=(rgb-rgb*rgb)*edge*(.16+.30*(gr-.35));
  o=vec4(clamp(rgb,0.,1.)*c.a,c.a);
}`;

let cv: HTMLCanvasElement, gl: WebGL2RenderingContext | null | undefined, u: (n: string) => WebGLUniformLocation | null;
function start() {
  cv = document.createElement('canvas'); gl = cv.getContext('webgl2', { premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true });
  if (!gl) return;
  const g = gl, pr = g.createProgram()!;
  // a graphics chip that is really the processor would stutter; there a plain dissolve is the better picture
  const info = g.getExtension('WEBGL_debug_renderer_info'), chip = info ? String(g.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  if (/swiftshader|llvmpipe|software/i.test(chip) && !new URLSearchParams(location.search).has('patient')) { gl = null; return; }
  for (const [t, s] of [[g.VERTEX_SHADER, `#version 300 es\nin vec2 v;void main(){gl_Position=vec4(v,0,1);}`], [g.FRAGMENT_SHADER, FRAG]] as const) { const x = g.createShader(t)!; g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) console.error(g.getShaderInfoLog(x)); g.attachShader(pr, x); }
  g.linkProgram(pr); if (!g.getProgramParameter(pr, g.LINK_STATUS)) { gl = null; return; }
  g.useProgram(pr); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
  const v = g.getAttribLocation(pr, 'v'); g.enableVertexAttribArray(v); g.vertexAttribPointer(v, 2, g.FLOAT, false, 0, 0);
  g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); g.uniform1i(g.getUniformLocation(pr, 'a'), 0); g.uniform1i(g.getUniformLocation(pr, 'b'), 1);
  const at = new Map<string, WebGLUniformLocation | null>(); u = (n) => { if (!at.has(n)) at.set(n, g.getUniformLocation(pr, n)); return at.get(n)!; };
}

const blank = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
/** Draw on a sheet in its own pixels, whatever scale it was set up with. */
function onto(sheet: HTMLCanvasElement, f: (c: CanvasRenderingContext2D) => void) { const c = sheet.getContext('2d')!; c.save(); c.setTransform(1, 0, 0, 1, 0, 0); f(c); c.restore(); }
const settle = (sheet: HTMLCanvasElement, fresh: HTMLCanvasElement) => { onto(sheet, (c) => { c.globalCompositeOperation = 'copy'; c.drawImage(fresh, 0, 0); }); sheet.classList.remove('wet'); fresh.width = 0; };

interface Mix { sheet: HTMLCanvasElement; y: number; w: number; h: number; scale: number; seed: number; t0: number; time: number; old: HTMLCanvasElement; next: HTMLCanvasElement; tex: WebGLTexture[] }
let mixes: Mix[] = [], running = false;
function drop(m: Mix) { m.tex.forEach((t) => gl!.deleteTexture(t)); m.old.width = m.next.width = 0; mixes = mixes.filter((x) => x !== m); }
function blend(sheet: HTMLCanvasElement, fresh: HTMLCanvasElement, scale: number, seed: number, t0: number, time: number) {
  const r = sheet.getBoundingClientRect(), q = sheet.height / r.height, w = sheet.width;
  // only what can be seen, and a bit more for a scrolling reader; the rest changes at once
  const y = Math.max(0, Math.floor((-innerHeight * 0.3 - r.top) * q)), h = Math.min(sheet.height, Math.ceil((innerHeight * 1.3 - r.top) * q)) - y;
  const before = mixes.find((m) => m.sheet === sheet); if (before) drop(before);
  if (h < 1 || sheet.classList.contains('wet')) return settle(sheet, fresh);
  const old = blank(w, h), next = blank(w, h); old.getContext('2d')!.drawImage(sheet, 0, -y); next.getContext('2d')!.drawImage(fresh, 0, -y);
  onto(sheet, (c) => { c.globalCompositeOperation = 'copy'; c.drawImage(fresh, 0, 0); c.globalCompositeOperation = 'source-over'; c.clearRect(0, y, w, h); c.drawImage(old, 0, y); }); fresh.width = 0;
  if (gl === undefined) start();
  const tex = gl && Math.max(w, h) <= gl.getParameter(gl.MAX_TEXTURE_SIZE) ? [old, next].map((c) => { const g = gl!, t = g.createTexture()!; g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, t); for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, g.LINEAR); for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, c); return t; }) : [];
  mixes.push({ sheet, y, w, h, scale, seed, t0, time, old, next, tex });
  if (!running) { running = true; hold(true); requestAnimationFrame(step); }
}
function step() {
  const now = performance.now();
  if (gl) { const w = Math.max(0, ...mixes.map((m) => m.w)), h = Math.max(0, ...mixes.map((m) => m.h)); if (cv.width < w) cv.width = w; if (cv.height < h) cv.height = h; }
  for (const m of mixes.slice()) {
    if (!m.sheet.isConnected) { drop(m); continue; }
    const t = Math.min(1, Math.max(0, (now - m.t0) / m.time));
    if (t >= 1) { onto(m.sheet, (c) => { c.clearRect(0, m.y, m.w, m.h); c.drawImage(m.next, 0, m.y); }); drop(m); continue; }
    if (m.tex.length && gl) {
      const g = gl; m.tex.forEach((x, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, x); });
      g.viewport(0, 0, m.w, m.h); g.uniform2f(u('size'), m.w, m.h); g.uniform2f(u('at'), 0, m.y); g.uniform1f(u('q'), m.scale); g.uniform1f(u('seed'), m.seed); g.uniform1f(u('t'), t);
      g.drawArrays(g.TRIANGLES, 0, 3);
      onto(m.sheet, (c) => { c.clearRect(0, m.y, m.w, m.h); c.drawImage(cv, 0, cv.height - m.h, m.w, m.h, 0, m.y, m.w, m.h); });
    } else { const k = t * t * (3 - 2 * t); onto(m.sheet, (c) => { c.clearRect(0, m.y, m.w, m.h); c.globalAlpha = 1 - k; c.drawImage(m.old, 0, m.y); c.globalCompositeOperation = 'lighter'; c.globalAlpha = k; c.drawImage(m.next, 0, m.y); }); }
  }
  if (mixes.length) requestAnimationFrame(step); else { running = false; hold(false); if (gl) cv.width = cv.height = 1; }
}

let latest = 0;
/** Repaint every sheet. `begin` runs once the ones in sight are ready, in the same frame in which they start to change. */
export function turn(sheets: Sheet[], time: number, begin: () => void) {
  const id = ++latest, ready: (() => void)[] = [], first = new Set(sheets.filter((s) => s.on.some((c) => distance(c) === 0))); let t0 = 0;
  const go = () => { t0 = performance.now(); begin(); ready.forEach((f) => f()); };
  forget(new Set(sheets.flatMap((s) => s.on)));
  for (const s of sheets) {
    let fresh: HTMLCanvasElement[] = [];
    const work = function* () {
      fresh = s.on.map((c) => blank(c.width, c.height)); s.draw(fresh.map((c) => { const x = c.getContext('2d')!; x.scale(s.scale, s.scale); return x; })); yield;
      for (const [i, c] of fresh.entries()) yield* paint(c, s.scale, s.how[i]);
    };
    const change = () => { const late = performance.now() - t0 > 100, seen = s.on.some((c) => distance(c) === 0); s.on.forEach((c, i) => seen ? blend(c, fresh[i], s.scale, s.how[0].seed ?? 0, late ? performance.now() : t0, time) : settle(c, fresh[i])); };
    enqueue({ on: s.on[0], work: work(), end: () => { if (id !== latest) return; if (first.delete(s)) { ready.push(change); if (!first.size) go(); } else if (t0) change(); else ready.push(change); } });
  }
  if (!first.size) go();
}
/** The world is being rebuilt; nothing that is under way matters any more. */
export const cancel = () => { latest++; };
