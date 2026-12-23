// The air and the water behind everything: one shader for the whole height of the world.
import { toRgb, type Palette } from './season';
import { NOISE } from './wash';

const FRAG = `precision highp float;
uniform vec2 res; uniform float top,span,t,skyEnd,water,bottom,snow,unit;
uniform vec3 c0,c1,c2,sun,far,w0,w1,w2,w3,w4;
${NOISE}
vec3 pig(vec3 c,float d){return c-(c-c*c)*(d-1.);}
void main(){
  vec2 uv=vec2(gl_FragCoord.x/res.x,1.-gl_FragCoord.y/res.y);
  float asp=res.x/res.y, y=top+uv.y*span; vec2 p=vec2(uv.x*asp*span,y);
  vec3 paper=vec3(.972,.948,.896), col;
  float gr=tooth(p*unit*1.6), slow=fbm(p*vec2(.9,1.5)+3.), mid=fbm(p*4.2+8.), wet=fbm(p*vec2(1.6,2.6)+vec2(mid)*.5+40.);
  if(y<water){
    float k=clamp(y/skyEnd,0.,1.), br=(slow-.47)*.34+(mid-.47)*.08;
    col=mix(c0,c1,smoothstep(.04,.42,k+br)); col=mix(col,c2,smoothstep(.40,.80,k+br));
    float d=1.+(slow-.47)*1.1+(mid-.47)*.5+(gr-.5)*.55;
    // where a second, wetter wash ran into the first
    d+=step(.53,wet)*exp((.53-wet)/.02)*.22-.10*smoothstep(.44,.53,wet)*step(wet,.53);
    // the sun is bare paper with a warm glaze around it
    vec2 sp=vec2(asp*span*.78,.60); float r=length(p-sp)+(mid-.47)*.07;
    float disk=smoothstep(.118,.108,r); d+=step(.113,r)*exp((.113-r)/.02)*.35;
    col=mix(col,sun,.75*smoothstep(.55,.10,r));
    // clouds are left out of the wash: hard on the sunny side, soft and gray-violet underneath
    float lift=0.;
    for(int i=0;i<2;i++){ float fi=float(i);
      vec2 q=vec2(p.x*(1.05+fi*.55)-t*(.006+fi*.004)+fi*7.3,p.y*(2.5+fi*.8)+fi*3.);
      float f=fbm(q+.5*n(q*1.7)), th=.60-.05*smoothstep(.22,.5,k)+.07*smoothstep(.7,.95,k), under=fbm(q+vec2(-.05,-.16)+.5*n(q*1.7));
      float a=smoothstep(th-.004,th+.016,f)*(1.-.3*fi);
      d+=step(f,th)*exp((f-th)/.022)*.30;
      col=mix(col,mix(paper,mix(c1,vec3(.62,.60,.74),.55),clamp((under-f)*3.2+.16,0.,.55)),a*.93); lift=max(lift,a);
    }
    d=mix(d,1.+(d-1.)*.35,lift); col=mix(col,vec3(.995,.975,.90),disk);
    col=pig(col,d); col=mix(col,paper,clamp((.42-slow)*1.2+(.40-mid)*.4+(gr-.6)*.5,0.,.42)*(1.-disk));
    float land=smoothstep(skyEnd,skyEnd+.4,y); col=mix(col,pig(paper*.995,1.+(d-1.)*.6),land);
  } else {
    float D=(y-water)/(bottom-water), br=(slow-.47)*.20+(mid-.47)*.05;
    col=mix(w1,w2,smoothstep(.0,.16,D+br)); col=mix(col,w3,smoothstep(.14,.46,D+br)); col=mix(col,w4,smoothstep(.46,.84,D+br));
    float dy=y-water, deep=smoothstep(.1,.8,D);
    float d=1.+(slow-.47)*1.5+(mid-.47)*.7+(gr-.5)*.6;
    d+=step(.51,wet)*exp((.51-wet)/.025)*.34-.16*smoothstep(.42,.51,wet)*step(wet,.51);
    float wet2=fbm(p*vec2(1.1,1.7)+vec2(mid)*.7+77.); d+=step(wet2,.45)*exp((wet2-.45)/.022)*.26-.12*smoothstep(.54,.45,wet2)*step(.45,wet2);
    col=pig(col,d);
    // light coming down: strokes lifted out with a clean brush
    float r=0.; for(int i=0;i<3;i++){float fi=float(i); r+=smoothstep(.62,.80,sin((p.x+dy*(.22+fi*.05)+(mid-.47)*.12)*(5.+fi*3.7)+t*(.10+fi*.05)+fi*2.)*.5+.5)*(.5-.1*fi);}
    col=mix(col,mix(w0,paper,.35),clamp(r*.42*exp(-dy*.8),0.,.6));
    vec2 q=p*5.5+(mid-.47); float c=0.; for(int i=0;i<3;i++){q+=vec2(sin(q.y+t*.4),cos(q.x*1.1-t*.32))*.75; c+=1./max(.35,abs(sin(q.x+q.y))*7.);}
    col=mix(col,paper,clamp(c*.13*exp(-dy*3.),0.,.6));
    // flecks of white gouache: whatever drifts in the water
    for(int i=0;i<3;i++){float fi=float(i),s=11.+fi*9.; vec2 g=p*s+vec2(sin(t*.1+fi)*.6,-t*(.04+.02*fi)),id=floor(g),f=fract(g)-.5; float e=h(id+fi*31.); if(e>.88){vec2 o=(vec2(h(id+3.1),h(id+7.7))-.5)*.6; float R=.03+.07*h(id+1.7); col=mix(col,mix(w0,paper,.6),smoothstep(R,R*.6,length(f-o))*(.20+.45*h(id+4.7)));}}
    col=mix(col,paper,clamp((.38-slow)*.9+(gr-.62)*.45,0.,.22)*(1.-.45*deep));
  }
  gl_FragColor=vec4(col,1.);
}`;

export function airAndWater(canvas: HTMLCanvasElement, still: boolean) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'low-power' });
  if (!gl) return null;
  const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s)); return s; };
  const pr = gl.createProgram()!;
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}')); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'a'); const loc = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const at = new Map<string, WebGLUniformLocation | null>(), u = (n: string) => { if (!at.has(n)) at.set(n, gl.getUniformLocation(pr, n)); return at.get(n)!; };
  const v3 = (n: string, h: string) => { const [r, g, b] = toRgb(h); gl.uniform3f(u(n), r / 255, g / 255, b / 255); };
  const uTop = u('top'), uT = u('t');
  return {
    size(w: number, h: number, q: number) { canvas.width = Math.round(w * q); canvas.height = Math.round(h * q); gl.viewport(0, 0, canvas.width, canvas.height); gl.uniform2f(u('res'), canvas.width, canvas.height); },
    world(span: number, skyEnd: number, water: number, bottom: number, unit: number) { gl.uniform1f(u('unit'), unit); gl.uniform1f(u('span'), span); gl.uniform1f(u('skyEnd'), skyEnd); gl.uniform1f(u('water'), water); gl.uniform1f(u('bottom'), bottom); },
    colors(p: Palette) { v3('c0', p.skyTop); v3('c1', p.skyMid); v3('c2', p.skyLow); v3('sun', p.sun); v3('w0', p.waterLight); v3('w1', p.water); v3('w2', p.waterDark); v3('w3', p.mid); v3('w4', p.abyss); },
    draw(top: number, time: number) { gl.uniform1f(uTop, top); gl.uniform1f(uT, still ? 20 : time); gl.drawArrays(gl.TRIANGLES, 0, 3); },
  };
}

/** Whatever is in the air this month: snow, blossom, seed fluff, leaves. Under water, bubbles. */
export function weather(canvas: HTMLCanvasElement) {
  const c = canvas.getContext('2d')!;
  interface Bit { x: number; y: number; z: number; a: number; s: number }
  let bits: Bit[] = [], W = 0, H = 0, q = 1, shown = '', full = 1;
  return {
    size(w: number, h: number) { q = Math.min(devicePixelRatio, 1.5); W = w; H = h; canvas.width = w * q; canvas.height = h * q; bits = Array.from({ length: Math.round(Math.min(110, 30 + w / 14)) }, () => ({ x: Math.random() * w, y: Math.random() * h, z: 0.35 + Math.random() * 0.65, a: Math.random() * 6.3, s: Math.random() })); },
    draw(dt: number, t: number, month: number, scrollDy: number, waterTop: number) {
      c.setTransform(q, 0, 0, q, 0, 0); c.clearRect(0, 0, W, H);
      const next = month === 12 || month <= 2 ? 'snow' : month <= 5 ? 'petal' : month <= 8 ? 'fluff' : 'leaf';
      // the old weather thins out before the new one sets in
      if (!shown) shown = next; full = Math.max(0, Math.min(1, full + (shown === next ? dt : -dt) * 1.1)); if (!full) shown = next;
      const kind = shown, share = kind === 'snow' ? 1 : kind === 'petal' ? 0.32 : kind === 'fluff' ? 0.3 : 0.26;
      bits.forEach((b, i) => {
        const under = b.y > waterTop;
        b.y -= scrollDy * b.z * 0.9;
        if (under) { b.y -= (14 + 30 * b.s) * dt * b.z; b.x += Math.sin(t * 1.5 + b.a) * 6 * dt; } else { b.y += (kind === 'snow' ? 34 : kind === 'leaf' ? 46 : kind === 'petal' ? 26 : -5) * b.z * dt; b.x += (Math.sin(t * 0.7 + b.a) * 16 + (kind === 'fluff' ? 9 : 5)) * dt; }
        if (b.y < -20) b.y += H + 40; if (b.y > H + 20) b.y -= H + 40; if (b.x < -20) b.x += W + 40; if (b.x > W + 20) b.x -= W + 40;
        if (under) { if (i % 5) return; c.globalAlpha = 1; c.strokeStyle = 'rgba(200,240,255,.35)'; c.lineWidth = 1; c.beginPath(); c.arc(b.x, b.y, 1.5 + b.s * 3, 0, 6.3); c.stroke(); return; }
        if (i / bits.length > share) return; c.globalAlpha = full;
        if (kind === 'snow') { c.fillStyle = `rgba(255,255,255,${0.55 + b.z * 0.45})`; c.beginPath(); c.arc(b.x, b.y, 1 + b.z * 2.4 * (0.6 + b.s * 0.7), 0, 6.3); c.fill(); }
        else if (kind === 'fluff') { c.fillStyle = 'rgba(255,255,240,.8)'; c.beginPath(); c.arc(b.x, b.y, 1.2 + b.s, 0, 6.3); c.fill(); }
        else { c.save(); c.translate(b.x, b.y); c.rotate(t * (0.6 + b.s) + b.a); c.scale(1, Math.cos(t * 1.7 + b.a) * 0.8 + 0.2); c.fillStyle = kind === 'petal' ? (b.s < 0.5 ? '#ffe1ec' : '#ffffff') : b.s < 0.4 ? '#ffc02e' : b.s < 0.75 ? '#e8791c' : '#bf3a1e'; const R = kind === 'petal' ? 3.6 : 7; c.beginPath(); c.moveTo(-R, 0); c.quadraticCurveTo(0, -R, R, 0); c.quadraticCurveTo(0, R, -R, 0); c.fill(); c.restore(); }
      });
    },
  };
}
