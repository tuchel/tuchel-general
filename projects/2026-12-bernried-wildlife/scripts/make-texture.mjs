// Generates the paper behind every page: a small tile of fine grain, which repeats without showing, and a
// 1024 px tile of soft mottling and stray fibres.
import path from 'node:path';
import { WEB, requireWeb } from './lib.mjs';
const sharp = requireWeb('sharp');
let seed = 20261206; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const noise = (w, sigma) => sharp({ create: { width: w, height: w, channels: 3, background: '#808080', noise: { type: 'gaussian', mean: 128, sigma } } }).greyscale();
// Signed grey (128 = no change) to warm dark or light ink with alpha, so the tile sits on any paper color without blending modes.
const ink = async (img, S, gain) => {
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true }); const px = Buffer.alloc(S * S * 4);
  for (let i = 0; i < S * S; i++) { const v = data[i * info.channels] - 128, dark = v < 0; px[i * 4] = dark ? 70 : 255; px[i * 4 + 1] = dark ? 52 : 250; px[i * 4 + 2] = dark ? 30 : 235; px[i * 4 + 3] = Math.min(255, Math.abs(v) * gain * (dark ? 1 : 0.8)); }
  return sharp(px, { raw: { width: S, height: S, channels: 4 } });
};
const F = 200;
await (await ink(noise(F, 20).blur(0.45), F, 0.5)).webp({ quality: 45, alphaQuality: 35 }).toFile(path.join(WEB, 'public/tex/grain.webp'));

const S = 1024;
// Coarse noise is tiled 3 x 3 before it is enlarged and blurred, and the middle tile is kept, so the edges meet.
const small = await noise(S / 64, 30).png().toBuffer(), n = S / 64;
const tiled = await sharp({ create: { width: n * 3, height: n * 3, channels: 3, background: '#808080' } }).composite(Array.from({ length: 9 }, (_, i) => ({ input: small, left: (i % 3) * n, top: Math.floor(i / 3) * n }))).png().toBuffer();
const blurred = await sharp(tiled).greyscale().resize(S * 3, S * 3, { kernel: 'cubic' }).blur(30).png().toBuffer(); // cut the middle out in a second step: sharp crops before it blurs
const mottle = sharp(await sharp(blurred).extract({ left: S, top: S, width: S, height: S }).png().toBuffer());
// Fibres: short, faint, slightly curved hairs at every angle; those that cross an edge are drawn again on the far side.
let fibres = '';
for (let i = 0; i < 150; i++) {
  const x = rnd() * S, y = rnd() * S, a = rnd() * Math.PI, len = 10 + rnd() * 46, bend = (rnd() - 0.5) * 16;
  const dx = Math.cos(a) * len, dy = Math.sin(a) * len, col = rnd() < 0.72 ? '#5a4526' : '#fffaf0', op = (0.05 + rnd() * 0.1).toFixed(2), sw = (0.5 + rnd() * 0.7).toFixed(2);
  for (const ox of [0, -S, S]) for (const oy of [0, -S, S]) {
    if (x + ox + dx < -60 || x + ox > S + 60 || y + oy + dy < -60 || y + oy > S + 60) continue;
    fibres += `<path d="M${(x + ox).toFixed(1)} ${(y + oy).toFixed(1)}q${(dx / 2 - Math.sin(a) * bend).toFixed(1)} ${(dy / 2 + Math.cos(a) * bend).toFixed(1)} ${dx.toFixed(1)} ${dy.toFixed(1)}" stroke="${col}" stroke-opacity="${op}" stroke-width="${sw}" fill="none" stroke-linecap="round"/>`;
  }
}
const fibreLayer = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}">${fibres}</svg>`)).png().toBuffer();
await (await ink(mottle, S, 0.5)).composite([{ input: fibreLayer }]).webp({ quality: 30, alphaQuality: 100 }).toFile(path.join(WEB, 'public/tex/paper.webp'));
console.log('paper textures written');
