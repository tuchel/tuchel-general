// Renders the habitat details of the lakeshore plate (Plate I) to WebP, for the habitat
// cards and chapter headers. Run after a build whenever the plate drawing changes:
//   cd web && npm run build && node ../scripts/render-plates.mjs && npm run build
// Needs Playwright with Chromium available to Node (it is not a dependency of the site).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { WEB, requireWeb } from './lib.mjs';

const sharp = requireWeb('sharp');
const { chromium } = createRequire(import.meta.url)('playwright');
const DIST = path.join(WEB, 'dist');
const OUT = path.join(WEB, 'public/plates');
const BASE = '/tuchel-general/bernried/';
const W = 1600, H = 900, RATIO = 5 / 3;

const src = fs.readFileSync(path.join(WEB, 'src/data/habitats.ts'), 'utf8');
const habitats = [...src.matchAll(/id: '([a-z]+)',[\s\S]*?focus: \[(\d+), (\d+), (\d+), (\d+)\]/g)].map((m) => ({ id: m[1], focus: m.slice(2, 6).map(Number) }));
if (!habitats.length) throw new Error('no habitats found');

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let f = path.join(DIST, u.startsWith(BASE) ? u.slice(BASE.length) : u);
  if (!path.extname(f)) f = path.join(f, 'index.html');
  fs.readFile(f, (err, buf) => { if (err) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': types[path.extname(f)] ?? 'application/octet-stream' }); res.end(buf); });
});
await new Promise((r) => server.listen(0, r));
const port = server.address().port;

fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
for (const h of habitats) {
  // Widen the focus region to the 5:3 frame used on the site, keeping it on the plate.
  const [fx, fy, fw, fh] = h.focus;
  const w = Math.min(W, Math.max(fw, fh * RATIO)), hh = w / RATIO;
  const x = Math.max(0, Math.min(W - w, fx + fw / 2 - w / 2)), y = Math.max(0, Math.min(H - hh, fy + fh / 2 - hh / 2));
  const scale = 1400 / w;
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: scale, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto(`http://localhost:${port}${BASE}`, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: `
    body::before, body::after, .site-head, .scene-title, .hotspots, .swipe { display: none !important; }
    .scene-scroll { overflow: visible !important; }
    .scene-box { position: fixed !important; left: 0; top: 0; width: ${W}px !important; height: ${H}px !important; min-width: 0 !important; z-index: 1000; }` });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  const png = await page.screenshot({ clip: { x, y, width: w, height: hh } });
  for (const width of [1400, 700]) await sharp(png).resize({ width }).webp({ quality: 80, effort: 5 }).toFile(path.join(OUT, `habitat-${h.id}-${width}.webp`));
  await ctx.close();
  console.log(`habitat-${h.id}: region ${[x, y, w, hh].map(Math.round).join(' ')}`);
}
await browser.close();
server.close();
