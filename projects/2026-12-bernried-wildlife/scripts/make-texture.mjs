// Generates the tiling paper-grain texture used behind every page.
import path from 'node:path';
import { WEB, requireWeb } from './lib.mjs';
const sharp = requireWeb('sharp');
const S = 320;
// Two octaves of grain: fine speckle plus soft mottling, kept very low contrast.
const fine = await sharp({ create: { width: S, height: S, channels: 3, background: '#808080', noise: { type: 'gaussian', mean: 128, sigma: 22 } } }).greyscale().png().toBuffer();
const coarse = await sharp({ create: { width: S / 8, height: S / 8, channels: 3, background: '#808080', noise: { type: 'gaussian', mean: 128, sigma: 14 } } }).greyscale().resize(S, S, { kernel: 'cubic' }).png().toBuffer();
const mix = await sharp(fine).composite([{ input: coarse, blend: 'overlay' }]).blur(0.4).raw().toBuffer({ resolveWithObject: true });
const px = Buffer.alloc(S * S * 4);
const ch = mix.info.channels;
for (let i = 0; i < S * S; i++) {
  const v = mix.data[i * ch] - 128; // signed grain
  const dark = v < 0;
  px[i * 4] = dark ? 70 : 255; px[i * 4 + 1] = dark ? 52 : 250; px[i * 4 + 2] = dark ? 30 : 235;
  px[i * 4 + 3] = Math.min(255, Math.abs(v) * (dark ? 0.9 : 0.7));
}
await sharp(px, { raw: { width: S, height: S, channels: 4 } }).webp({ quality: 60, alphaQuality: 50 }).toFile(path.join(WEB, 'public/tex/paper.webp'));
console.log('paper texture written');
