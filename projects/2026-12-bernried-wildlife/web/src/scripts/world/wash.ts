// Turns flat color into watercolor. The scenery is drawn as plain shapes; this pass lays them down again as pigment in
// water on rough paper: edges wander, pigment pools where a wash dries, thins out in the middle and settles in the grain.

/** Shared by every shader on the site: value noise and layered noise. */
export const NOISE = `
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec4 q=mod(vec4(i,i+1.),512.);return mix(mix(h(q.xy),h(q.zy),f.x),mix(h(q.xw),h(q.zw),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n(p);p=mat2(.8,.6,-.6,.8)*p*2.03+vec2(17.,9.2);a*=.5;}return s;}
// cold-pressed paper: small irregular hollows that catch the pigment
float tooth(vec2 p){return n(p*.55)*.45+n(p*.27+7.)*.35+n(p*1.1+3.)*.2;}`;

const VERT = `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0,1);}`;
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D img; uniform vec2 at; uniform float size,q,seed,loose,merge; out vec4 o;
${NOISE}
vec4 T(vec2 p,float l){return textureLod(img,p/size,l);}
void main(){
  vec2 px=vec2(gl_FragCoord.x,size-gl_FragCoord.y), w=(px+at)/q+seed*37.;       // place in the picture, in CSS pixels
  vec2 wob=vec2(fbm(w*.022),fbm(w*.022+31.))-.47, jit=vec2(n(w*.16),n(w*.16+9.))-.5;
  vec2 p=px+(wob*15.*loose+jit*2.6*loose)*q;
  // four-window filter: dabs that lie next to each other run together, borders between them stay
  vec4 best=vec4(0.); float bv=1e9; float st=merge*q;
  for(int k=0;k<4;k++){ vec2 s=vec2(k<2?-1.:1.,(k==0||k==2)?-1.:1.); vec4 m=vec4(0.); float v=0.;
    for(int i=0;i<3;i++)for(int j=0;j<3;j++){ vec4 c=T(p+s*vec2(float(i),float(j))*st,log2(max(1.,st))); m+=c; v+=dot(c.rgb,c.rgb)+c.a*c.a; }
    m/=9.; v=v/9.-dot(m.rgb,m.rgb)-m.a*m.a; if(v<bv){bv=v;best=m;} }
  float A=best.a; if(A<.004){o=vec4(0.);return;}
  vec3 c=best.rgb/A;
  // pigment gathers along borders and just inside the outline
  float e=2.2*q; vec4 dx=T(p+vec2(e,0.),1.+log2(q))-T(p-vec2(e,0.),1.+log2(q)), dy=T(p+vec2(0.,e),1.+log2(q))-T(p-vec2(0.,e),1.+log2(q));
  float g=sqrt(dot(dx,dx)+dot(dy,dy));
  vec4 wide=T(p,3.6+log2(q)); float pool=clamp((wide.a>.01?dot(wide.rgb/wide.a-c,vec3(.33)):0.)*1.6,-.25,.5), rim=clamp((A-wide.a)*1.5,0.,1.);
  float big=fbm(w*.0065+4.), mid=fbm(w*.028+11.), gr=tooth(w*1.6);
  // back-runs: where a wet wash pushed pigment ahead of itself
  float run=fbm(w*.0048+wob*.6+20.), back=step(.52,run)*exp((.52-run)/.022)*.26-.10*smoothstep(.40,.52,run)*step(run,.52);
  float d=1.+(big-.47)*1.15+(mid-.47)*.7+clamp(g*.55,0.,.55)+pool*.5+rim*.55+back+(gr-.5)*.55;
  c=c-(c-c*c)*(d-1.);
  // thin spots let the paper through
  vec3 paper=vec3(.972,.948,.896); c=mix(c,paper,clamp((.44-big)*.9+(.42-mid)*.35+(gr-.62)*.35,0.,.34));
  float al=clamp((A-.5)*2.6+.5+(gr-.5)*.5,0.,1.); al=mix(A,al,smoothstep(.35,.9,wide.a+A*.5));
  o=vec4(c*al,al);
}`;

const TILE = 1024, PAD = 48;
let gl: WebGL2RenderingContext | null | undefined, cv: HTMLCanvasElement, u: (n: string) => WebGLUniformLocation | null;
function start() {
  cv = document.createElement('canvas'); cv.width = cv.height = TILE;
  gl = cv.getContext('webgl2', { premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true });
  if (!gl) return;
  const g = gl, pr = g.createProgram()!;
  for (const [t, s] of [[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, FRAG]] as const) { const x = g.createShader(t)!; g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) console.error(g.getShaderInfoLog(x)); g.attachShader(pr, x); }
  g.linkProgram(pr); if (!g.getProgramParameter(pr, g.LINK_STATUS)) { gl = null; return; }
  g.useProgram(pr); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
  const a = g.getAttribLocation(pr, 'a'); g.enableVertexAttribArray(a); g.vertexAttribPointer(a, 2, g.FLOAT, false, 0, 0);
  g.bindTexture(g.TEXTURE_2D, g.createTexture()); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
  g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); g.viewport(0, 0, TILE, TILE); g.uniform1f(g.getUniformLocation(pr, 'size'), TILE);
  u = (n) => g.getUniformLocation(pr, n);
}
export interface Wash { /** how far outlines wander */ loose?: number; /** how readily neighboring dabs run together, in pixels */ merge?: number; seed?: number }

/** Repaint a finished canvas in watercolor, one tile per step, so that tall sheets fit into any graphics chip. */
function* tiles(canvas: HTMLCanvasElement, scale: number, { loose = 1, merge = 1.6, seed = 0 }: Wash): Generator<void> {
  const g = gl!, src = document.createElement('canvas'), c = canvas.getContext('2d')!; src.width = src.height = TILE;
  const s = src.getContext('2d')!, step = TILE - PAD * 2;
  // the source must stay untouched until every tile that overlaps it is finished
  const out = document.createElement('canvas'); out.width = canvas.width; out.height = canvas.height; const oc = out.getContext('2d')!;
  for (let y = 0; y < canvas.height; y += step) for (let x = 0; x < canvas.width; x += step) {
    const t = performance.now(); s.clearRect(0, 0, TILE, TILE); s.drawImage(canvas, PAD - x, PAD - y);
    // carry the picture past its border, so the edge of the sheet does not dry like the edge of a shape
    const r = canvas.width - x + PAD, b = canvas.height - y + PAD;
    if (x === 0) s.drawImage(src, PAD, 0, 1, TILE, 0, 0, PAD, TILE); if (r < TILE) s.drawImage(src, r - 1, 0, 1, TILE, r, 0, TILE - r, TILE);
    if (y === 0) s.drawImage(src, 0, PAD, TILE, 1, 0, 0, TILE, PAD); if (b < TILE) s.drawImage(src, 0, b - 1, TILE, 1, 0, b, TILE, TILE - b);
    g.uniform1f(u('q'), scale); g.uniform1f(u('seed'), seed); g.uniform1f(u('loose'), loose); g.uniform1f(u('merge'), merge);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src); g.generateMipmap(g.TEXTURE_2D);
    g.uniform2f(u('at'), x - PAD, y - PAD); g.drawArrays(g.TRIANGLES, 0, 3);
    oc.drawImage(cv, PAD, PAD, step, step, x, y, step, step);
    // without a graphics chip a tile takes about a second; then the plain shapes have to do
    if (!patient && performance.now() - t > 350 && ++slow > 1) gl = null;
    yield; if (!gl) return;
  }
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'copy'; c.drawImage(out, 0, 0); c.restore();
  out.width = 0; src.width = 0;
}

/* Sheets wait their turn, the one nearest to the window first. */
interface Job { on: HTMLCanvasElement; work: Generator<void>; end: () => void }
let queue: Job[] = [], pumping = false, slow = 0, held = false;
const patient = new URLSearchParams(location.search).has('patient');
/** How far a sheet is from the window, in pixels. */
export const distance = (el: Element) => { const r = el.getBoundingClientRect(); return Math.max(0, r.top - innerHeight, -r.bottom); };
function pump() {
  queue = queue.filter((j) => j.on.isConnected);
  if (!queue.length) { pumping = false; return; }
  // while one season turns into the next, whatever is out of sight can wait
  for (let k = 0; k < 2 && queue.length; k++) {
    const d = queue.map((j) => distance(j.on)), near = Math.min(...d), j = queue[d.indexOf(near)];
    if (near > 0 && (held || k)) break;
    if (j.work.next().done) { queue = queue.filter((x) => x !== j); j.end(); }
  }
  if (document.hidden) setTimeout(pump, 30); else requestAnimationFrame(pump);
}
export function enqueue(job: Job) { queue.push(job); if (!pumping) { pumping = true; requestAnimationFrame(pump); } }
/** Drop unfinished work on these sheets, because something newer is coming. */
export const forget = (sheets: Set<HTMLCanvasElement>) => { queue = queue.filter((j) => !sheets.has(j.on)); };
export const hold = (yes: boolean) => { held = yes; };

/** The steps that turn a finished drawing into watercolor. Without a graphics chip the drawing stays as it is. */
export function* paint(canvas: HTMLCanvasElement, scale: number, how: Wash = {}): Generator<void> {
  if (gl === undefined) start();
  if (gl) yield* tiles(canvas, scale, how);
}
/** For a first look: the sheet stays hidden until it is dry, then fades in. */
export function wash(canvas: HTMLCanvasElement, scale: number, how: Wash = {}) {
  if (gl === undefined) start();
  if (!gl) return;
  canvas.classList.add('wet'); enqueue({ on: canvas, work: paint(canvas, scale, how), end: () => canvas.classList.remove('wet') });
}
