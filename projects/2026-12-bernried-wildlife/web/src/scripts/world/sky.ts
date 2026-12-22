// The air and the water behind everything: one shader for the whole height of the world.
import { toRgb, type Palette } from './season';

const FRAG = `precision highp float;
uniform vec2 res; uniform float top,span,t,skyEnd,water,bottom,snow;
uniform vec3 c0,c1,c2,sun,far,w0,w1,w2,w3,w4;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n(p);p=p*2.03+vec2(17.,9.2);a*=.5;}return s;}
void main(){
  vec2 uv=vec2(gl_FragCoord.x/res.x,1.-gl_FragCoord.y/res.y);
  float asp=res.x/res.y, y=top+uv.y*span; vec2 p=vec2(uv.x*asp*span,y);
  vec3 col;
  float grain=(h(gl_FragCoord.xy)-.5)*.022;
  if(y<water){
    float k=clamp(y/skyEnd,0.,1.);
    float br=(n(vec2(p.x*1.3,p.y*5.))-.5)*.10;            // brushy bands in the wash
    col=mix(c0,c1,smoothstep(0.,.52,k+br)); col=mix(col,c2,smoothstep(.5,.92,k+br));
    vec2 sp=vec2(asp*span*.76,.62); float d=length(p-sp);
    col=mix(col,sun,smoothstep(.115,.110,d)); col=mix(col,sun,.34*smoothstep(.62,.12,d));
    for(int i=0;i<2;i++){ float fi=float(i);
      vec2 q=vec2(p.x*(1.25+fi*.6)-t*(.010+fi*.007)+fi*7.3,p.y*(3.4+fi*.9)+fi*3.);
      q.y+=.35*n(q*2.); float f=fbm(q), th=.665-.075*smoothstep(.22,.5,k)+.05*smoothstep(.7,.95,k);
      float a=smoothstep(th,th+.02,f), b=smoothstep(th+.045,th+.065,fbm(q+vec2(.04,.09)));
      col=mix(col,mix(col,vec3(1.),.72),a*(.8-.3*fi)); col=mix(col,vec3(1.),a*b*.9);
    }
    float land=smoothstep(skyEnd,skyEnd+.4,y); col=mix(col,mix(c2,w0,.35),land);
  } else {
    float d=(y-water)/(bottom-water);
    float br=(n(vec2(p.x*1.1,p.y*4.))-.5)*.05;
    col=mix(w1,w2,smoothstep(0.,.17,d+br)); col=mix(col,w3,smoothstep(.12,.5,d+br)); col=mix(col,w4,smoothstep(.42,.86,d+br));
    float dy=y-water;
    float r=0.; for(int i=0;i<3;i++){float fi=float(i); r+=smoothstep(.55,1.,sin((p.x+dy*(.22+fi*.05))*(5.+fi*3.7)+t*(.13+fi*.06)+fi*2.)*.5+.5)*(.5-.1*fi);}
    col+=w0*r*.30*exp(-dy*.85);
    vec2 q=p*5.5; float c=0.; for(int i=0;i<3;i++){q+=vec2(sin(q.y+t*.5),cos(q.x*1.1-t*.4))*.75; c+=1./max(.35,abs(sin(q.x+q.y))*7.);}
    col+=w0*c*.11*exp(-dy*3.2);
    for(int i=0;i<3;i++){float fi=float(i),s=13.+fi*9.; vec2 g=p*s+vec2(sin(t*.1+fi)*.6,-t*(.05+.03*fi)),id=floor(g),f=fract(g)-.5; float e=h(id+fi*31.); if(e>.86){vec2 o=(vec2(h(id+3.1),h(id+7.7))-.5)*.6; col+=mix(w0,vec3(.6,.8,1.),.4)*smoothstep(.09,.0,length(f-o))*(.20+.35*h(id+1.7))*(.55+.45*sin(t+e*90.));}}
  }
  gl_FragColor=vec4(col+grain,1.);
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
  const u = (n: string) => gl.getUniformLocation(pr, n);
  const v3 = (n: string, h: string) => { const [r, g, b] = toRgb(h); gl.uniform3f(u(n), r / 255, g / 255, b / 255); };
  const uTop = u('top'), uT = u('t');
  return {
    size(w: number, h: number, q: number) { canvas.width = Math.round(w * q); canvas.height = Math.round(h * q); gl.viewport(0, 0, canvas.width, canvas.height); gl.uniform2f(u('res'), canvas.width, canvas.height); },
    world(span: number, skyEnd: number, water: number, bottom: number) { gl.uniform1f(u('span'), span); gl.uniform1f(u('skyEnd'), skyEnd); gl.uniform1f(u('water'), water); gl.uniform1f(u('bottom'), bottom); },
    colors(p: Palette) { v3('c0', p.skyTop); v3('c1', p.skyMid); v3('c2', p.skyLow); v3('sun', p.sun); v3('w0', p.waterLight); v3('w1', p.water); v3('w2', p.waterDark); v3('w3', p.mid); v3('w4', p.abyss); },
    draw(top: number, time: number) { gl.uniform1f(uTop, top); gl.uniform1f(uT, still ? 20 : time); gl.drawArrays(gl.TRIANGLES, 0, 3); },
  };
}

/** Whatever is in the air this month: snow, blossom, seed fluff, leaves. Under water, bubbles. */
export function weather(canvas: HTMLCanvasElement) {
  const c = canvas.getContext('2d')!;
  interface Bit { x: number; y: number; z: number; a: number; s: number }
  let bits: Bit[] = [], W = 0, H = 0, q = 1;
  return {
    size(w: number, h: number) { q = Math.min(devicePixelRatio, 1.5); W = w; H = h; canvas.width = w * q; canvas.height = h * q; bits = Array.from({ length: Math.round(Math.min(110, 30 + w / 14)) }, () => ({ x: Math.random() * w, y: Math.random() * h, z: 0.35 + Math.random() * 0.65, a: Math.random() * 6.3, s: Math.random() })); },
    draw(dt: number, t: number, month: number, scrollDy: number, waterTop: number) {
      c.setTransform(q, 0, 0, q, 0, 0); c.clearRect(0, 0, W, H);
      const kind = month === 12 || month <= 2 ? 'snow' : month <= 5 ? 'petal' : month <= 8 ? 'fluff' : 'leaf';
      const share = kind === 'snow' ? 1 : kind === 'petal' ? 0.32 : kind === 'fluff' ? 0.3 : 0.26;
      bits.forEach((b, i) => {
        const under = b.y > waterTop;
        b.y -= scrollDy * b.z * 0.9;
        if (under) { b.y -= (14 + 30 * b.s) * dt * b.z; b.x += Math.sin(t * 1.5 + b.a) * 6 * dt; } else { b.y += (kind === 'snow' ? 34 : kind === 'leaf' ? 46 : kind === 'petal' ? 26 : -5) * b.z * dt; b.x += (Math.sin(t * 0.7 + b.a) * 16 + (kind === 'fluff' ? 9 : 5)) * dt; }
        if (b.y < -20) b.y += H + 40; if (b.y > H + 20) b.y -= H + 40; if (b.x < -20) b.x += W + 40; if (b.x > W + 20) b.x -= W + 40;
        if (under) { if (i % 5) return; c.strokeStyle = 'rgba(200,240,255,.35)'; c.lineWidth = 1; c.beginPath(); c.arc(b.x, b.y, 1.5 + b.s * 3, 0, 6.3); c.stroke(); return; }
        if (i / bits.length > share) return;
        if (kind === 'snow') { c.fillStyle = `rgba(255,255,255,${0.55 + b.z * 0.45})`; c.beginPath(); c.arc(b.x, b.y, 1 + b.z * 2.4 * (0.6 + b.s * 0.7), 0, 6.3); c.fill(); }
        else if (kind === 'fluff') { c.fillStyle = 'rgba(255,255,240,.8)'; c.beginPath(); c.arc(b.x, b.y, 1.2 + b.s, 0, 6.3); c.fill(); }
        else { c.save(); c.translate(b.x, b.y); c.rotate(t * (0.6 + b.s) + b.a); c.scale(1, Math.cos(t * 1.7 + b.a) * 0.8 + 0.2); c.fillStyle = kind === 'petal' ? (b.s < 0.5 ? '#ffe1ec' : '#ffffff') : b.s < 0.4 ? '#ffc02e' : b.s < 0.75 ? '#e8791c' : '#bf3a1e'; const R = kind === 'petal' ? 3.6 : 7; c.beginPath(); c.moveTo(-R, 0); c.quadraticCurveTo(0, -R, R, 0); c.quadraticCurveTo(0, R, -R, 0); c.fill(); c.restore(); }
      });
    },
  };
}
